import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read = name => readFileSync(new URL('../'+name,import.meta.url),'utf8');
test('Opening news and reopen button are fully removed; newspaper remains',()=>{
 const html=read('index.html');
 for(const marker of ['gundemModal','gundemReopen','gundem-popup.js','gundem-popup.css','gundem-kadro.webp','Sadık tek başına']) assert.ok(!html.includes(marker),marker);
 assert.match(html,/id="mac-gazetesi"/);assert.match(html,/id="tribun-akisi"/);
});
test('Build omits obsolete opening news assets',()=>{
 const build=read('scripts/build.mjs');
 for(const name of ['gundem-kadro.webp','gundem-popup.js','gundem-popup.css']) assert.ok(!existsSync(new URL('../dist/'+name,import.meta.url)),name+' dist still present');
});
