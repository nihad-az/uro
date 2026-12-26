/* "For you": tips you can hide one kind at a time; hidden ones fold into one small line. */
import { $, CH, L, cname, esc, toast } from './env.js';
import { S, setSetting, st } from './state.js';
import { html, show } from './ui.js';

const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 4.4-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
let list = [], unfolded = false;

export function renderSuggest() {
  list = L.suggest(S.data, S.data.feeds);
  const hidden = L.SUG_KEYS.filter(k => st().settings.hideSug[k]), on = !!st().settings.main.role && (list.length || hidden.length);
  show('#forYou', on); if (!on) return;
  html('#suggest', list.map((x, i) => `<li><button type="button" data-sg="${i}"><b>${esc(x.text)}</b><span>${esc(x.sub || '')}</span></button><button type="button" class="sghide" data-hide="${x.key}" title="Hide this tip" aria-label="Hide: ${esc(L.SUG_NAMES[x.key])}">${EYE}</button></li>`).join('')
    || '<li class="empty">All tips are hidden.</li>');
  show('#sugHidden', hidden.length);
  html('#sugHidden', !hidden.length ? '' : `<button type="button" class="sglink" data-toggle aria-expanded="${unfolded}">${hidden.length} hidden ${unfolded ? '▴' : '▾'}</button>`
    + (unfolded ? hidden.map(k => `<button type="button" class="sgchip" data-unhide="${k}" title="Show again">${esc(L.SUG_NAMES[k])}<i>+</i></button>`).join('') + (hidden.length > 1 ? '<button type="button" class="sglink" data-unhide="*">Show all</button>' : '') : ''));
}
$('#suggest').addEventListener('click', e => {
  const h = e.target.closest('[data-hide]');
  if (h) { const k = h.dataset.hide; setSetting(s => { s.hideSug[k] = true; }); return toast(`Hidden: ${L.SUG_NAMES[k]}. Bring it back under "hidden".`); }
  const b = e.target.closest('[data-sg]'), x = b && list[+b.dataset.sg]; if (!x) return;
  if (x.char) {
    S.role = CH[x.char].r;
    setSetting(s => { s.last[S.role] = x.char; if (S.role === 'k' && !L.DUO_KILLERS.includes(x.char)) s.mode.k = 'solo'; if (x.adept) s.adeptMode = true; });
    if (x.adept) toast('Adept on for ' + cname(x.char));
  }
  if (x.go === 'adepts') S.adeptFilter = 'left';
  if (x.go && x.go !== S.view) location.hash = '#' + x.go;
});
$('#sugHidden').addEventListener('click', e => {
  if (e.target.closest('[data-toggle]')) { unfolded = !unfolded; return renderSuggest(); }
  const u = e.target.closest('[data-unhide]'); if (!u) return; const k = u.dataset.unhide;
  if (k === '*' || Object.keys(st().settings.hideSug).length <= 1) unfolded = false; // nothing left hidden: fold the line away
  setSetting(s => { if (k === '*') s.hideSug = {}; else delete s.hideSug[k]; });
});
