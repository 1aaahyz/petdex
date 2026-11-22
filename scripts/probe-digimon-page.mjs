// 抓数码宝贝官方详情页样本并查看结构
import fs from 'node:fs';
import path from 'node:path';

const UA = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36',
  'X-Requested-With': 'XMLHttpRequest',
  'Referer': 'https://digimon.net/reference_zh-CHS/',
};
const dir = path.resolve(import.meta.dirname, '..');
const res = path.join(dir, 'research', 'digimon');
fs.mkdirSync(res, { recursive: true });

const html = await fetch('https://digimon.net/reference_zh-CHS/detail.php?directory_name=patamon', { headers: UA }).then(r => r.text());
fs.writeFileSync(path.join(res, 'detail-patamon.html'), html);
console.log('len:', html.length, 'has cimages?', html.includes('/cimages/digimon/'));

// 关键结构片段
for (const kw of ['c-titleSet__main', 'c-titleSet__sub', 'p-ref__info', '必杀技', 'p-ref__txt', 'p-refRelationList']) {
  const i = html.indexOf(kw);
  console.log('\n=== ' + kw + ' @' + i + ' ===');
  if (i > 0) console.log(html.slice(i - 80, i + 400).replace(/\s+/g, ' ').slice(0, 380));
}
