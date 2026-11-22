// 深挖 4399 列表页：1400+ 条目藏在哪
import { sleep } from './lib/collect.mjs';

const UA = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36',
  'Referer': 'https://news.4399.com/luoke/',
};
const gbk = async url => {
  const buf = await fetch(url, { headers: UA }).then(r => r.arrayBuffer());
  return new TextDecoder('gbk').decode(buf);
};

const html = await gbk('https://news.4399.com/luoke/luokechongwu/');

// 1) 找"迪莫"出现的位置与上下文
let idx = html.indexOf('迪莫');
console.log('迪莫 first at:', idx);
if (idx > 0) console.log(html.slice(idx - 300, idx + 120).replace(/\s+/g, ' ').slice(0, 380));

// 2) 数 li 总数与 class 分布
const liCount = (html.match(/<li/g) || []).length;
console.log('\ntotal <li>:', liCount);
const classes = {};
const clsRe = /<li class="([^"]+)"/g;
let m;
while ((m = clsRe.exec(html))) classes[m[1]] = (classes[m[1]] || 0) + 1;
console.log('li classes:', JSON.stringify(classes));

// 3) 找 JS 数据文件引用
const jsRefs = [...new Set((html.match(/src="([^"]+\.js[^"]*)"/gi) || []).map(s => s))].slice(0, 20);
console.log('\njs refs:', jsRefs.join('\n'));

// 4) 统计带 <p> 的 li（宠物卡片特征）
const pLi = (html.match(/<li[^>]*>\s*(?:<div[^>]*>\s*<\/div>\s*)?<a[^>]+luokechongwu[^>]+>[\s\S]{0,200}?<p>/g) || []).length;
console.log('\nli with p+luokechongwu:', pLi);

// 5) 统计 luokechongwu 链接总数
const lk = (html.match(/luokechongwu\/[a-z]+\/[^"'\s]+\.html/gi) || []).length;
console.log('luokechongwu links total (with dupes):', lk);
