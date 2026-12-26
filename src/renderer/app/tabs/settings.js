/* Settings: Steam, notifications, start with the computer, Spotify, UroWesk's channels. */
import { $, esc, toast } from '../env.js';
import { S, api, setSetting, st } from '../state.js';
import { ago, bindCheck, bindValue, check, html, link, show, text, value } from '../ui.js';

const NOTES = { '#ntVideo': 'video', '#ntLive': 'live', '#ntShrine': 'shrine', '#ntUpdate': 'update' };

export function renderSettings() {
  const s = st().settings, info = st().steamInfo, d = S.data, { live, video } = d.social || {};
  value('#stProfile', s.steam.profile); check('#stAuto', s.steam.auto); text('#stKeyState', d.hasKey ? 'Saved' : '');
  text('#stInfo', !info ? '' : info.error || `${info.unlocked}/${info.total} adepts · ${ago(info.t)}`);
  for (const [id, k] of Object.entries(NOTES)) check(id, s.notify[k]);
  check('#codeAlerts', s.codeAlerts);
  html('#uwStatus', live ? `<b class="livedot">Live on Twitch</b> ${esc(live.title || '')}` : video ? 'Latest video: ' + link(video.url, video.title) : 'Dead by Daylight, Wesker and way too much Uroboros.');
  show('#usageCard', d.usageOn); check('#usageOn', s.usage);
  show('#pcCard', typeof d.startup === 'boolean'); check('#startupOn', d.startup); check('#trayOn', s.tray !== false); // only in the desktop app
  show('#spotCard', d.spotify); check('#spotSet', s.spotify); check('#lyrSet', s.spotLyrics); // the desktop app only
}
for (const [id, k] of Object.entries(NOTES)) bindCheck(id, (s, on) => { s.notify[k] = on; });
bindCheck('#codeAlerts', (s, on) => { s.codeAlerts = on; });
bindCheck('#usageOn', (s, on) => { s.usage = on; });
bindCheck('#trayOn', (s, on) => { s.tray = on; });
$('#startupOn').onchange = e => { if (api.setStartup) api.setStartup(e.target.checked); };

bindCheck('#stAuto', (s, on) => { s.steam.auto = on; });
bindValue('#stProfile', (s, v) => { s.steam.profile = v.trim(); });
$('#stSync').onclick = async () => {
  const b = $('#stSync'), v = $('#stProfile').value.trim();
  if (v !== st().settings.steam.profile) await setSetting(s => { s.steam.profile = v; });
  b.disabled = true; const r = await api.steamSync(); b.disabled = false;
  toast(r && r.ok ? r.toast : (r && r.error) || 'Sync failed');
};
$('#stKeySave').onclick = () => { const k = $('#stKey').value.trim(); if (k) { api.setSteamKey(k); $('#stKey').value = ''; } };
$('#stKeyDel').onclick = () => api.setSteamKey('');
