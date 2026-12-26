/* Randomizer: random builds, with any slot chosen by you.
   Click a slot to choose it yourself (it stays on every roll); click its lock to make it random again.
   Killer: killer, power add-ons, 4 perks. Survivor: item, add-ons, 4 perks (no character: it doesn't matter who you play). */
import { $, B, L, cname, esc, toast } from '../env.js';
import { S, api, render, st } from '../state.js';
import { RARITY, html, iconBox, link, onPick, pressed, replay, setIcons, setPortrait } from '../ui.js';
import { openList, openPicker, pickerOpen } from '../picker.js';

let role = null, build = null, game = null, error = null, rolling = false, again = true; // again: the first time, show the build from last time
const kept = new Set(); // the slots you picked or locked: char, item, a0, a1, p0-p3
const icon = (kind, x) => kind + ':' + x.id;

async function loadGame() {
  if (game) return true;
  const r = await api.gameData();
  if (!r || !r.ok) { error = (r && r.error) || 'Couldn\'t load game data.'; render(); return false; }
  if (r.error) toast('Using saved game data: ' + r.error);
  game = r.data; error = null; return true;
}

/* ---------- drawing ---------- */
const lock = (slot, on) => `<button type="button" class="lock${on ? ' on' : ''}" data-lock="${slot}" aria-pressed="${on}" title="${on ? 'Kept: click to randomize again' : 'Keep on the next roll'}"><svg viewBox="0 0 24 24"><path d="M7 11V8a5 5 0 0 1 ${on ? '10 0v3' : '9.6-2'}" fill="none" stroke="currentColor" stroke-width="2.2"/><rect x="5" y="11" width="14" height="10" rx="1.5" fill="currentColor"/></svg></button>`;
function slot(kind, x, name, lockAs = name) { // a killer's power is part of the killer: it locks with them
  if (!x) return `<div class="bslot empty ${kind}" data-slot="${name}"><span class="ic"><span class="ph">+</span></span><b>Choose</b></div>`;
  const on = kept.has(lockAs), small = [RARITY[x.ra], x.o && esc(cname(x.o)), kind === 'power' && `${esc(cname(build.char))}'s power${on ? ' · locked with them' : ''}`].filter(Boolean);
  return `<div class="bslot ${kind}${x.ra ? ' r-' + x.ra : ''}${on ? ' kept' : ''}" data-slot="${name}" tabindex="0" role="button" aria-label="${esc(x.n)}: choose another">${iconBox(icon(kind, x), x.n)}${lock(lockAs, on)}<b>${esc(x.n)}</b>${small.map(t => `<small>${t}</small>`).join('')}<div class="tip">${x.d || ''}</div></div>`;
}
export function renderBuilds() {
  role = role || (st().build || {}).role || st().settings.main.role || S.role;
  pressed('#bRole', 'r', role);
  html('#bCredit', `Game data: ${link('https://dbd.tricky.lol/', 'dbd.tricky.lol')} · icons: ${link('https://deadbydaylight.wiki.gg/', 'Dead by Daylight Wiki')}`);
  if (!build && !error && !rolling) { rolling = true; roll().finally(() => { rolling = false; }); } // first visit: roll one right away
  if (error && !build) { html('#build', `<p class="hint">${esc(error)}</p>`); return; }
  if (!build || build.role !== role) return;
  const b = build, killer = b.role === 'k', main = killer ? 'power' : 'item', on = kept.has('char');
  $('#build').classList.toggle('k', killer); $('#build').classList.toggle('s', !killer);
  const changed = html('#build', (killer ? `<div class="bchar${on ? ' kept' : ''}" data-slot="char" role="button" tabindex="0" aria-label="Choose the killer"><span class="bp" id="bPic"></span>${lock('char', on)}<b>${esc(cname(b.char))}</b><small>${on ? 'Your pick' : 'Random killer'}</small></div>` : '')
    + `<div class="bgear"><div class="bitem">${slot(main, b.item, 'item', killer ? 'char' : 'item')}</div><div class="badd">${b.addons.map((x, i) => slot('addon', x, 'a' + i)).join('')}</div></div>
    <div class="bperks">${b.perks.map((x, i) => slot('perk', x, 'p' + i)).join('')}</div>`);
  if (!changed) return;
  if (killer) setPortrait('#bPic', b.char, 'lg');
  setIcons([[main, b.item], ...b.addons.map(a => ['addon', a]), ...b.perks.map(p => ['perk', p])].filter(x => x[1]).map(([k, x]) => ({ key: icon(k, x), img: x.img, name: x.n })), '#build').finally(() => keepBuild(b));
}
/* the build is saved once its pictures are here: for the OBS build card, and so it's still there next time */
function keepBuild(b) {
  if (b !== build) return; // already rolled again
  const x = (kind, y) => y && { k: icon(kind, y), n: y.n }, out = L.cleanBuild({ role: b.role, char: b.char, item: x(b.role === 'k' ? 'power' : 'item', b.item), addons: b.addons.map(a => x('addon', a)), perks: b.perks.map(p => x('perk', p)) });
  if (JSON.stringify(out) !== JSON.stringify(st().build)) api.setBuild(out);
}
/* the build from last time, as slots to roll with */
function lastBuild() {
  const b = st().build; if (!b || b.role !== role) return null;
  const id = x => x ? x.k.slice(x.k.indexOf(':') + 1) : null, pool = role === 'k' ? (game.powers[b.char] || { addons: [] }).addons : game.addons;
  return { char: b.char, item: game.items.find(i => i.id === id(b.item)), perks: b.perks.map(p => game.perks[id(p)] || null), addons: b.addons.map(a => pool.find(y => y.id === id(a)) || null) };
}

