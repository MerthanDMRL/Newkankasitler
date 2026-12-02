/*
 * Cloudflare Pages Function: GET /api/club
 * Read-only public club data, fetched from unofficial EA FC endpoints.
 * Costs NO additional Pages deployments when match data changes.
 * Uses Cloudflare's edge Cache API. No KV, paid DB or API key required.
 * Each Cloudflare data center may keep its own cache; never claim an SLA.
 */
import { fetchEAData } from '../../lib/ea.mjs';

const FRESH_SECONDS = 30 * 60;    // 30 minutes, one EA check per active edge cache
const LAST_GOOD_SECONDS = 7 * 24 * 3600;
const FAILED_SECONDS = 10 * 60;   // back off on blocked / failing EA endpoints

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
  return new Request(`${origin}/__newkanka_cache__/${name}?v=2`, {method: 'GET'});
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
    headers: {'Cache-Control': `public, max-age=${ttl}`, 'X-Content-Type-Options': 'nosniff'},
  });
  const work = cache.put(key, response).catch(err => console.warn('Cloudflare cache write failed', err));
  if (typeof waitUntil === 'function') waitUntil(work);
  else await work;
}

async function handleGet({request, waitUntil}) {
  let cache;
  try { cache = caches.default; }
  catch { cache = null; }
  const freshKey = cacheKey(request.url, 'fresh');
  const goodKey = cacheKey(request.url, 'last-good');
  const failureKey = cacheKey(request.url, 'failure-cooldown');

  // Intentionally ignore ?refresh=1 inside the cooldown. Otherwise each
  // visitor could force EA requests and exhaust the free worker quota.
  if (cache) {
    const fresh = await cacheGet(cache, freshKey);
    if (fresh?.data) return json({ok:true, live:true, cached:true, data:fresh.data});
  }
  const last = cache ? await cacheGet(cache, goodKey) : null;
  if (cache) {
    const failure = await cacheGet(cache, failureKey);
    if (failure?.cooldown) {
      if (last?.data) return json({ok:true, live:true, stale:true, cached:true, data:last.data});
      return json({ok:false, live:false, message:'EA endpoint is temporarily unreachable. Please try later.'}, 503);
    }
  }
  try {
    const snapshot = await fetchEAData(last?.data ?? null);
    if (!snapshot || ![snapshot.overall, snapshot.members, snapshot.matches]
      .some(v => v !== null && v !== undefined)) throw new Error('no verified EA data');
    if (cache) {
      await cachePut(cache, goodKey, {data:snapshot}, LAST_GOOD_SECONDS, waitUntil);
      await cachePut(cache, freshKey, {data:snapshot}, FRESH_SECONDS, waitUntil);
    }
    return json({ok:true, live:true, cached:false, data:snapshot});
  } catch (error) {
    console.error('EA service unavailable:', String(error?.message || error).slice(0,500));
    if (cache) await cachePut(cache, failureKey, {cooldown:true}, FAILED_SECONDS, waitUntil);
    if (last?.data) return json({ok:true, live:true, stale:true, cached:true, data:last.data});
    return json({ok:false, live:false,
      message:'EA is unavailable; no verified snapshot has been received yet.'}, 503);
  }
}

export async function onRequest({request, ...ctx}) {
  if (request.method !== 'GET') return json({ok:false, message:'Method not allowed'}, 405);
  return handleGet({request, ...ctx});
}
