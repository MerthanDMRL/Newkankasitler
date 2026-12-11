/* Newkankasitle V9 EA FC Clubs statistics — minimum 20 appearances for awards/rankings.
 * Pages refreshes EA data and retains the last verified snapshot on failures.
 */
(() => {
  'use strict';
  const statusEl = document.getElementById('eaSync');
  const labelEl = document.getElementById('eaSyncLabel');
  const detailEl = document.getElementById('eaSyncDetail');
  const refreshButton = document.getElementById('eaRefresh');
  const allPlayersButton = document.getElementById('morePlayers');
  if (!statusEl || !labelEl || !detailEl || !refreshButton) return;

  const language = 'tr-TR';
  const MIN_RANKED_MATCHES = 20;
  const isRankedPlayer = player => Number.isSafeInteger(player?.played) && player.played >= MIN_RANKED_MATCHES;
  const noEligiblePlayer = `En az ${MIN_RANKED_MATCHES} maç oynayan oyuncu bulunmuyor.`;
  let confirmedPlayers = null;
  let hasVerifiedLive = false;
  let playersExpanded = false;
  let busy = false;
  let lastAttemptAt = 0;
  const text = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const nf = new Intl.NumberFormat(language);
  const asNumber = (value) => typeof value === 'number' && Number.isFinite(value) ? value : null;
  const display = (value, digits = 0) => {
    const n = asNumber(value);
    return n === null ? '\u2014' : n.toLocaleString(language, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  };
  const dateTime = (iso) => {
    if (!iso || Number.isNaN(Date.parse(iso))) return '?';
    return new Date(iso).toLocaleString(language, {
      timeZone: 'Europe/Istanbul', day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  };
  const matchTime = (seconds) => {
    const t = Number(seconds);
    if (!Number.isFinite(t) || !t) return 'Tarih bilinmiyor';
    return dateTime(new Date(t * 1000).toISOString());
  };

  function setStatus(kind, label, detail) {
    statusEl.dataset.state = kind;
    labelEl.textContent = label;
    detailEl.textContent = detail;
  }

  function renderOverview(overall, count) {
    if (overall && typeof overall === 'object') {
      const labels = document.querySelectorAll('#hakkimizda .stat-grid .stat strong');
      const vals = [overall.played, overall.wins, overall.goals, count];
      labels.forEach((node, i) => { if (vals[i] !== undefined && vals[i] !== null) node.textContent = display(vals[i]); });
    } else if (count !== null) {
      const labels = document.querySelectorAll('#hakkimizda .stat-grid .stat strong');
      if (labels[3]) labels[3].textContent = display(count);
    }
  }

  function renderPlayers(members, expanded = false) {
    if (!Array.isArray(members)) return;
    const container = document.getElementById('players');
    if (!container) return;
    const list = expanded ? members : members.slice(0, 4);
    container.innerHTML = list.map((player, i) => window.makeNewkankaPlayerCard(player, i)).join('') || '<p class="muted">Bu sezon için oyuncu istatistiği bulunamadı.</p>';
    if (allPlayersButton) allPlayersButton.hidden = expanded || members.length <= 4;
  }

  function renderHeroOverview(overall) {
    if (!overall || typeof overall !== 'object') return;
    const ids = ['heroGames', 'heroWins', 'heroGoals'];
    [overall.played, overall.wins, overall.goals].forEach((val, i) => {
      const el = document.getElementById(ids[i]);
      if (el && asNumber(val) !== null) el.textContent = display(val);
    });
  }

  function renderHeroMatch(matches) {
    if (!Array.isArray(matches)) return;
    const score = document.getElementById('heroLastScore');
    const opponent = document.getElementById('heroOpponent');
    const status = document.getElementById('heroMatchStatus');
    const date = document.getElementById('heroMatchDate');
    const form = document.getElementById('heroLastFive');
    const formSummary = document.getElementById('heroFormSummary');
    if (!score || !form) return;
    const latest = matches[0];
    if (latest) {
      score.textContent = `${display(asNumber(latest.goals))} : ${display(asNumber(latest.conceded))}`;
      opponent.textContent = String(latest.opponent || 'Rakip takım');
      if (status) { status.textContent = latest.result === 'G' ? 'GALİBİYET' : latest.result === 'B' ? 'BERABERLİK' : latest.result === 'M' ? 'MAĞLUBİYET' : 'SONUÇLANDI'; }
      if (date) date.textContent = `SON MAÇ · ${matchTime(latest.timestamp)}${latest.dnf ? ' · DNF' : ''}`;
      const board=document.querySelector('.hero-board');
      if (board) board.dataset.result = ['G','B','M'].includes(latest.result) ? latest.result : 'X';
    } else {
      score.textContent = '— : —';
      opponent.textContent = 'Maç bekleniyor';
      if (status) status.textContent = 'KAYIT YOK';
    }
    const five = matches.slice(0, 5);
    if (formSummary) formSummary.textContent = `${five.filter(x=>x.result==='G').length}G / ${five.filter(x=>x.result==='B').length}B / ${five.filter(x=>x.result==='M').length}M`;
    form.innerHTML = five.length ? five.map(m => {
      const result = ['G','B','M'].includes(m.result) ? m.result : '?';
      const meaning = result==='G'?'Galibiyet':result==='B'?'Beraberlik':result==='M'?'Mağlubiyet':'Sonuç bilinmiyor';
      const tooltip=`${meaning} · ${m.goals ?? '?'}-${m.conceded ?? '?'} · ${m.opponent || 'Rakip'}`;
      return `<div class="hero-form-item" data-result="${result}" title="${text(tooltip)}" aria-label="${text(tooltip)}">${result}</div>`;
    }).join('') : '<span class="hero-form-empty">Henüz maç kaydı yok.</span>';
  }

  function renderMatches(matches) {
    if (!Array.isArray(matches)) return;
    const root = document.getElementById('matches');
    if (!root) return;
    root.innerHTML = matches.slice(0, 10).map(m => {
      const result = ['G','B','M'].includes(m.result) ? m.result : '?';
      const c = result === 'M' ? 'loss' : result === 'B' ? 'draw' : '';
      const goals = asNumber(m.goals);
      const conceded = asNumber(m.conceded);
      return `<div class="match ${c}"><div><strong>Newkankasitle vs ${text(m.opponent)}</strong>` +
        `<small>${text(matchTime(m.timestamp))}${m.dnf ? ' \u00b7 DNF' : ''}</small></div>` +
        `<div class="score">${display(goals)}-${display(conceded)} <span class="result">${result}</span></div></div>`;
    }).join('') || '<p class="muted">EA bu kul\u00fcp i\u00e7in hen\u00fcz ma\u00e7 g\u00f6ndermedi.</p>';
  }

  function renderRankings(members, emptyMessage = '') {
    if (!Array.isArray(members)) return;
    const root = document.getElementById('rankings');
    if (!root) return;
    const specs = [
      { title: '\u26bd GOL KRALLI\u011eI', field: 'goals', unit: 'GOL' },
      { title: '\ud83c\udfaf AS\u0130ST KRALLI\u011eI', field: 'assists', unit: 'AS\u0130ST' },
      { title: '\u2b50 EN Y\u00dcKSEK RATING', field: 'rating', unit: 'ORT.' },
    ];
    const eligible = members.filter(isRankedPlayer);
    root.innerHTML = specs.map(spec => {
      const ranked = eligible.filter(p => asNumber(p[spec.field]) !== null)
        .sort((a, b) => b[spec.field] - a[spec.field] || a.name.localeCompare(b.name));
      return `<div class="ranking"><h3>${spec.title}</h3>${ranked.slice(0, 10).map((p, i) =>
        `<div class="ranking-row"><span><b>${i < 3 ? ['\ud83e\udd47','\ud83e\udd48','\ud83e\udd49'][i] : i + 1}</b> ${text(p.name)}</span>` +
        `<span>${display(p[spec.field], spec.field === 'rating' ? 1 : 0)} <small>${spec.unit}</small></span></div>`
      ).join('') || `<div class="ranking-row">${text(emptyMessage || (eligible.length ? 'Bu istatistik için veri yok.' : noEligiblePlayer))}</div>`}</div>`;
    }).join('');
  }


  // All values below come from the same EA /members/stats response as the original rankings.
  // Do not display winRate, clean sheets, passSuccessRate or tackleSuccessRate.
  function renderPlayerDetails(members) {
    if (!Array.isArray(members)) return;
    const root = document.getElementById('playerStatsGrid');
    if (!root) return;
    const positionNames = { forward:'Hücum', midfielder:'Orta Saha', defender:'Defans', goalkeeper:'Kaleci' };
    const amount = (value) => display(value);
    const rate = (value) => asNumber(value) === null ? '—' : `${display(value)}%`;
    const ordered = [...members].sort((a, b) => (b.played || 0) - (a.played || 0) || (b.goals || 0) - (a.goals || 0) || a.name.localeCompare(b.name));
    root.innerHTML = ordered.map(player => {
      const name = text(player.name);
      const position = text(positionNames[String(player.position ?? '').toLowerCase()] || player.position || 'Oyuncu');
      const initials = text(String(player.name || 'K').trim().slice(0, 1).toLocaleUpperCase('tr-TR'));
      const stats = [
        ['MAÇ', amount(player.played)],
        ['GOL', amount(player.goals)],
        ['ASİST', amount(player.assists)],
        ['ŞUT BAŞARISI', rate(player.shotSuccessRate)],
        ['YAPILAN PAS', amount(player.passesMade)],
        ['MÜDAHALE', amount(player.tacklesMade)],
        ['ORT. PUAN', display(player.rating, 1)],
        ['MAÇIN ADAMI', amount(player.motm)],
        ['KIRMIZI KART', amount(player.redCards)],
      ];
      const honors = window.newkankaExtras ? window.newkankaExtras.badges(player) : [];
      const nick = window.newkankaExtras ? window.newkankaExtras.nickname(player) : 'KULÜP OYUNCUSU';
      const photo = window.newkankaExtras?.photoFor(player.name) || null;
      return `<article class="player-detail-card"><div class="pd-head">`+
        `<div class="pd-initial${photo ? ' has-photo' : ''}" aria-hidden="true">${photo ? `<img src="${text(photo)}" alt="" loading="lazy">` : initials}</div>`+
        `<div class="pd-person"><strong>${name}</strong><small>${position}</small></div>`+
        `<div class="pd-overall"><strong>${amount(player.overall)}</strong><small>GENEL GÜÇ</small></div>`+
        `</div><div class="pd-honors"><strong>${text(nick)}</strong><div>${honors.map(b => `<span class="pd-honor pd-honor-${text(b.kind)}" title="${text(b.description)}">${text(b.icon)} ${text(b.label)}</span>`).join('')}</div></div><div class="pd-numbers">${stats.map(([label, value]) => `<div class="pd-stat"><strong>${text(value)}</strong><small>${label}</small></div>`).join('')}</div></article>`;
    }).join('') || '<p class="muted">EA oyuncu istatistiği bulunamadı.</p>';
  }

  function renderFormGraph(matches) {
    if (!Array.isArray(matches)) return;
    const root = document.getElementById('formGraph');
    const summary = document.getElementById('formSummary');
    if (!root) return;
    const latest = matches.slice(0, 10);
    const won = latest.filter(m => m.result === 'G').length;
    const drawn = latest.filter(m => m.result === 'B').length;
    const lost = latest.filter(m => m.result === 'M').length;
    if (summary) summary.textContent = `Son ${latest.length} maç · ${won}G · ${drawn}B · ${lost}M`;
    if (!latest.length) {
      root.innerHTML = '<p class="muted">Maç kaydı bulunamadı.</p>';
      return;
    }
    root.innerHTML = latest.slice().reverse().map((m, i) => {
      const result = ['G','B','M'].includes(m.result) ? m.result : '?';
      const height = result === 'G' ? 54 : result === 'B' ? 39 : 25;
      const outcome = result === 'G' ? 'Galibiyet' : result === 'B' ? 'Beraberlik' : result === 'M' ? 'Mağlubiyet' : 'Sonuç bilinmiyor';
      const label = `${outcome}, ${m.goals ?? '?'}-${m.conceded ?? '?'}, ${m.opponent || 'Rakip'}`;
      return `<div class="form-bar" role="listitem" data-result="${result}" aria-label="${text(label)}" title="${text(label)}">`+
        `<span style="--form-height:${height}px">${result}</span><small>${i+1}</small></div>`;
    }).join('');
  }

  function renderMVP(members, emptyMessage = '') {
    if (!Array.isArray(members)) return;
    const ranked = members.filter(isRankedPlayer).sort((a, b) => (b.motm || 0) - (a.motm || 0) || (b.goals || 0) - (a.goals || 0));
    const winner = ranked[0];
    const mvpRoot = document.querySelector('#maclar .mvp');
    const highlight = document.querySelector('.highlight');
    if (!winner) {
      const message = emptyMessage || noEligiblePlayer;
      if (mvpRoot) mvpRoot.innerHTML = `<div style="text-align:right;font-size:30px">🏆</div>` +
        `<b>EN AZ ${MIN_RANKED_MATCHES} MAÇ</b><h3>SEÇİM BEKLENİYOR</h3><p class="muted">${text(message)}</p>`;
      if (highlight) {
        const title = highlight.querySelector('h3');
        const description = highlight.querySelector('p');
        if (title) title.textContent = 'SEÇİM BEKLENİYOR';
        if (description) description.textContent = message;
        highlight.querySelectorAll('.badge-stat strong').forEach(node => { node.textContent = '—'; });
      }
      return;
    }
    if (mvpRoot) {
      mvpRoot.innerHTML = `<div style="text-align:right;font-size:30px">\ud83c\udfc6</div>` +
        `<div class="rating">${display(winner.overall ?? winner.rating, winner.overall == null ? 1 : 0)}</div>` +
        `<b>EA SEZON VER\u0130S\u0130</b><h3>${text(winner.name)}</h3>` +
        `<div class="mvp-stats"><div><strong>${display(winner.goals)}</strong><small>GOL</small></div>` +
        `<div><strong>${display(winner.assists)}</strong><small>AS\u0130ST</small></div>` +
        `<div><strong>${display(winner.motm)}</strong><small>MOTM</small></div></div>` +
        `<blockquote>En az ${MIN_RANKED_MATCHES} maç oynayanlar arasında maçın adamı ödülü lideri; eşitlikte gol sayısı esas alınır.</blockquote>`;
    }
    if (highlight) {
      const title = highlight.querySelector('h3');
      const description = highlight.querySelector('p');
      const stats = highlight.querySelectorAll('.badge-stat strong');
      if (title) title.textContent = winner.name;
      if (description) description.textContent = `${display(winner.goals)} gol, ${display(winner.assists)} asist, ${display(winner.motm)} ma\u00e7\u0131n adam\u0131 \u00f6d\u00fcl\u00fc.`;
      [winner.goals, winner.assists, winner.motm, winner.overall].forEach((v, i) => { if (stats[i]) stats[i].textContent = display(v); });
    }
  }

  function applySnapshot(snapshot, stale = false, manual = false, browserImported = false, connection = {}) {
    const members = Array.isArray(snapshot.members) ? snapshot.members : null;
    const overall = snapshot.overall;
    const matches = Array.isArray(snapshot.matches) ? snapshot.matches : null;
    if (members) {
      confirmedPlayers = members;
      renderPlayers(members, playersExpanded);
      renderRankings(members);
      renderPlayerDetails(members);
      renderMVP(members);
    }
    renderOverview(overall, members ? members.length : null);
    renderHeroOverview(overall);
    if (matches) { renderMatches(matches); renderFormGraph(matches); renderHeroMatch(matches); }
    const errors = Array.isArray(snapshot.warnings) ? snapshot.warnings : [];
    const hasData = [overall, members, matches].some(v => v !== null && v !== undefined);
    if (!hasData) throw new Error('EA data missing');
    hasVerifiedLive = true;
    let detail = `Son ba\u015far\u0131l\u0131 kontrol: ${dateTime(snapshot.fetchedAt)} (TS\u0130)`;
    const automatic = connection.serverManaged === true;
    const serverSource = connection.sourceMode === 'server' || snapshot.importMode === 'server';
    const ageLimit = automatic ? 15 * 60_000 : 90 * 60_000;
    const oldFields = ['overall', 'members', 'matches'].some(section => {
      const when = Date.parse(snapshot.fetched?.[section] || snapshot.fetchedAt || '');
      return !Number.isFinite(when) || Date.now() - when > ageLimit;
    });
    if (automatic) {
      const currentServerData = serverSource && connection.live === true && !connection.fallback && !stale && !oldFields && !errors.length;
      detail = `Son başarılı EA kontrolü: ${dateTime(snapshot.fetchedAt)} (TSİ)`;
      if (currentServerData) {
        setStatus('live', 'EA OTOMATİK GÜNCELLEME', detail);
      } else {
        detail = `Son kayıt: ${dateTime(snapshot.fetchedAt)} (TSİ) · Kayıtlı bilgiler gösteriliyor; otomatik kontrol yeniden denenecek.`;
        setStatus('warning', 'SON KAYDEDİLEN EA VERİSİ', detail);
      }
    } else if (browserImported) {
      detail = `Son güncelleme: ${dateTime(snapshot.fetchedAt)} (TSİ)`;
      setStatus(stale || oldFields ? 'warning' : 'live', 'EA İSTATİSTİKLERİ',
        detail + (stale || oldFields ? ' · Son kaydedilen veriler gösteriliyor.' : ''));
    } else if (manual) {
      setStatus(oldFields || stale ? 'warning' : 'live', 'EA VERİSİ / YÖNETİCİ GÜNCELLEMESİ',
        detail + (oldFields ? ' · Bazı bölümler önceki güncellemeden kalmış olabilir.' : ''));
    } else if (errors.length || stale || oldFields) {
      detail += ' \u00b7 Baz\u0131 veriler eski olabilir.';
      setStatus('warning', 'EA VER\u0130S\u0130 / KISM\u0130 G\u00dcNCEL', detail);
    } else {
      setStatus('live', 'EA FC CANLI VER\u0130 BA\u011eLANTISI', detail);
    }
    // Newspaper uses exactly this verified EA snapshot: no second request or extra deployment.
    window.__newkankaClubSnapshot = { snapshot, stale };
    window.dispatchEvent(new CustomEvent('newkanka:club-data', { detail: { snapshot, stale } }));
  }

  if (allPlayersButton) {
    window.showAllPlayers = () => {
      if (!confirmedPlayers) return;
      playersExpanded = true;
      renderPlayers(confirmedPlayers, true);
    };
  }

  async function loadData(force = false) {
    if (busy) return;
    busy = true;
    lastAttemptAt = Date.now();
    refreshButton.disabled = true;
    if (!confirmedPlayers && !document.querySelector('#eaSync[data-state="live"]')) {
      setStatus('loading', 'EA BA\u011eLANTISI KONTROL ED\u0130L\u0130YOR', 'EA kul\u00fcp veri servisine ba\u011flan\u0131l\u0131yor...');
    }
    try {
      const url = '/api/club' + (force ? '?refresh=1' : '?') + (force ? '&' : '') + 'v=' + Date.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      let body;
      try {
        const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        body = await response.json();
      } finally { clearTimeout(timer); }
      if (!body?.ok || !body.data) throw new Error('No verified data returned');
      applySnapshot(body.data, Boolean(body.stale), Boolean(body.manual),
        Boolean(body.browserImported || body.data.importMode === 'browser'), body);
    } catch (error) {
      // Never falsely claim the old static numbers are current EA data.
      if (hasVerifiedLive) {
        setStatus('warning', 'SON KAYDED\u0130LEN EA VER\u0130S\u0130', 'Yeni kontrol yap\u0131lamad\u0131; son ba\u015far\u0131l\u0131 veriler g\u00f6steriliyor.');
      } else {
        renderRankings([], 'Oyuncu verileri alınamadı.');
        renderMVP([], 'Oyuncu verileri alınamadı.');
        setStatus('offline', 'EA VERİSİ ŞU AN ALINAMADI',
          'Aşağıdaki sayılar güncel olarak doğrulanamadı. Biraz sonra tekrar kontrol edebilirsin.');
      }
      console.warn('EA sync display fallback:', error);
    } finally {
      busy = false;
      refreshButton.disabled = false;
    }
  }

  refreshButton.addEventListener('click', () => loadData(true));
  const rankingsDescription = document.querySelector('#siralamalar .section-heading .muted');
  if (rankingsDescription) rankingsDescription.textContent = `En az ${MIN_RANKED_MATCHES} maç oynayan oyuncuların başarı tabloları`;
  // Initial HTML includes an old 19-match example. Do not leave it eligible while
  // current player appearances are loading or if the initial request fails.
  renderRankings([], 'Oyuncu verileri yükleniyor…');
  renderMVP([], 'Oyuncu verileri yükleniyor…');
  if (window.location.protocol === 'file:') {
    renderRankings([], 'Sıralamalar yayındaki EA verileriyle hesaplanır.');
    renderMVP([], 'Ödüller yayındaki EA verileriyle hesaplanır.');
    setStatus('offline', 'YEREL HTML \u00d6N\u0130ZLEMES\u0130',
      'Bilgisayardan dosya olarak a\u00e7\u0131ld\u0131; canl\u0131 EA verisi sadece Cloudflare Pages Functions yay\u0131n\u0131nda gelir.');
    refreshButton.disabled = true;
    return;
  }
  loadData(false);
  setInterval(() => { if (document.visibilityState === 'visible') loadData(false); }, 5 * 60_000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - lastAttemptAt >= 60_000) loadData(false);
  });
})();
