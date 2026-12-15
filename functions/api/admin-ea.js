/** Authenticated EA import from the site's admin page or its browser helper. */
import { assembleManualSnapshot, ensureManualStorage, ImportError, readManualSnapshot, writeManualSnapshot } from '../../lib/manual.mjs';

import { SEED } from '../../lib/season-seed.mjs';
import { detailSummary, validateDetailCapture, preserveMatchDetails } from '../../lib/detailed-import.mjs';

const VERSION = 10;
const MAX_BODY_BYTES = 450_000;
const extensionOrigin = request => {
  const origin = request.headers.get('Origin') || '';
  return /^chrome-extension:\/\/[a-p]{32}$/.test(origin) ? origin : null;
};
const permittedOrigin = request => {
  const origin = request.headers.get('Origin');
  return !origin || origin === new URL(request.url).origin || Boolean(extensionOrigin(request));
};
function headers(request) {
  const result = {
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  };
  // Host-permitted extension requests generally don't need CORS. This narrow response
  // also supports extension preflight; arbitrary web origins are never reflected.
  const origin = extensionOrigin(request);
  if (origin) { result['Access-Control-Allow-Origin'] = origin; result.Vary = 'Origin'; }
  return result;
}
const json = (request, data, status = 200) => Response.json(data, { status, headers: headers(request) });
const fail = (request, message, status = 400, code) => json(request, { ok: false, message, ...(code ? { code } : {}) }, status);

async function hashKey(key) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}
function equalHash(left, right) {
  let difference = 0;
  for (let i = 0; i < 64; i++) difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return difference === 0;
}
async function readBody(request) {
  if (Number(request.headers.get('Content-Length') || 0) > MAX_BODY_BYTES) throw new ImportError('Veri çok büyük.', 413);
  if (!request.body) throw new ImportError('JSON gövdesi eksik.');
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0, content = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new ImportError('Veri çok büyük.', 413);
      }
      content += decoder.decode(value, { stream: true });
    }
    content += decoder.decode();
  } finally { reader.releaseLock(); }
  let payload;
  try { payload = JSON.parse(content); }
  catch { throw new ImportError('JSON okunamadı.'); }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new ImportError('Geçersiz veri biçimi.');
  return payload;
}
async function oldCacheSnapshot(request) {
  try {
    const key = new Request(`${new URL(request.url).origin}/__newkanka_cache__/last-good?v=2`);
    const saved = await caches.default.match(key);
    if (saved?.ok) return (await saved.json()).data ?? null;
  } catch { /* A cache miss must not make an otherwise complete import fail. */ }
  return null;
}
function status(previous, configured, extras = {}) {
  return {
    ok: true, version: VERSION, browserImport: true, detailImportVersion: 1, serverManaged: true, configured, ready: Boolean(previous),
    updatedAt: previous?.updatedAt ?? null, importMode: previous?.snapshot.importMode ?? null,
    fetched: previous?.snapshot.fetched ?? null, details: detailSummary(previous?.snapshot), ...extras,
  };
}
function preflight(request) {
  const method = request.headers.get('Access-Control-Request-Method');
  const requested = (request.headers.get('Access-Control-Request-Headers') || '')
    .split(',').map(name => name.trim().toLowerCase()).filter(Boolean);
  if (!extensionOrigin(request) || !['GET', 'POST'].includes(method) ||
      requested.some(name => !['content-type', 'x-kanka-admin-hash'].includes(name))) {
    return fail(request, 'Bu istek desteklenmiyor.', 403);
  }
  return new Response(null, { status: 204, headers: {
    ...headers(request), 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Kanka-Admin-Hash',
    'Access-Control-Max-Age': '600',
  } });
}

