import {
  CLUB_ID, PLATFORM, normalizeOverall, normalizeMembers,
  normalizeMatches, prepareSnapshot,
} from './normalize.mjs';

const BASE = 'https://proclubs.ea.com/api/fc';
// EA's undocumented public endpoints can reject synthetic clients. These
// ordinary public-data GET requests use the same-origin XHR header shape
// documented by the EA FC Clubs community (no credentials or cookies).
const HEADERS = {
  'Accept': 'application/json',
  'Accept-Language': 'en-US,en;q=0.9',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
  'Sec-CH-UA': '"Google Chrome";v="141", "Not?A_Brand";v="8", "Chromium";v="141"',
  'Sec-Fetch-Site': 'same-origin',
  'Sec-Fetch-Mode': 'cors',
  'Sec-Fetch-Dest': 'empty',
  'Referer': 'https://proclubs.ea.com/',
};

// Retry only transient network/time-out/5xx failures once. No retries for
// forbidden/rate-limited requests or invalid JSON.
const TIMEOUT_MS = 12_000;
const RETRY_DELAY_MS = 500;
// Honor the upstream retry window, if one is explicitly provided.
function retryAtFrom(header, now = Date.now()) {
  if (!header) return 0;
  const raw = String(header).trim();
  const time = /^\d+$/.test(raw) ? now + Number(raw) * 1000 : Date.parse(raw);
  return Number.isFinite(time) && time > now && time <= 8640000000000000 ? time : 0;
}
async function requestEAOnce(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    let response;
    try {
      response = await fetch(url, { headers: HEADERS, signal: controller.signal, redirect: 'follow' });
    } catch (error) {
      const failure = new Error(controller.signal.aborted ? 'timeout after 12s' : 'network error');
      failure.transient = true;
      throw failure;
    }
    if (!response.ok) {
      const failure = new Error(`HTTP ${response.status}`);
      failure.status = response.status;
      failure.retryAt = retryAtFrom(response.headers.get('Retry-After'));
      failure.transient = [408, 500, 502, 503, 504].includes(response.status) && !failure.retryAt;
      // Record only bounded, safe response metadata in private function logs.
      // Never log cookies, response body, tokens, or user details.
      const clean = value => String(value || '').replace(/[^a-zA-Z0-9 ._:\/-]/g, '').slice(0, 100);
      console.warn('EA upstream response:', JSON.stringify({ endpoint: new URL(url).pathname,
        status: response.status, server: clean(response.headers.get('Server')),
        contentType: clean(response.headers.get('Content-Type')),
        retryAt: failure.retryAt ? new Date(failure.retryAt).toISOString() : null }));
      try { await response.body?.cancel(); } catch { /* The error is already known. */ }
      throw failure;
    }
    try { return await response.json(); }
    catch (error) {
      const failure = new Error(controller.signal.aborted ? 'timeout after 12s' : 'response JSON format invalid');
      failure.transient = controller.signal.aborted;
      throw failure;
    }
  } finally { clearTimeout(timeout); }
}
async function requestEA(path, extra) {
  const url = new URL(`${BASE}/${path}`);
  url.searchParams.set('platform', PLATFORM);
  for (const [key, value] of Object.entries(extra)) url.searchParams.set(key, String(value));
  for (let attempt = 0; attempt < 2; attempt++) {
    try { return await requestEAOnce(url); }
    catch (error) {
      if (attempt === 0 && error?.transient) {
        await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
        continue;
      }
      const failure = new Error(`${path}: ${error?.message || 'unknown fetch error'}`);
      failure.status = error?.status;
      failure.retryAt = error?.retryAt || 0;
      throw failure;
    }
  }
}

export async function fetchEAData(previous = null, { completeOnly = false } = {}) {
  const jobs = [
    {key:'overall', url:'clubs/overallStats', params:{clubIds:CLUB_ID}, normalize:normalizeOverall},
    {key:'members', url:'members/stats', params:{clubId:CLUB_ID}, normalize:normalizeMembers},
    {key:'matches', url:'clubs/matches', params:{clubIds:CLUB_ID, matchType:'leagueMatch', maxResultCount:10}, normalize:normalizeMatches},
  ];
  const run = async job => job.normalize(await requestEA(job.url, job.params));
  const combinedError = (errors, retryAt = 0) => Object.assign(new Error(errors.join('; ').slice(0, 500)), { retryAt });
  let results;
  if (completeOnly) {
    // For the automatic updater a partial snapshot is unusable. Check the
    // club first, and stop immediately if it is denied or invalid.
    let overall;
    try { overall = await run(jobs[0]); }
    catch (error) { throw combinedError([`overall: ${error?.message || 'EA unavailable'}`], error?.retryAt || 0); }
    results = [{status: 'fulfilled', value: overall}, ...await Promise.allSettled(jobs.slice(1).map(run))];
  } else {
    results = await Promise.allSettled(jobs.map(run));
  }
  const data = {previous,errors:[]};
  results.forEach((result,i) => {
    if (result.status==='fulfilled') data[jobs[i].key] = result.value;
    else data.errors.push(`${jobs[i].key}: ${result.reason?.message || 'EA unavailable'}`);
  });
  if ((completeOnly && data.errors.length) || !results.some(result => result.status === 'fulfilled')) {
    throw combinedError(data.errors, Math.max(0, ...results.map(result => result.status === 'rejected' ? (result.reason?.retryAt || 0) : 0)));
  }
  return prepareSnapshot(data);
}
