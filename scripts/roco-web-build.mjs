// 洛克页游：解析详情页 → 下载图片（4399防盗链，需带Referer转存） → entries.json
import fs from 'node:fs';
import path from 'node:path';
import { pool, sleep, saveJson } from './lib/collect.mjs';
import { derivePower } from './lib/teamgen.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const WEB = path.join(ROOT, 'data', 'raw', 'roco', 'web');
const PAGES = path.join(WEB, 'pages');
const IMGDIR = path.join(ROOT, 'assets', 'img', 'roco');
fs.mkdirSync(IMGDIR, { recursive: true });

const cards = JSON.parse(fs.readFileSync(path.join(WEB, 'cards.json'), 'utf8'));
const idOf = c => (c.url.match(/([A-Za-z0-9-]+)\.html/) || [])[1] || c.name;

// 找正文中关键词的位置（跳过 <head> 的 meta description）
function findBodyIdx(html, kw) {
  let i = -1;
  while ((i = html.indexOf(kw, i + 1)) > 0) {
    const next = html.slice(i, i + 400);
    if (next.includes('<table') || next.includes('<th') || next.includes('<td')) return i;
  }
  return -1;
}

// ---- 解析种族值表（全表扫描：找含 精力+攻击 表头的表格） ----
function parseStats(html, name) {
  const tables = [...html.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/gi)].map(t => t[1]);
  for (const tb of tables) {
    if (!tb.includes('精力') || !tb.includes('攻击') || !tb.includes('防御')) continue;
    const rows = [...tb.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(r =>
      [...r[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(c => c[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, '').trim())
    );
    // 列顺序：宠物名|精力|攻击|防御|速度|魔攻|魔抗[|总和] → 语义序 [hp,攻,防,特攻(魔攻),特防(魔抗),速度]
    // 兼容旧式 7 列表（无总和列）与一页多宠物（优先匹配宠物名行）
    const reorder = cells => [cells[1], cells[2], cells[3], cells[5], cells[6], cells[4]];
    let best = null, firstNum = null;
    for (const cells of rows) {
      if (cells.length >= 7 && cells.slice(1, 7).every(n => /^\d+$/.test(n))) {
        if (cells[0] === name) { best = cells; break; }
        if (!firstNum) firstNum = cells;
      }
    }
    const hit = best || firstNum;
    if (hit) {
      const nums = reorder(hit).map(n => parseInt(n, 10));
      const total = hit[7] && /^\d+$/.test(hit[7]) ? parseInt(hit[7], 10) : nums.reduce((a, b) => a + b, 0);
      return { stats: nums, total };
    }
  }
  // 兜底：全文扫描数字行（处理嵌套表/非常规格式）
  const reorder = cells => [cells[1], cells[2], cells[3], cells[5], cells[6], cells[4]];
  for (const m of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(c => c[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, '').trim());
    if (cells.length >= 8 && cells.slice(1, 7).every(n => /^\d+$/.test(n)) && /^\d+$/.test(cells[7] || '')) {
      const nums = reorder(cells).map(n => parseInt(n, 10));
      if (nums.reduce((a, b) => a + b, 0) >= 100) return { stats: nums, total: parseInt(cells[7], 10) };
    }
  }
  return null;
}

// ---- 解析获得方法 / 性格配招 ----
function parseMeta(html) {
  const out = { obtain: '', guide: '' };
  const gi = findBodyIdx(html, '获得方法');
  if (gi > 0) {
    const seg = html.slice(gi, gi + 1500);
    const td = seg.match(/<td[^>]*>([\s\S]*?)<\/td>/i);
    if (td) {
      const txt = td[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      if (txt && !/小编正在编辑|征集中/.test(txt)) out.obtain = txt.slice(0, 300);
    }
  }
  const xi = findBodyIdx(html, '性格推荐');
  if (xi > 0) {
    const seg = html.slice(xi, xi + 600);
    const txt = seg.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    out.guide = txt.slice(0, 200);
  }
  return out;
}

// ---- 图片下载（带 Referer 防盗链绕过，断点续传） ----
const UA = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36',
  'Referer': 'https://news.4399.com/luoke/',
};
async function downloadImages(todo) {
  let done = 0, fail = 0;
  await pool(todo, async c => {
    const dest = path.join(IMGDIR, `${idOf(c)}.gif`);
    if (fs.existsSync(dest) && fs.statSync(dest).size > 500) return;
    for (let t = 0; t < 3; t++) {
      try {
        const r = await fetch(c.img, { headers: UA });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length < 300) throw new Error('too small');
        fs.writeFileSync(dest, buf);
        return;
      } catch (e) {
        if (t === 2) { fail++; console.error('img fail:', c.name, e.message); }
        else await sleep(800 * (t + 1));
      }
    }
    done++;
    if (done % 100 === 0) console.log(`imgs ${done}/${todo.length}`);
  }, { concurrency: 6, ratePerSec: 6 });
  console.log(`images done, failed: ${fail}`);
}

// ---- 主流程（同 URL 多宠物页：ID 加序号避免重复） ----
const urlidCount = {};
for (const c of cards) {
  const u = idOf(c);
  urlidCount[u] = (urlidCount[u] || 0) + 1;
}
const urlidSeen = {};
const entries = [];
const missing = [];
for (const c of cards) {
  const u = idOf(c);
  urlidSeen[u] = (urlidSeen[u] || 0) + 1;
  const id = urlidCount[u] > 1 ? `${u}-${urlidSeen[u]}` : u;
  const file = path.join(PAGES, `${encodeURIComponent(u)}.html`);
  const html = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const st = html ? parseStats(html, c.name) : null;
  const meta = html ? parseMeta(html) : { obtain: '', guide: '' };

  const stats = st?.stats || [0, 0, 0, 0, 0, 0];
  const total = st?.total || 0;
  const miss = [];
  if (!st) miss.push('stats');
  if (!c.img) miss.push('image');
  if (miss.length) missing.push({ id, name: c.name, fields: miss });

  const localImg = c.img && fs.existsSync(path.join(IMGDIR, `${id}.gif`)) ? `assets/img/roco/${id}.gif` : '';
  const lore = `${c.name}是洛克王国页游的${c.famZh || '经典'}宠物，种族值六维为${stats.join('/')}，总和 ${total}。${meta.guide ? `官方推荐：${meta.guide}` : ''}`;
  const pos = [total >= 700 ? '高种族核心' : total >= 550 ? '主力选手' : '情怀收藏'];
    const team = {
    role: pos[0],
    tips: `${c.famZh || ''}宠物，种族值总和 ${total}。${meta.guide ? `官方配招推荐：${meta.guide}。` : ''}配队时可参考属性克制关系安排上场时机。`,
    partners: [], watch: [],
  };

  entries.push({
    id: `roco-w-${id}`,
    world: 'roco',
    no: 0,
    noLabel: '',
    name: c.name,
    aliases: [],
    genus: '',
    types: c.famZh ? [c.famZh] : [],
    gen: '页游',
    platform: '仅页游',
    rare: false,
    image: localImg,
    icon: '',
    shiny: null,
    stats, total,
    power: derivePower(stats), powerSource: 'derived',
    abilities: [],
    lore, loreSource: 'ai',
    position: pos,
    team, teamSource: 'ai',
    evolution: [],
    obtain: meta.obtain,
    ext: [{ label: '4399 宠物资料页', url: c.url }],
    coverage: { image: !!localImg, shiny: false, stats: !!st, lore: true, team: true, power: true, ext: true },
  });
}

// 图片下载（仅缺失的）
const needImg = cards.filter(c => !fs.existsSync(path.join(IMGDIR, `${idOf(c)}.gif`)) && c.img);
console.log(`images to download: ${needImg.length}`);
await downloadImages(needImg);

// 下载后回填本地图片路径
for (const e of entries) {
  const id = e.id.replace('roco-w-', '');
  if (!e.image && fs.existsSync(path.join(IMGDIR, `${id}.gif`))) {
    e.image = `assets/img/roco/${id}.gif`;
    e.coverage.image = true;
  }
}

saveJson(path.join(WEB, 'entries.json'), entries);
saveJson(path.join(WEB, 'report.json'), { generatedAt: new Date().toISOString(), count: entries.length, missing });
console.log(`roco web entries: ${entries.length}, missing: ${missing.length}`);
