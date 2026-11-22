// 奥拉星光启亚比：官网 CMS 数据 → data/aola.json
import fs from 'node:fs';
import path from 'node:path';
import { saveJson } from './lib/collect.mjs';
import { genTeam } from './lib/teamgen.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const RES = path.join(ROOT, 'research', 'aola');

const list = JSON.parse(fs.readFileSync(path.join(RES, 'guangqi_list.json'), 'utf8'));
const attrById = JSON.parse(fs.readFileSync(path.join(RES, 'attr_by_id.json'), 'utf8')); // jinglingID -> [types]
const saConf = JSON.parse(fs.readFileSync(path.join(RES, 'skillAttribute.json'), 'utf8'));
const skillAttrName = {};
for (const a of saConf?.data?.data?.[0]?.skillAttributeImg || []) skillAttrName[a.num] = a.name;

console.log(`list: ${list.length}, attr direct: ${Object.keys(attrById).length}`);

// ---- types 兜底 ----
function skillModeTypes(r) {
  const cnt = {};
  for (const s of r.skills || []) {
    const n = skillAttrName[String(s.skillAttribute)];
    if (n && n !== '普通') cnt[n] = (cnt[n] || 0) + 1;
  }
  const sorted = Object.entries(cnt).sort((a, b) => b[1] - a[1]);
  return sorted.length ? [sorted[0][0]] : [];
}

// 解析亚比名 / 形态名
function splitName(title) {
  const i = title.lastIndexOf('-');
  if (i > 0 && i < title.length - 1) return { form: title.slice(0, i), base: title.slice(i + 1) };
  return { form: '', base: title };
}

// 第一遍：直接命中 + 解析全部原始字段
const raw = list.map(it => {
  const fm = it.fieldMap || {};
  let z = {};
  try { z = JSON.parse(fm.zValueStr || '{}'); } catch {}
  let tj = {};
  try { tj = JSON.parse(fm.tjValueStr || '{}'); } catch {}
  const { form, base } = splitName(it.imgTitle || '');
  let skills = [];
  try { skills = JSON.parse(fm.skillListStr || '[]'); } catch {}
  return {
    jid: fm.jinglingID || '',
    articleId: String(it.articleId || ''),
    title: it.imgTitle || '',
    base, form,
    isSkin: /皮肤/.test(tj.obtainMethod || ''),
    icon: fm.previewImg || '', // previewImg=每只独立卡片头像；icon1 是属性图标（大量重复，勿用）
    stats: [z.hp ?? 0, z.attack ?? 0, z.defence ?? 0, z.sAttack ?? 0, z.sDefence ?? 0, z.speed ?? 0],
    power: fm.power ? parseInt(fm.power, 10) : null,
    image: fm.bigImg || it.contentMap?.imgUrl || '',
    lore: tj.description || '',
    obtain: tj.obtainMethod || '',
    skills,
    types: attrById[fm.jinglingID] || null,
  };
});

// 第二遍：皮肤 join（同名亚比 + 同面板 + 同战力 → 复制本体系别）
const directPool = raw.filter(r => r.types);
for (const r of raw) {
  if (r.types) continue;
  const hit = directPool.find(d => d.base === r.base && d.power === r.power && d.stats.join() === r.stats.join());
  if (hit) r.types = hit.types;
}
// 第三遍：技能众数兜底
for (const r of raw) if (!r.types) r.types = skillModeTypes(r);

