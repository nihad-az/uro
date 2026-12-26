/* Streaks › Stats: how you do with each character, the last 30 days next to all time. Solo trials. */
import { $, L, cname, esc } from '../env.js';
import { S, render } from '../state.js';
import { fillPortraits, html, list, onPick, plural, pressed, show, value } from '../ui.js';

const DAYS = 30;
let role = null, sort = 'trials';
const rate = x => x.trials ? x.wins / x.trials * 100 : -1, pct = x => x.trials ? Math.round(rate(x)) + '%' : '–', kills = x => x.trials ? (x.kills / x.trials).toFixed(1) : '–';
const SORT = { trials: (a, b) => b.all.trials - a.all.trials, rate: (a, b) => rate(b.all) - rate(a.all) || b.all.trials - a.all.trials,
  recent: (a, b) => rate(b.recent) - rate(a.recent) || b.recent.trials - a.recent.trials, name: (a, b) => cname(a.id).localeCompare(cname(b.id)) };

export function renderStats(who) {
  role = role || who;
  pressed('#stRole', 'r', role); value('#stSort', sort);
  const s = L.stats(S.data, role, Date.now() - DAYS * 864e5), k = role === 'k', word = k ? 'Win rate' : 'Escape rate';
  show('#stBody', s.all.trials); show('#stNone', !s.all.trials); show('#stSpread', k);
  if (!s.all.trials) return;
  const tile = (name, f) => `<div class="tile"><span>${name}</span><b>${f(s.recent)}</b><small>Last ${DAYS} days</small><em>${f(s.all)} all time</em></div>`;
  const pick = (name, c) => `<div class="tile who"><span>${name}</span>${c ? `<div class="row"><i class="mp" data-pid="${c.id}"></i><div><b>${esc(cname(c.id))}</b><small>${pct(c.all)} of ${plural(c.all.trials, 'trial')}</small></div></div>` : `<small>Shows up once two characters have ${L.RANKED} trials each.</small>`}</div>`;
  if (html('#stTiles', tile(word, pct) + (k ? tile('Kills per trial', kills) : '') + tile('Trials', x => x.trials) + pick('Your best', s.best) + pick('Your worst', s.worst))) fillPortraits('#stTiles');
  if (k) { // how your trials end; the bars are all one thing (trials), so all one colour
    const top = Math.max(...s.spread);
    html('#stBars', s.spread.map((n, i) => `<div title="${i}K: ${plural(n, 'trial')}, ${Math.round(n / s.all.trials * 100)}%"><b>${n}</b><i style="height:${top ? (n / top * 72).toFixed(1) : 0}px"></i><span>${i}K</span></div>`).join(''));
  }
  list('#stList', s.chars.sort(SORT[sort]).map(c => [c.id, `<div class="sr"><span class="mp" data-pid="${c.id}"></span><span class="nm"><b>${esc(cname(c.id))}</b><small>${plural(c.all.trials, 'trial')}${k ? ` · ${kills(c.all)} kills` : ''}</small></span>
    <span class="rt" title="${c.all.wins} of ${c.all.trials}"><i><u style="width:${rate(c.all).toFixed(1)}%"></u></i><b>${pct(c.all)}</b></span><span class="n"><b>${pct(c.recent)}</b><small>${DAYS} days</small></span></div>`]));
  fillPortraits('#stList');
}
onPick('#stRole', 'r', r => { role = r; render(); });
$('#stSort').onchange = e => { sort = e.target.value; render(); };
