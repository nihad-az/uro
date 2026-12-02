/* Uro main process: window, local data, Steam sync, screenshot watcher, global hotkeys, OBS overlay server. */
const { app, BrowserWindow, ipcMain, globalShortcut, Notification, dialog, shell, clipboard } = require('electron');
const path = require('path');
const { Store, normalize } = require('./store');
const { syncSteam } = require('./steam');
const { startServer } = require('./server');
const { Watcher } = require('./watcher');
const feeds = require('./feeds');
const { Portraits } = require('./portraits');
const updater = require('./updater');
const usage = require('./usage');
const CFG = require('./config');
const L = require('./shared/logic');
const R = require('./shared/roster');

if (!app.requestSingleInstanceLock()) { app.quit(); }
app.setAppUserModelId('com.urowesk.uro');

let portraits = null, updates = null, updateState = null;
let win = null, store = null, server = null, watcher = null, steamTimer = null, pendingShot = null;
let hotkeyErrors = [], steamBusy = false, feedTimers = [];
const SHOT_WINDOW = 10 * 60 * 1000; // a screenshot attaches to a match logged within 10 minutes

const publicData = () => ({ matches: store.data.matches, state: store.data.state });
function appData() {
  return { ...publicData(), feeds: { codes: store.data.feeds.codes, queues: store.data.feeds.queues, sources: feeds.SOURCES, regions: feeds.REGIONS }, hasKey: !!store.data.secret.steamKey, overlay: server ? server.url : null, watching: !!(watcher && watcher.active), hotkeyErrors, pendingShot, dataFile: store.file, version: app.getVersion(), update: updateState, usageOn: !!CFG.statsApi };
}
function broadcast(meta) {
  if (win && !win.isDestroyed()) win.webContents.send('uro:data', appData(), meta || null);
  if (server) server.push(publicData());
}
function notify(body) {
  if (Notification.isSupported()) new Notification({ title: 'Uro', body, silent: true }).show();
}

function addMatch(input) {
  const c = R.CH[input && input.c];
  if (!c) return { ok: false, error: 'Unknown character.' };
  const shot = pendingShot && Date.now() - pendingShot.t < SHOT_WINDOW ? pendingShot.path : undefined;
  const res = L.applyAdd(store.data, { c: c.id, a: !!input.a, k: input.k, e: input.e, shot });
  if (!res) return { ok: false, error: 'Couldn\'t log that match.' };
  if (shot) pendingShot = null;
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
  const keys = {
    '0': () => ({ c: st().last.k, k: 0 }), '1': () => ({ c: st().last.k, k: 1 }), '2': () => ({ c: st().last.k, k: 2 }),
    '3': () => ({ c: st().last.k, k: 3 }), '4': () => ({ c: st().last.k, k: 4 }),
    E: () => ({ c: st().last.s, e: true }), D: () => ({ c: st().last.s, e: false })
  };
  for (const [k, make] of Object.entries(keys)) {
    const acc = 'CommandOrControl+Alt+' + k;
    const ok = globalShortcut.register(acc, () => { const r = addMatch({ ...make(), a: st().adeptMode }); if (r.ok) notify(r.toast); });
    if (!ok) hotkeyErrors.push(acc);
  }
  const reg = (acc, fn) => { if (!globalShortcut.register(acc, fn)) hotkeyErrors.push(acc); };
  reg('CommandOrControl+Alt+U', () => { const m = store.data.matches.pop(); if (m) { store.save(); broadcast({ toast: 'Last trial removed' }); notify('Last trial removed'); } });
  reg('CommandOrControl+Alt+A', () => { st().adeptMode = !st().adeptMode; store.save(); broadcast({ toast: 'Adept mode ' + (st().adeptMode ? 'on' : 'off') }); notify('Adept mode ' + (st().adeptMode ? 'on' : 'off')); });
}

