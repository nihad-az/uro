/* Where Uro looks for updates and where it reports the anonymous player count.
   Change these two lines once you've made the GitHub repo and deployed the stats worker (see README). */
module.exports = {
  // GitHub "owner/repo" that holds Uro's releases. Must match "publish" in package.json.
  repo: 'nihad-az/uro',
  // URL of the stats worker (server/stats-worker). Empty = Uro sends no pings.
  statsApi: '',
  // Where people without automatic updates (portable zip) are sent to download.
  downloadPage: 'https://github.com/nihad-az/uro/releases/latest' // switch to your site's /uro/download.html once it's live
};
