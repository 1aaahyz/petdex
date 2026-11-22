// 奥奇传说：BWIKI aoqi 抓取 —— ask 枚举(灵初+神运) + wikitext + 形态链 + 图片文件名收集（断点续采）
import fs from 'node:fs';
import path from 'node:path';
import { pool, sleep } from './lib/collect.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'data', 'raw', 'aochi');
const WT = path.join(OUT, 'wikitext');
fs.mkdirSync(WT, { recursive: true });

const { api } = await import('./research-lib/aoqi-lib.mjs').catch(async () => {
  // 调研库在 research/aoqi/lib.mjs，直接内联复制关键头
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
  const API = 'https://wiki.biligame.com/aoqi/api.php';
  const baseHeaders = {
    'User-Agent': UA,
    'Accept': 'application/json',
    'Accept-Language': 'zh-CN,zh;q=0.9',
    'Referer': 'https://wiki.biligame.com/aoqi/%E9%A6%96%E9%A1%B5',
    'Sec-Fetch-Dest': 'empty', 'Sec-Fetch-Mode': 'cors', 'Sec-Fetch-Site': 'same-origin',
  };
  async function api(params) {
    const url = API + '?' + new URLSearchParams({ format: 'json', ...params }).toString();
    for (let t = 0; t < 5; t++) {
      try {
        const r = await fetch(url, { headers: baseHeaders });
        const text = await r.text();
        if (/TencentEdgeOne|wzws|captcha/i.test(text.slice(0, 3000))) throw new Error('EdgeOne challenge');
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return JSON.parse(text);
      } catch (e) {
        if (t === 4) throw e;
        await sleep(1500 * (t + 1));
      }
    }
  }
  return { api };
});

// ---- 1. 角色枚举（复用调研存档 smw_roles.json，过滤现行时代） ----
const listFile = path.join(OUT, 'roles.json');
let roles;
if (fs.existsSync(listFile)) {
  roles = JSON.parse(fs.readFileSync(listFile, 'utf8'));
  console.log(`roles from cache: ${roles.length}`);
} else {
  const smw = JSON.parse(fs.readFileSync(path.join(ROOT, 'research', 'aoqi', 'smw_roles.json'), 'utf8'));
  const eraCount = {};
  smw.forEach(r => { eraCount[r.时代 || '(空)'] = (eraCount[r.时代 || '(空)'] || 0) + 1; });
  console.log('era distribution:', JSON.stringify(eraCount));
  roles = smw
    .filter(r => ['灵初', '神运'].includes(r.时代))
    .map(r => ({ title: r.title, era: r.时代, grade: r['品级'] || '', attr: r['属性'] || '', job: r['职业'] || '' }));
  console.log(`roles total: ${roles.length}`);
  fs.writeFileSync(listFile, JSON.stringify(roles));
}

// ---- 2. wikitext + 形态分类（断点续采） ----
const safe = t => encodeURIComponent(t.replace(/[\\/:*?"<>|]/g, '_'));
const need = roles.filter(r => !fs.existsSync(path.join(WT, safe(r.title) + '.txt')));
console.log(`wikitext to fetch: ${need.length}`);
let done = 0;
await pool(need, async r => {
  try {
    const p = await api({ action: 'parse', page: r.title, prop: 'wikitext', formatversion: 2 });
    const wikitext = p?.parse?.wikitext || '';
    let members = [];
    try {
      const cm = await api({ action: 'query', list: 'categorymembers', cmtitle: `分类:${r.title}`, cmlimit: 100, formatversion: 2 });
      members = (cm?.query?.categorymembers || []).map(m => m.title).filter(t => t !== r.title);
    } catch { /* 形态链可缺 */ }
    fs.writeFileSync(path.join(WT, safe(r.title) + '.txt'), JSON.stringify({ title: r.title, wikitext, members }));
  } catch (e) {
    console.error('fetch fail:', r.title, e.message.slice(0, 100));
  }
  done++;
  if (done % 50 === 0) console.log(`wikitext ${done}/${need.length}`);
}, { concurrency: 4, ratePerSec: 4 });

console.log('AOCHI FETCH DONE');
