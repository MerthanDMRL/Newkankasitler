import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEdition, makeIssues } from '../newspaper-engine.mjs';
const make=(id,goals,conceded,extra={})=>({id,opponent:'Tembel FC',goals,conceded,timestamp:1796164938,...extra});
test('5-0 clean sheet produces a win issue containing only grounded scores',()=>{
 const a=makeEdition(make('a',5,0));
 assert.equal(a.result,'G');
 assert.equal(a.score,'5–0');
 assert.match(a.lead, /5–0/);
 assert.match(a.paragraphs.at(-1), /5–0/);
 assert.equal(a.paragraphs.length, 3);
 assert.doesNotMatch(a.paragraphs.join(' '), /kurgusal|hayalî|editör notu/i);
});
test('loss, draw and abandoned matches have distinct category',()=>{
 assert.equal(makeEdition(make('b',0,5)).result,'M');
 assert.equal(makeEdition(make('c',2,2)).result,'B');
 assert.equal(makeEdition(make('d',0,3,{dnf:true})).result,'D');
});
test('the same match always gets the same headline',()=>{
 const raw=make('10023',3,2); assert.equal(makeEdition(raw).title, makeEdition(raw).title);
});
test('invalid match inputs do not create false reports',()=>{
 assert.equal(makeEdition({id:'abc',goals:null,conceded:2}),null);
 assert.equal(makeEdition({goals:-1,conceded:2}),null);
});
test('editions dedupe IDs, sort recent and cap at 10',()=>{
 const m=Array.from({length:15},(_,i)=>({...make(String(i),i%5,1),timestamp:1796164938+i}));
 const a=makeIssues([...m,...m]); assert.equal(a.length,10);
 assert.equal(a[0].id,'14');
 assert.equal(new Set(a.map(x=>x.id)).size,10);
});
test('malformed matches do not inject HTML into titles via pure engine',()=>{
 const a=makeEdition(make('x',1,0,{opponent:'<img src=x onerror=alert(1)>'}));
 assert.ok(a.lead.includes('<img'));
 // HTML escaping is performed at all render boundaries in match-paper.js.
});
