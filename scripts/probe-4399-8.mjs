// 探测资料完整的页游详情页（觉醒迪莫 649986）
import fs from 'node:fs';
const html = fs.readFileSync('data/raw/roco/web/pages/649986.html', 'utf8');
console.log('len:', html.length);

// 所有表格首行（表头）列表
const tables = [...html.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/gi)];
console.log('tables:', tables.length);
tables.forEach((t, i) => {
  const firstTh = (t[1].match(/<th[^>]*>([\s\S]{0,80}?)<\/th>/i) || [])[1];
  const txt = (firstTh || t[1].slice(0, 120)).replace(/<[^>]+>/g, '').trim();
  console.log(` [${i}] ${txt.slice(0, 50)}`);
});

// 系别出现位置
const xi = html.indexOf('系别');
console.log('\n系别 idx:', xi, xi > 0 ? html.slice(xi - 150, xi + 200).replace(/\s+/g, ' ') : '');

// 背景故事/描述
for (const kw of ['简介', '描述', '故事']) {
  const i = html.indexOf(kw);
  if (i > 0) console.log(`\n${kw}:`, html.slice(i - 80, i + 250).replace(/\s+/g, ' ').slice(0, 300));
}

// 进化
const ev = html.indexOf('进化图');
console.log('\n进化图 idx:', ev, ev > 0 ? html.slice(ev - 100, ev + 250).replace(/\s+/g, ' ').slice(0, 300) : '');
