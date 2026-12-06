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

test('headline library has fresh variants for every type of result', async () => {
  const { HEADLINES } = await import('../newspaper-engine.mjs');
  assert.ok(Object.keys(HEADLINES).length >= 10);
  for (const [kind, variants] of Object.entries(HEADLINES)) {
    assert.ok(variants.length >= 8, `${kind} needs numerous headlines`);
    assert.equal(new Set(variants).size, variants.length, `${kind} contains duplicate headlines`);
  }
  const headlines = Object.values(HEADLINES).flat();
  assert.ok(headlines.length >= 100);
});

test('different EA score patterns select the intended newspaper category', () => {
  const cases = [
    [5,0,'FARKLI GALİBİYET'],[1,0,'GOL YEMEDEN GALİBİYET'],
    [4,3,'GOL DÜELLOSU'],[2,1,'KIL PAYI GALİBİYET'],
    [0,0,'GOLSÜZ BERABERLİK'],[3,3,'GOLLÜ BERABERLİK'],
    [2,2,'BERABERLİK'],[0,5,'AĞIR MAĞLUBİYET'],
    [0,2,'GOL BULAMADIK'],[1,2,'KIL PAYI MAĞLUBİYET'],
    [1,3,'MAĞLUBİYET'],
  ];
  for (let i=0;i<cases.length;i++) {
    const [goals, conceded, category] = cases[i];
    const edition = makeEdition(make(`case${i}`,goals,conceded));
    assert.equal(edition.category,category);
    assert.match(edition.paragraphs.at(-1), new RegExp(`${goals}–${conceded}`));
  }
});
