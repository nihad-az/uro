/* Anonymous player count. Once a day Uro sends the stats worker three things:
   a random install ID (made on first run, not linked to Steam or anything else), the Uro version, and the OS.
   No names, no Steam data, no matches. Players can turn it off in Connections. */
const crypto = require('crypto');
const DAY = 24 * 60 * 60 * 1000;

function payload(installId, version, platform) {
  return { id: installId, v: String(version), os: ['win32', 'darwin', 'linux'].includes(platform) ? platform : 'other' };
}
function newId() { return crypto.randomUUID(); }

function start({ api, getId, enabled, version, platform, fetchImpl }) {
  if (!api) return { stop() {} };
  const f = fetchImpl || globalThis.fetch;
  const ping = () => {
    if (!enabled()) return;
    f(api.replace(/\/$/, '') + '/ping', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload(getId(), version, platform)) }).catch(() => {});
  };
  const t0 = setTimeout(ping, 15000), t = setInterval(ping, DAY);
  return { ping, stop() { clearTimeout(t0); clearInterval(t); } };
}

module.exports = { payload, newId, start };
