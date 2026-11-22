// ============ 采集公共库：限速并发 / 断点续采 / MediaWiki 客户端 / HTML 工具 ============
import fs from 'node:fs';
import path from 'node:path';

const UA = {
  'User-Agent': 'PetDexBuilder/1.0 (personal pokedex project; contact: none)',
  'Accept-Language': 'zh-CN,zh;q=0.9',
};

export async function fetchText(url, { tries = 4, headers = {} } = {}) {
  for (let t = 0; t < tries; t++) {
    try {
      const r = await fetch(url, { headers: { ...UA, ...headers }, redirect: 'follow' });
      if (r.status === 404 || r.status === 410) return null;
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.text();
    } catch (e) {
      if (t === tries - 1) { console.error('FAIL', url, e.message); return null; }
      await sleep(700 * (t + 1) + Math.random() * 300);
    }
  }
}

export async function fetchJson(url, opt = {}) {
  const t = await fetchText(url, opt);
  if (t == null) return null;
  try { return JSON.parse(t); } catch { return null; }
}

export const sleep = ms => new Promise(r => setTimeout(r, ms));

// 并发池（带限速：每秒最多 rate 个新任务启动）
export async function pool(items, worker, { concurrency = 8, ratePerSec = 6, onProgress } = {}) {
  let i = 0, done = 0, lastTick = 0;
  const gap = Math.max(0, Math.floor(1000 / ratePerSec));
  const run = async () => {
    while (i < items.length) {
      const idx = i++;
      const t0 = Date.now();
      await worker(items[idx], idx);
      done++;
      if (onProgress && (done - lastTick) >= Math.max(1, Math.floor(items.length / 50))) {
        lastTick = done; onProgress(done, items.length);
      }
      const spent = Date.now() - t0;
      if (gap > spent) await sleep(gap - spent);
    }
  };
  await Promise.all(Array.from({ length: concurrency }, run));
}

// 断点续采：key 对应的文件已存在则跳过
export function makeStore(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const fileOf = key => path.join(dir, String(key).replace(/[\\/:*?"<>|]/g, '_') + '.json');
  return {
    has: key => fs.existsSync(fileOf(key)),
    save: (key, obj) => fs.writeFileSync(fileOf(key), JSON.stringify(obj)),
    load: key => JSON.parse(fs.readFileSync(fileOf(key), 'utf8')),
    fileOf,
    dir,
  };
}

// ============ MediaWiki 客户端 ============
export function wiki(site) {
  // site 例: 'https://wiki.biligame.com/luoke'
  const api = site.replace(/\/$/, '') + '/api.php';
  return {
    async query(params) {
      const u = new URL(api);
      u.searchParams.set('format', 'json');
      for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
      return fetchJson(u.toString());
    },
    // 枚举分类成员（含继续）
    async categoryMembers(category, { limit = 5000, ns = 0 } = {}) {
      const out = [];
      let cont = null;
      do {
        const p = { action: 'query', list: 'categorymembers', cmtitle: `Category:${category}`, cmlimit: 500, cmnamespace: ns, format: 'json' };
        if (cont) p.cmcontinue = cont;
        const r = await this.query(p);
        const members = r?.query?.categorymembers || [];
        out.push(...members.map(m => ({ title: m.title, pageid: m.pageid })));
        cont = r?.continue?.cmcontinue || null;
      } while (cont && out.length < limit);
      return out;
    },
    // 渲染页面 HTML（含 infobox）
    async parsePage(title) {
      const r = await this.query({ action: 'parse', page: title, prop: 'text', formatversion: 2, disablelimitreport: 1 });
      return r?.parse?.text || null;
    },
    async pageWikitext(title) {
      const r = await this.query({ action: 'parse', page: title, prop: 'wikitext', formatversion: 2 });
      return r?.parse?.wikitext || null;
    },
    async searchPages(search, { limit = 50, namespace = 0 } = {}) {
      const r = await this.query({ action: 'query', list: 'search', srsearch: search, srlimit: Math.min(limit, 500), srnamespace: namespace, format: 'json' });
      return (r?.query?.search || []).map(m => ({ title: m.title, pageid: m.pageid }));
    },
    async allPages(prefix, { limit = 5000, namespace = 0 } = {}) {
      const out = [];
      let cont = null;
      do {
        const p = { action: 'query', list: 'allpages', apprefix: prefix, aplimit: 500, apnamespace: namespace, format: 'json' };
        if (cont) p.apfrom = cont;
        const r = await this.query(p);
        out.push(...(r?.query?.allpages || []).map(m => ({ title: m.title, pageid: m.pageid })));
        cont = r?.continue?.apcontinue || null;
      } while (cont && out.length < limit);
      return out;
    },
  };
}

// ============ 简易 HTML 工具（零依赖） ============
export function stripTags(html) {
  return (html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/[ \t]+/g, ' ')
    .split('\n').map(s => s.trim()).filter(Boolean).join('\n');
}

// 抓取页面里所有 <img> 的 src（补全相对路径）
export function extractImgs(html, baseUrl) {
  const out = [];
  const re = /<img[^>]+(?:data-src|src)=["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html))) {
    let src = m[1];
    try { src = new URL(src, baseUrl).href; } catch { /* keep */ }
    out.push(src);
  }
  return out;
}

// 解析维基 infobox/表格为 {键: 值}（按行内 th/td 配对）
export function parseInfobox(html) {
  const out = {};
  const boxMatch = html.match(/<table[^>]*class=["'][^"']*infobox[^"']*["'][\s\S]*?<\/table>/i)
    || html.match(/<table[^>]*class=["'][^"']*wikitable[^"']*["'][\s\S]*?<\/table>/i);
  if (!boxMatch) return out;
  const table = boxMatch[0];
  const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let rm;
  while ((rm = rowRe.exec(table))) {
    const row = rm[1];
    const cellRe = /<(th|td)[^>]*>([\s\S]*?)<\/\1>/gi;
    const cells = [];
    let cm;
    while ((cm = cellRe.exec(row))) cells.push(stripTags(cm[2]));
    if (cells.length >= 2 && cells[0] && cells[0].length <= 20) {
      const key = cells[0].replace(/[:：\s]+$/, '');
      if (key && !(key in out)) out[key] = cells.slice(1).join(' | ');
    }
  }
  return out;
}

export function saveJson(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(obj));
}
export function loadJson(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }
