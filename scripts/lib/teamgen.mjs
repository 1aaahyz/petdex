// ============ 通用 AI 配队/战力推导生成器 ============
// chart: { 攻击系别: { x2:[防守系别], x05:[], x0:[] } }
// stats: [体力/HP, 攻, 防, 特攻(魔攻/超攻), 特防(魔抗/超防), 速度]
export function defenseMultipliers(types, chart) {
  const out = {};
  for (const atk of Object.keys(chart)) {
    let m = 1;
    for (const def of types) {
      const c = chart[atk];
      if (c.x0?.includes(def)) m *= 0;
      else if (c.x2?.includes(def)) m *= 2;
      else if (c.x05?.includes(def)) m *= 0.5;
    }
    if (m !== 1) out[atk] = m;
  }
  return out;
}

export function genTeam(types, stats, chart, { powerLabel = '战力' } = {}) {
  const [hp, atk, def, spa, spd, spe] = stats;
  const defMul = defenseMultipliers(types, chart);
  const watch = Object.entries(defMul).filter(([, m]) => m >= 2).map(([t]) => t);
  const resist = Object.entries(defMul).filter(([, m]) => m <= 0.5).map(([t]) => t);

  const partners = new Set();
  for (const [atkType, m] of Object.entries(defMul)) {
    if (m >= 2) for (const t of chart[atkType].x05 || []) if (!types.includes(t)) partners.add(t);
  }
  const partnerArr = [...partners].slice(0, 4);

  let role, roleDesc;
  const maxOff = Math.max(atk, spa);
  const phys = atk >= spa;
  if (spe >= 120 && maxOff >= 100) { role = '速攻手'; roleDesc = '高速高攻，适合抢先手压制'; }
  else if (maxOff >= 130 && spe < 100) { role = phys ? '重炮物理输出' : '重炮法系输出'; roleDesc = '攻击突出但速度一般，建议配合队友掩护上场'; }
  else if (maxOff >= 100) { role = phys ? '物理输出' : '法系输出'; roleDesc = '进攻端可靠，可胜任主攻位'; }
  else if (hp >= 100 && Math.max(def, spd) >= 100) { role = '坦克/辅助'; roleDesc = '耐久出众，适合承伤、上增益或干扰对手'; }
  else if (spe >= 120) { role = '干扰手'; roleDesc = '速度快、输出平庸，适合先手控场与消耗'; }
  else { role = '均衡型'; roleDesc = '面板无明显短板，阵容适配度高'; }

  const watchTxt = watch.length ? watch.join('、') : '无明显弱点';
  const tips = `定位为${role}（${roleDesc}）。主攻属性为${types.join('/')}系；注意规避${watchTxt}系攻击${resist.length ? `，可利用对${resist.join('、')}系的抗性换人承伤` : ''}。推荐搭配${partnerArr.length ? partnerArr.join('、') : '属性互补'}的队友形成联防。`;

  return { role, tips, partners: partnerArr, watch };
}

// 战力换算（无官方战力时）：以面板总和为主、高维加成微调，保留到整数
export function derivePower(stats) {
  const total = stats.reduce((a, b) => a + b, 0);
  const [hp, atk, def, spa, spd, spe] = stats;
  const bonus = (atk + spa) * 0.4 + (def + spd) * 0.3 + spe * 0.2;
  return Math.round(total * 3 + bonus * 2);
}
