import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeOverall, normalizeMembers, normalizeMatches,
  mergeMatches, prepareSnapshot,
} from '../lib/normalize.mjs';

const club = '2434404';
const other = '9876';

test('overall record converts string numbers', () => {
  assert.deepEqual(normalizeOverall([{ clubId: club, gamesPlayed: '19', wins: '4', ties: '2', losses: '13', goals: '21', goalsAgainst: '44', skillRating: '1200' }]), {
    played: 19, wins: 4, draws: 2, losses: 13, goals: 21, goalsAgainst: 44, skillRating: 1200,
  });
});

test('season member records include real rating and totals', () => {
  const rows = normalizeMembers({ members: [
    { name: 'Kargaroff', gamesPlayed: '19', goals: '11', assists: '2', ratingAve: '6.7', manOfTheMatch: '2', favoritePosition: 'forward', proOverall: '80' },
    { name: 'Silentparadisse', gamesPlayed: '16', goals: '2', assists: '8', ratingAve: '7.2', favoritePosition: 'midfielder' },
  ] });
  assert.equal(rows[0].name, 'Kargaroff');
  assert.equal(rows[0].rating, 6.7);
  assert.equal(rows[1].assists, 8);
});

test('win/loss and draw match codes are parsed', () => {
  const raw = [
    { matchId: '1', timestamp: 1764600000, clubs: { [club]: { goals: '5', goalsAgainst: '0', wins: '1' }, [other]: { details: { name: 'tembel fc' }, goals: '0' } } },
    { matchId: '2', timestamp: 1764500000, clubs: { [club]: { goals: '2', goalsAgainst: '2', wins: '0', ties: '0', losses: '0' }, [other]: { details: { name: 'Another FC' }, goals: '2' } } },
    { matchId: '3', timestamp: 1764400000, clubs: { [club]: { goals: '0', goalsAgainst: '5', losses: '1' }, [other]: { details: { name: 'BL U20' }, goals: '5' } } },
  ];
  assert.deepEqual(normalizeMatches(raw).map(row => row.result), ['G', 'B', 'M']);
  assert.deepEqual(normalizeMatches(raw).map(row => row.opponent), ['tembel fc','Another FC','BL U20']);
});

test('archive deduplicates old and new matches', () => {
  assert.deepEqual(mergeMatches([{ id: '1', timestamp: 2 }, { id: '2', timestamp: 1 }], [{ id: '1', timestamp: 3 }, { id: '3', timestamp: 4 }]).map(row => row.id), ['3', '1', '2']);
});

test('partial sync keeps previous data without pretending older data is new', () => {
  const previous = { overall: { played: 9 }, members: [{ name: 'old' }], fetched: { overall: '2026-11-01T00:00:00Z', members: '2026-11-01T00:00:00Z' } };
  const snapshot = prepareSnapshot({ previous, matches: [], errors: ['members: HTTP 403'] });
  assert.equal(snapshot.overall.played, 9);
  assert.equal(snapshot.members[0].name, 'old');
  assert.equal(snapshot.fetched.members, previous.fetched.members);
  assert.equal(snapshot.matches.length, 0);
  assert.ok(snapshot.fetched.matches);
});

test('member details expose explicitly named EA member-list fields', () => {
  const [player] = normalizeMembers({ members: [{
    name: 'Player1', gamesPlayed:'20', goals:'5', assists:'8', ratingAve:'7.4',
    shotSuccessRate:'45', passesMade:'340', tacklesMade:'12', redCards:'1',
    manOfTheMatch:'3', proOverall:'81', favoritePosition:'midfielder',
    passSuccessRate:'94', tackleSuccessRate:'62', cleanSheetsDef:'9',
    cleanSheetsGK:'2', winRate:'80',
  }] });
  assert.deepEqual({
    shotSuccessRate: player.shotSuccessRate,
    passesMade: player.passesMade,
    tacklesMade: player.tacklesMade,
    redCards: player.redCards,
    motm: player.motm,
    overall: player.overall,
  }, {shotSuccessRate:45, passesMade:340, tacklesMade:12, redCards:1, motm:3, overall:81});
  assert.equal(player.passSuccessRate,94); assert.equal(player.tackleSuccessRate,62); assert.equal(player.cleanSheetsDef,9); assert.equal(player.cleanSheetsGK,2); assert.equal(player.winRate,80); assert.equal(player.passRate,undefined);
});

test('missing EA stats stay null instead of inventing zero values', () => {
  const [player] = normalizeMembers({members:[{name:'NewPlayer',gamesPlayed:'0',goals:'0',assists:'0'}]});
  assert.equal(player.shotSuccessRate,null);
  assert.equal(player.passesMade,null);
  assert.equal(player.tacklesMade,null);
  assert.equal(player.redCards,null);
});
