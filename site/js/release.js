/* The one place to update for a new release.
   base: where the files live, relative to the /uro/ pages. Either a "downloads/" folder (urowesk.com/uro/downloads/),
   or the GitHub release, e.g. 'https://github.com/YOUR-NAME/uro/releases/download/v0.8.0/'.
   The file names match what `npm run dist:*` and .github/workflows/release.yml produce. */
window.URO_RELEASE = {
  version: '0.8.0',
  date: '2 December 2026',
  base: 'downloads/',
  youtube: 'https://www.youtube.com/@UroWesk',
  // download and player counts: the stats worker URL (server/stats-worker). Leave empty to count
  // downloads straight from GitHub (repo below) without the player count.
  statsApi: '',
  repo: 'UroWesk/uro',
  platforms: {
    win: {
      name: 'Windows', note: 'Windows 10 and 11, 64-bit',
      files: [
        { kind: 'Installer', ext: '.exe', file: 'Uro-Setup-{v}.exe', main: true, hint: 'Installs Uro with a Start menu shortcut.' },
        { kind: 'Portable', ext: '.zip', file: 'Uro-{v}-win-x64.zip', hint: 'Unzip anywhere and run Uro.exe.' }
      ]
    },
    mac: {
      name: 'macOS', note: 'macOS 11 or newer, Apple silicon and Intel',
      files: [
        { kind: 'Disk image', ext: '.dmg', file: 'Uro-{v}-mac.dmg', main: true, hint: 'Open it and drag Uro into Applications.' },
        { kind: 'App', ext: '.zip', file: 'Uro-{v}-mac.zip', hint: 'Unzip and move Uro.app into Applications.' }
      ]
    },
    linux: {
      name: 'Linux', note: '64-bit, most distributions',
      files: [
        { kind: 'AppImage', ext: '.AppImage', file: 'Uro-{v}-linux-x64.AppImage', main: true, hint: 'Make it executable, then run it.' },
        { kind: 'Portable', ext: '.zip', file: 'Uro-{v}-linux-x64.zip', hint: 'Unzip anywhere and run ./uro.' }
      ]
    }
  }
};
