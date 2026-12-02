/* Uro main process: window, local data, Steam sync, global hotkeys, OBS overlay server, feeds and notifications. */
const { app, BrowserWindow, ipcMain, globalShortcut, Notification, dialog, shell, clipboard, powerMonitor, net } = require('electron');
const fs = require('fs');
const path = require('path');
const { Store, normalize } = require('./store');
const { syncSteam } = require('./steam');
const { startServer } = require('./server');
const feeds = require('./feeds');
const { Portraits } = require('./portraits');
const updater = require('./updater');
const usage = require('./usage');
const CFG = require('./config');
const backups = require('./backups');
const { Dbd, randomBuild, SOURCE: DBD_SOURCE } = require('./dbd');
const { Icons } = require('./icons');
const { Social } = require('./social');
// Chromium's network stack (like a browser) when Electron offers it; plain fetch otherwise
const webFetch = (url, opts) => (net && net.fetch ? net.fetch(url, opts) : fetch(url, opts));
const DAY = 24 * 60 * 60 * 1000;
let social = null, dbd = null, icons = null, shrineErr = null, backupDir = '';
const L = require('./shared/logic');
const R = require('./shared/roster');

if (!app.requestSingleInstanceLock()) { app.quit(); }
app.setAppUserModelId('com.urowesk.uro');

let portraits = null, updates = null, updateState = null;
let win = null, store = null, server = null, steamTimer = null;
let hotkeyErrors = [], steamBusy = false, feedTimers = [];

const publicData = () => ({ matches: store.data.matches, state: store.data.state });
function appData() {
  return { ...publicData(), feeds: { codes: store.data.feeds.codes, queues: store.data.feeds.queues, sources: feeds.SOURCES, regions: feeds.REGIONS }, hasKey: !!store.data.secret.steamKey, overlay: server ? server.url : null, hotkeyErrors, dataFile: store.file, social: store.data.social ? { video: store.data.social.video, live: store.data.social.live } : null, backup: store.data.backup, backupDir, shrine: store.data.shrine, shrineErr, dbdSource: DBD_SOURCE, version: app.getVersion(), update: updateState, usageOn: !!CFG.statsApi };
}
function broadcast(meta) {
  if (win && !win.isDestroyed()) win.webContents.send('uro:data', appData(), meta || null);
  if (server) server.push(publicData());
}
function notify(body, title, url) {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title: title || 'Uro', body, silent: !url });
  if (url) n.on('click', () => shell.openExternal(url)); // opens the video / stream
  n.show();
}

function addMatch(input) {
  const c = R.CH[input && input.c];
  if (!c) return { ok: false, error: 'Unknown character.' };
  const res = L.applyAdd(store.data, { c: c.id, a: !!input.a, k: input.k, e: input.e, mode: input.mode, n: input.n, p: input.p, pc: input.pc, q: input.q });
  if (!res) return { ok: false, error: 'Couldn\'t log that match.' };
  store.save();
  broadcast({ toast: res.toast, milestone: res.milestone });
  return { ok: true, toast: res.toast };
}

