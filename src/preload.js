/* The only bridge between the app window and the rest of the PC. */
const { contextBridge, ipcRenderer } = require('electron');

const call = (ch, ...a) => ipcRenderer.invoke('uro:' + ch, ...a);
contextBridge.exposeInMainWorld('uro', {
  get: () => call('get'),
  addMatch: m => call('addMatch', m),
  deleteMatch: t => call('deleteMatch', t),
  undo: () => call('undo'),
  setState: s => call('setState', s),
  setSteamKey: k => call('setSteamKey', k),
  steamSync: () => call('steamSync'),
  copyText: s => call('copyText', s),
  openExternal: u => call('openExternal', u),
  showDataFile: () => call('showDataFile'),
  importData: d => call('importData', d),
  wipe: () => call('wipe'),
  refreshFeeds: () => call('refreshFeeds'),
  portrait: (id, size) => call('portrait', id, size),
  installUpdate: () => call('installUpdate'),
  deleteLogs: () => call('deleteLogs'),
  backupNow: () => call('backupNow'),
  openBackups: () => call('openBackups'),
  restoreBackup: () => call('restoreBackup'),
  randomBuild: (role, locks) => call('randomBuild', role, locks),
  gameData: () => call('gameData'),
  icons: list => call('icons', list),
  refreshShrine: () => call('refreshShrine'),
  onData: cb => ipcRenderer.on('uro:data', (_e, d, meta) => cb(d, meta))
});