// 奥拉星属性克制表（超属性体系核心克制，常见主系）
const AOLA_CHART = {
  '超火': { x2: ['超木', '超冰', '超机械'], x05: ['超水', '超土', '超火'], x0: [] },
  '超水': { x2: ['超火', '超土'], x05: ['超水', '超草', '超龙'], x0: [] },
  '超草': { x2: ['超水', '超土'], x05: ['超火', '超草', '超飞行', '超龙'], x0: [] },
  '超电': { x2: ['超水', '超飞行'], x05: ['超电', '超草', '超龙'], x0: ['超土'] },
  '超冰': { x2: ['超草', '超土', '超飞行', '超龙'], x05: ['超火', '超水', '超冰', '超机械'], x0: [] },
  '超飞行': { x2: ['超草', '超格斗', '超虫'], x05: ['超电', '超机械'], x0: [] },
  '超格斗': { x2: ['超普通', '超冰', '超恶', '超机械'], x05: ['超毒', '超飞行', '超光'], x0: [] },
  '超毒': { x2: ['超草'], x05: ['超毒', '超土', '超机械'], x0: ['超机械'] },
  '超土': { x2: ['超火', '超电', '超毒', '超机械'], x05: ['超草', '超虫'], x0: ['超飞行'] },
  '超光': { x2: ['超暗'], x05: ['超光'], x0: [] },
  '超暗': { x2: ['超光'], x05: ['超暗'], x0: [] },
  '超龙': { x2: ['超龙'], x05: ['超机械'], x0: [] },
  '超圣灵': { x2: ['超暗'], x05: ['超圣灵'], x0: [] },
};

const ROLE = { '超火': '输出', '超水': '输出', '超草': '辅助', '超电': '速攻', '超冰': '输出' };

function buildEntry(r) {
  const total = r.stats.reduce((a, b) => a + b, 0);
  const miss = [];
  if (!r.image) miss.push('image');
  if (!total) miss.push('stats');
  if (!r.lore) miss.push('lore');

  const team = genTeam(r.types.length ? r.types : ['未知'], r.stats, AOLA_CHART);

  return {
    id: `aola-${r.jid || r.articleId}`,
    world: 'aola',
    no: parseInt(r.jid, 10) || 0,
    noLabel: r.jid || '',
    name: r.title,
    aliases: [r.base, r.form].filter(Boolean),
    genus: r.form ? `形态：${r.form}` : '',
    types: r.types.length ? r.types : ['未知'],
    gen: r.isSkin ? '光启·皮肤' : '光启',
    platform: null,
    rare: /圣王|神宠|至尊/.test(r.title),
    image: r.image,
    icon: r.icon || '',
    shiny: null,
    stats: r.stats,
    total,
    power: r.power, powerSource: r.power ? 'official' : null,
    abilities: [],
    skills: r.skills.slice(0, 12).map(s => ({
      name: s.name, attr: skillAttrName[String(s.skillAttribute)] || '',
      damage: s.damage ?? null, pp: s.pp ?? null, level: s.level ?? null,
      desc: (s.skillDesc || '').slice(0, 600),
    })),
    lore: r.lore,
    loreSource: r.lore ? 'official' : 'ai',
    obtain: r.obtain,
    team, teamSource: 'ai',
    evolution: [],
    ext: [{ label: '奥拉星官网图鉴页', url: `https://aola.100bt.com/tujian/${r.articleId}.html` }],
    coverage: { image: !!r.image, shiny: false, stats: !!total, lore: !!r.lore, team: true, power: !!r.power, ext: true },
    _missing: miss,
  };
}

const entries = raw.map(buildEntry);

// ---- 定位推导：官方技能文本机制 + 面板统计（星环使/治疗/控制/召唤/护盾/复活/主攻/速攻/坦克） ----
// 用全量数据求攻防速分位数阈值
const atkAll = raw.map(r => Math.max(r.stats[1], r.stats[3])).sort((a, b) => a - b);
const defAll = raw.map(r => r.stats[0] + r.stats[2] + r.stats[4]).sort((a, b) => a - b);
const speAll = raw.map(r => r.stats[5]).sort((a, b) => a - b);
const q = (arr, p) => arr[Math.floor(arr.length * p)];
const ATK_HI = q(atkAll, 0.75), DEF_HI = q(defAll, 0.75), SPE_HI = q(speAll, 0.8);

