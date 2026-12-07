import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const code = fs.readFileSync(new URL('../extras-v5.js', import.meta.url), 'utf8');
const context = {window: {}, console};
vm.runInNewContext(code, context);
const {pressQuestions} = context.window.newkankaExtras;
const cases = [
  ['big win', 5, 0, 'G'],
  ['normal win', 2, 1, 'G'],
  ['draw', 2, 2, 'B'],
  ['goalless draw', 0, 0, 'B'],
  ['big loss', 0, 5, 'M'],
  ['normal loss', 0, 1, 'M'],
  ['incomplete match', 1, 2, 'M', true]
];
test('Every outcome has three useful and distinct questions with nonempty answers', () => {
  for (const [tag, goals, conceded, result, dnf=false] of cases) {
    const qas = pressQuestions({id:`${tag}-1`,opponent:'Futbol SK',goals,conceded,result,dnf});
    assert.equal(qas.length,3,tag);
    assert.equal(new Set(qas.map(q=>q.question)).size,3,tag);
    for (const qa of qas) {
      assert.ok(qa.question.length>12,tag);
      assert.ok(qa.answer.length>20,tag);
    }
  }
});
test('Questions are deterministic for each match', () => {
  const match = {id:'the-match',opponent:'Temelspor',goals:3,conceded:1,result:'G'};
  assert.deepEqual(JSON.parse(JSON.stringify(pressQuestions(match))),JSON.parse(JSON.stringify(pressQuestions(match))));
});
test('Five adjacent matches avoid repeating questions even if all have same result', () => {
  for (const [tag, goals, conceded, result, dnf=false] of cases) {
    const seen=new Set();
    const all=[];
    for(let i=0;i<5;i++) {
      const interview=pressQuestions({id:`${tag}-${i}`,opponent:'Same Opponent',goals,conceded,result,dnf},seen);
      all.push(...interview.map(qa=>qa.question));
    }
    assert.equal(all.length,15,tag);
    assert.equal(new Set(all).size,15,tag);
  }
});
test('A broad sample of matches yields substantially different questions and answers', () => {
  for (const [tag, goals, conceded, result, dnf=false] of cases) {
    const q=new Set(), a=new Set();
    for(let i=0;i<40;i++){
      const interview=pressQuestions({id:`${tag}--${i}`,opponent:`Opponent-${i}`,goals,conceded,result,dnf});
      interview.forEach(x=>{q.add(x.question);a.add(x.answer);});
    }
    assert.ok(q.size>=14,`${tag}: only ${q.size} distinct questions`);
    assert.ok(a.size>=14,`${tag}: only ${a.size} distinct answers`);
  }
});
test('V6 site still includes original news popup and press-room', () => {
  const html=fs.readFileSync(new URL('../index.html', import.meta.url),'utf8');
  for(const element of ['pressRoom','pressTabs','pressContent','gundem-popup.js','extras-v5.js']) assert.ok(html.includes(element),element);
  const code=fs.readFileSync(new URL('../scripts/build.mjs', import.meta.url),'utf8');
  for(const asset of ['gundem-kadro.webp','gundem-popup.css','gundem-popup.js','extras-v5.js']) assert.ok(code.includes(asset),asset);
});
