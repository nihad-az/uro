/* Update helpers. The installed app (Windows installer, Linux AppImage) updates through Tauri's updater
   (signed, see core.js); the portable .exe and the .deb only get "Uro X is out" with a download link,
   found by asking GitHub for the latest release. */
(function (root, name, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require);
  else { const M = root.UroMods = root.UroMods || {}; M[name] = factory(p => { const n = String(p).replace(/^.*\//, '').replace(/\.js$/, ''); return M[n] || root['Uro' + n[0].toUpperCase() + n.slice(1)]; }); }
})(typeof self !== 'undefined' ? self : this, 'updater', function (require) {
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

  return { cmp, checkGitHub };
});