/* ---- global hotkeys (work while DBD is focused) ---- */
function registerHotkeys() {
  globalShortcut.unregisterAll();
  hotkeyErrors = [];
  if (!store.data.state.settings.hotkeys) return;
  const st = () => store.data.state.settings;
  // Ctrl+Alt+0-4 (top row or numpad) = kills; 5-8 too when you're in 2v8 duo mode.
  // Ctrl+Alt+E / D = escaped / died; in squad mode Ctrl+Alt+Shift+0-4 = how many of the squad escaped.
  const killer = k => () => {
    if (st().mode.k === 'duo') return { c: st().last.k, k, mode: 'duo', p: st().duo.name, pc: st().duo.c };
    return k <= 4 ? { c: st().last.k, k } : null;
  };
  const keys = {};
  for (let k = 0; k <= 8; k++) { keys[String(k)] = killer(k); keys['num' + k] = killer(k); }
  keys.E = () => ({ c: st().last.s, e: true }); keys.D = () => ({ c: st().last.s, e: false });
  for (let n = 0; n <= 4; n++) for (const key of ['Shift+' + n, 'Shift+num' + n]) keys[key] = () => ({ c: st().last.s, mode: 'squad', n, q: st().squad.names });
  for (const [k, make] of Object.entries(keys)) {
    const acc = 'CommandOrControl+Alt+' + k;
    const ok = globalShortcut.register(acc, () => { const m = make(); if (!m) return; const r = addMatch({ ...m, a: st().adeptMode }); if (r.ok) notify(r.toast); });
    if (!ok && !/num|Shift|[5-8]/.test(k)) hotkeyErrors.push(acc); // only report the main keys
  }
  const reg = (acc, fn) => { if (!globalShortcut.register(acc, fn)) hotkeyErrors.push(acc); };
  reg('CommandOrControl+Alt+U', () => { const m = store.data.matches.pop(); if (m) { store.save(); broadcast({ toast: 'Last trial removed' }); notify('Last trial removed'); } });
  reg('CommandOrControl+Alt+A', () => { st().adeptMode = !st().adeptMode; store.save(); broadcast({ toast: 'Adept mode ' + (st().adeptMode ? 'on' : 'off') }); notify('Adept mode ' + (st().adeptMode ? 'on' : 'off')); });
}


