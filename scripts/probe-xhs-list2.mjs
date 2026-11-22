// 奥拉星官网资讯列表搜「星环师」文章标题
import { fetchText, sleep } from './lib/collect.mjs';

const urls = [
  'https://aola.100bt.com/zixun/',
  'http://aola.100bt.com/zixun/',
];
let listHtml = null;
for (const u of urls) {
  const t = await fetchText(u);
  if (t && t.length > 3000) { listHtml = t; console.log('zixun OK:', u, t.length); break; }
}
if (!listHtml) { console.log('zixun list fail'); process.exit(0); }

// 提取资讯链接与标题
const arts = [...listHtml.matchAll(/href="(https?:\/\/aola\.100bt\.com\/(?:zixun|xinwen)\/[^"]+|\/zixun\/[^"]+\.html)"[^>]*>([^<]{4,80})</g)]
  .map(m => ({ url: m[1].startsWith('http') ? m[1] : 'https://aola.100bt.com' + m[1], title: m[2].trim() }));
console.log('articles on page1:', arts.length, 'sample:', arts.slice(0, 5).map(a => a.title).join(' | '));

// 星环命中
const hit = arts.filter(a => /星环/.test(a.title));
console.log('page1 星环 hits:', hit.map(a => a.title).join(' | '));

// 站内搜索接口探测
const s1 = await fetchText('https://aola.100bt.com/search/?keyword=' + encodeURIComponent('星环师'));
console.log('\nsearch page:', s1 ? s1.length : 'fail');
if (s1) {
  const i = s1.indexOf('星环');
  console.log(i > 0 ? s1.slice(i - 200, i + 400).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 400) : 'no 星环 in page');
}
