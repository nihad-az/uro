/* Overlay: the four cards for OBS, a preview and a link for each. */
import { $, L, toast } from '../env.js';
import { S, api, render, st } from '../state.js';
import { attr, bindCheck, bindValue, check, html, icons, loadPortrait, onPick, portraits, pressed, setIcons, show, text, value } from '../ui.js';

let which = 'streak'; // the card shown here; each has its own link
const SIZE = { streak: '480 × 150', today: '480 × 130', challenge: '480 × 130', build: '480 × 230' };
const WHAT = {
  today: () => 'Every trial you log today, wins and losses, in any mode. It starts over at midnight.',
  challenge: () => { const c = st().challenges.find(x => x.id === st().active); return c ? `Showing ${L.goalName(c)}. Pick another one in Streaks › Challenges.` : 'No challenge picked yet. Start one in Streaks › Challenges.'; },
  build: () => 'The build on your Randomizer tab. It changes when you roll or choose something.'
};
const address = () => S.data.overlay && S.data.overlay + (which === 'streak' ? '' : '?show=' + which);

export function renderOverlay() {
  const o = st().settings.ov, link = address(), streak = which === 'streak';
  pressed('#ovShows', 's', which); show('#ovOpts', streak); show('#ovInfo', !streak); text('#ovSize', SIZE[which]);
  if (streak) {
    html('#ovPreview', L.overlayHTML(S.data, 'prev', null, { portrait: id => portraits.lg[id] || null }));
    const v = L.overlayModel(S.data); need(v.mode === 'duo' ? [v.c, v.duo.c] : [v.c]);
    value('#ovRole', o.role); value('#ovMode', o.mode); check('#ovBest', o.best); check('#ovToday', o.today);
  } else {
    text('#ovWhat', WHAT[which]());
    const more = L.moreData(S.data), b = which === 'build' && more.build;
    html('#ovPreview', L.cardHTML(which, more, st().settings, { portrait: id => portraits.lg[id] || null, icon: k => icons[k] || null }));
    if (b && b.char) need([b.char]);
    const missing = b ? [b.item, ...b.addons, ...b.perks].filter(x => x && !icons[x.k] && !asked.has(x.k)) : [];
    if (missing.length) { missing.forEach(x => asked.add(x.k)); setIcons(missing.map(x => ({ key: x.k, name: x.n }))).then(again); }
  }
  text('#ovUrl', link || (S.data.preview ? 'Desktop app only' : 'Restart Uro')); $('#ovCopy').disabled = !link;
}
const asked = new Set(), again = () => { if (S.view === 'overlay-setup') render(); };
const need = list => { for (const id of list) if (!portraits.lg[id]) loadPortrait(id, 'lg').then(u => { if (u) again(); }); };
onPick('#ovShows', 's', x => { which = x; render(); });
bindCheck('#ovBest', (s, on) => { s.ov.best = on; });
bindCheck('#ovToday', (s, on) => { s.ov.today = on; });
bindValue('#ovRole', (s, v) => { s.ov.role = v; });
bindValue('#ovMode', (s, v) => { s.ov.mode = v; });
$('#ovCopy').onclick = () => address() && api.copyText(address()).then(() => toast('Copied'));
// the link starts blurred every time, so it never shows on stream by accident
$('#ovShow').onclick = () => {
  const on = !$('#ovUrl').classList.toggle('masked');
  attr('#ovShow', 'aria-pressed', on); $('#ovShow').title = on ? 'Hide the link' : 'Show the link'; text('#ovShow span', on ? 'Hide' : 'Show');
};
