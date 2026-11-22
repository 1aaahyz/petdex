// 洛克手游：Lua 模块解析 → 图片 URL 解析（imageinfo 批量）→ entries.json
import fs from 'node:fs';
import path from 'node:path';
import { parseLua } from './lib/lua.mjs';
import { fetchJson, pool, saveJson, loadJson, sleep } from './lib/collect.mjs';
import { genTeam, derivePower } from './lib/teamgen.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const RAW = path.join(ROOT, 'data', 'raw', 'roco', 'mobile');
const API = 'https://wiki.biligame.com/nrc/api.php';

const readLua = name => parseLua(fs.readFileSync(path.join(RAW, name), 'utf8'));
const catalogRaw = readLua('模块_Pets_data_Catalog.lua');
const evolutions = readLua('模块_Pets_data_Evolutions.lua');
const skillsLua = readLua('模块_Pets_data_Skills.lua');   // skill_XXX = {category,desc,element,energy,name}
const learnLua = readLua('模块_Pets_data_Learnsets.lua'); // learnset_XXX = {native_skills,skill_stones,blood_skills,feature_skill}
const typesLua = readLua('模块_Pets_data_Types.lua');     // 系别(组合) → {weak:[{multiplier,type}], resist:[...]}

// S5 赛季压缩模块解码（dragon-tuples-1，字典 Lua 1-based）
function decodeDragonTuples(file) {
  if (!fs.existsSync(file)) return {};
  const d = readLua(path.basename(file));
  if (!Array.isArray(d) || d[0] !== 'dragon-tuples-1') return {};
  const dict = d[1];
  const dec = node => {
    if (Array.isArray(node) && node.length === 2 && node[0] === 1) {
      const o = {};
      for (const [k, v] of node[1]) o[dict[k - 1] ?? `k${k}`] = dec(v); // 字典为 Lua 1-based
      return o;
    }
    if (Array.isArray(node) && node.length === 2 && node[0] === 2) return node[1].map(dec);
    return node;
  };
  const root = dec(d[2]); // 顶层 {id(或键): 记录} 字典
  const out = {};
  for (const [k, p] of Object.entries(root || {})) {
    out[p?.id || k] = p;
  }
  return out;
}

// ---- S5 赛季数据（精灵/技能/特性/学习表/克制表，dragon-tuples 压缩模块） ----
const s5Pets = decodeDragonTuples(path.join(RAW, '模块_精灵图鉴_S5_数据_精灵.lua'));
const s5Skills = decodeDragonTuples(path.join(RAW, '模块_精灵图鉴_S5_数据_技能.lua'));
const s5Feats = decodeDragonTuples(path.join(RAW, '模块_精灵图鉴_S5_数据_特性.lua'));
const s5Aux = decodeDragonTuples(path.join(RAW, '模块_精灵图鉴_S5_数据_辅助.lua')) || {};
const s5Learnsets = s5Aux.Learnsets || {};
const s5SeasonStones = s5Aux.SeasonLearnsets || {};
if (s5Aux.Types) Object.assign(typesLua, s5Aux.Types); // S5 新系别组合克制表并入
console.log(`S5 模块: 精灵 ${Object.keys(s5Pets).length}, 技能 ${Object.keys(s5Skills).length}, 特性 ${Object.keys(s5Feats).length}, 学习表 ${Object.keys(s5Learnsets).length}, 石 ${Object.keys(s5SeasonStones).length}, 系表 ${Object.keys(s5Aux.Types || {}).length}`);
const catalog = { ...catalogRaw };
let s5New = 0;
for (const [id, p] of Object.entries(s5Pets)) {
  if (!catalog[id]) { catalog[id] = p; s5New++; }
  else if (!catalog[id].description && p.description) catalog[id] = { ...catalog[id], ...p };
}
console.log(`catalog pets: ${Object.keys(catalog).length} (S5 补充 ${s5New} 只), evolutions: ${Object.keys(evolutions).length}`);

// ---- 1. 收集需要的图片文件名 ----
const fileNeed = new Set(); // filename -> Set(petKey)
const addFile = (f, key, role) => {
  if (!f || typeof f !== 'string' || !/\.png$/i.test(f)) return;
  fileNeed.add(f);
};

// ---- 2. imageinfo 批量解析 URL（失败自动拆分重试） ----
const norm = f => f.replace(/_/g, ' ').toLowerCase();
async function queryImageInfo(batch, tries = 6) {
  const titles = batch.map(f => `文件:${f}`).join('|');
  const u = new URL(API);
  u.searchParams.set('format', 'json');
  u.searchParams.set('action', 'query');
  u.searchParams.set('prop', 'imageinfo');
  u.searchParams.set('iiprop', 'url|size');
  u.searchParams.set('titles', titles);
  u.searchParams.set('formatversion', '2');
  return fetchJson(u.toString(), { tries });
}

