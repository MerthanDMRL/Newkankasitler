import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest as admin} from '../functions/api/admin-ea.js';
import {onRequest as club} from '../functions/api/club.js';
import {readManualSnapshot, assembleManualSnapshot} from '../lib/manual.mjs';
import {fakeImportDb} from './helpers/import-db.mjs';

const base='https://newkankasitler.pages.dev';
const password='SIFRE_ORNEGI_SAHIS_98765';
const overall={clubId:'2434404',gamesPlayed:'63',wins:'24',ties:'5',losses:'34',goals:'106',goalsAgainst:'132',skillRating:'1408'};
const members={members:[{name:'Kargaroff',gamesPlayed:'52',goals:'39',assists:'11',ratingAve:'7.1',passSuccessRate:'88'}, {name:'Silentparadisse',gamesPlayed:'52',goals:'8',assists:'22'}]};
const matches=[{matchId:'999',timestamp:1796660000,clubs:{2434404:{goals:'2',goalsAgainst:'0',wins:'1'},456:{goals:'0',details:{name:'Test FC'}}}}];
const hash=async str=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(str))),b=>b.toString(16).padStart(2,'0')).join('');
const fakeDb = fakeImportDb;
function ctx(db, content, key, origin=base) {return {request:new Request(base+'/api/admin-ea',{method:'POST',headers:{'Content-Type':'application/json','X-Kanka-Admin-Hash':key,'Origin':origin},body:JSON.stringify(content)}), env:{TRIBUN_DB:db,EA_ADMIN_KEY:password}};}

test('admin import rejects missing secret, incorrect password, and foreign origin',async()=>{
 const db=fakeDb();
 const missing=await admin({request:ctx(db,{overall,members,matches},'0'.repeat(64)).request,env:{TRIBUN_DB:db}});
 assert.equal(missing.status,503);
 const bad=await admin(ctx(db,{overall,members,matches},'0'.repeat(64)));
 assert.equal(bad.status,403);
 const other=await admin(ctx(db,{overall,members,matches},await hash(password),'https://evil.example'));
 assert.equal(other.status,403);
 assert.equal(await readManualSnapshot(db),null);
});

test('first import needs all 3 sections to prevent losing old content',async()=>{
 const db=fakeDb();
 const res=await admin(ctx(db,{overall},await hash(password)));
 assert.equal(res.status,400);
 assert.match((await res.json()).message,/Ilk aktarimda/);
 assert.equal(await readManualSnapshot(db),null);
});

test('valid complete import overrides stale EA responses on /api/club',async()=>{
 const db=fakeDb();
 const res=await admin(ctx(db,{overall,members,matches},await hash(password)));
 assert.equal(res.status,200);
 const data=await res.json();
 assert.deepEqual(data.updatedSections,['overall','members','matches']);
 assert.equal(data.summary.played,63);
 const rec=await readManualSnapshot(db);
 assert.equal(rec.snapshot.members[0].name,'Kargaroff');
 assert.equal('passSuccessRate' in rec.snapshot.members[0],false);
 globalThis.fetch=()=>{throw Error('EA fetch should never run after manual import');};
 const clubRes=await club({request:new Request(base+'/api/club?debug=1'),env:{TRIBUN_DB:db}});
 const snapshot=await clubRes.json();
 assert.equal(snapshot.ok,true);
 assert.equal(snapshot.data.overall.played,63);
 assert.equal(snapshot.manual,true);
 assert.equal(snapshot.live,false);
 assert.equal(snapshot.debug.state,'manual');
});

test('partial update preserves player and match sections and their timestamps',async()=>{
 const db=fakeDb();const h=await hash(password);
 await admin(ctx(db,{overall,members,matches},h));
 const first=(await readManualSnapshot(db)).snapshot;
 const modified={...overall,gamesPlayed:'64',wins:'25',goals:'107'};
 const second=await admin(ctx(db,{overall:modified},h));
 assert.equal(second.status,200);
 const saved=(await readManualSnapshot(db)).snapshot;
 assert.equal(saved.overall.played,64);
 assert.deepEqual(saved.members,first.members);
 assert.deepEqual(saved.matches,first.matches);
 assert.equal(saved.fetched.members,first.fetched.members);
});

test('wrong club data rejected without changing the saved stats',async()=>{
 const db=fakeDb();const h=await hash(password);
 await admin(ctx(db,{overall,members,matches},h));
 const bad=await admin(ctx(db,{overall:{...overall,clubId:'987654'}},h));
 assert.equal(bad.status,400);
 assert.equal((await readManualSnapshot(db)).snapshot.overall.played,63);
});

test('admin public status shows ready but no secret',async()=>{
 const db=fakeDb();await admin(ctx(db,{overall,members,matches},await hash(password)));
 const res=await admin({request:new Request(base+'/api/admin-ea'),env:{TRIBUN_DB:db,EA_ADMIN_KEY:password}});
 const payload=await res.json();
 assert.equal(payload.configured,true);
 assert.equal(payload.ready,true);
 assert.equal(JSON.stringify(payload).includes(password),false);
});

test('assembled manual snapshot validates bad matches, bad players',()=>{
 assert.throws(()=>assembleManualSnapshot({overall,members:{members:[]},matches}),/Oyuncular/);
 assert.throws(()=>assembleManualSnapshot({overall,members,matches:[{clubs:{}}]}),/Maçlar/);
});
