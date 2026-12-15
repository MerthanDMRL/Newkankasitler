import { makeIssues } from './newspaper-engine.mjs';

const cover = document.getElementById('paperCover');
const cards = document.getElementById('paperArchive');
const state = document.getElementById('paperLiveState');
const count = document.getElementById('paperIssueCount');
const paperModal = document.getElementById('paperModal');
const paperModalBody = document.getElementById('paperModalBody');
const paperModalTitle = document.getElementById('paperModalTitle');
const paperModalLabel = document.getElementById('paperModalLabel');
const paperCopy = document.getElementById('paperCopy');
const filterButtons = document.querySelectorAll('[data-paper-filter]');
let issues = [];
let activeFilter = 'ALL';
let activeIssue = null;
let live = false;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeId = value => String(value ?? '').replace(/[^0-9A-Za-z_-]/g,'');

function drama(i) { return i.result==='G' && i.goals-i.conceded>=3 ? 'big-win' : i.result==='M' && i.conceded-i.goals>=3 ? 'big-loss' : 'regular'; }
function resultClass(i) { return i.result==='G'?'paper-win':i.result==='M'?'paper-loss':i.result==='B'?'paper-draw':'paper-dnf'; }
function resultName(i) { return i.result==='G'?'GALİBİYET':i.result==='M'?'MAĞLUBİYET':i.result==='B'?'BERABERLİK':'DNF'; }
function markupCover(i) {
  return `<div class="paper-topline"><span>EKSTRA! · MAÇ SONU ÖZEL SAYISI</span><span>${esc(i.date)}</span></div>`+
    `<div class="paper-cover-main"><div class="paper-cover-copy">`+
    `<div class="paper-kicker"><span class="paper-result ${resultClass(i)}">${resultName(i)}</span><span>EA FC CLUBS · SON MAÇ</span></div>`+
    `<h3>${esc(i.title)}</h3><p>${esc(i.lead)}</p>`+
    `<button class="paper-open" data-paper-id="${esc(i.id)}">GAZETEYİ OKU <span aria-hidden="true">↗</span></button>`+
    `</div><div class="paper-scorebox"><span>MAÇ SONU</span><div class="paper-scoreline">${i.goals}<b>:</b>${i.conceded}</div>`+
    `<span>NEWKANKASITLE</span><strong>vs</strong><span>${esc(i.opponent)}</span></div></div>`+
    `<div class="paper-footline"><span>TARAFTARIN NABZI</span><span>MAÇ SONU ÖZEL</span></div>`;
}
function markupCard(i, n) {
  return `<article class="paper-article-card ${resultClass(i)} ${drama(i)}"><div class="paper-card-meta"><span>SAYI ${String(n+1).padStart(2,'0')}</span><span>${esc(i.date)}</span></div>`+
    `<div class="paper-card-score"><b>NEWKANKASITLE</b> <strong>${i.score}</strong><b>${esc(i.opponent)}</b></div>`+
    `<span class="paper-card-tag">${esc(i.category)}</span><h4>${esc(i.title)}</h4><p>${esc(i.lead)}</p>`+
    `<button type="button" data-paper-id="${esc(i.id)}" class="paper-link">HABERİN TAMAMINI OKU <span aria-hidden="true">↗</span></button></article>`;
}
function render() {
  if (!issues.length) {
    state.textContent = live ? 'EA bu kulüp için maç kaydı döndürmedi.' : 'EA maç verileri bekleniyor...';
    cover.innerHTML = '<p class="paper-loading">Yeni sayı EA maç verileriyle hazırlanıyor...</p>';
    cards.innerHTML = '';
    count.textContent = '0 SAYI';
    return;
  }
  cover.innerHTML = markupCover(issues[0]);
  cover.dataset.matchMood = issues[0].result;
  cover.dataset.drama = drama(issues[0]);
  const shell = document.querySelector('.paper-shell');
  if (shell) { shell.dataset.matchMood = issues[0].result; shell.dataset.drama = drama(issues[0]); }
  const selected = activeFilter==='ALL' ? issues : issues.filter(i=>i.result===activeFilter);
  count.textContent = `${selected.length} / ${issues.length} SAYI`;
  cards.innerHTML = selected.length ? selected.map((i)=>markupCard(i, issues.indexOf(i))).join(''):
    `<div class="paper-empty">Bu kategoride kayıtlı maç bulunamadı.</div>`;
  state.textContent = live ? `SON ${issues.length} MAÇ · GÜNCEL SAYILAR` : `SON MAÇLAR · ÖNCEKİ SAYILAR`;
}
function setEditionData(snapshot, {stale=false, demo=false}={}) {
  if (!snapshot || !Array.isArray(snapshot.matches)) return;
  issues = makeIssues(snapshot.matches);
  live = !demo;
  render();
  if (stale) state.textContent += ' · Son alınan veriler (eski olabilir)';
  const id = new URLSearchParams(location.search).get('gazete');
  if(id && issues.some(i=>i.id===id)) openEdition(id, false);
}
function openEdition(id, changeUrl = true) {
  const issue = issues.find(i=>i.id===String(id));
  if (!issue) return;
  activeIssue = issue;
  const dialog = paperModal.querySelector('.paper-dialog');
  if (dialog) dialog.dataset.matchMood = issue.result;
  paperModalLabel.textContent = `KANKASI SPOR GAZETESİ · ${resultName(issue)} · ${issue.date}`;
  paperModalTitle.textContent = issue.title;
  paperModalBody.innerHTML = `<div class="paper-dialog-score">NEWKANKASITLE <b>${issue.goals} : ${issue.conceded}</b> ${esc(issue.opponent)}</div>`+
    issue.paragraphs.map(p=>`<p>${esc(p)}</p>`).join('');
  paperModal.classList.add('show');
  paperModal.setAttribute('aria-hidden','false');
  document.body.classList.add('paper-modal-open');
  document.getElementById('paperClose').focus();
  if (changeUrl && location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.set('gazete', issue.id);
    url.hash = 'mac-gazetesi';
    history.replaceState(null, '', url);
  }
}
function closeEdition() {
  paperModal.classList.remove('show');
  paperModal.setAttribute('aria-hidden','true');
  document.body.classList.remove('paper-modal-open');
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    if(url.searchParams.has('gazete')) {
      url.searchParams.delete('gazete');
      history.replaceState(null,'',url);
    }
  }
  activeIssue = null;
}
async function shareEdition() {
  if (!activeIssue) return;
  const url = new URL(location.href);
  url.searchParams.set('gazete', activeIssue.id);
  url.hash = 'mac-gazetesi';
  const text = `🗞️ ${activeIssue.title} — Newkankasitle ${activeIssue.score} ${activeIssue.opponent}\n${url.toString()}`;
  try {
    await navigator.clipboard.writeText(text);
    paperCopy.textContent = 'KOPYALANDI ✓';
    setTimeout(()=>{paperCopy.textContent = 'HABERİ PAYLAŞ / KOPYALA';}, 2000);
  } catch {
    window.prompt('Gazete bağlantısını kopyala:', url.toString());
  }
}

