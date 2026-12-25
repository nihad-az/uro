/* Copies for the browser version of Uro (web/uro-web.js) of the sources that don't answer other web pages:
   codes (DBD Coupons), game data and the Shrine (dbd.tricky.lol) and the channel's video feed.
   Usage: node scripts/web-data.js <folder>. Run by .github/workflows/data.yml. A source that's down keeps its old file. */
const fs = require('fs');
const path = require('path');
const feeds = require('../src/core/feeds');
const { YT_CHANNEL } = require('../src/core/social');

const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const UA = 'Uro (DBD tracker by UroWesk; +https://urowesk.com)', DAY = 24 * 60 * 60 * 1000;
const file = f => path.join(out, f);
const age = f => { try { return Date.now() - JSON.parse(fs.readFileSync(file('times.json'), 'utf8'))[f]; } catch (_) { return Infinity; } };
const times = (() => { try { return JSON.parse(fs.readFileSync(file('times.json'), 'utf8')); } catch (_) { return {}; } })();
async function text(url) { const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(url + ' answered ' + r.status); return r.text(); }
const json = async url => { const t = await text(url); JSON.parse(t); return t; };

const jobs = [
  ['codes.json', 0, async () => JSON.stringify({ source: feeds.SOURCES.codes, list: await feeds.fetchCodes() }, null, 1)],
  ['shrine.json', 0, () => json('https://dbd.tricky.lol/api/shrine')],
  ['youtube.xml', 0, () => text('https://www.youtube.com/feeds/videos.xml?channel_id=' + YT_CHANNEL)],
  ...['perks', 'items', 'addons', 'characters'].map(x => [x + '.json', DAY - 60 * 60 * 1000, () => json('https://dbd.tricky.lol/api/' + x)])
];
(async () => {
  let ok = 0;
  for (const [f, every, get] of jobs) {
    if (fs.existsSync(file(f)) && age(f) < every) { ok++; continue; }
    try { fs.writeFileSync(file(f), await get()); times[f] = Date.now(); ok++; console.log('ok   ' + f); }
    catch (e) { console.log('KEPT ' + f + ': ' + e.message); }
  }
  fs.writeFileSync(file('times.json'), JSON.stringify(times));
  if (!ok) process.exit(1);
})();
