export const CLUB_ID = '2434404';
export const PLATFORM = 'common-gen5';

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const has = (value, key) => object(value) && Object.hasOwn(value, key);
const safeText = (value, fallback = '') => typeof value === 'string' ? value.trim().slice(0, 140) : fallback;

// Accept EA's decimal number strings, never JavaScript's boolean/object coercion.
// Missing optional statistics stay null. Present but corrupt statistics reject the
// whole section so the caller can keep the last known-good snapshot.
function numeric(value, field, { optional = false, integer = false } = {}) {
  if (value === null || value === undefined) {
    if (optional) return null;
    throw new Error(`EA ${field} missing`);
  }
  if ((typeof value !== 'number' && typeof value !== 'string') ||
      (typeof value === 'string' && !(integer ? /^\d+$/ : /^\d+(?:\.\d+)?$/).test(value.trim()))) {
    throw new Error(`EA ${field} invalid number format`);
  }
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 ||
      (integer && !Number.isSafeInteger(number))) throw new Error(`EA ${field} invalid number`);
  return number;
}
const count = (value, field, optional = false) => numeric(value, field, { optional, integer: true });
const optionalNumber = (value, field) => numeric(value, field, { optional: true });

function ownClubRow(raw) {
  let row;
  if (Array.isArray(raw)) {
    const selected = raw.filter(item => has(item, 'clubId') && String(item.clubId) === CLUB_ID);
    if (selected.length !== 1) throw new Error('EA overallStats format requires one matching club');
    row = selected[0];
  } else if (has(raw, CLUB_ID)) {
    row = raw[CLUB_ID];
  } else if (has(raw, 'clubId') && String(raw.clubId) === CLUB_ID) {
    row = raw;
  }
  if (!object(row) || (has(row, 'clubId') && String(row.clubId) !== CLUB_ID)) {
    throw new Error('EA overallStats format missing matching club');
  }
  return row;
}

export function normalizeOverall(raw) {
  const row = ownClubRow(raw);
  const data = {
    played: count(row.gamesPlayed, 'gamesPlayed'), wins: count(row.wins, 'wins'), draws: count(row.ties, 'ties'),
    losses: count(row.losses, 'losses'), goals: count(row.goals, 'goals'),
    goalsAgainst: count(row.goalsAgainst, 'goalsAgainst', true), skillRating: count(row.skillRating, 'skillRating', true),
  };
  if (data.wins + data.draws + data.losses > data.played) throw new Error('EA overallStats results exceed gamesPlayed');
  return data;
}

export function normalizeMembers(raw) {
  const rows = Array.isArray(raw?.members) ? raw.members : Array.isArray(raw) ? raw : null;
  if (!rows || rows.length > 100) throw new Error('EA members/stats format missing or oversized');
  if (has(raw, 'clubId') && String(raw.clubId) !== CLUB_ID) throw new Error('EA members/stats club mismatch');
  const names = new Set();
  return rows.map(row => {
    if (!object(row) || typeof row.name !== 'string' || !row.name.trim() || row.name.trim().length > 140 || /[\u0000-\u001f\u007f]/.test(row.name)) {
      throw new Error('EA member name format missing or invalid');
    }
    if (has(row, 'clubId') && String(row.clubId) !== CLUB_ID) throw new Error('EA member club mismatch');
    const name = row.name.trim();
    const identity = name.toLowerCase();
    if (names.has(identity)) throw new Error('EA member name duplicated');
    names.add(identity);
    if (row.favoritePosition !== null && row.favoritePosition !== undefined && typeof row.favoritePosition !== 'string') throw new Error('EA member position format invalid');
    return {
      name, played: count(row.gamesPlayed, 'member gamesPlayed'),
      goals: count(row.goals, 'member goals'), assists: count(row.assists, 'member assists'),
      rating: optionalNumber(row.ratingAve, 'member ratingAve'), overall: count(row.proOverall, 'member proOverall', true),
      motm: count(row.manOfTheMatch, 'member manOfTheMatch', true), position: safeText(row.favoritePosition),
      shotSuccessRate: optionalNumber(row.shotSuccessRate, 'member shotSuccessRate'),
      passesMade: count(row.passesMade, 'member passesMade', true), tacklesMade: count(row.tacklesMade, 'member tacklesMade', true),
      redCards: count(row.redCards, 'member redCards', true),
      winRate: optionalNumber(row.winRate, 'member winRate'),
      passSuccessRate: optionalNumber(row.passSuccessRate, 'member passSuccessRate'),
      tackleSuccessRate: optionalNumber(row.tackleSuccessRate, 'member tackleSuccessRate'),
      cleanSheetsDef: count(row.cleanSheetsDef, 'member cleanSheetsDef', true),
      cleanSheetsGK: count(row.cleanSheetsGK, 'member cleanSheetsGK', true),
    };
  }).sort((a, b) => b.played - a.played || b.goals - a.goals);
}

function matchResult(own, goals, against) {
  const w = count(own.wins, 'match wins', true) ?? 0;
  const t = count(own.ties, 'match ties', true) ?? 0;
  const l = count(own.losses, 'match losses', true) ?? 0;
  if (w + t + l > 1) throw new Error('EA match result flags inconsistent');
  if (w > 0) return 'G';
  if (t > 0) return 'B';
  if (l > 0) return 'M';
  return goals > against ? 'G' : goals < against ? 'M' : 'B';
}

function dnfFlag(value) {
  const flag = count(value, 'winnerByDnf', true) ?? 0;
  if (flag > 1) throw new Error('EA winnerByDnf invalid flag');
  return flag === 1;
}

