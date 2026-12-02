/* Character portraits (killers and survivors), sourced from the official Dead by Daylight Wiki (deadbydaylight.wiki.gg).
   Nothing is bundled with Uro: a portrait is downloaded the first time that killer is picked,
   saved in the user's data folder, and read from disk after that.
   Art © Behaviour Interactive, used under their fan-content guidelines (non-commercial). */
const fs = require('fs');
const path = require('path');

// Wiki file names in roster order: k0 = K01 (The Trapper) … k44 = K45 (The Terrifier); s0 = S01 (Dwight) … s54 = S55 (Sienna).
const FILES = ['TheTrapper', 'TheWraith', 'TheHillbilly', 'TheNurse', 'TheShape', 'TheHag', 'TheDoctor', 'TheHuntress', 'TheCannibal', 'TheNightmare',
  'ThePig', 'TheClown', 'TheSpirit', 'TheLegion', 'ThePlague', 'TheGhostFace', 'TheDemogorgon', 'TheOni', 'TheDeathslinger', 'TheExecutioner',
  'TheBlight', 'TheTwins', 'TheTrickster', 'TheNemesis', 'TheCenobite', 'TheArtist', 'TheOnryo', 'TheDredge', 'TheMastermind', 'TheKnight',
  'TheSkullMerchant', 'TheSingularity', 'TheXenomorph', 'TheGoodGuy', 'TheUnknown', 'TheLich', 'TheDarkLord', 'TheHoundmaster', 'TheGhoul', 'TheAnimatronic',
  'TheKrasue', 'TheFirst', 'TheSlasher', 'TheJudgment', 'TheTerrifier'];
const SFILES = [
  'DwightFairfield', 'MegThomas', 'ClaudetteMorel', 'JakePark', 'NeaKarlsson',
  'LaurieStrode', 'AceVisconti', 'BillOverbeck', 'FengMin', 'DavidKing',
  'QuentinSmith', 'DavidTapp', 'KateDenson', 'AdamFrancis', 'JeffJohansen',
  'JaneRomero', 'AshWilliams', 'NancyWheeler', 'SteveHarrington', 'YuiKimura',
  'ZarinaKassir', 'CherylMason', 'FelixRichter', 'ElodieRakoto', 'LeeYun-jin',
  'JillValentine', 'LeonScottKennedy', 'MikaelaReid', 'JonahVasquez', 'YoichiAsakawa',
  'HaddieKaur', 'AdaWong', 'RebeccaChambers', 'VittorioToscano', 'ThalitaLyra',
  'RenatoLyra', 'GabrielSoma', 'NicolasCage', 'EllenRipley', 'AlanWake',
  'SableWard', 'TheTroupe', 'LaraCroft', 'TrevorBelmont', 'TaurieCain',
  'OrelaRose', 'RickGrimes', 'MichonneGrimes', 'VeeBoonyasak', 'DustinHenderson',
  'Eleven', 'KwonTae-young', 'ShaneWiigwaas', 'AuroraStardotter', 'SiennaShaw'];
const SOURCE = { name: 'Dead by Daylight Wiki', url: 'https://deadbydaylight.wiki.gg/wiki/Killers' };

function fileName(id) {
  const m = /^([ks])(\d{1,2})$/.exec(String(id)); if (!m) return null;
  const list = m[1] === 'k' ? FILES : SFILES, i = +m[2]; if (i >= list.length) return null;
  return `${m[1].toUpperCase()}${String(i + 1).padStart(2, '0')}_${list[i]}_Portrait.png`;
}
const SIZES = { lg: 256, sm: 96 }; // lg: behind the streak ring; sm: the Theme tab's character grid
function url(id, size) {
  const f = fileName(id); // the wiki's thumbnails are plenty for a faint backdrop
  return f ? `https://deadbydaylight.wiki.gg/images/thumb/${f}/${SIZES[size] || 256}px-${f}` : null;
}
const isPng = b => b && b.length > 64 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;

class Portraits {
  constructor(dir, fetchImpl) { this.dir = dir; this.fetch = fetchImpl || globalThis.fetch; this.busy = new Map(); this.failed = new Map(); this.running = 0; this.waiting = []; }
  file(id, size) { const f = fileName(id); return f ? path.join(this.dir, (size === 'sm' ? 'sm-' : '') + f) : null; }
  /* Returns the PNG bytes of a character portrait, or null if it isn't available (offline, unknown id). */
  async buffer(id, size) {
    size = size === 'sm' ? 'sm' : 'lg';
    const file = this.file(id, size); if (!file) return null;
    try { const b = fs.readFileSync(file); if (isPng(b)) return b; } catch (_) { /* not cached yet */ }
    const key = id + ':' + size;
    if (this.failed.get(key) > Date.now() - 10 * 60 * 1000) return null; // don't hammer the wiki while offline
    if (!this.busy.has(key)) this.busy.set(key, this.slot(() => this.download(id, size, file, key)).finally(() => this.busy.delete(key)));
    return this.busy.get(key);
  }
  /* Same, as a data: URL for the app window. */
  async get(id, size) { const b = await this.buffer(id, size); return b ? 'data:image/png;base64,' + b.toString('base64') : null; }
  // at most 3 downloads at a time, so opening the character grid is gentle on the wiki
  slot(job) {
    return new Promise((resolve, reject) => {
      const run = () => { this.running++; job().then(resolve, reject).finally(() => { this.running--; const n = this.waiting.shift(); if (n) n(); }); };
      if (this.running < 3) run(); else this.waiting.push(run);
    });
  }
  async download(id, size, file, key) {
    try {
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 15000);
      const r = await this.fetch(url(id, size), { headers: { 'User-Agent': 'Uro/0.8 (DBD tracker by UroWesk; +https://urowesk.com)' }, signal: ctl.signal }).finally(() => clearTimeout(timer));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const b = Buffer.from(await r.arrayBuffer());
      if (!isPng(b) || b.length > 2e6) throw new Error('not a portrait');
      fs.mkdirSync(this.dir, { recursive: true });
      const tmp = file + '.tmp'; fs.writeFileSync(tmp, b); fs.renameSync(tmp, file);
      return b;
    } catch (_) { this.failed.set(key, Date.now()); return null; }
  }
}

module.exports = { Portraits, fileName, url, SOURCE, FILES, SFILES };
