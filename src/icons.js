/* Perk, item, add-on and power icons from the Dead by Daylight Wiki, cached on this PC.
   Finding the right file: first the game's own icon file name (iconPerks_x -> File:IconPerks_x.png),
   then the image of the wiki page with the same name. Both answers come back as ready-to-use thumbnails.
   Art © Behaviour Interactive, used under their fan-content guidelines. */
const fs = require('fs');
const path = require('path');
const WIKI = 'https://deadbydaylight.wiki.gg/api.php';
const UA = 'Uro (DBD tracker by UroWesk; +https://urowesk.com)';
const SIZE = 128;
const WEEK = 7 * 24 * 60 * 60 * 1000;

const fileTitle = img => { const b = String(img || '').split('/').pop(); return b ? 'File:' + (b[0].toUpperCase() + b.slice(1)).replace(/_/g, ' ') + '.png' : null; };
const pageTitle = name => { const n = String(name || '').replace(/[’‘]/g, '\'').replace(/_/g, ' ').trim(); return n ? n[0].toUpperCase() + n.slice(1) : null; };
/* Killer powers whose game icon file isn't on the wiki under the same name (checked against the wiki's file list,
   December 2026). Without these, the name lookup lands on the general "Powers" page, whose picture is the
   Trapper's bear trap. Keyed by the game's icon file name, lower case. */
