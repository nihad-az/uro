/* Local overlay server for OBS. Listens on this PC only (127.0.0.1).
   GET /overlay  -> the overlay page (add as an OBS Browser source)
   GET /api/data -> current streak data (no secrets)
   GET /events   -> live updates (Server-Sent Events)
   GET /portrait/<id> -> a character portrait from Uro's cache (downloaded from the DBD Wiki once) */
const http = require('http');
const fs = require('fs');
const path = require('path');

const FILES = {
  '/overlay': ['overlay/index.html', 'text/html; charset=utf-8'],
  '/shared/roster.js': ['shared/roster.js', 'text/javascript; charset=utf-8'],
  '/shared/logic.js': ['shared/logic.js', 'text/javascript; charset=utf-8'],
  '/shared/themes.js': ['shared/themes.js', 'text/javascript; charset=utf-8']
};

function startServer({ getData, portrait, port = 47821, root = __dirname, tries = 10 }) {
  const clients = new Set();
  let actualPort = port;
  const server = http.createServer((req, res) => {
    const host = String(req.headers.host || '');
    if (host !== `127.0.0.1:${actualPort}` && host !== `localhost:${actualPort}`) { res.writeHead(403); return res.end('Forbidden'); }
    const url = new URL(req.url, 'http://127.0.0.1');
    const p = url.pathname.replace(/\/+$/, '') || '/overlay';
    if (req.method !== 'GET') { res.writeHead(405); return res.end(); }
    if (p === '/api/data') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(getData()));
    }
    if (p === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write(`data: ${JSON.stringify(getData())}\n\n`);
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    const pm = /^\/portrait\/([ks]\d{1,2})$/.exec(p);
    if (pm) {
      if (!portrait) { res.writeHead(404); return res.end(); }
      return Promise.resolve(portrait(pm[1])).then(buf => {
        if (!buf) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'max-age=86400' }); res.end(buf);
      }, () => { res.writeHead(404); res.end(); });
    }
    const f = FILES[p];
    if (!f) { res.writeHead(404); return res.end('Not found'); }
    fs.readFile(path.join(root, f[0]), (err, buf) => {
      if (err) { res.writeHead(500); return res.end('Error'); }
      res.writeHead(200, { 'Content-Type': f[1], 'Cache-Control': 'no-store' });
      res.end(buf);
    });
  });
  const beat = setInterval(() => { for (const c of clients) c.write(': ping\n\n'); }, 25000);

  return new Promise((resolve, reject) => {
    const attempt = n => {
      server.once('error', e => { if (e.code === 'EADDRINUSE' && n < tries) { actualPort++; attempt(n + 1); } else reject(e); });
      server.listen(actualPort, '127.0.0.1', () => resolve({
        port: actualPort,
        url: `http://127.0.0.1:${actualPort}/overlay`,
        push(data) { const s = `data: ${JSON.stringify(data)}\n\n`; for (const c of clients) c.write(s); },
        close() { clearInterval(beat); for (const c of clients) c.end(); server.close(); }
      }));
    };
    attempt(0);
  });
}

module.exports = { startServer };
