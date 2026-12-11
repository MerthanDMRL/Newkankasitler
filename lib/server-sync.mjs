/** Request-driven EA refresh. Only complete snapshots can replace the last good data. */
import { fetchEAData } from './ea.mjs';
import { readManualSnapshot, writeManualSnapshot } from './manual.mjs';
import { CLUB_ID, PLATFORM } from './normalize.mjs';

const FRESH_MS = 15 * 60_000;
const COOLDOWN_MS = 10 * 60_000;
const FUTURE_SLOP_MS = 5 * 60_000;
const LAST_GOOD_SECONDS = 7 * 24 * 3600;
const SOURCE = 'EA Sports FC Clubs (sunucudan otomatik güncellendi)';
const SECTIONS = ['overall', 'members', 'matches'];
const inFlight = new Map();

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = value => Number.isSafeInteger(value) && value >= 0;
const optionalCount = value => value == null || count(value);
const optionalNumber = value => value == null || (typeof value === 'number' && Number.isFinite(value) && value >= 0);
const stamp = value => typeof value === 'string' ? Date.parse(value) : NaN;
const sourceMode = data => ['browser', 'server'].includes(data?.importMode) ? data.importMode : 'manual';
const sectionTimes = data => [data?.fetchedAt, ...SECTIONS.map(key => data?.fetched?.[key])].map(stamp);
const earliestTime = data => Math.min(...sectionTimes(data));
const fresh = (data, now) => sectionTimes(data).every(time => Number.isFinite(time) && time <= now + FUTURE_SLOP_MS && now - time < FRESH_MS);
const latestMatch = data => Math.max(0, ...(Array.isArray(data?.matches) ? data.matches.map(row => count(row?.timestamp) ? row.timestamp : 0) : []));

// The EA helper validates raw club identity. This second gate also protects
// persisted/cached server snapshots, and rejects partial and empty results.
function complete(data, now) {
  if (!object(data) || data.version !== 1 || String(data.clubId) !== CLUB_ID || data.platform !== PLATFORM ||
      !Array.isArray(data.warnings) || data.warnings.length ||
      !sectionTimes(data).every(time => Number.isFinite(time) && time > 0 && time <= now + FUTURE_SLOP_MS)) return false;
  const overall = data.overall;
  if (!object(overall) || !['played', 'wins', 'draws', 'losses', 'goals'].every(key => count(overall[key])) ||
      !['goalsAgainst', 'skillRating'].every(key => optionalCount(overall[key])) ||
      overall.wins + overall.draws + overall.losses > overall.played) return false;
  if (!Array.isArray(data.members) || !data.members.length || data.members.length > 100) return false;
  const names = new Set();
  for (const row of data.members) {
    if (!object(row) || typeof row.name !== 'string' || !row.name.trim() || row.name.length > 140 ||
        /[\u0000-\u001f\u007f]/.test(row.name) ||
        !['played', 'goals', 'assists'].every(key => count(row[key])) ||
        !['overall', 'motm', 'passesMade', 'tacklesMade', 'redCards'].every(key => optionalCount(row[key])) ||
        !['rating', 'shotSuccessRate'].every(key => optionalNumber(row[key]))) return false;
    const name = row.name.trim().toLowerCase();
    if (names.has(name)) return false;
    names.add(name);
  }
  if (!Array.isArray(data.matches) || !data.matches.length || data.matches.length > 10) return false;
  const ids = new Set();
  for (const row of data.matches) {
    if (!object(row) || typeof row.id !== 'string' || !row.id || row.id.length > 140 || ids.has(row.id) ||
        !count(row.timestamp) || row.timestamp === 0 || row.timestamp * 1000 > now + FUTURE_SLOP_MS ||
        !Number.isFinite(new Date(row.timestamp * 1000).getTime()) ||
        !count(row.goals) || !count(row.conceded) || typeof row.opponent !== 'string' || !row.opponent.trim() ||
        !['G', 'B', 'M'].includes(row.result)) return false;
    ids.add(row.id);
  }
  return true;
}

function verifyIncoming(snapshot, baseline, now) {
  if (Array.isArray(snapshot?.warnings) && snapshot.warnings.length) throw new Error(snapshot.warnings.join('; '));
  if (!complete(snapshot, now)) throw new Error('EA response format invalid or incomplete');
  if (count(baseline?.overall?.played) && snapshot.overall.played < baseline.overall.played) throw new Error('EA older statistics');
  if (latestMatch(snapshot) < latestMatch(baseline)) throw new Error('EA older match dates');
  // Browser captures can be a few minutes ahead due to the local computer clock.
  if (stamp(snapshot.fetchedAt) + FUTURE_SLOP_MS < stamp(baseline?.fetchedAt)) throw new Error('EA older collection date');
}

