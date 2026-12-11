/** Read-only administrator diagnostic: use the deployed EA client's real request profile. */
import { fetchEAData } from '../../lib/ea.mjs';

const SECTIONS = ['overall', 'members', 'matches'];
const LABELS = { overall: 'Takım', members: 'Oyuncular', matches: 'Maçlar' };
const PATHS = { overall: 'clubs/overallStats', members: 'members/stats', matches: 'clubs/matches' };
const COOLDOWN_MS = 60_000;
const MAX_BODY_BYTES = 1024;
const TECHNICAL_NOTE = 'Bu test yayındaki EA istemcisinin normalleştirilmiş çıktısını kontrol eder. Ham HTTP başarı kodları ve ham overallStats yanıtındaki kulüp kimliği bu yardımcıdan alınamadığı için ayrıca doğrulanmış sayılmaz.';
// Best-effort guard for this running isolate only; it is not a global rate limiter.
let running = false;
let nextAllowedAt = 0;

const baseHeaders = () => ({
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
});
const json = (value, status = 200, extraHeaders = {}) => Response.json(value, {
  status, headers: { ...baseHeaders(), ...extraHeaders },
});
const failure = (message, status, extras = {}) => json({ ok: false, ran: false, allPassed: false, message, ...extras }, status);

async function hashKey(key) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}
function equalHash(a, b) {
  let difference = 0;
  for (let index = 0; index < 64; index++) difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return difference === 0;
}

async function validBody(request) {
  if (Number(request.headers.get('Content-Length') || 0) > MAX_BODY_BYTES || !request.body) return false;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0, text = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) { await reader.cancel(); return false; }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    const data = JSON.parse(text);
    // No administrator-supplied URL, request headers or source selection is accepted.
    return data !== null && typeof data === 'object' && !Array.isArray(data) && Object.keys(data).length === 0;
  } catch { return false; }
  finally { reader.releaseLock(); }
}

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const nonnegativeInteger = value => Number.isSafeInteger(value) && value >= 0;
const optionalNumber = value => value === null || value === undefined || (typeof value === 'number' && Number.isFinite(value) && value >= 0);

function validSection(key, value) {
  if (key === 'overall') {
    return record(value) && value.played > 0 &&
      ['played', 'wins', 'draws', 'losses', 'goals'].every(field => nonnegativeInteger(value[field])) &&
      value.wins + value.draws + value.losses <= value.played &&
      optionalNumber(value.goalsAgainst) && optionalNumber(value.skillRating);
  }
  if (key === 'members') {
    return Array.isArray(value) && value.length > 0 && value.length <= 100 && value.every(player =>
      record(player) && typeof player.name === 'string' && player.name.trim().length > 0 &&
      ['played', 'goals', 'assists'].every(field => nonnegativeInteger(player[field])) &&
      ['rating', 'overall', 'motm', 'shotSuccessRate', 'passesMade', 'tacklesMade', 'redCards'].every(field => optionalNumber(player[field])));
  }
  return Array.isArray(value) && value.length > 0 && value.length <= 10 && value.every(match =>
    record(match) && typeof match.id === 'string' && match.id.length > 0 &&
    Number.isSafeInteger(match.timestamp) && match.timestamp > 0 &&
    nonnegativeInteger(match.goals) && nonnegativeInteger(match.conceded) &&
    typeof match.opponent === 'string' && match.opponent.trim().length > 0 && ['G', 'B', 'M'].includes(match.result));
}

function errorParts(values) {
  const result = {};
  for (const value of values) {
    if (typeof value !== 'string') continue;
    for (const part of value.slice(0, 4000).split(';')) {
      const match = /^(overall|members|matches)\s*:\s*([\s\S]*)$/.exec(part.trim());
      if (match && result[match[1]] === undefined) result[match[1]] = match[2];
    }
  }
  return result;
}

