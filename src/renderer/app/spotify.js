/* The Spotify panel on the Log page: a column on the right in a wide window, or a slim bar at the bottom. The desktop
   app reads Spotify through the computer's own media controls and sends "now playing" here (api.onMedia). It only
   looks while the panel is on screen. */
import { $, toast } from './env.js';
import { S, api, setSetting, st } from './state.js';
import { attr, bindCheck, show, text } from './ui.js';
import { plainCover } from './covers.js';
import { lyricsAt, lyricsFor, onLyricClick } from './lyrics.js';

let now = null, watching = false, ticking = null, asked = false; // now: { state: 'on' | 'idle' | 'none', title, artist, playing, pos, len... }
const wide = matchMedia('(min-width: 1400px)');
const asBar = () => !wide.matches || st().settings.spotPlace === 'bar';
const enabled = () => !!(S.data && S.data.spotify && st().settings.spotify);
const live = () => !!now && now.state === 'on';
const position = () => !live() ? 0 : Math.min(now.len || Infinity, now.pos + (now.playing ? Math.max(0, Date.now() - now.posAt) : 0));
const mmss = ms => { const t = Math.max(0, Math.round((ms || 0) / 1000)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };

function watch() {
  const want = enabled() && S.view === 'log' && !document.hidden;
  if (want !== watching) { watching = want; if (api.mediaWatch) api.mediaWatch(want); }
  const tick = want && live() && now.playing;
  if (tick && !ticking) ticking = setInterval(progress, 250);
  if (!tick) { clearInterval(ticking); ticking = null; }
}
export function renderSpot() {
  const on = enabled(), b = document.body.classList;
  b.toggle('spot-on', on); b.toggle('spot-bar', on && asBar()); show('#spotCol', on);
  watch(); if (!on) return;
  const s = now, set = st().settings, on2 = live(), playing = on2 && s.playing;
  if (!sizing) resize(set.spotW, set.spotH);
  document.body.style.setProperty('--lyrsize', set.spotText / 100);
  show('#spotMove', wide.matches); $('#spotMove').title = asBar() ? 'Move to the right side' : 'Move to the bottom';
  show('#spotOn', on2); show('#spotOff', !on2); show('#spotLive', playing);
  $('#spot').classList.toggle('playing', playing); $('#spot').classList.toggle('idle', !on2);
  attr('#spotLyr', 'aria-pressed', set.spotLyrics); $('#spotLyr').title = set.spotLyrics ? 'Hide lyrics' : 'Lyrics';
  const missing = !on2 && (s ? s.state === 'none' : !S.data.spotify.installed);
  show('#spotFind', !missing); show('#spotSearch', !missing);
  if (!on2) {
    show('#spotLyrics', false);
    text('#spotMsg', !s && !missing ? 'Looking for Spotify…' : missing ? 'Spotify isn\'t installed on this computer.' : 'Nothing playing in Spotify.');
    text('#spotOpen', missing ? 'Get Spotify' : 'Open Spotify'); $('#spotOpen').dataset.get = missing ? '1' : '';
    return;
  }
  text('#spotTitle', s.title || 'Unknown song'); $('#spotTitle').title = s.title;
  text('#spotArtist', s.artist); $('#spotArtist').title = s.artist + (s.album ? ' · ' + s.album : '');
  renderCover(s.art || '');
  $('#spotPlay').title = s.playing ? 'Pause' : 'Play';
  show('#spotShuffle', s.shuffle != null); attr('#spotShuffle', 'aria-pressed', !!s.shuffle);
  show('#spotRepeat', s.repeat != null); attr('#spotRepeat', 'aria-pressed', !!s.repeat && s.repeat !== 'none');
  show('#spotOne', s.repeat === 'track'); $('#spotRepeat').title = { track: 'Repeat: this song', list: 'Repeat: on' }[s.repeat] || 'Repeat: off';
  $('#spotBar').classList.toggle('fixed', !s.canSeek || !s.len);
  show('#spotVol', s.volume != null);
  if (s.volume != null) {
    const r = $('#spotVolR'); if (+r.value !== s.volume) r.value = s.volume;
    r.style.setProperty('--v', s.volume + '%'); text('#spotVolN', s.volume); $('#spotVol').classList.toggle('muted', !s.volume); $('#spotMute').title = s.volume ? 'Mute Spotify' : 'Unmute Spotify';
  }
  lyricsFor(s, set.spotLyrics, position, () => live() && now.canSeek);
  progress();
}
function renderCover(art) {
  const img = $('#spotImg'); if ((img.dataset.src || '') === art) return;
  img.dataset.src = art;
  if (!art) { img.removeAttribute('src'); img.hidden = true; return; }
  plainCover(art).then(src => { if (img.dataset.src === art) { img.src = src; img.hidden = false; } });
}
function progress() {
  if (!live()) return;
  const p = position(), len = now.len || 0;
  $('#spotFill').style.width = len ? Math.min(100, p / len * 100) + '%' : '0';
  text('#spotPos', mmss(p)); text('#spotLen', len ? mmss(len) : '–:––');
  attr('#spotBar', 'aria-valuemax', Math.round(len / 1000)); attr('#spotBar', 'aria-valuenow', Math.round(p / 1000));
  lyricsAt(p);
}
if (api.onMedia) api.onMedia((s, err) => {
  if (err) { if (asked) toast(err); return; }
  if (now && s.volume != null && Date.now() < volHold) s.volume = now.volume; // the slider is being moved: don't jump back
  now = s; if (S.data) renderSpot();
});
wide.addEventListener('change', () => S.data && renderSpot());
document.addEventListener('visibilitychange', () => S.data && watch());

/* ---------- buttons: shown at once; Spotify's own answer follows in a moment ---------- */
function send(action, value, change) {
  if (!api.mediaCmd || !live()) return;
  if (change) { Object.assign(now, change); renderSpot(); }
  asked = true; setTimeout(() => { asked = false; }, 1500);
  api.mediaCmd(action, value);
}
const seek = ms => send('seek', ms, { pos: ms, posAt: Date.now() });
const seekTo = part => { if (live() && now.canSeek && now.len) seek(Math.round(Math.max(0, Math.min(1, part)) * now.len)); };
$('#spotPlay').onclick = () => live() && send('toggle', null, { pos: position(), posAt: Date.now(), playing: !now.playing });
$('#spotNext').onclick = () => send('next');
$('#spotPrev').onclick = () => send('prev');
$('#spotShuffle').onclick = () => live() && send('shuffle', !now.shuffle, { shuffle: !now.shuffle });
$('#spotRepeat').onclick = () => { if (!live()) return; const repeat = { none: 'list', list: 'track', track: 'none' }[now.repeat] || 'list'; send('repeat', repeat, { repeat }); };
$('#spotBar').addEventListener('click', e => { const r = e.currentTarget.getBoundingClientRect(); seekTo((e.clientX - r.left) / r.width); });
$('#spotBar').addEventListener('keydown', e => { const d = { ArrowRight: 10000, ArrowLeft: -10000 }[e.key]; if (d && live()) { e.preventDefault(); seekTo((position() + d) / now.len); } });
onLyricClick(seek);
$('#spotOpen').onclick = () => { if ($('#spotOpen').dataset.get) api.openExternal('https://www.spotify.com/download/'); else if (api.mediaOpen) api.mediaOpen().then(r => { if (r && r.ok === false) toast(r.error); }); };
$('#spotMove').onclick = () => setSetting(s => { s.spotPlace = s.spotPlace === 'bar' ? 'side' : 'bar'; });
bindCheck('#spotSet', (s, on) => { s.spotify = on; s.spotifyAsked = true; });
$('#wSpotYes').onclick = () => { setSetting(s => { s.spotify = true; s.spotifyAsked = true; }); toast(asBar() ? 'Spotify is at the bottom of the Log page' : 'Spotify is on the right of the Log page'); };
$('#wSpotNo').onclick = () => setSetting(s => { s.spotify = false; s.spotifyAsked = true; });

/* ---------- volume: Spotify's own, not the computer's ---------- */
let volHold = 0, volBack = 50, volTimer = null, volNext = null;
function setVolume(v) {
  if (!live() || now.volume == null) return;
  volHold = Date.now() + 1500; volNext = v; now.volume = v; if (v) volBack = v; renderSpot();
  if (!volTimer) (function next() { if (volNext == null) { volTimer = null; return; } send('volume', volNext); volNext = null; volTimer = setTimeout(next, 80); })(); // while dragging: at most 12 a second
}
$('#spotVolR').addEventListener('input', e => setVolume(+e.target.value));
$('#spotMute').onclick = () => { if (live()) setVolume(now.volume ? 0 : volBack || 50); };

/* ---------- search: opens in the Spotify app ---------- */
const searching = on => { $('#spot').classList.toggle('searching', on); attr('#spotFind', 'aria-pressed', on); if (on) $('#spotQ').focus(); };
$('#spotFind').onclick = () => searching(!$('#spot').classList.contains('searching'));
$('#spotSearch').addEventListener('submit', async e => {
  e.preventDefault(); const q = $('#spotQ').value.trim(); if (!q || !api.mediaSearch) return;
  const r = await api.mediaSearch(q);
  if (r && r.ok === false) return toast(r.error || 'Couldn\'t open Spotify');
  $('#spotQ').value = ''; searching(false); toast('Opened in Spotify');
});

/* ---------- resizing: the left edge for the width, the bottom of the lyrics for their height; remembered ---------- */
let sizing = false;
const maxW = () => Math.max(260, Math.min(720, $('#v-log').clientWidth - 32 - 640)); // the log and the ring keep their room
function resize(w, h) { const b = document.body.style; b.setProperty('--spotw', Math.min(w || 300, maxW()) + 'px'); if (h) b.setProperty('--spoth', h + 'px'); else b.removeProperty('--spoth'); }
function grip(handle, prop, size, clamp, delta) {
  const el = $(handle), save = v => setSetting(s => { s[prop] = v; });
  el.addEventListener('pointerdown', e => {
    if (e.button) return; e.preventDefault(); el.setPointerCapture(e.pointerId); sizing = true; document.body.classList.add('sizing');
    const from = size(), x = e.clientX, y = e.clientY, stop = new AbortController(), on = { signal: stop.signal }; let v = from;
    const done = () => { stop.abort(); sizing = false; document.body.classList.remove('sizing'); if (v !== from) save(v); };
    el.addEventListener('pointermove', m => { v = clamp(from + delta(m.clientX - x, m.clientY - y)); const s = { ...st().settings, [prop]: v }; resize(s.spotW, s.spotH); }, on);
    el.addEventListener('pointerup', done, on); el.addEventListener('pointercancel', done, on);
  });
  el.addEventListener('dblclick', () => save(0));
  el.addEventListener('keydown', e => { const d = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key]; if (d && delta(...d)) { e.preventDefault(); save(clamp(size() + delta(...d))); } });
}
grip('#spotGrip', 'spotW', () => $('#spotCol').offsetWidth, v => Math.round(Math.max(220, Math.min(maxW(), v))), dx => -dx);
grip('#lyrGrip', 'spotH', () => $('#lyrBox').offsetHeight, v => Math.round(Math.max(110, Math.min(900, v))), (dx, dy) => asBar() ? -dy : dy);
addEventListener('resize', () => { if (enabled() && !sizing) resize(st().settings.spotW, st().settings.spotH); });
if ('ResizeObserver' in window) new ResizeObserver(() => document.body.style.setProperty('--spotbar', $('#spotCol').offsetHeight + 'px')).observe($('#spotCol')); // the page ends above the bar