async function resolveBatch(batch, map, depth = 0) {
  const r = await queryImageInfo(batch);
  if (!r || !r.query) {
    if (batch.length > 1 && depth < 4) {
      const mid = Math.ceil(batch.length / 2);
      await sleep(1200);
      await resolveBatch(batch.slice(0, mid), map, depth + 1);
      await sleep(1200);
      await resolveBatch(batch.slice(mid), map, depth + 1);
      return;
    }
    console.error('  batch failed permanently:', batch[0], '…', batch.length, 'files');
    return;
  }
  for (const page of r.query.pages || []) {
    if (page.missing) continue;
    const url = page.imageinfo?.[0]?.url;
    if (url) map[norm(page.title.replace(/^文件:/, ''))] = url;
  }
}

async function resolveImageUrls(filenames) {
  const map = {};
  const batches = [];
  for (let k = 0; k < filenames.length; k += 25) batches.push(filenames.slice(k, k + 25));
  console.log(`image batches: ${batches.length}`);
  for (const batch of batches) {
    await resolveBatch(batch, map);
    await sleep(1500);
  }
  return map;
}

// ---- 3. 组装条目 ----
const imgMap = {};
const rocoSkillsMap = {};

function buildEntries() {
  const entries = [];
  const missing = [];
  for (const [key, p] of Object.entries(catalog)) {
    if (!p || !p.name) continue;
    const st = p.stats || {};
    const stats = [st.hp ?? 0, st.atk ?? 0, st.def ?? 0, st.spa ?? 0, st.spd ?? 0, st.spe ?? 0];
    const total = stats.reduce((a, b) => a + b, 0);
    const types = Array.isArray(p.types) ? p.types : (p.types ? [p.types] : []);

    // ---- 技能池（官方技能库 + 学习表；S5 精灵学习表在辅助模块） ----
    const ls = p.learnset_id ? (learnLua[p.learnset_id] || s5Learnsets[p.learnset_id] || null) : null;
    const sk = [];
    const seenSk = new Set();
    const lookupSkill = id => skillsLua[id] || s5Skills[id] || null;
    const addSk = (ref, src, level) => {
      const s = lookupSkill(typeof ref === 'string' ? ref : ref?.skill);
      if (!s?.name) return;
      const k = s.name + '@' + src;
      if (seenSk.has(k)) return;
      seenSk.add(k);
      sk.push({ name: s.name, attr: s.element || '', desc: (s.desc || '').slice(0, 600), src, level: level ?? null, energy: s.energy ?? null });
    };
    for (const ns of ls?.native_skills || []) addSk(ns, '升级', ns.level);
    for (const st2 of [...(ls?.skill_stones || []), ...(s5SeasonStones[p.id || '']?.skill_stones || [])]) addSk(st2, '技能石', null);
    for (const bs of ls?.blood_skills || []) {
      if (types.includes(`${bs.blood}系`)) addSk(bs, `血脉技(${bs.blood})`, bs.level); // 血脉技按本体系别收录
    }
    sk.sort((a, b) => (a.level ?? 999) - (b.level ?? 999) || a.name.localeCompare(b.name, 'zh'));
    const featId = ls?.feature_skill || p.feature_skill_id;
    const feat = featId ? (skillsLua[featId] || s5Feats[featId] || null) : null;
    const abilities = feat ? [feat.name] : [];
    const abilityDetails = feat ? [{ name: feat.name, desc: feat.desc || '' }] : [];

    const imgFile = p.image?.illustration || p.image?.head || null;
    const shinyFile = p.image?.shiny || null;
    const image = imgFile ? imgMap[norm(imgFile)] || null : null;
    const shiny = shinyFile ? imgMap[norm(shinyFile)] || null : null;

    // 进化链（模块值为单元素数组，需解包）
    let evo = p.evolution_id ? evolutions[p.evolution_id] : null;
    if (Array.isArray(evo)) evo = evo[0];
    const evolution = [];
    if (evo) {
      for (const c of evo.chain || []) {
        const note = c.level ? `${c.level}级` : (c.cond || '');
        evolution.push({ name: c.name, note });
      }
      for (const b of evo.lord_branches || []) {
        evolution.push({ name: b.name, note: `${b.cond || '首领化'}·首领形态` });
      }
    }

    // 获取方式摘要
    const eco = p.ecology || {};
    const obParts = [];
    if (eco.activities?.length) {
      const a = eco.activities.at(-1);
      obParts.push(`活动「${a.name}」${a.window ? `(${a.window})` : ''}`);
    }
    if (eco.areas?.length) obParts.push(`野外：${eco.areas.slice(0, 6).join('、')}`);
    if (eco.eggs?.length) obParts.push(`蛋：${eco.eggs.map(g => g.name).join('、')}`);
    if (eco.fruits?.length) obParts.push(`果实：${eco.fruits.map(g => g.name).join('、')}`);
    const obtain = obParts.join('；') || '';

    const lore = p.description || '';
    const loreSource = lore ? 'official' : 'ai';
    const miss = [];
    if (!image) miss.push('image');
    if (!total) miss.push('stats');
    if (!lore) miss.push('lore');

    // 官方克制表（Types 模块按系别组合给出弱点/抗性）
    const td = typesLua[types.join('|')] || typesLua[types[0]] || null;
    const watch = (td?.weak || []).map(w => w.type);
    const resist = (td?.resist || []).map(w => w.type);
    const team = {
      role: maxRole(stats),
      tips: `${types.join('/')}精灵。${statFeature(stats)}。${watch.length ? `注意规避${watch.join('、')}攻击` : ''}${resist.length ? `，可承伤${resist.join('、')}攻击` : ''}。配队时结合属性克制安排上场时机。`,
      partners: [], watch, resist,
    };
    const position = [];
    if ((p.game_id || 0) >= 4000) position.push('首领');
    if (position.length === 0 || true) position.push(team.role);

    rocoSkillsMap[`roco-m-${p.id || key}`] = sk;

    entries.push({
      id: `roco-m-${p.id || key}`,
      world: 'roco',
      no: parseInt(p.number, 10) || 0,
      noLabel: p.number || '',
      name: p.name,
      aliases: [],
      genus: p.class || '',
      types,
      gen: p.release?.version ? `手游 v${p.release.version}` : '手游',
      platform: '手游已上线',
      rare: /首领|传说|神话/.test(p.class || ''),
      image, shiny,
      stats, total,
      power: derivePower(stats), powerSource: 'derived',
      abilities,
      abilityDetails,
      position,
      lore, loreSource,
      loreGame: '',
      team, teamSource: 'ai',
      evolution,
      obtain,
      height: p.height || '', weight: p.weight || '',
      ext: [
        { label: 'BWIKI · 洛克王国世界WIKI', url: `https://wiki.biligame.com/nrc/${encodeURIComponent(p.name)}` },
        { label: '洛克王国手游官网', url: 'https://rocom.qq.com' },
      ],
      coverage: { image: !!image, shiny: !!shiny, stats: !!total, lore: !!lore, team: true, power: true, ext: true, skills: sk.length > 0 },
      _imgFile: imgFile, _shinyFile: shinyFile,
    });
    if (miss.length) missing.push({ id: entries.at(-1).id, name: p.name, fields: miss });
  }
  return { entries, missing };
}

