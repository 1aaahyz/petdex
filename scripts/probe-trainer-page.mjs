// 抽查训练家队伍模板形态（找一个无队伍的馆主页）
import fs from 'node:fs';
import path from 'node:path';
import { saveJson } from './lib/collect.mjs';

const data = JSON.parse(fs.readFileSync('data/trainers.json', 'utf8'));
const noTeam = data.filter(e => !e.team.length);
console.log('无队伍:', noTeam.slice(0, 12).map(e => `${e.name}(${e.role.join('/')},${e.region})`).join(' | '));

// 找一个馆主看原文
const roles = JSON.parse(fs.readFileSync('data/raw/trainers/roles.json', 'utf8'));
const t = roles.find(r => r.title.includes('小茜') || r.title.includes('阿速')) || roles[0];
console.log('\n检查页:', t.title);
const safe = x => encodeURIComponent(x.replace(/[\\/:*?"<>|]/g, '_'));
const wt = JSON.parse(fs.readFileSync(path.join('data/raw/trainers/wikitext', safe(t.title) + '.txt'), 'utf8')).wikitext;
console.log('len:', wt.length);
console.log('含 隊伍/main?', wt.includes('{{隊伍/main'), '队伍/main?', wt.includes('{{队伍/main'));
console.log('含 Poketable?', wt.includes('Poketable'), '出战宝可梦列表?', wt.includes('出战宝可梦列表'));
// 队伍相关模板名统计
const tplNames = [...wt.matchAll(/\{\{([^|}]{2,20})/g)].map(m => m[1].trim());
const cnt = {};
tplNames.forEach(n => { if (/隊伍|队伍|Poketable|寶可夢|宝可梦|party|Team/i.test(n)) cnt[n] = (cnt[n] || 0) + 1; });
console.log('队伍相关模板:', JSON.stringify(cnt));
// region 参数原样
const infoM = wt.match(/\{\{登場人物信息框[\s\S]{0,3000}?\}\}/);
if (infoM) {
  const reg = infoM[0].match(/\|region\s*=\s*([^\n|]+)/);
  console.log('region 原值:', reg ? JSON.stringify(reg[1]) : '(none)');
}