function safeProblem(key, text) {
  let message = String(text || '').slice(0, 4000).trim();
  const prefix = PATHS[key] + ':';
  if (message.startsWith(prefix)) message = message.slice(prefix.length).trim();
  // Recognize only the client's exact HTTP error form, never a code embedded in HTML.
  const http = /^HTTP\s+([1-5][0-9]{2})$/.exec(message);
  if (http) {
    const status = Number(http[1]);
    return { state: 'http-error', httpStatus: status, message: status === 403
      ? 'EA sunucudan gelen isteği reddetti (HTTP 403).'
      : status === 429 ? 'EA istek sınırı bildirdi (HTTP 429).'
      : 'EA HTTP ' + status + ' döndürdü.' };
  }
  if (/abort|time.?out|timed.?out/i.test(message)) return { state: 'timeout', httpStatus: null, message: 'EA yanıtı zaman sınırı içinde alınamadı.' };
  if (/json|format|syntax|unexpected token|unexpected end/i.test(message)) return { state: 'invalid-data', httpStatus: null, message: 'EA yanıtı beklenen veri biçiminde okunamadı.' };
  if (/network|fetch|connection|tls|ssl|dns/i.test(message)) return { state: 'network-error', httpStatus: null, message: 'EA bağlantısı kurulamadı.' };
  return { state: 'unavailable', httpStatus: null, message: 'Bu kaynaktan doğrulanabilir veri alınamadı.' };
}

function summarize(key, data) {
  if (key === 'overall') return { played: data.played, wins: data.wins, draws: data.draws, losses: data.losses };
  return { count: data.length };
}

function makeReport(snapshot, thrown, startedAt) {
  const warnings = Array.isArray(snapshot?.warnings) ? snapshot.warnings : [];
  const problems = errorParts(thrown ? [String(thrown?.message || thrown)] : warnings);
  const results = SECTIONS.map(key => {
    const base = { key, label: LABELS[key] };
    if (thrown || problems[key] !== undefined) return { ...base, ok: false, ...safeProblem(key, problems[key]) };
    const value = snapshot?.[key];
    if (!validSection(key, value)) return { ...base, ok: false, state: 'invalid-data', httpStatus: null,
      message: 'Veri boş, eksik veya sayısal olarak geçersiz.' };
    return { ...base, ok: true, state: 'valid-data', httpStatus: null,
      message: 'Geçerli veri alındı.', summary: summarize(key, value) };
  });
  const warningFree = Array.isArray(snapshot?.warnings) && warnings.length === 0;
  const allPassed = !thrown && warningFree && results.every(item => item.ok);
  return {
    ok: allPassed, ran: true, allPassed, execution: 'cloudflare-pages',
    testedAt: new Date().toISOString(), durationMs: Math.max(0, Date.now() - startedAt),
    results, savedDataChanged: false,
    message: allPassed ? 'Üç kaynaktan da geçerli veri alındı. Kayıtlı veriler değiştirilmedi.'
      : 'Sunucu erişimi üç kaynak için birlikte doğrulanamadı. Kayıtlı veriler değiştirilmedi.',
    warning: !thrown && !warningFree ? 'EA istemcisi uyarı döndürdü; test tam başarılı sayılmadı.' : null,
    technicalNote: TECHNICAL_NOTE,
    retryAfterSeconds: Math.max(0, Math.ceil((nextAllowedAt - Date.now()) / 1000)),
  };
}

