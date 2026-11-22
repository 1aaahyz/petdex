// 找奥拉星「星环师」名单：4399 站内搜索 + 百度百科词条
import { fetchText } from './lib/collect.mjs';

// 1) 4399 站内搜索
const so = await fetchText('https://so.4399.com/search/search.php?w=' + encodeURIComponent('奥拉星 星环师'));
if (so) {
  console.log('4399 search len:', so.length);
  const links = [...so.matchAll(/href="(https?:\/\/[^"]*(?:news\.4399\.com|a\.4399\.cn)[^"]*)"[^>]*>([^<]{4,60})</g)]
    .filter(m => /奥拉星|星环/.test(m[1] + m[2]));
  console.log('相关链接:', links.slice(0, 12).map(m => m[2].trim() + ' → ' + m[1]).join('\n'));
} else console.log('4399 search fail');

// 2) 百度百科词条（可能被反爬）
const bk = await fetchText('https://baike.baidu.com/item/' + encodeURIComponent('星环师'));
if (bk) {
  console.log('\nbaike len:', bk.length, '含星环?', bk.includes('星环'));
  const i = bk.indexOf('星环师');
  if (i > 0) console.log('baike ctx:', bk.slice(i, i + 600).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 500));
} else console.log('baike fetch fail/404');
