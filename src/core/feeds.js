/* Community feeds shown in Uro, always credited to their source:
   - Codes:        DBD Coupons   https://www.dbdcoupons.com/   (reads the code list written into the page)
   - Queue times:  Dead by Queue https://www.deadbyqueue.com/  (uses the site's public API)
   Both sites' robots.txt allow crawlers. Uro checks gently: codes every hour; queue times every 2 minutes, which is one small request
   (regions, bonuses and events, which rarely change, are fetched once an hour). */
(function (root, name, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require);
  else { const M = root.UroMods = root.UroMods || {}; M[name] = factory(p => { const n = String(p).replace(/^.*\//, '').replace(/\.js$/, ''); return M[n] || root['Uro' + n[0].toUpperCase() + n.slice(1)]; }); }
})(typeof self !== 'undefined' ? self : this, 'feeds', function (require) {

const UA = 'Uro (DBD tracker by UroWesk; +https://urowesk.com)';
let F = (u, o) => globalThis.fetch(u, o); // the app swaps in its own (no browser limits on other sites)
const setFetch = f => { F = f; };

const SOURCES = {
  codes: { name: 'DBD Coupons', url: 'https://www.dbdcoupons.com/' },
  queues: { name: 'Dead by Queue', url: 'https://www.deadbyqueue.com/' }
};

const REGIONS = {
  'us-east-1': 'USA, Virginia', 'us-east-2': 'USA, Ohio', 'us-west-1': 'USA, California', 'us-west-2': 'USA, Oregon',
  'ca-central-1': 'Canada, Montréal', 'eu-central-1': 'Germany, Frankfurt', 'eu-west-1': 'Ireland, Dublin', 'eu-west-2': 'United Kingdom, London',
  'ap-south-1': 'India, Mumbai', 'ap-east-1': 'China, Hong Kong', 'ap-northeast-1': 'Japan, Tokyo', 'ap-northeast-2': 'South Korea, Seoul',
  'ap-southeast-1': 'Singapore', 'ap-southeast-2': 'Australia, Sydney', 'sa-east-1': 'Brazil, São Paulo'
};

async function get(url, as) {
  let r;
  try { r = await F(url, { headers: { 'User-Agent': UA, Accept: as === 'json' ? 'application/json' : 'text/html' }, timeout: 15000 }); }
  catch (_) { throw new Error('Couldn\'t reach ' + new URL(url).hostname + '. Check your internet connection.'); }
  if (!r.ok) throw new Error(new URL(url).hostname + ' answered with error ' + r.status + '.');
  return as === 'json' ? r.json() : r.text();
}

/* ---------- codes (DBD Coupons) ---------- */
// Reads one JS literal value: "string", [array], true/false or a number.
function readValue(v) {
  v = v.trim();
  if (v.startsWith('"')) return JSON.parse(v);
  if (v.startsWith('[')) { try { return JSON.parse(v.replace(/'/g, '"').replace(/,\s*\]/, ']')); } catch (_) { return []; } }
  if (v === 'true' || v === 'false') return v === 'true';
  const n = parseFloat(v); return Number.isFinite(n) ? n : null;
}
function parseCodesPage(html) {
  const start = html.indexOf('const coupons = [');
  if (start < 0) throw new Error('DBD Coupons changed their page; Uro couldn\'t find the code list.');
  const end = html.indexOf('];', start);
  const body = html.slice(start, end + 1);
  const out = [];
  const objRe = /\{([^{}]*)\}/g; let m;
  while ((m = objRe.exec(body))) {
    const o = {}; const kv = /(\w+)\s*:\s*("(?:[^"\\]|\\.)*"|\[[^\]]*\]|true|false|-?\d+(?:\.\d+)?)/g; let p;
    while ((p = kv.exec(m[1]))) { try { o[p[1]] = readValue(p[2]); } catch (_) { /* skip a bad field */ } }
    if (typeof o.code === 'string') o.code = o.code.trim();
    if (typeof o.code !== 'string' || !/^[A-Za-z0-9_-]{2,40}$/.test(o.code)) continue;
    const type = Array.isArray(o.type) ? o.type : typeof o.type === 'string' ? o.type.split(',') : [];
    out.push({
      code: o.code, reward: String(o.title || '').trim().slice(0, 120), desc: String(o.desc || '').trim().slice(0, 200),
      expires: String(o.expires || '').trim().slice(0, 60), types: type.map(x => String(x).trim().toLowerCase()).filter(Boolean).slice(0, 6),
      isNew: o.isNew === true, priority: typeof o.priority === 'number' ? o.priority : 0
    });
  }
  if (!out.length) throw new Error('DBD Coupons returned no codes.');
  // "Latest Active Codes" list carries the date each code was added
  const added = {}; const li = /<li>\s*"([A-Za-z0-9_-]+)"[^<(]*\(Added:\s*([^)]+)\)\s*<\/li>/g; let a;
  while ((a = li.exec(html))) added[a[1]] = a[2].trim().slice(0, 40);
  for (const c of out) if (added[c.code]) c.added = added[c.code];
  return out.sort((x, y) => y.priority - x.priority);
}
async function fetchCodes() { return parseCodesPage(await get(SOURCES.codes.url, 'html')); }

/* ---------- queues (Dead by Queue) ---------- */
function shapeQueues(queues, regions, incentives, misc) {
  const live = (queues && queues.queues && queues.queues.live) || {};
  const on = (regions && regions.regions) || {};
  const inc = {}; for (const x of Array.isArray(incentives) ? incentives : []) if (x && x.branch === 'live' && x.region) inc[x.region] = { killer: +x.killerPercentageIncentive || 0, survivor: +x.survivorPercentageIncentive || 0 };
  const sec = v => { const n = parseInt(v, 10); return Number.isFinite(n) && n >= 0 ? n : null; };
  const rows = Object.keys(REGIONS).filter(id => id in on || id in live).map(id => ({
    id, name: REGIONS[id], online: on[id] !== false && !!live[id],
    killer: live[id] ? sec(live[id].killer && live[id].killer.time) : null,
    survivor: live[id] ? sec(live[id].survivor && live[id].survivor.time) : null,
    bonus: inc[id] || { killer: 0, survivor: 0 }
  }));
  const ev = x => ({ name: String(x.name || 'Event').slice(0, 60), start: +x.start * 1000 || null, end: +x.end * 1000 || null });
  return {
    updated: queues && queues.lastupdated2 ? queues.lastupdated2 * 1000 : null,
    rows,
    events: { current: ((misc && misc.currentEvents) || []).map(ev), upcoming: ((misc && misc.upcomingEvents) || []).map(ev).filter(e => e.name !== 'Missing name') },
    online: misc ? misc.online !== false : true
  };
}
let extras = null; // regions, bloodpoint bonuses and events: { r, i, m, t }, refreshed hourly
async function fetchQueues(now) {
  now = now || Date.now();
  const fresh = extras && now - extras.t < CACHE_MS;
  const [q, r, i, m] = await Promise.all([
    get('https://api2.deadbyqueue.com/queues', 'json'),
    fresh ? extras.r : get('https://api2.deadbyqueue.com/regions', 'json'),
    fresh ? extras.i : get('https://api.deadbyqueue.com/matchincentives/all', 'json').catch(() => []),
    fresh ? extras.m : get('https://api2.deadbyqueue.com/misc', 'json').catch(() => null)
  ]);
  if (!fresh) extras = { r, i, m, t: now };
  return shapeQueues(q, r, i, m);
}

/* Cache rules: codes are kept for an hour before Uro fetches them again; queue times for 2 minutes,
   so Uro follows Dead by Queue as it updates. */
const CACHE_MS = 60 * 60 * 1000, QUEUE_MS = 2 * 60 * 1000;
function isStale(entry, now, ms) { return !entry || !entry.t || !((now || Date.now()) - entry.t < (ms || CACHE_MS)); }

  return { setFetch, CACHE_MS, QUEUE_MS, isStale, SOURCES, REGIONS, fetchCodes, fetchQueues, parseCodesPage, shapeQueues };
});
