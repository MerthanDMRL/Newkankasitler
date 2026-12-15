import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/api/club.js';
import { assembleManualSnapshot, readManualSnapshot } from '../lib/manual.mjs';
import { fakeImportDb } from './helpers/import-db.mjs';

const BASE = 'https://newkankasitler.pages.dev';
const START = Date.parse('2026-12-11T09:00:00.000Z');
const MATCH_TIME = START / 1000 - 3600;
function raw(played = 80, timestamp = MATCH_TIME) {
  const wins = played >= 49 ? played - 49 : played;
  const ties = played >= 49 ? 7 : 0;
  return {
    overall: [{ clubId: '2434404', gamesPlayed: String(played), wins: String(wins), ties: String(ties),
      losses: String(played - wins - ties), goals: String(played * 2), goalsAgainst: String(played), skillRating: '1500' }],
    members: { members: [{ name: 'Test Player', gamesPlayed: String(played), goals: '10', assists: '8',
      ratingAve: '7.2', proOverall: '80', passSuccessRate: '90', cleanSheets: '4' }] },
    matches: [{ matchId: 'test-' + timestamp, timestamp,
      clubs: { 2434404: { goals: '2', goalsAgainst: '1', wins: '1' }, 456: { goals: '1', details: { name: 'Test FC' } } } }],
  };
}
function snapshot(played = 79, mode = 'browser', time = START - 60_000, timestamp = MATCH_TIME) {
  const { snapshot: data } = assembleManualSnapshot(raw(played, timestamp));
  const captured = new Date(time).toISOString();
  return { ...data, importMode: mode, collectedAt: mode === 'browser' ? captured : null,
    fetchedAt: captured, fetched: { overall: captured, members: captured, matches: captured } };
}
function record(data, time = START - 30_000) {
  return { id: 1, data_json: JSON.stringify(data), updated_at: new Date(time).toISOString() };
}
function setup(t, { db = fakeImportDb({ record: record(snapshot()) }) } = {}) {
  const nativeDate = globalThis.Date;
  const oldCache = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  const clock = { now: START };
  class ClockDate extends nativeDate {
    constructor(...args) { super(...(args.length ? args : [clock.now])); }
    static now() { return clock.now; }
  }
  globalThis.Date = ClockDate;
  const saved = new Map();
  globalThis.caches = { default: {
    async match(request) {
      const item = saved.get(request.url);
      return item && item.expires > Date.now() ? item.response.clone() : undefined;
    },
    async put(request, response) {
      const seconds = Number(/max-age=(\d+)/.exec(response.headers.get('Cache-Control'))?.[1] || 0);
      saved.set(request.url, { response: response.clone(), expires: Date.now() + seconds * 1000 });
    },
  } };
  const network = { calls: [], data: raw(), blocked: new Set(), beforeResponse: null, responseHeaders: {} };
  t.mock.method(globalThis, 'fetch', async url => {
    const path = new URL(url).pathname;
    const section = path.endsWith('overallStats') ? 'overall' : path.endsWith('/stats') ? 'members' : 'matches';
    network.calls.push(section);
    if (network.beforeResponse) await network.beforeResponse(section);
    if (network.blocked.has(section)) return new Response('Private upstream body must never appear', { status: 403, headers: network.responseHeaders });
    return Response.json(network.data[section]);
  });
  t.after(() => {
    globalThis.Date = nativeDate;
    if (oldCache) Object.defineProperty(globalThis, 'caches', oldCache);
    else delete globalThis.caches;
  });
  return {
    db, clock, saved, network,
    async get(query = '?debug=1') {
      const response = await onRequest({ request: new Request(BASE + '/api/club' + query), env: db ? { TRIBUN_DB: db } : {} });
      return { response, body: await response.json() };
    },
    async cachedData() {
      const entry = [...saved.entries()].find(([key]) => key.includes('server-last-good'))?.[1];
      return entry ? entry.response.clone().json() : null;
    },
  };
}

