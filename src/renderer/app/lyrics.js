/* Lyrics in the Spotify panel (LRCLIB), only when switched on: timed lines follow the song, click one to jump there. */
import { $, calm, esc, toast } from './env.js';
import { api, setSetting, st } from './state.js';
import { show } from './ui.js';

const NOTE = { none: 'No lyrics for this song.', off: '', instrumental: 'Instrumental.', error: 'Couldn\'t reach LRCLIB for lyrics.' };
let song = { key: '', kind: '', lines: [] }, line = -1, timer = null, touched = 0;

/* s = what Spotify plays; now() = the position in the song; canSeek() */
export function lyricsFor(s, on, now, canSeek) {
  show('#spotLyrics', on);
  if (!on) { song = { key: '', kind: '', lines: [] }; clearTimeout(timer); return; }
  const key = [s.title, s.artist, s.album, Math.round((s.len || 0) / 1000)].join('\u0001'); if (key === song.key) return;
  const box = $('#lyrBox'), note = t => { box.className = 'lyrbox note'; box.textContent = t; };
  song = { key, kind: 'wait', lines: [] }; line = -1; note('Looking for lyrics…'); box.scrollTop = 0;
  clearTimeout(timer);
  timer = setTimeout(async () => { // a moment, so skipping through songs doesn't ask for each one
    if (!api.mediaLyrics) return;
    const r = await api.mediaLyrics({ title: s.title, artist: s.artist, album: s.album, len: s.len });
    if (song.key !== key) return;
    song.kind = r.ok ? r.kind : 'error'; song.lines = r.lines || [];
    if (song.kind in NOTE) return note(NOTE[song.kind]);
    const timed = song.kind === 'synced', go = timed && canSeek();
    box.className = 'lyrbox ' + song.kind;
    box.innerHTML = song.lines.map((l, i) => go && l.text ? `<button type="button" data-ly="${i}">${esc(l.text)}</button>` : `<p${timed ? ` data-ly="${i}"` : ''}>${esc(l.text) || (timed ? '♪' : '&nbsp;')}</p>`).join('');
    lyricsAt(now());
  }, 500);
}
export function lyricsAt(ms) {
  if (song.kind !== 'synced') return;
  let i = -1; while (i + 1 < song.lines.length && song.lines[i + 1].t <= ms + 200) i++;
  if (i === line) return; line = i;
  const box = $('#lyrBox'), old = box.querySelector('.now'), now = box.querySelector(`[data-ly="${i}"]`);
  if (old) old.classList.remove('now'); if (now) now.classList.add('now');
  if (Date.now() - touched < 4000) return; // you scrolled: let you read
  box.scrollTo({ top: now ? now.offsetTop - (box.clientHeight - now.offsetHeight) / 2 : 0, behavior: calm() ? 'auto' : 'smooth' });
}
export function onLyricClick(go) {
  $('#lyrBox').addEventListener('click', e => { const b = e.target.closest('button[data-ly]'), l = b && song.lines[+b.dataset.ly]; if (l) { touched = 0; go(l.t); } });
}
for (const ev of ['wheel', 'pointerdown', 'keydown']) $('#lyrBox').addEventListener(ev, () => { touched = Date.now(); }, { passive: true });

function setLyrics(on) { setSetting(s => { s.spotLyrics = on; }); if (on) toast('Lyrics on. Uro sends the song\'s title and artist to lrclib.net'); }
$('#spotLyr').onclick = () => setLyrics(!st().settings.spotLyrics);
$('#lyrSet').onchange = e => setLyrics(e.target.checked);
const size = d => setSetting(s => { s.spotText += d; });
$('#lyrLess').onclick = () => size(-10); $('#lyrMore').onclick = () => size(10);
