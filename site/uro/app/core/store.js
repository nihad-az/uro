/* Local storage: one JSON file in the app's data folder (%APPDATA%\Uro\uro-data.json on Windows,
   ~/.config/Uro on Linux). It lives outside the program folder, so updates never touch it: the new version
   reads the same file, and normalize() moves older data to the new shape (nothing is dropped on purpose).
   As a safety net, the first time a new version opens the file it keeps a copy as it was
   ("uro-data from 0.10.0.json", the newest 3 are kept).
   Writes go to a temp file first, then replace the real file, so a crash can't corrupt it (done by sys.write). */
(function (root, name, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require);
  else { const M = root.UroMods = root.UroMods || {}; M[name] = factory(p => { const n = String(p).replace(/^.*\//, '').replace(/\.js$/, ''); return M[n] || root['Uro' + n[0].toUpperCase() + n.slice(1)]; }); }
})(typeof self !== 'undefined' ? self : this, 'store', function (require) {
const L = require('../shared/logic.js');
const uuid = () => {
  if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  const b = new Uint8Array(16); crypto.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

function normalize(raw) {
  raw = raw && typeof raw === 'object' ? raw : {};
  const matches = (Array.isArray(raw.matches) ? raw.matches : []).map(L.cleanMatch).filter(Boolean).sort((a, b) => a.t - b.t);
  const secret = raw.secret && typeof raw.secret === 'object' ? raw.secret : {};
  const f = raw.feeds && typeof raw.feeds === 'object' ? raw.feeds : {};
  const feeds = {
    codes: f.codes && Array.isArray(f.codes.list) ? { list: f.codes.list, t: +f.codes.t || 0, error: null } : { list: [], t: 0, error: null },
    queues: f.queues && f.queues.data ? { data: f.queues.data, t: +f.queues.t || 0, error: null } : { data: null, t: 0, error: null },
    seen: Array.isArray(f.seen) ? f.seen.filter(x => typeof x === 'string').slice(-500) : null
  };
  const installId = typeof raw.installId === 'string' && /^[0-9a-f-]{36}$/.test(raw.installId) ? raw.installId : uuid();
  const o = x => x && typeof x === 'object' ? x : null;
  const backup = o(raw.backup) && Number.isFinite(+raw.backup.t) ? { t: +raw.backup.t, file: String(raw.backup.file || ''), count: +raw.backup.count || 0 } : null;
  const shrine = o(raw.shrine) && Array.isArray(raw.shrine.perks) ? raw.shrine : null;
  const social = o(raw.social) ? { video: o(raw.social.video), live: raw.social.live || false, seenVideo: typeof raw.social.seenVideo === 'string' ? raw.social.seenVideo : null } : null;
  const appVersion = typeof raw.appVersion === 'string' ? raw.appVersion.slice(0, 20) : null;
  return { version: 1, appVersion, installId, backup, shrine, social, matches, state: L.normState(raw.state), feeds, secret: { steamKey: typeof secret.steamKey === 'string' ? secret.steamKey.slice(0, 64) : '' } };
}

class Store {
  constructor(sys, dir) { this.sys = sys; this.dir = dir; this.file = sys.join(dir, 'uro-data.json'); this.data = null; this.timer = null; this.writing = Promise.resolve(); }
  /* Opens the data file (or starts fresh). The first start of a new version keeps a copy of the old file. */
  static async open(sys, dir, appVersion) {
    const s = new Store(sys, dir), raw = await s.load();
    if (appVersion && s.data.appVersion !== appVersion) { // first start after an update (or ever)
      if (raw != null) await s.keepCopy(s.data.appVersion || 'before ' + appVersion);
      s.data.appVersion = appVersion; await s.flush();
    }
    return s;
  }
  async keepCopy(from) {
    try {
      const raw = await this.sys.read(this.file); if (raw == null) return;
      await this.sys.write(this.sys.join(this.dir, `uro-data from ${String(from).replace(/[^\w. -]/g, '')}.json`), raw);
      const old = (await this.sys.list(this.dir)).filter(e => /^uro-data from .*\.json$/.test(e.name)).sort((a, b) => b.mtime - a.mtime).slice(3);
      for (const x of old) await this.sys.remove(this.sys.join(this.dir, x.name));
    } catch (_) { /* best effort: the data file itself is untouched */ }
  }
  async load() {
    const raw = await this.sys.read(this.file);
    if (raw == null) { this.data = normalize({}); return null; }
    try { this.data = normalize(JSON.parse(raw)); }
    catch (e) {
      try { await this.sys.write(this.file + '.unreadable-' + Date.now(), raw); } catch (_) { /* keep going */ }
      this.data = normalize({});
    }
    return raw;
  }
  save() { clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 150); }
  /* Writes now (in order, one at a time). Resolves when it's on disk. */
  flush() {
    clearTimeout(this.timer); this.timer = null;
    const text = JSON.stringify(this.data);
    this.writing = this.writing.catch(() => {}).then(() => this.sys.write(this.file, text));
    return this.writing;
  }
}

  return { Store, normalize };
});
