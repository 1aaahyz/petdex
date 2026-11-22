// 合并 PokéAPI 原始数据 → data/pokemon.json（中文化 + AI 配队补全 + 完整度报告）
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const RAW = path.join(ROOT, 'data', 'raw', 'pokemon');
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));

const GEN_ZH = { 'generation-i': '第一世代', 'generation-ii': '第二世代', 'generation-iii': '第三世代', 'generation-iv': '第四世代', 'generation-v': '第五世代', 'generation-vi': '第六世代', 'generation-vii': '第七世代', 'generation-viii': '第八世代', 'generation-ix': '第九世代' };
const TYPE_ZH = { normal: '一般', fire: '火', water: '水', electric: '电', grass: '草', ice: '冰', fighting: '格斗', poison: '毒', ground: '地面', flying: '飞行', psychic: '超能力', bug: '虫', rock: '岩石', ghost: '幽灵', dragon: '龙', dark: '恶', steel: '钢', fairy: '妖精', stellar: '星晶', unknown: '未知' };

// 攻击方 -> {x2, x05, x0}（第六世代后标准克制表）
const CHART = {
  normal:   { x2: [], x05: ['rock', 'steel'], x0: ['ghost'] },
  fire:     { x2: ['grass', 'ice', 'bug', 'steel'], x05: ['fire', 'water', 'rock', 'dragon'], x0: [] },
  water:    { x2: ['fire', 'ground', 'rock'], x05: ['water', 'grass', 'dragon'], x0: [] },
  electric: { x2: ['water', 'flying'], x05: ['electric', 'grass', 'dragon'], x0: ['ground'] },
  grass:    { x2: ['water', 'ground', 'rock'], x05: ['fire', 'grass', 'poison', 'flying', 'bug', 'dragon', 'steel'], x0: [] },
  ice:      { x2: ['grass', 'ground', 'flying', 'dragon'], x05: ['fire', 'water', 'ice', 'steel'], x0: [] },
  fighting: { x2: ['normal', 'ice', 'rock', 'dark', 'steel'], x05: ['poison', 'flying', 'psychic', 'bug', 'fairy'], x0: ['ghost'] },
  poison:   { x2: ['grass', 'fairy'], x05: ['poison', 'ground', 'rock', 'ghost'], x0: ['steel'] },
  ground:   { x2: ['fire', 'electric', 'poison', 'rock', 'steel'], x05: ['grass', 'bug'], x0: ['flying'] },
  flying:   { x2: ['grass', 'fighting', 'bug'], x05: ['electric', 'rock', 'steel'], x0: [] },
  psychic:  { x2: ['fighting', 'poison'], x05: ['psychic', 'steel'], x0: ['dark'] },
  bug:      { x2: ['grass', 'psychic', 'dark'], x05: ['fire', 'fighting', 'poison', 'flying', 'ghost', 'steel', 'fairy'], x0: [] },
  rock:     { x2: ['fire', 'ice', 'flying', 'bug'], x05: ['fighting', 'ground', 'steel'], x0: [] },
  ghost:    { x2: ['psychic', 'ghost'], x05: ['dark'], x0: ['normal'] },
  dragon:   { x2: ['dragon'], x05: ['steel'], x0: ['fairy'] },
  dark:     { x2: ['psychic', 'ghost'], x05: ['fighting', 'dark', 'fairy'], x0: [] },
  steel:    { x2: ['ice', 'rock', 'fairy'], x05: ['fire', 'water', 'electric', 'steel'], x0: [] },
  fairy:    { x2: ['fighting', 'dragon', 'dark'], x05: ['fire', 'poison', 'steel'], x0: [] },
};
const STATS_EN = ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'];

// 防守方弱点：返回 {克制它的攻击系别: 倍率}
function defenseMultipliers(types) {
  const out = {};
  for (const atk of Object.keys(CHART)) {
    let m = 1;
    for (const def of types) {
      const c = CHART[atk];
      if (c.x0.includes(def)) m *= 0;
      else if (c.x2.includes(def)) m *= 2;
      else if (c.x05.includes(def)) m *= 0.5;
    }
    if (m !== 1) out[TYPE_ZH[atk]] = m;
  }
  return out;
}

