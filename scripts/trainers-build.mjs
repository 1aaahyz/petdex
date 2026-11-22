// 训练家构建：wikitext 解析（信息框/三代队伍模板/個性）→ 图片代取转存 → data/trainers.json
import fs from 'node:fs';
import path from 'node:path';
import { pool, sleep, saveJson } from './lib/collect.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'data', 'raw', 'trainers');
const WT = path.join(OUT, 'wikitext');
const IMGDIR = path.join(ROOT, 'assets', 'img', 'trainers');
fs.mkdirSync(IMGDIR, { recursive: true });

const roles = JSON.parse(fs.readFileSync(path.join(OUT, 'roles.json'), 'utf8'));
const imgMap = JSON.parse(fs.readFileSync(path.join(OUT, 'imgmap.json'), 'utf8'));
const norm = f => f.replace(/_/g, ' ').toLowerCase();
const safe = t => encodeURIComponent(t.replace(/[\\/:*?"<>|]/g, '_'));

// ---- wikitext 工具 ----
function extractTemplate(wt, name) {
  const start = wt.indexOf('{{' + name);
  if (start < 0) return null;
  let i = start + 2, depth = 1;
  while (i < wt.length && depth > 0) {
    if (wt.startsWith('{{', i)) { depth++; i += 2; continue; }
    if (wt.startsWith('}}', i)) { depth--; i += 2; continue; }
    i++;
  }
  if (depth !== 0) return null;
  return wt.slice(start + 2, i - 2);
}
function splitTop(s) {
  const out = [];
  let buf = '', d1 = 0, d2 = 0;
  for (let i = 0; i < s.length; i++) {
    if (s.startsWith('{{', i)) { d1++; buf += '{{'; i++; continue; }
    if (s.startsWith('}}', i)) { d1--; buf += '}}'; i++; continue; }
    if (s[i] === '[' && s[i + 1] === '[') { d2++; buf += '[['; i++; continue; }
    if (s[i] === ']' && s[i + 1] === ']') { d2--; buf += ']]'; i++; continue; }
    if (s[i] === '|' && d1 === 0 && d2 === 0) { out.push(buf); buf = ''; continue; }
    buf += s[i];
  }
  out.push(buf);
  return out;
}
function parseTpl(wt, name) {
  const inner = extractTemplate(wt, name);
  if (inner == null) return null;
  const params = { _pos: [] };
  for (const seg of splitTop(inner)) {
    const eq = seg.indexOf('=');
    if (eq < 0) { params._pos.push(seg.trim()); continue; }
    const k = seg.slice(0, eq).trim();
    const v = seg.slice(eq + 1).trim();
    if (k && !(k in params)) params[k] = v;
  }
  return params;
}
const plain = s => (s || '')
  .replace(/<ref[\s\S]*?(?:<\/ref>|\/)>/gi, '')
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/<!--[\s\S]*$/g, '')
  .replace(/\[\[(?:分类|Category|File|文件):[^\]]+\]\]/gi, '')
  .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1')
  .replace(/\[\[([^\]]*)\]\]/g, '$1')
  .replace(/'''?/g, '')
  .replace(/<[^>]+>/g, '')
  .replace(/\{\{[^}]*\}\}/g, '')
  .replace(/\s+/g, ' ')
  .trim();

// 繁→简（地区/身份/宝可梦名常用字）
const T2S = { '關': '关', '豐': '丰', '緣': '缘', '奧': '奥', '眾': '众', '羅': '罗', '爾': '尔', '亞': '亚', '館': '馆', '靈': '灵', '員': '员', '術': '术', '傑': '杰', '茲': '兹', '達': '达', '嶼': '屿', '寶': '宝', '夢': '梦', '蘿': '萝', '蔥': '葱', '遊': '游', '獨': '独', '獸': '兽', '龍': '龙', '戰': '战', '電': '电', '氣': '气', '鳥': '鸟', '龜': '龟', '鴨': '鸭', '貓': '猫', '鯉': '鲤', '鱷': '鳄', '鯨': '鲸', '鷺': '鹭', '鷗': '鸥', '蠶': '蚕', '蠻': '蛮', '權': '权', '縮': '缩', '靜': '静', '聲': '声', '鋼': '钢', '鐵': '铁', '鈴': '铃', '鐘': '钟', '雙': '双', '場': '场', '園': '园', '壽': '寿', '質': '质', '貝': '贝', '車': '车', '輪': '轮', '運': '运', '過': '过', '遺': '遗', '長': '长', '門': '门', '開': '开', '雲': '云', '頁': '页', '頂': '顶', '顎': '颚', '顏': '颜', '風': '风', '飛': '飞', '養': '养', '馬': '马', '驗': '验', '體': '体', '魚': '鱼', '鳳': '凤', '鳴': '鸣', '麥': '麦', '點': '点', '鷹': '鹰', '鴿': '鸽', '鵝': '鹅', '鵬': '鹏', '獵': '猎', '鷹': '鹰', '壺': '壶', '賽': '赛', '緒': '绪', '緋': '绯', '縣': '县', '纖': '纤', '聯': '联', '腸': '肠', '艾': '艾', '蓮': '莲', '藍': '蓝', '術': '术', '補': '补', '裝': '装', '襲': '袭', '覺': '觉', '觸': '触', '詛': '诅', '誘': '诱', '談': '谈', '譜': '谱', '變': '变', '貘': '貘', '贈': '赠', '蹺': '跷', '車': '车', '軟': '软', '載': '载', '輝': '辉', '邊': '边', '適': '适', '選': '选', '鍾': '钟', '鎖': '锁', '鏡': '镜', '閃': '闪', '閻': '阎', '陰': '阴', '陽': '阳', '陸': '陆', '隆': '隆', '階': '阶', '雖': '虽', '雷': '雷', '霧': '雾', '面': '面', '頓': '顿', '須': '须', '頸': '颈', '頻': '频', '顆': '颗', '題': '题', '額': '额', '願': '愿', '餓': '饿', '餘': '余', '驅': '驱', '驕': '骄', '骨': '骨', '骼': '骼', '髓': '髓', '高': '高', '魯': '鲁', '麗': '丽', '蛋': '蛋' };
const t2s = s => (s || '').replace(/[關豐緣奧眾羅爾亞館靈員術傑茲達嶼寶夢蘿蔥遊獨獸龍戰電氣鳥龜鴨貓鯉鱷鯨鷺鷗蠶蠻權縮靜聲鋼鐵鈴鐘雙場園壽質貝車輪運過遺長門開雲頁頂顎顏風飛養馬驗體魚鳳鳴麥點鷹鴿鵝鵬獵壺賽緒緋縣纖聯腸蓮藍補裝襲覺觸詛誘談譜變贈蹺軟載輝邊適選鍾鎖鏡閃閻陰陽陸隆階雖霧頓須頸頻顆題額願餓餘驅驕骼髓魯麗]/g, c => T2S[c] || c);

const REGION_MAP = { '關都': '关都', '城都': '城都', '豐緣': '丰缘', '神奧': '神奥', '合眾': '合众', '卡洛斯': '卡洛斯', '阿羅拉': '阿罗拉', '伽勒爾': '伽勒尔', '帕底亞': '帕底亚' };
const REGIONS9 = ['关都', '城都', '丰缘', '神奥', '合众', '卡洛斯', '阿罗拉', '伽勒尔', '帕底亚'];
function normRegion(raw) {
  const cleaned = t2s(plain(raw || '')).replace(/地区|地區/g, '');
  if (!cleaned) return '';
  // 优先精确匹配
  if (REGIONS9.includes(cleaned)) return cleaned;
  // 复合值取主地区（如「关都（搬迁至丰缘）」→关都；「关都或城都」→关都）
  for (const r of REGIONS9) if (cleaned.startsWith(r) || cleaned.includes(r + '或')) return r;
  return '其他';
}
const ROLE_MAP = { '道館館主': '道馆馆主', '道馆馆主': '道馆馆主', '四天王': '天王', '冠軍': '冠军', '冠军': '冠军', '寶可夢博士': '博士', '宝可梦博士': '博士', '島嶼之王': '岛屿之王', '岛屿之王': '岛屿之王', '勁敵': '劲敌', '劲敌': '劲敌', '反派头目': '反派头目' };
const normRole = r => ROLE_MAP[t2s(r)] || t2s(r);

// ---- 解析每页 ----
const entries = [];
const missingImg = [];
for (const r of roles) {
  const f = path.join(WT, safe(r.title) + '.txt');
  if (!fs.existsSync(f)) continue;
  const { wikitext } = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (!wikitext) continue;

  const info = parseTpl(wikitext, '登場人物信息框') || parseTpl(wikitext, '登场人物信息框') || {};
  const name = plain(info.name) || t2s(r.title);
  if (!info.name) continue; // 无信息框 = 动画/特别篇等非正传页，跳过
  const regionHint = r.regionHint || '';
  const region = regionHint || normRegion(info.region) || '其他';

  const roleSet = new Set((r.roles || []).map(normRole));
  if (info.trainerclass) {
    const clsText = t2s(plain(info.trainerclass));
    // 从拼接的职业串中提取全部已知身份关键词
    for (const kw of ['道馆馆主', '四天王', '冠军', '宝可梦博士', '岛屿之王', '岛屿女王', '劲敌', '反派头目']) {
      if (clsText.includes(kw)) roleSet.add(normRole(kw));
    }
  }
  const role = [...roleSet].filter(Boolean);

  // ---- 队伍：收集页面全部 隊伍/main + 隊伍/pokemon(/pokemonT)（简繁），取第一个完整队伍 ----
  const memberRe = /\{\{(隊伍|队伍)\/(main|pokemon|pokemonT)\s*\|([\s\S]{0,2000}?)\}\}/g;
  const members = [];
  let m, started = false;
  while ((m = memberRe.exec(wikitext))) {
    const kind = m[2];
    const p = {};
    for (const seg of splitTop(m[3])) {
      const eq = seg.indexOf('=');
      if (eq < 0) continue;
      p[seg.slice(0, eq).trim()] = seg.slice(eq + 1).trim();
    }
    if (kind === 'main') {
      if (started) break; // 第二个队伍块结束
      started = true;
    }
    if (!started) continue; // 队首前的散模板（如练习/示例）
    const nm = t2s(plain(p.pokemon || ''));
    if (!nm) continue;
    members.push({
      name: nm,
      level: /^\d+$/.test(p.level || '') ? parseInt(p.level, 10) : null,
      types: [p.type1, p.type2].filter(Boolean).map(t2s),
    });
  }
  const team = members.slice(0, 8);

  // 出战宝可梦列表兜底（competitive 固定队伍）
  if (!team.length) {
    const cb = parseTpl(wikitext, '出战宝可梦列表');
    if (cb && cb._pos && cb._pos.length >= 2) {
      team.push({ name: plain(cb._pos[1]), level: null, types: [] });
      // 后续 pokemon 行
      const re = /\{\{出战宝可梦列表\/pokemon\s*\|([^|]+)/g;
      let pm;
      while ((pm = re.exec(wikitext)) && team.length < 8) {
        team.push({ name: plain(pm[1]), level: null, types: [] });
      }
    }
  }

  // ---- 個性/性格章节 ----
  let personality = null;
  const secRe = /===+\s*(個性|性格|个性)\s*===+\s*([\s\S]*?)(?=\n=={2,}[^=]|\n===|$)/;
  const secM = wikitext.match(secRe);
  if (secM) {
    const txt = plain(secM[2]);
    if (txt.length > 20) personality = txt.slice(0, 600);
  }

  // ---- 外貌：信息框事实整理（官方数据）；缺失则留空 ----
  const eyes = plain(info.eyes || ''), hair = plain(info.hair || '');
  const height = plain(info.height || '').replace(/宝可梦比例世界|（游戏形象）|\s*$/g, '').trim();
  let appearance = '';
  const parts = [];
  if (hair) parts.push(hair + '头发');
  if (eyes) parts.push(eyes + '眼睛');
  if (height && /^[\d.]+m?$/i.test(height)) parts.push('身高约' + height);
  if (parts.length) appearance = '官方资料设定：' + parts.join('，') + '。立绘见左侧图片。';

  // ---- 图片 ----
  const imgFile = (info.image || '').trim().replace(/^File:|^文件:/i, '');
  let image = imgFile ? imgMap[norm(imgFile)] || null : null;

  entries.push({
    id: 'trainer-' + name.replace(/[\\/:*?"<>|#&+=]/g, '_'),  // 保留中文原样（浏览器会自动编码，服务器解码后匹配）
    name,
    aliases: [plain(info.enname || ''), plain(info.jpname || '')].filter(Boolean),
    region: region || '其他',
    role: role.length ? role : ['其他'],
    appearance,
    personality,
    team,
    image,
    imageFile: imgFile,
    ext: [{ label: '神奇宝贝百科 · 角色页', url: `https://wiki.52poke.com/wiki/${encodeURIComponent(r.title)}` }],
    coverage: { image: !!image, team: team.length > 0, personality: !!personality, appearance: !!parts.length },
  });
  if (!image) missingImg.push({ name, file: imgFile });
}

// ---- 图片代取转存（52poke Referer 防盗链） ----
const UA = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36',
  'Referer': 'https://wiki.52poke.com/',
};
const needDl = entries.filter(e => e.image && !fs.existsSync(path.join(IMGDIR, e.id + '.png')));
console.log(`images to download: ${needDl.length}`);
await pool(needDl, async e => {
  for (let t = 0; t < 3; t++) {
    try {
      const res = await fetch(e.image, { headers: UA });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 500) throw new Error('too small');
      fs.writeFileSync(path.join(IMGDIR, e.id + '.png'), buf);
      return;
    } catch (err) {
      if (t === 2) { console.error('img fail:', e.name, err.message); e.image = null; }
      else await sleep(800 * (t + 1));
    }
  }
}, { concurrency: 6, ratePerSec: 6 });

for (const e of entries) {
  if (fs.existsSync(path.join(IMGDIR, e.id + '.png'))) e.image = `assets/img/trainers/${e.id}.png`;
  else e.image = e.image || '';
}

const byRegion = {};
for (const e of entries) byRegion[e.region] = (byRegion[e.region] || 0) + 1;
saveJson(path.join(ROOT, 'data', 'trainers.json'), entries);
saveJson(path.join(OUT, 'report.json'), { generatedAt: new Date().toISOString(), count: entries.length, missingImg });
console.log(`trainers.json: ${entries.length} 位；地区分布:`, JSON.stringify(byRegion));
console.log(`队伍覆盖: ${entries.filter(e => e.team.length).length}, 個性覆盖: ${entries.filter(e => e.personality).length}, 图片覆盖: ${entries.filter(e => e.image).length}`);
