// 洛克王国手游：抓取 BWIKI nrc 的 Lua 数据模块
import fs from 'node:fs';
import path from 'node:path';
import { fetchJson, saveJson } from './lib/collect.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'data', 'raw', 'roco', 'mobile');
fs.mkdirSync(OUT, { recursive: true });

const API = 'https://wiki.biligame.com/nrc/api.php';
const MODULES = [
  '模块:Pets/data/Catalog',
  '模块:Pets/data/Evolutions',
  '模块:Pets/data/Index',
  '模块:精灵图鉴/S5/数据/精灵',
];

// 一次请求拿全部模块内容（rvslots=main, rvprop=content）
const u = new URL(API);
u.searchParams.set('format', 'json');
u.searchParams.set('action', 'query');
u.searchParams.set('prop', 'revisions');
u.searchParams.set('rvprop', 'content');
u.searchParams.set('rvslots', 'main');
u.searchParams.set('titles', MODULES.join('|'));
u.searchParams.set('formatversion', '2');

const r = await fetchJson(u.toString(), { tries: 5 });
if (!r || !r.query?.pages) { console.error('FAILED to fetch modules', JSON.stringify(r).slice(0, 300)); process.exit(1); }

for (const page of r.query.pages) {
  const content = page.revisions?.[0]?.slots?.main?.content;
  if (!content) { console.error('no content:', page.title); continue; }
  const safe = page.title.replace(/[\\/:*?"<>|]/g, '_');
  fs.writeFileSync(path.join(OUT, safe + '.lua'), content);
  console.log(`saved ${page.title} -> ${safe}.lua (${(content.length / 1024).toFixed(0)} KB)`);
}
console.log('ROCO MODULES DONE');
