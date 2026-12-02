/* The app's system layer (files, network, cached images) for Node, so the tests run the same code the
   app runs inside its window. In the app the same calls go to Rust (src-tauri). */
const fs = require('fs/promises');
const path = require('path');

const isImg = b => b && b.length > 64 && ((b[0] === 0x89 && b[1] === 0x50) || (b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46));
const mime = b => b[0] === 0xff ? 'image/jpeg' : b[0] === 0x52 ? 'image/webp' : 'image/png';
const dataUrl = b => `data:${mime(b)};base64,` + Buffer.from(b).toString('base64');

function nodeSys(fetchImpl) {
  const F = fetchImpl || ((u, o) => globalThis.fetch(u, o));
  const sys = {
    join: (...p) => path.join(...p),
    fetch: (u, o) => F(u, o || {}),
    async read(p) { try { return await fs.readFile(p, 'utf8'); } catch (_) { return null; } },
    async write(p, data) {
      await fs.mkdir(path.dirname(p), { recursive: true });
      const tmp = p + '.tmp'; await fs.writeFile(tmp, typeof data === 'string' ? data : Buffer.from(data)); await fs.rename(tmp, p);
    },
    async remove(p) { await fs.rm(p, { force: true }); },
    async list(d) {
      let names; try { names = await fs.readdir(d); } catch (_) { return []; }
      return Promise.all(names.map(async name => ({ name, mtime: (await fs.stat(path.join(d, name))).mtimeMs })));
    },
    async copy(a, b) { await fs.mkdir(path.dirname(b), { recursive: true }); await fs.copyFile(a, b); },
    /* The cached picture at p as a data: URL; if there is none and a url is given, downloads it (an image, at most max bytes) and caches it. */
    async image(p, url, max) {
      try { const b = await fs.readFile(p); if (isImg(b)) return dataUrl(b); } catch (_) { /* not cached */ }
      if (!url) return null;
      try {
        const r = await F(url, { headers: { 'User-Agent': 'Uro' } }); if (!r.ok) return null;
        const b = Buffer.from(await r.arrayBuffer()); if (!isImg(b) || b.length > (max || 2e6)) return null;
        await sys.write(p, b); return dataUrl(b);
      } catch (_) { return null; }
    }
  };
  return sys;
}

module.exports = { nodeSys, isImg };
