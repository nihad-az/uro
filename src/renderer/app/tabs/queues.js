/* Queue times and events (Dead by Queue). */
import { $, esc } from '../env.js';
import { S, st } from '../state.js';
import { bindValue, credit, html } from '../ui.js';

const mins = v => v == null ? '–' : v < 60 ? v + 's' : Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0');
const day = x => x ? new Date(x).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '?';
const bonus = b => b ? `<i class="bonus">+${b}%</i>` : '';

export function renderQueues() {
  const f = S.data.feeds.queues, q = f.data, { region, main } = st().settings, rows = q ? q.rows : [], me = rows.find(r => r.id === region);
  html('#queuesCredit', credit(q && q.updated ? { ...f, t: q.updated } : f, S.data.feeds.sources.queues)); // when Dead by Queue last updated
  if (document.activeElement !== $('#region')) html('#region', (rows.length ? rows : [{ id: region, name: region }]).map(r => `<option value="${esc(r.id)}"${r.id === region ? ' selected' : ''}>${esc(r.name)}</option>`).join(''));
  const tile = (r, label, v, b) => `<div class="q ${r}${main.role === r ? ' mine' : ''}"><span>${label}</span><b>${me.online ? mins(v) : '–'}</b>${bonus(b)}</div>`;
  html('#qbig', !q ? `<p class="hint">${f.error ? esc(f.error) : 'Loading…'}</p>` : !me ? '' : tile('k', 'Killer', me.killer, me.bonus.killer) + tile('s', 'Survivor', me.survivor, me.bonus.survivor));
  html('#qtable', !rows.length ? '' : '<thead><tr><th>Region</th><th class="n">Killer</th><th class="n">Survivor</th></tr></thead><tbody>'
    + rows.map(r => `<tr class="${r.id === region ? 'me' : ''}${r.online ? '' : ' down'}"><td>${esc(r.name)}</td><td class="n">${r.online ? `${mins(r.killer)} ${bonus(r.bonus.killer)}` : 'offline'}</td><td class="n">${r.online ? `${mins(r.survivor)} ${bonus(r.bonus.survivor)}` : ''}</td></tr>`).join('') + '</tbody>');
  const event = (e, when) => `<div class="ev"><b>${esc(e.name)}</b><span>${when}</span></div>`;
  html('#events', (q ? q.events.current.map(e => event(e, 'Live · ends ' + day(e.end))).concat(q.events.upcoming.map(e => event(e, day(e.start) + ' – ' + day(e.end)))).join('') : '') || '<p class="hint">None announced.</p>');
}
bindValue('#region', (s, v) => { s.region = v; });
