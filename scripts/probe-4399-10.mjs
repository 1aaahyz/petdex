// 检查 201304 页种族值表行结构
import fs from 'node:fs';
const html = fs.readFileSync('data/raw/roco/web/pages/' + encodeURIComponent('201304-25-259964') + '.html', 'utf8');
const i = html.indexOf('宠物名称');
const seg = html.slice(i - 400, i + 2200);
console.log(seg.replace(/\s+/g, ' ').slice(0, 1800));
