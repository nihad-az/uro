/* Where Uro looks for updates and where it reports the anonymous player count (see README). */
(function (root, name, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require);
  else { const M = root.UroMods = root.UroMods || {}; M[name] = factory(p => { const n = String(p).replace(/^.*\//, '').replace(/\.js$/, ''); return M[n] || root['Uro' + n[0].toUpperCase() + n.slice(1)]; }); }
})(typeof self !== 'undefined' ? self : this, 'config', function (require) {
  return {
    // GitHub "owner/repo" that holds Uro's releases.
    repo: 'nihad-az/uro',
    // URL of the stats worker (server/stats-worker). Empty = Uro sends no pings.
    statsApi: '',
    // Where people without automatic updates (portable .exe, .deb) are sent to download.
    downloadPage: 'https://urowesk.com/uro/download.html'
  };
});