function htmlPage() {
  const nonce = crypto.randomUUID().replaceAll('-', '');
  const html = `<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Newkankasitle · Sunucudan EA testi</title>
<style nonce="${nonce}">
:root{font-family:system-ui,Arial,sans-serif;color:#f3f1e9;background:#10110f;color-scheme:dark}*{box-sizing:border-box}body{margin:0;padding:30px 18px}main{max-width:760px;margin:0 auto}a{color:#f5cf65}header{display:flex;gap:16px;justify-content:space-between;align-items:center;flex-wrap:wrap}header strong{color:#f5cf65;letter-spacing:1px}h1{font-size:clamp(25px,5vw,37px);margin:28px 0 12px}p{color:#c8c8bf;line-height:1.65}form,section{background:#191b17;border:1px solid #3a3d31;border-radius:15px;padding:22px;margin:20px 0}label{display:block;font-weight:700;margin-bottom:10px}input{width:100%;background:#0e100c;border:1px solid #62664e;border-radius:9px;padding:13px;color:#fff;font-size:16px}button{border:0;border-radius:9px;background:#f5cf65;color:#17180f;padding:13px 18px;font-size:15px;font-weight:750;cursor:pointer;margin-top:15px}button:disabled{opacity:.55;cursor:wait}small{display:block;color:#b8bcb0;line-height:1.5;margin-top:9px}pre{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.65;font:14px/1.7 ui-monospace,Consolas,monospace;margin:0;color:#e2e8d8}#copy{background:#34392c;color:#e8efd9}#state{min-height:25px;color:#f5cf65}footer{color:#aeb4a4;font-size:12px;line-height:1.6}details{margin-top:20px}summary{cursor:pointer}input:focus-visible,button:focus-visible,a:focus-visible{outline:2px solid #f5cf65;outline-offset:3px}
</style></head><body><main>
<header><strong>NEWKANKASITLE</strong><a href="/yonetici.html">Yönetici paneline dön</a></header>
<h1>Sunucudan EA bağlantısını test et</h1>
<p>Bu kontrol EA'ya Cloudflare sunucusundan gider. EA sekmesi veya tarayıcı eklentisi gerekmez. Takım, oyuncu ve maç kaynakları birer kez kontrol edilir.</p>
<form id="testForm" method="post" action="/api/ea-server-test" autocomplete="off">
<label for="adminKey">Yönetici şifresi (EA_ADMIN_KEY)</label>
<input id="adminKey" type="password" minlength="14" required autocomplete="off" spellcheck="false" placeholder="Cloudflare'da tanımlı yönetici şifren">
<small>Şifre kaydedilmez. Test başladığında giriş alanı temizlenir.</small>
<button id="run" type="submit">Sunucudan bağlantıyı test et</button>
<p id="state" role="status" aria-live="polite"></p></form>
<section aria-labelledby="reportTitle"><h2 id="reportTitle">Test raporu</h2><pre id="report">Henüz test yapılmadı.</pre><button id="copy" type="button" disabled>Raporu kopyala</button></section>
<footer>Bu sayfa kayıtlı takım verilerini, D1 tablolarını, uygulama önbelleğini veya otomatik güncelleme ayarını değiştirmez. Sonuç, testin yapıldığı andaki sunucu erişimini gösterir. Yeni test için en az 60 saniye bekle.</footer>
<details><summary>Teknik not</summary><p>${TECHNICAL_NOTE}</p></details>
</main><script nonce="${nonce}">
(() => {
'use strict';
const form = document.getElementById('testForm');
const input = document.getElementById('adminKey');
const button = document.getElementById('run');
const state = document.getElementById('state');
const report = document.getElementById('report');
const copyButton = document.getElementById('copy');
let busy = false, lockedUntil = 0, ticker;
function refreshButton() {
  const remaining = Math.max(0, Math.ceil((lockedUntil - Date.now()) / 1000));
  button.disabled = busy || remaining > 0;
  button.textContent = busy ? 'Sunucudan kontrol ediliyor…' : remaining > 0 ? 'Yeni test için ' + remaining + ' sn' : 'Sunucudan bağlantıyı test et';
  if (!busy && remaining === 0 && ticker) { clearInterval(ticker); ticker = null; }
}
function lock(seconds) {
  lockedUntil = Math.max(lockedUntil, Date.now() + seconds * 1000);
  if (!ticker) ticker = setInterval(refreshButton, 1000);
  refreshButton();
}
function reportText(data) {
  const lines = ['Newkankasitle — Cloudflare sunucu testi', 'Test zamanı: ' + new Date(data.testedAt).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' }) + ' (TSİ)', ''];
  for (const item of data.results) {
    let line = item.label + ': ' + item.message;
    if (item.ok && item.key === 'overall') line += ' ' + item.summary.played + ' maç; ' + item.summary.wins + 'G / ' + item.summary.draws + 'B / ' + item.summary.losses + 'M.';
    else if (item.ok) line += ' ' + item.summary.count + (item.key === 'members' ? ' oyuncu.' : ' maç.');
    lines.push(line);
  }
  lines.push('', 'SONUÇ: ' + data.message);
  if (data.warning) lines.push(data.warning);
  lines.push('Süre: ' + data.durationMs + ' ms', '', data.technicalNote);
  return lines.join(String.fromCharCode(10));
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || Date.now() < lockedUntil) return;
  let secret = input.value;
  input.value = '';
  if (secret.length < 14) { state.textContent = 'Yönetici şifresi en az 14 karakter olmalı.'; return; }
  busy = true;
  lock(60);
  copyButton.disabled = true;
  state.textContent = 'Cloudflare üzerinden üç EA kaynağı kontrol ediliyor…';
  report.textContent = 'Yanıt bekleniyor…';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)));
    secret = '';
    const hash = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
    const response = await fetch('/api/ea-server-test', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Kanka-Admin-Hash': hash }, body: '{}', cache: 'no-store', redirect: 'error', credentials: 'omit', signal: controller.signal });
    const data = await response.json();
    if (Number.isFinite(data.retryAfterSeconds)) lock(Math.max(0, Math.min(60, data.retryAfterSeconds)));
    if (!response.ok || !data.ran || !Array.isArray(data.results)) throw new Error(data.message || 'Sunucu testi tamamlanamadı.');
    report.textContent = reportText(data);
    state.textContent = data.allPassed ? 'Üç kaynak da veri döndürdü.' : 'Test tamamlandı; en az bir kaynak doğrulanamadı.';
    copyButton.disabled = false;
  } catch (error) {
    const message = error.name === 'AbortError' ? 'Test sonucu zamanında alınamadı. Yeni denemeden önce 60 saniyelik sürenin bitmesini bekle.' : 'Test sonucu alınamadı: ' + error.message;
    state.textContent = message;
    report.textContent = message;
  } finally { secret = ''; clearTimeout(timeout); busy = false; refreshButton(); }
});
copyButton.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(report.textContent); state.textContent = 'Rapor kopyalandı.'; }
  catch { state.textContent = 'Rapor metnini seçip Ctrl+C ile kopyalayabilirsin.'; }
});
})();
</script></body></html>`;
  return new Response(html, { headers: {
    ...baseHeaders(), 'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': "default-src 'none'; script-src 'nonce-" + nonce + "'; style-src 'nonce-" + nonce + "'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
  } });
}