test('browser snapshot 79 becomes a complete server snapshot 80 and persists its mode', async t => {
  const e = setup(t);
  const { response, body } = await e.get();
  assert.equal(response.status, 200);
  assert.deepEqual([body.version, body.serverManaged, body.sourceMode, body.live, body.cached, body.fallback, body.stale],
    [10, true, 'server', true, false, false, false]);
  assert.equal(body.browserImported, false);
  assert.equal(body.manual, false);
  assert.equal(body.data.overall.played, 80);
  assert.equal(body.data.importMode, 'server');
  assert.equal(body.debug.state, 'updated');
  assert.equal(body.debug.lastSuccessfulAt, body.data.fetchedAt);
  assert.equal(Date.parse(body.nextCheckAt) - Date.parse(body.data.fetchedAt), 60 * 60_000);
  assert.deepEqual(e.network.calls.sort(), ['matches', 'members', 'overall']);
  assert.equal(e.db.state.writes, 1);
  assert.equal(e.db.state.creates, 0);
  const saved = await readManualSnapshot(e.db, { strict: true });
  assert.equal(saved.snapshot.importMode, 'server');
  assert.match(saved.snapshot.source, /sunucudan otomatik/);
  assert.equal('passSuccessRate' in saved.snapshot.members[0], false);
  assert.equal('cleanSheets' in saved.snapshot.members[0], false);
  assert.equal((await e.get()).body.debug.state, 'stored-server');
  assert.equal(e.network.calls.length, 3);
});

test('79 -> 80 -> HTTP403 preserves 80; refresh=1 cannot bypass the 60-minute cooldown', async t => {
  const e = setup(t);
  await e.get();
  const before = structuredClone(e.db.state.record);
  e.clock.now += 61 * 60_000;
  e.network.blocked = new Set(['overall', 'members', 'matches']);
  const { body } = await e.get();
  assert.deepEqual([body.sourceMode, body.live, body.stale, body.fallback, body.cached], ['server', false, true, true, true]);
  assert.equal(body.data.overall.played, 80);
  assert.equal(body.debug.state, 'fetch-failed');
  assert.match(body.debug.lastError, /^overall: HTTP 403$/);
  assert.deepEqual(e.db.state.record, before);
  assert.equal(e.db.state.writes, 1);
  const next = await e.get('?refresh=1&debug=1');
  assert.equal(next.body.debug.state, 'cooldown');
  assert.equal(e.network.calls.length, 4);
  assert.equal(Date.parse(next.body.nextCheckAt) - e.clock.now, 60 * 60_000);
  const publicBody = (await e.get('')).body;
  assert.equal('debug' in publicBody, false);
  assert.equal('lastError' in publicBody, false);
  assert.equal(JSON.stringify(publicBody).includes('Private upstream'), false);
});

test('partial, empty, corrupt and wrong-club responses never replace any saved section', async t => {
  const e = setup(t);
  const before = structuredClone(e.db.state.record);
  const variants = [
    data => { e.network.blocked = new Set(['members']); },
    data => { data.members = { members: [] }; },
    data => { data.matches = []; },
    data => { data.overall[0].clubId = '999'; },
    data => { data.overall[0].gamesPlayed = 'NaN'; },
    data => { data.members.members[0].goals = '-1'; },
    data => { data.matches[0].clubs = { 999: { goals: '2' }, 456: { goals: '1' } }; },
  ];
  for (const [variantIndex, mutate] of variants.entries()) {
    e.saved.clear(); e.db.state.control = null; e.network.blocked.clear(); e.network.data = raw();
    const start = e.network.calls.length;
    mutate(e.network.data);
    const { body } = await e.get();
    assert.equal(body.fallback, true);
    assert.equal(body.data.overall.played, 79);
    assert.equal(body.sourceMode, 'browser');
    assert.equal(e.network.calls.length - start, [3,4].includes(variantIndex) ? 1 : 3);
    assert.deepEqual(e.db.state.record, before);
    assert.equal((await e.cachedData()).data.overall.played, 79);
  }
  assert.equal(e.db.state.writes, 0);
});

