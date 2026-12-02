/* Steam adept sync.
   Default: reads the player's public DBD achievement page as XML (no API key needed;
   Steam privacy setting "Game details" must be Public).
   Optional: the player's own Steam Web API key, used if the public page can't be read. */
(function (root, name, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require);
  else { const M = root.UroMods = root.UroMods || {}; M[name] = factory(p => { const n = String(p).replace(/^.*\//, '').replace(/\.js$/, ''); return M[n] || root['Uro' + n[0].toUpperCase() + n.slice(1)]; }); }
})(typeof self !== 'undefined' ? self : this, 'steam', function (require) {
const R = require('../shared/roster');

const APP_ID = 381210; // Dead by Daylight on Steam
let F = (u, o) => globalThis.fetch(u, o);
const setFetch = f => { F = f; };

function parseProfile(input) {
  const s = String(input || '').trim();
  let m;
  if (/^\d{17}$/.test(s)) return { id64: s };
  if ((m = s.match(/steamcommunity\.com\/profiles\/(\d{17})/i))) return { id64: m[1] };
  if ((m = s.match(/steamcommunity\.com\/id\/([A-Za-z0-9_-]{2,64})/i))) return { vanity: m[1] };
  if (/^[A-Za-z0-9_-]{2,64}$/.test(s)) return { vanity: s };
  throw new Error('That doesn\'t look like a Steam profile link. Paste the link from your Steam profile page.');
}

const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]/g, '');

// Names Steam uses that don't map one-to-one from first names.
const ALIASES = { david: 's9', king: 's9', tapp: 's11', detectivetapp: 's11', cage: 's37', nicolascage: 's37', leon: 's26', leonkennedy: 's26', troupe: 's41', aestri: 's41', baermar: 's41', aestribaermar: 's41', pyramidhead: 'k19', ghostface: 'k15', chucky: 'k33', vecna: 'k35', dracula: 'k36', wesker: 'k28', jason: 'k42', art: 'k44', artheclown: 'k44', jill: 's25', ada: 's31' };

let INDEX = null;
function buildIndex() {
  const map = new Map(); // key -> Set(ids)
  const add = (k, id) => { if (!k) return; if (!map.has(k)) map.set(k, new Set()); map.get(k).add(id); };
  for (const id of R.ids('k')) { const c = R.CH[id]; add(norm(c.title), id); if (c.sub && !c.sub.includes(',')) add(norm(c.sub), id); }
  for (const id of R.ids('s')) { const n = R.CH[id].name; add(norm(n), id); const parts = n.replace(/^The\s+/, '').split(/\s+/); add(norm(parts[0]), id); if (parts.length > 1) add(norm(parts[parts.length - 1]), id); }
  INDEX = map;
}
function lookup(adeptName) {
  if (!INDEX) buildIndex();
  const key = norm(String(adeptName).replace(/^adept\s+/i, ''));
  if (ALIASES[key]) return ALIASES[key];
  const hit = INDEX.get(key);
  return hit && hit.size === 1 ? [...hit][0] : null;
}

function parseAchievementXml(xml) {
  if (!/<playerstats/i.test(xml)) {
    if (/private/i.test(xml)) throw new Error('Your Steam game details are private. In Steam, set Privacy Settings > Game details to Public, then sync again.');
    throw new Error('Steam didn\'t return achievement data for that profile.');
  }
  const out = [];
  const re = /<achievement\b([^>]*)>([\s\S]*?)<\/achievement>/gi;
  let m;
  while ((m = re.exec(xml))) {
    const attrs = m[1], body = m[2];
    const closed = /closed\s*=\s*"1"/i.test(attrs);
    const nm = body.match(/<name>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/name>/i);
    if (nm) out.push({ name: nm[1].trim(), achieved: closed });
  }
  if (!out.length) throw new Error('Steam returned no Dead by Daylight achievements. Is DBD on this account and are game details public?');
  return out;
}

function mapAdepts(list) {
  const adepts = list.filter(a => /^adept\s+/i.test(a.name));
  const matched = [], unmatched = [];
  for (const a of adepts) {
    const id = lookup(a.name);
    if (!id) { unmatched.push(a.name); continue; }
    if (a.achieved) matched.push(id);
  }
  return { matched: [...new Set(matched)], unmatched, unlockedAdepts: adepts.filter(a => a.achieved).length, totalAdepts: adepts.length };
}

async function getText(url) {
  let r;
  try { r = await F(url, { headers: { 'User-Agent': 'Uro (+https://urowesk.com)' }, timeout: 15000 }); }
  catch (e) { throw new Error('Couldn\'t reach Steam. Check your internet connection and try again.'); }
  if (!r.ok) throw new Error('Steam answered with error ' + r.status + '. Try again in a minute.');
  return r.text();
}
async function getJson(url) { return JSON.parse(await getText(url)); }

async function viaXml(p) {
  const base = p.id64 ? `https://steamcommunity.com/profiles/${p.id64}` : `https://steamcommunity.com/id/${encodeURIComponent(p.vanity)}`;
  return parseAchievementXml(await getText(`${base}/stats/${APP_ID}/achievements/?xml=1&l=english`));
}
async function viaApi(p, key) {
  let id64 = p.id64;
  if (!id64) {
    const j = await getJson(`https://api.steampowered.com/ISteamUser/ResolveVanityURL/v1/?key=${encodeURIComponent(key)}&vanityurl=${encodeURIComponent(p.vanity)}`);
    if (!j.response || j.response.success !== 1) throw new Error('Steam couldn\'t find that profile name.');
    id64 = j.response.steamid;
  }
  const j = await getJson(`https://api.steampowered.com/ISteamUserStats/GetPlayerAchievements/v1/?appid=${APP_ID}&key=${encodeURIComponent(key)}&steamid=${id64}&l=english`);
  const ps = j.playerstats || {};
  if (!ps.success) throw new Error(ps.error || 'Steam refused the achievement request.');
  return (ps.achievements || []).map(a => ({ name: a.name || a.apiname, achieved: a.achieved === 1 }));
}

async function syncSteam({ profile, key }) {
  const p = parseProfile(profile);
  let list, firstErr;
  try { list = await viaXml(p); } catch (e) { firstErr = e; }
  if (!list && key) list = await viaApi(p, key);
  if (!list) throw firstErr;
  return mapAdepts(list);
}

  return { setFetch, syncSteam, parseProfile, parseAchievementXml, mapAdepts, lookup };
});