function maxRole(stats) {
  const [hp, atk, def, spa, spd, spe] = stats;
  const maxOff = Math.max(atk, spa);
  if (spe >= 120 && maxOff >= 100) return '速攻手';
  if (maxOff >= 120) return atk >= spa ? '重炮物理输出' : '重炮法系输出';
  if (hp >= 100 && Math.max(def, spd) >= 100) return '坦克/辅助';
  if (spe >= 120) return '干扰手';
  if (maxOff >= 100) return atk >= spa ? '物理输出' : '法系输出';
  return '均衡型';
}
function statFeature(stats) {
  const [hp, atk, def, spa, spd, spe] = stats;
  const maxOff = Math.max(atk, spa);
  if (spe >= 120 && maxOff >= 100) return '高速高攻，适合抢先手压制';
  if (hp >= 100 && Math.max(def, spd) >= 100) return '耐久出众，适合承伤与辅助';
  if (maxOff >= 120) return '攻击面板突出，可作主攻核心';
  return '面板均衡，适配多种阵容';
}

// ---- 执行：先解析图片 URL，再构建 ----
// 收集文件名
for (const [key, p] of Object.entries(catalog)) {
  if (!p?.image) continue;
  addFile(p.image.illustration, key, 'main');
  addFile(p.image.shiny, key, 'shiny');
}
const filenames = [...fileNeed].filter(Boolean);
console.log(`image files to resolve: ${filenames.length}`);

const cacheFile = path.join(RAW, 'imgmap.json');
let map = fs.existsSync(cacheFile) ? loadJson(cacheFile) : {};
const needFetch = filenames.filter(f => !map[norm(f)]);
console.log(`files still needing fetch: ${needFetch.length}`);
if (needFetch.length) {
  const got = await resolveImageUrls(needFetch);
  Object.assign(map, got);
  saveJson(cacheFile, map);
}
// 注入 imgMap
for (const [k, v] of Object.entries(map)) imgMap[k] = v;
for (const f of filenames) if (!map[norm(f)]) console.log('  missing img:', f);

const { entries, missing } = buildEntries();
saveJson(path.join(RAW, 'entries.json'), entries);
saveJson(path.join(RAW, 'report.json'), { generatedAt: new Date().toISOString(), count: entries.length, missing });
// 技能池独立文件（详情页懒加载）
fs.mkdirSync(path.join(ROOT, 'data', 'skills'), { recursive: true });
saveJson(path.join(ROOT, 'data', 'skills', 'roco.json'), rocoSkillsMap);
const skCounts = Object.values(rocoSkillsMap).map(a => a.length);
console.log(`roco mobile entries: ${entries.length}, missing: ${missing.length}, skills avg ${Math.round(skCounts.reduce((a, b) => a + b, 0) / Math.max(1, skCounts.length))}/pet`);
console.log('sample:', JSON.stringify(entries[0]).slice(0, 600));
