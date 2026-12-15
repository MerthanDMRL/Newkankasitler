// Detail-aware browser import contract. Null is unknown, not zero.
const known = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const stamp = s => Date.parse(s || '');
const latest = s => Math.max(0, ...(s?.matches || []).map(m => m.timestamp || 0));
const recent = s => (s?.matches || []).slice(0,5);
export function detailSummary(snapshot) {
  const matches = recent(snapshot);
  const detailed = matches.filter(m => {
    const side = m?.detail?.own;
    return side && Array.isArray(side.players) && side.players.length > 0 &&
      side.players.every(p => typeof p.name === 'string' && p.name.length && known(p.goals) && known(p.assists) && known(p.rating)) &&
      ['shots','passesMade','tacklesMade','redCards','saves'].every(k=>known(side.stats?.[k]));
  });
  return { arenaMatches: matches.length, detailedMatches: detailed.length,
    playerRows: detailed.reduce((n,m)=>n+m.detail.own.players.length,0),
    shotsOnTargetMatches: detailed.filter(m=>known(m.detail.own.stats?.shotsOnTarget)).length };
}
export function validateDetailCapture(snapshot, ...baselines) {
  const summary = detailSummary(snapshot);
  const minimum = Math.min(5, snapshot?.overall?.played || 0);
  if (!minimum || summary.arenaMatches < minimum || summary.detailedMatches !== summary.arenaMatches) return { code:'DETAILS_MISSING', message:'Son 5 ma\u00e7\u0131n oyuncu ve tak\u0131m detaylar\u0131 eksik; mevcut kay\u0131t korundu.' };
  for (const old of baselines.filter(Boolean)) {
    if (snapshot.overall.played < (old.overall?.played || 0) || latest(snapshot) < latest(old)) return {code:'OLDER_STATS', message:'EA yan\u0131t\u0131 mevcut kay\u0131ttan eski. Kay\u0131t de\u011fi\u015ftirilmedi.'};
    if (Number.isFinite(stamp(old.fetchedAt)) && stamp(snapshot.fetchedAt) + 300000 < stamp(old.fetchedAt)) return {code:'STALE_IMPORT',message:'Daha yeni bir aktar\u0131m zaten kay\u0131tl\u0131.'};
  }
  return null;
}
// A newer score-only response must not erase confirmed statistics for the
// exact same match. Never transfer statistics between different matches.
function combineSide(next, old) {
  if (!next) return old ?? null;
  if (!old) return next;
  const stats = {...(old.stats||{})};
  for (const [key,value] of Object.entries(next.stats||{})) if(value!=null || !(key in stats)) stats[key]=value;
  let players=next.players;
  if(Array.isArray(old.players)) {
    if(!Array.isArray(players)||!players.length) players=old.players;
    else players=players.map(p=>{const prev=old.players.find(x=>x.name.toLowerCase()===p.name.toLowerCase()); if(!prev)return p;const merged={...prev};for(const [k,v] of Object.entries(p))if(v!=null||!(k in merged))merged[k]=v;return merged;});
  }
  return {...next,stats,playerCount:next.playerCount??old.playerCount,...(Array.isArray(players)?{players}:{})};
}
export function preserveMatchDetails(snapshot, ...baselines) {
  const oldMatches=baselines.flatMap(s=>s?.matches||[]);
  if(!Array.isArray(snapshot?.matches))return snapshot;
  return {...snapshot,matches:snapshot.matches.map(m=>{
    const old=oldMatches.find(x=>x.id===m.id && x.timestamp===m.timestamp && x.goals===m.goals && x.conceded===m.conceded && x.detail && (x.detail.own||x.detail.opponent));
    if(!old)return m;
    return {...m,detail:{own:combineSide(m.detail?.own,old.detail.own),opponent:combineSide(m.detail?.opponent,old.detail.opponent)}};
  })};
}
