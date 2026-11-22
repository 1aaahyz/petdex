// 探测洛克手游 BWIKI 的技能/学习表数据模块
import { fetchText, sleep } from './lib/collect.mjs';

const API = 'https://wiki.biligame.com/nrc/api.php';
const q = async p => {
  const u = new URL(API);
  u.searchParams.set('format', 'json');
  for (const [k, v] of Object.entries(p)) u.searchParams.set(k, v);
  const t = await fetchText(u.toString());
  if (!t) return null;
  try { return JSON.parse(t); } catch { console.log('NON-JSON head:', t.slice(0, 150)); return null; }
};

const si = await q({ action: 'query', meta: 'siteinfo', siprop: 'general|namespaces' });
console.log('query keys:', si?.query ? Object.keys(si.query).join(',') : 'NO QUERY');
const nsEntries = Object.entries(si?.query?.namespaces || {});
const moduleNs = nsEntries.find(([id, n]) => /module/i.test(n.name || n['*'] || '') || (n.name || n['*']) === '模块');
console.log('Module ns:', moduleNs?.[0], moduleNs?.[1]?.canonical || moduleNs?.[1]?.name || moduleNs?.[1]?.['*']);
if (!moduleNs) process.exit(1);

const nsid = moduleNs[0];
for (const prefix of ['Skills', 'Pets', 'Skill', 'Learn', 'Moves']) {
  await sleep(1200);
  const r = await q({ action: 'query', list: 'allpages', apprefix: prefix, apnamespace: nsid, aplimit: 60 });
  const titles = (r?.query?.allpages || []).map(p => p.title);
  console.log(`\n[模块 ns] ${prefix}* → ${titles.length}`);
  titles.slice(0, 24).forEach(t => console.log('  ', t));
}
