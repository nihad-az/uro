/* Streaks: every character's own streak, every squad's, and bringing in streaks from before Uro.
   Its other two pages are in stats.js and challenges.js. */
import { $, $$, CH, L, esc, ids, toast } from '../env.js';
import { S, render, setSetting, setState, st } from '../state.js';
import { renderStats } from './stats.js';
import { renderChallenges } from './challenges.js';
import { bindValue, fillPortraits, list, onPick, plural, pressed, show, text, value } from '../ui.js';

let page = 'streaks'; // 'streaks' | 'stats' | 'challenges'
let who = null, editing = false; // who: 'k' | 's' | 'q' (squads)
const SORT = { cur: (a, b) => b.cur - a.cur || b.best - a.best, best: (a, b) => b.best - a.best || b.cur - a.cur, trials: (a, b) => b.trials - a.trials, name: (a, b) => a.name.localeCompare(b.name) };

/* one row: x = { cur, best }, pic and data already html */
const row = (x, o) => `<button type="button" class="sk${o.idle ? ' idle' : ''}${o.on ? ' on' : ''}" ${o.data}>${o.pic}
  <span class="nm"><b>${esc(x.name)}</b><small>${o.small}</small></span>
  <span class="n cur"><b>${x.cur}</b><small>Current</small></span><span class="n"><b>${x.best}</b><small>Best</small></span></button>`;
const played = (x, word) => `${plural(x.trials, 'trial')} · ${Math.round(x.wins / x.trials * 100)}% ${word}`;
const field = (id, k, label, v) => `<label><span>${label}</span><input type="number" min="0" max="99999" inputmode="numeric" data-imp="${id}" data-k="${k}" value="${v}" placeholder="0"></label>`;

export function renderStreaks() {
  pressed('#skPage', 'p', page);
  show('#skStreaks', page === 'streaks'); show('#skStats', page === 'stats'); show('#skChallenges', page === 'challenges');
  if (page === 'stats') return renderStats(st().settings.main.role || S.role);
  if (page === 'challenges') return renderChallenges();
  const s = st().settings; who = who || s.main.role || S.role;
  pressed('#skRole', 'r', who);
  show('#skEdit', !editing && who !== 'q'); show('#skBar', editing); $('#skSort').disabled = editing;
  value('#skSort', s.skSort); // the sort you picked last time
  if (who === 'q') return renderSquads();
  text('#skHint', editing ? 'Bringing in streaks: fill in only the characters you have streaks with.' : 'Every character keeps their own streak. Click one to play them.');
  const rows = ids(who).map(id => ({ id, name: CH[id].name, ...L.charStreak(S.data, id) }));
  if (!editing) rows.sort(SORT[s.skSort]); // equal ones stay in the game's order
  const pic = x => `<span class="mp" data-pid="${x.id}"></span>`;
  list('#skList', rows.map(x => [x.id + editing, card(x)]));
  fillPortraits('#skList');
  function card(x) {
    const imp = st().imported[x.id];
    if (editing) return `<div class="sk edit">${pic(x)}<b>${esc(x.name)}</b>${field(x.id, 'cur', 'Current', imp ? imp.cur : '')}${field(x.id, 'best', 'Best ever', imp ? imp.best : '')}</div>`;
    return row(x, { idle: !x.trials && !imp, on: x.id === s.last[who], data: `data-play="${x.id}"`, pic: pic(x), small: x.trials ? played(x, who === 'k' ? 'wins' : 'escapes') : imp ? 'Brought in' : 'Not played yet' });
  }
}
function renderSquads() {
  text('#skHint', 'Every group of teammates keeps its own streak (same names in any order). Click one to play with them.');
  const mine = L.squadKey(st().settings.squad.names), by = SORT[st().settings.skSort];
  list('#skList', L.squads(S.data).map(x => ({ ...x, name: x.label })).sort((a, b) => by(a, b) || b.last - a.last)
    .map(x => ['squad ' + x.key, row(x, { on: x.key === mine, data: `data-squad="${esc(x.q)}"`, pic: `<span class="mp sq">${x.key ? x.label.split(', ').length + 1 : '?'}</span>`, small: played(x, 'escaped') })]),
    '<p class="hint">No squad trials yet. On the Log tab pick Survivor, then Squad, and type your teammates\' names.</p>');
}

onPick('#skPage', 'p', p => { page = p; render(); });
onPick('#skRole', 'r', r => { if (!editing) { who = r; render(); } });
bindValue('#skSort', (s, v) => { s.skSort = v; }); // saved, so it survives restarts and updates
$('#skEdit').onclick = () => { editing = true; render(); const f = $('#skList input'); if (f) f.focus(); };
$('#skCancel').onclick = () => { editing = false; render(); };
$('#skSave').onclick = () => {
  const vals = {}; let n = 0;
  for (const i of $$('#skList input[data-imp]')) (vals[i.dataset.imp] = vals[i.dataset.imp] || {})[i.dataset.k] = Math.max(0, Math.round(+i.value || 0));
  editing = false;
  setState(s => {
    for (const [id, v] of Object.entries(vals)) {
      const old = s.imported[id], cur = v.cur, best = Math.max(cur, v.best);
      if (!cur && !best) { delete s.imported[id]; continue; }
      if (old && old.cur === cur && old.best === best) continue; // unchanged: keep counting from when it was entered
      s.imported[id] = { cur, best, t: Date.now() }; n++;
    }
  });
  toast(n ? `Saved ${plural(n, 'streak')}. Uro counts on from here.` : 'No changes');
};
const play = (role, change) => { S.role = role; setSetting(change); location.hash = '#log'; };
onPick('#skList', 'squad', q => play('s', s => { s.squad.names = q; s.mode.s = 'squad'; }));
onPick('#skList', 'play', id => { const r = CH[id].r; play(r, s => { s.last[r] = id; s.mode[r] = 'solo'; }); });
