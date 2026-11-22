// 数码宝贝：官方 digimon.net 简体画册 —— 全量清单 + 详情解析（断点续采） → data/digimon.json
import fs from 'node:fs';
import path from 'node:path';
import { pool, sleep, saveJson } from './lib/collect.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const RAW = path.join(ROOT, 'data', 'raw', 'digimon');
const DET = path.join(RAW, 'details');
fs.mkdirSync(DET, { recursive: true });

const UA = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36',
  'X-Requested-With': 'XMLHttpRequest',
  'Referer': 'https://digimon.net/reference_zh-CHS/',
  'Accept': 'application/json, text/html, */*',
};
const get = async (url, json = false) => {
  for (let t = 0; t < 4; t++) {
    try {
      const r = await fetch(url, { headers: UA });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return json ? await r.json() : await r.text();
    } catch (e) {
      if (t === 3) throw e;
      await sleep(700 * (t + 1));
    }
  }
};

// ---- 1. 全量清单 ----
const listFile = path.join(RAW, 'manifest.json');
let manifest;
if (fs.existsSync(listFile)) {
  manifest = JSON.parse(fs.readFileSync(listFile, 'utf8'));
  console.log(`manifest from cache: ${manifest.length}`);
} else {
  manifest = [];
  let next = 0;
  while (next != null && next !== -1) {
    const u = `https://digimon.net/reference_zh-CHS/request.php?digimon_name=&name=&digimon_level=&attribute=&type=&next=${next}&view_more=`;
    const data = await get(u, true);
    manifest.push(...(data.rows || []));
    console.log(`page @${next}: +${(data.rows || []).length} (total ${manifest.length})`);
    next = data.next;
    await sleep(350);
  }
  saveJson(listFile, manifest);
}

// 日文名合并（调研存档若存在）
let jpNames = {};
const jpFile = path.join(ROOT, 'research', 'digimon', 'manifest-jp.json');
if (fs.existsSync(jpFile)) {
  try {
    const jp = JSON.parse(fs.readFileSync(jpFile, 'utf8'));
    for (const row of jp) if (row.directory_name && row.name) jpNames[row.directory_name] = row.name;
  } catch { /* 可选 */ }
}

