/** Request-driven EA refresh. Only complete snapshots can replace the last good data. */
import { fetchEAData } from './ea.mjs';
import { readManualSnapshot, writeManualSnapshot, ensureManualStorage } from './manual.mjs';
import { FRESH_MS, MANUAL_GAP_MS, readRefreshControl, acquireRefresh, releaseRefresh, failureDelay, nextAllowed } from './refresh-control.mjs';
import { CLUB_ID, PLATFORM } from './normalize.mjs';
import { preserveMatchDetails } from './detailed-import.mjs';

const FUTURE_SLOP_MS = 5 * 60_000;
const LAST_GOOD_SECONDS = 7 * 24 * 3600;
const SOURCE = 'EA Sports FC Clubs (sunucudan otomatik güncellendi)';
const SECTIONS = ['overall', 'members', 'matches'];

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

// Seed is a supplied historical snapshot, not a live EA fetch. Never regress a newer record.
function preferSnapshot(a, b) {
  if (!b) return a; if (!a) return b;
  const ap=a.overall?.played, bp=b.overall?.played;
  if (count(ap) && count(bp) && ap!==bp) return bp>ap?b:a;
  const am=latestMatch(a), bm=latestMatch(b);
  if(am!==bm) return bm>am?b:a;
  const at=stamp(a.fetchedAt), bt=stamp(b.fetchedAt);
  return !Number.isFinite(at) || bt>at ? b : a;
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
    if (/^D1: (write unavailable|refresh unavailable|refresh lock unavailable|unavailable)$/.test(text)) return text;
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
  const problem = options.lastError || '';
  const body = {
    ok: Boolean(data), version: 10, serverManaged: true, sourceMode: mode,
    live: mode === 'server' && !stale, manual: mode === 'manual', browserImported: mode === 'browser',
    stale, cached: Boolean(data && options.cached), fallback, nextCheckAt: next,
    refreshState: options.state, refreshIntervalMinutes: 60, connectionPolicy: "v10.1",
    ...(problem ? { refreshProblem: /^D1:/.test(problem) ? 'storage' : /HTTP 403/.test(problem) ? 'forbidden' : /HTTP 429/.test(problem) ? 'rate-limit' : /timeout/.test(problem) ? 'timeout' : 'upstream' } : {}),
    ...(options.attemptedAt ? { attemptedAt: options.attemptedAt } : {}),
    ...(data ? { data } : { message: 'EA verisi şu an yenilenemedi; gösterilebilecek doğrulanmış kayıt bulunamadı.' }),
  };
  const details = { state: options.state, lastSuccessfulAt: data?.fetchedAt ?? null };
  if (options.attemptedAt) details.attemptedAt = options.attemptedAt;
  if (options.failedAt) details.failedAt = options.failedAt;
  if (options.retryAfter) details.retryAfter = options.retryAfter;
  if (options.lastError) details.lastError = options.lastError;
  if (warnings.size) details.storageWarning = [...warnings].join('; ');
  return { body, details, status: data ? 200 : 503 };
}

