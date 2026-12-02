/* Updates. When a new version is released on GitHub:
   - Installed Windows (Setup .exe) and Linux AppImage: electron-updater downloads it in the background,
     then Uro shows "Restart to update" and installs it on restart.
   - Portable zips, and macOS until the app is signed by Apple (macOS refuses to auto-install unsigned apps):
     Uro shows "Uro X is out" with a Download button to the download page.
   Checks on start and every 6 hours. */
const SIX_HOURS = 6 * 60 * 60 * 1000;

function cmp(a, b) { // semver-ish compare: 0.10.0 > 0.9.2
  const pa = String(a).replace(/^v/, '').split(/[.-]/).map(x => parseInt(x, 10) || 0), pb = String(b).replace(/^v/, '').split(/[.-]/).map(x => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1; }
  return 0;
}

/* Asks GitHub for the latest release. Returns { version, url } if it's newer than `current`, else null. */
async function checkGitHub(repo, current, fetchImpl) {
  const f = fetchImpl || globalThis.fetch;
  const r = await f(`https://api.github.com/repos/${repo}/releases/latest`, { headers: { 'User-Agent': 'Uro updater', Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error('GitHub ' + r.status);
  const j = await r.json();
  const v = String(j.tag_name || '').replace(/^v/, '');
  return /^\d+\.\d+\.\d+/.test(v) && cmp(v, current) > 0 ? { version: v, url: j.html_url } : null;
}

/* Wires everything up. onState gets { state: 'downloading'|'ready'|'available', version, pct?, url? }. */
function start({ app, repo, downloadPage, onState, fetchImpl }) {
  let auto = null, manual = false, timer = null;
  const current = app.getVersion();
  const fallback = async () => {
    manual = true;
    try { const n = await checkGitHub(repo, current, fetchImpl); if (n) onState({ state: 'available', version: n.version, url: downloadPage || n.url }); }
    catch (_) { /* offline: try again later */ }
  };
  if (app.isPackaged) {
    try {
      auto = require('electron-updater').autoUpdater;
      auto.autoDownload = true; auto.autoInstallOnAppQuit = true;
      auto.on('update-available', i => onState({ state: 'downloading', version: i.version, pct: 0 }));
      auto.on('download-progress', p => onState({ state: 'downloading', pct: Math.round(p.percent || 0) }));
      auto.on('update-downloaded', i => onState({ state: 'ready', version: i.version }));
      auto.on('error', () => { if (!manual) fallback(); }); // portable zip, unsigned Mac, no network…
    } catch (_) { auto = null; }
  }
  const check = () => { if (auto && !manual) auto.checkForUpdates().catch(() => fallback()); else fallback(); };
  const first = setTimeout(check, 5000);
  timer = setInterval(check, SIX_HOURS);
  return {
    install() { if (auto) { auto.quitAndInstall(false, true); return true; } return false; },
    check,
    stop() { clearTimeout(first); clearInterval(timer); }
  };
}

module.exports = { cmp, checkGitHub, start };
