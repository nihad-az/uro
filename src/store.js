/* Local storage: one JSON file in the app's data folder (%APPDATA%\Uro\uro-data.json).
   Writes go to a temp file first, then replace the real file, so a crash can't corrupt it. */
const fs = require('fs');
const path = require('path');
const L = require('./shared/logic');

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
  const installId = typeof raw.installId === 'string' && /^[0-9a-f-]{36}$/.test(raw.installId) ? raw.installId : require('crypto').randomUUID();
  const o = x => x && typeof x === 'object' ? x : null;
  const backup = o(raw.backup) && Number.isFinite(+raw.backup.t) ? { t: +raw.backup.t, file: String(raw.backup.file || ''), count: +raw.backup.count || 0 } : null;
  const shrine = o(raw.shrine) && Array.isArray(raw.shrine.perks) ? raw.shrine : null;
  const social = o(raw.social) ? { video: o(raw.social.video), live: raw.social.live || false, seenVideo: typeof raw.social.seenVideo === 'string' ? raw.social.seenVideo : null } : null;
  return { version: 1, installId, backup, shrine, social, matches, state: L.normState(raw.state), feeds, secret: { steamKey: typeof secret.steamKey === 'string' ? secret.steamKey.slice(0, 64) : '' } };
}

class Store {
  constructor(dir) {
    fs.mkdirSync(dir, { recursive: true });
    this.file = path.join(dir, 'uro-data.json');
    this.data = this.load();
  }
  load() {
    if (!fs.existsSync(this.file)) return normalize({});
    try { return normalize(JSON.parse(fs.readFileSync(this.file, 'utf8'))); }
    catch (e) {
      try { fs.copyFileSync(this.file, this.file + '.unreadable-' + Date.now()); } catch (_) { /* keep going */ }
      return normalize({});
    }
  }
  save() { clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 150); }
  flush() {
    clearTimeout(this.timer);
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data));
    fs.renameSync(tmp, this.file);
  }
}

module.exports = { Store, normalize };