/* ---- screenshots ---- */
function applyWatcher() {
  const s = store.data.state.settings;
  if (s.watch && s.shotDir) { if (!watcher.active || watcher.dir !== s.shotDir) watcher.start(s.shotDir); }
  else watcher.stop();
}
function onShot(file) {
  pendingShot = { path: file, t: Date.now() };
  if (win && !win.isDestroyed()) { win.webContents.send('uro:shot', pendingShot); win.flashFrame(true); }
  notify('Scoreboard screenshot saved. Log the result with your hotkey or in Uro.');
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

function applySettings() { registerHotkeys(); applyWatcher(); applySteamTimer(); }

/* ---- IPC from the app window ---- */
function handlers() {
  ipcMain.handle('uro:get', () => appData());
  ipcMain.handle('uro:addMatch', (_e, m) => addMatch(m));
  ipcMain.handle('uro:deleteMatch', (_e, t) => { const before = store.data.matches.length; store.data.matches = store.data.matches.filter(m => m.t !== +t); if (store.data.matches.length !== before) { store.save(); broadcast(); } return { ok: true }; });
  ipcMain.handle('uro:undo', () => { const m = store.data.matches.pop(); if (m) { store.save(); broadcast({ toast: 'Last trial removed' }); } return { ok: !!m }; });
  ipcMain.handle('uro:setState', (_e, s) => { const keep = store.data.state; store.data.state = { ...L.normState(s), steamInfo: keep.steamInfo }; store.save(); applySettings(); broadcast(); return { ok: true }; });
  ipcMain.handle('uro:setSteamKey', (_e, k) => { store.data.secret.steamKey = String(k || '').trim().slice(0, 64); store.save(); broadcast({ toast: k ? 'Steam key saved on this PC' : 'Steam key removed' }); return { ok: true }; });
  ipcMain.handle('uro:steamSync', () => runSteamSync(false));
  ipcMain.handle('uro:pickFolder', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Choose your DBD screenshot folder', properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return { ok: false };
    const s = store.data.state.settings; s.shotDir = r.filePaths[0]; s.watch = true;
    store.save(); applyWatcher(); broadcast({ toast: watcher.active ? 'Watching for screenshots' : 'Couldn\'t watch that folder' });
    return { ok: watcher.active };
  });
  ipcMain.handle('uro:dismissShot', () => { pendingShot = null; broadcast(); return { ok: true }; });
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
  ipcMain.handle('uro:wipe', () => { store.data = normalize({ secret: store.data.secret, feeds: store.data.feeds, installId: store.data.installId }); store.save(); applySettings(); broadcast({ toast: 'Records cleared' }); /* keeps the cached codes and queues */ return { ok: true }; });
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
  watcher = new Watcher(onShot);
  try { server = await startServer({ getData: publicData, portrait: id => portraits.buffer(id, 'lg'), root: __dirname }); }
  catch (e) { server = null; }
  handlers();
  applySettings();
  createWindow();
  startFeeds();
  // updates from GitHub releases, and the anonymous daily ping for the player count
  updates = updater.start({ app, repo: CFG.repo, downloadPage: CFG.downloadPage, onState: st => {
    const was = updateState && updateState.state; updateState = { ...(updateState || {}), ...st };
    broadcast(st.state === 'ready' && was !== 'ready' ? { toast: `Uro ${updateState.version} is ready. Restart to update.` } : null);
    if (st.state === 'ready' && was !== 'ready') notify(`Uro ${updateState.version} downloaded. It installs when you restart Uro.`);
  } });
  usage.start({ api: CFG.statsApi, getId: () => store.data.installId, enabled: () => store.data.state.settings.usage, version: app.getVersion(), platform: process.platform });
  if (store.data.state.settings.steam.auto && store.data.state.settings.steam.profile) setTimeout(() => runSteamSync(true), 4000);
});

app.on('before-quit', () => { try { store && store.flush(); } catch (_) { /* nothing to save */ } });
app.on('will-quit', () => { feedTimers.forEach(clearInterval); if (updates) updates.stop(); globalShortcut.unregisterAll(); if (server) server.close(); if (watcher) watcher.stop(); });
app.on('window-all-closed', () => app.quit());