function genTeam(types, stats) {
  const [hp, atk, def, spa, spd, spe] = stats;
  const zhTypes = types.map(t => TYPE_ZH[t] || t);
  const defMul = defenseMultipliers(types);
  const watch = Object.entries(defMul).filter(([, m]) => m >= 2).map(([t]) => t);
  const resist = Object.entries(defMul).filter(([, m]) => m <= 0.5).map(([t]) => t);

  // 队友推荐：对每个威胁系别，找抵抗该系别的系别作为互补队友
  const partners = new Set();
  for (const [atkZh, m] of Object.entries(defMul)) {
    if (m >= 2) {
      const atkEn = Object.keys(TYPE_ZH).find(k => TYPE_ZH[k] === atkZh);
      for (const t of CHART[atkEn].x05) if (!zhTypes.includes(TYPE_ZH[t])) partners.add(TYPE_ZH[t]);
    }
  }
  const partnerArr = [...partners].slice(0, 4);

  let role, roleDesc;
  const maxOff = Math.max(atk, spa);
  const phys = atk >= spa;
  if (spe >= 100 && maxOff >= 95) { role = '速攻手'; roleDesc = '高速高攻，适合抢先手压制'; }
  else if (maxOff >= 105 && spe < 80) { role = phys ? '重炮物理输出' : '重炮特殊输出'; roleDesc = '攻击突出但速度一般，建议配合换人时机上场'; }
  else if (maxOff >= 95) { role = phys ? '物理输出' : '特殊输出'; roleDesc = '进攻端可靠，速度中等，可胜任主攻位'; }
  else if (hp >= 90 && Math.max(def, spd) >= 90) { role = '坦克/辅助'; roleDesc = '耐久出众，适合承受伤害、上 buff 或干扰对手'; }
  else if (spe >= 100) { role = '干扰手'; roleDesc = '速度快、输出平庸，适合先手控场与消耗'; }
  else { role = '均衡型'; roleDesc = '六维无明显短板，阵容适配度高'; }

  const watchTxt = watch.length ? watch.join('、') : '无明显四倍以上弱点';
  const tips = `定位为${role}（${roleDesc}）。主攻属性为${zhTypes.join('/')}系；注意规避${watchTxt}系攻击${resist.length ? `，可利用对${resist.join('、')}系的抗性换人承伤` : ''}。推荐搭配${partnerArr.length ? partnerArr.join('、') : '属性互补'}的队友形成联防。`;

  return { role, tips, partners: partnerArr, watch };
}

const FLAVOR_ORDER = ['legends-z-a', 'scarlet-violet', 'sword-shield', 'lets-go-pikachu-lets-go-eevee', 'ultra-sun-ultra-moon', 'sun-moon', 'x-y', 'omega-ruby-alpha-sapphire', 'heartgold-soulsilver', 'black-white', 'platinum', 'diamond-pearl', 'emerald', 'firered-leafgreen', 'ruby-sapphire', 'yellow', 'red-blue'];
function pickFlavor(species) {
  const zhHans = species.flavor_text_entries.filter(f => f.language.name === 'zh-hans');
  const zhHant = species.flavor_text_entries.filter(f => f.language.name === 'zh-hant');
  const en = species.flavor_text_entries.filter(f => f.language.name === 'en');
  for (const ver of FLAVOR_ORDER) {
    const hit = zhHans.find(f => f.version === ver);
    if (hit) return { text: hit.flavor_text, game: typeof hit.version === 'object' ? hit.version.name : hit.version, lang: 'official' };
  }
  if (zhHans.length) return { text: zhHans.at(-1).flavor_text, game: typeof zhHans.at(-1).version === 'object' ? zhHans.at(-1).version.name : zhHans.at(-1).version, lang: 'official' };
  if (zhHant.length) return { text: zhHant.at(-1).flavor_text, game: typeof zhHant.at(-1).version === 'object' ? zhHant.at(-1).version.name : zhHant.at(-1).version, lang: 'official-hant' };
  if (en.length) return { text: en.at(-1).flavor_text, game: typeof en.at(-1).version === 'object' ? en.at(-1).version.name : en.at(-1).version, lang: 'official-en' };
  return { text: '', game: '', lang: 'ai' };
}
const cleanFlavor = s => s.replace(/[\n\f\r]/g, ' ').replace(/\s+/g, ' ').trim();

