/** Verified EA imports stored in the existing TRIBUN_DB D1 binding. */
import { CLUB_ID, PLATFORM, normalizeOverall, normalizeMembers, normalizeMatches, prepareSnapshot } from './normalize.mjs';

const REQUIRED = ['overall', 'members', 'matches'];
const LABELS = { overall: 'Takım', members: 'Oyuncular', matches: 'Maçlar' };
const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS ea_manual_snapshot (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  data_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`;

export class ImportError extends Error {
  constructor(message, status = 400, code = 'INVALID_IMPORT') {
    super(message);
    this.name = 'ImportError';
    this.status = status;
    this.code = code;
  }
}

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const has = (value, key) => object(value) && Object.hasOwn(value, key);
const missingTable = error => /no such table\s*:\s*ea_manual_snapshot/i.test(String(error?.message || ''));
const sourceFor = mode => mode === 'browser'
  ? 'EA Sports FC Clubs (tarayıcıdan aktarıldı)'
  : mode === 'server'
    ? 'EA Sports FC Clubs (sunucudan otomatik güncellendi)'
    : 'EA Sports FC Clubs (yönetici tarafından manuel güncellendi)';

function count(value, field) {
  if ((typeof value !== 'number' && typeof value !== 'string') ||
      (typeof value === 'string' && !/^\d+$/.test(value.trim())) ||
      !Number.isSafeInteger(Number(value)) || Number(value) < 0) {
    throw new ImportError(`${field} alanı sıfır veya daha büyük bir tam sayı olmalı.`);
  }
  return Number(value);
}

function optionalCount(value, field) {
  if (value !== null && value !== undefined) count(value, field);
}

function validOverall(raw) {
  let row;
  if (Array.isArray(raw)) {
    row = raw.find(item => object(item) && String(item.clubId) === CLUB_ID);
  } else if (has(raw, CLUB_ID)) {
    row = raw[CLUB_ID];
  } else if (object(raw) && String(raw.clubId) === CLUB_ID) {
    row = raw;
  }
  if (!object(row) || (has(row, 'clubId') && String(row.clubId) !== CLUB_ID)) {
    throw new ImportError('Bu veride 2434404 numaralı kulüp bulunamadı.');
  }
  for (const field of ['gamesPlayed', 'wins', 'ties', 'losses', 'goals']) count(row[field], field);
  optionalCount(row.goalsAgainst, 'goalsAgainst');
  optionalCount(row.skillRating, 'skillRating');
  // Preserve the verified identity when a club-keyed response omits row.clubId.
  const data = normalizeOverall({ [CLUB_ID]: row });
  if (data.wins + data.draws + data.losses > data.played) {
    throw new ImportError('Galibiyet, beraberlik ve mağlubiyet toplamı maç sayısını aşıyor.');
  }
  return data;
}

function validMembers(raw) {
  const rows = Array.isArray(raw) ? raw : Array.isArray(raw?.members) ? raw.members : null;
  if (!rows || !rows.length || rows.length > 100) {
    throw new ImportError('EA members/stats yanıtında 1–100 oyuncu bulunmalı.');
  }
  if (has(raw, 'clubId') && String(raw.clubId) !== CLUB_ID) {
    throw new ImportError('Oyuncu verisinin kulüp numarası farklı.');
  }
  const names = new Set();
  for (const row of rows) {
    if (!object(row) || typeof row.name !== 'string' || !row.name.trim() || row.name.length > 140) {
      throw new ImportError('Oyuncu adı eksik veya geçersiz.');
    }
    const key = row.name.trim().toLowerCase();
    if (names.has(key)) throw new ImportError('Oyuncu listesinde aynı isim tekrar ediyor.');
    names.add(key);
    for (const field of ['gamesPlayed', 'goals', 'assists']) count(row[field], field);
    for (const field of ['manOfTheMatch', 'passesMade', 'tacklesMade', 'redCards']) optionalCount(row[field], field);
    if (has(row, 'clubId') && String(row.clubId) !== CLUB_ID) {
      throw new ImportError('Oyuncu verisinin kulüp numarası farklı.');
    }
  }
  return normalizeMembers(rows);
}

function validMatches(raw) {
  if (!Array.isArray(raw) || !raw.length || raw.length > 100) {
    throw new ImportError('EA clubs/matches yanıtında bu kulübün maçları bulunmalı.');
  }
  const seen = new Set();
  for (const row of raw) {
    const own = row?.clubs?.[CLUB_ID];
    const opponents = object(row?.clubs) ? Object.keys(row.clubs).filter(key => key !== CLUB_ID) : [];
    if (!object(row) || !object(own) || opponents.length !== 1 || !object(row.clubs[opponents[0]])) {
      throw new ImportError('Maç verisi bu kulüp ve bir rakip takım içermeli.');
    }
    if ((typeof row.matchId !== 'string' && typeof row.matchId !== 'number') ||
        !String(row.matchId).trim() || String(row.matchId).length > 140 || seen.has(String(row.matchId))) {
      throw new ImportError('Maç numarası eksik, geçersiz veya tekrarlı.');
    }
    seen.add(String(row.matchId));
    count(own.goals, 'goals');
    count(own.goalsAgainst ?? row.clubs[opponents[0]].goals, 'goalsAgainst');
    const timestamp = count(row.timestamp ?? own.date, 'timestamp');
    if (timestamp === 0) throw new ImportError('Maç tarihi eksik.');
  }
  return normalizeMatches(raw);
}

const validators = { overall: validOverall, members: validMembers, matches: validMatches };

function validBaseline(raw) {
  const data = object(raw?.data) ? raw.data : raw;
  if (!object(data) || String(data.clubId) !== CLUB_ID || data.platform !== PLATFORM) return null;
  if (data.overall != null && (!object(data.overall) || !Number.isSafeInteger(data.overall.played) || data.overall.played < 0)) return null;
  if (data.members != null && (!Array.isArray(data.members) || data.members.length > 100 ||
      data.members.some(player => !object(player) || typeof player.name !== 'string'))) return null;
  if (data.matches != null && (!Array.isArray(data.matches) || data.matches.length > 200 ||
      data.matches.some(match => !object(match) || typeof match.id !== 'string'))) return null;
  const mode = ['browser', 'server'].includes(data.importMode) ? data.importMode : 'manual';
  return {
    version: 1, clubId: CLUB_ID, platform: PLATFORM,
    fetchedAt: typeof data.fetchedAt === 'string' ? data.fetchedAt : null,
    fetched: object(data.fetched) ? data.fetched : {},
    overall: data.overall ?? null, members: data.members ?? null, matches: data.matches ?? null,
    importMode: mode,
    collectedAt: mode === 'browser' && typeof data.collectedAt === 'string' ? data.collectedAt : null,
    warnings: [], source: sourceFor(mode),
  };
}

export function assembleManualSnapshot({ overall, members, matches, baseline, mode = 'manual', collectedAt }, previous = null) {
  if (mode !== 'manual' && mode !== 'browser') throw new ImportError('Aktarım türü geçersiz.');
  const incoming = { overall, members, matches };
  const supplied = REQUIRED.filter(section => incoming[section] !== undefined && incoming[section] !== null);
  if (!supplied.length) throw new ImportError('En az bir EA JSON alanını doldurmalısın.');
  if (mode === 'browser' && supplied.length !== REQUIRED.length) {
    throw new ImportError('Tarayıcı aktarımında takım, oyuncu ve maç verilerinin üçü de gerekli.');
  }
  let captured = null;
  if (mode === 'browser') {
    const when = typeof collectedAt === 'string' ? Date.parse(collectedAt) : NaN;
    if (!Number.isFinite(when)) throw new ImportError('Tarayıcı aktarımının alınma zamanı eksik.');
    if (when > Date.now() + 5 * 60_000 || when < Date.now() - 30 * 60_000) {
      throw new ImportError('Tarayıcı verisi eski veya bilgisayar saati farklı. Veriyi yeniden al; bilgisayar saatini kontrol et.', 409, 'STALE_IMPORT');
    }
    captured = new Date(when).toISOString();
  }
  const validated = {};
  for (const section of supplied) {
    try { validated[section] = validators[section](incoming[section]); }
    catch (error) { throw new ImportError(`${LABELS[section]}: ${error.message}`); }
  }
  const old = validBaseline(previous) ?? validBaseline(baseline);
  if (mode === 'browser' && old?.overall && validated.overall.played < old.overall.played) {
    throw new ImportError('EA yanıtındaki maç sayısı kayıtlı veriden düşük; eski veriyle değiştirilmedi. Yeni sezonsa yönetici panelinden manuel güncelle.', 409, 'OLDER_STATS');
  }
  if (mode === 'browser' && old?.importMode === 'browser' && old.collectedAt && captured < old.collectedAt) {
    throw new ImportError('Daha yeni bir tarayıcı aktarımı zaten kayıtlı. EA verisini yeniden al.', 409, 'STALE_IMPORT');
  }
  const snapshot = prepareSnapshot({ previous: old, ...validated });
  snapshot.importMode = mode;
  snapshot.collectedAt = captured;
  if (mode === 'browser') {
    snapshot.fetchedAt = captured;
    snapshot.fetched = Object.fromEntries(REQUIRED.map(section => [section, captured]));
  }
  snapshot.source = sourceFor(mode);
  snapshot.warnings = [];
  return { snapshot, changed: supplied, hadPrevious: Boolean(old) };
}

/** Called only after authentication. Existing tables/data are never recreated. */
export async function ensureManualStorage(db) {
  try {
    await db.prepare('SELECT id FROM ea_manual_snapshot WHERE id = 1').first();
    return;
  } catch (error) {
    if (!missingTable(error)) throw new ImportError('D1 veritabanına erişilemedi.', 503, 'STORAGE_UNAVAILABLE');
  }
  try {
    const result = await db.prepare(CREATE_TABLE).run();
    if (result?.success !== true) throw new Error('Unconfirmed schema write');
  } catch {
    throw new ImportError('EA veri tablosu oluşturulamadı. D1 bağlantısını kontrol et.', 503, 'STORAGE_UNAVAILABLE');
  }
}

export async function readManualSnapshot(db, { strict = false } = {}) {
  if (!db) return null;
  try {
    const row = await db.prepare('SELECT data_json, updated_at FROM ea_manual_snapshot WHERE id = 1').first();
    if (!row) return null;
    const snapshot = validBaseline(JSON.parse(row.data_json));
    if (!snapshot) throw new Error('Invalid saved snapshot');
    return { snapshot, updatedAt: row.updated_at };
  } catch (error) {
    // A pre-V7 site can keep its existing EA/cache route until the first authenticated setup.
    if (missingTable(error)) return null;
    if (strict) throw new ImportError('D1 üzerindeki EA kaydı okunamadı; yeni kayıt yapılmadı.', 503, 'STORAGE_UNAVAILABLE');
    console.error('EA imported snapshot could not be read.');
    return null;
  }
}

/** Compare-and-swap prevents two computers from overwriting an intervening import. */
export async function writeManualSnapshot(db, snapshot, expectedUpdatedAt = null) {
  const encoded = JSON.stringify(snapshot);
  if (new TextEncoder().encode(encoded).byteLength > 300_000) throw new ImportError('İşlenen maç verisi fazla büyük.', 413);
  // Ensure every revision differs even if two sequential writes happen in the same millisecond.
  const priorTime = typeof expectedUpdatedAt === 'string' ? Date.parse(expectedUpdatedAt) : 0;
  const now = new Date(Math.max(Date.now(), Number.isFinite(priorTime) ? priorTime + 1 : 0)).toISOString();
  let result;
  try {
    result = await db.prepare(`INSERT INTO ea_manual_snapshot (id, data_json, updated_at)
      VALUES (1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET data_json=excluded.data_json, updated_at=excluded.updated_at
      WHERE ea_manual_snapshot.updated_at = ?`)
      .bind(encoded, now, expectedUpdatedAt).run();
  } catch {
    throw new ImportError('D1 kaydı doğrulanamadı. Yönetici panelinden son güncelleme zamanını kontrol et.', 503, 'STORAGE_UNAVAILABLE');
  }
  if (result?.success !== true || !Number.isInteger(result.meta?.changes)) {
    throw new ImportError('D1 kaydı doğrulanamadı. Yönetici panelinden son güncelleme zamanını kontrol et.', 503, 'STORAGE_UNAVAILABLE');
  }
  if (result.meta.changes === 0) {
    throw new ImportError('Başka bir güncelleme araya girdi. En son veriyi yeniden alıp tekrar güncelle.', 409, 'IMPORT_CONFLICT');
  }
  return now;
}