function getEdgeCache(warnings) {
  let cache = null;
  try { cache = globalThis.caches?.default ?? null; } catch { /* unavailable */ }
  if (!cache) warnings.add('CACHE_UNAVAILABLE');
  return cache;
}
async function readBaseline(origin, db, warnings, seed = null) {
  const storage = { known: false, record: null };
  if (db) {
    try { storage.record = await readManualSnapshot(db, { strict: true }); storage.known = true; }
    catch { warnings.add('D1_READ_FAILED'); }
  } else warnings.add('D1_NOT_CONFIGURED');
  const cache = getEdgeCache(warnings);
  const goodKey = cacheKey(origin, 'server-last-good');
  const entry = await getCache(cache, goodKey, warnings);
  const now = Date.now();
  let baseline = storedData(storage.record, now, warnings);
  let baselineState = 'stored-server';
  if (cacheMatchesRecord(entry, storage) && complete(entry.data, now) &&
      (!baseline || !Number.isFinite(stamp(baseline.fetchedAt)) || stamp(entry.data.fetchedAt) > stamp(baseline.fetchedAt))) {
    baseline = entry.data; baselineState = 'fresh-cache';
  }
  // Keep a second copy of the last confirmed D1 snapshot in this data center.
  if (baseline && storage.known && storage.record && (!cacheMatchesRecord(entry, storage) || !complete(entry?.data, now))) {
    await putCache(cache, goodKey, { version: 9, data: baseline, revision: storage.record.updatedAt, persisted: true }, LAST_GOOD_SECONDS, warnings);
  }
  if (seed && complete(seed, now) && preferSnapshot(baseline, seed) === seed) {
    baseline = seed; baselineState = 'bundled-record';
  }
  return { storage, cache, goodKey, baseline, baselineState };
}
function nextISO(time) { return new Date(Math.max(time, Date.now())).toISOString(); }
function blockedResult(data, state, warnings, now) {
  const isFresh = data?.importMode === 'server' && fresh(data, now);
  if (state?.lease_until > now) {
    return result(data, { state: 'refreshing', cached: true, fallback: !isFresh, retryAfter: nextISO(state.lease_until) }, warnings, now);
  }
  if (state?.retry_after > now) {
    return result(data, { state: 'cooldown', cached: true, fallback: true, retryAfter: nextISO(state.retry_after), lastError: safeError(state.last_error) }, warnings, now);
  }
  return result(data, { state: 'rate-limited', cached: true, fallback: !isFresh, retryAfter: nextISO(nextAllowed(state)) }, warnings, now);
}
async function readNewer(db, oldRevision, baseline, warnings, seed = null) {
  if (!db) return baseline;
  try {
    const record = await readManualSnapshot(db, { strict: true });
    const current = storedData(record, Date.now(), warnings);
    if (current && (record.updatedAt !== oldRevision || !baseline || stamp(current.fetchedAt) > stamp(baseline.fetchedAt))) return seed && complete(seed, Date.now()) ? preferSnapshot(seed, current) : current;
  } catch { warnings.add('D1_READ_FAILED'); }
  return baseline;
}

