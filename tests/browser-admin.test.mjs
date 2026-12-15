import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest as admin } from '../functions/api/admin-ea.js';
import { getServerManagedClub } from '../lib/server-sync.mjs';
const club = async ({request,env}) => {const a=await getServerManagedClub(request.url,env.TRIBUN_DB);return Response.json({...a.body,debug:a.details},{status:a.status});};
import { readManualSnapshot, writeManualSnapshot } from '../lib/manual.mjs';
import { fakeImportDb } from './helpers/import-db.mjs';

const BASE = 'https://newkankasitler.pages.dev';
const EXTENSION = 'chrome-extension://' + 'a'.repeat(32);
const PASSWORD = 'Yalnızca_Test_Şifresi_2026';
const HASH = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(PASSWORD))), byte => byte.toString(16).padStart(2, '0')).join('');
// Overall values are the real shape supplied by the user; player/match fixtures are synthetic.
const overall = [{ clubId: '2434404', gamesPlayed: '66', wins: '26', ties: '5', losses: '35', goals: '116', goalsAgainst: '137', skillRating: '1449' }];
const members = { members: [{ name: 'Kargaroff', gamesPlayed: '52', goals: '39', assists: '11', ratingAve: '7.1', passSuccessRate: '88', tacklesSuccessRate: '71', cleanSheets: '2', winPercentage: '51' }] };
const matches = [{ matchId: 'test-999', timestamp: 1796660000, clubs: { 2434404: { goals: '2', goalsAgainst: '0', wins: '1' }, 456: { goals: '0', details: { name: 'Test FC' } } } }];
const payload = extras => ({ mode: 'browser', collectedAt: new Date().toISOString(), overall: structuredClone(overall), members: structuredClone(members), matches: structuredClone(matches), ...extras });
const env = db => ({ TRIBUN_DB: db, EA_ADMIN_KEY: PASSWORD });
function request(body, { origin = EXTENSION, hash = HASH, method = 'POST', headers = {} } = {}) {
  const combined = { 'Content-Type': 'application/json', 'X-Kanka-Admin-Hash': hash, ...headers };
  if (origin !== null) combined.Origin = origin;
  return new Request(BASE + '/api/admin-ea', { method, headers: combined, body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined });
}
const post = (db, body, options) => admin({ request: request(body, options), env: env(db) });

test('public discovery advertises V10 without creating tables or exposing credentials', async () => {
  const db = fakeImportDb({ tableExists: false });
  const response = await admin({ request: new Request(BASE + '/api/admin-ea'), env: env(db) });
  assert.equal(response.status, 200);
  const info = await response.json();
  assert.equal(info.version, 10);
  assert.equal(info.serverManaged, true);
  assert.equal(info.browserImport, true);
  assert.equal(info.configured, true);
  assert.equal(info.ready, false);
  assert.equal(db.state.creates, 0);
  assert.equal(JSON.stringify(info).includes(HASH), false);
  assert.equal(JSON.stringify(info).includes(PASSWORD), false);
});

test('only an authenticated check prepares a missing table; repeated checks are idempotent', async () => {
  const db = fakeImportDb({ tableExists: false });
  assert.equal((await post(db, { action: 'check' }, { hash: '0'.repeat(64) })).status, 403);
  assert.equal(db.state.reads, 0);
  assert.equal(db.state.creates, 0);
  const response = await post(db, { action: 'check' });
  assert.equal(response.status, 200);
  const info = await response.json();
  assert.equal(info.storageReady, true);
  assert.equal(info.ready, false);
  assert.equal(info.importMode, null);
  assert.equal(db.state.creates, 1);
  assert.equal(db.state.writes, 0);
  assert.equal((await post(db, { action: 'check' })).status, 200);
  assert.equal(db.state.creates, 1);
});

