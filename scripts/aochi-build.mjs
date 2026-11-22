// 奥奇传说：wikitext 模板解析 → imageinfo 图片解析 → data/aochi.json
import fs from 'node:fs';
import path from 'node:path';
import { fetchJson, pool, sleep, saveJson } from './lib/collect.mjs';
import { genTeam } from './lib/teamgen.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const WT = path.join(ROOT, 'data', 'raw', 'aochi', 'wikitext');
const API = 'https://wiki.biligame.com/aoqi/api.php';
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'application/json',
  'Referer': 'https://wiki.biligame.com/aoqi/%E9%A6%96%E9%A1%B5',
  'Sec-Fetch-Dest': 'empty', 'Sec-Fetch-Mode': 'cors', 'Sec-Fetch-Site': 'same-origin',
};

const safe = t => encodeURIComponent(t.replace(/[\\/:*?"<>|]/g, '_'));
const pages = fs.readdirSync(WT).map(f => JSON.parse(fs.readFileSync(path.join(WT, f), 'utf8')));
console.log(`pages: ${pages.length}`);

// ---- wikitext 工具 ----
function stripComments(s) { return s.replace(/<!--[\s\S]*?-->/g, ''); }
function extractTemplate(wt, name) {
  const start = wt.indexOf('{{' + name);
  if (start < 0) return null;
  let i = start + 2, depth = 1;
  while (i < wt.length && depth > 0) {
    if (wt.startsWith('{{', i)) { depth++; i += 2; continue; }
    if (wt.startsWith('}}', i)) { depth--; i += 2; continue; }
    i++;
  }
  if (depth !== 0) return null;
  return wt.slice(start + 2, i - 2);
}
function splitTop(s) {
  const out = [];
  let buf = '', d1 = 0, d2 = 0;
  for (let i = 0; i < s.length; i++) {
    if (s.startsWith('{{', i)) { d1++; buf += '{{'; i++; continue; }
    if (s.startsWith('}}', i)) { d1--; buf += '}}'; i++; continue; }
    if (s[i] === '[' && s[i + 1] === '[') { d2++; buf += '[['; i++; continue; }
    if (s[i] === ']' && s[i + 1] === ']') { d2--; buf += ']]'; i++; continue; }
    if (s[i] === '|' && d1 === 0 && d2 === 0) { out.push(buf); buf = ''; continue; }
    buf += s[i];
  }
  out.push(buf);
  return out;
}
function parseTemplate(wt, name) {
  const inner = extractTemplate(wt, name);
  if (inner == null) return {};
  const params = {};
  for (const seg of splitTop(stripComments(inner))) {
    const eq = seg.indexOf('=');
    if (eq < 0) continue;
    const k = seg.slice(0, eq).trim();
    const v = seg.slice(eq + 1).trim();
    if (k && !(k in params)) params[k] = v;
  }
  return params;
}
function plain(s) {
  return (s || '')
    .replace(/\[\[(?:文件|File|分类|Category):[^\]]+\]\]/gi, '')
    .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1')
    .replace(/\[\[([^\]]*)\]\]/g, '$1')
    .replace(/'''?/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---- 解析全部页面 ----
const parsed = pages.map(p => {
  const wt = p.wikitext || '';
  const info = parseTemplate(wt, '角色信息');
  const skillsT = parseTemplate(wt, '技能列表');
  const art = parseTemplate(wt, '角色立绘');

  const name = plain(info['角色名']) || p.title;
  // 立绘皮肤图
  const skins = [];
  for (let n = 1; n <= 8; n++) {
    const f = art[`图${n}`];
    const t = plain(art[`标题${n}`] || '');
    if (f) skins.push({ title: t, file: plain(f) });
  }
  const sixDim = (wt.match(/\[\[File:([^\]]*六维\.png)/i) || [])[1] || '';
  const setBlock = (wt.match(/\{\{#set:\s*([\s\S]*?)\}\}/) || [])[1] || '';
  const setP = {};
  for (const seg of setBlock.split('|')) {
    const eq = seg.indexOf('=');
    if (eq > 0) setP[seg.slice(0, eq).trim()] = seg.slice(eq + 1).trim();
  }

  const skills = [];
  const addSkill = (n, a, d) => { const nm = plain(n); if (nm) skills.push({ name: nm, attr: plain(a) || '', desc: plain(d).slice(0, 260) }); };
  addSkill(skillsT['普通技'], skillsT['普通技属性类型'], skillsT['普通技描述']);
  addSkill(skillsT['超杀技'], skillsT['超杀技属性类型'], skillsT['超杀技描述']);
  if (plain(skillsT['神运技']) && plain(skillsT['神运技']) !== '神运技') addSkill(skillsT['神运技'], '', skillsT['神运技描述']);
  if (plain(skillsT['特殊技名'])) addSkill(skillsT['特殊技名'], '', skillsT['特殊技描述']);

  return {
    title: p.title,
    name,
    grade: plain(info['品级']) || setP['品级'] || '',
    type: plain(info['角色属性1']) || setP['属性'] || '',
    job: plain(info['职业']) || '',
    power: parseInt(plain(info['极限战斗力']).replace(/[^\d]/g, ''), 10) || null,
    height: plain(info['身高']) || '',
    weight: plain(info['体重']) || '',
    lore: plain(art['描述1']),
    skins,
    sixDimFile: plain(sixDim),
    era: setP['时代'] || '',
    members: p.members || [],
    skills,
  };
});

// ---- 图片文件名收集 + imageinfo 批量解析 ----
const fileSet = new Set();
const CANDIDATES = t => [`${t}半身.png`, `${t}立绘1.png`, `${t}立绘.png`, `${t}.png`];
for (const p of parsed) {
  CANDIDATES(p.title).forEach(f => fileSet.add(f));
  if (p.sixDimFile) fileSet.add(p.sixDimFile);
  p.skins.forEach(s => fileSet.add(s.file + '.png'));
  p.members.forEach(m => fileSet.add(`${m}半身.png`));
}
console.log('image files to resolve:', fileSet.size);

const norm = f => f.replace(/_/g, ' ').toLowerCase();
const imgMapFile = path.join(ROOT, 'data', 'raw', 'aochi', 'imgmap.json');
const imgMap = fs.existsSync(imgMapFile) ? JSON.parse(fs.readFileSync(imgMapFile, 'utf8')) : {};
const need = [...fileSet].filter(f => !imgMap[norm(f)]);
console.log('to fetch:', need.length);

const batches = [];
for (let i = 0; i < need.length; i += 30) batches.push(need.slice(i, i + 30));
let bi = 0;
for (const batch of batches) {
  const titles = batch.map(f => `文件:${f}`).join('|');
  const u = new URL(API);
  u.searchParams.set('format', 'json');
  u.searchParams.set('action', 'query');
  u.searchParams.set('prop', 'imageinfo');
  u.searchParams.set('iiprop', 'url|size');
  u.searchParams.set('titles', titles);
  u.searchParams.set('formatversion', '2');
  try {
    const r = await fetchJson(u.toString(), { headers: HEADERS, tries: 5 });
    for (const page of r?.query?.pages || []) {
      if (page.missing) continue;
      const url = page.imageinfo?.[0]?.url;
      if (url) imgMap[norm(page.title.replace(/^文件:/, ''))] = url;
    }
  } catch (e) { console.error('batch fail:', e.message.slice(0, 80)); }
  bi++;
  if (bi % 10 === 0) console.log(`batches ${bi}/${batches.length}`);
  await sleep(350);
}
saveJson(imgMapFile, imgMap);
const lookup = f => imgMap[norm(f)] || null;

// ---- 组装条目 ----
const AOQI_CHART = {
  '神火': { x2: ['神草'], x05: ['神水', '神火'], x0: [] },
  '神水': { x2: ['神火'], x05: ['神水', '神草'], x0: [] },
  '神草': { x2: ['神水'], x05: ['神草', '神火'], x0: [] },
  '神光': { x2: ['神暗'], x05: ['神光'], x0: [] },
  '神暗': { x2: ['神光'], x05: ['神暗'], x0: [] },
};

const entries = [];
const missing = [];
for (const p of parsed) {
  const image = CANDIDATES(p.title).map(lookup).find(Boolean) || null;
  const shiny = p.skins.map(s => lookup(s.file + '.png')).find(Boolean) || null;
  const sixDimImage = p.sixDimFile ? lookup(p.sixDimFile) : null;
  const types = p.type ? [p.type] : [];
  const miss = [];
  if (!image) miss.push('image');
  if (!p.power) miss.push('power');
  if (!p.lore) miss.push('lore');
  if (miss.length) missing.push({ id: p.title, name: p.name, fields: miss });

  const team = genTeam(types.length ? types : ['未知'], p.power ? [100, 100, 100, 100, 100, 100] : [100, 100, 100, 100, 100, 100], AOQI_CHART);
  if (p.job) team.tips = `职业：${p.job}。${team.tips}`;

  entries.push({
    id: `aochi-${safe(p.title)}`,
    world: 'aochi',
    no: 0,
    noLabel: '',
    name: p.name,
    aliases: [],
    genus: [p.grade ? `${p.grade}品级` : '', p.job].filter(Boolean).join(' · '),
    types,
    gen: p.era || '灵初',
    platform: null,
    rare: false,
    image,
    icon: '',
    shiny,
    stats: [],
    total: 0,
    sixDimImage,
    height: p.height, weight: p.weight,
    power: p.power, powerSource: p.power ? 'official' : null,
    abilities: [],
    skills: p.skills,
    lore: p.lore,
    loreSource: p.lore ? 'official' : 'ai',
    team, teamSource: 'ai',
    position: [p.job].filter(Boolean),
    evolution: p.members,
    obtain: '',
    ext: [{ label: 'BWIKI · 奥奇传说WIKI', url: `https://wiki.biligame.com/aoqi/${encodeURIComponent(p.title)}` }],
    coverage: { image: !!image, shiny: !!shiny, stats: false, lore: !!p.lore, team: true, power: !!p.power, ext: true },
  });
}

saveJson(path.join(ROOT, 'data', 'aochi.json'), entries);
saveJson(path.join(ROOT, 'data', 'raw', 'aochi', 'report.json'), { generatedAt: new Date().toISOString(), count: entries.length, missing });
console.log(`aochi entries: ${entries.length}, missing: ${missing.length}`);
console.log('eras:', JSON.stringify(entries.reduce((m, e) => { m[e.gen] = (m[e.gen] || 0) + 1; return m; }, {})));