test('older match count and older latest match date are rejected without changing good data', async t => {
  const e = setup(t);
  const before = structuredClone(e.db.state.record);
  for (const data of [raw(78), raw(80, MATCH_TIME - 1)]) {
    e.saved.clear(); e.db.state.control = null; e.network.data = data;
    const { body } = await e.get();
    assert.equal(body.fallback, true);
    assert.equal(body.data.overall.played, 79);
    assert.match(body.debug.lastError, /older (statistics|dates)/);
    assert.deepEqual(e.db.state.record, before);
  }
});

test('only a fresh server record skips EA, and it expires after 60 minutes', async t => {
  const e = setup(t, { db: fakeImportDb({ record: record(snapshot(79, 'server')) }) });
  assert.equal((await e.get()).body.debug.state, 'stored-server');
  assert.equal(e.network.calls.length, 0);
  e.clock.now += 60 * 60_000;
  assert.equal((await e.get()).body.debug.state, 'updated');
  assert.equal(e.network.calls.length, 3);
});

test('new manual season reset invalidates an older high-count edge snapshot', async t => {
  const e = setup(t);
  await e.get();
  assert.equal((await e.cachedData()).data.overall.played, 80);
  e.clock.now += 61_000;
  e.db.state.record = record(snapshot(2, 'manual', e.clock.now), e.clock.now);
  e.network.data = raw(3);
  const { body } = await e.get();
  assert.equal(body.data.overall.played, 3);
  assert.equal(body.sourceMode, 'server');
  assert.equal(body.fallback, false);
  assert.equal(e.network.calls.length, 6);
  assert.equal(JSON.parse(e.db.state.record.data_json).overall.played, 3);
});

test('CAS conflict returns a new manual reset and never caches the superseded fetch', async t => {
  const e = setup(t);
  const reset = record(snapshot(2, 'manual'), START + 1000);
  e.db.state.beforeWrite = state => { state.record = structuredClone(reset); };
  const { body } = await e.get();
  assert.equal(body.debug.state, 'conflict');
  assert.equal(body.data.overall.played, 2);
  assert.equal(body.sourceMode, 'manual');
  assert.equal(body.live, false);
  assert.equal(body.cached, true);
  assert.deepEqual(e.db.state.record, reset);
  assert.equal(e.db.state.writes, 0);
  assert.equal((await e.cachedData()).data.overall.played, 79);
  assert.equal(e.network.calls.length, 3);
});

test('EA failure during an intervening import returns the newer D1 revision', async t => {
  const e = setup(t);
  e.network.blocked = new Set(['overall', 'members', 'matches']);
  const imported = record(snapshot(80, 'browser'), START + 1000);
  e.network.beforeResponse = () => {
    if (e.network.calls.length === 1) e.db.state.record = structuredClone(imported);
  };
  const { body } = await e.get();
  assert.equal(body.debug.state, 'fetch-failed');
  assert.equal(body.data.overall.played, 80);
  assert.equal(body.sourceMode, 'browser');
  assert.equal(body.fallback, true);
  assert.deepEqual(e.db.state.record, imported);
  assert.equal(e.network.calls.length, 1);
  assert.equal(e.db.state.writes, 0);
});

test('D1 read failure uses the last confirmed cache and does not trigger EA without the shared lock', async t => {
  const e = setup(t);
  await e.get();
  const before = structuredClone(e.db.state.record);
  e.db.state.failRead = true;
  e.clock.now += 61 * 60_000;
  const { body } = await e.get();
  assert.equal(body.data.overall.played, 80);
  assert.equal(body.live, false);
  assert.equal(body.fallback, true);
  assert.equal(body.refreshState, 'storage-unavailable');
  assert.match(body.debug.storageWarning, /D1_READ_FAILED/);
  assert.equal(JSON.stringify(body).includes('private diagnostic'), false);
  assert.equal(e.network.calls.length, 3);
  assert.deepEqual(e.db.state.record, before);
});