test('extension import accepts the observed overall array and serves normalized browser data', async t => {
  const db = fakeImportDb({ tableExists: false });
  const data = payload();
  const response = await post(db, data);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), EXTENSION);
  const result = await response.json();
  assert.deepEqual(result.summary, { played: 66, members: 1, matches: 1 });
  assert.equal(result.importMode, 'browser');
  assert.equal(db.state.creates, 1);
  assert.equal(db.state.writes, 1);
  const stored = await readManualSnapshot(db);
  assert.equal(stored.snapshot.importMode, 'browser');
  assert.equal(stored.snapshot.collectedAt, data.collectedAt);
  assert.equal(stored.snapshot.members[0].passSuccessRate,88);
  for (const field of ['tacklesSuccessRate', 'cleanSheets', 'winPercentage']) assert.equal(field in stored.snapshot.members[0], false);
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response('blocked', { status: 403 }));
  const displayed = await (await club({ request: new Request(BASE + '/api/club?debug=1'), env: env(db) })).json();
  assert.equal(displayed.live, false);
  assert.equal(displayed.browserImported, true);
  assert.equal(displayed.manual, false);
  assert.equal(displayed.sourceMode, 'browser');
  assert.equal(displayed.stale, true);
  assert.equal(displayed.fallback, true);
  assert.equal(displayed.debug.state, 'fetch-failed');
  assert.equal(fetchMock.mock.callCount(), 1);
  assert.equal(displayed.data.overall.played, 66);
});

test('host permission does not remove password or origin checks', async () => {
  for (const origin of ['https://evil.example', 'null', 'chrome-extension://' + 'z'.repeat(32), EXTENSION + '/bad']) {
    const db = fakeImportDb();
    const response = await post(db, payload(), { origin });
    assert.equal(response.status, 403);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
    assert.equal(db.state.writes, 0);
  }
  const denied = fakeImportDb();
  assert.equal((await post(denied, payload(), { hash: '' })).status, 403);
  assert.equal(denied.state.writes, 0);
  assert.equal((await post(fakeImportDb(), payload(), { origin: null })).status, 200);
  assert.equal((await post(fakeImportDb(), payload(), { origin: BASE })).status, 200);
});