const POWER_FILES = {
  iconpowers_dreammaster: 'IconPowers_dreamDemon', iconpowers_reversebeartrap: 'IconPowers_jigsawsBaptism',
  iconpowers_uk: 'IconPowers_theRedeemer', iconpowers_wales_ritesofjudgement: 'IconPowers_ritesOfJudgement',
  iconpowers_k21: 'IconPowers_blightedCorruption', iconpowers_bloodbond_01: 'IconPowers_bloodBond',
  iconpowers_showstopper_01: 'IconPowers_showstopper', 'iconpowers_t-virus1': 'IconPowers_t-Virus',
  t_iconpowers_birdsoftorment: 'IconPowers_birdsOfTorment', t_iconpowers_reignofdarkness: 'IconPowers_reignOfDarkness',
  t_iconpowers_executioner: 'IconPowers_guardiaCompagnia', t_ui_iconpowers_drones: 'IconPowers_eyesInTheSky',
  iconpowers_hiddenpursuit_active: 'IconPowers_hiddenPursuit', iconpowers_k34: 'IconPowers_playtimesOver',
  t_ui_iconpowers_headform_k41: 'IconPowers_HeadForm_K41', iconpowers_dashcommand_k38: 'IconPowers_K38_dashCommand',
  iconpowers_throwaxe_k40: 'IconPowers_throw'
};
// pages that are lists, not one thing: their picture belongs to something else
const LIST_PAGES = new Set(['Powers', 'Perks', 'Add-ons', 'Addons', 'Items', 'Killers', 'Survivors', 'Offerings']);
const camel = name => String(name || '').replace(/[’'`]/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w, i) => i ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase()).join('');
const ICONS_V = 2; // bump to throw away cached power icons (0.11 fixed the bear-trap ones)
const isImg = b => b && b.length > 64 && ((b[0] === 0x89 && b[1] === 0x50) || (b[0] === 0xff && b[1] === 0xd8) || (b.slice(0, 4).toString() === 'RIFF'));
const safe = key => String(key).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 120);

/* Follows MediaWiki's normalized + redirects lists so each asked title maps to its final page. */
function finalTitles(q) {
  const m = {}; for (const n of q.normalized || []) m[n.from] = n.to;
  const rd = {}; for (const r of q.redirects || []) rd[r.from] = r.to;
  return t => { let x = m[t] || t; for (let i = 0; i < 3 && rd[x]; i++) x = rd[x]; return x; };
}

class Icons {
  constructor(dir, fetchImpl) {
    this.dir = dir; this.fetch = fetchImpl; this.mapFile = path.join(dir, 'map.json');
    try { this.map = JSON.parse(fs.readFileSync(this.mapFile, 'utf8')); } catch (_) { this.map = {}; }
    if (this.map.__v !== ICONS_V) { // older versions could have saved the Trapper's bear trap for other killers' powers
      for (const k of Object.keys(this.map)) if (k.startsWith('power:')) { delete this.map[k]; try { fs.unlinkSync(path.join(dir, safe(k))); } catch (_) { /* not there */ } }
      this.map.__v = ICONS_V; this.saveMap();
    }
  }
  saveMap() { try { fs.mkdirSync(this.dir, { recursive: true }); fs.writeFileSync(this.mapFile, JSON.stringify(this.map)); } catch (_) { /* best effort */ } }
  async wiki(params) {
    const body = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...params }).toString();
    const r = await this.fetch(WIKI, { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body });
    if (!r.ok) throw new Error('wiki ' + r.status);
    return (await r.json()).query || {};
  }
  /* entries: [{ key, img, name }] -> fills this.map[key] = thumbnail URL (or null + time, retried after a week). */
  async resolve(entries) {
    const now = Date.now();
    const todo = entries.filter(e => e && e.key && !(this.map[e.key] && (this.map[e.key].u || now - this.map[e.key].t < WEEK)));
    for (let i = 0; i < todo.length; i += 16) { // up to 3 file names each: the wiki takes 50 titles per request
      const batch = todo.slice(i, i + 16), found = {}, order = new Map();
      // 1) the icon's own file name
      // (powers: the wiki's own name for that file first, then the game's, then IconPowers_<powerName>)
      const ft = {}; for (const e of batch) {
        const b = String(e.img || '').split('/').pop().toLowerCase(), isPower = e.key.startsWith('power:');
        const names = [isPower && POWER_FILES[b], e.img, isPower && e.name && 'IconPowers_' + camel(e.name)].filter(Boolean);
        for (const n of names) { const t = fileTitle(n); if (t && !ft[t]) { ft[t] = e.key; } }
        order.set(e, names.map(fileTitle));
      }
      if (Object.keys(ft).length) {
        const q = await this.wiki({ titles: Object.keys(ft).join('|'), prop: 'imageinfo', iiprop: 'url', iiurlwidth: String(SIZE) });
        const fin = finalTitles(q), byTitle = {}; for (const p of q.pages || []) if (p.imageinfo && p.imageinfo[0]) byTitle[p.title] = p.imageinfo[0].thumburl || p.imageinfo[0].url;
        for (const e of batch) for (const t of order.get(e)) { const u = byTitle[fin(t)]; if (u && ft[t] === e.key) { found[e.key] = u; break; } }
      }
      // 2) the picture on the wiki page with the same name
      const pt = {}; for (const e of batch) if (!found[e.key]) { const t = pageTitle(e.name); if (t) pt[t] = e.key; }
      if (Object.keys(pt).length) {
        const q = await this.wiki({ titles: Object.keys(pt).join('|'), redirects: '1', prop: 'pageimages', piprop: 'thumbnail', pithumbsize: String(SIZE) });
        const fin = finalTitles(q), byTitle = {}; for (const p of q.pages || []) if (p.thumbnail) byTitle[p.title] = p.thumbnail.source;
        for (const [t, key] of Object.entries(pt)) { const f = fin(t), u = byTitle[f]; if (u && !LIST_PAGES.has(f)) found[key] = u; }
      }
      for (const e of batch) this.map[e.key] = found[e.key] ? { u: found[e.key] } : { u: null, t: now };
    }
    if (todo.length) this.saveMap();
  }
  /* entries -> { key: data URL | null }, downloading what isn't on disk yet (4 at a time). */
  async get(entries) {
    const out = {};
    const need = entries.filter(e => { try { const b = fs.readFileSync(path.join(this.dir, safe(e.key))); if (isImg(b)) { out[e.key] = 'data:image/png;base64,' + b.toString('base64'); return false; } } catch (_) { /* not yet */ } return true; });
    if (!need.length) return out;
    try { await this.resolve(need); } catch (_) { /* offline: placeholders this time */ }
    let i = 0;
    const worker = async () => {
      while (i < need.length) {
        const e = need[i++], m = this.map[e.key];
        if (!m || !m.u) { out[e.key] = null; continue; }
        try {
          const r = await this.fetch(m.u, { headers: { 'User-Agent': UA } });
          const b = Buffer.from(await r.arrayBuffer());
          if (!r.ok || !isImg(b) || b.length > 1.5e6) throw new Error('bad image');
          fs.mkdirSync(this.dir, { recursive: true }); fs.writeFileSync(path.join(this.dir, safe(e.key)), b);
          out[e.key] = 'data:image/png;base64,' + b.toString('base64');
        } catch (_) { out[e.key] = null; }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    return out;
  }
}

module.exports = { Icons, fileTitle, pageTitle, POWER_FILES, camel };
