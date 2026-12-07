/* NEWKANKASITLE V5: player honors, press-room and interactive 3D result cards.
 * Uses the existing verified EA snapshot. No extra API calls, external libraries or DB tables.
 */
(function (root) {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const num = value => typeof value === 'number' && Number.isFinite(value) ? value : null;
  const val = (value, fallback = '—') => num(value) === null ? fallback : Number(value).toLocaleString('tr-TR');
  const resultFor = match => match?.dnf ? 'D' : ['G','B','M'].includes(match?.result) ? match.result :
    num(match?.goals) !== null && num(match?.conceded) !== null ? (match.goals > match.conceded ? 'G' : match.goals < match.conceded ? 'M' : 'B') : '?';
  const resultNames = {G:'GALİBİYET',B:'BERABERLİK',M:'MAĞLUBİYET',D:'MAÇ TAMAMLANMADI','?':'MAÇ SONUCU'};
  const positionNick = {forward:'CEZA SAHASI MÜDÜRÜ',midfielder:'ORTA SAHA PATRONU',defender:'KALE ÖNÜ BEKÇİSİ',goalkeeper:'KALE ANAHTARI'};
  // Confirmed by the team. Never infer a photo from an EA roster index.
  const playerPortraits = Object.freeze({
    'aykent':'player-1.jpg','aykente':'player-1.jpg',
    'kargaroff':'player-2.jpg',
    'silentparadisse':'player-3.jpg',
    'loudparadise':'player-4.jpg',
    'hoffentlich':'player-5.jpg',
    'phantasorisk':'player-6.jpg'
  });
  function photoFor(name) {
    const key = String(name ?? '').normalize('NFC').trim().toLocaleLowerCase('tr-TR');
    return playerPortraits[key] ? './'+playerPortraits[key] : null;
  }
  const legacyNick = {
    kargaroff:'CEZA SAHASI MUHTARI', silentparadisse:'ASİST BAKANI', aykente:'PAS BÜROKRATI',
    loudparadise:'SON SES FORVET', jewellerbey:'ALTIN AYAK', corci2137:'SÜRPRİZ KOZ',
    '45m3l8uvyj8r':'SAVUNMA DUVARI','45m3l8uyyj8r':'SAVUNMA DUVARI', phantasorisk:'GİZLİ SİLAH'
  };
  function nickname(player) {
    const key = String(player?.name || '').toLocaleLowerCase('tr-TR');
    if (legacyNick[key]) return legacyNick[key];
    if ((num(player?.assists) ?? 0) >= 7) return 'ASİST BAKANI';
    if ((num(player?.goals) ?? 0) >= 10) return 'CEZA SAHASI MUHTARI';
    if ((num(player?.motm) ?? 0) >= 2) return 'MANŞETİN SAHİBİ';
    return positionNick[String(player?.position || '').toLowerCase()] || 'SOYUNMA ODASININ JOKERİ';
  }
  function badges(player) {
    const out = [];
    const add = (icon, label, kind, description) => out.push({ icon, label, kind, description });
    const goals = num(player?.goals), assists = num(player?.assists), motm = num(player?.motm);
    const played = num(player?.played), rating = num(player?.rating), tackles = num(player?.tacklesMade);
    const passes = num(player?.passesMade), overall = num(player?.overall);
    if (goals !== null && goals >= 10) add('⚽','GOL MAKİNESİ','gold',`${val(goals)} gol`);
    else if (goals !== null && goals >= 5) add('🥅','GOLÜN ADRESİ','gold',`${val(goals)} gol`);
    if (assists !== null && assists >= 7) add('🎯','ASİST BAKANI','blue',`${val(assists)} asist`);
    else if (assists !== null && assists >= 3) add('🪄','PAS SİHİRBAZI','blue',`${val(assists)} asist`);
    if (motm !== null && motm >= 2) add('🏆','MVP AVCISI','gold',`${val(motm)} maçın adamı`);
    else if (motm === 1) add('⭐','MANŞETLİK OYUNCU','gold','1 maçın adamı');
    if (rating !== null && played !== null && played >= 3 && rating >= 7) add('👑','SAHANIN PROFESÖRÜ','purple',`${rating.toLocaleString('tr-TR',{maximumFractionDigits:1})} ortalama puan`);
    if (tackles !== null && tackles >= 15) add('🛡️','MÜDAHALE USTASI','green',`${val(tackles)} müdahale`);
    if (passes !== null && passes >= 200) add('🧠','PAS FABRİKASI','blue',`${val(passes)} pas`);
    if (overall !== null && overall >= 80) add('💎','80+ KULÜBÜ','purple',`${val(overall)} genel güç`);
    if (played !== null && played >= 15) add('🔋','DEMİRBAŞ','green',`${val(played)} maç`);
    if (out.length === 0) {
      add(played === 0 ? '⏳' : '🤝', played === 0 ? 'İLK MAÇ BEKLENİYOR' : 'SOYUNMA ODASI', 'muted',
        played === 0 ? 'Henüz maç kaydı yok' : `${val(played)} maç`);
    }
    return out.slice(0,5);
  }
  function hash(value) {
    let h = 2166136261;
    for (const c of String(value)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function matchLabel(m) {return `${m?.goals ?? '—'} : ${m?.conceded ?? '—'}`;}
  const choices = {
    bigG: [
      ['Hocam fark açıldı, ne oldu böyle?', 'Biz de tabelaya bakıp bir süre sessiz kaldık. Güzel günmüş, bozmayalım.'],
      ['Bu sonuçtan sonra hedef büyüdü mü?', 'Şimdilik hedef ekran görüntüsünü grup sohbetinden silmemek.'],
      ['Soyunma odasında kutlama var mı?', 'Önce internetin kesilmediğine emin olalım, sonra seviniriz.'],
      ['Rakibin bu farkı beklediğini düşünüyor musunuz?', 'Biz de beklemiyorduk, rakibin işi daha zor.'],
      ['Bu oyunun sırrı neydi?', 'Sırrı bir daha bulabilirsek söyleyeceğiz. Şu an araştırıyoruz.']
    ],
    G: [
      ['Hocam üç puan geldi, yorumunuz?', 'Üç puanı gördük, hemen cebimize koyduk. Birileri geri istemeden.'],
      ['Galibiyeti neye bağlıyorsunuz?', 'Oyunun bizi bu kez sevmesine. Gönül işlerine karışamıyoruz.'],
      ['Bir sonraki maç için söz verir misiniz?', 'Söz vermek kolay, bağlantıyı koparmamak daha zor.'],
      ['Bu sonuç taraftarı nasıl etkiler?', 'Gruba beş saniye içinde on beş mesaj düşer.'],
      ['Soyunma odasındaki hava nasıl?', 'Herkes bir anda taktiği kendi bulmuş gibi davranıyor.']
    ],
    B: [
      ['Hocam birer puan, yeterli mi?', 'Herkes bir şey aldı. Biz en azından anlatacak malzeme aldık.'],
      ['İki takım da neden üstünlük kuramadı?', 'Tabelanın taraf tutmama kararı kesinleşti.'],
      ['Beraberlikten çıkarılan ders nedir?', 'Gol farkı sıfır olunca WhatsApp tartışmaları eşitlenmiyor.'],
      ['Bu sonuçtan memnun musunuz?', 'Memnuniyet oranını maç sonu gruba soracağız. Riskli bir karar.'],
      ['Bir sonraki karşılaşma için mesajınız?', 'Bir puan daha konuşmamak için elimizden geleni yapacağız.']
    ],
    bigM: [
      ['Hocam tabela biraz ağır, açıklamanız?', 'Tabelayı geçici olarak kapatmayı düşündük. Kumanda yokmuş.'],
      ['Savunmada neler yaşandı?', 'Top geldi, biz de kendimizi tanıtmaya çalıştık. Fırsat olmadı.'],
      ['Taraftar bu sonuca ne diyor?', 'Grup sessizleşti. Birileri sadece maçın bittiğini teyit ediyor.'],
      ['Rövanş için planınız nedir?', 'Önce bu maçın bildirimini sessize alacağız.'],
      ['Hocam fark neden büyüdü?', 'Bizim hesabımızda bir matematik problemi var gibi görünüyor.']
    ],
    M: [
      ['Hocam mağlubiyet sonrası ilk sözünüz?', 'Tabelayı gördüm. Başka sorunuz var mı?'],
      ['Bugünkü oyunu nasıl değerlendirirsiniz?', 'Kendimize puan vermedik, EA zaten yeterince vermiştir.'],
      ['Bu sonucun sorumlusu kim?', 'Takım arkadaşlığı gereği henüz kimseyi etiketlemiyoruz.'],
      ['Bir sonraki maç için umut var mı?', 'Umut var. Zaten maç başlat butonuna yeniden bastık.'],
      ['Taraftarın tepkisini bekliyor musunuz?', 'Grup sohbetinde yazıyorlar, bildirimleri kapatmadık.']
    ],
    D: [
      ['Hocam bu maç neden yarım kaldı?', 'EA kaydında tamamlanmamış görünüyor; dosyamızı açık tutuyoruz.'],
      ['Maçın değerlendirmesi yapılacak mı?', 'Önce bitmiş bir karşılaşma bulalım.'],
      ['Taraftara mesajınız var mı?', 'Bir sonraki karşılaşmanın tamamlanması dileğiyle.']
    ]
  };
  function pressQuestions(match) {
    const code = resultFor(match);
    const diff = (num(match?.goals) ?? 0) - (num(match?.conceded) ?? 0);
    const key = code === 'G' && diff >= 3 ? 'bigG' : code === 'M' && diff <= -3 ? 'bigM' : choices[code] ? code : 'D';
    const pool = choices[key];
    const seed = hash(match?.id || `${match?.opponent || ''}${match?.timestamp || ''}`);
    const start = seed % pool.length;
    return [pool[start],pool[(start+1)%pool.length],pool[(start+2)%pool.length]]
      .map(([question,answer])=>({question,answer}));
  }
  const engine = {badges,nickname,photoFor,resultFor,resultNames,pressQuestions,hash,matchLabel,esc};
  root.newkankaExtras = engine;
  if (typeof document === 'undefined') return;

  const pressRoot = document.getElementById('pressRoom');
  const pressTabs = document.getElementById('pressTabs');
  const pressContent = document.getElementById('pressContent');
  const stage = document.getElementById('match3dStage');
  const stageFilters = document.getElementById('match3dFilters');
  const stageCounter = document.getElementById('match3dCounter');
  const stagePrev = document.getElementById('match3dPrev');
  const stageNext = document.getElementById('match3dNext');
  const stageHint = document.getElementById('match3dHint');
  const safeTime = seconds => {
    const t = Number(seconds);
    return Number.isFinite(t) && t > 0 ? new Date(t*1000).toLocaleDateString('tr-TR', {timeZone:'Europe/Istanbul', day:'numeric',month:'long',year:'numeric'}) : 'Tarih belirtilmemiş';
  };
  let matches = [], pressIndex=0, group='ALL', cardIndex=0, flipped=false;
  const selected = () => group === 'ALL' ? matches : matches.filter(m => resultFor(m) === group);
  function renderPress() {
    if (!pressRoot || !pressTabs || !pressContent) return;
    if (matches.length === 0) {
      pressTabs.innerHTML='';
      pressContent.innerHTML='<p class="press-wait">EA maç verileri geldiğinde mikrofonlar açılacak.</p>';
      return;
    }
    pressIndex=Math.min(pressIndex,Math.min(4,matches.length-1));
    const subset=matches.slice(0,5);
    pressTabs.innerHTML=subset.map((m,i)=>`<button type="button" class="press-tab" data-press-match="${i}" aria-pressed="${i===pressIndex}"><span>MAÇ ${i+1}</span><strong>${esc(matchLabel(m))}</strong></button>`).join('');
    const m=subset[pressIndex], result=resultFor(m);
    pressContent.dataset.result=result;
    pressContent.innerHTML=`<div class="press-scoreline"><div><span class="press-status">${esc(resultNames[result])}</span><span class="press-date">${esc(safeTime(m.timestamp))}</span></div>`+
      `<strong>${esc(matchLabel(m))}</strong><small>NEWKANKASITLE – ${esc(m.opponent || 'Rakip')}</small></div>`+
      `<div class="press-conference">${pressQuestions(m).map((qa,i)=>`<div class="press-item"><button type="button" class="press-question" data-press-q="${i}" aria-expanded="${i===0}"><span class="press-q-icon">S${i+1}</span><span>${esc(qa.question)}</span><span class="press-chevron" aria-hidden="true">＋</span></button><div class="press-answer" ${i===0?'':'hidden'}><span class="press-speaker">🎙️ MİKROFONDA</span><p>${esc(qa.answer)}</p></div></div>`).join('')}</div>`;
  }
  function renderStage() {
    if (!stage || !stageFilters || !stageCounter || !stagePrev || !stageNext) return;
    stageFilters.innerHTML=[['ALL','TÜMÜ'],['G','GALİBİYET'],['B','BERABERLİK'],['M','MAĞLUBİYET']].map(([key,label])=>{
      const count=key==='ALL'?matches.length:matches.filter(m=>resultFor(m)===key).length;
      return `<button type="button" data-3d-filter="${key}" aria-pressed="${group===key}" ${count?'':'disabled'}>${label} <span>${count}</span></button>`;
    }).join('');
    const entries=selected();
    if (!entries.length) {
      stage.innerHTML='<p class="match3d-empty">EA maçları geldiğinde 3D skor kartları burada görünecek.</p>';
      stageCounter.textContent='0 / 0';stagePrev.disabled=true;stageNext.disabled=true;
      if(stageHint)stageHint.textContent='';
      return;
    }
    cardIndex=Math.max(0,Math.min(cardIndex,entries.length-1));
    const match=entries[cardIndex], code=resultFor(match);
    stageCounter.textContent=`${cardIndex+1} / ${entries.length}`;
    stagePrev.disabled=entries.length<2;stageNext.disabled=entries.length<2;
    if(stageHint)stageHint.textContent='Kartın üzerine dokun veya tıkla. Bir kez çevirince maç dosyasını görebilirsin.';
    stage.innerHTML=`<button type="button" class="match3d-card ${flipped?'is-flipped':''}" data-result="${esc(code)}" aria-label="${esc(matchLabel(match))}, ${esc(match.opponent||'Rakip')}. Kartı çevirmek için tıkla." aria-pressed="${flipped}"><span class="match3d-inner">`+
      `<span class="match3d-face match3d-front"><span class="match3d-micro">NEWKANKASITLE / 3D SKOR ARENASI</span><span class="match3d-result">${esc(resultNames[code])}</span><span class="match3d-score">${esc(matchLabel(match))}</span><span class="match3d-teams"><b>NEWKANKASITLE</b><em>VS</em><b>${esc(match.opponent || 'Rakip')}</b></span><span class="match3d-field"><span class="match3d-midline"></span><span class="match3d-center-circle"></span></span><span class="match3d-reveal">KARTI ÇEVİR ↻</span></span>`+
      `<span class="match3d-face match3d-back"><span class="match3d-micro">MAÇ DOSYASI / EA FC CLUBS</span><span class="match3d-back-icon" aria-hidden="true">${code==='G'?'🏆':code==='B'?'🤝':code==='M'?'🧤':'📋'}</span><strong>${esc(resultNames[code])}</strong><span class="match3d-back-score">${esc(matchLabel(match))}</span><span class="match3d-back-opponent">${esc(match.opponent || 'Rakip')}</span><span class="match3d-back-date">${esc(safeTime(match.timestamp))}${match.dnf?' · DNF':''}</span><span class="match3d-reveal">SKOR TABLASINA DÖN ↻</span></span>`+
      `</span></button>`;
  }
  if(pressTabs) pressTabs.addEventListener('click', event=>{
    const btn=event.target.closest('[data-press-match]');if(!btn)return;
    pressIndex=Number(btn.dataset.pressMatch);renderPress();
  });
  if(pressContent) pressContent.addEventListener('click', event=>{
    const btn=event.target.closest('[data-press-q]');if(!btn)return;
    const answer=btn.nextElementSibling;
    const shouldOpen=answer.hasAttribute('hidden');
    answer.toggleAttribute('hidden',!shouldOpen);btn.setAttribute('aria-expanded',String(shouldOpen));
  });
  if(stageFilters) stageFilters.addEventListener('click', event=>{
    const btn=event.target.closest('[data-3d-filter]');if(!btn || btn.disabled)return;
    group=btn.dataset['3dFilter'] || btn.getAttribute('data-3d-filter');cardIndex=0;flipped=false;renderStage();
  });
  if(stagePrev) stagePrev.addEventListener('click',()=>{const n=selected().length;if(!n)return;cardIndex=(cardIndex-1+n)%n;flipped=false;renderStage();});
  if(stageNext) stageNext.addEventListener('click',()=>{const n=selected().length;if(!n)return;cardIndex=(cardIndex+1)%n;flipped=false;renderStage();});
  if(stage) stage.addEventListener('click', event=>{
    const card=event.target.closest('.match3d-card');if(!card)return;
    flipped=!flipped;card.classList.toggle('is-flipped',flipped);card.setAttribute('aria-pressed',String(flipped));
  });
  function setMatches(snapshot) {
    if (!Array.isArray(snapshot?.matches)) return;
    const priorId=matches[pressIndex]?.id;
    matches=snapshot.matches.filter(m=>m&&num(m.goals)!==null&&num(m.conceded)!==null).slice(0,10);
    const index=matches.findIndex(m=>priorId&&m.id===priorId);
    pressIndex=index>=0?Math.min(index,4):0;
    const entries=selected();if(!entries.length){group='ALL';cardIndex=0;}
    cardIndex=0;flipped=false;renderPress();renderStage();
  }
  window.addEventListener('newkanka:club-data',event=>setMatches(event.detail?.snapshot));
  if(window.__newkankaClubSnapshot) setMatches(window.__newkankaClubSnapshot.snapshot);
  else if(location.protocol==='file:') setMatches({matches:[
    {id:'226694270580497',timestamp:1796164938,opponent:'tembel fc',goals:5,conceded:0,result:'G'},
    {id:'226768086680472',timestamp:1796163831,opponent:'BL U20',goals:0,conceded:5,result:'M'},
    {id:'224864694480017',timestamp:1796082283,opponent:'LazVeGaz',goals:3,conceded:2,result:'G'},
    {id:'sample-draw',timestamp:1796081041,opponent:'ARKADAŞ FC',goals:2,conceded:2,result:'B'},
  ]});
  else {renderPress();renderStage();}
})(typeof window === 'undefined' ? globalThis : window);
