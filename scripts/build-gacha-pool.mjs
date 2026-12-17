// 生成 gacha/src/cards-config.js：全量卡池（6 世界 5690 + 训练家 181）+ 五级稀有度 + 世界主题卡面
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));

const pokemon = read('pokemon.json');
const roco = read('roco.json');
const aola = read('aola.json');
const aochi = read('aochi.json');
const digimon = read('digimon.json');
const guoman = read('guoman.json');
const trainers = read('trainers.json');

// ---- 世界主题（与主站一致） ----
const THEMES = {
  pokemon: { tag: 'POKEMON', name: '宝可梦', acc: '#ff4d5e', acc2: '#ffb84d', dark: '#3d0a12' },
  roco: { tag: 'ROCO', name: '洛克王国', acc: '#2cc9ff', acc2: '#43ffb0', dark: '#062633' },
  aola: { tag: 'AOLA', name: '奥拉星', acc: '#9d6bff', acc2: '#ffcf4d', dark: '#1d0a3d' },
  aochi: { tag: 'AOCHI', name: '奥奇传说', acc: '#ff8a3d', acc2: '#3dc8ff', dark: '#2e1405' },
  digimon: { tag: 'DIGIMON', name: '数码宝贝', acc: '#5b8cff', acc2: '#9be8ff', dark: '#0a1533' },
  guoman: { tag: 'GUOMAN', name: '国漫宠兽', acc: '#1fb6a6', acc2: '#ffd166', dark: '#04262b' },
  trainer: { tag: 'TRAINER', name: '训练家', acc: '#f59e0b', acc2: '#ffd166', dark: '#2e1a05' },
};

const RARITY_MARK = { secret: '★', ultra: '✦', holo: '✧', rare: '◆', common: '◇' };
const RARITY_LABEL = { secret: 'SECRET', ultra: 'ULTRA', holo: 'HOLO', rare: 'RARE', common: 'COMMON' };

function shade(hex, f) {
  // hex -> 变亮(>0)或变暗(<0)
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, (n >> 16) + Math.round(f * 255)));
  const g = Math.min(255, Math.max(0, ((n >> 8) & 255) + Math.round(f * 255)));
  const b = Math.min(255, Math.max(0, (n & 255) + Math.round(f * 255)));
  return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
}

let serialN = 0;
const TOTAL = pokemon.length + roco.length + aola.length + aochi.length + digimon.length + guoman.length + trainers.length;

// 本地相对图片（assets/img/...）在抽卡台子目录 /gacha/ 下需回到主站根目录
const normalizeImage = (image) => {
  if (!image) return '';
  return /^https?:\/\//.test(image) ? image : '../' + image.replace(/^\.?\//, '');
};

function makeCard({ world, id, name, tag, trait, rarity, image, sub }) {
  serialN++;
  const th = THEMES[world];
  const gold = rarity === 'ultra' || rarity === 'secret';
  const base = gold ? '#c9a227' : th.acc;
  const hi = gold ? '#ffe9a8' : th.acc2;
  const dark = gold ? '#2e2109' : th.dark;
  const serial = String(serialN).padStart(4, '0') + '/' + String(TOTAL).padStart(4, '0');
  return {
    id,
    name,
    tag: th.tag,
    trait: (trait || '').slice(0, 60) || sub || '',
    serial,
    rarity,
    rarityMark: RARITY_MARK[rarity],
    rarityLabel: RARITY_LABEL[rarity],
    frameBg: `linear-gradient(155deg, ${shade(base, 0.25)} 0%, ${base} 48%, ${shade(base, -0.35)} 100%)`,
    plaqueBg: gold
      ? 'linear-gradient(180deg, rgba(255,248,230,0.95), rgba(245,230,196,0.96))'
      : 'linear-gradient(180deg, rgba(250,250,252,0.94), rgba(230,236,246,0.96))',
    edgeColor: shade(base, -0.4),
    textColor: gold ? '#2a1d05' : shade(dark, 0.0) === dark ? '#0d1420' : '#0d1420',
    windowBg:
      `radial-gradient(80% 62% at 50% 26%, ${hi}55 0%, transparent 74%), ` +
      `radial-gradient(95% 70% at 50% 92%, ${dark} 0%, transparent 74%), ` +
      `linear-gradient(172deg, ${base} 0%, ${shade(base, -0.18)} 58%, ${dark} 100%)`,
    character: { image: normalizeImage(image), rigged: false },
    _sub: sub || '',
  };
}

const pool = [];

