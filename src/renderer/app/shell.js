/* Around the tabs: the greeting, the first-launch questions, cards that fold, the update bar. */
import { $, $$, esc, toast } from './env.js';
import { S, api, render, setSetting, st } from './state.js';
import { attr, bindValue, html, show, text, value } from './ui.js';

/* ---------- first launch: name, main, Spotify ---------- */
function renderWelcome() {
  const s = st().settings, name = !s.name && !s.nameAsked, main = !name && !s.asked && !s.main.role;
  // asked once, also after an update: only when the Spotify app is on this computer
  const spotify = !name && !main && !s.spotifyAsked && !!(S.data.spotify && S.data.spotify.installed);
  show('#welcome', name || main || spotify); show('#wName', name); show('#wMain', main); show('#wSpot', spotify);
}
$('#nameForm').addEventListener('submit', e => { e.preventDefault(); const n = $('#nameIn').value.trim(); setSetting(s => { s.name = n; s.nameAsked = true; }); if (n) toast(greeting() + ', ' + n); });
$('#nameSkip').onclick = () => setSetting(s => { s.nameAsked = true; });
bindValue('#nameEdit', (s, v) => { s.name = v; s.nameAsked = true; });
$('#wMain').addEventListener('click', e => {
  const b = e.target.closest('[data-w]'); if (!b) return; const r = b.dataset.w || null;
  S.gridRole = r;
  setSetting(s => { s.asked = true; if (r) s.main = { role: r, id: null }; });
  if (r) location.hash = '#theme';
});

/* ---------- greeting, by the time on this computer ---------- */
function greeting() { const h = new Date().getHours(); return h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : 'Good evening'; }
function renderGreet() {
  const n = st().settings.name;
  html('#greet', greeting() + (n ? `, <b>${esc(n)}</b>` : '')); value('#nameEdit', n);
}
// a new day (and the greeting) at midnight, after sleep, and every minute while you can see it
(function tick() { const n = new Date(), next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 1); setTimeout(() => { if (!document.hidden) render(); tick(); }, Math.min(next - n, 60000)); })();
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

/* ---------- foldable cards (Hotkeys, For you): remembered, with a smooth open/close ---------- */
function renderFolds() {
  for (const f of $$('.fold')) { const closed = !!st().settings.collapsed[f.dataset.fold]; f.classList.toggle('closed', closed); attr(f.querySelector('.foldhead'), 'aria-expanded', !closed); }
}
document.addEventListener('click', e => {
  const h = e.target.closest('.foldhead'); if (!h) return; const k = h.closest('.fold').dataset.fold;
  setSetting(s => { if (s.collapsed[k]) delete s.collapsed[k]; else s.collapsed[k] = true; });
});

/* ---------- update bar ---------- */
function renderUpdate() {
  const x = S.data.update, on = !!(x && x.state), btn = $('#updBtn');
  text('#appVer', S.data.version ? 'Uro v' + S.data.version : '');
  show('#update', on); if (!on) return;
  show(btn, x.state !== 'downloading'); $('#updText').title = x.error || '';
  text(btn, x.state === 'ready' ? 'Restart to update' : 'Download');
  text('#updText', x.state === 'downloading' ? `Downloading Uro ${x.version || ''}… ${x.pct || 0}%` : x.state === 'ready' ? `Uro ${x.version} is ready.`
    : x.error ? `Uro ${x.version} couldn't install by itself. Download it here.` : `Uro ${x.version} is out.`);
}
$('#updBtn').onclick = () => api.installUpdate && api.installUpdate();

export function renderShell() { renderGreet(); renderFolds(); renderWelcome(); renderUpdate(); }