// ---- 2. HTML 解析 ----
const strip = s => (s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
function parseDetail(html, row) {
  // 兜底首页校验
  if (!html.includes('/cimages/digimon/') && !html.includes('c-titleSet__main')) return null;
  const name = (html.match(/c-titleSet__main[^>]*>([^<]+)</) || [])[1]?.trim() || row.name;
  const roman = (html.match(/c-titleSet__sub[^>]*>([^<]+)</) || [])[1]?.trim() || '';
  const infoBlock = (html.match(/<div class="p-ref__info">([\s\S]*?)<\/div>\s*<\/div>/) || [])[1] || '';
  const dts = [...infoBlock.matchAll(/<dt[^>]*>([^<]+)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g)];
  const info = {};
  for (const [, k, v] of dts) info[strip(k)] = strip(v);
  const skills = (info['必杀技'] || '').split(/・|<br>| br>/).map(s => s.trim()).filter(s => s && s.length <= 40);
  const lore = (html.match(/p-ref__txt\s+-txtProfile">([\s\S]*?)<\/p>/) || [])[1] || '';
  const loreText = strip(lore);
  // 技能描述：简介中含技能名的句子
  const sentences = loreText.split(/(?<=[。！？])/).filter(Boolean);
  const skillObjs = skills.map(nm => ({
    name: nm,
    desc: sentences.find(s => s.includes(nm))?.trim() || '',
  }));
  // 相关数码宝贝（官方精选相关 → 进化/关联）
  const relBlock = (html.match(/class="p-refRelationLists">([\s\S]*?)<\/ul>/) || [])[1] || '';
  const evolution = [];
  const relRe = /href="\.\/detail\.php\?directory_name=([^"]+)"[\s\S]{0,600}?(?:alt="([^"]*)"|title="([^"]*)")/g;
  let rm;
  const seenRel = new Set();
  while ((rm = relRe.exec(relBlock))) {
    const rid = rm[1];
    if (seenRel.has(rid) || rid === row.directory_name) continue;
    seenRel.add(rid);
    const relRow = manifest.find(x => x.directory_name === rid);
    const curOrder = row.level_order ?? 0;
    const relOrder = relRow?.level_order ?? 0;
    evolution.push({
      name: (strip(rm[2] || rm[3] || '') || relRow?.name || rid),
      note: relRow?.level || '',
      direction: relOrder < curOrder ? 'before' : relOrder > curOrder ? 'after' : 'same',
    });
  }
  return { name, roman, info, skills: skillObjs, lore: loreText, evolution };
}

// ---- 3. 详情抓取（断点续采；Windows 文件名不能含冒号） ----
const fkey = s => String(s).replace(/:/g, '_');
const todo = manifest.filter(r => r.directory_name && !fs.existsSync(path.join(DET, fkey(r.directory_name) + '.json')));
console.log(`details to fetch: ${todo.length}`);
let done = 0;
await pool(todo, async row => {
  try {
    const html = await get(`https://digimon.net/reference_zh-CHS/detail.php?directory_name=${row.directory_name}`);
    const parsed = parseDetail(html, row);
    fs.writeFileSync(path.join(DET, fkey(row.directory_name) + '.json'), JSON.stringify(parsed || { fallback: true }));
  } catch (e) {
    console.error('detail fail:', row.directory_name, e.message.slice(0, 60));
  }
  done++;
  if (done % 100 === 0) console.log(`details ${done}/${todo.length}`);
}, { concurrency: 8, ratePerSec: 8 });

// ---- 4. 组装条目 ----
const entries = [];
const missing = [];
for (const row of manifest) {
  const f = path.join(DET, fkey(row.directory_name) + '.json');
  if (!fs.existsSync(f)) { missing.push({ id: row.directory_name, name: row.name, fields: ['detail'] }); continue; }
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (d.fallback) { missing.push({ id: row.directory_name, name: row.name, fields: ['detail-fallback'] }); continue; }
  const miss = [];
  if (!d.lore) miss.push('lore');
  if (!d.skills?.length) miss.push('skills');

  entries.push({
    id: `digimon-${row.directory_name}`,
    world: 'digimon',
    no: 0,
    noLabel: '',
    name: d.name || row.name,
    aliases: [d.roman && d.roman.toLowerCase() !== (row.name || '').toLowerCase() ? d.roman : '', jpNames[row.directory_name] || ''].filter(Boolean),
    genus: d.info['类型'] || '',
    types: d.info['属性'] ? [d.info['属性']] : [],
    gen: row.level || d.info['等级'] || '',
    platform: null,
    rare: false,
    image: `https://digimon.net/cimages/digimon/${row.directory_name}.jpg`,
    icon: '',
    shiny: null,
    stats: [],
    total: 0,
    power: null, powerSource: null,
    abilities: [],
    skills: d.skills,
    lore: d.lore,
    loreSource: d.lore ? 'official' : 'ai',
    team: { role: '', tips: '', partners: [], watch: [] },
    teamSource: 'ai',
    evolution: d.evolution.map(e => ({ name: e.name, note: e.note, dir: e.direction })),
    obtain: '',
    ext: [{ label: '官方数码宝贝图鉴', url: `https://digimon.net/reference_zh-CHS/detail.php?directory_name=${row.directory_name}` }],
    coverage: { image: true, shiny: false, stats: false, lore: !!d.lore, team: false, power: false, ext: true, skills: d.skills?.length > 0 },
  });
  if (miss.length) missing.push({ id: entries.at(-1).id, name: entries.at(-1).name, fields: miss });
}

saveJson(path.join(ROOT, 'data', 'digimon.json'), entries);
saveJson(path.join(RAW, 'report.json'), { generatedAt: new Date().toISOString(), count: entries.length, missing });
const lvCount = {};
for (const e of entries) lvCount[e.gen] = (lvCount[e.gen] || 0) + 1;
console.log(`digimon.json: ${entries.length} 条, missing: ${missing.length}`);
console.log('等级分布:', JSON.stringify(lvCount));
