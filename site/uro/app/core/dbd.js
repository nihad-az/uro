/* Game data for the Builds and Shrine tabs, from the community API at dbd.tricky.lol
   (perks, items, add-ons, killer powers, the current Shrine of Secrets). Data is cached on this PC for a day;
   the shrine is checked daily and right after it's due to reset. Icons come from the DBD Wiki (see icons.js). */
(function (root, name, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require);
  else { const M = root.UroMods = root.UroMods || {}; M[name] = factory(p => { const n = String(p).replace(/^.*\//, '').replace(/\.js$/, ''); return M[n] || root['Uro' + n[0].toUpperCase() + n.slice(1)]; }); }
})(typeof self !== 'undefined' ? self : this, 'dbd', function (require) {
const R = require('../shared/roster.js');

const API = 'https://dbd.tricky.lol/api/';
const SOURCE = { name: 'dbd.tricky.lol', url: 'https://dbd.tricky.lol/' };
const DAY = 24 * 60 * 60 * 1000;
const UA = 'Uro (DBD tracker by UroWesk; +https://urowesk.com)';
const SURV_ITEMS = ['toolbox', 'medkit', 'flashlight', 'map', 'key', 'fogvial'];

/* ---------- text: fill in the numbers and keep only safe formatting ---------- */
const words = s => String(s).replace(/([a-z])([A-Z])/g, '$1 $2');
function describe(html, tunables) {
  const tun = {}; for (const [k, v] of Object.entries(tunables || {})) tun[k.toLowerCase()] = v;
  let s = String(html || '').replace(/\{([^{}]+)\}/g, (_, tok) => {
    const parts = tok.split('.');
    if (parts[0] === 'Tunable') { const v = tun[String(parts[parts.length - 1]).toLowerCase()]; if (Array.isArray(v) && v.length) return String(v[v.length - 1]); return ''; }
    if (parts[0] === 'Keyword') return words(parts.slice(1).join(' '));
    if (parts[0] === 'Input') return 'the Active Ability button';
    return '';
  });
  // allow only <b>, <i>, <br>, <ul>, <li>; drop every other tag and all attributes
  s = s.replace(/<(\/?)([a-z0-9]+)[^>]*>/gi, (m, close, tag) => ['b', 'i', 'br', 'ul', 'li'].includes(tag.toLowerCase()) ? `<${close}${tag.toLowerCase()}>` : '');
  return s.replace(/&(?!(amp|lt|gt|quot|#\d+);)/g, '&amp;').trim();
}
const clean = s => String(s == null ? '' : s).replace(/<[^>]+>/g, '').replace(/’/g, '\'').trim();
// character names in the API that differ from Uro's roster
const ALIAS = { 'william "bill" overbeck': 'bill overbeck', 'detective tapp': 'david tapp', 'ashley j. williams': 'ash williams', 'aestri yazar': 'the troupe' };
const norm = s => { const n = clean(s).toLowerCase(); return (ALIAS[n] || n).normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
const base = img => String(img || '').split('/').pop();

/* ---------- shape the API answers into what the app needs ---------- */
function shape(raw) {
  const chars = raw.characters || {}, perks = raw.perks || {}, items = raw.items || {}, addons = raw.addons || {};
  const byName = {}; for (const id of [...R.ids('k'), ...R.ids('s')]) byName[norm(R.CH[id].name)] = id;
  const charId = {}; // API character index -> our roster id
  for (const [idx, c] of Object.entries(chars)) { const id = byName[norm(c.name)]; if (id) charId[idx] = id; }
  const P = {};
  for (const [id, p] of Object.entries(perks)) {
    if (!p || !p.name || (p.role !== 'killer' && p.role !== 'survivor')) continue;
    P[id] = { id, n: clean(p.name), r: p.role === 'killer' ? 'k' : 's', o: p.character != null && charId[p.character] ? charId[p.character] : null, d: describe(p.description, p.tunables), img: base(p.image) };
  }
  const I = [], A = [], powers = {};
  for (const [id, it] of Object.entries(items)) {
    if (it.type === 'item' && it.bloodweb === 1 && !it.event && SURV_ITEMS.includes(it.item_type) && it.name)
      I.push({ id, n: clean(it.name), t: it.item_type, ra: it.rarity, d: describe(it.description), img: base(it.image) });
  }
  const powerOf = {}; // power item id -> killer roster id
  for (const [idx, c] of Object.entries(chars)) if (c.role === 'killer' && c.item && charId[idx]) powerOf[c.item] = charId[idx];
  for (const [id, it] of Object.entries(items)) if (it.type === 'power' && powerOf[id]) powers[powerOf[id]] = { id, n: clean(it.name), d: describe(it.description), img: base(it.image), addons: [] };
  for (const [id, a] of Object.entries(addons)) {
    if (!a || !a.name || a.bloodweb !== 1) continue;
    const x = { id, n: clean(a.name), ra: a.rarity, d: describe(a.description), img: base(a.image) };
    if (a.type === 'itemaddon' && SURV_ITEMS.includes(a.item_type)) A.push({ ...x, t: a.item_type });
    else if (a.type === 'poweraddon') for (const par of a.parents || []) if (powerOf[par] && powers[powerOf[par]]) powers[powerOf[par]].addons.push(x);
  }
  return { perks: P, items: I, addons: A, powers, chars: charId };
}

const { randomBuild } = require('../shared/builds.js');

/* ---------- fetching + caching ---------- */
class Dbd {
  constructor(sys, dir) { this.sys = sys; this.dir = dir; this.file = sys.join(dir, 'dbd-data.json'); this.data = null; this.busy = null; }
  async get(url) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await this.sys.fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: ctl.signal, timeout: 20000 });
      if (!r.ok) throw new Error(r.status === 403 || r.status === 503 ? 'dbd.tricky.lol is busy right now. Try again in a bit.' : 'dbd.tricky.lol answered ' + r.status);
      return await r.json();
    } catch (e) { if (e.name === 'AbortError') throw new Error('dbd.tricky.lol took too long to answer.'); if (/fetch failed|ENOTFOUND|ECONN/i.test(e.message)) throw new Error('No internet connection.'); throw e; }
    finally { clearTimeout(t); }
  }
  async cached() {
    if (this.data) return this.data;
    try { const j = JSON.parse(await this.sys.read(this.file)); if (j && j.data && j.t) this.data = j; } catch (_) { /* none yet */ }
    return this.data;
  }
  /* Game data, refreshed once a day. Falls back to yesterday's copy if the API is down. */
  async load(force) {
    const c = await this.cached();
    if (c && !force && Date.now() - c.t < DAY) return c;
    if (this.busy) return this.busy;
    this.busy = (async () => {
      try {
        const [perks, items, addons, characters] = await Promise.all(['perks', 'items', 'addons', 'characters'].map(x => this.get(API + x)));
        const out = { t: Date.now(), data: shape({ perks, items, addons, characters }), error: null };
        await this.sys.write(this.file, JSON.stringify(out));
        this.data = out; return out;
      } catch (e) { if (c) return { ...c, error: e.message }; throw e; }
      finally { this.busy = null; }
    })();
    return this.busy;
  }
  async shrine() {
    const s = await this.get(API + 'shrine');
    const d = (await this.load()).data;
    const perks = (s.perks || []).map(p => ({ ...(d.perks[p.id] || { id: p.id, n: p.id, r: null, d: '', img: '' }), shards: p.shards, bp: p.bloodpoints }));
    return { id: s.id, start: s.start * 1000, end: s.end * 1000, perks, t: Date.now() };
  }
}

  return { Dbd, shape, describe, randomBuild, norm, SOURCE };
});
