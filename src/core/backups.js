/* Log backups: only your trials (the streak history), nothing else.
   Saved as dated files in Documents › Uro Backups, e.g. "Uro logs 2026-12-02 17-40.json",
   with a spreadsheet of the same name next to it (.xlsx: Summary, Killers, Survivors, All trials) for Excel or Google Sheets.
   Uro backs up once a day by itself, before "Delete logs", and whenever you press Back up now.
   The 30 newest files are kept. */
(function (root, name, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require);
  else { const M = root.UroMods = root.UroMods || {}; M[name] = factory(p => { const n = String(p).replace(/^.*\//, '').replace(/\.js$/, ''); return M[n] || root['Uro' + n[0].toUpperCase() + n.slice(1)]; }); }
})(typeof self !== 'undefined' ? self : this, 'backups', function (require) {
const R = require('../shared/roster.js');
const L = require('../shared/logic.js');
const X = require('./xlsx.js');
const KEEP = 30;

const pad = n => String(n).padStart(2, '0');
const stamp = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}-${pad(d.getMinutes())}`;

/* sys: the app's file access (Rust in the app, Node in the tests): read, write, remove, list, join. */
async function list(sys, dir) {
  try { return (await sys.list(dir)).map(e => e.name).filter(f => /^Uro logs .*\.json$/.test(f)).sort().reverse(); } catch (_) { return []; }
}

/* ---------- the spreadsheet ---------- */
function result(m) { return m.mode === 'duo' ? m.k + '/8 kills' : m.mode === 'squad' ? m.n + '/4 escaped' : m.r === 'k' ? m.k + 'K' : m.e ? 'Escaped' : 'Died'; }
function sheets(data, version, now) {
  const st = data.state, ms = data.matches.slice().sort((a, b) => a.t - b.t), win = m => L.win(m, st);
  const perChar = r => R.ids(r).map(id => {
    const s = L.charStreak(data, id), mine = ms.filter(m => m.c === id && !m.mode), last = mine[mine.length - 1], imp = st.imported[id];
    return [R.CH[id].name, mine.length, s.wins, mine.length - s.wins, mine.length ? { v: s.wins / mine.length, s: 'pct' } : '', s.cur, s.best, imp ? imp.best : '', !!st.adepts[id], last ? { v: last.t, s: 'date' } : ''];
  }).sort((a, b) => b[5] - a[5] || b[6] - a[6] || b[1] - a[1]);
  const group = (r, mode) => { const g = L.stream(ms, r, mode), w = g.filter(win).length, s = L.run(g, st); return [g.length, w, g.length ? { v: w / g.length, s: 'pct' } : '', s.cur, s.best]; };
  const everyone = r => [[], [{ v: r === 'k' ? 'Every killer' : 'Every survivor', s: 'bold' }, { v: 'Trials', s: 'bold' }, { v: r === 'k' ? 'Wins' : 'Escapes', s: 'bold' }, { v: 'Win rate', s: 'bold' }, { v: 'Current streak', s: 'bold' }, { v: 'Best streak', s: 'bold' }],
    ...R.ids(r).map(id => { const s = L.charStreak(data, id); return [R.CH[id].name, s.trials, s.wins, s.trials ? { v: s.wins / s.trials, s: 'pct' } : '', s.cur, s.best]; })];
  const sq = L.squads({ matches: ms, state: st }).sort((a, b) => b.cur - a.cur || b.best - a.best || b.trials - a.trials);
  const adeptN = r => R.ids(r).filter(id => st.adepts[id]).length;
  return [
    { name: 'Summary', noFreeze: true, noFilter: true, header: ['', 'Trials', 'Wins', 'Win rate', 'Current streak', 'Best streak'], rows: [
      [{ v: 'Killer (solo)', s: 'bold' }, ...group('k', 'solo')],
      [{ v: 'Survivor (solo)', s: 'bold' }, ...group('s', 'solo')],
      [{ v: '2v8 duo', s: 'bold' }, ...group('k', 'duo')],
      [{ v: 'Squads (all together)', s: 'bold' }, ...group('s', 'squad')],
      [],
      [{ v: 'Killer adepts', s: 'bold' }, { v: `${adeptN('k')} of ${R.ids('k').length}`, wide: true }],
      [{ v: 'Survivor adepts', s: 'bold' }, { v: `${adeptN('s')} of ${R.ids('s').length}`, wide: true }],
      [{ v: 'Win rules', s: 'bold' }, { v: `Killer ${st.settings.killerWin}+ kills · 2v8 ${st.settings.duoWin}+ of 8 · squad ${st.settings.squadWin}+ of 4 out`, wide: true }],
      [{ v: 'Exported', s: 'bold' }, { v: now, s: 'date' }],
      [{ v: 'Uro version', s: 'bold' }, { v: String(version || ''), wide: true }],
      ...everyone('k'), ...everyone('s')
    ] },
    { name: 'Killers', header: ['Killer', 'Trials', 'Wins', 'Losses', 'Win rate', 'Current streak', 'Best streak', 'Record brought in', 'Adept', 'Last played'], rows: perChar('k') },
    { name: 'Survivors', header: ['Survivor', 'Trials', 'Escapes', 'Deaths', 'Escape rate', 'Current streak', 'Best streak', 'Record brought in', 'Adept', 'Last played'], rows: perChar('s') },
    { name: 'Squads', header: ['Squad', 'Trials', 'Wins', 'Losses', 'Win rate', 'Current streak', 'Best streak', 'Last played'],
      rows: sq.map(x => [x.label, x.trials, x.wins, x.trials - x.wins, { v: x.wins / x.trials, s: 'pct' }, x.cur, x.best, { v: x.last, s: 'date' }]) },
    { name: 'All trials', header: ['Date', 'Role', 'Mode', 'Character', 'Result', 'Win', 'Adept', '2v8 partner', 'Partner\'s killer', 'Squad'],
      rows: ms.slice().reverse().map(m => [{ v: m.t, s: 'date' }, m.r === 'k' ? 'Killer' : 'Survivor', m.mode === 'duo' ? '2v8 duo' : m.mode === 'squad' ? 'Squad' : 'Solo', R.cname(m.c), result(m), win(m), !!m.a, m.p || '', m.pc ? R.cname(m.pc) : '', m.q || '']) }
  ];
}

/* Writes a backup (.json, only the logs) and its spreadsheet (.xlsx); returns { t, file, xlsx, count }.
   state (optional) lets the spreadsheet show win rules, adepts and streaks brought in. */
async function write(sys, dir, matches, version, now, state) {
  const d = new Date(now || Date.now()), have = new Set(await list(sys, dir));
  let name = `Uro logs ${stamp(d)}.json`, i = 2;
  while (have.has(name)) name = `Uro logs ${stamp(d)} (${i++}).json`;
  const body = { app: 'Uro', kind: 'logs', version: String(version || ''), created: d.toISOString(), count: matches.length, matches };
  const file = sys.join(dir, name);
  await sys.write(file, JSON.stringify(body, null, 1));
  let xlsx = file.replace(/\.json$/, '.xlsx');
  try { await sys.write(xlsx, await X.workbook(sheets({ matches, state: L.normState(state || {}) }, version, d.getTime()), d)); }
  catch (_) { xlsx = null; /* the JSON backup still counts; a spreadsheet open in Excel can't be overwritten */ }
  for (const old of (await list(sys, dir)).slice(KEEP)) for (const f of [old, old.replace(/\.json$/, '.xlsx')]) { try { await sys.remove(sys.join(dir, f)); } catch (_) { /* in use or gone */ } }
  return { t: d.getTime(), file, xlsx, count: matches.length };
}

/* Reads a backup (or an older full Uro export) and returns its trials, or throws a readable error. */
async function read(sys, file) {
  let j;
  try { j = JSON.parse(await sys.read(file)); } catch (_) { throw new Error('That file isn\'t a Uro backup.'); }
  const ms = j && Array.isArray(j.matches) ? j.matches : null;
  if (!ms) throw new Error('That file has no Uro logs in it.');
  return ms;
}

  return { write, read, list, sheets, KEEP, stamp };
});
