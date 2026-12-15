import { cp, mkdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
const root = process.cwd();
const dst = join(root, 'dist');
await mkdir(dst, { recursive: true });
for (const obsolete of ['gundem-popup.css', 'gundem-popup.js', 'gundem-kadro.webp']) await rm(join(dst, obsolete), { force: true });
const names = ['_routes.json', 'index.html', 'elite-v11.css', 'elite-v11.js', 'season-seed.js', 'club-crest.png', 'yonetici.html', 'ea-admin-v8.js', 'visual-v4.css', 'extras-v5.css', 'extras-v5.js', 'live-data.js', 'match-paper.js', 'tribun.js', 'tribun-engine.mjs', 'newspaper-engine.mjs', 'stadium.jpg', ...Array.from({ length: 6 }, (_, i) => `player-${i + 1}.jpg`)];
for (const name of names) {
  await stat(join(root, name));
  await cp(join(root, name), join(dst, name));
}
console.log(`Built ${names.length} public files into dist/`);
