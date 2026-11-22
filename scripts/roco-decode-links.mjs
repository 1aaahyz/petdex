// 解码 S5 关联模块，确认 pet→skills 结构
import fs from 'node:fs';
import path from 'node:path';
import { parseLua } from './lib/lua.mjs';

const OUT = path.join(path.resolve(import.meta.dirname, '..'), 'data', 'raw', 'roco', 'mobile');
const d = parseLua(fs.readFileSync(path.join(OUT, '模块_精灵图鉴_S5_数据_关联.lua'), 'utf8'));
console.log('顶层:', Array.isArray(d) ? 'arr ' + d.length + ' tag=' + d[0] : 'obj');
const dict = d[1];
const dec = node => {
  if (Array.isArray(node) && node.length === 2 && node[0] === 1) {
    const o = {};
    for (const [k, v] of node[1]) o[dict[k - 1] ?? 'k' + k] = dec(v);
    return o;
  }
  if (Array.isArray(node) && node.length === 2 && node[0] === 2) return node[1].map(dec);
  return node;
};
const root = dec(d[2]);
const keys = Object.keys(root);
console.log('记录数:', keys.length, '首键:', keys.slice(0, 3).join(','));
const first = root[keys[0]];
console.log('首记录:', JSON.stringify(first).slice(0, 400));
const second = root[keys[1]];
console.log('次记录:', JSON.stringify(second).slice(0, 400));
// 检查 skill id 是否在主 Skills 模块中
const skillsLua = parseLua(fs.readFileSync(path.join(OUT, '模块_Pets_data_Skills.lua'), 'utf8'));
const sk = first.skills || first.Skills || [];
const arr = Array.isArray(sk) ? sk : Object.values(sk);
let inMain = 0, inS5 = 0;
const s5d = parseLua(fs.readFileSync(path.join(OUT, '模块_精灵图鉴_S5_数据_技能.lua'), 'utf8'));
const s5dict = s5d[1];
const s5dec = node => {
  if (Array.isArray(node) && node.length === 2 && node[0] === 1) {
    const o = {};
    for (const [k, v] of node[1]) o[s5dict[k - 1] ?? 'k' + k] = s5dec(v);
    return o;
  }
  if (Array.isArray(node) && node.length === 2 && node[0] === 2) return node[1].map(s5dec);
  return node;
};
const s5root = s5dec(s5d[2]);
const s5map = {};
for (const [k, p] of Object.entries(s5root || {})) s5map[p?.id || k] = p;
const s5skillsLua = parseLua(fs.readFileSync(path.join(OUT, '模块_精灵图鉴_S5_数据_技能.lua'), 'utf8'));
console.log('主 Skills 模块记录数:', Object.keys(skillsLua).length, ' S5 技能记录数:', Object.keys(s5map).length);
for (const s of arr.slice(0, 8)) {
  const id = typeof s === 'string' ? s : (s?.skill || s?.id);
  const inMainHit = !!skillsLua[id], inS5Hit = !!s5map[id];
  if (inMainHit) inMain++; else if (inS5Hit) inS5++;
  console.log('  skill', id, 'main:', inMainHit, 's5:', inS5Hit, '→', (skillsLua[id] || s5map[id] || {}).name || 'MISS');
}
