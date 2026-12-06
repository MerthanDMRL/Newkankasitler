export const CLUB_ID = '2434404';
export const PLATFORM = 'common-gen5';

const numeric = (value, fallback = null) => {
  if (value === null || value === undefined || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};
const safeText = (value, fallback = '') => typeof value === 'string' ? value.trim().slice(0, 140) : fallback;
const nonneg = (value, fallback = null) => {
  const number = numeric(value, fallback);
  return number === null ? null : Math.max(0, number);
};

export function normalizeOverall(raw) {
  const row = Array.isArray(raw) ? raw.find(r => String(r?.clubId) === CLUB_ID) ?? raw[0] : raw?.[CLUB_ID] ?? raw;
  if (!row || typeof row !== 'object' || !('gamesPlayed' in row)) throw new Error('EA overallStats format missing');
  return {
    played: nonneg(row.gamesPlayed, 0), wins: nonneg(row.wins, 0), draws: nonneg(row.ties, 0),
    losses: nonneg(row.losses, 0), goals: nonneg(row.goals, 0),
    goalsAgainst: nonneg(row.goalsAgainst), skillRating: nonneg(row.skillRating),
  };
}

export function normalizeMembers(raw) {
  const rows = Array.isArray(raw?.members) ? raw.members : Array.isArray(raw) ? raw : null;
  if (!rows) throw new Error('EA members/stats format missing');
  return rows.filter(row => typeof row?.name === 'string' && row.name.trim()).map(row => ({
    name: safeText(row.name), played: nonneg(row.gamesPlayed, 0),
    goals: nonneg(row.goals, 0), assists: nonneg(row.assists, 0),
    rating: numeric(row.ratingAve), overall: nonneg(row.proOverall),
    motm: nonneg(row.manOfTheMatch, 0), position: safeText(row.favoritePosition),
    shotSuccessRate: nonneg(row.shotSuccessRate),
    passesMade: nonneg(row.passesMade), tacklesMade: nonneg(row.tacklesMade),
    redCards: nonneg(row.redCards),
  })).sort((a, b) => b.played - a.played || b.goals - a.goals);
}

function matchResult(own, goals, against) {
  const w = numeric(own?.wins, 0), t = numeric(own?.ties, 0), l = numeric(own?.losses, 0);
  if (w > 0) return 'G';
  if (t > 0) return 'B';
  if (l > 0) return 'M';
  if (goals === null || against === null) return '?';
  return goals > against ? 'G' : goals < against ? 'M' : 'B';
}

export function normalizeMatches(raw) {
  if (raw === null) return [];
  if (!Array.isArray(raw)) throw new Error('EA clubs/matches format missing');
  const matches = [];
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue;
    const clubs = row.clubs ?? {};
    const own = clubs[CLUB_ID] ?? clubs[Number(CLUB_ID)];
    if (!own) continue;
    const opponentId = Object.keys(clubs).find(id => id !== CLUB_ID);
    const opponent = opponentId ? clubs[opponentId] : null;
    const goals = nonneg(own.goals);
    const conceded = nonneg(own.goalsAgainst, nonneg(opponent?.goals));
    let ts = numeric(row.timestamp, numeric(own.date));
    if (ts && ts > 1e12) ts = Math.floor(ts / 1000);
    matches.push({
      id: safeText(String(row.matchId ?? `${ts ?? 0}-${opponentId ?? ''}-${goals ?? 'x'}`)),
      timestamp: ts,
      opponent: safeText(opponent?.details?.name || opponent?.name || 'Rakip Takim', 'Rakip Takim'),
      goals, conceded,
      result: matchResult(own, goals, conceded),
      type: 'leagueMatch',
      dnf: String(own.winnerByDnf ?? '') === '1' || String(opponent?.winnerByDnf ?? '') === '1',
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