// 星环师确认名单（官方宣传前缀「星环师·」/攻略社区确认角色），技能文本检测只覆盖部分
const XHS_TITLE_SET = new Set(['深渊的回音-奈亚', '无垢心灯-阿赖耶识']);
const XHS_BASE_SET = new Set(['露易丝']); // 星环师角色（其全部光启形态共享身份）

function derivePosition(r) {
  const tags = [];
  const title = (r.title || '').trim();
  if (XHS_TITLE_SET.has(title) || XHS_BASE_SET.has(r.base)) tags.push('星环使');
  const txt = (r.skills || []).map(s => `${s.skillDesc || ''} ${s.name || ''}`).join(' ')
    + ' ' + (r.lore || '') + ' ' + (r.obtain || '') + ' ' + title;
  const has = re => re.test(txt);
  if (has(/星环/)) tags.push('星环使');
  if (r.title.includes('辅助') || has(/全体友方|友方全体|回复友方|治疗友方|增益友方|为友方|己方全体.*回复|回复己方/)) tags.push('辅助');
  if (has(/回复.*体力|疗愈|治疗|再生/)) tags.push('治疗');
  if (has(/召唤|唤出|灵使/)) tags.push('召唤');
  if (has(/护盾|灵盾|屏障|格挡|减伤|承受伤害/)) tags.push('护盾');
  if (has(/复活|再生.*阵亡|阵亡.*复活/)) tags.push('复活');
  if (has(/冰冻|睡眠|恐惧|嘲讽|束缚|缄默|混乱|麻痹|眩晕|无法行动|禁止行动|强制/)) tags.push('控制');
  if (has(/削弱|降低|衰减|扣除.*能力|属性下降/)) tags.push('削弱');
  const [hp, atk, , spa, , spe] = r.stats;
  const maxOff = Math.max(atk, spa);
  if (maxOff >= ATK_HI) tags.push('主攻');
  if (spe >= SPE_HI) tags.push('速攻');
  if (hp + r.stats[2] + r.stats[4] >= DEF_HI) tags.push('坦克');
  if (!tags.length) tags.push('均衡');
  // 稀缺/特色定位优先展示，泛用词靠后
  const PRIO = ['星环使', '召唤', '复活', '辅助', '控制', '护盾', '主攻', '速攻', '坦克', '治疗', '削弱', '均衡'];
  return [...new Set(tags)].sort((a, b) => PRIO.indexOf(a) - PRIO.indexOf(b)).slice(0, 4);
}

for (const [i, e] of entries.entries()) e.position = derivePosition(raw[i]);
const posCount = {};
for (const e of entries) e.position.forEach(p => posCount[p] = (posCount[p] || 0) + 1);
console.log('奥拉星定位分布:', JSON.stringify(posCount));

const missing = entries.filter(e => e._missing.length).map(e => ({ id: e.id, name: e.name, fields: e._missing }));
for (const e of entries) delete e._missing;

// 技能池抽离到独立文件（列表页瘦身：aola.json 3.4MB → ~1MB，详情页懒加载）
const aolaSkills = {};
for (const e of entries) {
  aolaSkills[e.id] = e.skills || [];
  e.skills = [];
  e.coverage.skills = aolaSkills[e.id].length > 0;
}
fs.mkdirSync(path.join(ROOT, 'data', 'skills'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'data', 'skills', 'aola.json'), JSON.stringify(aolaSkills));
const skN = Object.values(aolaSkills).reduce((a, b) => a + b.length, 0);
console.log(`aola skills file: ${Object.keys(aolaSkills).length} pets, ${skN} skills total`);

saveJson(path.join(ROOT, 'data', 'aola.json'), entries);
saveJson(path.join(ROOT, 'data', 'raw', 'aola', 'report.json'), { generatedAt: new Date().toISOString(), count: entries.length, missing });
console.log(`aola entries: ${entries.length}, missing: ${missing.length}`);
console.log('types missing still:', entries.filter(e => e.types[0] === '未知').length);
console.log('skins:', entries.filter(e => e.gen === '光启·皮肤').length);
console.log('sample:', JSON.stringify(entries[0]).slice(0, 500));
