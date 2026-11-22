// 极简本地静态服务器（零依赖，gzip 压缩 JSON/HTML/CSS/JS）
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const PORT = Number(process.env.PORT || 8080);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.md': 'text/markdown; charset=utf-8',
};
const COMPRESSIBLE = new Set(['.html', '.css', '.js', '.json', '.md', '.svg']);

http.createServer((req, res) => {
  let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (urlPath.endsWith('/')) urlPath += 'index.html';
  const file = path.normalize(path.join(ROOT, urlPath));
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end('Forbidden'); return; }

  // 本地开发专用写盘接口：仅限 127.0.0.1，且仅允许写 assets/img/** 下的 .webp
  if (req.method === 'POST' && urlPath === '/__save') {
    const remote = req.socket.remoteAddress || '';
    if (!remote.includes('127.0.0.1') && remote !== '::1' && remote !== '::ffff:127.0.0.1') {
      res.writeHead(403); res.end('Forbidden'); return;
    }
    let body = '';
    req.on('data', c => { body += c; if (body.length > 16 * 1048576) req.destroy(); });
    req.on('end', () => {
      try {
        const { path: rel, data } = JSON.parse(body);
        const target = path.normalize(path.join(ROOT, rel));
        if (!target.startsWith(path.join(ROOT, 'assets', 'img')) || !target.endsWith('.webp') || target.includes('..')) {
          res.writeHead(403); res.end('Forbidden path'); return;
        }
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, Buffer.from(data, 'base64'));
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('{"ok":true}');
      } catch (e) {
        res.writeHead(400); res.end('Bad request');
      }
    });
    return;
  }

  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('404 Not Found'); return; }
    const ext = path.extname(file).toLowerCase();
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
    const accept = req.headers['accept-encoding'] || '';
    if (COMPRESSIBLE.has(ext) && buf.length > 1024 && accept.includes('gzip')) {
      zlib.gzip(buf, (e2, gz) => {
        if (e2) { headers['Content-Length'] = buf.length; res.writeHead(200, headers); res.end(buf); return; }
        headers['Content-Encoding'] = 'gzip'; headers['Content-Length'] = gz.length;
        res.writeHead(200, headers); res.end(gz);
      });
      return;
    }
    headers['Content-Length'] = buf.length;
    res.writeHead(200, headers);
    res.end(buf);
  });
}).listen(PORT, () => console.log(`PetDex serving (gzip) at http://127.0.0.1:${PORT}`));
