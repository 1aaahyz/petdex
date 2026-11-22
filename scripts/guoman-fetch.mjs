// 国漫宠兽：百度百科双通道采集（openapi 卡片 + wapbaike 全文，消歧过滤+变体重试，断点续采）→ data/guoman.json
import fs from 'node:fs';
import path from 'node:path';
import { pool, sleep, saveJson, fetchText } from './lib/collect.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const RAW = path.join(ROOT, 'data', 'raw', 'guoman');
fs.mkdirSync(RAW, { recursive: true });

const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36', 'Accept-Language': 'zh-CN,zh;q=0.9' };

// ---- 兽名清单（调研证据：openapi 实测命中 + WebSearch canon 名单；q=主词条，aka=消歧变体） ----
const BEASTS = [
  // 斗罗大陆（斗1）
  { q: '二明', aka: ['泰坦巨猿斗罗大陆'], work: '斗罗大陆', tier: '十万年魂兽' },
  { q: '天青牛蟒', aka: ['大明斗罗大陆'], work: '斗罗大陆', tier: '十万年魂兽' },
  { q: '小舞', aka: [], work: '斗罗大陆', tier: '十万年魂兽' },
  { q: '阿银', aka: ['蓝银皇'], work: '斗罗大陆', tier: '十万年魂兽' },
  { q: '死亡蛛皇', aka: [], work: '斗罗大陆', tier: '十万年魂兽' },
  { q: '魔魂大白鲨', aka: [], work: '斗罗大陆', tier: '十万年魂兽' },
  { q: '邪魔虎鲸王', aka: [], work: '斗罗大陆', tier: '十万年魂兽' },
  { q: '深海魔鲸王', aka: [], work: '斗罗大陆', tier: '准百万年魂兽' },
  { q: '人面魔蛛', aka: [], work: '斗罗大陆', tier: '万年魂兽' },
  { q: '曼陀罗蛇', aka: [], work: '斗罗大陆', tier: '千年魂兽' },
  { q: '凤尾鸡冠蛇', aka: [], work: '斗罗大陆', tier: '千年魂兽' },
  { q: '幽冥灵猫', aka: [], work: '斗罗大陆', tier: '千年魂兽' },
  // 斗罗大陆2 绝世唐门
  { q: '天梦冰蚕', aka: ['天梦冰蝉'], work: '斗罗大陆2绝世唐门', tier: '百万年魂兽' },
  { q: '冰碧帝皇蝎', aka: ['冰帝'], work: '斗罗大陆2绝世唐门', tier: '四十万年魂兽' },
  { q: '冰天雪女', aka: ['雪帝'], work: '斗罗大陆2绝世唐门', tier: '十大凶兽第三' },
  { q: '泰坦雪魔王', aka: [], work: '斗罗大陆2绝世唐门', tier: '极北三大天王' },
  { q: '冰熊王', aka: ['小白斗罗大陆'], work: '斗罗大陆2绝世唐门', tier: '极北魂兽' },
  { q: '帝天', aka: [], work: '斗罗大陆2绝世唐门', tier: '十大凶兽' },
  { q: '三眼金猊', aka: [], work: '斗罗大陆2绝世唐门', tier: '魂兽' },
  { q: '碧姬', aka: [], work: '斗罗大陆2绝世唐门', tier: '魂兽' },
  // 斗破苍穹
  { q: '紫妍', aka: [], work: '斗破苍穹', tier: '太虚古龙族' },
  { q: '太虚古龙族', aka: [], work: '斗破苍穹', tier: '魔兽种族' },
  { q: '九幽地冥蟒', aka: [], work: '斗破苍穹', tier: '魔兽种族' },
  // 完美世界
  { q: '天角蚁', aka: [], work: '完美世界', tier: '太古凶兽' },
  { q: '九幽獓', aka: [], work: '完美世界', tier: '太古十凶' },
  { q: '打神石', aka: [], work: '完美世界', tier: '奇石' },
  { q: '吞天雀', aka: [], work: '完美世界', tier: '太古凶兽' },
  // 诛仙
  { q: '兽神', aka: [], work: '诛仙', tier: '兽神' },
  { q: '九尾天狐', aka: ['小白诛仙'], work: '诛仙', tier: '天狐' },
  // 灵笼
  { q: '噬极兽', aka: [], work: '灵笼', tier: '玛娜生态' },
  // 凡人修仙传
  { q: '墨蛟', aka: [], work: '凡人修仙传', tier: '妖兽' },
];
const WORK_FILTER = {
  '斗罗大陆': ['斗罗大陆'],
  '斗罗大陆2绝世唐门': ['斗罗大陆', '绝世唐门', '霍雨浩'],
  '斗破苍穹': ['斗破苍穹'],
  '完美世界': ['完美世界'],
  '诛仙': ['诛仙', '张小凡'],
  '灵笼': ['灵笼'],
  '凡人修仙传': ['凡人修仙传'],
};

