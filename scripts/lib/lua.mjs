// ============ Lua 表 → JS 对象 解析器（零依赖，覆盖数据模块常用语法） ============
// 支持：{key=value, "str", 'str', [expr]=value, 数字/字符串/布尔/nil, 嵌套, --注释}
export function parseLua(src) {
  const start = src.indexOf('return');
  let i = src.indexOf('{', start);
  const n = src.length;
  if (i < 0) throw new Error('no return table found');

  function skipWs() {
    while (i < n) {
      const c = src[i];
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { i++; continue; }
      if (c === '-' && src[i + 1] === '-') {
        if (src[i + 2] === '[' && src[i + 3] === '[') {
          const end = src.indexOf(']]', i + 4);
          i = end === -1 ? n : end + 2;
        } else {
          while (i < n && src[i] !== '\n') i++;
        }
        continue;
      }
      break;
    }
  }

  function parseString(q) {
    i++;
    let out = '';
    while (i < n) {
      const c = src[i];
      if (c === '\\') {
        const d = src[i + 1];
        out += ({ n: '\n', t: '\t', r: '\r', '"': '"', "'": "'", '\\': '\\' })[d] ?? d;
        i += 2;
        continue;
      }
      if (c === q) { i++; return out; }
      out += c;
      i++;
    }
    return out;
  }

  function parseValue() {
    skipWs();
    const c = src[i];
    if (c === '{') return parseTable();
    if (c === '"' || c === "'") return parseString(c);
    if (src.startsWith('true', i)) { i += 4; return true; }
    if (src.startsWith('false', i)) { i += 5; return false; }
    if (src.startsWith('nil', i)) { i += 3; return null; }
    const m = /^[-+]?[0-9._]+([eE][-+]?[0-9]+)?/.exec(src.slice(i));
    if (m) { i += m[0].length; return Number(m[0].replace(/_/g, '')); }
    throw new Error(`parseValue unexpected at ${i}: ${JSON.stringify(src.slice(i, i + 40))}`);
  }

  function parseTable() {
    i++; // skip {
    const items = []; // {k: string|null, v}
    for (;;) {
      skipWs();
      if (i >= n) throw new Error('unterminated table');
      if (src[i] === '}') { i++; break; }
      if (src[i] === ',' || src[i] === ';') { i++; continue; }

      let key = null;
      if (src[i] === '[') {
        const save = i;
        i++;
        const k = parseValue();
        skipWs();
        if (src[i] === ']') i++;
        skipWs();
        if (src[i] === '=') { i++; key = String(k); }
        else { i = save; }
      } else {
        const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
        if (m) {
          const save = i;
          i += m[0].length;
          skipWs();
          if (src[i] === '=') { i++; key = m[0]; }
          else { i = save; }
        }
      }

      const v = parseValue();
      items.push({ k: key, v });
    }

    if (items.every(it => it.k === null)) return items.map(it => it.v);
    const obj = {};
    let auto = 1;
    for (const it of items) obj[it.k ?? String(auto++)] = it.v;
    return obj;
  }

  return parseValue();
}