/* ---------- rolling ---------- */
const keep = (list, prefix) => list.map((x, i) => kept.has(prefix + i) ? x : null);
async function roll() {
  if (!(await loadGame())) return;
  const old = build && build.role === role ? { char: kept.has('char') ? build.char : null, item: kept.has('item') ? build.item : null, perks: keep(build.perks, 'p'), addons: keep(build.addons, 'a') } : !build && again ? lastBuild() || {} : {};
  again = false;
  replay('#build', 'rolling'); build = B.randomBuild(game, role, old); render();
}
/* choosing a slot yourself */
async function chooseSlot(name) {
  if (!(await loadGame()) || !build) return;
  const b = build, killer = b.role === 'k', i = +name[1];
  if (killer && name === 'item') name = 'char';
  const choose = change => x => { change(x); kept.add(name); render(); };
  // a new killer or item: add-ons that still fit stay, the rest are rolled again
  const newAddons = (fits, opts) => { const same = keep(b.addons, 'a').map(x => x && fits(x) ? x : null); same.forEach((x, j) => { if (!x) kept.delete('a' + j); }); b.addons = B.randomBuild(game, b.role, { ...opts, addons: same }).addons; };
  const list = (title, kind, items, now, set, others = []) => openList(title, items.map(x => ({ ...x, kind })), now && now.id, choose(set), { blocked: Object.fromEntries(others.filter(Boolean).map(x => [x.id, 'Already in this build'])) });
  if (name === 'char') return openPicker('k', b.char, 'Randomize with this killer', choose(id => {
    b.char = id; const p = game.powers[id]; if (!p) return;
    b.item = { id: p.id, n: p.n, d: p.d, img: p.img, power: true };
    newAddons(x => p.addons.some(a => a.id === x.id), { char: id });
  }));
  if (name === 'item') return list('Choose an item', 'item', game.items, b.item, x => { b.item = x; newAddons(a => a.t === x.t, { item: x }); });
  if (name[0] === 'a') return list('Choose an add-on', 'addon', killer ? (game.powers[b.char] || { addons: [] }).addons : game.addons.filter(a => a.t === b.item.t), b.addons[i], x => { b.addons[i] = x; }, [b.addons[1 - i]]);
  const perks = Object.values(game.perks).filter(p => p.r === b.role).sort((x, y) => x.n.localeCompare(y.n));
  list('Choose a perk', 'perk', perks, b.perks[i], x => { b.perks[i] = x; }, b.perks.filter((_, j) => j !== i));
}
$('#roll').onclick = roll;
onPick('#bRole', 'r', r => { if (r !== role) { role = r; build = null; kept.clear(); roll(); } });
$('#build').addEventListener('click', e => {
  const l = e.target.closest('[data-lock]'), s = e.target.closest('[data-slot]');
  if (l) { const k = l.dataset.lock; if (!kept.delete(k)) kept.add(k); render(); } else if (s) chooseSlot(s.dataset.slot);
});
$('#build').addEventListener('keydown', e => { const s = e.target.closest('[data-slot]'); if (s && e.key === 'Enter' && !e.target.closest('[data-lock]')) { e.preventDefault(); chooseSlot(s.dataset.slot); } });
$('#bClear').onclick = () => { kept.clear(); render(); toast('Everything is random again'); };
addEventListener('keydown', e => { if (S.view === 'builds' && !pickerOpen() && (e.key === ' ' || e.key === 'r') && !/INPUT|TEXTAREA|BUTTON/.test(document.activeElement.tagName)) { e.preventDefault(); roll(); } });
