// 生成 data/manifest.json（完成度统计）+ 校验报告.md
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const WORLDS = {
  pokemon: { expected: 1025, name: '宝可梦' },
  roco: { expected: null, name: '洛克王国' },
  aola: { expected: null, name: '奥拉星（光启）' },
  aochi: { expected: null, name: '奥奇传说' },
  digimon: { expected: null, name: '数码宝贝' },
  guoman: { expected: null, name: '国漫宠兽' },
};
const FIELDS = ['image', 'shiny', 'stats', 'lore', 'team', 'power', 'ext', 'skills', 'position'];
const FIELD_LB = { image: '图片', shiny: '炫彩/闪光图', stats: '种族值/面板', lore: '背景故事', team: '配队信息', power: '战力', ext: '扩展资料', skills: '技能池', position: '定位' };

const manifest = { generatedAt: new Date().toISOString(), worlds: {} };
let md = `# 万界宠物图鉴 · 数据校验报告\n\n> 生成时间：${new Date().toLocaleString('zh-CN')}。校验规则：图片/种族值/背景故事/扩展资料采集自公开资料；炫彩图官方优先、无官方图时站点自动炫彩渲染兜底（标记 official=有官方图）；战力与配队为 AI 补全字段（官方数据存在时优先）。\n\n`;

for (const [key, w] of Object.entries(WORLDS)) {
  const file = path.join(ROOT, 'data', `${key}.json`);
  if (!fs.existsSync(file)) {
    manifest.worlds[key] = { count: 0, coverage: {}, missing: { count: 0, entries: [] } };
    md += `## ${w.name}\n\n- ⏳ 数据管道尚未完成，暂无数据文件。\n\n`;
    continue;
  }
  const entries = JSON.parse(fs.readFileSync(file, 'utf8'));
  // 技能池覆盖（独立技能文件或内联 skills）
  let skillsMap = null;
  const skFile = path.join(ROOT, 'data', 'skills', `${key}.json`);
  if (fs.existsSync(skFile)) skillsMap = JSON.parse(fs.readFileSync(skFile, 'utf8'));
  const skillsOf = e => (e.skills && e.skills.length) ? e.skills : (skillsMap ? (skillsMap[e.id] || []) : []);
  const cov = {};
  for (const f of FIELDS) {
    cov[f] = entries.filter(e => {
      if (!e.coverage) return false;
      if (f === 'stats') return e.coverage.stats || e.sixDimImage || e.power; // 面板完整=数值/雷达图/官方战力任一
      return e.coverage[f];
    }).length;
  }
  cov.skills = entries.filter(e => skillsOf(e).length > 0).length;
  cov.position = entries.filter(e => (e.position || []).length > 0).length;
  const missing = entries.filter(e => {
    const c = e.coverage || {};
    const statsOk = c.stats || e.sixDimImage || e.power;
    return !c.image || !statsOk || !c.lore;
  }).map(e => {
    const c = e.coverage || {};
    const statsOk = c.stats || e.sixDimImage || e.power;
    const miss = [];
    if (!c.image) miss.push('image');
    if (!statsOk) miss.push('stats');
    if (!c.lore) miss.push('lore');
    if (!c.shiny) miss.push('shiny');
    return { id: e.id, no: e.noLabel || e.no, name: e.name, fields: miss };
  });
  manifest.worlds[key] = {
    count: entries.length,
    expected: w.expected || entries.length,
    coverage: cov,
    missing: { count: missing.length, entries: missing.slice(0, 100) },
  };
  md += `## ${w.name}\n\n- 收录条目：**${entries.length}**${w.expected ? ` / 目标 ${w.expected}` : ''}\n`;
  for (const f of FIELDS) md += `  - ${FIELD_LB[f] || f}: ${cov[f]}/${entries.length}\n`;
  md += `- 缺失条目（图片/种族值/故事任一缺失即计入）：${missing.length} 条\n`;
  for (const m of missing.slice(0, 30)) md += `  - #${m.no} ${m.name}（缺 ${m.fields.join('、') || '部分字段'}）\n`;
  md += '\n';
}

// 训练家图鉴统计
const trainersFile = path.join(ROOT, 'data', 'trainers.json');
if (fs.existsSync(trainersFile)) {
  const tr = JSON.parse(fs.readFileSync(trainersFile, 'utf8'));
  manifest.trainers = {
    count: tr.length,
    coverage: {
      image: tr.filter(e => e.image).length,
      team: tr.filter(e => e.team && e.team.length).length,
      personality: tr.filter(e => e.personality).length,
      appearance: tr.filter(e => e.appearance).length,
    },
  };
  md += `## 宝可梦训练家图鉴\n\n- 收录训练家：**${tr.length}** 位\n  - 图片: ${manifest.trainers.coverage.image}/${tr.length}\n  - 队伍: ${manifest.trainers.coverage.team}/${tr.length}\n  - 性格/個性: ${manifest.trainers.coverage.personality}/${tr.length}\n  - 外貌设定: ${manifest.trainers.coverage.appearance}/${tr.length}\n\n`;
}

fs.writeFileSync(path.join(ROOT, 'data', 'manifest.json'), JSON.stringify(manifest));
fs.writeFileSync(path.join(ROOT, '校验报告.md'), md);
console.log('manifest.json + 校验报告.md written');
for (const [k, v] of Object.entries(manifest.worlds)) console.log(` ${k}: ${v.count} entries`);
