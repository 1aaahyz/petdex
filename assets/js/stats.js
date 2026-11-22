// ============ 完成度统计页逻辑 ============
(async () => {
  const PD = window.PD;
  document.getElementById('topbar').outerHTML = PD.topbarHTML(null);
  document.getElementById('pagefoot').outerHTML = PD.footerHTML();

  const root = document.getElementById('statsRoot');
  const man = await PD.loadManifest();
  if (!man) {
    root.innerHTML = `<div class="empty-tip">manifest 尚未生成 —— 数据管道构建完成后运行 scripts/build-manifest.mjs</div>`;
    return;
  }

  const FIELD_LB = { image: '图片', shiny: '炫彩/闪光图', stats: '种族值/面板', lore: '背景故事', team: '配队信息', power: '战力', ext: '扩展资料', skills: '技能池', position: '定位' };
  const meta = PD.WORLDS_META;
  const genAt = man.generatedAt ? new Date(man.generatedAt).toLocaleString('zh-CN') : '';

  const trainerCard = man.trainers ? (() => {
    const t = man.trainers;
    const rows = [['图片', t.coverage.image], ['队伍', t.coverage.team], ['性格/個性', t.coverage.personality], ['外貌设定', t.coverage.appearance]]
      .map(([lb, v]) => `<div class="covline"><span class="lb">${lb}</span><span class="bar"><i style="width:${t.count ? Math.round(v / t.count * 100) : 0}%"></i></span><span class="pc">${v}/${t.count}</span></div>`).join('');
    return `<div class="stcard" data-world="pokemon" style="border-color:rgba(245,158,11,.4)">
      <h2>🎖 宝可梦训练家图鉴</h2>
      <div class="bigrow"><div><b>${t.count}</b><span>已收录训练家</span></div><div><b>${Math.round(t.coverage.image / Math.max(1, t.count) * 100)}%</b><span>图片覆盖</span></div><div><b>${Math.round(t.coverage.team / Math.max(1, t.count) * 100)}%</b><span>队伍覆盖</span></div></div>
      ${rows}
    </div>`;
  })() : '';

  root.innerHTML = `<div class="notice">数据校验时间：${genAt}。逐项校验规则：图片/种族值/背景故事/扩展资料取自公开资料；炫彩图优先官方；战力与配队信息为 AI 补全字段（有官方数据时优先官方）。</div>
    <div class="stats-grid">${meta.order.map(k => {
      const m = meta.worlds[k];
      const st = man.worlds[k] || { count: 0, coverage: {}, missing: { entries: [] } };
      const pct = n => m.expected ? Math.min(100, Math.round(n / m.expected * 100)) : 0;
      const covRows = Object.keys(FIELD_LB).map(f => {
        const v = st.coverage[f] || 0;
        return `<div class="covline"><span class="lb">${FIELD_LB[f]}</span><span class="bar"><i style="width:${st.count ? Math.round(v / st.count * 100) : 0}%"></i></span><span class="pc">${v}/${st.count}</span></div>`;
      }).join('');
      const missingList = (st.missing && st.missing.entries || []).slice(0, 50)
        .map(x => `<div>#${PD.esc(x.no ?? x.id)} ${PD.esc(x.name)} <b>缺：${PD.esc((x.fields || []).join('、'))}</b></div>`).join('')
        || (st.count === 0 ? '<div>⏳ 数据管道进行中，待收录…</div>' : '<div>无缺失 ✓</div>');
      return `<div class="stcard" data-world="${k}">
        <h2>${m.emoji} ${m.name}</h2>
        <div class="bigrow">
          <div><b>${st.count}</b><span>已收录</span></div>
          <div><b>${m.expected}</b><span>目标条目</span></div>
          <div><b>${pct(st.count)}%</b><span>收录率</span></div>
        </div>
        ${covRows}
        <div style="margin-top:12px;font-size:13px;color:var(--tx2)">缺失条目：<b style="color:#fbbf24">${(st.missing && st.missing.count) || 0}</b> 条</div>
        <div class="missing-list">${missingList}</div>
      </div>`;
    }).join('')}${trainerCard}</div>`;
})();