function safeError(error) {
  return String(error?.message || error || '').split(';').slice(0, 3).map(entry => {
    const text = entry.trim();
    const kind = /^(overall|members|matches)\s*:/i.exec(text)?.[1] || 'EA';
    const status = /^(?:(?:overall|members|matches)\s*:\s*)?(?:(?:clubs\/(?:overallStats|matches)|members\/stats)\s*:\s*)?HTTP\s+([45]\d{2})(?:\s|$)/i.exec(text)?.[1];
    if (status) return `${kind}: HTTP ${status}`;
    if (/older statistics/.test(text)) return 'EA: older statistics';
    if (/older match dates|older collection date/.test(text)) return 'EA: older dates';
    if (/abort|time.?out|timed.?out/i.test(text)) return `${kind}: timeout`;
    if (/format|json|syntax|missing|invalid|incomplete|mismatch|duplicated|inconsistent|exceed/i.test(text)) return `${kind}: response format`;
    if (/network|fetch|connection|tls|ssl|dns/i.test(text)) return `${kind}: network error`;
    return `${kind}: unavailable`;
  }).join('; ').slice(0, 180);
}

function cacheKey(origin, name) {
  // Separate namespace: V8 caches cannot override a new D1 import or season reset.
  return new Request(`${origin}/__newkanka_cache__/${name}?v=9`, { method: 'GET' });
}
async function getCache(cache, key, warnings) {
  if (!cache) return null;
  try {
    const response = await cache.match(key);
    return response?.ok ? await response.json() : null;
  } catch { warnings.add('CACHE_READ_FAILED'); return null; }
}
async function putCache(cache, key, data, seconds, warnings) {
  if (!cache) return;
  try {
    await cache.put(key, Response.json(data, { headers: {
      'Cache-Control': `public, max-age=${seconds}`, 'X-Content-Type-Options': 'nosniff',
    } }));
  } catch { warnings.add('CACHE_WRITE_FAILED'); }
}
function cacheMatchesRecord(entry, storage) {
  if (entry?.version !== 9 || typeof entry.persisted !== 'boolean' ||
      (entry.revision !== null && !Number.isFinite(stamp(entry.revision)))) return false;
  // Without a D1 read, a verified cache is the remaining fallback. When D1 is
  // readable, an exact revision match invalidates every pre-import edge cache.
  return !storage.known || entry.revision === (storage.record?.updatedAt ?? null);
}
function cooldownActive(entry, now) {
  const failed = stamp(entry?.failedAt), retry = stamp(entry?.retryAfter);
  return entry?.version === 9 && Number.isFinite(failed) && failed <= now &&
    retry - failed === COOLDOWN_MS && retry > now;
}
function storedData(record, now, warnings) {
  const snapshot = record?.snapshot ?? null;
  if (snapshot?.importMode === 'server' && !complete(snapshot, now)) {
    warnings.add('D1_SNAPSHOT_INVALID');
    return null;
  }
  return snapshot;
}

function result(data, options, warnings, now = Date.now()) {
  const mode = data ? sourceMode(data) : null;
  const fallback = Boolean(options.fallback);
  const stale = !data || fallback || !fresh(data, now);
  const next = options.retryAfter ?? (mode === 'server' && !stale
    ? new Date(earliestTime(data) + FRESH_MS).toISOString() : new Date(now).toISOString());
  const body = {
    ok: Boolean(data), version: 9, serverManaged: true, sourceMode: mode,
    live: mode === 'server' && !stale, manual: mode === 'manual', browserImported: mode === 'browser',
    stale, cached: Boolean(data && options.cached), fallback, nextCheckAt: next,
    ...(data ? { data } : { message: 'EA verisi şu an yenilenemedi; gösterilebilecek doğrulanmış kayıt bulunamadı.' }),
  };
  const details = { state: options.state, lastSuccessfulAt: data?.fetchedAt ?? null };
  if (options.failedAt) details.failedAt = options.failedAt;
  if (options.retryAfter) details.retryAfter = options.retryAfter;
  if (options.lastError) details.lastError = options.lastError;
  if (warnings.size) details.storageWarning = [...warnings].join('; ');
  return { body, details, status: data ? 200 : 503 };
}

