import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchEAData} from '../lib/ea.mjs';
const raw = {
  overall: [{clubId:'2434404',gamesPlayed:'80',wins:'30',ties:'7',losses:'43',goals:'150'}],
  members: [{name:'Kargaroff',gamesPlayed:'72',goals:'56',assists:'21',ratingAve:'7.2'}],
  matches: [{matchId:'m1',timestamp:1796850181,clubs:{2434404:{goals:'3',goalsAgainst:'1',wins:'1'},222:{goals:'1',details:{name:'Test FC'}}}}],
};
const kind=url=>String(url).includes('overallStats')?'overall':String(url).includes('members/stats')?'members':'matches';
test('temporary HTTP 503 retries only the failed section and produces a complete snapshot',async t=>{
 const calls={overall:0,members:0,matches:0};
 t.mock.method(globalThis,'fetch',async url=>{const k=kind(url);calls[k]++;if(k==='matches'&&calls[k]===1)return new Response('',{status:503});return Response.json(raw[k]);});
 const d=await fetchEAData();assert.deepEqual(d.warnings,[]);assert.equal(d.overall.played,80);assert.deepEqual(calls,{overall:1,members:1,matches:2});
});
test('network failure gets one retry; 403 and 429 are never retried',async t=>{
 const calls={overall:0,members:0,matches:0};
 t.mock.method(globalThis,'fetch',async url=>{const k=kind(url);calls[k]++;if(k==='overall'&&calls[k]===1)throw new Error('net error');if(k==='members')return new Response('',{status:403});if(k==='matches')return new Response('',{status:429});return Response.json(raw[k]);});
 const d=await fetchEAData();assert.equal(d.overall.played,80);assert.match(d.warnings.join(';'),/HTTP 403.*HTTP 429/);assert.deepEqual(calls,{overall:2,members:1,matches:1});
});

test('guarded mode stops after the club is denied, retains Retry-After without exposing the body', async t => {
  const calls=[];
  const before=Date.now();
  t.mock.method(globalThis,'fetch',async url=>{calls.push(kind(url));return new Response('private upstream body',{status:403,headers:{'Retry-After':'7200'}});});
  await assert.rejects(()=>fetchEAData(null,{completeOnly:true}),error=>{
    assert.match(error.message,/overall:.*HTTP 403/);assert.ok(error.retryAt>=before+7200000);assert.equal(error.message.includes('private upstream body'),false);return true;
  });
  assert.deepEqual(calls,['overall']);
});
test('guarded mode propagates a later 429 retry window and does not return partial data',async t=>{
  const calls=[];const before=Date.now();
  t.mock.method(globalThis,'fetch',async url=>{const k=kind(url);calls.push(k);if(k==='members')return new Response('',{status:429,headers:{'Retry-After':'10800'}});return Response.json(raw[k]);});
  await assert.rejects(()=>fetchEAData(null,{completeOnly:true}),error=>{assert.match(error.message,/members:.*HTTP 429/);assert.ok(error.retryAt>=before+10800000);return true;});
  assert.deepEqual(calls.sort(),['matches','members','overall']);
});
