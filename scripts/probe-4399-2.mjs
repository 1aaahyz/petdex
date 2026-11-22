// 探测 4399 两种详情页风格 + 统计宠物卡片总数
import { sleep } from './lib/collect.mjs';

const UA = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36',
  'Referer': 'https://news.4399.com/luoke/',
};
const gbk = async url => {
  await sleep(1200);
  const buf = await fetch(url, { headers: UA }).then(r => r.arrayBuffer());
  return new TextDecoder('gbk').decode(buf);
};

const buf = await fetch('https://news.4399.com/luoke/luokechongwu/', { headers: UA }).then(r => r.arrayBuffer());
const html = new TextDecoder('gbk').decode(buf);

// 宠物卡片：<li...><a href="...luokechongwu/..."><img alt="洛克王国X" ...><p>X</p></a></li>
const cardRe = /<li[^>]*>\s*<div[^>]*>\s*<\/div>\s*<a href="([^"]+luokechongwu[^"]+)"><img alt="洛克王国([^"]+)"[^>]*src="([^"]+)"[^>]*\/>\s*<p>([^<]+)<\/p>/gi;
const cards = [];
let m;
while ((m = cardRe.exec(html))) {
  cards.push({ url: m[1], altName: m[2], img: m[3], name: m[4].trim() });
}
console.log('cards found:', cards.length);
const pure = cards.filter(c => /\/\d+\.html$/.test(c.url)).length;
const dated = cards.filter(c => /-\d+-\d+\.html$/.test(c.url)).length;
console.log('pure id style:', pure, 'dated style:', dated);
console.log('sample:', JSON.stringify(cards.slice(0, 3)));
console.log('dup names:', cards.length - new Set(cards.map(c => c.name)).size);

// 抓一个 dated 页看是否含种族值
const testUrl = 'https://news.4399.com' + cards.find(c => /-\d+-\d+\.html$/.test(c.url)).url.replace(/^https?:/, '');
console.log('testing:', testUrl);
const page = await gbk(testUrl);
console.log('page len:', page.length, 'has 种族值:', page.includes('种族值'), 'has 精力:', page.includes('精力'));
