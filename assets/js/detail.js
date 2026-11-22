// ============ 详情页逻辑 ============
(async () => {
  const PD = window.PD;
  const params = new URLSearchParams(location.search);
  const worldKey = params.get('w');
  const entryId = params.get('id');
  const meta = PD.w(worldKey);
  if (!meta || !entryId) { location.href = 'index.html'; return; }
  PD.applyTheme(worldKey);

  document.getElementById('topbar').outerHTML = PD.topbarHTML(worldKey);
  document.getElementById('pagefoot').outerHTML = PD.footerHTML();

  const root = document.getElementById('detailRoot');
  root.innerHTML = '<div class="skeleton" style="height:420px"></div>';

  const all = await PD.loadWorldData(worldKey);
  const idx = all.findIndex(e => e.id === entryId);
  if (idx < 0) { root.innerHTML = '<div class="empty-tip">未找到该条目</div>'; return; }
  const e = all[idx];

  document.title = `${e.name} · ${meta.name}图鉴`;

  // 技能池懒加载（宝可梦/洛克/奥拉星技能池在独立文件中，列表页不加载）
  const SKILL_FILES = { pokemon: 'data/skills/pokemon.json', roco: 'data/skills/roco.json', aola: 'data/skills/aola.json' };
  if ((!e.skills || !e.skills.length) && SKILL_FILES[worldKey]) {
    try {
      const r = await fetch(SKILL_FILES[worldKey], { cache: 'no-cache' });
      if (r.ok) {
        const map = await r.json();
        e.skills = map[e.id] || [];
        // 宝可梦/洛克技能池来源于官方数据
        if (e.skills.length && e.loreSource) e.skillsOfficial = worldKey === 'pokemon' ? 'official' : 'official';
      }
    } catch { /* 技能池文件可缺失 */ }
  }

  const aiBadge = src => src === 'ai' ? `<span class="meta-chip ai">AI整理 · 仅供参考</span>` : `<span class="meta-chip plain">官方资料</span>`;
  const statLabels = meta.statLabels;
  const powerHtml = meta.powerLabel
    ? `<div class="panel"><h3><span class="hico">⚡</span>${meta.powerLabel}</h3>
        <div class="powerbig"><b>${e.power != null ? e.power : '—'}</b>
        <span>${e.powerSource === 'derived' ? '由种族值/面板换算（AI整理，仅供参考）' : e.powerSource === 'official' ? '官方战力值' : '该游戏暂无战力数据'}</span></div></div>`
    : '';

  // 种族值面板（奥奇等无数值面板的世界：显示官方定性雷达图；数码宝贝等无面板世界：隐藏）
  const hasNumStats = Array.isArray(e.stats) && e.stats.length === 6 && e.stats.some(v => v > 0);
  const statBars = hasNumStats ? statLabels.map((lb, i) => `
    <div class="statline"><span class="lb">${PD.esc(lb)}</span>
      <span class="bar"><i style="width:${Math.min(100, (e.stats?.[i] || 0) / 2.55)}%"></i></span>
      <span class="vl">${e.stats?.[i] ?? '—'}</span></div>`).join('')
    : (e.sixDimImage
      ? `<div style="text-align:center"><img referrerpolicy="no-referrer" src="${PD.esc(e.sixDimImage)}" alt="六维能力图"
           style="max-width:100%;max-height:300px;border-radius:12px;background:rgba(148,163,184,.06)"
           onerror="this.style.display='none'">
         <div style="font-size:12px;color:var(--tx3);margin-top:6px">官方社区定性六维雷达图（攻击/防守/辅助/实战稳定性/搭配广泛度/限制能力）</div></div>`
      : `<div style="color:var(--tx3);font-size:13px">该游戏未公开数值面板，战力见下方。</div>`);
  const totalLine = hasNumStats
    ? `<div class="total-line"><span>六维总和</span><b>${e.total ?? '—'}</b></div>`
    : (meta.powerLabel && e.power ? '' : '');

  // 进化链（支持 字符串 或 {name, note, dir} 对象；dir 有值时按 进化前→本体→进化后 排序）
  let evoHtml = '';
  if (e.evolution && e.evolution.length > 1) {
    let items = e.evolution;
    if (items.some(it => typeof it === 'object' && it?.dir)) {
      const rank = it => (it.dir === 'before' ? -1 : it.dir === 'after' ? 1 : 0);
      items = [...items].sort((a, b) => rank(a) - rank(b));
    }
    const nodes = items.map(item => {
      const name = typeof item === 'string' ? item : (item?.name || '');
      const note = typeof item === 'object' && item?.note ? item.note : '';
      if (!name) return '';
      const hit = all.find(x => x.name === name);
      const img = hit ? `<img loading="lazy" referrerpolicy="no-referrer" src="${PD.esc(hit.icon || hit.image)}" onerror="this.style.visibility='hidden'">` : `<div style="font-size:34px">🥚</div>`;
      const arrow = typeof item === 'object' && item?.dir === 'before' ? '← ' : '';
      const arrowAfter = !(typeof item === 'object' && item?.dir === 'before') ? '' : '';
      const inner = hit
        ? `<a href="${PD.detailLink(worldKey, hit.id)}" style="display:flex;flex-direction:column;align-items:center;gap:6px">${img}<span class="en">${arrow}${PD.esc(name)}</span>${note ? `<span style="font-size:11px;color:var(--tx3)">${PD.esc(note)}</span>` : ''}</a>`
        : `${img}<span class="en">${PD.esc(name)}</span>${note ? `<span style="font-size:11px;color:var(--tx3)">${PD.esc(note)}</span>` : ''}`;
      return `<div class="evo-node">${inner}</div>${arrowAfter}`;
    }).filter(Boolean).join('<span class="evo-arrow">➜</span>');
    evoHtml = `<div class="panel"><h3><span class="hico">🧬</span>进化 / 形态链${items.some(it => typeof it === 'object' && it?.dir) ? '<span class="meta-chip plain">← 进化前 · ➜ 进化后</span>' : ''}</h3><div class="evo-row">${nodes}</div></div>`;
  }

  const obtainHtml = e.obtain
    ? `<div class="panel"><h3><span class="hico">🎁</span>获取方式</h3><div class="lore-text">${PD.esc(e.obtain)}</div></div>`
    : '';
  const abilityHtml = e.abilityDetails && e.abilityDetails.length
    ? `<div class="panel"><h3><span class="hico">🎯</span>特性详解（${e.abilityDetails.length} 个）<span class="meta-chip plain">官方资料</span></h3>
        <div class="skill-list">${e.abilityDetails.map(a => `
          <div class="skill-row"><b>${PD.esc(a.name)}</b>
            ${a.hidden ? `<span class="sk-pp">隐藏特性</span>` : ''}
            <div class="sk-desc">${PD.esc(a.desc || '官方图鉴未收录该特性的详细效果描述。')}</div>
          </div>`).join('')}</div></div>`
    : (e.abilities && e.abilities.length
      ? `<div class="panel"><h3><span class="hico">🎯</span>特性</h3><div class="lore-text">${PD.esc(e.abilities.join(' / '))}</div></div>`
      : '');

  const skillsHtml = e.skills && e.skills.length
    ? `<div class="panel"><h3><span class="hico">⚔️</span>技能池（${e.skills.length} 个）<span class="meta-chip plain">官方数据</span></h3>
        <div class="skill-list">${e.skills.map(s => `
          <div class="skill-row"><b>${PD.esc(s.name)}</b>
            ${s.attr ? `<span class="badge-type" style="background:${PD.typeColor(worldKey, s.attr)}">${PD.esc(s.attr)}</span>` : ''}
            ${s.cls ? `<span class="sk-dmg">${PD.esc(s.cls)}</span>` : ''}
            ${s.damage ? `<span class="sk-dmg">威力 ${s.damage}</span>` : ''}
            ${s.pp ? `<span class="sk-pp">PP ${s.pp}</span>` : ''}
            ${s.acc ? `<span class="sk-pp">命中 ${s.acc}</span>` : ''}
            ${s.energy != null && s.energy !== '' ? `<span class="sk-pp">能耗 ${s.energy}</span>` : ''}
            ${s.src ? `<span class="sk-pp">📖 ${PD.esc(s.src)}${s.level != null ? ` · ${s.level}级` : ''}</span>` : ''}
            <div class="sk-desc">${PD.esc(s.desc || '')}</div>
          </div>`).join('')}</div></div>`
    : '';

  root.innerHTML = `
    <div class="crumb"><a href="index.html">🏠 首页</a> ／ <a href="world.html?w=${worldKey}">${meta.name}图鉴</a> ／ ${PD.esc(e.name)}</div>
    <div class="detail-hero">
      <div class="stage" id="stage">
        <img class="mainimg" id="mainimg" referrerpolicy="no-referrer" src="${PD.esc(e.image || PD.placeholderSVG())}"
          onerror="this.onerror=null;this.src=PD.placeholderSVG()" alt="${PD.esc(e.name)}">
        <div class="holo-sheen"></div>
        <div class="imgtoggle" id="imgtoggle">
          <button class="on" data-mode="normal">普通</button>
          <button data-mode="holo">✨ 炫彩</button>
        </div>
      </div>
      <div class="dinfo">
        <div class="dtitle-row">
          <h1>${PD.esc(e.name)}</h1>
          <span class="dno">${PD.esc(e.noLabel || e.no || '')}</span>
          ${e.rare ? '<span class="meta-chip" style="background:linear-gradient(120deg,#f59e0b,#ef4444)">传说 / 幻兽</span>' : ''}
        </div>
        <div class="dmeta-row">
          ${(e.position || []).map(p => `<span class="meta-chip ${['传说','幻兽','准传说','首领','星环使'].includes(p) ? '' : 'plain'}" ${['传说','幻兽','准传说','首领','星环使'].includes(p) ? 'style="background:linear-gradient(120deg,#f59e0b,#ffd166);color:#3b2205"' : ''}>🎖 ${PD.esc(p)}</span>`).join('')}
          ${(e.types || []).map(t => `<span class="meta-chip" style="background:${PD.typeColor(worldKey, t)}">${PD.esc(t)}</span>`).join('')}
          ${e.gen ? `<span class="meta-chip plain">${PD.esc(e.gen)}</span>` : ''}
          ${meta.platform && e.platform ? `<span class="meta-chip ${e.platform === '手游已上线' ? '' : 'plain'}" ${e.platform === '手游已上线' ? 'style="background:linear-gradient(120deg,#23c55e,#43ffb0)"' : ''}>${e.platform === '手游已上线' ? '📱 手游已上线' : '💻 仅页游'}</span>` : ''}
          ${e.genus ? `<span class="meta-chip plain">${PD.esc(e.genus)}</span>` : ''}
          ${e.aliases && e.aliases.length ? `<span class="meta-chip plain">${PD.esc(e.aliases.join(' / '))}</span>` : ''}
          ${aiBadge(e.loreSource)}
        </div>
        ${e.abilities && e.abilities.length ? `<div class="dmeta-row"><span class="meta-chip plain">🎯 特性：${PD.esc(e.abilities.join(' / '))}</span></div>` : ''}
        ${meta.statName ? `<div class="panel">
          <h3><span class="hico">📊</span>${meta.statName}</h3>
          <div class="stats-flex">
            ${hasNumStats ? '<canvas id="radar" width="440" height="440"></canvas>' : '<div></div>'}
            <div>
              ${statBars}
              ${totalLine}
            </div>
          </div>
        </div>` : ''}
        ${powerHtml}
      </div>
    </div>

    <div style="display:flex;flex-direction:column;gap:16px;margin-top:22px">
      <div class="panel"><h3><span class="hico">📖</span>背景故事 ${aiBadge(e.loreSource)}</h3>
        <div class="lore-text">${e.lore ? PD.esc(e.lore) : '—'}</div></div>

      <div class="panel"><h3><span class="hico">🤝</span>配队信息 ${aiBadge(e.teamSource)}</h3>
        <div class="team-flex">
          <div class="team-cell"><div class="tcl">推荐定位</div><div class="tcv"><span class="rolebadge">${PD.esc(e.team?.role || '—')}</span></div></div>
          <div class="team-cell" style="grid-column: span 2"><div class="tcl">使用建议</div><div class="tcv">${PD.esc(e.team?.tips || '—')}</div></div>
          <div class="team-cell"><div class="tcl">推荐队友（属性向）</div><div class="tcv">${(e.team?.partners || []).map(p => PD.typeBadge(worldKey, p)).join(' ') || '—'}</div></div>
          <div class="team-cell"><div class="tcl">需警惕的克制属性</div><div class="tcv">${(e.team?.watch || []).map(p => PD.typeBadge(worldKey, p)).join(' ') || '—'}</div></div>
        </div></div>

      ${evoHtml}
      ${obtainHtml}
      ${abilityHtml}
      ${skillsHtml}

      <div class="panel"><h3><span class="hico">🌍</span>所属世界 · ${meta.name}</h3>
        <div class="lore-text">${PD.esc(meta.desc)}</div></div>

      <div class="panel"><h3><span class="hico">🔗</span>相关扩展资料</h3>
        <div class="ext-links">${(e.ext || []).map(l => `<a href="${PD.esc(l.url)}" target="_blank" rel="noopener">${PD.esc(l.label)} ↗</a>`).join('') || '<span style="color:var(--tx3)">暂无</span>'}</div></div>
    </div>

    <div class="pn-nav">
      ${idx > 0 ? `<a href="${PD.detailLink(worldKey, all[idx - 1].id)}">← 上一只<b>${PD.esc(all[idx - 1].name)} ${PD.esc(all[idx - 1].noLabel || '')}</b></a>` : '<a style="visibility:hidden">占位</a>'}
      ${idx < all.length - 1 ? `<a class="next" href="${PD.detailLink(worldKey, all[idx + 1].id)}">下一只 →<b>${PD.esc(all[idx + 1].name)} ${PD.esc(all[idx + 1].noLabel || '')}</b></a>` : '<a style="visibility:hidden">占位</a>'}
    </div>`;

  // 图片切换：官方闪光图优先；无官方图则用 CSS 炫彩滤镜兜底
  const stage = document.getElementById('stage');
  const img = document.getElementById('mainimg');
  document.getElementById('imgtoggle').addEventListener('click', ev => {
    const btn = ev.target.closest('button'); if (!btn) return;
    document.querySelectorAll('#imgtoggle button').forEach(b => b.classList.toggle('on', b === btn));
    if (btn.dataset.mode === 'holo') {
      if (e.shiny) { img.src = e.shiny; stage.classList.remove('holo-on'); }
      else { img.src = e.image || PD.placeholderSVG(); stage.classList.add('holo-on'); img.classList.add('holo'); }
    } else {
      img.src = e.image || PD.placeholderSVG(); stage.classList.remove('holo-on'); img.classList.remove('holo');
    }
  });

  // 雷达图
  const canvas = document.getElementById('radar');
  if (e.stats && e.stats.length === 6) {
    const ctx = canvas.getContext('2d');
    const W = 440, cx = W / 2, cy = W / 2, R = 150;
    const maxV = Math.max(180, ...e.stats) * 1.15;
    const acc = getComputedStyle(document.documentElement).getPropertyValue('--acc').trim() || '#ff4d5e';
    const acc2 = getComputedStyle(document.documentElement).getPropertyValue('--acc2').trim() || '#ffb84d';
    ctx.scale(1, 1);
    const pt = (i, r) => {
      const a = -Math.PI / 2 + i * Math.PI / 3;
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    };
    // 网格
    ctx.strokeStyle = 'rgba(122,150,210,.30)'; ctx.fillStyle = 'rgba(122,150,210,.08)';
    for (let ring = 1; ring <= 4; ring++) {
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) { const [x, y] = pt(i % 6, R * ring / 4); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      if (ring === 4) ctx.fill();
      ctx.stroke();
    }
    for (let i = 0; i < 6; i++) { const [x, y] = pt(i, R); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.stroke(); }
    // 数据面
    const grad = ctx.createLinearGradient(0, 0, W, W);
    grad.addColorStop(0, acc + 'cc'); grad.addColorStop(1, acc2 + 'dd');
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) { const [x, y] = pt(i % 6, R * (e.stats[i % 6] / maxV)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.fillStyle = grad; ctx.fill();
    ctx.strokeStyle = acc2; ctx.lineWidth = 2.5; ctx.stroke();
    // 顶点与标签
    ctx.font = '600 20px sans-serif'; ctx.fillStyle = '#1c2b4a'; ctx.textAlign = 'center';
    const LB = statLabels;
    for (let i = 0; i < 6; i++) {
      const [x, y] = pt(i, R + 26);
      ctx.fillText(LB[i], x, y + 6);
      const [vx, vy] = pt(i, R * (e.stats[i] / maxV));
      ctx.beginPath(); ctx.arc(vx, vy, 4, 0, 7); ctx.fillStyle = acc2; ctx.fill();
    }
  }
})();
