/* Codes as supply cases (from DBD Coupons): hold to search like in DBD, then the lid opens. */
import { $, calm, esc, toast } from '../env.js';
import { S, api, render, setState, st } from '../state.js';
import { credit, html, onPick, show, text } from '../ui.js';

const CASE = `<svg class="case" viewBox="0 0 120 90" aria-hidden="true"><g class="spray"><rect x="49" y="22" width="22" height="46" rx="5"/><rect x="54" y="12" width="12" height="12" rx="2"/><rect x="52" y="38" width="16" height="16" rx="2" class="lbl"/></g><rect class="body" x="8" y="40" width="104" height="44" rx="4"/><path class="cross" d="M60 50v24M48 62h24" stroke-width="6"/><g class="lid"><rect x="8" y="14" width="104" height="26" rx="4"/><path d="M44 14V6h32v8" fill="none" stroke-width="5"/><rect x="22" y="34" width="10" height="10" rx="2" class="latch"/><rect x="88" y="34" width="10" height="10" rx="2" class="latch"/></g></svg>`;

export function renderCodeBadge() {
  const f = S.data.feeds && S.data.feeds.codes, n = ((f && f.list) || []).filter(c => c.isNew && !st().redeemed[c.code]).length;
  show('#codeBadge', n); text('#codeBadge', n);
}
export function renderCodes() {
  const f = S.data.feeds.codes;
  html('#codesCredit', credit(f, S.data.feeds.sources.codes));
  html('#codeList', (f.list || []).map(c => {
    const open = S.openCase === c.code, used = !!st().redeemed[c.code], code = esc(c.code);
    return `<article class="sc ${c.isNew ? 'anti' : 'spray'}${open ? ' open' : ''}${used ? ' used' : ''}"><button type="button" class="lidbtn" data-open="${code}" aria-expanded="${open}" aria-label="${esc(c.reward)}">${CASE}${c.isNew && !used ? '<i class="nw"></i>' : ''}<span class="cbar"><i></i></span></button>`
      + `<p class="rw">${esc(c.reward || 'Reward')}</p>`
      + (open ? `<div class="reveal"><div class="code">${code}</div><div class="row"><button class="btn red" type="button" data-copy="${code}">Copy</button><button class="btn ghost" type="button" data-red="${code}">${used ? 'Used ✓' : 'Used'}</button></div>${c.expires ? `<p class="hint">Expires ${esc(c.expires)}</p>` : ''}</div>` : '')
      + '</article>'; }).join('') || `<p class="hint">${f.error ? esc(f.error) : 'Loading…'}</p>`);
}
const openCase = code => { S.openCase = code; render(); };
onPick('#codeList', 'open', (code, b) => {
  if (S.openCase === code) return openCase(null);
  const card = b.closest('.sc'); if (card.classList.contains('searching')) return;
  card.classList.add('searching'); setTimeout(openCase, calm() ? 0 : 650, code);
});
onPick('#codeList', 'copy', code => api.copyText(code).then(() => toast('Copied ' + code)));
onPick('#codeList', 'red', code => setState(s => { if (s.redeemed[code]) delete s.redeemed[code]; else s.redeemed[code] = true; }));
