/* Character portraits (killers and survivors), sourced from the official Dead by Daylight Wiki (deadbydaylight.wiki.gg).
   Nothing is bundled with Uro: a portrait is downloaded the first time that killer is picked,
   saved in the user's data folder, and read from disk after that.
   Art © Behaviour Interactive, used under their fan-content guidelines (non-commercial). */
(function (root, name, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require);
  else { const M = root.UroMods = root.UroMods || {}; M[name] = factory(p => { const n = String(p).replace(/^.*\//, '').replace(/\.js$/, ''); return M[n] || root['Uro' + n[0].toUpperCase() + n.slice(1)]; }); }
})(typeof self !== 'undefined' ? self : this, 'portraits', function (require) {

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

/* Saved as portraits/<id>.png (lg) and portraits/sm-<id>.png, which is also where the OBS overlay server
   (Rust) looks for /portrait/<id>. Portraits the Electron version saved under the wiki's file name are reused. */
class Portraits {
  constructor(sys, dir) { this.sys = sys; this.dir = dir; this.busy = new Map(); this.failed = new Map(); this.running = 0; this.waiting = []; }
  file(id, size) { return /^[ks]\d{1,2}$/.test(String(id)) && fileName(id) ? this.sys.join(this.dir, (size === 'sm' ? 'sm-' : '') + id + '.png') : null; }
  oldFile(id, size) { const f = fileName(id); return f ? this.sys.join(this.dir, (size === 'sm' ? 'sm-' : '') + f) : null; }
  /* A character portrait as a data: URL for the window, or null if it isn't available (offline, unknown id). */
  async get(id, size) {
    size = size === 'sm' ? 'sm' : 'lg';
    const file = this.file(id, size); if (!file) return null;
    const have = await this.sys.image(file, null).catch(() => null); if (have) return have;
    const old = await this.sys.image(this.oldFile(id, size), null).catch(() => null);
    if (old) { this.sys.copy(this.oldFile(id, size), file).catch(() => {}); return old; }
    const key = id + ':' + size;
    if (this.failed.get(key) > Date.now() - 10 * 60 * 1000) return null; // don't hammer the wiki while offline
    if (!this.busy.has(key)) this.busy.set(key, this.slot(() => this.download(id, size, file, key)).finally(() => this.busy.delete(key)));
    return this.busy.get(key);
  }
  // at most 3 downloads at a time, so opening the character grid is gentle on the wiki
  slot(job) {
    return new Promise((resolve, reject) => {
      const run = () => { this.running++; job().then(resolve, reject).finally(() => { this.running--; const n = this.waiting.shift(); if (n) n(); }); };
      if (this.running < 3) run(); else this.waiting.push(run);
    });
  }
  async download(id, size, file, key) {
    const u = await this.sys.image(file, url(id, size), 2e6).catch(() => null);
    if (!u) this.failed.set(key, Date.now());
    return u;
  }
}

  return { Portraits, fileName, url, SOURCE, FILES, SFILES };
});
