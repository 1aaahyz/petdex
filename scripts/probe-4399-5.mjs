// 深挖 4399 详情页完整结构（隐逸 pure 风格）
import { sleep } from './lib/collect.mjs';

const UA = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36',
  'Referer': 'https://news.4399.com/luoke/',
};
const gbk = async url => {
  const buf = await fetch(url, { headers: UA }).then(r => r.arrayBuffer());
  return new TextDecoder('gbk').decode(buf);
};

const page = await gbk('https://news.4399.com/luoke/luokechongwu/guangxi/853058.html');
console.log('len:', page.length);

// 主图
const mainImg = page.match(/<img[^>]+(?:id="petImg"|class="[^"]*pet[^"]*")[^>]*>/i);
console.log('main img tag:', mainImg?.[0]?.slice(0, 200));

// 提取所有 h2/h3 标题（区块结构）
const heads = [...page.matchAll(/<h[23][^>]*>([\s\S]{0,60}?)<\/h[23]>/gi)].map(m => m[1].replace(/<[^>]+>/g, '').trim());
console.log('sections:', heads.join(' | '));

// 系别/属性行
const attrIdx = page.indexOf('系别');
console.log('\n--- 系别 context ---');
console.log(page.slice(attrIdx - 100, attrIdx + 300).replace(/\s+/g, ' '));

// 获取方式
const getIdx = page.indexOf('获得方法');
console.log('\n--- 获得方法 context ---');
console.log(page.slice(getIdx - 50, getIdx + 400).replace(/\s+/g, ' '));

// 宠物描述/背景
const descIdx = page.search(/(描述|简介|背景)/);
console.log('\n--- 描述 context ---');
if (descIdx > 0) console.log(page.slice(descIdx - 80, descIdx + 400).replace(/\s+/g, ' '));

// 进化
const evoIdx = page.indexOf('进化');
console.log('\n--- 进化 context ---');
console.log(page.slice(evoIdx - 60, evoIdx + 300).replace(/\s+/g, ' '));
