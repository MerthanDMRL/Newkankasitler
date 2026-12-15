/* Cloudflare Pages: request-driven automatic EA refresh with a last-good fallback. */
import { SEED } from '../../lib/season-seed.mjs';
import { getServerManagedClub } from '../../lib/server-sync.mjs';

const json = (body, status = 200) => Response.json(body, {
  status,
  headers: {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
  },
});

export async function onRequest({ request, env }) {
  if (request.method !== 'GET') return json({ ok: false, version: 10, serverManaged: true, message: 'Method not allowed' }, 405);
  // refresh=1 bypasses hourly freshness, subject to shared anti-spam/cooldown.
  const answer = await getServerManagedClub(request.url, env?.TRIBUN_DB, SEED);
  const debug = new URL(request.url).searchParams.get('debug') === '1';
  return json({ ...answer.body, ...(debug ? { debug: answer.details } : {}) }, answer.status);
}