// ---- 1. 抓取（断点续采） ----
const fkey = s => String(s).replace(/:/g, '_').replace(/[\\/:*?"<>|]/g, '_');
async function fetchCard(q) {
  const u = `https://baike.baidu.com/api/openapi/BaikeLemmaCardApi?scope=103&format=json&appid=379020&bk_key=${encodeURIComponent(q)}&bk_length=600~2000`;
  const t = await fetchText(u, { headers: UA });
  if (!t) return null;
  try { return JSON.parse(t); } catch { return null; }
}
async function fetchWap(q) {
  const t = await fetchText(`https://wapbaike.baidu.com/item/${encodeURIComponent(q)}`, { headers: UA });
  if (!t) return null;
  const m = t.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}
// 从 NEXT_DATA 提取「角色能力」正文章节文本（跳过目录树里的标题引用，取最后一次出现之后的内容）
function extractAbilitySection(nd) {
  const s = JSON.stringify(nd);
  let from = -1;
  let idx = -1;
  while ((idx = s.indexOf('角色能力', idx + 1)) > 0) from = idx; // 最后一次出现 = 正文章节
  if (from < 0) return '';
  let seg = s.slice(from, from + 6000);
  // 截断到下一章节标题（如 人际关系/角色经历/对战记录）
  const nextSec = seg.search(/"title\\?":\\?"(?:人际关系|角色经历|对战记录|衍生形象)/);
  if (nextSec > 0) seg = seg.slice(0, nextSec);
  const texts = [...seg.matchAll(/"text\\?":\\?"((?:[^"\\]|\\.)*)\\?"/g)].map(m => m[1]);
  const merged = texts.join('\n')
    .replace(/\\n/g, '\n').replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\"/g, '"').split('\\/').join('/');
  return merged;
}

const todo = BEASTS.filter(b => !fs.existsSync(path.join(RAW, fkey(b.q) + '.json')));
console.log(`beasts to fetch: ${todo.length}/${BEASTS.length}`);
let i = 0;
for (const b of todo) {
  const variants = [b.q, ...b.aka];
  let card = null, wap = null, usedQ = null, ok = false;
  for (const v of variants) {
    card = await fetchCard(v);
    const desc = (card?.desc || '') + (card?.abstract || '');
    const filters = WORK_FILTER[b.work];
    if (card && desc && filters.some(f => desc.includes(f))) {
      usedQ = v; ok = true;
      await sleep(400);
      wap = await fetchWap(card.title || v);
      break;
    }
    await sleep(500);
  }
  fs.writeFileSync(path.join(RAW, fkey(b.q) + '.json'), JSON.stringify({
    q: b.q, work: b.work, tierWanted: b.tier, usedQ, ok,
    card: card || null, wapAbstractText: wap ? extractAbilitySection(wap) : '',
  }));
  console.log(`${ok ? '✓' : '✗'} ${b.q}${usedQ && usedQ !== b.q ? ` (via ${usedQ})` : ''}`);
  i++;
  await sleep(500);
}
console.log(`fetched ${i}/${todo.length}`);

// ---- 2. 组装条目 ----
const entries = [];
const missing = [];
for (const b of BEASTS) {
  const f = path.join(RAW, fkey(b.q) + '.json');
  if (!fs.existsSync(f)) { missing.push({ q: b.q, reason: 'not fetched' }); continue; }
  const r = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (!r.ok || !r.card) { missing.push({ q: b.q, reason: r.ok ? 'no card' : 'ambiguous/filtered' }); continue; }
  const card = r.card;
  const cardMap = {};
  for (const item of card.card || []) {
    if (item.key && item.value) cardMap[item.key] = String(item.value).replace(/<[^>]+>/g, '').trim();
  }
  const tier = cardMap['修为'] || cardMap['品级'] || cardMap['等级'] || b.tier || '';
  const tierAll = tier + b.tierWanted + (card.abstract || '');
  const types = [];
  if (cardMap['种族']) types.push(cardMap['种族'].split(/[、,，]/)[0]);
  const abstract = card.abstract || '';
  // 「冰与精神双属性」→ [冰属性, 精神属性]；单个「X属性」直接收
  const dual = abstract.match(/([\u4e00-\u9fa5]{1,2})与([\u4e00-\u9fa5]{1,2})双属性/);
  if (dual) { types.push(dual[1] + '属性', dual[2] + '属性'); }
  else {
    for (const m of abstract.matchAll(/([\u4e00-\u9fa5]{1,3})属性/g)) {
      if (!types.includes(m[1] + '属性') && !/双|种|宠|性|致之|极致|^是/.test(m[1])) types.push(m[1] + '属性');
    }
  }
  const skillTexts = (r.wapAbstractText || '').split('\n').map(s => s.trim()).filter(s => s.length > 4);
  const skills = [];
  const seenSk = new Set();
  for (const s of skillTexts.slice(0, 8)) {
    const nm = s.split(/[：:，。]/)[0].slice(0, 24);
    if (seenSk.has(nm)) { const prev = skills.find(x => x.name === nm); if (prev) prev.desc += '；' + s; continue; }
    seenSk.add(nm);
    skills.push({ name: nm, desc: s });
  }
  entries.push({
    id: `guoman-${card.newLemmaId || fkey(b.q)}`,
    world: 'guoman',
    no: entries.length + 1,
    noLabel: String(entries.length + 1),
    name: card.title || b.q,
    aliases: [cardMap['别名'], cardMap['其他名称']].filter(Boolean).flatMap(v => v.split(/[、,，]/)).filter(Boolean).slice(0, 5),
    genus: cardMap['定位'] || cardMap['种族'] || '',
    types,
    gen: b.work,
    platform: null,
    rare: /百万年|凶兽|兽神|太古/.test(tierAll),
    image: card.image || '',
    icon: '',
    shiny: null,
    stats: [],
    total: 0,
    power: null, powerSource: null,
    abilities: [],
    skills,
    lore: card.abstract || card.desc || '',
    loreSource: card.abstract ? 'official' : 'ai',
    team: { role: '', tips: '', partners: [], watch: [] },
    teamSource: 'ai',
    evolution: [],
    obtain: cardMap['登场作品'] || '',
    position: [b.tier || tier],
    height: '', weight: '',
    ext: [{ label: '百度百科', url: card.url || `https://baike.baidu.com/item/${encodeURIComponent(b.q)}` }],
    coverage: { image: !!card.image, shiny: false, stats: false, lore: !!(card.abstract || card.desc), team: false, power: false, ext: true, skills: skills.length > 0 },
  });
  if (!card.abstract && !card.desc) missing.push({ q: b.q, reason: 'no abstract' });
}

saveJson(path.join(ROOT, 'data', 'guoman.json'), entries);
saveJson(path.join(RAW, 'report.json'), { generatedAt: new Date().toISOString(), count: entries.length, missing });
const byWork = {};
for (const e of entries) byWork[e.gen] = (byWork[e.gen] || 0) + 1;
console.log(`guoman.json: ${entries.length} 条, missing: ${missing.length}`);
console.log('作品分布:', JSON.stringify(byWork));
console.log('missing 明细:', JSON.stringify(missing));
console.log('样本:', JSON.stringify(entries.find(e => e.name.includes('天梦')) || entries[0], null, 1).slice(0, 800));
