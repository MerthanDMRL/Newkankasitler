/*
 * Cloudflare Pages Function: GET /api/club
 * EA Clubs public data, with a last-known-good fallback and bounded retry cooldown.
 * GET /api/club?debug=1 includes safe diagnostics (no tokens/IP/secret values).
 */
import { fetchEAData } from '../../lib/ea.mjs';
import { readManualSnapshot } from '../../lib/manual.mjs';

const FRESH_SECONDS = 30 * 60;
const LAST_GOOD_SECONDS = 7 * 24 * 3600;
const FAILED_SECONDS = 10 * 60;

const json = (body, status = 200) => Response.json(body, {
  status,
  headers: {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
  },
});

function cacheKey(url, name) {
  const origin = new URL(url).origin;
  return new Request(`${origin}/__newkanka_cache__/${name}?v=2`, { method: 'GET' });
}
async function cacheGet(cache, key) {
  try {
    const result = await cache.match(key);
    if (!result || !result.ok) return null;
    return await result.json();
  } catch (error) {
    console.warn('Cloudflare cache read failed', error);
    return null;
  }
}
async function cachePut(cache, key, body, ttl, waitUntil) {
  const response = Response.json(body, {
    headers: { 'Cache-Control': `public, max-age=${ttl}`, 'X-Content-Type-Options': 'nosniff' },
  });
  const task = cache.put(key, response).catch(error => console.warn('Cloudflare cache write failed', error));
  if (typeof waitUntil === 'function') waitUntil(task);
  else await task;
}

// Don't expose headers, cookies, IPs, transport stack traces, or raw HTML to users.
function safeError(error) {
  const message = String(error?.message || error || 'unknown');
  const problems = message.split(';').map(entry => {
    const kind = /^(overall|members|matches)\s*:/i.exec(entry.trim())?.[1] || 'EA';
    const status = /HTTP\s+(\d{3})/.exec(entry)?.[1];
    if (status) return `${kind}: HTTP ${status}`;
    if (/abort|time.?out|timed.?out/i.test(entry)) return `${kind}: timeout`;
    if (/format|json|syntax/i.test(entry)) return `${kind}: response format`;
    if (/network|fetch|connection|tls|ssl|dns/i.test(entry)) return `${kind}: network error`;
    return `${kind}: unavailable`;
  });
  return problems.slice(0, 3).join('; ').slice(0, 180);
}

function respond(data, status, debug, details) {
  if (debug) data.debug = details;
  return json(data, status);
}

async function handleGet({ request, waitUntil, env }) {
  const debug = new URL(request.url).searchParams.get('debug') === '1';
  // When the administrator has saved verified public EA JSON, serve it first.
  // Never override manual data with 403-failing EA retries or stale edge caches.
  if (env?.TRIBUN_DB) {
    let imported;
    try { imported = await readManualSnapshot(env.TRIBUN_DB, { strict: true }); }
    catch {
      return respond({ ok:false, live:false, message:'Kaydedilmiş EA verisi şu an okunamıyor. Son görünen veriler korunuyor.' }, 503, debug,
        { state:'import-storage-unavailable' });
    }
    if (imported?.snapshot) {
      const browser = imported.snapshot.importMode === 'browser';
      const times = ['overall', 'members', 'matches'].map(section =>
        Date.parse(imported.snapshot.fetched?.[section] || imported.snapshot.fetchedAt || ''));
      const stale = times.some(time => !Number.isFinite(time) || Date.now() - time > FRESH_SECONDS * 1000);
      return respond({ ok:true, live:false, manual:!browser, browserImported:browser, stale, cached:true, data:imported.snapshot }, 200, debug,
        { state:browser?'browser-import':'manual', lastSuccessfulAt:imported.updatedAt, updatedSections:imported.snapshot.fetched });
    }
  }
  let cache;
  try { cache = caches.default; }
  catch { cache = null; }
  const freshKey = cacheKey(request.url, 'fresh');
  const goodKey = cacheKey(request.url, 'last-good');
  // New name clears ONLY the old failure cooldown after this code update.
  // Preserves last-good and fresh caches, so we never erase known-good stats.
  const failureKey = cacheKey(request.url, 'failure-cooldown-v3');

  if (cache) {
    const fresh = await cacheGet(cache, freshKey);
    if (fresh?.data) return respond({ ok:true, live:true, cached:true, data:fresh.data }, 200, debug,
      { state:'fresh-cache', lastSuccessfulAt:fresh.data.fetchedAt ?? null });
  }
  const last = cache ? await cacheGet(cache, goodKey) : null;
  if (cache) {
    const failure = await cacheGet(cache, failureKey);
    if (failure?.cooldown) {
      const details = {
        state:'cooldown',
        lastSuccessfulAt:last?.data?.fetchedAt ?? null,
        failedAt:failure.failedAt ?? null,
        retryAfter:failure.retryAfter ?? null,
        lastError:failure.error ?? 'EA unavailable',
      };
      if (last?.data) return respond({ok:true, live:true, stale:true, cached:true, data:last.data}, 200, debug, details);
      return respond({ok:false, live:false, message:'EA endpoint temporarily unavailable.'}, 503, debug, details);
    }
  }
  try {
    const snapshot = await fetchEAData(last?.data ?? null);
    if (!snapshot || ![snapshot.overall, snapshot.members, snapshot.matches]
      .some(value => value !== null && value !== undefined)) throw new Error('no verified EA data');
    if (cache) {
      await cachePut(cache, goodKey, {data:snapshot}, LAST_GOOD_SECONDS, waitUntil);
      await cachePut(cache, freshKey, {data:snapshot}, FRESH_SECONDS, waitUntil);
    }
    return respond({ok:true, live:true, cached:false, data:snapshot}, 200, debug,
      {state:'updated', lastSuccessfulAt:snapshot.fetchedAt, warnings:snapshot.warnings || []});
  } catch (error) {
    const cleaned = safeError(error);
    console.error('EA service unavailable:', cleaned);
    const failedAt = new Date().toISOString();
    const retryAfter = new Date(Date.now() + FAILED_SECONDS * 1000).toISOString();
    if (cache) await cachePut(cache, failureKey,
      { cooldown:true, error:cleaned, failedAt, retryAfter }, FAILED_SECONDS, waitUntil);
    const details = {state:'fetch-failed', lastSuccessfulAt:last?.data?.fetchedAt ?? null,
      failedAt, retryAfter, lastError:cleaned};
    if (last?.data) return respond({ok:true, live:true, stale:true, cached:true, data:last.data}, 200, debug, details);
    return respond({ok:false, live:false, message:'EA unavailable; no verified snapshot received yet.'}, 503, debug, details);
  }
}

export async function onRequest({ request, ...ctx }) {
  if (request.method !== 'GET') return json({ok:false, message:'Method not allowed'}, 405);
  return handleGet({ request, ...ctx });
}
