// 洛克页游：4399 宠物大全 —— 列表解析 + 全量详情页抓取（断点续采）v2
import fs from 'node:fs';
import path from 'node:path';
import { pool, sleep, saveJson } from './lib/collect.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'data', 'raw', 'roco', 'web');
const PAGES = path.join(OUT, 'pages');
fs.mkdirSync(PAGES, { recursive: true });

const UA = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36',
  'Referer': 'https://news.4399.com/luoke/',
};
const gbk = async url => {
  for (let t = 0; t < 5; t++) {
    try {
      const r = await fetch(url, { headers: UA });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return new TextDecoder('gbk').decode(await r.arrayBuffer());
    } catch (e) {
      if (t === 4) throw e;
      await sleep(1000 * (t + 1));
    }
  }
};
const abs = h => (h.startsWith('//') ? 'https:' + h : h.startsWith('/') ? 'https://news.4399.com' + h : h);

// 系别拼音 → 中文名（洛克王国页游属性体系）
const FAM_ZH = {
  huoxi: '火系', shuixi: '水系', caoxi: '草系', dianxi: '电系', bingxi: '冰系',
  tuxi: '土系', yixi: '翼系', feixi: '翼系', guangxi: '光系', anxi: '暗系',
  shenglingxi: '圣灵系', shengxi: '圣灵系', jixiexi: '机械系', putongxi: '普通系',
  longxi: '龙系', wuxi: '武系', duxi: '毒系', chongxi: '虫系', mengxi: '萌系', youxi: '幽系',
  shenshui: '神水系', shencao: '神草系', shenxi: '神系', emoxi: '恶魔系', shixi: '神秘系',
  boss: null,
};

// ---- 1. 列表 ----
const listFile = path.join(OUT, 'cards.json');
let cards;
if (fs.existsSync(listFile)) {
  cards = JSON.parse(fs.readFileSync(listFile, 'utf8'));
  console.log(`cards from cache: ${cards.length}`);
} else {
  const html = await gbk('https://news.4399.com/luoke/luokechongwu/');
  console.log('list html len:', html.length, 'li rel count:', (html.match(/<li rel="/g) || []).length);

  cards = [];
  const liRe = /<li[^>]*?rel="([^"]*)"[^>]*?name="([^"]+)"[^>]*>([\s\S]{0,600}?)<\/li>/gi;
  const seen = new Set();
  let m, missed = 0;
  while ((m = liRe.exec(html))) {
    const [, rel, name, inner] = m;
    const a = inner.match(/<a href="([^"]*luokechongwu[^"]*)"/i);
    if (!a) { missed++; continue; }
    const img = inner.match(/(?:lz_src|data-src|src)="([^"]+)"/i)?.[1] || '';
    const relParts = rel.split('|').filter(Boolean); // H|14|2896 → 稀有度|系别码|图鉴id
    const dexNo = relParts.length >= 3 ? relParts[2] : (relParts.at(-1) || null);
    const fam = a[1].match(/luokechongwu\/([a-z]+)\//)?.[1] || '';
    const nm = name.trim();
    if (seen.has(nm + a[1])) continue;
    seen.add(nm + a[1]);
    cards.push({
      name: nm, url: abs(a[1]), img: img ? abs(img) : '',
      dexNo: /^\d+$/.test(dexNo || '') ? dexNo : null,
      famPinyin: fam, famZh: FAM_ZH[fam] || null,
      rarity: relParts[0] || '',
    });
  }
  console.log(`cards parsed: ${cards.length}, no-link li: ${missed}`);
  console.log('families:', [...new Set(cards.map(c => c.famPinyin))].join(' '));
  console.log('unmapped families:', [...new Set(cards.map(c => c.famPinyin).filter(p => !FAM_ZH[p]))].join(' ') || '(none)');
  console.log('missing img:', cards.filter(c => !c.img).length, 'missing dexNo:', cards.filter(c => !c.dexNo).length);
  if (cards.length < 1000) { console.log('PARSE TOO LOW — dumping sample li for inspection; aborting.'); process.exit(2); }
  saveJson(listFile, cards);
}

// ---- 2. 详情页抓取（断点续采）——ID 用 URL 文件名（rel 第三段是分类ID，非唯一） ----
const idOf = c => (c.url.match(/([A-Za-z0-9-]+)\.html/) || [])[1] || c.name;
const todo = cards.filter(c => !fs.existsSync(path.join(PAGES, `${encodeURIComponent(idOf(c))}.html`)));
console.log(`pages to fetch: ${todo.length}`);
let done = 0;
await pool(todo, async c => {
  try {
    const html = await gbk(c.url);
    fs.writeFileSync(path.join(PAGES, `${encodeURIComponent(idOf(c))}.html`), html);
  } catch (e) {
    console.error('page fail:', c.name, e.message);
  }
  done++;
  if (done % 100 === 0) console.log(`pages ${done}/${todo.length}`);
}, { concurrency: 6, ratePerSec: 5 });

console.log('ROCO WEB FETCH DONE');
