/* Streaks › Challenges: goals like "win once with every killer". Normal logs count; nothing extra to do in the Log tab. */
import { $, CH, L, ROLE, T, cname, esc, ids, toast } from '../env.js';
import { S, render, setState, st } from '../state.js';
import { attr, charCard, fillPortraits, list, onPick, pressed, show, text } from '../ui.js';

let draft = null; // the challenge being made: { role, goal, some, chars, target, win, reset, before }
const day = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export function renderChallenges() {
  const goals = st().challenges.filter(L.isGoal);
  show('#chNew', !draft); show('#chForm', draft);
  list('#chList', goals.map(c => [c.id, card(c)]).reverse(), draft ? '' : '<p class="hint">No challenges yet. Start with All Killers: win once with every killer in the game.</p>');
  fillPortraits('#chList');
  if (draft) renderForm();
}
function card(c) {
  const p = L.goalProgress(c, S.data), on = st().active === c.id, all = c.chars.length >= ids(c.role).length;
  const rule = [c.role === 'k' ? `${c.win === 4 ? '4K' : c.win + 'K or more'} is a win` : 'Escaping is a win', c.reset && 'a loss starts it over', c.since ? 'since ' + day(c.since) : 'all your logs count'].filter(Boolean).join(' · ');
  const who = c.goal === 'each' ? `<div class="chw">${c.chars.map(id => `<button type="button" class="mp${p.won.has(id) ? ' on' : ''}" data-pid="${id}" data-play="${id}" title="${esc(cname(id))}${p.won.has(id) ? ': done' : ': play'}" aria-label="${esc(cname(id))}${p.won.has(id) ? ', done' : ''}"></button>`).join('')}</div>`
    : all || (!c.name && c.chars.length === 1) ? '' : `<p class="hint">With ${esc(c.chars.map(cname).join(', '))}</p>`;
  return `<div class="card stack ch${p.done ? ' done' : ''}"><div class="row between"><div><h3>${esc(L.goalName(c))}</h3><p class="hint">${rule}</p></div><div class="chn"><b>${p.n}</b><span>of ${p.of}</span></div></div>
    <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${p.of}" aria-valuenow="${p.n}"><i style="width:${(p.n / p.of * 100).toFixed(1)}%"></i></div>${who}
    <div class="row between"><span class="hint">${p.done ? 'Complete · ' + day(p.done) : `${p.of - p.n} to go${c.reset && p.best > p.n ? ' · furthest so far ' + p.best : ''}`}</span><div class="row">
    <button type="button" class="btn ghost sm apponly" data-onov="${c.id}" aria-pressed="${on}">${on ? 'On your overlay' : 'Show on overlay'}</button><button type="button" class="btn ghost sm" data-chdel="${c.id}">Delete</button></div></div></div>`;
}

/* ---------- making one ---------- */
const start = o => { draft = { role: S.role, goal: 'each', some: false, chars: [], target: 10, win: st().settings.killerWin, reset: false, before: false, ...o }; $('#chName').value = ''; $('#chTarget').value = draft.target; render(); };
function renderForm() {
  const d = draft, k = d.role === 'k';
  pressed('#chRole', 'r', d.role); pressed('#chGoal', 'g', d.goal); pressed('#chWho', 'w', d.some ? 'some' : 'all'); pressed('#chWin', 'k', String(d.win));
  text('#chWho [data-w=all]', 'All ' + ROLE[d.role] + 's');
  show('#chWinRow', k); show('#chTargetRow', d.goal === 'wins'); show('#chGrid', d.some);
  $('#chReset').checked = d.reset; $('#chBefore').checked = d.before;
  attr('#chName', 'placeholder', L.goalName(made()));
  if (!d.some) return;
  list('#chGrid', ids(d.role).map(id => [id, charCard(id, T.theme(id), 'data-chc', { on: d.chars.includes(id) })])); fillPortraits('#chGrid');
}
const made = () => ({ ...draft, id: 'c' + Date.now().toString(36), type: 'goal', name: $('#chName').value.trim(), chars: draft.some && draft.chars.length ? draft.chars : ids(draft.role), since: draft.before ? 0 : Date.now() });
const change = f => { f(draft); render(); };

$('#chAll').onclick = () => start({ role: 'k' });
$('#chOwn').onclick = () => start({ goal: 'wins' });
$('#chCancel').onclick = () => { draft = null; render(); };
onPick('#chRole', 'r', r => change(d => { d.role = r; d.chars = []; }));
onPick('#chGoal', 'g', g => change(d => { d.goal = g; }));
onPick('#chWho', 'w', w => change(d => { d.some = w === 'some'; }));
onPick('#chWin', 'k', k => change(d => { d.win = +k; }));
onPick('#chGrid', 'chc', id => change(d => { d.chars = d.chars.includes(id) ? d.chars.filter(x => x !== id) : d.chars.concat(id); }));
$('#chTarget').oninput = e => change(d => { d.target = Math.max(1, Math.min(9999, Math.round(+e.target.value) || 1)); });
$('#chReset').onchange = e => change(d => { d.reset = e.target.checked; });
$('#chBefore').onchange = e => change(d => { d.before = e.target.checked; });
$('#chForm').onsubmit = e => {
  e.preventDefault();
  if (draft.some && !draft.chars.length) return toast('Pick at least one character');
  const { some, before, ...c } = made(); draft = null; // eslint-disable-line no-unused-vars
  setState(s => { s.challenges.push(c); const now = s.challenges.find(x => x.id === s.active); if (!now || L.goalProgress(now, S.data).done) s.active = c.id; }); // the first one goes on the overlay by itself
  toast('Challenge started. Just log your trials.');
};
onPick('#chList', 'onov', id => setState(s => { s.active = s.active === id ? null : id; }));
let sure = null;
onPick('#chList', 'chdel', (id, b) => {
  if (sure !== id) { sure = id; b.textContent = 'Tap again to delete'; setTimeout(() => { sure = null; if (b.isConnected) b.textContent = 'Delete'; }, 4000); return; }
  sure = null; setState(s => { s.challenges = s.challenges.filter(c => c.id !== id); if (s.active === id) s.active = null; }); toast('Challenge deleted. Your logs stay.');
});
onPick('#chList', 'play', id => { const r = CH[id].r; S.role = r; setState(s => { s.settings.last[r] = id; s.settings.mode[r] = 'solo'; }); location.hash = '#log'; });
