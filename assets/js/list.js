// ============ 列表页逻辑 ============
(async () => {
  const PD = window.PD;
  const worldKey = PD.currentWorld();
  const meta = PD.w(worldKey);
  if (!meta) { location.href = 'index.html'; return; }
  PD.applyTheme(worldKey);

  document.getElementById('topbar').outerHTML = PD.topbarHTML(worldKey);
  document.getElementById('pagefoot').outerHTML = PD.footerHTML();
  document.title = `${meta.name}图鉴 · 万界宠物图鉴`;
  document.getElementById('wtitle').textContent = `${meta.emoji} ${meta.name}`;
  document.getElementById('wsub').textContent = meta.tagline;

  const gridEl = document.getElementById('grid');
  const countEl = document.getElementById('count');
  const qEl = document.getElementById('q');
  const sortEl = document.getElementById('sort');
  const fTypes = document.getElementById('ftypes');
  const fPos = document.getElementById('fpos');
  const fGens = document.getElementById('fgens');
  const fPlat = document.getElementById('fplat');

  // 骨架占位
  gridEl.innerHTML = Array.from({ length: 30 }, () => '<div class="skeleton"></div>').join('');

  let all = [];
  try { all = await PD.loadWorldData(worldKey); }
  catch (e) {
    gridEl.innerHTML = `<div class="empty-tip">数据尚未收录：${PD.esc(e.message)}</div>`;
    document.getElementById('filterbar').style.display = 'none';
    return;
  }

  // 生成属性/定位/世代筛选 chips（从数据中收集）
  const typeSet = new Set(), genSet = new Set(), posSet = new Set();
  for (const e of all) {
    (e.types || []).forEach(t => typeSet.add(t));
    if (e.gen) genSet.add(e.gen);
    (e.position || []).forEach(p => posSet.add(p));
  }
  const types = [...typeSet];
  const gens = [...genSet];
  const POS_PREMIUM = ['传说', '幻兽', '准传说', '首领', '星环使'];
  const positions = [...posSet].sort((a, b) => {
    const pa = POS_PREMIUM.includes(a) ? 0 : 1, pb = POS_PREMIUM.includes(b) ? 0 : 1;
    return pa - pb || a.localeCompare(b, 'zh');
  }).slice(0, 24);

  fTypes.innerHTML = `<span class="rowlabel">属性</span>` +
    types.map(t => `<span class="chip" data-t="${PD.esc(t)}" style="${t === '' ? '' : ''}">${PD.esc(t)}</span>`).join('') +
    (types.length ? `<span class="chip-clear" id="clrTypes">清空</span>` : '');
  // 属性 chip 底色
  fTypes.querySelectorAll('.chip').forEach(ch => {
    const t = ch.dataset.t;
    if (ch.classList.contains('chip-clear')) return;
    ch.addEventListener('mouseenter', () => { if (!ch.classList.contains('on')) ch.style.background = PD.typeColor(worldKey, t) + '55'; });
    ch.addEventListener('mouseleave', () => { if (!ch.classList.contains('on')) ch.style.background = ''; });
  });
  fPos.innerHTML = positions.length
    ? `<span class="rowlabel">定位</span>` + positions.map(p => `<span class="chip" data-p="${PD.esc(p)}">${PD.esc(p)}</span>`).join('') + `<span class="chip-clear" id="clrPos">清空</span>`
    : '';
  fGens.innerHTML = gens.length
    ? `<span class="rowlabel">${meta.genLabel || (meta.platform ? '批次' : '世代')}</span>` + gens.map(g => `<span class="chip" data-g="${PD.esc(g)}">${PD.esc(g)}</span>`).join('') + `<span class="chip-clear" id="clrGens">清空</span>`
    : '';

  const state = { q: '', types: new Set(), pos: new Set(), gens: new Set(), plat: null, sort: 'no-asc' };
  let shown = [];

  function apply() {
    const q = state.q.trim().toLowerCase();
    shown = all.filter(e => {
      if (state.types.size && !(e.types || []).some(t => state.types.has(t))) return false;
      if (state.pos.size && !(e.position || []).some(p => state.pos.has(p))) return false;
      if (state.gens.size && !state.gens.has(e.gen)) return false;
      if (state.plat && meta.platform && e.platform !== state.plat) return false;
      if (q) {
        const hay = [e.name, e.noLabel || e.no, e.no, ...(e.aliases || []), (e.types || []).join('')].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const cmp = {
      'no-asc': (a, b) => (a.no || 0) - (b.no || 0),
      'no-desc': (a, b) => (b.no || 0) - (a.no || 0),
      'total-desc': (a, b) => (b.total || 0) - (a.total || 0),
      'total-asc': (a, b) => (a.total || 0) - (b.total || 0),
      'power-desc': (a, b) => (b.power || b.total || 0) - (a.power || a.total || 0),
      'power-asc': (a, b) => (a.power || a.total || 0) - (b.power || b.total || 0),
    }[state.sort] || ((a, b) => (a.no || 0) - (b.no || 0));
    shown.sort(cmp);
    countEl.innerHTML = `共 <b>${shown.length}</b> / ${all.length} 只`;
    renderReset();
  }

  // 分块渲染 + 无限滚动
  const CHUNK = 72;
  let cursor = 0;
  function renderReset() {
    gridEl.innerHTML = '';
    cursor = 0;
    renderNext();
    if (!shown.length) gridEl.innerHTML = '<div class="empty-tip">没有符合条件的宠物，试试调整筛选条件～</div>';
  }
  function renderNext() {
    if (cursor >= shown.length) return;
    const frag = document.createElement('div');
    frag.innerHTML = shown.slice(cursor, cursor + CHUNK).map(e => PD.cardHTML(worldKey, e)).join('');
    while (frag.firstChild) gridEl.appendChild(frag.firstChild);
    cursor += CHUNK;
  }
  new IntersectionObserver(es => { if (es[0].isIntersecting) renderNext(); })
    .observe(document.querySelector('.sentinel'));

  // 事件绑定
  qEl.addEventListener('input', () => { state.q = qEl.value; apply(); });
  sortEl.addEventListener('change', () => { state.sort = sortEl.value; apply(); });
  fTypes.addEventListener('click', ev => {
    const ch = ev.target.closest('.chip'); if (!ch || ch.classList.contains('chip-clear')) return;
    const t = ch.dataset.t;
    state.types.has(t) ? state.types.delete(t) : state.types.add(t);
    ch.classList.toggle('on');
    apply();
  });
  fGens.addEventListener('click', ev => {
    const ch = ev.target.closest('.chip'); if (!ch || ch.classList.contains('chip-clear')) return;
    const g = ch.dataset.g;
    state.gens.has(g) ? state.gens.delete(g) : state.gens.add(g);
    ch.classList.toggle('on');
    apply();
  });
  fPos.addEventListener('click', ev => {
    const ch = ev.target.closest('.chip'); if (!ch || ch.classList.contains('chip-clear')) return;
    const p = ch.dataset.p;
    state.pos.has(p) ? state.pos.delete(p) : state.pos.add(p);
    ch.classList.toggle('on');
    apply();
  });
  const clrT = () => document.getElementById('clrTypes');
  const clrG = () => document.getElementById('clrGens');
  document.addEventListener('click', ev => {
    if (ev.target.id === 'clrTypes') { state.types.clear(); fTypes.querySelectorAll('.chip.on').forEach(c => c.classList.remove('on')); apply(); }
    if (ev.target.id === 'clrPos') { state.pos.clear(); fPos.querySelectorAll('.chip.on').forEach(c => c.classList.remove('on')); apply(); }
    if (ev.target.id === 'clrGens') { state.gens.clear(); fGens.querySelectorAll('.chip.on').forEach(c => c.classList.remove('on')); apply(); }
  });

  // 平台标注筛选（洛克王国专属）
  if (meta.platform) {
    fPlat.innerHTML = `<span class="rowlabel">平台</span>
      <span class="tgl" data-p="手游已上线">📱 手游已上线</span>
      <span class="tgl" data-p="仅页游">💻 仅页游</span>
      <span class="chip-clear" id="clrPlat">清空</span>`;
    fPlat.addEventListener('click', ev => {
      const t = ev.target.closest('.tgl');
      if (ev.target.id === 'clrPlat') { state.plat = null; fPlat.querySelectorAll('.tgl').forEach(x => x.className = 'tgl'); apply(); return; }
      if (!t) return;
      const p = t.dataset.p;
      state.plat = state.plat === p ? null : p;
      fPlat.querySelectorAll('.tgl').forEach(x => x.className = 'tgl' + (state.plat === x.dataset.p ? (state.plat === '手游已上线' ? ' on-mobile' : ' on-web') : ''));
      apply();
    });
  } else fPlat.style.display = 'none';

  // 排序选项：无战力概念的世界隐藏战力排序；无数值面板的世界隐藏种族值排序
  if (!meta.powerLabel) {
    sortEl.querySelectorAll('option[value^="power"]').forEach(o => o.remove());
  }
  if (!meta.statName) {
    sortEl.querySelectorAll('option[value^="total"]').forEach(o => o.remove());
  }

  apply();
})();
