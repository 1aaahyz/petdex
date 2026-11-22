// 抓取 S5 关联/辅助模块，寻找 learnset → skills 映射
import fs from 'node:fs';
import path from 'node:path';
import { fetchJson } from './lib/collect.mjs';
import { parseLua } from './lib/lua.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'data', 'raw', 'roco', 'mobile');
const API = 'https://wiki.biligame.com/nrc/api.php';
const MODULES = ['模块:精灵图鉴/S5/数据/关联', '模块:精灵图鉴/S5/数据/辅助', '模块:精灵图鉴/S5/配置'];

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
  console.log('  head:', content.slice(content.indexOf('return'), content.indexOf('return') + 300).replace(/\s+/g, ' '));
}

// 在 S5 精灵记录里找 learnset_id 引用结构（前 2 条的字段全览）
import(path.resolve(OUT, '../../scripts/lib/lua.mjs')).then(async lua => {
  const pets = lua.parseLua(fs.readFileSync(path.join(OUT, '模块_精灵图鉴_S5_数据_精灵.lua'), 'utf8'));
  // 直接看文本
  const raw = fs.readFileSync(path.join(OUT, '模块_精灵图鉴_S5_数据_精灵.lua'), 'utf8');
  const i = raw.indexOf('dc5l_');
  console.log('\n精灵记录 learnset 上下文:', raw.slice(i - 200, i + 200).replace(/\s+/g, ' '));
});