document.getElementById('mac-gazetesi').addEventListener('click', event => {
  const btn = event.target.closest('[data-paper-id]');
  if (btn) openEdition(btn.dataset.paperId);
});
filterButtons.forEach(button => button.addEventListener('click', () => {
  activeFilter = button.dataset.paperFilter;
  filterButtons.forEach(b => b.setAttribute('aria-pressed',String(b===button)));
  render();
}));
document.getElementById('paperClose').addEventListener('click',closeEdition);
paperModal.addEventListener('click',event=>{if(event.target===paperModal) closeEdition();});
document.addEventListener('keydown',event=>{if(event.key==='Escape' && paperModal.classList.contains('show')) closeEdition();});
paperCopy.addEventListener('click', shareEdition);
window.addEventListener('newkanka:club-data', event => setEditionData(event.detail.snapshot,{stale:event.detail.stale}));

// The older EA widget may have finished before the newspaper module initialized.
if (window.__newkankaClubSnapshot) {
  const { snapshot, stale } = window.__newkankaClubSnapshot;
  setEditionData(snapshot, {stale});
} else if (location.protocol === 'file:') {
  // Clearly labeled offline preview based on historical example matches.
  setEditionData({matches:[
    {id:'226694270580497',timestamp:1796164938,opponent:'tembel fc',goals:5,conceded:0,result:'G'},
    {id:'226768086680472',timestamp:1796163831,opponent:'BL U20',goals:0,conceded:5,result:'M'},
    {id:'224864694480017',timestamp:1796082283,opponent:'LazVeGaz',goals:3,conceded:2,result:'G'},
  ]}, {demo:true});
}
