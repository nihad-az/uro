/* Adepts: tick off every adept achievement (or let Steam do it, in Settings). */
import { $, CH, ROLE, esc, ids } from '../env.js';
import { S, render, setState, st } from '../state.js';
import { html, list, onPick, pressed } from '../ui.js';

export function renderAdepts() {
  const got = st().adepts;
  $('#v-adepts').classList.toggle('sfirst', st().settings.main.role === 's');
  html('#adeptBars', ['k', 's'].map(r => { const l = ids(r), n = l.filter(id => got[id]).length;
    return `<div class="card"><h3>${ROLE[r]}s <span class="cnt">${n}/${l.length}</span></h3><div class="bar"><i style="width:${n / l.length * 100}%"></i></div></div>`; }).join(''));
  pressed('#adeptFilter', 'f', S.adeptFilter);
  for (const [r, box] of [['k', '#adeptK'], ['s', '#adeptS']]) list(box, ids(r).filter(id => S.adeptFilter === 'all' || !got[id])
    .map(id => [id, `<button type="button" class="slotb" data-ad="${id}" aria-pressed="${!!got[id]}">${esc(CH[id].name.replace(/^The /, ''))}</button>`]), '<p class="hint">All done.</p>');
}
onPick('#adeptFilter', 'f', f => { S.adeptFilter = f; render(); });
onPick('#v-adepts', 'ad', id => setState(s => { if (s.adepts[id]) delete s.adepts[id]; else s.adepts[id] = true; }));
