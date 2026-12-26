/* Log: pick who you play, click the result, watch the ring. */
import { $, CH, L, ROLE, cname, esc, ids, toast } from '../env.js';
import { S, api, render, setSetting, st, win } from '../state.js';
import { arm, bindCheck, bindValue, check, html, list, loadPortrait, onPick, plural, pressed, setPortrait, show, text, value } from '../ui.js';
import { eggOn, uroNow } from '../wesker.js';
import { pal } from '../look.js';
import { renderSuggest } from '../suggest.js';
import { openPicker, pickerOpen, setChar } from '../picker.js';

/* solo killer, 2v8 duo, solo survivor, squad: their buttons, and what a click logs */
const numbers = (n, wins, label) => Array.from({ length: n + 1 }, (_, v) => [v, label(v), v >= wins]);
const KINDS = {
  k: { solo: { cls: '', buttons: s => numbers(4, s.killerWin, v => v + 'K'), log: (s, v) => ({ k: Math.min(4, v), a: s.adeptMode }), pill: m => +m.k + 'K' },
    duo: { cls: ' duo', max: 8, buttons: s => numbers(8, s.duoWin, v => v), log: (s, v) => ({ mode: 'duo', k: v, p: s.duo.name, pc: s.duo.c }), pill: m => m.k + '/8', note: m => ' · 2v8' + (m.p ? ' with ' + m.p : '') } },
  s: { solo: { cls: ' s', max: -1, buttons: () => [[1, 'Escaped', true], [0, 'Died', false]], log: (s, v) => ({ e: !!v, a: s.adeptMode }), pill: m => m.e ? 'ESC' : 'DEAD' },
    squad: { cls: '', buttons: s => numbers(4, s.squadWin, v => v + '/4'), log: (s, v) => ({ mode: 'squad', n: v, q: s.squad.names }), pill: m => m.n + '/4', note: m => { const n = L.squadNames(m.q); return ' · squad' + (n.length ? ' with ' + n.join(', ') : ''); } } }
};
const MODES = { k: [['solo', 'Solo'], ['duo', '2v8 duo']], s: [['solo', 'Solo'], ['squad', 'Squad']] };
const mode = () => st().settings.mode[S.role], kind = () => KINDS[S.role][mode()];
const kindOf = m => KINDS[m.r][L.modeOf(m)];
const time = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export function renderLog() {
  const s = st().settings, role = S.role, md = mode(), c = CH[s.last[role]] && CH[s.last[role]].r === role ? s.last[role] : ids(role)[0];
  pressed('#role', 'r', role);
  html('#mode', MODES[role].map(([v, t]) => `<button type="button" data-m="${v}" aria-pressed="${md === v}">${t}</button>`).join(''));
  setChar('#charBtn', c);
  show('#duoBox', md === 'duo'); show('#squadBox', md === 'squad');
  show($('#adept').closest('label'), md === 'solo'); // no adepts in 2v8 or squads
  if (md === 'duo') { setChar('#duoBtn', s.duo.c); value('#duoName', s.duo.name); }
  if (md === 'squad') value('#squadNames', s.squad.names);
  check('#adept', s.adeptMode); check('#hkOn', s.hotkeys);
  text('#hkErr', S.data.hotkeyErrors && S.data.hotkeyErrors.length ? 'In use by another app: ' + S.data.hotkeyErrors.join(', ') : '');
  $('#res').className = 'res' + kind().cls;
  html('#res', kind().buttons(s).map(([v, t, w]) => `<button type="button" data-v="${v}" class="${w ? 'win' : ''}">${t}</button>`).join(''));
  renderRing(s, role, md, c);
  renderSuggest();
  renderRecent();
}

