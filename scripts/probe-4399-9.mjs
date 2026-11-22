// 抽查缺失种族值的页面形态
import fs from 'node:fs';
const r = JSON.parse(fs.readFileSync('data/raw/roco/web/report.json', 'utf8'));
const ids = r.missing.filter(m => m.fields.includes('stats')).slice(0, 3).map(m => m.id);
for (const id of ids) {
  const html = fs.readFileSync(`data/raw/roco/web/pages/${encodeURIComponent(id)}.html`, 'utf8');
  const plain = html.replace(/<[^>]+>/g, ' ');
  const hasTextTable = /精力[\s\S]{0,600}攻击[\s\S]{0,400}防御/.test(plain);
  const imgStats = /种族值[\s\S]{0,300}\.(jpg|png|gif)/i.test(html) || /种族值/.test(html) === false;
  console.log(id, 'len:', html.length, '文本数值表:', hasTextTable, '疑似图片化:', imgStats);
  // 打印种族值上下文
  const occ = [];
  let i = -1;
  while ((i = html.indexOf('种族值', i + 1)) > 0) occ.push(i);
  const at = occ.at(-1);
  console.log('  ctx:', html.slice(at - 100, at + 260).replace(/\s+/g, ' ').slice(0, 300));
}
