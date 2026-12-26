/* Theme: your name, your main, and your own colours. */
import { $, ROLE, T, cname, toast } from '../env.js';
import { S, render, setSetting, st } from '../state.js';
import { bindCheck, charCard, check, fillPortraits, html, onPick, pressed, show, text, value } from '../ui.js';
import { findChars } from '../picker.js';

const PICKS = { '#cuBg': 'bg', '#cuFont': 'font', '#cuCur': 'cursor' }; // button rows that are a custom theme setting
const COLOURS = { '#cuA': 'a', '#cuB': 'b' };

export function renderTheme() {
  const s = st().settings, m = s.main, c = s.custom, r = S.gridRole = S.gridRole || m.role;
  check('#bgMove', s.bgMove);
  check('#cuOn', c.on); $('#cuBody').classList.toggle('off', !c.on);
  for (const [id, k] of Object.entries(COLOURS)) { value(id, c[k]); text(id + 'v', c[k]); }
  for (const [id, k] of Object.entries(PICKS)) pressed(id, 'v', c[k]);
  show('#cuFromMain', m.id); show('#cuUro', m.id === 'k28' || s.last.k === 'k28');

  pressed('#mainRoleSeg', 'm', r); show('#mainGridCard', r);
  text('#themeHint', !r ? 'The Wesker look. Pick a main to theme Uro after them.' : m.id && m.role === r ? `Themed after ${cname(m.id)}.` : `Pick your ${ROLE[r].toLowerCase()} below.`);
  if (!r) return;
  text('#mainGridTitle', 'Pick your ' + ROLE[r].toLowerCase());
  if (html('#mainGrid', findChars(r, $('#mainFind').value.trim().toLowerCase()).map(id => charCard(id, T.theme(id), 'data-main', { on: m.id === id })).join('') || '<p class="hint">No match.</p>')) fillPortraits('#mainGrid');
}

/* ---------- your main ---------- */
onPick('#mainRoleSeg', 'm', r => {
  S.gridRole = r = r || null;
  setSetting(s => { if (s.main.role !== r) s.main = { role: r, id: null }; s.asked = true; });
  if (!r) toast('Default Wesker look');
});
$('#mainFind').addEventListener('input', render);
onPick('#mainGrid', 'main', id => {
  const r = S.gridRole;
  // only the theme changes: the Log keeps the killer or survivor (and role and mode) you had picked
  setSetting(s => { s.main = { role: r, id }; s.asked = true; if (s.ov.role !== 'auto') s.ov.role = r; });
  toast(id === 'k28' ? 'The Mastermind. Of course.' : 'Uro is now themed after ' + cname(id));
  if (window.uroGlint) window.uroGlint();
});

/* ---------- your own theme ---------- */
bindCheck('#bgMove', (s, on) => { s.bgMove = on; });
bindCheck('#cuOn', (s, on) => { s.custom.on = on; });
const setCustom = change => setSetting(s => { change(s.custom); s.custom.on = true; });
for (const [id, k] of Object.entries(PICKS)) onPick(id, 'v', v => setCustom(c => { c[k] = v; }));
for (const [id, k] of Object.entries(COLOURS)) { let t; $(id).addEventListener('input', e => { clearTimeout(t); const v = e.target.value; t = setTimeout(() => setCustom(c => { c[k] = v; }), 60); }); } // live, a moment after you stop dragging
$('#cuFromMain').onclick = () => { const t = T.theme(st().settings.main.id); setCustom(c => { c.a = t.a; c.b = t.b; c.bg = t.role || 'k'; }); };
