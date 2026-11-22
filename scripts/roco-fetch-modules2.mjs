// 抓取洛克手游第二波模块：Skills / Learnsets / Types + Catalog 中稀有度键扫描
import fs from 'node:fs';
import path from 'node:path';
import { fetchJson } from './lib/collect.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'data', 'raw', 'roco', 'mobile');
fs.mkdirSync(OUT, { recursive: true });

const API = 'https://wiki.biligame.com/nrc/api.php';
const MODULES = ['模块:Pets/data/Skills', '模块:Pets/data/Learnsets', '模块:Pets/data/Types'];

const u = new URL(API);
u.searchParams.set('format', 'json');
u.searchParams.set('action', 'query');
u.searchParams.set('prop', 'revisions');
u.searchParams.set('rvprop', 'content');
u.searchParams.set('rvslots', 'main');
u.searchParams.set('titles', MODULES.join('|'));
u.searchParams.set('formatversion', '2');

const r = await fetchJson(u.toString(), { tries: 5 });
for (const page of r?.query?.pages || []) {
  const content = page.revisions?.[0]?.slots?.main?.content;
  if (!content) { console.error('no content:', page.title); continue; }
  const safe = page.title.replace(/[\\/:*?"<>|]/g, '_');
  fs.writeFileSync(path.join(OUT, safe + '.lua'), content);
  console.log(`saved ${page.title} (${(content.length / 1024).toFixed(0)} KB)`);
}

// Catalog 稀有度键扫描
const cat = fs.readFileSync(path.join(OUT, '模块_Pets_data_Catalog.lua'), 'utf8');
for (const kw of ['rarity', 'quality', 'rare', 'star', 'grade', 'tier', 'crown']) {
  const re = new RegExp(kw + '\\s*=\\s*("[^"]*"|\\d+|true|false|\\{[^}]{0,60}\\})', 'gi');
  const hits = [...cat.matchAll(re)].slice(0, 3);
  if (hits.length) console.log(`Catalog ${kw}:`, hits.map(h => h[0]).join(' | '));
}
// 所有顶层键名统计（抽样前200个 pet 记录的键）
const keyCount = {};
const keyRe = /([a-z_0-9]+)=/g;
let m, n = 0;
while ((m = keyRe.exec(cat)) && n < 4000) { keyCount[m[1]] = (keyCount[m[1]] || 0) + 1; n++; }
console.log('Catalog 键频次 top:', JSON.stringify(Object.entries(keyCount).sort((a, b) => b[1] - a[1]).slice(0, 40)));
