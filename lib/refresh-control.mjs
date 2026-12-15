/* One persistent refresh lease shared across Pages requests and locations. */
export const FRESH_MS = 60 * 60_000;
export const MANUAL_GAP_MS = 60_000;
export const COOLDOWN_MS = 5 * 60_000;
export const BLOCKED_COOLDOWN_MS = 60 * 60_000;
export const LEASE_MS = 120_000;
const CREATE = `CREATE TABLE IF NOT EXISTS ea_refresh_control (
  id INTEGER PRIMARY KEY CHECK(id = 1), token TEXT NOT NULL,
  lease_until INTEGER NOT NULL, last_attempt_at INTEGER NOT NULL,
  retry_after INTEGER NOT NULL, last_error TEXT NOT NULL
)`;
const READ = 'SELECT token, lease_until, last_attempt_at, retry_after, last_error FROM ea_refresh_control WHERE id = 1';
const missing = error => /no such table\s*:\s*ea_refresh_control/i.test(String(error?.message || ''));
export async function readRefreshControl(db, create = true) {
  try { return await db.prepare(READ).first(); }
  catch (error) {
    if (!create || !missing(error)) throw error;
    const result = await db.prepare(CREATE).run();
    if (result?.success !== true) throw new Error('EA refresh control schema failed');
    return await db.prepare(READ).first();
  }
}
export async function acquireRefresh(db, now, token) {
  // Check and acquire in ONE atomic statement, not SELECT then UPDATE.
  const result = await db.prepare(`INSERT INTO ea_refresh_control
    (id, token, lease_until, last_attempt_at, retry_after, last_error)
    VALUES (1, ?, ?, ?, 0, '')
    ON CONFLICT(id) DO UPDATE SET token=excluded.token, lease_until=excluded.lease_until,
      last_attempt_at=excluded.last_attempt_at
    WHERE ea_refresh_control.lease_until <= ?
      AND ea_refresh_control.last_attempt_at <= ?
      AND ea_refresh_control.retry_after <= ?`)
    .bind(token, now + LEASE_MS, now, now, now - MANUAL_GAP_MS, now).run();
  if (result?.success !== true || !Number.isInteger(result.meta?.changes)) throw new Error('EA refresh lock not confirmed');
  return result.meta.changes === 1;
}
export async function releaseRefresh(db, token, retryAfter = 0, error = '') {
  const result = await db.prepare(`UPDATE ea_refresh_control SET token='', lease_until=0,
    retry_after=?, last_error=? WHERE id=1 AND token=?`)
    .bind(retryAfter, error.slice(0, 180), token).run();
  if (result?.success !== true) throw new Error('EA refresh lock release not confirmed');
}
export const failureDelay = error => /HTTP (?:403|429)\b/.test(error) ? BLOCKED_COOLDOWN_MS : COOLDOWN_MS;
export const nextAllowed = state => Math.max(state?.lease_until || 0, state?.retry_after || 0, (state?.last_attempt_at || 0) + MANUAL_GAP_MS);
