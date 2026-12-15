/* Elite Edition: the single verified EA snapshot drives all panels. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const fmt = (v,d=0) => finite(v) ? v.toLocaleString('tr-TR',{minimumFractionDigits:d,maximumFractionDigits:d}) : '—';
  const rate = v => finite(v) ? '%'+fmt(v) : '—';
  const pct=(a,b)=>finite(a)&&finite(b)&&b>0?a/b*100:null;
  const position={forward:'Forvet',midfielder:'Orta saha',defender:'Defans',goalkeeper:'Kaleci'};
  let players=[],metric='goals',chosen='';
  const metrics={goals:'Gol',assists:'Asist',rating:'Reyting',passesMade:'İsabetli pas',tacklesMade:'Başarılı müdahale'};
  const cell=(label,value)=>`<div class="elite-number"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`;
  function overview(o){
    if(!o) return;
    const counts=[['Maç',o.played],['Galibiyet',o.wins],['Beraberlik',o.draws],['Mağlubiyet',o.losses],['Atılan gol',o.goals],['Yenilen gol',o.goalsAgainst]];
    const outcomes=[['Galibiyet',o.wins,'win'],['Beraberlik',o.draws,'draw'],['Mağlubiyet',o.losses,'loss']];
    $('eliteOverview').innerHTML=`<div class="elite-stat-grid">${counts.map(([l,v])=>cell(l,fmt(v))).join('')}</div><div class="elite-results"><div class="elite-results-head"><div><span>Sonuç dağılımı</span><strong>${rate(pct(o.wins,o.played))} galibiyet</strong></div><div class="elite-averaj"><span>Gol averajı</span><strong>${finite(o.goals)&&finite(o.goalsAgainst)?fmt(o.goals-o.goalsAgainst):'—'}</strong></div><div class="elite-averaj"><span>Kulüp puanı</span><strong>${fmt(o.skillRating)}</strong></div></div><div class="elite-result-bar" role="img" aria-label="${outcomes.map(([l,n])=>`${l} ${fmt(n)}`).join(', ')}">${outcomes.map(([l,n,c])=>`<span class="${c}" style="flex:${finite(n)?Math.max(0,n):0}"></span>`).join('')}</div><div class="elite-result-legend">${outcomes.map(([l,n,c])=>`<span><i class="${c}"></i>${l} ${rate(pct(n,o.played))}</span>`).join('')}</div></div>`;
  }
  function leaderboard(){
    const root=$('eliteLeaderboard'); if(!root)return;
    const ranked=players.filter(p=>p.played>=20&&finite(p[metric])).sort((a,b)=>b[metric]-a[metric]||b.played-a.played||a.name.localeCompare(b.name));
    const max=ranked[0]?.[metric]||1;
    root.innerHTML=ranked.map((p,i)=>`<button type="button" class="elite-rank ${chosen===p.name?'selected':''}" data-player="${esc(p.name)}" aria-pressed="${chosen===p.name}"><span class="elite-rank-index">${String(i+1).padStart(2,'0')}</span><span class="elite-rank-name"><strong>${esc(p.name)}</strong><small>${fmt(p.played)} maç</small><span class="elite-rank-track"><i style="width:${Math.min(100,Math.max(0,p[metric]/max*100))}%"></i></span></span><b>${fmt(p[metric],metric==='rating'?1:0)}</b></button>`).join('')||'<p class="muted">Bu kategoride uygun oyuncu bulunamadı.</p>';
  }
  function player(){
    const p=players.find(p=>p.name===chosen); const root=$('elitePlayer'); if(!p||!root)return;
    const contributions=finite(p.goals)&&finite(p.assists)?p.goals+p.assists:null;
    const leader=players.filter(p=>p.played>=20&&finite(p.motm)).sort((a,b)=>b.motm-a.motm||b.goals-a.goals)[0];
    const stats=[['Maç',fmt(p.played)],['Gol',fmt(p.goals)],['Asist',fmt(p.assists)],['Ort. reyting',fmt(p.rating,1)],['Gol / maç',p.played>0&&finite(p.goals)?fmt(p.goals/p.played,2):'—'],['Asist / maç',p.played>0&&finite(p.assists)?fmt(p.assists/p.played,2):'—'],['İsabetli pas',fmt(p.passesMade)],['Pas başarısı',rate(p.passSuccessRate)],['Başarılı müdahale',fmt(p.tacklesMade)],['Müdahale başarısı',rate(p.tackleSuccessRate)],['Maçın oyuncusu',fmt(p.motm)],['Kırmızı kart',fmt(p.redCards)]];
    root.innerHTML=`<div class="elite-player-identity"><div class="elite-monogram">${esc(p.name.slice(0,2).toUpperCase())}</div><div><strong>${esc(p.name)}</strong><span>${esc(position[p.position]||'Oyuncu')}</span></div><div class="elite-ovr"><strong>${fmt(p.overall)}</strong><small>OVR</small></div></div><div class="elite-contribution"><span>Toplam gol katkısı</span><strong>${fmt(contributions)}</strong><div class="elite-result-bar"><span class="goal" style="flex:${p.goals||0}"></span><span class="assist" style="flex:${p.assists||0}"></span></div><div class="elite-result-legend"><span>Gol ${fmt(p.goals)}</span><span>Asist ${fmt(p.assists)}</span></div></div><div class="elite-player-grid">${stats.map(([l,v])=>cell(l,v)).join('')}</div>${leader?`<div class="elite-award"><span>Sezonun yıldızı · MVP</span><b>${esc(leader.name)}</b><small>${fmt(leader.motm)} maçın oyuncusu ödülü · en az 20 maç</small></div>`:''}`;
  }
  function select(name){ if(!players.some(p=>p.name===name))return;chosen=name;$('elitePlayerSelect').value=name;leaderboard();player(); }
  $('eliteTabs')?.addEventListener('click',e=>{const b=e.target.closest('[data-stat]');if(!b||!metrics[b.dataset.stat])return;metric=b.dataset.stat; $('eliteTabs').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));leaderboard();});
  $('eliteLeaderboard')?.addEventListener('click',e=>{const b=e.target.closest('[data-player]');if(b)select(b.dataset.player);});
  $('elitePlayerSelect')?.addEventListener('change',e=>select(e.target.value));
  function update(s){if(!s)return;overview(s.overall);players=Array.isArray(s.members)?s.members:[];if(!players.some(p=>p.name===chosen))chosen=players[0]?.name||''; const sel=$('elitePlayerSelect');if(sel){sel.innerHTML=players.map(p=>`<option value="${esc(p.name)}">${esc(p.name)}</option>`).join('');sel.value=chosen;}leaderboard();player();}
  window.addEventListener('newkanka:club-data',e=>update(e.detail?.snapshot));
  if(window.__newkankaClubSnapshot)update(window.__newkankaClubSnapshot.snapshot);
  window.eliteMatchDetails = match => {
    const root=$('eliteMatchDetails');if(!root)return;
    const a=match?.detail?.own,b=match?.detail?.opponent;
    if(!a&&!b){root.innerHTML='<p class="elite-note">Bu maçın ayrıntılı istatistikleri mevcut kayıtta bulunmuyor.</p>';return;}
    const stA=a?.stats||{},stB=b?.stats||{};
    const lines=[['Toplam şut','shots'],['Kaleyi bulan şut','shotsOnTarget'],['İsabetli pas','passesMade'],['Pas denemesi','passAttempts'],['Başarılı müdahale','tacklesMade'],['Müdahale denemesi','tackleAttempts'],['Kurtarış','saves'],['Kırmızı kart','redCards']];
    const members=(a?.players||[]).slice().sort((x,y)=>(y.rating??-1)-(x.rating??-1));
    root.innerHTML=`<div class="elite-match-head"><h4>Maç istatistikleri</h4><span>Kayıtlı oyuncuların toplamı</span></div><div class="elite-compare-head"><strong>Newkankasitle</strong><span></span><strong>${esc(match.opponent)}</strong></div>${lines.map(([label,key])=>{const l=stA[key],r=stB[key]; const total=finite(l)&&finite(r)?l+r:0;return `<div class="elite-compare"><b>${fmt(l)}</b><div><span>${label}</span>${finite(l)&&finite(r)&&total>0?`<div class="elite-compare-bar"><i style="flex:${l}"></i><i style="flex:${r}"></i></div>`:''}</div><b>${fmt(r)}</b></div>`;}).join('')}<p class="elite-note">“—” EA kaydında ayrı bir değer bulunmadığını gösterir. Yapay zekâ oyuncuları bu toplamlara dahil olmayabilir.${match.dnf?' Hükmen sonuç: resmî skor ile bireysel gol toplamları farklı olabilir.':''}</p><div class="elite-match-head"><h4>Oyuncu performansı</h4><span>${members.length} oyuncu</span></div><div class="elite-table-scroll"><table class="elite-match-table"><thead><tr><th>Oyuncu</th><th>Reyting</th><th>Gol</th><th>Asist</th><th>Şut</th><th>İsb. pas</th><th>Müd.</th><th>Kurt.</th><th>K. kart</th></tr></thead><tbody>${members.map(p=>`<tr><th>${esc(p.name)}${p.motm?'<span class="elite-motm">MOTM</span>':''}</th><td class="elite-rating">${fmt(p.rating,1)}</td><td>${fmt(p.goals)}</td><td>${fmt(p.assists)}</td><td>${fmt(p.shots)}</td><td>${fmt(p.passesMade)}</td><td>${fmt(p.tacklesMade)}</td><td>${fmt(p.saves)}</td><td>${fmt(p.redCards)}</td></tr>`).join('')}</tbody></table></div>`;
  };
})();
