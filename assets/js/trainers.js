// ============ 宝可梦训练家图鉴（列表 + 详情） ============
(async () => {
  const PD = window.PD;
  PD.applyTheme('pokemon');
  document.getElementById('topbar').outerHTML = PD.topbarHTML('trainers');
  document.getElementById('pagefoot').outerHTML = PD.footerHTML();

  const params = new URLSearchParams(location.search);
  const tid = params.get('t');

  let all = [];
  try {
    const r = await fetch('data/trainers.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error();
    all = await r.json();
  } catch {
    document.getElementById('grid').innerHTML = '<div class="empty-tip">训练家数据尚未收录</div>';
    return;
  }

  // 宝可梦索引（队伍缩略图与跳转用）
  const pkm = await PD.loadWorldData('pokemon').catch(() => []);
  const pkmByName = new Map(pkm.map(e => [e.name, e]));
  const pkmImg = name => {
    const hit = pkmByName.get(name);
    return hit ? PD.esc(hit.icon || hit.image || '') : '';
  };

  const ROLE_ORDER = ['道馆馆主', '道馆主', '天王', '冠军', '博士', '劲敌', '反派头目', '岛屿之王', '船长', '其他'];
  const REGION_ORDER = ['关都', '城都', '丰缘', '神奥', '合众', '卡洛斯', '阿罗拉', '伽勒尔', '帕底亚', '其他'];
  const roleArr = e => Array.isArray(e.role) ? e.role : (e.role ? [e.role] : []);
  const uniqSorted = (arr, order) => {
    const set = [...new Set(arr.filter(Boolean))];
    return set.sort((a, b) => {
      const ia = order.findIndex(o => a.includes(o)), ib = order.findIndex(o => b.includes(o));
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b, 'zh');
    });
  };

  // ---------- 详情视图 ----------
  if (tid) {
    const e = all.find(x => x.id === tid);
    document.getElementById('listHead').style.display = 'none';
    document.getElementById('filterbar').style.display = 'none';
    document.getElementById('grid').style.display = 'none';
    const root = document.getElementById('trainerDetail');
    root.style.display = 'block';
    if (!e) { root.innerHTML = '<div class="empty-tip">未找到该训练家</div>'; return; }
    document.title = `${e.name} · 训练家图鉴`;

    const teamHtml = (e.team || []).map(t => {
      const img = pkmImg(t.name);
      const hit = pkmByName.get(t.name);
      const inner = hit
        ? `<a href="${PD.detailLink('pokemon', hit.id)}" style="display:flex;flex-direction:column;align-items:center;gap:6px">
            <img loading="lazy" referrerpolicy="no-referrer" src="${img}" onerror="this.style.visibility='hidden'">
            <span class="en">${PD.esc(t.name)}${t.level ? `<i style="font-style:normal;font-size:11px;color:var(--tx3)"> Lv.${t.level}</i>` : ''}</span>
          </a>`
        : `<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><div style="font-size:34px">🐾</div><span class="en">${PD.esc(t.name)}</span></div>`;
      return `<div class="evo-node">${inner}</div>`;
    }).join('<span class="evo-arrow">·</span>') || '<span style="color:var(--tx3)">资料整理中</span>';

    root.innerHTML = `
      <div class="crumb"><a href="trainers.html">🎖 训练家图鉴</a> ／ ${PD.esc(e.name)}</div>
      <div class="detail-hero">
        <div class="stage"><img class="mainimg" referrerpolicy="no-referrer" src="${PD.esc(e.image || '')}"
          onerror="this.onerror=null;this.src=PD.placeholderSVG()" alt="${PD.esc(e.name)}"></div>
        <div class="dinfo">
          <div class="dtitle-row"><h1>${PD.esc(e.name)}</h1></div>
          <div class="dmeta-row">
            ${e.region ? `<span class="meta-chip plain">🌍 ${PD.esc(e.region)}地区</span>` : ''}
            ${roleArr(e).map(r => `<span class="meta-chip" style="background:linear-gradient(120deg,#f59e0b,#ffd166);color:#3b2205">🎖 ${PD.esc(r)}</span>`).join('')}
            ${(e.aliases || []).length ? `<span class="meta-chip plain">${PD.esc(e.aliases.join(' / '))}</span>` : ''}
          </div>
          ${e.appearance ? `<div class="panel"><h3><span class="hico">👤</span>外貌特征</h3><div class="lore-text">${PD.esc(e.appearance)}</div></div>` : ''}
          ${e.personality ? `<div class="panel"><h3><span class="hico">🎭</span>性格与背景</h3><div class="lore-text">${PD.esc(e.personality)}</div></div>` : ''}
          <div class="panel"><h3><span class="hico">🐾</span>使用的宝可梦（${(e.team || []).length} 只）</h3>
            <div class="evo-row">${teamHtml}</div></div>
          <div class="panel"><h3><span class="hico">🔗</span>相关扩展资料</h3>
            <div class="ext-links">${(e.ext || []).map(l => `<a href="${PD.esc(l.url)}" target="_blank" rel="noopener">${PD.esc(l.label)} ↗</a>`).join('') || '<span style="color:var(--tx3)">暂无</span>'}</div></div>
        </div>
      </div>
      <div class="pn-nav"><a href="trainers.html">← 返回训练家列表</a><a style="visibility:hidden">占位</a></div>`;
    return;
  }

  // ---------- 列表视图 ----------
  const gridEl = document.getElementById('grid');
  const countEl = document.getElementById('count');
  const qEl = document.getElementById('q');
  const fRegion = document.getElementById('fregion');
  const fRole = document.getElementById('frole');
  gridEl.innerHTML = Array.from({ length: 12 }, () => '<div class="skeleton"></div>').join('');

  const regions = uniqSorted(all.map(e => e.region), REGION_ORDER);
  const roles = uniqSorted(all.flatMap(e => roleArr(e)), ROLE_ORDER);
  fRegion.innerHTML = `<span class="rowlabel">地区</span>` + regions.map(r => `<span class="chip" data-r="${PD.esc(r)}">${PD.esc(r)}</span>`).join('') + `<span class="chip-clear" id="clrR">清空</span>`;
  fRole.innerHTML = `<span class="rowlabel">身份</span>` + roles.map(r => `<span class="chip" data-o="${PD.esc(r)}">${PD.esc(r)}</span>`).join('') + `<span class="chip-clear" id="clrO">清空</span>`;

  const state = { q: '', region: new Set(), role: new Set() };
  let shown = [];

  function apply() {
    const q = state.q.trim().toLowerCase();
    shown = all.filter(e => {
      if (state.region.size && !state.region.has(e.region)) return false;
      if (state.role.size && !roleArr(e).some(r => state.role.has(r))) return false;
      if (q) {
        const hay = [e.name, e.region, roleArr(e).join(' '), ...(e.aliases || []), (e.team || []).map(t => t.name).join(' ')].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    countEl.innerHTML = `共 <b>${shown.length}</b> / ${all.length} 位`;
    renderReset();
  }

  const CHUNK = 60;
  let cursor = 0;
  function renderReset() {
    gridEl.innerHTML = '';
    cursor = 0;
    renderNext();
    if (!shown.length) gridEl.innerHTML = '<div class="empty-tip">没有符合条件的训练家～</div>';
  }
  function renderNext() {
    if (cursor >= shown.length) return;
    const frag = document.createElement('div');
    frag.innerHTML = shown.slice(cursor, cursor + CHUNK).map(e => {
      const first3 = (e.team || []).slice(0, 3);
      return `<a class="pcard" href="trainers.html?t=${encodeURIComponent(e.id)}">
        <div class="imgbox"><img loading="lazy" referrerpolicy="no-referrer" src="${PD.esc(e.image || '')}" alt="${PD.esc(e.name)}"
          onerror="this.onerror=null;this.src=PD.placeholderSVG()"></div>
        <div class="name">${PD.esc(e.name)}</div>
        <div class="trow">${e.region ? `<span class="badge-type" style="background:#5b8cff">${PD.esc(e.region)}</span>` : ''}${roleArr(e).map(r => `<span class="posbadge ${/冠军|天王|博士/.test(r || '') ? 'gold' : ''}">${PD.esc(r)}</span>`).join('')}</div>
        <div class="pnum">${first3.length ? `队伍 ${first3.map(t => PD.esc(t.name)).join(' · ')}${(e.team || []).length > 3 ? ' 等' : ''}` : '资料整理中'}</div>
      </a>`;
    }).join('');
    while (frag.firstChild) gridEl.appendChild(frag.firstChild);
    cursor += CHUNK;
  }
  new IntersectionObserver(es => { if (es[0].isIntersecting) renderNext(); }).observe(document.querySelector('.sentinel'));

  qEl.addEventListener('input', () => { state.q = qEl.value; apply(); });
  fRegion.addEventListener('click', ev => {
    const ch = ev.target.closest('.chip'); if (!ch || ch.classList.contains('chip-clear')) return;
    const r = ch.dataset.r;
    state.region.has(r) ? state.region.delete(r) : state.region.add(r);
    ch.classList.toggle('on'); apply();
  });
  fRole.addEventListener('click', ev => {
    const ch = ev.target.closest('.chip'); if (!ch || ch.classList.contains('chip-clear')) return;
    const o = ch.dataset.o;
    state.role.has(o) ? state.role.delete(o) : state.role.add(o);
    ch.classList.toggle('on'); apply();
  });
  document.addEventListener('click', ev => {
    if (ev.target.id === 'clrR') { state.region.clear(); fRegion.querySelectorAll('.chip.on').forEach(c => c.classList.remove('on')); apply(); }
    if (ev.target.id === 'clrO') { state.role.clear(); fRole.querySelectorAll('.chip.on').forEach(c => c.classList.remove('on')); apply(); }
  });

  apply();
})();
