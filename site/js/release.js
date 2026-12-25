/* The one place to update for a new release.
   base: where the files live, relative to the /uro/ pages. Either a "downloads/" folder (urowesk.com/uro/downloads/),
   or the GitHub release, e.g. 'https://github.com/YOUR-NAME/uro/releases/download/v0.12.0/'.
   The file names match what .github/workflows/release.yml produces (Tauri's names). */
window.URO_RELEASE = {
  version: '0.16.0',          // fallback only: the site picks up the newest GitHub release by itself
  date: '25 December 2026',
  base: 'https://github.com/nihad-az/uro/releases/download/v0.16.0/', // fallback only, like version
  youtube: 'https://www.youtube.com/@UroWesk',
  // download and player counts: the stats worker URL (server/stats-worker). Leave empty to count
  // downloads straight from GitHub (repo below) without the player count.
  statsApi: '',
  repo: 'nihad-az/uro',
  platforms: {
    win: {
      name: 'Windows', note: 'Windows 10 and 11, 64-bit',
      files: [
        { kind: 'Installer', ext: '.exe', file: 'Uro_{v}_x64-setup.exe', main: true, hint: 'Installs Uro, can start it with Windows.' },
        { kind: 'Portable', ext: '.exe', file: 'Uro_{v}_x64_portable.exe', hint: 'No install: run it from anywhere.' }
      ]
    },
    linux: {
      name: 'Linux', note: '64-bit, most distributions',
      files: [
        { kind: 'AppImage', ext: '.AppImage', file: 'Uro_{v}_amd64.AppImage', main: true, hint: 'Make it executable, then run it.' },
        { kind: 'Debian', ext: '.deb', file: 'Uro_{v}_amd64.deb', hint: 'For Ubuntu and Debian: apt install it.' }
      ]
    }
  }
};
