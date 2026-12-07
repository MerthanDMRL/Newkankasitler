import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read = name => readFileSync(new URL('../'+name,import.meta.url),'utf8');
test('Gundem penceresi ve 3 paragraf mevcut',()=>{
 const html=read('index.html');
 assert.match(html,/id="gundemModal"/);
 assert.match(html,/Newkankasitle Oyuncuları/);
 assert.match(html,/Sadık tek başına/);
 assert.match(html,/Sadık ve Emre/);
 assert.match(html,/id="gundemReopen"/);
 assert.match(html,/href="#tribun-akisi" id="gundemSocial"/);
});
test('Statik resim, JS ve CSS Cloudflare dist icinde',()=>{
 for(const name of ['gundem-kadro.webp','gundem-popup.js','gundem-popup.css']){
  assert.ok(existsSync(new URL('../'+name,import.meta.url)),name+' source missing');
  assert.ok(existsSync(new URL('../dist/'+name,import.meta.url)),name+' dist missing');
 }
});
test('Popup seen state session based; other integrations untouched',()=>{
 const js=read('gundem-popup.js');
 assert.match(js,/sessionStorage\.setItem/);
 assert.match(js,/sessionStorage\.getItem/);
 assert.match(js,/event\.key === 'Escape'/);
 assert.doesNotMatch(js,/fetch\(/);
 assert.doesNotMatch(js,/localStorage/);
});
