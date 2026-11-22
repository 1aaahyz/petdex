// 宝可梦技能池：从已抓 variety JSON 收集全部招式引用 → 批量抓招式详情（中文名/属性/威力/PP/命中/分类/学习方式）
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const RAW = path.join(ROOT, 'data', 'raw', 'pokemon');
const MOVE_DIR = path.join(RAW, 'move');
fs.mkdirSync(MOVE_DIR, { recursive: true });

const UA = { 'User-Agent': 'PetDexBuilder/1.0 (personal pokedex project)' };
async function getJson(url) {
  for (let t = 0; t < 4; t++) {
    try {
      const r = await fetch(url, { headers: UA });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) {
      if (t === 3) { console.error('FAIL', url, e.message); return null; }
      await new Promise(r => setTimeout(r, 600 * (t + 1)));
    }
  }
}

// 1) 收集全部招式 URL 与每只宝可梦的招式学习方式
const moveUrls = new Set();
const learn = {}; // pokemonId -> [{url, methods:[{m,lv}]}]
const files = fs.readdirSync(path.join(RAW, 'variety'));
console.log('variety files:', files.length);
for (const f of files) {
  const id = f.replace('.json', '');
  const v = JSON.parse(fs.readFileSync(path.join(RAW, 'variety', f), 'utf8'));
  learn[id] = [];
  for (const mv of v.moves || []) {
    moveUrls.add(mv.move.url);
    const methods = [];
    for (const d of mv.version_group_details || []) {
      const m = d.move_learn_method.name;
      const lv = m === 'level-up' ? d.level_learned_at : null;
      methods.push({ m, lv });
    }
    // 归纳：升级取最低等级；其他去重
    const lvUps = methods.filter(x => x.m === 'level-up' && x.lv > 0).map(x => x.lv);
    const others = [...new Set(methods.filter(x => x.m !== 'level-up').map(x => x.m))];
    const entry = { m: others };
    if (lvUps.length) entry.lv = Math.min(...lvUps);
    learn[id].push({ url: mv.move.url, ...entry });
  }
}
console.log('unique moves:', moveUrls.size);

// 2) 抓全部招式详情（断点续采）
const todo = [...moveUrls].filter(u => {
  const mid = u.match(/\/(\d+)\/?$/)[1];
  return !fs.existsSync(path.join(MOVE_DIR, `${mid}.json`));
});
console.log('moves to fetch:', todo.length);
let i = 0, done = 0;
const run = async () => {
  while (i < todo.length) {
    const url = todo[i++];
    const mv = await getJson(url);
    if (mv) fs.writeFileSync(path.join(MOVE_DIR, `${mv.id}.json`), JSON.stringify(mv));
    done++;
    if (done % 100 === 0) console.log(`moves ${done}/${todo.length}`);
  }
};
await Promise.all(Array.from({ length: 10 }, run));

// 3) 保存学习方式映射（每只宝可梦 → 招式引用）
fs.writeFileSync(path.join(RAW, 'learnsets.json'), JSON.stringify(learn));
console.log('POKEMON MOVES DONE');
