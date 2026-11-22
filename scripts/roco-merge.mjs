// 洛克王国合并：手游(665, 手游已上线) + 页游(仅页游，按名称去重) → data/roco.json
import fs from 'node:fs';
import path from 'node:path';
import { saveJson } from './lib/collect.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const mobile = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'raw', 'roco', 'mobile', 'entries.json'), 'utf8'));
const web = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'raw', 'roco', 'web', 'entries.json'), 'utf8'));

// 手游 gen 规范化
for (const e of mobile) {
  e.gen = e.gen === '手游 v1.0.0' ? '手游·首发' : (e.gen.startsWith('手游 v') ? `手游·${e.gen.slice(4)}` : e.gen);
}

// 页游去重：名称与手游条目相同的不再单列（手游条目数据更全更新）
const mobileNames = new Set(mobile.map(e => e.name));
const webOnly = [];
let dedup = 0;
for (const e of web) {
  if (mobileNames.has(e.name)) { dedup++; continue; }
  webOnly.push(e);
}

// 页游无官方图鉴编号：赋大序号保证排在手游之后且稳定（noLabel 为空不展示）
webOnly.sort((a, b) => a.name.localeCompare(b.name, 'zh'));
webOnly.forEach((e, i) => { e.no = 100000 + i; });

const all = [...mobile, ...webOnly].sort((a, b) => (a.no || 0) - (b.no || 0));

saveJson(path.join(ROOT, 'data', 'roco.json'), all);
console.log(`roco.json: ${all.length} 条 = 手游 ${mobile.length} + 页游独有 ${webOnly.length}（去重 ${dedup}）`);
console.log('platform 分布:', JSON.stringify(all.reduce((m, e) => { m[e.platform] = (m[e.platform] || 0) + 1; return m; }, {})));
console.log('gen 分布:', JSON.stringify(all.reduce((m, e) => { m[e.gen] = (m[e.gen] || 0) + 1; return m; }, {})));
