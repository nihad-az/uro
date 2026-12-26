/* Uro in the browser (urowesk.com/uro/web/): the same window and core as the app, with the browser standing in
   for the computer (the app's version of this file is src/core/tauri.js).
   - Logs and settings: localStorage, this browser only. Shared with the adept checklist (web/data.js).
   - Queue times and pictures come straight from their sources. Codes, game data, the Shrine and the channel's
     newest video come from the repo's "data" branch, which .github/workflows/data.yml refreshes: those sites
     don't let other web pages read them.
   - Only in the app: hotkeys while DBD is open, the OBS overlay, Steam sync, Spotify, start with the computer. */
(function () {
  'use strict';
  const KEY = 'uro-web-v1', MAIN = 'uro/uro-data.json', DOCS = 'docs/';
  const DATA = 'https://raw.githubusercontent.com/nihad-az/uro/data/';
  const M = window.UroMods, V = window.URO_WEB.version;
  if (location.hash === '#overlay-setup') history.replaceState(null, '', location.pathname);

  /* bigger things (game data, icon addresses) go to IndexedDB; without it they last until the tab closes */
  const mem = new Map();
  const db = new Promise(ok => { try { const r = indexedDB.open('uro-web', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch (_) { ok(null); } });
  const idb = async (mode, fn) => { const d = await db; if (!d) return undefined; return new Promise(ok => { try { const q = fn(d.transaction('files', mode).objectStore('files')); q.onsuccess = () => ok(q.result); q.onerror = () => ok(undefined); } catch (_) { ok(undefined); } }); };

  let save = '', blocked = false; // save: which half of a backup to hand over as a download ('json' or 'xlsx')
  function download(name, data) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  const picture = b64 => new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'image/png' });
  const from = url => { // sites that don't answer other web pages: our hourly copy
    const m = /^https:\/\/dbd\.tricky\.lol\/api\/(\w+)$/.exec(url);
    return m ? DATA + m[1] + '.json' : /^https:\/\/www\.youtube\.com\/feeds\//.test(url) ? DATA + 'youtube.xml' : url;
  };

  const sys = {
    join: (...p) => p.filter(x => x !== '' && x != null).join('/').replace(/\/+/g, '/'),
    fetch: async (url, o) => {
      o = o || {}; url = from(String(url));
      if (url.startsWith('https://deadbydaylight.wiki.gg/api.php')) url += '?origin=*';
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), o.timeout || 20000);
      try { return await fetch(url, { method: o.method || 'GET', body: o.body, headers: o.body ? { 'Content-Type': o.headers['Content-Type'] } : undefined, signal: ctl.signal, credentials: 'omit' }); }
      finally { clearTimeout(t); }
    },
    read: async p => {
      if (p === MAIN) { try { return localStorage.getItem(KEY); } catch (_) { blocked = true; return null; } }
      if (mem.has(p)) return mem.get(p);
      const x = await idb('readonly', s => s.get(p)); return x == null ? null : x;
    },
    write: async (p, data) => {
      if (p === MAIN) { try { localStorage.setItem(KEY, data); blocked = false; } catch (_) { blocked = true; } note(); return; }
      if (p.startsWith(DOCS)) { if (p.endsWith('.' + save)) download(p.split('/').pop(), data); return; }
      mem.set(p, data); await idb('readwrite', s => s.put(data, p));
    },
    remove: async p => { mem.delete(p); await idb('readwrite', s => s.delete(p)); },
    list: async () => [],
    copy: async () => {},
    image: async (p, url) => url || null // the browser keeps its own picture cache
  };

  const host = {
    info: async () => ({ version: V, os: 'web', dataDir: 'uro', docsDir: 'docs', installKind: 'web', web: true }),
    notify: async (title, body, url) => {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      const n = new Notification(title, { body, icon: '../../img/icon.png' }); n.onclick = () => { focus(); if (url) open(url, '_blank', 'noopener'); n.close(); };
    },
    setHotkeys: async () => [], onHotkey() {}, overlayPush: async () => {}, setPrefs: async () => {}, setStartup: async () => undefined,
    copyText: text => navigator.clipboard.writeText(text),
    copyPicture: png => navigator.clipboard.write([new ClipboardItem({ 'image/png': picture(png) })]),
    savePicture: async (name, png) => { download(name, picture(png)); return true; },
    openUrl: async url => { open(url, '_blank', 'noopener'); },
    reveal: async () => {}, openFolder: async () => {},
    pickBackup: () => new Promise(ok => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
      i.onchange = async () => { const f = i.files[0]; if (!f) return ok(null); mem.set('picked', await f.text()); ok('picked'); };
      i.oncancel = () => ok(null); i.click();
    }),
    updateCheck: async () => null, updateDownload: async () => {}, updateInstall: async () => {}, quit: async () => {},
    onBeforeQuit: fn => { addEventListener('pagehide', fn); document.addEventListener('visibilitychange', () => { if (document.hidden) fn(); }); }
  };

  M.feeds.fetchCodes = async () => {
    const r = await sys.fetch(DATA + 'codes.json').catch(() => null);
    if (!r || !r.ok) throw new Error('Couldn\'t load the codes. Try again in a bit.');
    return (await r.json()).list;
  };

  /* a first visit goes straight to the Log page; name and main are in the Theme tab */
  try { if (!localStorage.getItem(KEY)) localStorage.setItem(KEY, JSON.stringify({ matches: [], state: { settings: { nameAsked: true, asked: true, collapsed: { hotkeys: true } } } })); } catch (_) { blocked = true; }

  const ready = window.UroCore.start(sys, host), api = window.UroCore.lazyApi(ready);
  const withSave = (kind, fn) => async (...a) => { save = kind; try { return await fn(...a); } finally { save = ''; } };
  const backupNow = api.backupNow;
  api.backupNow = withSave('json', backupNow); api.openBackups = withSave('xlsx', backupNow);
  api.deleteLogs = withSave('json', api.deleteLogs); const wipe = withSave('json', api.wipe);
  api.wipe = async () => { const r = await wipe(), d = await api.get(); d.state.settings.nameAsked = d.state.settings.asked = true; await api.setState(d.state); return r; }; // no welcome questions here
  api.restoreBackup = withSave('json', api.restoreBackup);
  window.uro = api;

  /* the same data open in another tab (or ticked in the adept checklist): follow it */
  addEventListener('storage', e => {
    if (e.key !== KEY || !e.newValue) return;
    ready.then(x => {
      let d; try { d = JSON.parse(e.newValue); } catch (_) { return; }
      const s = x._debug.store.data, n = M.store.normalize(d);
      if (JSON.stringify([s.matches, s.state]) === JSON.stringify([n.matches, n.state])) return;
      s.matches = n.matches; s.state = n.state; x._debug.broadcast();
    });
  });

  // notifications need the browser's permission: asked when you tick one, never on arrival
  document.addEventListener('change', e => { if (/^(ntVideo|ntLive|codeAlerts|ntShrine)$/.test(e.target.id) && e.target.checked && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission(); });
  document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('main a[href^="https:"]'); if (a && !a.dataset.ext) { a.target = '_blank'; a.rel = 'noopener'; } }, true);
  function note() { const n = document.getElementById('webNote'); if (n) n.hidden = !blocked; }
  addEventListener('load', note);
})();