export async function onRequest({ request, env }) {
  const db = env?.TRIBUN_DB;
  const configured = Boolean(db && env?.EA_ADMIN_KEY && String(env.EA_ADMIN_KEY).length >= 14);
  if (request.method === 'OPTIONS') return preflight(request);
  if (request.method === 'GET') {
    if (!db) return json(request, status(null, false, { message: 'TRIBUN_DB adlı D1 bağlantısı bulunamadı.' }));
    try { return json(request, status(await readManualSnapshot(db, { strict: true }), configured)); }
    catch (error) { return fail(request, error.message, 503, 'STORAGE_UNAVAILABLE'); }
  }
  if (request.method !== 'POST') return fail(request, 'Bu işlem desteklenmiyor.', 405);
  if (!permittedOrigin(request)) return fail(request, 'Bu istek farklı bir web sitesinden gönderilemez.', 403, 'ORIGIN_REJECTED');
  if (!db) return fail(request, 'Cloudflare TRIBUN_DB bağlantısı eksik.', 503, 'NOT_CONFIGURED');
  if (!configured) return fail(request, 'EA_ADMIN_KEY ayarlanmamış veya 14 karakterden kısa.', 503, 'NOT_CONFIGURED');
  const suppliedHash = (request.headers.get('X-Kanka-Admin-Hash') || '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(suppliedHash) || !equalHash(suppliedHash, await hashKey(String(env.EA_ADMIN_KEY)))) {
    return fail(request, 'Yönetici şifresi yanlış.', 403, 'AUTH_FAILED');
  }
  if ((request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase() !== 'application/json') {
    return fail(request, 'JSON isteniyor.', 415);
  }
  try {
    const payload = await readBody(request);
    if (payload.action !== undefined && payload.action !== 'check') throw new ImportError('Bilinmeyen işlem.');
    if (payload.action === 'check') {
      await ensureManualStorage(db);
      return json(request, status(await readManualSnapshot(db, { strict: true }), true, { storageReady: true }));
    }
    if (payload.detailImportVersion !== undefined && (payload.detailImportVersion !== 1 || payload.mode !== 'browser')) throw new ImportError('Geçersiz detay aktarım sürümü.');
    const previous = await readManualSnapshot(db, { strict: true });
    const fallback = previous?.snapshot ?? await oldCacheSnapshot(request);
    const result = assembleManualSnapshot({
      overall: payload.overall, members: payload.members, matches: payload.matches,
      mode: payload.mode ?? 'manual', collectedAt: payload.collectedAt, baseline: fallback,
    }, previous?.snapshot ?? null);
    if (!result.snapshot.overall || !Array.isArray(result.snapshot.members) || !Array.isArray(result.snapshot.matches)) {
      throw new ImportError('Ilk aktarimda Takim, Oyuncular ve Maclar alanlarinin ucunu de doldur. Eksik aktarim kaydedilmedi.');
    }
    if (payload.detailImportVersion === 1) {
      const invalid = validateDetailCapture(result.snapshot, SEED, fallback);
      if (invalid) throw new ImportError(invalid.message, 409, invalid.code);
    }
    result.snapshot = preserveMatchDetails(result.snapshot, previous?.snapshot, SEED);
    // Keep V7 manual imports usable, including a first import without a preceding check.
    await ensureManualStorage(db);
    const updatedAt = await writeManualSnapshot(db, result.snapshot, previous?.updatedAt ?? null);
    return json(request, {
      ok: true, version: VERSION, browserImport: true, detailImportVersion: 1, serverManaged: true,
      details: detailSummary(result.snapshot),
      message: 'EA verileri kaydedildi. Site yeni verileri gösterecek.',
      updatedAt, importMode: result.snapshot.importMode, updatedSections: result.changed,
      summary: { played: result.snapshot.overall.played, members: result.snapshot.members.length, matches: result.snapshot.matches.length },
      fetched: result.snapshot.fetched,
    });
  } catch (error) {
    if (error instanceof ImportError) return fail(request, error.message, error.status, error.code);
    console.error('EA import could not be completed.');
    return fail(request, 'EA aktarımı tamamlanamadı. Mevcut kayıt durumunu yönetici panelinden kontrol et.', 503, 'IMPORT_UNAVAILABLE');
  }
}