test('D1 write failure returns the durable previous record and missing table is initialized safely', async t => {
  const e = setup(t);
  const before = structuredClone(e.db.state.record);
  e.db.state.failWrite = true;
  const { body } = await e.get();
  assert.equal(body.live, false);
  assert.equal(body.data.overall.played, 79);
  assert.match(body.debug.storageWarning, /D1_WRITE_FAILED/);
  assert.deepEqual(e.db.state.record, before);
  assert.equal(e.network.calls.length, 3);
  assert.equal((await e.get()).body.debug.state, 'cooldown');
  e.clock.now += 61_000;
  e.saved.clear(); e.db.state.failWrite = false; e.db.state.tableExists = false; e.db.state.record = null;
  const missing = (await e.get()).body;
  assert.equal(missing.live, true);
  assert.equal(missing.data.overall.played, 80);
  assert.equal(e.db.state.creates, 1);
});

test('simultaneous requests use a shared D1 lease and never share I/O promises', async t => {
  const e = setup(t);
  const results = await Promise.all([e.get(), e.get('?refresh=1&debug=1'), e.get()]);
  assert.equal(e.network.calls.length, 3);
  assert.equal(e.db.state.writes, 1);
  assert.ok(results.every(({ body, response }) => response.status === 200 && [79,80].includes(body.data.overall.played)));
  assert.ok(results.some(({body}) => body.refreshState === 'updated'));
  assert.equal((await e.get()).body.data.overall.played, 80);
});

test('manual refresh bypasses hourly freshness but is throttled for 60 seconds', async t => {
  const e = setup(t);
  await e.get();
  e.network.data = raw(81);
  const fast = await e.get('?refresh=1&debug=1');
  assert.equal(fast.body.refreshState, 'rate-limited');
  assert.equal(fast.body.data.overall.played, 80);
  assert.equal(e.network.calls.length, 3);
  e.clock.now += 60_000;
  assert.equal((await e.get()).body.data.overall.played, 80);
  const forced = await e.get('?refresh=1&debug=1');
  assert.equal(forced.body.refreshState, 'updated');
  assert.equal(forced.body.data.overall.played, 81);
  assert.equal(e.network.calls.length, 6);
});

test('saved-only read returns last record without triggering EA, even when stale', async t => {
  const e = setup(t);
  const { body } = await e.get('?saved=1&debug=1');
  assert.equal(body.refreshState, 'saved-only');
  assert.equal(body.data.overall.played, 79);
  assert.equal(e.network.calls.length, 0);
  assert.equal(e.db.state.writes, 0);
});

test('EA failure inside the hour is retried only after the shared cooldown', async t => {
  const e = setup(t);
  await e.get();
  e.clock.now += 60_000;
  e.network.blocked = new Set(['overall','members','matches']);
  const failed = await e.get('?refresh=1&debug=1');
  assert.equal(failed.body.refreshState, 'fetch-failed');
  assert.equal(failed.body.data.overall.played, 80);
  assert.equal((await e.get()).body.refreshState, 'cooldown');
  e.clock.now += 60*60_000;
  e.network.blocked.clear(); e.network.data=raw(82);
  assert.equal((await e.get()).body.data.overall.played, 82);
});

test('a failed shared lease returns saved data instead of 500 or uncontrolled requests', async t => {
  const e = setup(t);
  e.db.state.failControl = true;
  const { body, response } = await e.get();
  assert.equal(response.status, 200);
  assert.equal(body.refreshState, 'storage-unavailable');
  assert.equal(body.data.overall.played, 79);
  assert.equal(e.network.calls.length, 0);
});

test('Retry-After survives the server guard and prevents forced refresh until its deadline', async t => {
  const e = setup(t); e.network.blocked.add('overall'); e.network.responseHeaders = {'Retry-After':'7200'};
  const first = (await e.get('?refresh=1&debug=1')).body;
  assert.equal(first.data.overall.played,79); assert.equal(first.refreshState,'fetch-failed');
  assert.equal(first.connectionPolicy,'v10.1');
  assert.equal(Date.parse(first.nextCheckAt)-e.clock.now,7200000);
  assert.deepEqual(e.network.calls,['overall']);
  e.clock.now += 60*60000;
  assert.equal((await e.get('?refresh=1&debug=1')).body.refreshState,'cooldown');
  assert.deepEqual(e.network.calls,['overall']);
  e.clock.now += 60*60000; e.network.blocked.clear();
  assert.equal((await e.get('?refresh=1&debug=1')).body.refreshState,'updated');
  assert.equal(e.network.calls.length,4);
});
