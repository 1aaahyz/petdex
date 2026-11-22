// 图片资产分析：尺寸分布 / 动图比例 / 压缩空间预估
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

function pngSize(buf) {
  if (buf.length < 24 || buf.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}
function gifInfo(buf) {
  if (buf.length < 10 || buf.toString('ascii', 0, 3) !== 'GIF') return null;
  const w = buf.readUInt16LE(6), h = buf.readUInt16LE(8);
  // Graphic Control Extension (0x21 0xF9) 出现次数>1 → 多帧动图
  let frames = 0;
  for (let i = 0; i < buf.length - 1; i++) {
    if (buf[i] === 0x21 && buf[i + 1] === 0xf9) frames++;
    if (frames > 3) break;
  }
  return { w, h, animated: frames > 1 };
}

for (const [dir, ext] of [['assets/img/roco', '.gif'], ['assets/img/trainers', '.png']]) {
  const files = fs.readdirSync(path.join(ROOT, dir));
  const sizes = [];
  let animated = 0, scanned = 0;
  for (const f of files.slice(0, 400)) {
    const buf = fs.readFileSync(path.join(ROOT, dir, f));
    const info = ext === '.gif' ? gifInfo(buf) : pngSize(buf);
    if (!info) continue;
    scanned++;
    if (info.animated) animated++;
    sizes.push({ f, w: info.w, h: info.h, kb: Math.round(buf.length / 1024) });
  }
  sizes.sort((a, b) => a.w - b.w);
  const q1 = sizes[Math.floor(sizes.length * 0.25)], med = sizes[Math.floor(sizes.length / 2)], q3 = sizes[Math.floor(sizes.length * 0.75)];
  console.log(`\n=== ${dir} (${scanned} 张) ===`);
  console.log(`尺寸中位数: ${med.w}x${med.h}  (25%位 ${q1.w}x${q1.h} / 75%位 ${q3.w}x${q3.h})`);
  console.log(`体积中位数: ${med.kb}KB  最大: ${sizes.at(-1).w}x${sizes.at(-1).h} ${sizes.at(-1).kb}KB`);
  if (ext === '.gif') console.log(`动图(多帧): ${animated}/${scanned} = ${(animated / scanned * 100).toFixed(0)}%`);
}