async function resolve(origin, db, force, seed = null) {
  const warnings = new Set();
  const { storage, cache, goodKey, baselineState, baseline: saved } = await readBaseline(origin, db, warnings, seed);
  let baseline = saved;
  let now = Date.now();
  const isFresh = baseline?.importMode === 'server' && complete(baseline, now) && fresh(baseline, now);
  // D1 is the source of truth and the global rate limiter. Do not start a stampede
  // of upstream requests while the database is unavailable or not configured.
  if (!db || !storage.known) return result(baseline, { state: 'storage-unavailable', cached: true, fallback: true,
    retryAfter: nextISO(now + MANUAL_GAP_MS), lastError: 'D1: unavailable' }, warnings, now);

  let control;
  const token = crypto.randomUUID();
  try {
    control = await readRefreshControl(db);
    now = Date.now();
    // A successful hourly snapshot normally serves immediately. A failed
    // manual refresh may be retried once its shared cooldown has elapsed.
    if (!force && isFresh && !control?.last_error && !(control?.lease_until > now)) return result(baseline, { state: baselineState, cached: true }, warnings, now);
    if (nextAllowed(control) > now) {
      baseline = await readNewer(db, storage.record?.updatedAt ?? null, baseline, warnings, seed);
      return blockedResult(baseline, control, warnings, now);
    }
    if (!await acquireRefresh(db, now, token)) {
      control = await readRefreshControl(db, false);
      baseline = await readNewer(db, storage.record?.updatedAt ?? null, baseline, warnings, seed);
      return blockedResult(baseline, control, warnings, Date.now());
    }
  } catch (error) {
    warnings.add('D1_REFRESH_LOCK_FAILED');
    console.warn('EA refresh coordination unavailable:', error?.name || 'Error');
    return result(baseline, { state: 'storage-unavailable', cached: true, fallback: true,
      retryAfter: nextISO(Date.now() + MANUAL_GAP_MS), lastError: 'D1: refresh lock unavailable' }, warnings);
  }

  const attemptedAt = new Date(now).toISOString();
  let retryAfter = 0, lastError = '';
  let response;
  try {
    // Reread once after acquiring the lease: a previous refresh or admin import
    // may have completed since the initial read. Compare-and-swap on save.
    await ensureManualStorage(db);
    const latest = await readManualSnapshot(db, { strict: true });
    const revision = latest?.updatedAt ?? null;
    const latestData = storedData(latest, Date.now(), warnings);
    if (latestData && (revision !== storage.record?.updatedAt || !baseline)) baseline = seed && complete(seed, Date.now()) ? preferSnapshot(seed, latestData) : latestData;
    if (!force && !control?.last_error && baseline?.importMode === 'server' && complete(baseline, Date.now()) && fresh(baseline, Date.now())) {
      response = result(baseline, { state: 'stored-server', cached: true }, warnings);
      return response;
    }
    let snapshot;
    try {
      snapshot = await fetchEAData(null, { completeOnly: true });
      verifyIncoming(snapshot, baseline, Date.now());
    } catch (error) {
      lastError = safeError(error);
      retryAfter = Math.max(Date.now() + failureDelay(lastError), Number(error?.retryAt) || 0);
      baseline = await readNewer(db, revision, baseline, warnings, seed);
      console.warn('EA refresh failed:', lastError);
      response = result(baseline, { state: 'fetch-failed', cached: true, fallback: true, attemptedAt,
        failedAt: new Date().toISOString(), retryAfter: nextISO(retryAfter), lastError }, warnings);
      return response;
    }
    snapshot = { ...preserveMatchDetails(snapshot, baseline, seed), importMode: 'server', collectedAt: null, warnings: [], source: SOURCE };
    try {
      const savedRevision = await writeManualSnapshot(db, snapshot, revision);
      await putCache(cache, goodKey, { version: 9, data: snapshot, revision: savedRevision, persisted: true }, LAST_GOOD_SECONDS, warnings);
      response = result(snapshot, { state: 'updated', cached: false, attemptedAt }, warnings);
    } catch (error) {
      if (error?.code === 'IMPORT_CONFLICT') {
        const current = await readNewer(db, revision, baseline, warnings, seed);
        response = result(current, { state: 'conflict', cached: true, fallback: !current || !fresh(current, Date.now()), attemptedAt }, warnings);
      } else {
        warnings.add('D1_WRITE_FAILED');
        lastError = 'D1: write unavailable'; retryAfter = Date.now() + MANUAL_GAP_MS;
        // Do not replace a durable record by a non-durable result. The existing
        // snapshot stays visible, even if EA itself responded successfully.
        baseline = await readNewer(db, revision, baseline, warnings, seed);
        response = result(baseline, { state: 'storage-unavailable', cached: true, fallback: true, attemptedAt,
          retryAfter: nextISO(retryAfter), lastError }, warnings);
      }
    }
    return response;
  } catch (error) {
    warnings.add('D1_REFRESH_FAILED');
    lastError = 'D1: refresh unavailable'; retryAfter = Date.now() + MANUAL_GAP_MS;
    console.warn('EA refresh storage failure:', error?.name || 'Error');
    baseline = await readNewer(db, storage.record?.updatedAt ?? null, baseline, warnings, seed);
    response = result(baseline, { state: 'storage-unavailable', cached: true, fallback: true, attemptedAt,
      retryAfter: nextISO(retryAfter), lastError }, warnings);
    return response;
  } finally {
    try { await releaseRefresh(db, token, retryAfter, lastError); }
    catch (error) { console.warn('EA refresh lease release failed:', error?.name || 'Error'); }
  }
}

/** No cross-request I/O promises. A D1 conditional write owns each refresh. */
export async function getServerManagedClub(requestUrl, db, seed = null) {
  const url = new URL(requestUrl);
  try {
    if (url.searchParams.get('saved') === '1') {
      const warnings = new Set();
      const { baseline } = await readBaseline(url.origin, db, warnings, seed);
      return result(baseline, { state: 'saved-only', cached: true, fallback: true }, warnings);
    }
    return await resolve(url.origin, db, url.searchParams.get('refresh') === '1', seed);
  }
  catch (error) {
    console.error('EA unexpected refresh failure:', error?.name || 'Error', String(error?.message || '').slice(0, 180));
    const warnings = new Set(['UNEXPECTED_REFRESH_FAILURE']);
    let baseline = null;
    try { baseline = (await readBaseline(url.origin, db, warnings, seed)).baseline; }
    catch { warnings.add('FALLBACK_READ_FAILED'); }
    return result(baseline, { state: 'internal-fallback', cached: true, fallback: true,
      retryAfter: nextISO(Date.now() + MANUAL_GAP_MS), lastError: 'EA: internal error' }, warnings);
  }
}
