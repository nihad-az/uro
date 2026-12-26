/* Overlay: the card for OBS, its preview and its link. */
import { $, L, toast } from '../env.js';
import { S, api, render, st } from '../state.js';
import { attr, bindCheck, bindValue, check, html, loadPortrait, portraits, text, value } from '../ui.js';

export function renderOverlay() {
  const o = st().settings.ov, v = L.overlayModel(S.data), link = S.data.overlay;
  html('#ovPreview', L.overlayHTML(S.data, 'prev', null, { portrait: id => portraits.lg[id] || null }));
  for (const id of v.mode === 'duo' ? [v.c, v.duo.c] : [v.c]) if (!portraits.lg[id]) loadPortrait(id, 'lg').then(u => { if (u && S.view === 'overlay-setup') render(); });
  value('#ovRole', o.role); value('#ovMode', o.mode); check('#ovBest', o.best); check('#ovToday', o.today);
  text('#ovUrl', link || (S.data.preview ? 'Desktop app only' : 'Restart Uro')); $('#ovCopy').disabled = !link;
}
bindCheck('#ovBest', (s, on) => { s.ov.best = on; });
bindCheck('#ovToday', (s, on) => { s.ov.today = on; });
bindValue('#ovRole', (s, v) => { s.ov.role = v; });
bindValue('#ovMode', (s, v) => { s.ov.mode = v; });
$('#ovCopy').onclick = () => S.data.overlay && api.copyText(S.data.overlay).then(() => toast('Copied'));
// the link starts blurred every time, so it never shows on stream by accident
$('#ovShow').onclick = () => {
  const on = !$('#ovUrl').classList.toggle('masked');
  attr('#ovShow', 'aria-pressed', on); $('#ovShow').title = on ? 'Hide the link' : 'Show the link'; text('#ovShow span', on ? 'Hide' : 'Show');
};
