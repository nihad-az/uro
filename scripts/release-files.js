/* Writes the update files for a release, from the files the build made (run by .github/workflows/release.yml):
     latest.json       Tauri's updater (Uro 0.12+): signed downloads for the Windows installer and the AppImage
     latest.yml        Electron's updater (Uro 0.11 and older, Windows): points at the new installer, which
     latest-linux.yml  (and on Linux the AppImage) moves those copies over to this version by itself
   Usage: node scripts/release-files.js <folder with the built files> <tag, e.g. v0.12.0> [owner/repo] */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function releaseFiles({ dir, tag, repo, now }) {
  const version = String(tag).replace(/^v/, '').replace(/-.*$/, ''); // v0.12.0-test1 -> 0.12.0 (the app's own version)
  const names = fs.readdirSync(dir);
  const find = re => names.find(n => re.test(n));
  const setup = find(/_x64-setup\.exe$/), appimage = find(/\.AppImage$/);
  if (!setup || !appimage) throw new Error('missing the Windows installer or the AppImage in ' + dir);
  const url = n => `https://github.com/${repo}/releases/download/${tag}/${encodeURIComponent(n)}`;
  const sig = n => { const f = path.join(dir, n + '.sig'); if (!fs.existsSync(f)) throw new Error('missing signature ' + n + '.sig (is TAURI_SIGNING_PRIVATE_KEY set?)'); return fs.readFileSync(f, 'utf8').trim(); };
  const when = new Date(now || Date.now()).toISOString();
  const win = { signature: sig(setup), url: url(setup) }, lin = { signature: sig(appimage), url: url(appimage) };
  const latestJson = {
    version, notes: `Uro ${version}. See https://urowesk.com/uro/download.html`, pub_date: when.replace(/\.\d{3}Z$/, 'Z'),
    platforms: { 'windows-x86_64': win, 'windows-x86_64-nsis': win, 'linux-x86_64': lin, 'linux-x86_64-appimage': lin }
  };
  const yml = n => {
    const buf = fs.readFileSync(path.join(dir, n)), sha = crypto.createHash('sha512').update(buf).digest('base64');
    return `version: ${version}\nfiles:\n  - url: ${n}\n    sha512: ${sha}\n    size: ${buf.length}\npath: ${n}\nsha512: ${sha}\nreleaseDate: '${when}'\n`;
  };
  const out = { 'latest.json': JSON.stringify(latestJson, null, 2) + '\n', 'latest.yml': yml(setup), 'latest-linux.yml': yml(appimage) };
  for (const [n, text] of Object.entries(out)) fs.writeFileSync(path.join(dir, n), text);
  return { version, files: Object.keys(out) };
}

if (require.main === module) {
  const [dir, tag, repo] = process.argv.slice(2);
  if (!dir || !tag) { console.error('usage: node scripts/release-files.js <dir> <tag> [owner/repo]'); process.exit(1); }
  const r = releaseFiles({ dir, tag, repo: repo || 'nihad-az/uro' });
  console.log(`Uro ${r.version}: wrote ${r.files.join(', ')}`);
}

module.exports = { releaseFiles };
