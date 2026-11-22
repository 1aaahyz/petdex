// 探测详情页的系别标注方式
import { sleep } from './lib/collect.mjs';
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36', 'Referer': 'https://news.4399.com/luoke/' };
const gbk = async url => {
  await sleep(800);
  const buf = await fetch(url, { headers: UA }).then(r => r.arrayBuffer());
  return new TextDecoder('gbk').decode(buf);
};

const page = await gbk('https://news.4399.com/luoke/luokechongwu/guangxi/968654.html'); // 隐逸
// 找 ico/属性图标图片
const icoImgs = [...page.matchAll(/<img[^>]+(?:alt|title)="([^"]*(?:系|属性)[^"]*)"[^>]*>/gi)].map(m => m[1]);
console.log('attr imgs:', icoImgs.join(' | '));

// 标题区附近
const t = page.indexOf('<h1');
console.log('h1:', t > 0 ? page.slice(t, t + 300).replace(/\s+/g, ' ') : 'none');

// 信息表第一张表全文
const tb = page.match(/<table[\s\S]{0,2500}?<\/table>/i);
console.log('\nfirst table:', tb ? tb[0].replace(/\s+/g, ' ').slice(0, 900) : 'none');