let ringKey = '', behindKey = '', shown = null;
export const ringNow = () => shown; // what the ring shows, for the Share picture
function renderRing(s, role, md, c) {
  const mine = md === 'squad' ? L.squadOf(S.data.matches, s.squad.names) : L.stream(S.data.matches, role, md), all = L.run(mine, st()); // squads: this group of teammates only
  // solo: the ring is the selected character's streak (with anything you brought in); 2v8 / squad: the team streak
  const r = md === 'solo' ? L.charStreak(S.data, c) : all, today = L.today(mine), won = today.filter(win).length;
  const uro = (md === 'solo' || eggOn()) && uroNow().on, p = uro ? null : pal(), key = [role + md, r.cur, uro ? 'uro' : p.wesker ? 'w' : p.id + p.a + p.b].join(':');
  shown = { n: r.cur, uro, who: md === 'duo' ? [c, s.duo.c] : [c], title: md === 'duo' ? '2v8 duo' : md === 'squad' ? 'Squad escapes' : cname(c),
    sub: [s.name, ...(md === 'duo' ? [s.duo.name] : md === 'squad' ? L.squadNames(s.squad.names) : [])].filter(Boolean).join(' & '),
    facts: [[r.best, 'Best streak'], ...(today.length ? [[`${won}–${today.length - won}`, 'Today']] : []), ...(r.trials ? [[Math.round(r.wins / r.trials * 100) + '%', role === 'k' ? 'Win rate' : 'Escaped']] : [])] };
  if (key !== ringKey) { // only when the streak or colours change, so the liquid keeps flowing
    const [was, n] = ringKey.split(':');
    $('#gauge').innerHTML = L.gaugeSVG(r.cur, 'main', { prev: was && was[0] === role ? +n : r.cur, see: md !== 'duo', pal: p }); ringKey = key;
    $('#gauge').setAttribute('aria-label', (md === 'solo' ? cname(c) : ROLE[role]) + ' win streak ' + r.cur);
  }
  renderBehind(md === 'duo' ? [c, s.duo.c] : [c]);
  const stat = (n, t) => `<div><b>${n}</b><span>${t}</span></div>`;
  html('#stats', stat(r.best, { duo: 'Best duo', squad: 'Best, this squad' }[md] || 'Best') + stat(`${won}–${today.length - won}`, 'Today')
    + (md === 'duo' ? stat(s.duoWin + '+', 'of 8 to win') : md === 'squad' ? stat(L.squads(S.data).length, 'Squads') : stat(all.cur, `All ${ROLE[role].toLowerCase()}s`)));
}
/* behind the ring: your character, or in 2v8 both killers peeking out, like on the overlay */
function renderBehind(who) {
  const key = who.join('+'); if (key === behindKey) return; behindKey = key;
  const one = $('#kp'), duo = $('#kpDuo'), pair = who.length > 1;
  one.classList.remove('on'); show(duo, pair); duo.innerHTML = '';
  if (!pair) loadPortrait(who[0], 'lg').then(u => {
    if (behindKey !== key) return;
    if (!u) { behindKey = ''; return; } // offline: try again next time
    one.style.backgroundImage = `url("${u}")`; one.classList.add('on');
  });
  else who.forEach((id, i) => {
    const el = document.createElement('span'); el.className = 'pk ' + (i ? 'k2' : 'k1'); el.title = (i ? 'Partner: ' : 'You: ') + cname(id); duo.appendChild(el);
    setPortrait(el, id, 'lg', () => el.classList.add('has')); // no picture yet: nothing shows
  });
}
function renderRecent() {
  const ms = S.data.matches;
  text('#logCount', ms.length ? plural(ms.length, 'trial') + ' logged' : '');
  list('#recent', ms.slice(-8).reverse().map(m => { const k = kindOf(m);
    return [m.t, `<li><span class="pill${win(m) ? ' w' : ''}">${k.pill(m)}</span><span>${esc(cname(m.c) + (k.note ? k.note(m) : m.a ? ' · adept' : ''))}</span><time>${time(m.t)}</time><button class="x" type="button" data-del="${m.t}" aria-label="Delete">×</button></li>`]; }), '<li class="empty">No trials yet.</li>');
}

/* ---------- logging ---------- */
const logResult = v => api.addMatch({ c: st().settings.last[S.role], ...kind().log(st().settings, v) });
onPick('#res', 'v', v => logResult(+v));
$('#undo').onclick = () => api.undo();
onPick('#recent', 'del', t => api.deleteMatch(+t));
arm('#delLogs', 'Delete logs', () => { S.mood = null; api.deleteLogs(); });
addEventListener('keydown', e => {
  const a = document.activeElement, tag = (a && a.tagName) || '';
  if (S.view !== 'log' || !S.data || pickerOpen() || !$('#share').hidden || e.ctrlKey || e.metaKey || e.altKey || /SELECT|TEXTAREA/.test(tag) || (tag === 'INPUT' && a.type !== 'checkbox')) return;
  const key = e.key.toLowerCase(), digit = /^(?:Digit|Numpad)([0-9])$/.exec(e.code || ''), n = digit ? +digit[1] : /^[0-9]$/.test(key) ? +key : -1; // top row or numpad
  const solo = S.role === 's' && mode() === 'solo';
  if (n >= 0 && n <= (kind().max || 4)) logResult(n);
  else if (solo && key === 'e') logResult(1); else if (solo && key === 'd') logResult(0); else if (key === 'u') api.undo();
});

/* ---------- who you play ---------- */
onPick('#role', 'r', r => { S.role = r; S.mood = null; render(); });
onPick('#mode', 'm', m => {
  const s = st().settings, was = s.last.k;
  // 2v8 only has some killers: switch to one that's allowed (and not your partner's)
  const swap = m === 'duo' && !L.DUO_KILLERS.includes(was) ? L.DUO_KILLERS.find(k => k !== s.duo.c) : null;
  setSetting(x => { x.mode[S.role] = m; if (swap) x.last.k = swap; });
  if (swap) toast(`${cname(was)} isn't in 2v8. Switched to ${cname(swap)}.`);
});
const duoRules = (taken, who) => ({ only: L.DUO_KILLERS, blocked: { [taken]: `${who} playing ${cname(taken)}. In 2v8 the two killers can't be the same.` } });
$('#charBtn').onclick = () => {
  const s = st().settings, r = S.role, pick = id => setSetting(x => { x.last[r] = id; });
  if (mode() === 'duo') openPicker('k', s.last.k, 'Your 2v8 killer', pick, duoRules(s.duo.c, 'Your partner is'));
  else openPicker(r, s.last[r], r === 'k' ? 'Pick your killer' : 'Pick your survivor', pick);
};
$('#duoBtn').onclick = () => openPicker('k', st().settings.duo.c, 'Your partner\'s killer', id => setSetting(s => { s.duo.c = id; }), duoRules(st().settings.last.k, 'You\'re'));
bindValue('#duoName', (s, v) => { s.duo.name = v; });
bindValue('#squadNames', (s, v) => { s.squad.names = v; });
bindCheck('#adept', (s, on) => { s.adeptMode = on; });
bindCheck('#hkOn', (s, on) => { s.hotkeys = on; });
