/* Watches a screenshot folder (for example Steam's DBD screenshot folder) and reports new images.
   Only reads file names and dates in the folder you choose; it never touches the game. */
const fs = require('fs');
const path = require('path');

const IMG = /\.(png|jpe?g|bmp|webp)$/i;

class Watcher {
  constructor(onShot) { this.onShot = onShot; this.w = null; this.dir = ''; this.active = false; this.seen = new Set(); this.timers = new Map(); }
  start(dir) {
    this.stop();
    if (!dir || !fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return false;
    this.dir = dir;
    try { for (const f of fs.readdirSync(dir)) this.seen.add(path.join(dir, f)); } catch (_) { /* empty folder */ }
    this.w = fs.watch(dir, { persistent: false }, (_ev, name) => {
      if (!name || !IMG.test(String(name))) return;
      const file = path.join(dir, String(name));
      clearTimeout(this.timers.get(file));
      this.timers.set(file, setTimeout(() => {
        this.timers.delete(file);
        fs.stat(file, (err, st) => {
          if (err || !st.isFile() || this.seen.has(file)) return;
          if (Date.now() - st.mtimeMs > 120000) return; // ignore old files being moved in
          this.seen.add(file);
          this.onShot(file);
        });
      }, 800));
    });
    this.w.on('error', () => this.stop());
    this.active = true;
    return true;
  }
  stop() {
    if (this.w) { try { this.w.close(); } catch (_) { /* already closed */ } }
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear(); this.w = null; this.active = false;
  }
}

module.exports = { Watcher };
