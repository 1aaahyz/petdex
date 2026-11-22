// 探测 4399 宠物大全列表结构
import { fetchText, sleep } from './lib/collect.mjs';

const LIST_URL = 'https://news.4399.com/luoke/luokechongwu/';
const buf = await fetch(LIST_URL, {
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36',
    'Referer': 'https://news.4399.com/luoke/',
  },
}).then(r => r.arrayBuffer());
const html = new TextDecoder('gbk').decode(buf);
console.log('len:', html.length);

// 全部链接
const set = new Set();
const re = /href="([^"]+)"/gi;
let m;
while ((m = re.exec(html))) set.add(m[1]);
console.log('total hrefs:', set.size);
const arr = [...set].filter(h => /chongwu|cwdb|list/i.test(h));
console.log('chongwu-related:', arr.length);
arr.slice(0, 50).forEach(h => console.log(' ', h));

// 数字命名的分页模式
const pages = [...set].filter(h => /-\d+\.html|_\d+\.html|chongwu\/\d+/.test(h));
console.log('page-like:', pages.slice(0, 20).join(' '));
