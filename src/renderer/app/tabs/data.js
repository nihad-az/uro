/* Data: backups, win rules, delete everything. */
import { $, esc } from '../env.js';
import { S, api, st } from '../state.js';
import { arm, bindValue, html, text, value, when } from '../ui.js';

const RULES = { '#kWin': 'killerWin', '#dWin': 'duoWin', '#sqWin': 'squadWin' };

export function renderData() {
  const b = S.data.backup;
  for (const [id, k] of Object.entries(RULES)) value(id, st().settings[k]);
  html('#lastBackup', b ? `Last backup <b>${esc(when(b.t))}</b> · ${b.count} trials` : S.data.matches.length ? 'Not backed up yet.' : 'Nothing to back up yet.');
  text('#bkDir', S.data.backupDir || 'Documents › Uro Backups');
}
for (const [id, k] of Object.entries(RULES)) bindValue(id, (s, v) => { s[k] = +v; });
$('#bkNow').onclick = () => api.backupNow();
$('#bkOpen').onclick = () => api.openBackups();
$('#bkRestore').onclick = () => api.restoreBackup();
arm('#wipe', 'Delete all data', () => { S.mood = null; api.wipe(); });
