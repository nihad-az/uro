/* Lyrics for the Spotify panel, from LRCLIB (https://lrclib.net), a free community lyrics database.
   Only used when the player turned lyrics on. What is sent: the song's title, artist, album and length.
   Nothing is saved to disk; the last few songs are remembered until Uro closes. */
(function (root, name, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { const M = root.UroMods = root.UroMods || {}; M[name] = factory(); }
})(typeof self !== 'undefined' ? self : this, 'lyrics', function () {

const API = 'https://lrclib.net/api/', KEEP = 40;
const SOURCE = { name: 'LRCLIB', url: 'https://lrclib.net/' };

/* "[01:02.50]words" lines -> [{ t: ms, text }], in order. A line can carry several times; [offset:ms] shifts all. */
function parseLrc(lrc) {
  const out = [], off = /^\s*\[offset:\s*([+-]?\d+)\s*\]/im.exec(lrc || ''), shift = off ? +off[1] : 0;
  for (const row of String(lrc || '').split(/\r?\n/)) {
    const times = []; let rest = row.trim(), m;
    while ((m = /^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/.exec(rest))) { times.push((+m[1] * 60 + +m[2]) * 1000 + (m[3] ? Math.round(+('0.' + m[3]) * 1000) : 0)); rest = rest.slice(m[0].length).trim(); }
    const text = rest.replace(/<\d{1,3}:\d{1,2}(?:\.\d{1,3})?>/g, '').replace(/\s+/g, ' ').trim(); // word-by-word times
    for (const t of times) out.push({ t: Math.max(0, t - shift), text });
  }
  return out.sort((a, b) => a.t - b.t);
}

/* "Song (feat. X) - 2011 Remaster" -> "Song": how lyrics are usually filed */
function plainTitle(t) {
  return String(t || '').replace(/\s*[([](?:feat|ft|with)\b[^)\]]*[)\]]/gi, '')
    .replace(/\s+-\s+[^-]*\b(?:remaster(?:ed)?|radio edit|single version|album version|mono|stereo|bonus track|deluxe)\b.*$/i, '')
    .replace(/\s*[([][^)\]]*\b(?:remaster(?:ed)?|radio edit|single version|album version)\b[^)\]]*[)\]]/gi, '').trim() || String(t || '').trim();
}
const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const firstArtist = a => String(a || '').split(/\s*(?:,|;| feat\.? | ft\.? )\s*/i)[0].trim();

/* The best row of a search: the same song and artist, and close enough in length for timed lines to fit. */
function pick(rows, song) {
  const title = norm(plainTitle(song.title)), artist = norm(firstArtist(song.artist)), len = (song.len || 0) / 1000;
  const fits = (Array.isArray(rows) ? rows : []).filter(r => r && norm(plainTitle(r.trackName || r.name)) === title && (!artist || norm(r.artistName).includes(artist) || artist.includes(norm(r.artistName))));
  const gap = r => len && r.duration ? Math.abs(r.duration - len) : 0;
  const near = (list, max) => list.filter(r => gap(r) <= max).sort((a, b) => gap(a) - gap(b))[0];
  return near(fits.filter(r => r.syncedLyrics), 3) || near(fits.filter(r => r.plainLyrics || r.syncedLyrics), 15) || near(fits.filter(r => r.instrumental), 3) || null;
}

/* A row -> what the panel shows: { kind: 'synced', lines } | { kind: 'plain', lines } | { kind: 'instrumental' } | { kind: 'none' } */
function shape(row, song) {
  if (!row) return { kind: 'none' };
  const len = (song.len || 0) / 1000, sameCut = !len || !row.duration || Math.abs(row.duration - len) <= 3;
  const timed = row.syncedLyrics ? parseLrc(row.syncedLyrics) : [];
  if (timed.some(x => x.text) && sameCut) return { kind: 'synced', lines: timed };
  const plain = row.plainLyrics ? String(row.plainLyrics).split(/\r?\n/) : timed.map(x => x.text);
  if (plain.some(x => x.trim())) return { kind: 'plain', lines: plain.map(text => ({ text: text.trim() })) };
  return { kind: row.instrumental ? 'instrumental' : 'none' };
}

class Lyrics {
  constructor(fetchImpl, version) { this.fetch = fetchImpl; this.client = 'Uro v' + (version || '0') + ' (https://urowesk.com)'; this.seen = new Map(); this.until = 0; this.last = 0; }
  async ask(path, params) {
    // LRCLIB is a free service: say who's asking, leave a gap between requests, and wait when told to
    if (Date.now() < this.until) throw new Error('lrclib.net asked Uro to wait.');
    const gap = this.last + 300 - Date.now(); if (gap > 0) await new Promise(r => setTimeout(r, gap));
    this.last = Date.now();
    const q = Object.entries(params).filter(([, v]) => v).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
    const r = await this.fetch(API + path + '?' + q, { headers: { Accept: 'application/json', 'Lrclib-Client': this.client }, timeout: 15000 });
    if (r.status === 404) return null;
    if (r.status === 429 || r.status === 503) this.until = Date.now() + Math.max(r.retryAfter || 0, 5) * 1300;
    if (!r.ok) throw new Error('lrclib.net answered with error ' + r.status + '.');
    return r.json();
  }
  /* song: { title, artist, album, len (ms) } */
  async find(song) {
    if (!song || !song.title) return { kind: 'none' };
    const key = [song.title, song.artist, song.album, Math.round((song.len || 0) / 1000)].join('\u0001');
    if (this.seen.has(key)) return this.seen.get(key);
    const title = plainTitle(song.title), artist = firstArtist(song.artist);
    let row = null;
    if (song.artist && song.len) row = await this.ask('get', { track_name: song.title, artist_name: song.artist, album_name: song.album, duration: Math.round(song.len / 1000) });
    if (!row || !(row.syncedLyrics || row.instrumental)) row = pick(await this.ask('search', { track_name: title, artist_name: artist }), song) || row;
    const out = shape(row, song);
    this.seen.set(key, out); if (this.seen.size > KEEP) this.seen.delete(this.seen.keys().next().value);
    return out;
  }
}

  return { Lyrics, SOURCE, parseLrc, plainTitle, pick, shape };
});