/* ---- Steam ---- */
async function runSteamSync(quiet) {
  const profile = store.data.state.settings.steam.profile;
  if (!profile) return { ok: false, error: 'Add your Steam profile link first.' };
  if (steamBusy) return { ok: false, error: 'A sync is already running.' };
  steamBusy = true;
  try {
    const r = await syncSteam({ profile, key: store.data.secret.steamKey });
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

/* ---- community feeds: codes (DBD Coupons) and queue times (Dead by Queue) ---- */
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
/* Scraped results are cached on this PC for 1 hour: on start and every few minutes Uro only
   re-fetches a feed whose cached copy is an hour old (or missing). Refresh in the app forces it. */
function refreshStaleFeeds() {
  const f = store.data.feeds, now = Date.now();
  if (feeds.isStale(f.codes, now)) refreshCodes(false);
  if (feeds.isStale(f.queues, now)) refreshQueues(false);
}
function startFeeds() {
  refreshStaleFeeds();
  feedTimers.push(setInterval(refreshStaleFeeds, 5 * 60 * 1000));
}

function applySettings() { registerHotkeys(); applySteamTimer(); }

/* ---- IPC from the app window ---- */
function handlers() {
  ipcMain.handle('uro:get', () => appData());
  ipcMain.handle('uro:addMatch', (_e, m) => addMatch(m));
  ipcMain.handle('uro:deleteMatch', (_e, t) => { const before = store.data.matches.length; store.data.matches = store.data.matches.filter(m => m.t !== +t); if (store.data.matches.length !== before) { store.save(); broadcast(); } return { ok: true }; });
  ipcMain.handle('uro:undo', () => { const m = store.data.matches.pop(); if (m) { store.save(); broadcast({ toast: 'Last trial removed' }); } return { ok: !!m }; });
  ipcMain.handle('uro:setState', (_e, s) => { const keep = store.data.state; store.data.state = { ...L.normState(s), steamInfo: keep.steamInfo }; store.save(); applySettings(); broadcast(); return { ok: true }; });
  ipcMain.handle('uro:setSteamKey', (_e, k) => { store.data.secret.steamKey = String(k || '').trim().slice(0, 64); store.save(); broadcast({ toast: k ? 'Steam key saved on this PC' : 'Steam key removed' }); return { ok: true }; });
  ipcMain.handle('uro:steamSync', () => runSteamSync(false));
  ipcMain.handle('uro:copyText', (_e, s) => { clipboard.writeText(String(s || '').slice(0, 5e6)); return { ok: true }; });
  ipcMain.handle('uro:openExternal', (_e, url) => { if (/^https:\/\//.test(String(url))) shell.openExternal(String(url)); return { ok: true }; });
  ipcMain.handle('uro:showDataFile', () => { shell.showItemInFolder(store.file); return { ok: true }; });
  ipcMain.handle('uro:importData', (_e, d) => {
    if (!d || !Array.isArray(d.matches) || typeof d.state !== 'object') return { ok: false, error: 'That doesn\'t look like an Uro backup.' };
    const n = normalize({ matches: d.matches, state: d.state, secret: store.data.secret, feeds: store.data.feeds, installId: store.data.installId }); // codes/queues cache is not part of a backup
    store.data = n; store.save(); applySettings(); broadcast({ toast: 'Backup restored · ' + n.matches.length + ' trials' }); return { ok: true };
  });
  ipcMain.handle('uro:installUpdate', () => {
    if (updateState && updateState.state === 'ready' && updates && updates.install()) return { ok: true };
    if (updateState && updateState.url) shell.openExternal(updateState.url);
    return { ok: false };
  });
  ipcMain.handle('uro:portrait', (_e, id, size) => portraits.get(String(id), size === 'sm' ? 'sm' : 'lg'));
  ipcMain.handle('uro:refreshFeeds', async () => { await Promise.all([refreshCodes(true), refreshQueues(true)]); return { ok: true }; });
  ipcMain.handle('uro:deleteLogs', () => {
    if (store.data.matches.length) makeBackup('before delete');
    store.data.matches = []; store.save(); broadcast({ toast: 'Logs deleted · a backup was saved first' }); return { ok: true };
  });
  ipcMain.handle('uro:backupNow', () => { const r = makeBackup('manual'); broadcast(r.ok ? { toast: 'Backed up ' + r.count + ' trials' } : { toast: r.error }); return r; });
  ipcMain.handle('uro:openBackups', () => { fs.mkdirSync(backupDir, { recursive: true }); shell.openPath(backupDir); return { ok: true }; });
  ipcMain.handle('uro:restoreBackup', async () => {
    const pick = await dialog.showOpenDialog(win, { title: 'Restore logs from a backup', defaultPath: backupDir, properties: ['openFile'], filters: [{ name: 'Uro backups', extensions: ['json'] }] });
    if (pick.canceled || !pick.filePaths[0]) return { ok: false };
    try {
      const ms = backups.read(pick.filePaths[0]).map(L.cleanMatch).filter(Boolean).sort((a, b) => a.t - b.t);
      if (store.data.matches.length) makeBackup('before restore');
      store.data.matches = ms; store.save(); broadcast({ toast: 'Restored ' + ms.length + ' trials' }); return { ok: true, count: ms.length };
    } catch (e) { broadcast({ toast: e.message }); return { ok: false, error: e.message }; }
  });
  ipcMain.handle('uro:gameData', async () => {
    try { const d = await dbd.load(); return { ok: true, data: d.data, error: d.error || null }; }
    catch (e) { return { ok: false, error: e.message }; }
  });
  ipcMain.handle('uro:randomBuild', async (_e, role, locks) => {
    try { const d = await dbd.load(); return { ok: true, build: randomBuild(d.data, role === 's' ? 's' : 'k', locks || {}), error: d.error || null }; }
    catch (e) { return { ok: false, error: e.message }; }
  });
  ipcMain.handle('uro:icons', (_e, list) => icons.get((Array.isArray(list) ? list : []).slice(0, 60).filter(x => x && typeof x.key === 'string').map(x => ({ key: x.key.slice(0, 120), img: String(x.img || '').slice(0, 200), name: String(x.name || '').slice(0, 120) }))));
  ipcMain.handle('uro:refreshShrine', () => checkShrine(true));
  ipcMain.handle('uro:wipe', () => { if (store.data.matches.length) makeBackup('before delete'); store.data = normalize({ secret: store.data.secret, feeds: store.data.feeds, installId: store.data.installId, shrine: store.data.shrine }); store.save(); applySettings(); broadcast({ toast: 'All data deleted · your logs were backed up first' }); /* keeps the cached codes and queues */ return { ok: true }; });
}

/* ---- log backups (Documents › Uro Backups) ---- */
function makeBackup(why) {
  try { const b = backups.write(backupDir, store.data.matches, app.getVersion(), Date.now(), store.data.state); store.data.backup = b; store.save(); return { ok: true, ...b, why }; }
  catch (e) { return { ok: false, error: 'Couldn\'t save the backup: ' + e.message }; }
}
function autoBackup() {
  const b = store.data.backup;
  if (store.data.matches.length && (!b || Date.now() - b.t > DAY || b.count !== store.data.matches.length && Date.now() - b.t > DAY / 4)) { makeBackup('daily'); broadcast(); }
}

/* ---- Shrine of Secrets: checked daily and right after it's due to change; a notification when it does ---- */
let shrineTimer = null;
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

/* ---- "today" rolls over at midnight on this computer's clock, and after the PC wakes up ---- */
function atMidnight() {
  const n = new Date(), next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 2);
  setTimeout(() => { broadcast(); atMidnight(); }, next - n);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 420, minHeight: 600, backgroundColor: '#111214', title: 'Uro', icon: path.join(__dirname, 'renderer', 'icon.png'), autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.once('ready-to-show', () => win.show());
  win.on('focus', () => win.flashFrame(false));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

app.whenReady().then(async () => {
  store = new Store(app.getPath('userData'));
  portraits = new Portraits(path.join(app.getPath('userData'), 'portraits'));
  dbd = new Dbd(path.join(app.getPath('userData'), 'game-data'), webFetch);
  icons = new Icons(path.join(app.getPath('userData'), 'icons'), webFetch);
  backupDir = path.join(app.getPath('documents'), 'Uro Backups');
  try { server = await startServer({ getData: publicData, portrait: id => portraits.buffer(id, 'lg'), root: __dirname }); }
  catch (e) { server = null; }
  handlers();
  applySettings();
  createWindow();
  startFeeds();
  atMidnight();
  social = new Social({ fetchImpl: webFetch, state: store.data.social, enabled: () => store.data.state.settings.notify,
    onChange: x => { store.data.social = { video: x.video, live: x.live, seenVideo: x.seenVideo }; store.save(); broadcast(); },
    notify: (title, body, url) => notify(body, title, url) }).start();
  powerMonitor.on('resume', () => { broadcast(); autoBackup(); });
  setTimeout(autoBackup, 20000); feedTimers.push(setInterval(autoBackup, 60 * 60 * 1000));
  setTimeout(() => checkShrine(false), 8000); feedTimers.push(setInterval(() => checkShrine(false), DAY));
  // updates from GitHub releases, and the anonymous daily ping for the player count
  updates = updater.start({ app, repo: CFG.repo, downloadPage: CFG.downloadPage, onState: st => {
    const was = updateState && updateState.state; updateState = { ...(updateState || {}), ...st };
    broadcast(st.state === 'ready' && was !== 'ready' ? { toast: `Uro ${updateState.version} is ready. Restart to update.` } : null);
    if (st.state === 'ready' && was !== 'ready' && store.data.state.settings.notify.update) notify(`Uro ${updateState.version} downloaded. It installs when you restart Uro.`);
  } });
  usage.start({ api: CFG.statsApi, getId: () => store.data.installId, enabled: () => store.data.state.settings.usage, version: app.getVersion(), platform: process.platform });
  if (store.data.state.settings.steam.auto && store.data.state.settings.steam.profile) setTimeout(() => runSteamSync(true), 4000);
});

app.on('before-quit', () => { try { store && store.flush(); } catch (_) { /* nothing to save */ } });
app.on('will-quit', () => { feedTimers.forEach(clearInterval); if (social) social.stop(); if (updates) updates.stop(); globalShortcut.unregisterAll(); if (server) server.close(); });
app.on('window-all-closed', () => app.quit());
