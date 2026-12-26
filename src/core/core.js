/* Uro's core: everything the Electron main process used to do, now running inside the app window.
   Local data, Steam sync, global hotkeys, the OBS overlay, community feeds, the Shrine, UroWesk alerts,
   backups and updates. It talks to the computer only through two small objects:
     sys  - files, web requests and cached pictures (see tauri.js; test/node-sys.js in the tests)
     host - everything else the OS does: notifications, hotkeys, links, clipboard, file picker,
            the overlay server, start with the computer, updates (see tauri.js)
   and gives the window the same window.uro API the Electron preload did. */
(function (root) {
  'use strict';
  const M = root.UroMods || {};
  const L = root.UroLogic, R = root.UroRoster;
  const DAY = 24 * 60 * 60 * 1000;

  async function start(sys, host) {
    const { Store, normalize } = M.store, feeds = M.feeds, backups = M.backups, CFG = M.config;
    const info = await host.info(); // { version, os: 'windows'|'linux', dataDir, docsDir, overlayUrl, installKind, startup }
    const lyrics = new M.lyrics.Lyrics(sys.fetch, info.version);
    feeds.setFetch(sys.fetch); M.steam.setFetch(sys.fetch);
    const store = await Store.open(sys, info.dataDir, info.version);
    const portraits = new M.portraits.Portraits(sys, sys.join(info.dataDir, 'portraits'));
    const dbd = new M.dbd.Dbd(sys, sys.join(info.dataDir, 'game-data'));
    const icons = new M.icons.Icons(sys, sys.join(info.dataDir, 'icons'));
    const backupDir = sys.join(info.docsDir, 'Uro Backups');
    let hotkeyErrors = [], steamBusy = false, steamTimer = null, shrineTimer = null, shrineErr = null, updateState = null, startup = info.startup;
    const listeners = [], timers = [];
    // first start of this version on this computer: Linux has no installer checkbox, so start-with-the-computer
    // is switched on here for the AppImage and the .deb (Windows: the installer's ticked box). Settings can turn it off.
    let firstToast = null;
    if (!store.data.state.settings.startupAsked) {
      store.data.state.settings.startupAsked = true; store.save();
      if ((info.installKind === 'appimage' || info.installKind === 'deb') && !startup) {
        try { startup = await host.setStartup(true); if (startup) firstToast = 'Uro now starts with your computer, in the tray. You can change that in Settings.'; } catch (_) { /* leave it off */ }
      }
    }

    const publicData = () => ({ matches: store.data.matches, state: store.data.state });
    const appData = () => ({
      ...publicData(), feeds: { codes: store.data.feeds.codes, queues: store.data.feeds.queues, sources: feeds.SOURCES, regions: feeds.REGIONS },
      hasKey: !!store.data.secret.steamKey, overlay: info.overlayUrl || null, hotkeyErrors, dataFile: store.file,
      social: store.data.social ? { video: store.data.social.video, live: store.data.social.live } : null,
      backup: store.data.backup, backupDir, shrine: store.data.shrine, shrineErr, dbdSource: M.dbd.SOURCE, version: info.version,
      update: updateState, usageOn: !!CFG.statsApi, os: info.os, startup,
      spotify: host.mediaWatch ? { installed: !!info.spotify } : null // null: no Spotify panel here (the website demo)
    });
    let pushTimer = null, pushed = '';
    function broadcast(meta) {
      const d = appData();
      for (const cb of listeners) { try { cb(d, meta || null); } catch (e) { console.error(e); } }
      // the OBS overlay gets only what its card shows, when that changed; a moment later, so a burst of changes is one push
      if (info.overlayUrl) { clearTimeout(pushTimer); pushTimer = setTimeout(() => { const j = JSON.stringify(L.overlayData(store.data)); if (j !== pushed) { pushed = j; host.overlayPush(j).catch(() => { pushed = ''; }); } }, 60); }
    }
    const notify = (body, title, url) => host.notify(title || 'Uro', String(body || ''), url || null).catch(() => {});

    function addMatch(input) {
      const c = R.CH[input && input.c];
      if (!c) return { ok: false, error: 'Unknown character.' };
      const res = L.applyAdd(store.data, { c: c.id, a: !!input.a, k: input.k, e: input.e, mode: input.mode, n: input.n, p: input.p, pc: input.pc, q: input.q });
      if (!res) return { ok: false, error: 'Couldn\'t log that match.' };
      store.save();
      broadcast({ toast: res.toast, milestone: res.milestone });
      return { ok: true, toast: res.toast };
    }

    /* ---- global hotkeys (work while DBD is focused) ----
       Ctrl+Alt+0-4 (top row or numpad) = kills; 5-8 too in 2v8 duo mode. Ctrl+Alt+E / D = escaped / died;
       in squad mode Ctrl+Alt+Shift+0-4 = how many of the squad escaped. U = undo, A = adept mode. */
    let hotkeyMap = {};
    async function registerHotkeys() {
      hotkeyMap = {}; hotkeyErrors = [];
      if (!store.data.state.settings.hotkeys) { await host.setHotkeys([]).catch(() => []); return; }
      const st = () => store.data.state.settings;
      const killer = k => () => {
        if (st().mode.k === 'duo') return { c: st().last.k, k, mode: 'duo', p: st().duo.name, pc: st().duo.c };
        return k <= 4 ? { c: st().last.k, k } : null;
      };
      const keys = {};
      for (let k = 0; k <= 8; k++) { keys[String(k)] = killer(k); keys['num' + k] = killer(k); }
      keys.E = () => ({ c: st().last.s, e: true }); keys.D = () => ({ c: st().last.s, e: false });
      for (let n = 0; n <= 4; n++) for (const key of ['Shift+' + n, 'Shift+num' + n]) keys[key] = () => ({ c: st().last.s, mode: 'squad', n, q: st().squad.names });
      for (const [k, make] of Object.entries(keys)) hotkeyMap['CommandOrControl+Alt+' + k] = () => { const m = make(); if (!m) return; const r = addMatch({ ...m, a: st().adeptMode }); if (r.ok) notify(r.toast); };
      hotkeyMap['CommandOrControl+Alt+U'] = () => { const m = store.data.matches.pop(); if (m) { store.save(); broadcast({ toast: 'Last trial removed' }); notify('Last trial removed'); } };
      hotkeyMap['CommandOrControl+Alt+A'] = () => { st().adeptMode = !st().adeptMode; store.save(); broadcast({ toast: 'Adept mode ' + (st().adeptMode ? 'on' : 'off') }); notify('Adept mode ' + (st().adeptMode ? 'on' : 'off')); };
      const failed = await host.setHotkeys(Object.keys(hotkeyMap)).catch(() => Object.keys(hotkeyMap));
      hotkeyErrors = (failed || []).filter(acc => !/num|Shift|\+[5-8]$/.test(acc)); // only report the main keys
    }
    host.onHotkey(acc => { const f = hotkeyMap[acc]; if (f) f(); });

    /* ---- Steam ---- */
    async function runSteamSync(quiet) {
      const profile = store.data.state.settings.steam.profile;
      if (!profile) return { ok: false, error: 'Add your Steam profile link first.' };
      if (steamBusy) return { ok: false, error: 'A sync is already running.' };
      steamBusy = true;
      try {
        const r = await M.steam.syncSteam({ profile, key: store.data.secret.steamKey });
        const st = store.data.state;
        let added = 0;
        for (const id of r.matched) if (!st.adepts[id]) { st.adepts[id] = true; added++; }
        st.steamInfo = { t: Date.now(), unlocked: r.unlockedAdepts, total: r.totalAdepts, unmatched: r.unmatched.slice(0, 30), added, error: null };
        store.save();
        const toast = `Steam synced · ${r.matched.length} adepts unlocked${added ? ` · ${added} new` : ''}`;
        broadcast({ toast: quiet && !added ? null : toast });
        return { ok: true, toast };
      } catch (e) {
        store.data.state.steamInfo = { ...(store.data.state.steamInfo || {}), t: Date.now(), error: String(e.message || e) };
        store.save(); broadcast(quiet ? null : { toast: 'Steam sync failed' });
        return { ok: false, error: String(e.message || e) };
      } finally { steamBusy = false; }
    }
    function applySteamTimer() {
      clearInterval(steamTimer); steamTimer = null;
      const s = store.data.state.settings.steam;
      if (s.auto && s.profile) steamTimer = setInterval(() => runSteamSync(true), 30 * 60 * 1000);
    }

    /* ---- community feeds: codes (DBD Coupons) and queue times (Dead by Queue), codes cached for an hour, queue times for 2 minutes ---- */
    async function refreshCodes(manual) {
      const f = store.data.feeds;
      try {
        const list = await feeds.fetchCodes();
        if (!list.length && f.codes && f.codes.list && f.codes.list.length) throw new Error('DBD Coupons returned no codes; showing the saved list.');
        const fresh = f.seen ? list.filter(c => !f.seen.includes(c.code)) : [];
        f.codes = { list, t: Date.now(), error: null };
        f.seen = [...new Set([...(f.seen || []), ...list.map(c => c.code)])].slice(-500);
        store.save();
        if (fresh.length && store.data.state.settings.codeAlerts) notify(fresh.length === 1 ? `New DBD code: ${fresh[0].code} · ${fresh[0].reward}` : `${fresh.length} new DBD codes on DBD Coupons`);
        broadcast(manual ? { toast: `Codes updated from DBD Coupons · ${list.length} active` } : fresh.length ? { toast: `${fresh.length} new code${fresh.length > 1 ? 's' : ''} from DBD Coupons` } : null);
      } catch (e) { f.codes = { ...f.codes, error: String(e.message || e) }; broadcast(manual ? { toast: f.codes.error } : null); }
    }
    async function refreshQueues(manual) {
      const f = store.data.feeds;
      try { f.queues = { data: await feeds.fetchQueues(), t: Date.now(), error: null }; store.save(); broadcast(manual ? { toast: 'Queue times updated from Dead by Queue' } : null); }
      catch (e) { f.queues = { ...f.queues, error: String(e.message || e) }; broadcast(manual ? { toast: f.queues.error } : null); }
    }
    // checked every 30 seconds; a feed is fetched when its cache is old, at most once per retry gap (so being offline stays quiet)
    const tried = { codes: 0, queues: 0 };
    function refreshStaleFeeds() {
      const f = store.data.feeds, now = Date.now();
      if (feeds.isStale(f.codes, now) && now - tried.codes > 5 * 60 * 1000) { tried.codes = now; refreshCodes(false); }
      if (feeds.isStale(f.queues, now, feeds.QUEUE_MS) && now - tried.queues > feeds.QUEUE_MS - 5000) { tried.queues = now; refreshQueues(false); }
    }

    function applySettings() { registerHotkeys(); applySteamTimer(); host.setPrefs({ closeToTray: store.data.state.settings.tray !== false }).catch(() => {}); }

    /* ---- log backups (Documents › Uro Backups) ---- */
    async function makeBackup(why) {
      try { const b = await backups.write(sys, backupDir, store.data.matches, info.version, Date.now(), store.data.state); store.data.backup = b; store.save(); return { ok: true, ...b, why }; }
      catch (e) { return { ok: false, error: 'Couldn\'t save the backup: ' + (e.message || e) }; }
    }
    async function autoBackup() {
      if (info.web) return; // in a browser a backup is a download, so only when asked
      const b = store.data.backup;
      if (store.data.matches.length && (!b || Date.now() - b.t > DAY || b.count !== store.data.matches.length && Date.now() - b.t > DAY / 4)) { await makeBackup('daily'); broadcast(); }
    }

    /* ---- Shrine of Secrets: checked daily and right after it's due to change; a notification when it does ---- */
    async function checkShrine(manual) {
      try {
        const s = await dbd.shrine(), old = store.data.shrine;
        store.data.shrine = s; shrineErr = null; store.save();
        if (old && old.id !== s.id && store.data.state.settings.notify.shrine) notify('New Shrine of Secrets: ' + s.perks.map(p => p.n).join(', '));
        clearTimeout(shrineTimer);
        const wait = s.end + 5 * 60 * 1000 - Date.now(); // right after the reset
        if (wait > 0 && wait < 8 * DAY) shrineTimer = setTimeout(() => checkShrine(false), wait);
        broadcast(manual ? { toast: 'Shrine updated' } : null);
        return { ok: true };
      } catch (e) { shrineErr = e.message; broadcast(manual ? { toast: e.message } : null); return { ok: false, error: e.message }; }
    }

    /* ---- updates: the installed app downloads in the background, then "Restart to update";
            the portable .exe and the .deb get "Uro X is out" with a link to the download page ---- */
    let updBusy = false;
    async function checkUpdates() {
      if (info.web || updBusy || (updateState && updateState.state === 'ready')) return;
      updBusy = true;
      try {
        if (info.installKind === 'nsis' || info.installKind === 'appimage') {
          const u = await host.updateCheck();
          if (u && u.version) {
            updateState = { state: 'downloading', version: u.version, pct: 0 }; broadcast();
            await host.updateDownload(pct => { updateState = { ...updateState, pct }; broadcast(); });
            updateState = { state: 'ready', version: u.version }; broadcast({ toast: `Uro ${u.version} is ready. Restart to update.` });
            if (store.data.state.settings.notify.update) notify(`Uro ${u.version} downloaded. It installs when you restart Uro.`);
          }
          return;
        }
        const n = await M.updater.checkGitHub(CFG.repo, info.version, sys.fetch);
        if (n) { updateState = { state: 'available', version: n.version, url: CFG.downloadPage || n.url }; broadcast(); }
      } catch (e) {
        // the download or its signature check failed: don't just vanish, offer the download page instead
        if (updateState && updateState.state === 'downloading') { updateState = { state: 'available', version: updateState.version, url: CFG.downloadPage || `https://github.com/${CFG.repo}/releases/latest`, error: String((e && e.message) || e).slice(0, 200) }; broadcast(); }
      }
      finally { updBusy = false; }
    }

    /* ---- "today" rolls over at midnight on this computer's clock, and after the PC wakes up ---- */
    function atMidnight() {
      const n = new Date(), next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 2);
      timers.push(setTimeout(() => { broadcast(); atMidnight(); }, next - n));
    }
    let tick = Date.now(); // a gap much longer than the interval means the computer slept
    timers.push(setInterval(() => { const now = Date.now(); if (now - tick > 3 * 60 * 1000) { broadcast(); autoBackup(); refreshStaleFeeds(); } tick = now; }, 30 * 1000));

    /* ---- the API the window uses (same as the Electron preload's window.uro) ---- */
    const api = {
      get: async () => appData(),
      addMatch: async m => addMatch(m),
      deleteMatch: async t => { const before = store.data.matches.length; store.data.matches = store.data.matches.filter(m => m.t !== +t); if (store.data.matches.length !== before) { store.save(); broadcast(); } return { ok: true }; },
      undo: async () => { const m = store.data.matches.pop(); if (m) { store.save(); broadcast({ toast: 'Last trial removed' }); } return { ok: !!m }; },
      setState: async s => { const keep = store.data.state; store.data.state = { ...L.normState(s), steamInfo: keep.steamInfo }; store.save(); applySettings(); broadcast(); return { ok: true }; },
      setSteamKey: async k => { store.data.secret.steamKey = String(k || '').trim().slice(0, 64); store.save(); broadcast({ toast: k ? 'Steam key saved on this PC' : 'Steam key removed' }); return { ok: true }; },
      steamSync: () => runSteamSync(false),
      copyText: async s => { await host.copyText(String(s || '').slice(0, 5e6)); return { ok: true }; },
      // the streak picture (share.js): a PNG as base64
      copyPicture: png => host.copyPicture(png).then(() => ({ ok: true }), e => ({ ok: false, error: String(e.message || e) })),
      savePicture: (name, png) => host.savePicture(name, png).then(ok => ({ ok }), e => ({ ok: false, error: String(e.message || e) })),
      // the build on the Randomizer tab, for its OBS card and the next start
      setBuild: async b => { store.data.state.build = L.cleanBuild(b); store.save(); broadcast(); return { ok: true }; },
      openExternal: async url => { if (/^https:\/\//.test(String(url))) await host.openUrl(String(url)); return { ok: true }; },
      showDataFile: async () => { await host.reveal(store.file); return { ok: true }; },
      importData: async d => {
        if (!d || !Array.isArray(d.matches) || typeof d.state !== 'object') return { ok: false, error: 'That doesn\'t look like an Uro backup.' };
        const n = normalize({ matches: d.matches, state: d.state, secret: store.data.secret, feeds: store.data.feeds, installId: store.data.installId, appVersion: store.data.appVersion });
        store.data = n; store.save(); applySettings(); broadcast({ toast: 'Backup restored · ' + n.matches.length + ' trials' }); return { ok: true };
      },
      installUpdate: async () => {
        if (updateState && updateState.state === 'ready') { await store.flush(); await host.updateInstall(); return { ok: true }; } // Windows: Uro closes and the installer takes over
        if (updateState && updateState.url) await host.openUrl(updateState.url);
        return { ok: false };
      },
      portrait: (id, size) => portraits.get(String(id), size === 'sm' ? 'sm' : 'lg'),
      refreshFeeds: async () => { await Promise.all([refreshCodes(true), refreshQueues(true)]); return { ok: true }; },
      deleteLogs: async () => {
        if (store.data.matches.length) await makeBackup('before delete');
        store.data.matches = []; store.save(); broadcast({ toast: 'Logs deleted · a backup was saved first' }); return { ok: true };
      },
      backupNow: async () => { const r = await makeBackup('manual'); broadcast(r.ok ? { toast: 'Backed up ' + r.count + ' trials' } : { toast: r.error }); return r; },
      openBackups: async () => { await host.openFolder(backupDir); return { ok: true }; },
      restoreBackup: async () => {
        const file = await host.pickBackup(backupDir);
        if (!file) return { ok: false };
        try {
          const ms = (await backups.read(sys, file)).map(L.cleanMatch).filter(Boolean).sort((a, b) => a.t - b.t);
          if (store.data.matches.length) await makeBackup('before restore');
          store.data.matches = ms; store.save(); broadcast({ toast: 'Restored ' + ms.length + ' trials' }); return { ok: true, count: ms.length };
        } catch (e) { broadcast({ toast: e.message }); return { ok: false, error: e.message }; }
      },
      gameData: async () => {
        try { const d = await dbd.load(); return { ok: true, data: d.data, error: d.error || null }; }
        catch (e) { return { ok: false, error: e.message }; }
      },
      randomBuild: async (role, locks) => {
        try { const d = await dbd.load(); return { ok: true, build: M.dbd.randomBuild(d.data, role === 's' ? 's' : 'k', locks || {}), error: d.error || null }; }
        catch (e) { return { ok: false, error: e.message }; }
      },
      icons: list => icons.get((Array.isArray(list) ? list : []).slice(0, 60).filter(x => x && typeof x.key === 'string').map(x => ({ key: x.key.slice(0, 120), img: String(x.img || '').slice(0, 200), name: String(x.name || '').slice(0, 120) }))),
      refreshShrine: () => checkShrine(true),
      wipe: async () => {
        if (store.data.matches.length) await makeBackup('before delete');
        store.data = normalize({ secret: store.data.secret, feeds: store.data.feeds, installId: store.data.installId, shrine: store.data.shrine, appVersion: store.data.appVersion });
        store.save(); applySettings(); broadcast({ toast: 'All data deleted · your logs were backed up first' }); return { ok: true };
      },
      // new in the Rust version: start with the computer (Windows: the Run key the installer sets; Linux: ~/.config/autostart)
      setStartup: async on => {
        try { startup = await host.setStartup(!!on); broadcast({ toast: startup ? 'Uro starts with your computer, in the tray' : 'Uro won\'t start with your computer' }); return { ok: true, on: startup }; }
        catch (e) { broadcast({ toast: 'Couldn\'t change that: ' + (e.message || e) }); return { ok: false }; }
      },
      quit: async () => { await store.flush(); await host.quit(); },
      onData: cb => { listeners.push(cb); },
      // Spotify panel: the window says when it's on screen; Spotify's state comes back through onMedia
      mediaWatch: on => host.mediaWatch ? host.mediaWatch(on).catch(() => {}) : Promise.resolve(),
      mediaCmd: (action, value) => host.mediaCmd ? host.mediaCmd(action, value).catch(e => ({ ok: false, error: String(e.message || e) })) : Promise.resolve(),
      mediaOpen: () => host.mediaOpen ? host.mediaOpen().then(() => ({ ok: true }), e => ({ ok: false, error: String(e.message || e) })) : Promise.resolve({ ok: false }),
      mediaSearch: q => host.mediaSearch ? host.mediaSearch(q).then(() => ({ ok: true }), e => ({ ok: false, error: String(e.message || e) })) : Promise.resolve({ ok: false }),
      // asks LRCLIB only while lyrics are switched on
      mediaLyrics: song => store.data.state.settings.spotLyrics ? lyrics.find(song).then(r => ({ ok: true, ...r }), () => ({ ok: false })) : Promise.resolve({ ok: true, kind: 'off' }),
      onMedia: cb => { if (host.onMedia) host.onMedia(cb); }
    };

    /* ---- start up (same order as before) ---- */
    applySettings();
    atMidnight();
    refreshStaleFeeds(); timers.push(setInterval(refreshStaleFeeds, 30 * 1000)); // queue times every 2 minutes, codes hourly
    const social = new M.social.Social({ fetchImpl: sys.fetch, state: store.data.social, enabled: () => store.data.state.settings.notify,
      onChange: x => { store.data.social = { video: x.video, live: x.live, seenVideo: x.seenVideo }; store.save(); broadcast(); },
      notify: (title, body, url) => notify(body, title, url) }).start();
    timers.push(setTimeout(autoBackup, 20000), setInterval(autoBackup, 60 * 60 * 1000));
    timers.push(setTimeout(() => checkShrine(false), 8000), setInterval(() => checkShrine(false), DAY));
    timers.push(setTimeout(checkUpdates, 5000), setInterval(checkUpdates, 6 * 60 * 60 * 1000));
    M.usage.start({ api: CFG.statsApi, getId: () => store.data.installId, enabled: () => store.data.state.settings.usage, version: info.version, platform: info.os === 'windows' ? 'win32' : 'linux', fetchImpl: sys.fetch });
    if (store.data.state.settings.steam.auto && store.data.state.settings.steam.profile) timers.push(setTimeout(() => runSteamSync(true), 4000));
    host.overlayPush(JSON.stringify(L.overlayData(store.data))).catch(() => {});
    if (firstToast) timers.push(setTimeout(() => broadcast({ toast: firstToast }), 2500));
    host.onBeforeQuit(() => store.flush());
    api._debug = { store, social, checkUpdates, checkShrine, autoBackup, makeBackup, hotkeys: () => hotkeyMap, broadcast };
    return api;
  }

  /* window.uro is needed the moment app.js loads, before the data file is read: each call waits for start(). */
  function lazyApi(ready) {
    const names = ['get', 'addMatch', 'deleteMatch', 'undo', 'setState', 'setSteamKey', 'steamSync', 'copyText', 'copyPicture', 'savePicture', 'setBuild', 'openExternal', 'showDataFile', 'importData', 'wipe', 'refreshFeeds', 'portrait', 'installUpdate', 'deleteLogs', 'backupNow', 'openBackups', 'restoreBackup', 'randomBuild', 'gameData', 'icons', 'refreshShrine', 'setStartup', 'quit', 'mediaWatch', 'mediaCmd', 'mediaOpen', 'mediaSearch', 'mediaLyrics'];
    const api = {};
    for (const n of names) api[n] = (...a) => ready.then(x => x[n](...a));
    api.onData = cb => { ready.then(x => x.onData(cb)); };
    api.onMedia = cb => { ready.then(x => x.onMedia(cb)); };
    return api;
  }

  root.UroCore = { start, lazyApi };
})(typeof self !== 'undefined' ? self : this);