test('preflight grants only extension origins and the required method/headers', async () => {
  const db = fakeImportDb({ tableExists: false });
  const create = (origin, method = 'POST', headerNames = 'content-type,x-kanka-admin-hash') => admin({ request: new Request(BASE + '/api/admin-ea', { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': method, 'Access-Control-Request-Headers': headerNames } }), env: env(db) });
  const allowed = await create(EXTENSION);
  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers.get('Access-Control-Allow-Origin'), EXTENSION);
  assert.equal(allowed.headers.get('Access-Control-Allow-Credentials'), null);
  assert.equal((await create('https://evil.example')).status, 403);
  assert.equal((await create(EXTENSION, 'DELETE')).status, 403);
  assert.equal((await create(EXTENSION, 'POST', 'authorization')).status, 403);
  assert.equal(db.state.creates, 0);
});

test('missing or malformed sections and wrong club arrays never partially replace saved data', async () => {
  const db = fakeImportDb();
  assert.equal((await post(db, payload())).status, 200);
  const before = structuredClone(db.state.record);
  const bad = [
    { members: undefined }, { matches: null }, { matches: [] },
    { overall: [{ ...overall[0], clubId: '999' }] }, { overall: { error: 'access denied' } },
    { overall: [{ ...overall[0], gamesPlayed: 'not-a-number' }] },
    { overall: [{ ...overall[0], wins: '-1' }] },
    { members: { members: [] } }, { members: { members: [{ name: 'error only' }] } },
    { matches: [{ ...matches[0], clubs: { 987: { goals: '1' }, 456: { goals: '0' } } }] },
    { matches: [{ ...matches[0], clubs: { ...matches[0].clubs, 2434404: { goals: 'invalid', goalsAgainst: '0' } } }] },
    { matches: [{ ...matches[0], timestamp: null }] },
  ];
  for (const fields of bad) {
    const response = await post(db, payload(fields));
    assert.equal(response.status, 400, JSON.stringify(fields));
    assert.deepEqual(db.state.record, before);
  }
  assert.equal(db.state.writes, 1);
});

test('browser regressions are blocked while an explicit manual season reset remains possible', async () => {
  const db = fakeImportDb();
  await post(db, payload());
  const before = structuredClone(db.state.record);
  const reset = [{ ...overall[0], gamesPlayed: '1', wins: '1', ties: '0', losses: '0', goals: '2' }];
  const refused = await post(db, payload({ overall: reset }));
  assert.equal(refused.status, 409);
  assert.equal((await refused.json()).code, 'OLDER_STATS');
  assert.deepEqual(db.state.record, before);
  const manual = await post(db, { overall: reset }, { origin: BASE });
  assert.equal(manual.status, 200);
  const saved = await readManualSnapshot(db);
  assert.equal(saved.snapshot.overall.played, 1);
  assert.equal(saved.snapshot.importMode, 'manual');
});

test('stale capture times are rejected and old imported data remains available after EA failure', async t => {
  const db = fakeImportDb();
  assert.equal((await post(db, payload({ collectedAt: 'invalid' }))).status, 400);
  assert.equal((await post(db, payload({ collectedAt: new Date(Date.now() - 31 * 60_000).toISOString() }))).status, 409);
  assert.equal((await post(db, payload({ collectedAt: new Date(Date.now() + 6 * 60_000).toISOString() }))).status, 409);
  await post(db, payload());
  const snapshot = JSON.parse(db.state.record.data_json);
  const oldTime = new Date(Date.now() - 31 * 60_000).toISOString();
  snapshot.fetched = { overall: oldTime, members: oldTime, matches: oldTime };
  snapshot.fetchedAt = oldTime;
  db.state.record.data_json = JSON.stringify(snapshot);
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response('blocked', { status: 403 }));
  const displayed = await (await club({ request: new Request(BASE + '/api/club'), env: env(db) })).json();
  assert.equal(displayed.stale, true);
  assert.equal(displayed.data.overall.played, 66);
  assert.equal(displayed.browserImported, true);
  assert.equal(displayed.fallback, true);
  assert.equal(fetchMock.mock.callCount(), 1);
});

test('D1 setup, read and write failures cannot be reported as a successful import', async t => {
  const creating = fakeImportDb({ tableExists: false });
  creating.state.failCreate = true;
  assert.equal((await post(creating, { action: 'check' })).status, 503);
  const db = fakeImportDb();
  await post(db, payload());
  const before = structuredClone(db.state.record);
  db.state.failWrite = true;
  const failedWrite = await post(db, payload());
  assert.equal(failedWrite.status, 503);
  assert.equal((await failedWrite.json()).ok, false);
  assert.deepEqual(db.state.record, before);
  db.state.failWrite = false;
  db.state.failRead = true;
  const failedRead = await post(db, payload());
  assert.equal(failedRead.status, 503);
  assert.equal((await failedRead.text()).includes('private diagnostic'), false);
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response('blocked', { status: 403 }));
  const publicResponse = await club({ request: new Request(BASE + '/api/club?debug=1'), env: env(db) });
  assert.equal(publicResponse.status, 503);
  const publicBody = await publicResponse.json();
  assert.equal(publicBody.debug.state, 'storage-unavailable');
  assert.match(publicBody.debug.storageWarning, /D1_READ_FAILED/);
  assert.equal(fetchMock.mock.callCount(), 0);
  assert.deepEqual(db.state.record, before);
});

test('compare-and-swap rejects an intervening computer update, including two first imports', async () => {
  const db = fakeImportDb();
  await post(db, payload());
  const saved = await readManualSnapshot(db);
  const firstStamp = saved.updatedAt;
  const nextStamp = await writeManualSnapshot(db, saved.snapshot, firstStamp);
  assert.notEqual(nextStamp, firstStamp);
  await assert.rejects(writeManualSnapshot(db, saved.snapshot, firstStamp), error => error.code === 'IMPORT_CONFLICT');
  const before = structuredClone(db.state.record);
  db.state.beforeWrite = state => { state.record.updated_at = new Date(Date.parse(state.record.updated_at) + 1000).toISOString(); };
  const response = await post(db, payload());
  assert.equal(response.status, 409);
  assert.equal((await response.json()).code, 'IMPORT_CONFLICT');
  assert.equal(db.state.record.data_json, before.data_json);
  const empty = fakeImportDb();
  await writeManualSnapshot(empty, saved.snapshot, null);
  await assert.rejects(writeManualSnapshot(empty, saved.snapshot, null), error => error.code === 'IMPORT_CONFLICT');
});

test('body bounds and invalid JSON fail before any storage changes', async () => {
  for (const body of ['{broken', JSON.stringify({ padding: 'ğ'.repeat(230_000) }), 'null', '[]']) {
    const db = fakeImportDb({ tableExists: false });
    const response = await post(db, body);
    assert.equal(response.ok, false);
    assert.equal(db.state.creates, 0);
    assert.equal(db.state.writes, 0);
  }
});
