// 宽松探测 4399 宠物卡片 + 详情页种族值表结构
import { sleep } from './lib/collect.mjs';

const UA = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36',
  'Referer': 'https://news.4399.com/luoke/',
};
const gbk = async url => {
  const buf = await fetch(url, { headers: UA }).then(r => r.arrayBuffer());
  return new TextDecoder('gbk').decode(buf);
};
const abs = h => 'https://news.4399.com' + (h.startsWith('//') ? h.replace('//news.4399.com', '') : h);

const html = await gbk('https://news.4399.com/luoke/luokechongwu/');

// 宽松：li 内含 luokechongwu 链接 + <p>名字</p>
const liRe = /<li[^>]*>([\s\S]{0,600}?)<\/li>/gi;
const cards = new Map();
let m;
while ((m = liRe.exec(html))) {
  const li = m[1];
  const a = li.match(/<a href="([^"]*luokechongwu[^"]+)"/i);
  const p = li.match(/<p>([^<]+)<\/p>/i);
  if (a && p) {
    const name = p[1].trim();
    const img = li.match(/src="([^"]+)"/i)?.[1] || '';
    if (!cards.has(name)) cards.set(name, { url: abs(a[1]), name, img });
  }
}
console.log('unique pet cards:', cards.size);
const list = [...cards.values()];
console.log('sample:', JSON.stringify(list.slice(0, 3)));
const pure = list.filter(c => /\/\d+\.html$/.test(c.url)).length;
console.log('pure-id style:', pure, '/ dated style:', list.length - pure);

// 测试两种风格的详情页
for (const style of ['pure', 'dated']) {
  const c = list.find(x => (style === 'pure' ? /\/\d+\.html$/.test(x.url) : /-\d+-\d+\.html$/.test(x.url)));
  if (!c) continue;
  await sleep(1500);
  const page = await gbk(c.url);
  console.log(`\n=== ${style} (${c.name}) len:${page.length} 种族值:${page.includes('种族值')} 精力:${page.includes('精力')}`);
  // 找种族值表上下文
  const zi = page.indexOf('种族值');
  if (zi > 0) console.log(page.slice(zi, zi + 700).replace(/\s+/g, ' ').slice(0, 650));
}