// 特性中文名 + 中文效果描述缓存
const abilityZh = {};
const abilityDetail = {};
const FLAVOR_VER_ORDER = ['legends-za', 'scarlet-violet', 'sword-shield', 'brilliant-diamond-shining-pearl', 'lets-go-pikachu-lets-go-eevee', 'ultra-sun-ultra-moon', 'sun-moon'];
function pickZhFlavor(entries) {
  const zh = (entries || []).filter(f => f.language.name === 'zh-hans');
  for (const ver of FLAVOR_VER_ORDER) {
    const hit = zh.find(f => f.version_group.name === ver);
    if (hit) return hit.flavor_text.replace(/[\n\f\r]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return zh.length ? zh.at(-1).flavor_text.replace(/[\n\f\r]/g, ' ').replace(/\s+/g, ' ').trim() : '';
}
for (const f of fs.readdirSync(path.join(RAW, 'ability'))) {
  const a = read(path.join(RAW, 'ability', f));
  const zh = (a.names || []).find(n => n.language.name === 'zh-hans') || (a.names || []).find(n => n.language.name === 'zh-hant');
  abilityZh[a.id] = zh ? zh.name : (a.names || []).find(n => n.language.name === 'en')?.name || '';
  const flavor = pickZhFlavor(a.flavor_text_entries);
  abilityDetail[a.id] = flavor;
}

// 进化链收集
const evoOfChain = {};
for (const f of fs.readdirSync(path.join(RAW, 'evo'))) {
  const chain = read(path.join(RAW, 'evo', f));
  const names = [];
  const walk = node => { names.push(node.species.name); (node.evolves_to || []).forEach(walk); };
  walk(chain.chain);
  evoOfChain[chain.id] = names;
}

// species id -> 中文名
const zhNameOfId = {};
const entries = [];
const missing = [];

// ---- 技能池（招式中文名/属性/威力/PP/命中/分类/习得方式） → data/skills/pokemon.json ----
const learnsets = JSON.parse(fs.readFileSync(path.join(RAW, 'learnsets.json'), 'utf8'));
const METHOD_ZH = { 'level-up': '升级', 'machine': '学习器', 'egg': '遗传', 'tutor': '教学', 'form-change': '形态变化', 'starter': '初始', 'train': '教学' };
const skillsMap = {};
function buildSkills(id) {
  const refs = learnsets[id] || [];
  const seen = new Set();
  const out = [];
  for (const ref of refs) {
    const mid = ref.url?.match(/\/(\d+)\/?$/)?.[1];
    if (!mid) continue;
    const mf = path.join(RAW, 'move', `${mid}.json`);
    if (!fs.existsSync(mf)) continue;
    const mv = JSON.parse(fs.readFileSync(mf, 'utf8'));
    const zh = (mv.names || []).find(n => n.language.name === 'zh-hans')?.name;
    if (!zh || seen.has(zh)) continue;
    seen.add(zh);
    const srcs = (ref.m || []).map(x => METHOD_ZH[x] || x);
    out.push({
      name: zh,
      attr: TYPE_ZH[mv.type.name] || mv.type.name,
      damage: mv.power || null,
      pp: mv.pp || null,
      acc: typeof mv.accuracy === 'number' ? mv.accuracy : null,
      cls: mv.damage_class?.name === 'physical' ? '物理' : mv.damage_class?.name === 'special' ? '特殊' : '变化',
      src: srcs.length ? srcs.join('/') : (ref.lv != null ? '升级' : ''),
      level: ref.lv ?? null,
      desc: pickZhFlavor(mv.flavor_text_entries).slice(0, 240),
    });
  }
  out.sort((a, b) => (a.level ?? 999) - (b.level ?? 999) || a.name.localeCompare(b.name, 'zh'));
  return out;
}

for (let id = 1; id <= 1025; id++) {
  const spFile = path.join(RAW, 'species', `${id}.json`);
  const vtFile = path.join(RAW, 'variety', `${id}.json`);
  if (!fs.existsSync(spFile) || !fs.existsSync(vtFile)) { missing.push({ id, reason: 'raw missing' }); continue; }
  const sp = read(spFile), vt = read(vtFile);

  const zh = sp.names.find(n => n.language.name === 'zh-hans') || sp.names.find(n => n.language.name === 'zh-hant');
  const enName = sp.names.find(n => n.language.name === 'en');
  const genusZh = sp.genera.find(g => g.language.name === 'zh-hans') || sp.genera.find(g => g.language.name === 'zh-hant');
  const flavor = pickFlavor(sp);

  const statMap = {};
  for (const s of vt.stats) statMap[s.stat.name] = s.base_stat;
  const statsArr = STATS_EN.map(k => statMap[k] ?? 0);
  const total = statsArr.reduce((a, b) => a + b, 0);
  const typesEn = vt.types.sort((a, b) => a.slot - b.slot).map(t => t.type.name);
  const typesZh = typesEn.map(t => TYPE_ZH[t] || t);

  const art = vt.sprites?.other?.['official-artwork'] || {};
  const image = art.front_default || vt.sprites?.front_default || null;
  const shiny = art.front_shiny || vt.sprites?.front_shiny || null;

  const abilities = (vt.abilities || []).map(a => abilityZh[a.ability.url.match(/\/(\d+)\/?$/)[1]]).filter(Boolean);
  const abilityDetails = (vt.abilities || [])
    .map(a => {
      const aid = a.ability.url.match(/\/(\d+)\/?$/)[1];
      return abilityZh[aid] ? { name: abilityZh[aid], desc: abilityDetail[aid] || '', hidden: !!a.is_hidden } : null;
    })
    .filter(Boolean);

  const chainId = sp.evolution_chain?.url?.match(/\/(\d+)\/?$/)?.[1];
  const evoNames = chainId ? (evoOfChain[chainId] || []).map(n => n) : [];

  const miss = [];
  if (!zh) miss.push('name');
  if (!image) miss.push('image');
  if (!shiny) miss.push('shiny');
  if (!total) miss.push('stats');
  if (!flavor.text) miss.push('lore');
  if (miss.length) missing.push({ id, name: zh?.name || enName?.name || String(id), fields: miss });

  const team = genTeam(typesEn, statsArr);

  entries.push({
    id: `pokemon-${id}`,
    world: 'pokemon',
    no: id,
    noLabel: String(id).padStart(4, '0'),
    name: zh ? zh.name : (enName?.name || `#${id}`),
    aliases: enName ? [enName.name] : [],
    genus: genusZh ? genusZh.genus.replace('宝可梦', '') : '',
    types: typesZh,
    gen: GEN_ZH[sp.generation.name] || sp.generation.name,
    platform: null,
    rare: !!(sp.is_legendary || sp.is_mythical),
    legendary: !!sp.is_legendary,
    mythical: !!sp.is_mythical,
    image,
    shiny,
    stats: statsArr,
    total,
    power: null, powerSource: null,
    abilities,
    abilityDetails,
    lore: cleanFlavor(flavor.text),
    loreSource: flavor.text ? 'official' : 'ai',
    loreGame: flavor.game || '',
    team, teamSource: 'ai',
    evolution: evoNames,
    ext: [
      { label: '神奇宝贝百科（52poke）', url: `https://wiki.52poke.com/wiki/${encodeURIComponent(zh ? zh.name : enName?.name || id)}` },
      { label: 'PokéAPI 数据页', url: `https://pokeapi.co/` },
    ],
    coverage: { image: !!image, shiny: !!shiny, stats: !!total, lore: !!flavor.text, team: true, power: false, ext: true },
  });
  const zh0 = entries.at(-1).name;
  zhNameOfId[id] = zh0;
  skillsMap[`pokemon-${id}`] = buildSkills(id);
}

// 进化链英文名 -> 中文名（链上 species 可能不在当前条目集合，用 species 缓存兜底）
const spZhCache = {};
for (let id = 1; id <= 1025; id++) {
  const f = path.join(RAW, 'species', `${id}.json`);
  if (!fs.existsSync(f)) continue;
  const sp = read(f);
  const u = sp.names.find(n => n.language.name === 'zh-hans');
  spZhCache[sp.name] = u ? u.name : sp.name;
}
for (const e of entries) e.evolution = e.evolution.map(n => spZhCache[n] || n);

// ---- 定位：传说 / 幻兽 / 准传说(600种族最终阶段) + 战斗定位 ----
for (const e of entries) {
  const pos = [];
  if (e.legendary) pos.push('传说');
  else if (e.mythical) pos.push('幻兽');
  else if (e.total === 600 && e.evolution.length && e.evolution[e.evolution.length - 1] === e.name) pos.push('准传说');
  if (e.team?.role) pos.push(e.team.role);
  e.position = pos;
}

// ---- 写技能池文件 ----
fs.mkdirSync(path.join(ROOT, 'data', 'skills'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'data', 'skills', 'pokemon.json'), JSON.stringify(skillsMap));
const skillCounts = Object.values(skillsMap).map(a => a.length);
console.log(`skills file written: ${Object.keys(skillsMap).length} entries, avg ${Math.round(skillCounts.reduce((a, b) => a + b, 0) / skillCounts.length)} moves/pet`);

fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'data', 'pokemon.json'), JSON.stringify(entries));
fs.writeFileSync(path.join(RAW, 'report.json'), JSON.stringify({ generatedAt: new Date().toISOString(), count: entries.length, missing }, null, 2));
console.log(`pokemon.json written: ${entries.length} entries, missing ${missing.length}`);
