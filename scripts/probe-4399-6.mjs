// 精确探测 li rel/name 结构与系别筛选标签
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36', 'Referer': 'https://news.4399.com/luoke/' };
const buf = await fetch('https://news.4399.com/luoke/luokechongwu/', { headers: UA }).then(r => r.arrayBuffer());
const html = new TextDecoder('gbk').decode(buf);

// li 带 rel 属性的数量
const relCount = (html.match(/<li rel="/g) || []).length;
console.log('li with rel attr:', relCount);

// 前 3 个 li rel 原文
const liRe = /<li rel="[^"]*"[^>]*>[\s\S]{0,500}/g;
let m, n = 0;
while ((m = liRe.exec(html)) && n < 2) { console.log('---\n' + m[0].replace(/\s+/g, ' ').slice(0, 420)); n++; }

// 系别筛选标签：找含"火系"的 a 标签
const fire = html.indexOf('>火系<');
console.log('\n火系 context:\n' + (fire > 0 ? html.slice(fire - 260, fire + 40).replace(/\s+/g, ' ') : 'NOT FOUND'));

// 找系别链接的其他形式
const famLinks = [...new Set((html.match(/luokechongwu\/[a-z]+\/?(?="|')/g) || []))];
console.log('\nfamily dirs:', famLinks.join(' '));
