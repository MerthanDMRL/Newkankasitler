/* Newkankasitle V8 administrator page. The extension owns EA collection. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const form = byId('importForm');
  const saveButton = byId('saveButton');
  const checkButton = byId('checkStatus');
  const result = byId('result');
  const names = { overall: 'Takım', members: 'Oyuncular', matches: 'Maçlar' };
  let checking = false;
  const localDate = value => value && Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' }) : '—';
  const show = (ok, message) => {
    result.dataset.kind = ok ? 'ok' : 'error';
    result.textContent = message;
  };
  async function request(payload, hash) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await fetch('/api/admin-ea', {
        cache: 'no-store', signal: controller.signal,
        ...(payload ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Kanka-Admin-Hash': hash },
          body: JSON.stringify(payload),
        } : {}),
      });
      let data;
      try { data = await response.json(); }
      catch { throw new Error('Yönetici API yanıtı okunamadı. V8 yayınının tamamlandığını kontrol et.'); }
      if (!response.ok || !data?.ok) throw new Error(data?.message || `HTTP ${response.status}`);
      return data;
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('Yanıt gecikti. Kayıt yaptıysan önce son kayıt saatini kontrol et.');
      throw error;
    } finally { clearTimeout(timer); }
  }
  async function check() {
    if (checking) return;
    checking = true;
    checkButton.disabled = true;
    try {
      const data = await request();
      if (!data.browserImport) {
        byId('status').textContent = 'V8 API güncellemesi henüz yayında değil.';
      } else if (!data.configured) {
        byId('status').textContent = data.message || 'TRIBUN_DB bağlantısı ve EA_ADMIN_KEY şifresini kontrol et.';
      } else {
        byId('status').textContent = '✓ Yönetici bağlantısı hazır';
      }
      byId('updated').textContent = data.ready
        ? 'Son kayıt: ' + localDate(data.updatedAt) + ' (TSİ)'
        : 'Henüz yönetici aktarımı kaydedilmedi.';
      const mode = data.importMode || data.mode;
      byId('source').textContent = data.ready
        ? (mode === 'browser' ? 'Kayıt türü: tarayıcı aktarımı' : 'Kayıt türü: elle güncelleme')
        : 'İlk başarılı aktarımda kayıt hazırlanır.';
    } catch (error) {
      byId('status').textContent = 'Bağlantı kontrol edilemedi: ' + error.message;
    } finally {
      checking = false;
      checkButton.disabled = false;
    }
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saveButton.disabled) return;
    const password = byId('adminKey').value;
    if (password.length < 14) { show(false, 'Yönetici şifresi en az 14 karakter olmalı.'); return; }
    const sections = {};
    for (const name of Object.keys(names)) {
      const text = byId(name).value.trim();
      if (!text) continue;
      try { sections[name] = JSON.parse(text); }
      catch { show(false, `${names[name]} alanındaki JSON okunamadı. EA yanıtının tamamını kopyala.`); return; }
    }
    if (!Object.keys(sections).length) { show(false, 'En az bir EA JSON alanını doldur.'); return; }
    saveButton.disabled = true;
    saveButton.textContent = 'Kaydediliyor…';
    try {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password));
      const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      await request({ action: 'check' }, hash);
      const data = await request(sections, hash);
      show(true, `Kaydedildi: ${data.summary.played} maç, ${data.summary.members} oyuncu, ${data.summary.matches} son maç.\nKayıt zamanı: ${localDate(data.updatedAt)} (TSİ).\nSiteyi açıp “Yeniden Kontrol Et”e basabilirsin.`);
      for (const name of Object.keys(sections)) byId(name).value = '';
      byId('adminKey').value = '';
      await check();
    } catch (error) { show(false, 'Kayıt doğrulanamadı: ' + error.message); }
    finally { saveButton.disabled = false; saveButton.textContent = 'Verileri siteye kaydet'; }
  });
  checkButton.addEventListener('click', check);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  check();
})();