async function resolve(origin, db) {
  const warnings = new Set();
  const storage = { known: false, record: null };
  if (db) {
    try { storage.record = await readManualSnapshot(db, { strict: true }); storage.known = true; }
    catch { warnings.add('D1_READ_FAILED'); }
  } else warnings.add('D1_NOT_CONFIGURED');
  let cache = null;
  try { cache = globalThis.caches?.default ?? null; } catch { /* Cache may be unavailable locally. */ }
  if (!cache) warnings.add('CACHE_UNAVAILABLE');
  const goodKey = cacheKey(origin, 'server-last-good');
  const failureKey = cacheKey(origin, 'server-cooldown');
  const [entry, failure] = await Promise.all([
    getCache(cache, goodKey, warnings), getCache(cache, failureKey, warnings),
  ]);
  const now = Date.now();
  let baseline = storedData(storage.record, now, warnings);
  let baselineState = 'stored-server';
  if (cacheMatchesRecord(entry, storage) && entry.data?.importMode === 'server' && complete(entry.data, now) &&
      (!baseline || !Number.isFinite(stamp(baseline.fetchedAt)) || stamp(entry.data.fetchedAt) > stamp(baseline.fetchedAt))) {
    baseline = entry.data; baselineState = 'fresh-cache';
    if (db && !entry.persisted) warnings.add('D1_WRITE_PENDING');
  }
  if (baseline?.importMode === 'server' && complete(baseline, now) && fresh(baseline, now)) {
    return result(baseline, { state: baselineState, cached: true }, warnings, now);
  }
  if (cooldownActive(failure, now)) {
    return result(baseline, { state: 'cooldown', cached: true, fallback: true,
      failedAt: failure.failedAt, retryAfter: failure.retryAfter, lastError: safeError(failure.error) }, warnings, now);
  }

  let snapshot;
  try {
    // Always fetch all three current sources; never blend a partial response with old data.
    snapshot = await fetchEAData(null);
    verifyIncoming(snapshot, baseline, Date.now());
  } catch (error) {
    // An import may finish while EA is unavailable. Give that newer D1 revision
    // priority even when it intentionally starts a new season with fewer games.
    if (db) {
      try {
        const latest = await readManualSnapshot(db, { strict: true });
        const current = storedData(latest, Date.now(), warnings);
        const startingRevision = storage.known ? storage.record?.updatedAt ?? null : entry?.revision;
        if (current && (latest.updatedAt !== startingRevision || !baseline ||
            stamp(current.fetchedAt) > stamp(baseline.fetchedAt))) baseline = current;
      } catch { warnings.add('D1_READ_FAILED'); }
    }
    const failedAt = new Date().toISOString();
    const retryAfter = new Date(stamp(failedAt) + COOLDOWN_MS).toISOString();
    const cleaned = safeError(error);
    await putCache(cache, failureKey, { version: 9, failedAt, retryAfter, error: cleaned }, COOLDOWN_MS / 1000, warnings);
    return result(baseline, { state: 'fetch-failed', cached: true, fallback: true,
      failedAt, retryAfter, lastError: cleaned }, warnings);
  }

  snapshot = { ...snapshot, importMode: 'server', collectedAt: null, warnings: [], source: SOURCE };
  let revision = storage.known ? storage.record?.updatedAt ?? null : null;
  let persisted = false;
  if (db && storage.known) {
    try { revision = await writeManualSnapshot(db, snapshot, revision); persisted = true; }
    catch (error) {
      if (error?.code === 'IMPORT_CONFLICT') {
        // A manual/browser import (including a season reset) won the race.
        // Never cache the superseded fetch result or perform a second EA request.
        let latest = null;
        try { latest = await readManualSnapshot(db, { strict: true }); }
        catch { warnings.add('D1_READ_FAILED'); }
        const current = storedData(latest, Date.now(), warnings);
        if (current) return result(current, { state: 'conflict', cached: true }, warnings);
        warnings.add('D1_CONFLICT_UNRESOLVED');
        return result(baseline, { state: 'conflict', cached: true, fallback: true }, warnings);
      }
      warnings.add('D1_WRITE_FAILED');
    }
  }
  await putCache(cache, goodKey, { version: 9, data: snapshot, revision, persisted }, LAST_GOOD_SECONDS, warnings);
  return result(snapshot, { state: 'updated', cached: false }, warnings);
}

/** Coalescing is local to this Worker isolate, not a global request/rate limit. */
export async function getServerManagedClub(requestUrl, db) {
  const origin = new URL(requestUrl).origin;
  const existing = inFlight.get(origin);
  if (existing) return existing;
  const work = resolve(origin, db);
  inFlight.set(origin, work);
  try { return await work; }
  finally { if (inFlight.get(origin) === work) inFlight.delete(origin); }
}
