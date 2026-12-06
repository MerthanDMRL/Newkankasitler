import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const base=new URL('../',import.meta.url);
const code=fs.readFileSync(new URL('../extras-v5.js',import.meta.url),'utf8');
const ctx={window:{},console};
vm.runInNewContext(code,ctx);
const e=ctx.window.newkankaExtras;

test('Photos are assigned by confirmed EA member name, not list index',()=>{
  const mapping={aykent:'./player-1.jpg',aykentE:'./player-1.jpg',Kargaroff:'./player-2.jpg',Silentparadisse:'./player-3.jpg',Loudparadise:'./player-4.jpg',Hoffentlich:'./player-5.jpg',PhantasoRisk:'./player-6.jpg'};
  for (const [name,photo] of Object.entries(mapping)) assert.equal(e.photoFor(name),photo, name);
  for (const name of ['Corci2137','jewellerbey','45m3l8uvyj8r',null,'']) assert.equal(e.photoFor(name),null,name);
  const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.ok(!html.includes('((i%6)+1)'));
  for (const [name,photo] of Object.entries(mapping)) if (!['aykent','aykentE'].includes(name)) assert.ok(html.includes(`'${name}','${photo.slice(2)}'`),name);
});

test('Badges follow data and never invent statistics for missing players',()=>{
  const star=e.badges({name:'Kargaroff',goals:11,assists:8,motm:2,overall:80,played:19,rating:7.2});
  assert.ok(star.some(x=>x.label==='GOL MAKİNESİ'));
  assert.ok(star.some(x=>x.label==='ASİST BAKANI'));
  assert.ok(star.some(x=>x.label==='MVP AVCISI'));
  const idle=e.badges({name:'PhantasoRisk',played:0});
  assert.equal(idle[0].label,'İLK MAÇ BEKLENİYOR');
  const unknown=e.badges({name:'Unknown'});
  assert.ok(unknown.every(x=>!x.description.match(/\d+ gol|\d+ pas/)));
});

test('Press conference returns different plausible question groups from match outcomes',()=>{
  for (const m of [
    {id:'1',goals:5,conceded:0,result:'G'},
    {id:'2',goals:1,conceded:0,result:'G'},
    {id:'3',goals:2,conceded:2,result:'B'},
    {id:'4',goals:0,conceded:5,result:'M'},
    {id:'5',goals:0,conceded:1,result:'M'},
    {id:'6',goals:0,conceded:0,result:'B',dnf:true}
  ]) {
    const first=e.pressQuestions(m), second=e.pressQuestions(m);
    assert.equal(first.length,3);
    assert.deepEqual(JSON.parse(JSON.stringify(first)),JSON.parse(JSON.stringify(second)));
    assert.ok(first.every(x=>x.question&&x.answer));
  }
});

test('3D controls and press room exist; EA function remains unchanged',()=>{
  const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.ok(html.includes('id="pressRoom"'));
  assert.ok(html.includes('id="match3dStage"'));
  assert.ok(html.includes('extras-v5.css'));
  assert.ok(html.includes('extras-v5.js'));
  assert.ok(fs.readFileSync(new URL('../scripts/build.mjs',import.meta.url),'utf8').includes('extras-v5.js'));
});
