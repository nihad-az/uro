/* Uro stats worker.
   POST /ping   { id, v, os }  from the app, once a day; upserts the install (no IP or anything else is stored)
   GET  /stats  -> { downloads, players, active30, active1, os: {win32, darwin, linux}, updated }
               downloads = all Uro files downloaded from your GitHub releases (installer, zips, AppImage; Mac files of older releases too),
               players = installs that ever pinged, active30 / active1 = pinged in the last 30 days / 24 hours.
   Answers are cached for 10 minutes so the site can call it on every page view. */
const DAY = 864e5;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const VER = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
const OS = ['win32', 'darwin', 'linux', 'other'];
const FILES = /\.(exe|zip|dmg|AppImage|deb)$/i; // dmg: Mac builds of older releases still count // not the .yml / .blockmap files the updater reads

export function validPing(b) {
  return !!b && typeof b === 'object' && ID.test(String(b.id)) && VER.test(String(b.v)) && OS.includes(b.os);
}
export function sumDownloads(releases) {
  let n = 0;
  for (const r of Array.isArray(releases) ? releases : []) for (const a of r.assets || []) if (FILES.test(a.name)) n += a.download_count || 0;
  return n;
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const cors = { 'Access-Control-Allow-Origin': env.SITE_ORIGIN || '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });

    if (url.pathname === '/ping' && req.method === 'POST') {
      const b = await req.json().catch(() => null);
      if (!validPing(b)) return new Response('bad ping', { status: 400, headers: cors });
      const now = Date.now();
      await env.DB.prepare('INSERT INTO installs (id, first, last, v, os) VALUES (?1, ?2, ?2, ?3, ?4) ON CONFLICT(id) DO UPDATE SET last = ?2, v = ?3, os = ?4')
        .bind(b.id, now, b.v, b.os).run();
      return new Response(null, { status: 204, headers: cors });
    }

    if (url.pathname === '/stats' && req.method === 'GET') {
      const cache = caches.default, key = new Request(url.origin + '/stats');
      const hit = await cache.match(key);
      if (hit) { const r = new Response(hit.body, hit); for (const [k, v] of Object.entries(cors)) r.headers.set(k, v); return r; }
      const now = Date.now();
      const row = await env.DB.prepare('SELECT COUNT(*) AS players, SUM(last > ?1) AS active30, SUM(last > ?2) AS active1, SUM(os = \'win32\') AS win32, SUM(os = \'darwin\') AS darwin, SUM(os = \'linux\') AS linux FROM installs')
        .bind(now - 30 * DAY, now - DAY).first();
      let downloads = null;
      try {
        const h = { 'User-Agent': 'uro-stats', Accept: 'application/vnd.github+json' };
        if (env.GITHUB_TOKEN) h.Authorization = 'Bearer ' + env.GITHUB_TOKEN; // optional secret, raises GitHub's rate limit
        const r = await fetch(`https://api.github.com/repos/${env.REPO}/releases?per_page=100`, { headers: h });
        if (r.ok) downloads = sumDownloads(await r.json());
      } catch (_) { /* GitHub unreachable: leave downloads null */ }
      const body = JSON.stringify({ downloads, players: row.players || 0, active30: row.active30 || 0, active1: row.active1 || 0, os: { win32: row.win32 || 0, darwin: row.darwin || 0, linux: row.linux || 0 }, updated: now });
      const res = new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=600', ...cors } });
      ctx.waitUntil(cache.put(key, res.clone()));
      return res;
    }
    return new Response('Uro stats', { status: 404, headers: cors });
  }
};