function matchId(value) {
  if ((typeof value !== 'string' && typeof value !== 'number') ||
      (typeof value === 'number' && (!Number.isSafeInteger(value) || value <= 0))) throw new Error('EA matchId format missing or invalid');
  const id = String(value).trim();
  if (!id || id.length > 140 || /[\s\u0000-\u001f\u007f]/.test(id)) throw new Error('EA matchId format missing or invalid');
  return id;
}

// Only explicitly named EA fields are used; encoded events are not guessed.
const detailFields = {shots:'shots',shotsOnTarget:'shotsontarget',passesMade:'passesmade',passAttempts:'passattempts',tacklesMade:'tacklesmade',tackleAttempts:'tackleattempts',saves:'saves',redCards:'redcards'};
function detailNumber(value, integer = true) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !/^\d+(?:\.\d+)?$/.test(value.trim())) return null;
  const n = Number(value); return Number.isFinite(n) && n >= 0 && (!integer || Number.isSafeInteger(n)) ? n : null;
}
function playerMetrics(raw) {
  return Object.fromEntries(Object.entries(detailFields).map(([name,key])=>[name,detailNumber(raw?.[key] ?? (name==='shotsOnTarget'?raw?.shotsOnTarget:undefined))]));
}
function matchSide(row,id,includePlayers) {
  const raw = row?.players?.[id];
  const records = object(raw) ? Object.values(raw).filter(object).slice(0,30) : [];
  const players = records.filter(r=>typeof r.playername==='string' && r.playername.trim()).map(r=>({
    name:safeText(r.playername), position:safeText(r.pos), rating:detailNumber(r.rating,false), goals:detailNumber(r.goals), assists:detailNumber(r.assists), motm:detailNumber(r.mom)===1,
    ...playerMetrics(r),
  }));
  const aggregate = row?.aggregate?.[id];
  if (!records.length && !object(aggregate)) return null;
  const stats = playerMetrics(aggregate);
  for (const key of Object.keys(stats)) {
    const values = records.map(r=>playerMetrics(r)[key]);
    if (stats[key]===null && values.length && values.every(v=>v!==null)) stats[key]=values.reduce((a,b)=>a+b,0);
  }
  return {stats, playerCount:records.length || null, ...(includePlayers ? {players} : {})};
}

export function normalizeMatches(raw) {
  if (!Array.isArray(raw) || raw.length > 100) throw new Error('EA clubs/matches format missing or oversized');
  const matches = [];
  const ids = new Set();
  for (const row of raw) {
    const clubs = row?.clubs;
    if (!object(row) || !object(clubs) || !has(clubs, CLUB_ID) || !object(clubs[CLUB_ID])) throw new Error('EA match format missing matching club');
    const opponents = Object.keys(clubs).filter(id => id !== CLUB_ID);
    if (opponents.length !== 1 || !/^\d+$/.test(opponents[0]) || !object(clubs[opponents[0]])) throw new Error('EA match format requires one opponent');
    const own = clubs[CLUB_ID], opponent = clubs[opponents[0]];
    const id = matchId(row.matchId);
    if (ids.has(id)) throw new Error('EA matchId duplicated');
    ids.add(id);
    const goals = count(own.goals, 'match goals');
    const opponentGoals = count(opponent.goals, 'opponent goals', true);
    const conceded = count(own.goalsAgainst ?? opponentGoals, 'match goalsAgainst');
    if (opponentGoals !== null && opponentGoals !== conceded) throw new Error('EA match scores inconsistent');
    const opponentConceded = count(opponent.goalsAgainst, 'opponent goalsAgainst', true);
    if (opponentConceded !== null && opponentConceded !== goals) throw new Error('EA match scores inconsistent');
    let ts = count(row.timestamp ?? own.date, 'match timestamp');
    if (ts > 1e12) ts = Math.floor(ts / 1000);
    if (ts <= 0 || !Number.isFinite(new Date(ts * 1000).getTime())) throw new Error('EA match timestamp invalid');
    const ownDnf = dnfFlag(own.winnerByDnf), opponentDnf = dnfFlag(opponent.winnerByDnf);
    matches.push({
      id,
      timestamp: ts,
      opponent: safeText(opponent?.details?.name || opponent?.name || 'Rakip Takim', 'Rakip Takim'),
      goals, conceded,
      result: matchResult(own, goals, conceded),
      type: 'leagueMatch',
      dnf: ownDnf || opponentDnf,
      detail: { own: matchSide(row, CLUB_ID, true), opponent: matchSide(row, opponents[0], false) },
    });
  }
  return matches.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).slice(0, 10);
}

export function mergeMatches(previous, latest, max = 200) {
  const seen = new Set();
  return [...latest, ...(Array.isArray(previous) ? previous : [])]
    .filter(match => {
      if (!match || !match.id || seen.has(match.id)) return false;
      seen.add(match.id); return true;
    })
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).slice(0, max);
}

export function prepareSnapshot({ previous, overall, members, matches, errors = [] }) {
  if (overall === undefined && members === undefined && matches === undefined) throw new Error('EA endpoints unavailable');
  const old = previous && typeof previous === 'object' ? previous : {};
  const updated = new Date().toISOString();
  const fetched = { ...(old.fetched ?? {}) };
  if (overall !== undefined) fetched.overall = updated;
  if (members !== undefined) fetched.members = updated;
  if (matches !== undefined) fetched.matches = updated;
  return {
    version: 1, clubId: CLUB_ID, platform: PLATFORM,
    fetchedAt: updated, fetched,
    overall: overall !== undefined ? overall : old.overall ?? null,
    members: members !== undefined ? members : old.members ?? null,
    matches: matches !== undefined ? matches : old.matches ?? null,
    warnings: errors.slice(0, 3),
    source: 'EA Sports FC Clubs (unofficial public endpoints)',
  };
}