export async function onRequest({ request, env }) {
  if (request.method === 'GET') return htmlPage();
  if (request.method !== 'POST') return failure('Bu işlem desteklenmiyor.', 405);
  if (request.headers.get('Origin') !== new URL(request.url).origin) return failure('Test yalnızca bu sitenin kendi yönetici sayfasından başlatılabilir.', 403);
  const secret = env?.EA_ADMIN_KEY;
  if (typeof secret !== 'string' || secret.length < 14) return failure('EA_ADMIN_KEY yönetici şifresi ayarlanmamış veya 14 karakterden kısa.', 503);
  const suppliedHash = (request.headers.get('X-Kanka-Admin-Hash') || '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(suppliedHash) || !equalHash(suppliedHash, await hashKey(secret))) return failure('Yönetici şifresi yanlış.', 403);
  if ((request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase() !== 'application/json') return failure('JSON isteniyor.', 415);
  if (!await validBody(request)) return failure('Test isteği boş bir JSON nesnesi olmalı ve 1024 baytı aşmamalı.', 400);
  const remaining = Math.max(1, Math.ceil((nextAllowedAt - Date.now()) / 1000));
  if (running || Date.now() < nextAllowedAt) return json({ ok: false, ran: false, allPassed: false,
    message: running ? 'Bir sunucu testi zaten çalışıyor.' : 'Yeni testten önce kısa bekleme süresinin bitmesini bekle.',
    retryAfterSeconds: remaining }, 429, { 'Retry-After': String(remaining) });
  running = true;
  const startedAt = Date.now();
  nextAllowedAt = startedAt + COOLDOWN_MS;
  let snapshot = null, error = null;
  try {
    // Exactly one call: no previous snapshot, D1 access, application cache or retry.
    snapshot = await fetchEAData(null);
  } catch (failure) { error = failure; }
  finally { running = false; }
  return json(makeReport(snapshot, error, startedAt));
}
