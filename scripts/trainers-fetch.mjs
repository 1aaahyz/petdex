// 宝可梦训练家：52poke 分类枚举 + wikitext 全量抓取（断点续采） + 图片 URL 解析
import fs from 'node:fs';
import path from 'node:path';
import { fetchJson, pool, sleep, saveJson } from './lib/collect.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'data', 'raw', 'trainers');
const WT = path.join(OUT, 'wikitext');
fs.mkdirSync(WT, { recursive: true });

const API = 'https://wiki.52poke.com/api.php';
const q = p => {
  const u = new URL(API);
  u.searchParams.set('format', 'json');
  u.searchParams.set('formatversion', '2');
  for (const [k, v] of Object.entries(p)) u.searchParams.set(k, v);
  return fetchJson(u.toString(), { tries: 4 });
};

// ---- 1. 分类枚举（馆主走地区子分类，MediaWiki 分类不继承） ----
const GYM_REGIONS = [
  ['Category:關都地區道館館主', '关都'], ['Category:城都地區道館館主', '城都'],
  ['Category:豐緣地區道館館主', '丰缘'], ['Category:神奧地區道館館主', '神奥'],
  ['Category:合眾地區道館館主', '合众'], ['Category:卡洛斯地區道館館主', '卡洛斯'],
  ['Category:伽勒爾地區道館館主', '伽勒尔'], ['Category:帕底亞地區道館館主', '帕底亚'],
];
const CATS = [
  ['Category:冠军', '冠军'], ['Category:四天王', '天王'], ['Category:劲敌', '劲敌'],
  ['Category:宝可梦博士', '博士'], ['Category:島嶼之王和島嶼女王', '岛屿之王'], ['Category:岛屿之王和岛屿女王', '岛屿之王'],
];
const VILLAINS = ['坂木', '魁奇思', '赤日', '赤焰松', '水梧桐', '弗拉達利', '洛茲', '露莎米奈', 'Ｎ'];
const BLACKLIST = new Set(['主角', '朋友', '劲敌类型', '训练家类型', '玩家', '宝可梦训练家', '训练家', '初始伙伴',
  '冠军', '四天王', '道馆馆主', '道館館主', '劲敌', '宝可梦博士', '岛屿之王', '岛屿女王']);

async function members(cat) {
  const out = [];
  let cont = null;
  do {
    const p = { action: 'query', list: 'categorymembers', cmtitle: cat, cmlimit: 500, cmprop: 'title|ns', formatversion: 2 };
    if (cont) p.cmcontinue = cont;
    const r = await q(p);
    out.push(...(r?.query?.categorymembers || []).map(m => ({ title: m.title, ns: m.ns })));
    cont = r?.continue?.cmcontinue || null;
  } while (cont);
  return out;
}

const listFile = path.join(OUT, 'roles.json');
let roles;
if (fs.existsSync(listFile)) {
  roles = JSON.parse(fs.readFileSync(listFile, 'utf8'));
  console.log(`roles from cache: ${roles.length}`);
} else {
  const map = new Map(); // title -> {roles:Set, regionHint}
  const add = (title, role, regionHint) => {
    if (title.includes('（') || title.includes('(')) return;   // 动画/特别篇/消歧义变体
    if (BLACKLIST.has(title)) return;
    if (/分类|Category|Template|列表|消歧义|消歧義/.test(title)) return;
    if (!map.has(title)) map.set(title, { roles: new Set(), regionHint: '' });
    map.get(title).roles.add(role);
    if (regionHint) map.get(title).regionHint = regionHint;
  };
  for (const [cat, region] of GYM_REGIONS) {
    const ms = await members(cat);
    for (const m of ms) if (m.ns === 0) add(m.title, '道馆馆主', region);
    console.log(`馆主·${region}: ${ms.filter(m => m.ns === 0).length}`);
    await sleep(400);
  }
  for (const [cat, role] of CATS) {
    const ms = await members(cat);
    for (const m of ms) if (m.ns === 0) add(m.title, role);
    console.log(`${role}: ${ms.filter(m => m.ns === 0).length}`);
    await sleep(400);
  }
  for (const v of VILLAINS) add(v, '反派头目');
  roles = [...map.entries()].map(([title, v]) => ({ title, roles: [...v.roles], regionHint: v.regionHint }));
  console.log(`total trainers: ${roles.length}`);
  saveJson(listFile, roles);
}

// ---- 2. wikitext 抓取（断点续采） ----
const safe = t => encodeURIComponent(t.replace(/[\\/:*?"<>|]/g, '_'));
const need = roles.filter(r => !fs.existsSync(path.join(WT, safe(r.title) + '.txt')));
console.log(`wikitext to fetch: ${need.length}`);
let done = 0;
await pool(need, async r => {
  try {
    const res = await q({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: 1, titles: r.title });
    const page = (res?.query?.pages || [])[0];
    const content = page?.revisions?.[0]?.slots?.main?.content || '';
    fs.writeFileSync(path.join(WT, safe(r.title) + '.txt'), JSON.stringify({ title: r.title, wikitext: content }));
  } catch (e) {
    console.error('fetch fail:', r.title, e.message.slice(0, 80));
  }
  done++;
  if (done % 50 === 0) console.log(`wikitext ${done}/${need.length}`);
}, { concurrency: 8, ratePerSec: 6 });

// ---- 3. 图片文件名收集 + imageinfo ----
const imgRe = /\|image\s*=\s*([^|\n}]+)/;
const fileSet = new Set();
for (const r of roles) {
  const f = path.join(WT, safe(r.title) + '.txt');
  if (!fs.existsSync(f)) continue;
  const { wikitext } = JSON.parse(fs.readFileSync(f, 'utf8'));
  const m = wikitext.match(imgRe);
  if (m && m[1].trim()) fileSet.add(m[1].trim().replace(/^File:|^文件:/i, ''));
}
console.log('image files:', fileSet.size);
const norm = f => f.replace(/_/g, ' ').toLowerCase();
const imgCache = path.join(OUT, 'imgmap.json');
const imgMap = fs.existsSync(imgCache) ? JSON.parse(fs.readFileSync(imgCache, 'utf8')) : {};
const needImg = [...fileSet].filter(f => !imgMap[norm(f)]);
const batches = [];
for (let i = 0; i < needImg.length; i += 50) batches.push(needImg.slice(i, i + 50));
for (const batch of batches) {
  const r = await q({ action: 'query', prop: 'imageinfo', iiprop: 'url|size|mime', titles: batch.map(f => 'File:' + f).join('|') });
  for (const page of r?.query?.pages || []) {
    if (page.missing) continue;
    const url = page.imageinfo?.[0]?.url;
    if (url) imgMap[norm(page.title.replace(/^File:/, ''))] = url;
  }
  await sleep(500);
}
saveJson(imgCache, imgMap);
console.log('imgmap size:', Object.keys(imgMap).length, `(${needImg.length} newly resolved)`);
console.log('TRAINERS FETCH DONE');
