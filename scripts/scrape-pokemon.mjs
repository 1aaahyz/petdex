// 宝可梦全量采集（PokéAPI）：species + 默认形态 + 特性 + 进化链
// 支持断点续采：已存在的 data/raw/pokemon/** 文件会跳过
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const RAW = path.join(ROOT, 'data', 'raw', 'pokemon');
for (const d of ['species', 'variety', 'ability', 'evo']) {
  fs.mkdirSync(path.join(RAW, d), { recursive: true });
}

const UA = { 'User-Agent': 'PetDexBuilder/1.0 (personal pokedex project)' };

async function getJson(url) {
  for (let t = 0; t < 4; t++) {
    try {
      const r = await fetch(url, { headers: UA });
      if (r.status === 404) return null;
      if (!r.status || !r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) {
      if (t === 3) { console.error('FAIL', url, e.message); return null; }
      await new Promise(r => setTimeout(r, 600 * (t + 1)));
    }
  }
}

async function pool(items, worker, concurrency = 12) {
  let i = 0, done = 0;
  const tick = () => { if (++done % 100 === 0 || done === items.length) console.log(`  progress ${done}/${items.length}`); };
  const run = async () => { while (i < items.length) { const idx = i++; await worker(items[idx], idx); tick(); } };
  await Promise.all(Array.from({ length: concurrency }, run));
}

const TOTAL = 1025;

// 1) species
const spIds = Array.from({ length: TOTAL }, (_, k) => k + 1)
  .filter(id => !fs.existsSync(path.join(RAW, 'species', `${id}.json`)));
console.log(`species to fetch: ${spIds.length}`);
await pool(spIds, async id => {
  const s = await getJson(`https://pokeapi.co/api/v2/pokemon-species/${id}`);
  if (s) fs.writeFileSync(path.join(RAW, 'species', `${id}.json`), JSON.stringify(s));
});

// 2) default variety (种族值/图片/属性)
const vtIds = Array.from({ length: TOTAL }, (_, k) => k + 1)
  .filter(id => !fs.existsSync(path.join(RAW, 'variety', `${id}.json`)));
console.log(`variety to fetch: ${vtIds.length}`);
await pool(vtIds, async id => {
  const v = await getJson(`https://pokeapi.co/api/v2/pokemon/${id}`);
  if (v) fs.writeFileSync(path.join(RAW, 'variety', `${id}.json`), JSON.stringify(v));
});

// 3) abilities（去重后抓中文名）
const abilityUrls = new Set();
for (const f of fs.readdirSync(path.join(RAW, 'variety'))) {
  const v = JSON.parse(fs.readFileSync(path.join(RAW, 'variety', f), 'utf8'));
  for (const a of v.abilities || []) abilityUrls.add(a.ability.url);
}
const needAb = [...abilityUrls].filter(u => {
  const aid = u.match(/\/(\d+)\/?$/)[1];
  return !fs.existsSync(path.join(RAW, 'ability', `${aid}.json`));
});
console.log(`abilities to fetch: ${needAb.length}`);
await pool(needAb, async url => {
  const a = await getJson(url);
  if (a) {
    const aid = a.id;
    fs.writeFileSync(path.join(RAW, 'ability', `${aid}.json`), JSON.stringify(a));
  }
}, 10);

// 4) evolution chains（去重后抓）
const evoUrls = new Set();
for (const f of fs.readdirSync(path.join(RAW, 'species'))) {
  const s = JSON.parse(fs.readFileSync(path.join(RAW, 'species', f), 'utf8'));
  if (s.evolution_chain?.url) evoUrls.add(s.evolution_chain.url);
}
const needEvo = [...evoUrls].filter(u => {
  const eid = u.match(/\/(\d+)\/?$/)[1];
  return !fs.existsSync(path.join(RAW, 'evo', `${eid}.json`));
});
console.log(`evo chains to fetch: ${needEvo.length}`);
await pool(needEvo, async url => {
  const e = await getJson(url);
  if (e) {
    const eid = e.id;
    fs.writeFileSync(path.join(RAW, 'evo', `${eid}.json`), JSON.stringify(e));
  }
}, 10);

console.log('SCRAPE-POKEMON DONE');
