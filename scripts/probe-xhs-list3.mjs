// 4399 奥拉星攻略区找星环相关文章
import { fetchText, sleep } from './lib/collect.mjs';

const UA = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36',
  'Referer': 'https://news.4399.com/',
};
const gbk = async url => {
  const buf = await fetch(url, { headers: UA }).then(r => r.arrayBuffer());
  return new TextDecoder('gbk').decode(buf);
};
const utf8 = async url => {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) { console.log('HTTP', r.status, url); return null; }
  return r.text();
};

// 奥拉星攻略首页（可能是 utf8）
let idx = await utf8('https://news.4399.com/gonglue/aolaxing/');
if (!idx) idx = await gbk('https://news.4399.com/gonglue/aolaxing/');
console.log('index len:', idx ? idx.length : 'FAIL');
if (idx) {
  console.log('含星环?', idx.includes('星环'));
  const links = [...idx.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([^<]{4,60})<\/a>/g)]
    .filter(m => /星环/.test(m[2]));
  console.log('星环链接:', links.slice(0, 10).map(m => m[2].trim() + ' → ' + m[1]).join('\n') || '(none)');
  // 站内搜索页面
  await sleep(1000);
  const so = await utf8('https://news.4399.com/search.php?k=' + encodeURIComponent('星环师'));
  console.log('\nnews search:', so ? so.length : 'fail');
  if (so) console.log('含星环?', so.includes('星环'));
}
