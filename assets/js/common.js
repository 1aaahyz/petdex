// ============ 万界宠物图鉴 · 公共模块 ============
window.PD = (() => {
  const WORLDS_META = {
    order: ["pokemon", "roco", "aola", "aochi", "digimon", "guoman"],
    worlds: {
      pokemon: {
        key: "pokemon", name: "宝可梦", emoji: "🔴", en: "Pokémon",
        tagline: "全国图鉴 · 至最新世代全量",
        desc: "收录宝可梦全国图鉴全部宝可梦（第一世代至最新世代），含官方种族值、闪光形态、官方图鉴描述。",
        theme: { acc: "#ff4d5e", acc2: "#ffb84d" },
        expected: 1025, statName: "种族值", statLabels: ["HP", "攻击", "防御", "特攻", "特防", "速度"],
        powerLabel: null, platform: false, detail: "stats",
      },
      roco: {
        key: "roco", name: "洛克王国", emoji: "🔵", en: "Roco Kingdom",
        tagline: "页游 + 手游全宠物 · 平台标注",
        desc: "收录洛克王国页游全部宠物与《洛克王国：世界》手游宠物，逐条标注「手游已上线 / 仅页游」。种族值面板按页游口径（精力/防御/魔抗）统一显示，手游条目的「生命/物防/魔防」为同语义面板。",
        theme: { acc: "#2cc9ff", acc2: "#43ffb0" },
        expected: 1974, statName: "种族值", statLabels: ["精力", "攻击", "防御", "魔攻", "魔抗", "速度"],
        powerLabel: "战力(换算)", platform: true, detail: "stats",
      },
      aola: {
        key: "aola", name: "奥拉星", emoji: "🟣", en: "Aola Star",
        tagline: "光启亚比 · 更新至最新",
        desc: "仅收录奥拉星「光启」版本亚比并更新至最新，含光启面板、战力与亚比故事。",
        theme: { acc: "#9d6bff", acc2: "#ffcf4d" },
        expected: 992, statName: "光启面板", statLabels: ["体力", "攻击", "防御", "特攻", "特防", "速度"],
        powerLabel: "战力", platform: false, detail: "stats",
      },
      aochi: {
        key: "aochi", name: "奥奇传说", emoji: "🟠", en: "Ouchi Legend",
        tagline: "灵初+神运 · 现行版本全收录",
        desc: "收录奥奇传说现行版本（灵初+神运时代）全部精灵，含官方极限战斗力、技能表、精灵传记与皮肤图。",
        theme: { acc: "#ff8a3d", acc2: "#3dc8ff" },
        expected: 344, statName: "战斗面板", statLabels: ["生命", "物攻", "物防", "超攻", "超防", "速度"],
        powerLabel: "战力", platform: false, detail: "stats",
      },
      digimon: {
        key: "digimon", name: "数码宝贝", emoji: "🔷", en: "Digimon",
        tagline: "全系列数码兽图鉴",
        desc: "收录数码宝贝全系列数码兽，含等级（幼年期~究极体）、属性种（疫苗/数据/自由/病毒）、类型、必杀技与进化链。",
        theme: { acc: "#5b8cff", acc2: "#9be8ff" },
        expected: 1100, statName: null, statLabels: [],
        genLabel: "等级",
        powerLabel: null, platform: false, detail: "attrs",
      },
      guoman: {
        key: "guoman", name: "国漫宠兽", emoji: "🐉", en: "CN-Animation Beasts",
        tagline: "国产动画 · 魂兽/魔兽/异兽图鉴",
        desc: "收录国产动画中的魂兽、魔兽、异兽与伙伴兽（斗罗大陆系列魂兽全量收录，含修为年份与登场信息），按出自作品分类。",
        theme: { acc: "#1fb6a6", acc2: "#ffd166" },
        expected: 400, statName: null, statLabels: [],
        genLabel: "出自作品",
        powerLabel: null, platform: false, detail: "attrs",
      },
    },
  };

  const POKEMON_TYPE_COLORS = {
    "一般": "#A8A77A", "火": "#EE8130", "水": "#6390F5", "电": "#F7D02C", "草": "#7AC74C",
    "冰": "#96D9D6", "格斗": "#C22E28", "毒": "#A33EA1", "地面": "#E2BF65", "飞行": "#A98FF3",
    "超能力": "#F95587", "虫": "#A6B91A", "岩石": "#B6A136", "幽灵": "#735797", "龙": "#6F35FC",
    "恶": "#705746", "钢": "#B7B7CE", "妖精": "#D685AD", "星晶": "#4cc9f0", "未知": "#68A090",
  };
  const PALETTE = ["#ff9a5c", "#58a8ff", "#63d89e", "#ffcf4d", "#c48ae0", "#9db4ff", "#ff8fb0", "#7a6bff", "#3ec8d8", "#5fe6c0", "#ffa03d", "#a97dff", "#e8c27a", "#8ad8d8", "#e37a7a", "#9aa8e0"];
  let paletteIdx = 0;
  const dynTypeColors = {};

  const state = { manifest: null };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function w(key) { return WORLDS_META.worlds[key]; }
  function currentWorld() { return new URLSearchParams(location.search).get("w"); }

  function applyTheme(key) {
    const m = w(key);
    if (!m) return;
    document.body.dataset.world = key;
    document.documentElement.style.setProperty("--acc", m.theme.acc);
    document.documentElement.style.setProperty("--acc2", m.theme.acc2);
  }

  async function loadManifest() {
    if (state.manifest) return state.manifest;
    try {
      const r = await fetch("data/manifest.json", { cache: "no-cache" });
      if (r.ok) state.manifest = await r.json();
    } catch (e) { /* manifest 可缺失 */ }
    return state.manifest;
  }

  async function loadWorldData(key) {
    const r = await fetch(`data/${key}.json`, { cache: "no-cache" });
    if (!r.ok) throw new Error(`数据文件 data/${key}.json 未生成（HTTP ${r.status}）`);
    return r.json();
  }

  function typeColor(worldKey, type) {
    if (worldKey === "pokemon") return POKEMON_TYPE_COLORS[type] || "#68A090";
    const k = worldKey + ":" + type;
    if (!dynTypeColors[k]) {
      dynTypeColors[k] = PALETTE[paletteIdx++ % PALETTE.length];
      paletteIdx = paletteIdx % PALETTE.length;
    }
    return dynTypeColors[k];
  }

  function typeBadge(worldKey, type) {
    const c = typeColor(worldKey, type);
    return `<span class="badge-type" style="background:${c}">${esc(type)}</span>`;
  }

  function placeholderSVG(types) {
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#eef4ff"/><stop offset="100%" stop-color="#d9e8ff"/></linearGradient></defs><rect width="240" height="240" fill="url(#g)"/><ellipse cx="60" cy="70" rx="46" ry="16" fill="#ffffff" opacity=".9"/><ellipse cx="170" cy="60" rx="38" ry="13" fill="#ffffff" opacity=".8"/><ellipse cx="120" cy="190" rx="55" ry="18" fill="#ffffff" opacity=".75"/><text x="120" y="112" text-anchor="middle" font-size="64" opacity=".8">🐾</text><text x="120" y="152" text-anchor="middle" font-size="19" fill="#7a96c8" font-family="sans-serif">图片待收录</text></svg>`
    );
  }

  // 定位徽章：金 gradient = 稀缺定位（传说/幻兽/准传说/首领/星环使）
  const PREMIUM_POS = ["传说", "幻兽", "准传说", "首领", "星环使"];
  function positionBadge(pos) {
    if (!pos || !pos.length) return "";
    const p0 = pos[0];
    const premium = PREMIUM_POS.includes(p0);
    return `<span class="posbadge ${premium ? "gold" : ""}" title="${esc(pos.join(" / "))}">${esc(p0)}</span>`;
  }

  // 卡片：entry 需有 id/world/no/name/image/types(/total/power/platform/shiny)
  function cardHTML(worldKey, e) {
    const m = w(worldKey);
    const total = e.stats && e.stats.total;
    const powerTxt = m.powerLabel && e.power ? `战力 <b>${e.power}</b>` : (total ? `总和 <b>${total}</b>` : "");
    const plat = m.platform && e.platform
      ? (e.platform === "手游已上线" ? `<span class="platflag mob">手游</span>` : `<span class="platflag web">页游</span>`)
      : "";
    const shinyDot = e.shiny ? `<span class="shinydot" title="收录官方炫彩/闪光图">✨</span>` : "";
    const posB = positionBadge(e.position);
    return `<a class="pcard" href="detail.html?w=${worldKey}&id=${encodeURIComponent(e.id)}" data-id="${esc(e.id)}">
      <div class="imgbox"><img loading="lazy" referrerpolicy="no-referrer" src="${esc(e.icon || e.image || placeholderSVG(e.types))}" alt="${esc(e.name)}"
        onerror="this.onerror=null;this.src=PD.placeholderSVG()">${shinyDot}${plat}</div>
      <span class="no">${esc(e.noLabel || e.no || "")}</span>
      <div class="name">${esc(e.name)}</div>
      <div class="trow">${posB}${(e.types || []).slice(0, 3).map(t => typeBadge(worldKey, t)).join("")}</div>
      <div class="pnum">${powerTxt}</div>
    </a>`;
  }

  function detailLink(worldKey, id) {
    return `detail.html?w=${worldKey}&id=${encodeURIComponent(id)}`;
  }

  function topbarHTML(activeKey) {
    const pills = WORLDS_META.order.map(k => {
      const m = w(k);
      return `<a class="wpill ${k === activeKey ? "active" : ""}" href="world.html?w=${k}">${m.emoji} ${m.name}</a>`;
    }).join("");
    return `<div class="topbar"><div class="wrap topbar-in">
      <a class="logo" href="index.html"><span class="paw">🐾</span><b>万界宠物图鉴</b></a>
      <div class="spacer"></div>
      <nav class="world-pills">${pills}<a class="wpill wpill-trainer ${activeKey === 'trainers' ? 'active' : ''}" href="trainers.html">🎖 训练家</a><a class="wpill wpill-gacha ${activeKey === 'gacha' ? 'active' : ''}" href="gacha/index.html" style="background:linear-gradient(120deg,#ffbe2e,#ff7ae6);border-color:transparent;color:#2a1220">🎴 拆卡</a></nav>
    </div></div>`;
  }

  function footerHTML() {
    return `<footer><div class="wrap">
      万界宠物图鉴 · 纯展示性静态图鉴站，无账号系统。数据来自公开资料整理（PokéAPI、各游戏公开 Wiki），部分缺失内容由规则模型推导补全，页面均标注「AI整理，仅供参考」。
      · <a href="stats.html">图鉴完成度统计</a>
    </div></footer>`;
  }

  return {
    WORLDS_META, w, esc, currentWorld, applyTheme, loadManifest, loadWorldData,
    typeColor, typeBadge, cardHTML, detailLink, topbarHTML, footerHTML, placeholderSVG, positionBadge,
  };
})();
