/* The bridge between Uro's core (core.js) and the Rust side of the app (src-tauri).
   Only active inside the desktop app (window.__TAURI__); in a normal browser, such as the website's
   live demo, it does nothing and the window runs on its preview data. */
(function () {
  'use strict';
  const T = window.__TAURI__;
  if (!T || !T.core || !window.UroCore) return;
  const inv = (cmd, args) => T.core.invoke(cmd, args || {});
  const err = e => new Error(typeof e === 'string' ? e : (e && e.message) || String(e));
  const call = (cmd, args) => inv(cmd, args).catch(e => { throw err(e); });
  const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
  let SEP = '/';

  /* files, web requests and cached pictures (paths are checked on the Rust side: Uro's own folders only) */
  const sys = {
    join: (...p) => p.filter(x => x !== '' && x != null).map(String).join(SEP).replace(/[\\/]+/g, SEP),
    fetch: async (url, o) => {
      o = o || {};
      const r = await call('http', { url: String(url), method: o.method || 'GET', headers: o.headers || {}, body: o.body == null ? null : String(o.body), timeoutMs: o.timeout || 20000 });
      return { ok: r.status >= 200 && r.status < 300, status: r.status, retryAfter: r.retry_after || 0, text: async () => r.body, json: async () => JSON.parse(r.body) };
    },
    read: path => call('fs_read', { path }),
    write: (path, data) => typeof data === 'string' ? call('fs_write', { path, text: data }) : call('fs_write_b64', { path, b64: b64(data) }),
    remove: path => call('fs_remove', { path }),
    list: dir => call('fs_list', { dir }),
    copy: (from, to) => call('fs_copy', { from, to }),
    image: (path, url, max) => call('image', { path, url: url || null, max: Math.round(max || 2e6) })
  };

  /* everything else the computer does for Uro */
  const host = {
    info: async () => { const i = await call('app_info'); SEP = i.sep || '/'; return i; },
    notify: (title, body, url) => call('notify', { title, body, url: url || null }),
    setHotkeys: keys => call('set_hotkeys', { keys }),
    onHotkey: cb => T.event.listen('uro-hotkey', e => cb(e.payload)),
    copyText: text => call('copy_text', { text }),
    copyPicture: png => call('copy_picture', { png }),
    savePicture: (name, png) => call('save_picture', { name, png }),
    openUrl: url => call('open_url', { url }),
    reveal: path => call('reveal', { path }),
    openFolder: path => call('open_folder', { path }),
    pickBackup: dir => call('pick_backup', { dir }),
    overlayPush: json => call('overlay_push', { json }),
    setPrefs: p => call('set_prefs', { closeToTray: !!p.closeToTray }),
    setStartup: on => call('set_startup', { on: !!on }),
    updateCheck: () => call('update_check'),
    updateDownload: async onPct => {
      const un = await T.event.listen('uro-update-progress', e => onPct(e.payload));
      try { await call('update_download'); } finally { un(); }
    },
    updateInstall: () => call('update_install'),
    // the Spotify panel: read from the Spotify app through the computer's own media controls (nothing online)
    mediaWatch: on => call('media_watch', { on: !!on }),
    mediaCmd: (action, value) => call('media_cmd', { action, value: value == null ? null : String(value) }),
    mediaOpen: () => call('media_open'),
    mediaSearch: query => call('media_search', { query: String(query || '') }),
    onMedia: cb => { T.event.listen('uro-media', e => cb(e.payload)); T.event.listen('uro-media-error', e => cb(null, String(e.payload))); },
    quit: () => call('quit_now'),
    // the tray's Quit (and the OS shutting down) asks the window to save first
    onBeforeQuit: fn => T.event.listen('uro-before-quit', async () => { try { await fn(); } catch (_) { /* quit anyway */ } call('quit_now').catch(() => {}); })
  };

  const ready = window.UroCore.start(sys, host);
  ready.catch(e => {
    console.error(e);
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:#111214;color:#eee;font:16px system-ui;padding:40px;text-align:center';
    d.textContent = 'Uro couldn\'t start: ' + (e && e.message ? e.message : e) + '. Your data is safe; try restarting Uro.';
    (document.body || document.documentElement).appendChild(d);
  });
  window.uro = window.UroCore.lazyApi(ready);

  /* links open in the browser, never inside Uro's window */
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || a.hasAttribute('data-ext')) return; // [data-ext] links are opened by app.js
    const href = a.getAttribute('href');
    if (/^https?:\/\//i.test(href)) { e.preventDefault(); if (/^https:\/\//i.test(href)) call('open_url', { url: href }).catch(() => {}); }
  }, true);
  window.open = url => { if (/^https:\/\//i.test(String(url))) call('open_url', { url: String(url) }).catch(() => {}); return null; };
})();
