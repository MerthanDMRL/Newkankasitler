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

async function requestEA(path, extra) {
  const url = new URL(`${BASE}/${path}`);
  url.searchParams.set('platform', PLATFORM);
  for (const [key, value] of Object.entries(extra)) url.searchParams.set(key, String(value));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(url, {
      headers: HEADERS, signal: controller.signal, redirect: 'follow',
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    const detail = controller.signal.aborted
      ? 'timeout after 9s'
      : error instanceof Error ? error.message : 'unknown fetch error';
    throw new Error(`${path}: ${detail}`);
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchEAData(previous = null) {
  const jobs = [
    {key:'overall', url:'clubs/overallStats', params:{clubIds:CLUB_ID}, normalize:normalizeOverall},
    {key:'members', url:'members/stats', params:{clubId:CLUB_ID}, normalize:normalizeMembers},
    {key:'matches', url:'clubs/matches', params:{clubIds:CLUB_ID, matchType:'leagueMatch', maxResultCount:10}, normalize:normalizeMatches},
  ];
  const results = await Promise.allSettled(jobs.map(async job => job.normalize(await requestEA(job.url,job.params))));
  const data = {previous,errors:[]};
  results.forEach((result,i) => {
    if (result.status==='fulfilled') data[jobs[i].key] = result.value;
    else data.errors.push(`${jobs[i].key}: ${result.reason?.message || 'EA unavailable'}`);
  });
  if (!results.some(result => result.status==='fulfilled')) {
    throw new Error(data.errors.join('; ').slice(0,500));
  }
  return prepareSnapshot(data);
}