// ---- 宝可梦：传说/幻兽→secret；准传说→ultra；600+最终段→ultra；holo=540+；rare=430+；其余 common ----
for (const e of pokemon) {
  let rarity = 'common';
  const isFinal = e.evolution && e.evolution[e.evolution.length - 1] === e.name;
  if (e.legendary || e.mythical) rarity = 'secret';
  else if (e.position?.includes('准传说')) rarity = 'ultra';
  else if (e.total >= 560 && isFinal) rarity = 'ultra';
  else if (e.total >= 525 && isFinal) rarity = 'holo';
  else if (e.total >= 440 && isFinal) rarity = 'rare';
  else if (e.total >= 400) rarity = 'rare';
  pool.push(makeCard({
    world: 'pokemon', id: e.id, name: e.name,
    trait: `${e.gen}${e.rare ? ' · 传说/幻兽' : ''} · ${e.types?.join('/') || ''}`,
    rarity, image: e.image, sub: e.genus || '',
  }));
}

// ---- 洛克：首领→ultra；手游总和≥600→holo；≥500 或页游≥700→rare；其余 common ----
for (const e of roco) {
  let rarity = 'common';
  if (e.position?.includes('首领')) rarity = 'ultra';
  else if (e.platform === '手游已上线' && e.total >= 600) rarity = 'holo';
  else if (e.platform === '手游已上线' && e.total >= 500) rarity = 'rare';
  else if (e.platform === '仅页游' && e.total >= 700) rarity = 'rare';
  pool.push(makeCard({
    world: 'roco', id: e.id, name: e.name,
    trait: `${e.platform === '手游已上线' ? '手游' : '页游'} · ${e.types?.join('/') || ''} · 总和 ${e.total || '—'}`,
    rarity, image: e.icon || e.image, sub: e.genus || '',
  }));
}

// ---- 奥拉星：星环使→ultra；power≥55000→holo；≥52500→rare；其余 common ----
for (const e of aola) {
  let rarity = 'common';
  if (e.position?.includes('星环使')) rarity = 'ultra';
  else if ((e.power || 0) >= 55000) rarity = 'holo';
  else if ((e.power || 0) >= 52500) rarity = 'rare';
  pool.push(makeCard({
    world: 'aola', id: e.id, name: e.name,
    trait: `${e.position?.join('/') || ''} · 战力 ${e.power || '—'}`,
    rarity, image: e.icon || e.image, sub: e.genus || '',
  }));
}

// ---- 奥奇：SP/SSS→ultra；SS→holo；S→rare；A→common（职业入 trait） ----
for (const e of aochi) {
  const grade = (e.genus || '').match(/^(SP|SSS|SS|S|A)品级/)?.[1] || 'A';
  let rarity = 'common';
  if (grade === 'SP' || grade === 'SSS') rarity = 'ultra';
  else if (grade === 'SS') rarity = 'holo';
  else if (grade === 'S') rarity = 'rare';
  pool.push(makeCard({
    world: 'aochi', id: e.id, name: e.name,
    trait: `${e.gen} · ${e.types?.join('/') || ''} · ${e.position?.join('/') || ''} · 战力 ${e.power || '—'}`,
    rarity, image: e.image, sub: e.genus || '',
  }));
}

// ---- 数码宝贝：究极体→holo；完全体/装甲体/混合体→rare；成熟期→common偏 rare 混合；幼年→common ----
for (const e of digimon) {
  let rarity = 'common';
  if (e.gen === '究极体') rarity = 'holo';
  else if (e.gen === '完全体' || e.gen === '装甲体' || e.gen === '混合体') rarity = 'rare';
  pool.push(makeCard({
    world: 'digimon', id: e.id, name: e.name,
    trait: `${e.gen} · ${e.types?.join('/') || ''} · ${e.genus || ''}`,
    rarity, image: e.image, sub: e.genus || '',
  }));
}

// ---- 国漫：百万年/准百万/兽神→secret；十万年/四十万年/凶兽/太古→ultra；其余 rare ----
for (const e of guoman) {
  const pos = (e.position || []).join('/') + e.name;
  let rarity = 'rare';
  if (/百万年|兽神|吞噬/.test(pos)) rarity = 'secret';
  else if (/十万年|四十万年|十大凶兽|太古|首领/.test(pos)) rarity = 'ultra';
  pool.push(makeCard({
    world: 'guoman', id: e.id, name: e.name,
    trait: `${e.gen} · ${(e.position || []).join('/') || ''} · ${e.types?.join('/') || ''}`,
    rarity, image: e.image, sub: e.obtain || '',
  }));
}

