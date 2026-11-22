// 抓取 S5 技能/特性数据模块并检查结构
import fs from 'node:fs';
import path from 'node:path';
import { fetchJson } from './lib/collect.mjs';
import { parseLua } from './lib/lua.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'data', 'raw', 'roco', 'mobile');
const API = 'https://wiki.biligame.com/nrc/api.php';
const MODULES = ['模块:精灵图鉴/S5/数据/特性', '模块:精灵图鉴/S5/数据/技能'];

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
  // 结构预览
  const ret = content.indexOf('return');
  console.log('  head:', content.slice(ret, ret + 260).replace(/\s+/g, ' '));
}
