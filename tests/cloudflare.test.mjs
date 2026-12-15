import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from '../functions/api/club.js';
import {SEED} from '../lib/season-seed.mjs';
import {fakeImportDb} from './helpers/import-db.mjs';

function setupMock({failing=false}={}) {
  const saved = new Map();
  let calls=0;
  globalThis.caches = {default:{
    async match(req) { const value=saved.get(req.url); return value?.clone() ?? undefined; },
    async put(req,res) { saved.set(req.url,res.clone()); },
  }};
  globalThis.fetch = async url => {
    calls++;
    if (failing) return new Response('blocked', {status:403});
    const u=String(url);
    let payload={};
    if (u.includes('overallStats')) payload={2434404:{gamesPlayed:'118',wins:'48',ties:16,losses:54,goals:220}};
    if (u.includes('members/stats')) payload={members:[{name:'Kargaroff', gamesPlayed:'20', goals:'12', assists:'2', ratingAve:'7.2', manOfTheMatch:'3', proOverall:'80'}]};
    if (u.includes('clubs/matches')) payload=[{matchId:'111',timestamp:SEED.matches[0].timestamp+1,clubs:{2434404:{goals:'3', goalsAgainst:'1', wins:'1'},2222:{goals:'1',details:{name:'Rakip FC'}}}}];
    return Response.json(payload);
  };
  const waits=[];
  const context = {request:new Request('https://newkankasitle.pages.dev/api/club'),env:{TRIBUN_DB:fakeImportDb()},waitUntil:p=>waits.push(p)};
  return {saved, get calls(){return calls;}, context, async wait(){await Promise.all(waits.splice(0))}};
}

test('Cloudflare Pages function caches successful EA data without needing a deploy',async ()=>{
 const env=setupMock();
 const first=await onRequest(env.context); await env.wait();
 assert.equal(first.status,200);
 const firstData=await first.json();
 assert.equal(firstData.ok,true);
 assert.equal(firstData.version,10);
 assert.equal(firstData.serverManaged,true);
 assert.equal(firstData.sourceMode,'server');
 assert.equal(firstData.live,true);
 assert.equal(firstData.data.overall.played,118);
 assert.equal(firstData.data.members[0].name,'Kargaroff');
 assert.equal(firstData.data.matches[0].opponent,'Rakip FC');
 assert.equal(env.calls,3);
 const second=await onRequest(env.context);
 assert.equal(second.status,200);
 assert.equal((await second.json()).cached,true);
 assert.equal(env.calls,3);
});

test('Cloudflare Pages function fails safely if EA blocks its requests',async ()=>{
 const env=setupMock({failing:true});
 const res=await onRequest(env.context);await env.wait();
 assert.equal(res.status,200);
 const body=await res.json();
 assert.equal(body.ok,true);
 assert.equal(body.version,10);
 assert.equal(body.fallback,true);
 assert.equal(body.live,false);
 assert.equal(body.sourceMode,'manual');
 assert.equal(body.data.overall.played,117);
 assert.equal(env.calls,1);
 const res2=await onRequest(env.context); assert.equal(res2.status,200);
 assert.equal(env.calls,1); // 60 minute denial cooldown
});

test('Rejects methods other than GET',async ()=>{
 const env=setupMock();
 const res=await onRequest({...env.context,request:new Request('https://newkankasitle.pages.dev/api/club',{method:'POST'})});
 assert.equal(res.status,405); assert.equal(env.calls,0);
});