// ---- 训练家：冠军→ultra；天王/博士→holo；道馆馆主/反派→rare；其余 common ----
for (const t of trainers) {
  const roles = Array.isArray(t.role) ? t.role : [t.role];
  let rarity = 'common';
  if (roles.includes('冠军')) rarity = 'ultra';
  else if (roles.includes('天王') || roles.includes('博士')) rarity = 'holo';
  else if (roles.includes('道馆馆主') || roles.includes('反派头目')) rarity = 'rare';
  else if (roles.includes('劲敌')) rarity = 'rare';
  pool.push(makeCard({
    world: 'trainer', id: t.id, name: t.name,
    trait: `${t.region || ''}地区 · ${roles.join('/')}`,
    rarity, image: t.image, sub: t.region || '',
  }));
}

const byRarity = {};
for (const c of pool) byRarity[c.rarity] = (byRarity[c.rarity] || 0) + 1;
console.log(`卡池: ${pool.length} 张`, JSON.stringify(byRarity));

// ---- 生成 cards-config.js ----
const brand = `export const PACK_BRAND = {
  logo: 'PETDEX',
  seriesCode: '万界图鉴 · S01',
  tearHint: '◀ TEAR SEAL ⟶',
  footerLeft: '万界宠物图鉴 // 全星系合集',
  footerRight: '5 FOIL CARDS',
  microSpec: 'SIX WORLDS EDITION · HOLO GUARANTEED',
  backHeadline: '5,871 Cards Across Six Worlds\\nHolo Foil or Higher Guaranteed',
  backSpec: 'AUTHENTIC MYLAR FOIL PACK · LOT 2026-S01',
};`;

const themes = `export const PACK_THEMES = [
  { name: 'COBALT', code: 'PKM-01', color: '#ff4d5e', highlight: '#ffb84d', shadow: '#2e0a10' },
  { name: 'CRIMSON', code: 'ROC-02', color: '#2cc9ff', highlight: '#43ffb0', shadow: '#062633' },
  { name: 'VIOLET', code: 'AOL-03', color: '#9d6bff', highlight: '#ffcf4d', shadow: '#1d0a3d' },
  { name: 'EMERALD', code: 'AOC-04', color: '#ff8a3d', highlight: '#3dc8ff', shadow: '#2e1405' },
  { name: 'OBSIDIAN', code: 'DGM-05', color: '#5b8cff', highlight: '#9be8ff', shadow: '#0a1533' },
  { name: 'ROSE', code: 'GMA-06', color: '#1fb6a6', highlight: '#ffd166', shadow: '#04262b' },
];`;

const rarityMeta = `export const RARITY_META = {
  common: { rank: 1, aura: 'rgba(180, 195, 220, 0.0)', shockColor: '#ffffff', autoFlip: true },
  rare: { rank: 2, aura: '#7c6bff', shockColor: '#9b8cff', autoFlip: false },
  holo: { rank: 3, aura: '#3ad8ff', shockColor: '#5ce6ff', autoFlip: false },
  ultra: { rank: 4, aura: '#ffbe2e', shockColor: '#ffd454', autoFlip: false },
  secret: { rank: 5, aura: '#ff5cd6', shockColor: '#ff7ae6', autoFlip: false },
};`;

const mascot = `export const MASCOT_CONFIG = {
  image: 'assets/characters/mascot.png',
  eyeLeft: { x: 37.5, y: 45.5, size: 7.4 },
  eyeRight: { x: 54.5, y: 44.5, size: 7.4 },
  mouth: { x: 46.2, y: 52.5, width: 7.2 },
  sweat: { x: 63.0, y: 34.0, width: 6.2 },
};`;

const poolJs = 'export const CARD_POOL = [\n' + pool.map(c => JSON.stringify(c)).join(',\n') + '\n];';

const out = `/**
 * 卡池、稀有度概率与包装配置文件（由 scripts/build-gacha-pool.mjs 从主站数据自动生成）
 * 数据来源：data/{pokemon,roco,aola,aochi,digimon,guoman,trainers}.json
 * 重生成：node scripts/build-gacha-pool.mjs
 */

${brand}

${themes}

${rarityMeta}

${mascot}

${poolJs}
`;
fs.writeFileSync(path.join(ROOT, 'gacha', 'src', 'cards-config.js'), out);
console.log(`gacha/src/cards-config.js written: ${(out.length / 1048576).toFixed(2)}MB, ${pool.length} cards`);
