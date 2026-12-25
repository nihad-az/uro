/* /uro/web/: Uro in the browser. The essentials only: log a trial, see the streak. Saved in this browser. */
import { useEffect, useRef, useState } from 'react';
import { Ad, DlButton, Icon, useSite } from './ui.jsx';
import { download, useUro } from './data.js';

const time = t => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const byName = r => { const R = globalThis.UroRoster; return R.ids(r).map(id => [id, R.cname(id)]).sort((a, b) => a[1].replace(/^The /, '').localeCompare(b[1].replace(/^The /, ''))); };

function Ring({ n }) {
  const ref = useRef(null), prev = useRef(n);
  useEffect(() => { ref.current.innerHTML = globalThis.UroLogic.gaugeSVG(n, 'wg', { prev: prev.current }); prev.current = n; }, [n]);
  return <svg ref={ref} className="gauge" viewBox="0 0 220 220" role="img" aria-label={'Current win streak: ' + n} />;
}

function Tracker() {
  const [data, change, saved] = useUro();
  const [role, setRole] = useState('k'), [msg, setMsg] = useState('');
  const L = globalThis.UroLogic, R = globalThis.UroRoster;
  const c = data ? data.state.settings.last[role] : role === 'k' ? 'k1' : 's0';
  const log = v => change(d => { const r = L.applyAdd(d, { c, [role === 'k' ? 'k' : 'e']: role === 'k' ? v : !!v }); if (r) setMsg(r.toast); });
  const undo = () => change(d => { if (d.matches.pop()) setMsg('Last trial removed'); });
  const keys = useRef(null); keys.current = { log, undo, role };
  useEffect(() => {
    const on = e => {
      if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
      const k = e.key.toLowerCase(), x = keys.current;
      if (x.role === 'k' && /^[0-4]$/.test(k)) x.log(+k); else if (x.role === 's' && k === 'e') x.log(1); else if (x.role === 's' && k === 'd') x.log(0); else if (k === 'u') x.undo();
    };
    addEventListener('keydown', on); return () => removeEventListener('keydown', on);
  }, []);
  const s = data ? L.charStreak(data, c) : { cur: 0, best: 0, trials: 0, wins: 0 };
  const today = data ? data.matches.filter(m => m.r === role && L.sameDay(m.t, Date.now())) : [];
  const w = today.filter(m => L.win(m, data.state)).length, win = data ? data.state.settings.killerWin : 3;
  return (
    <>
      <div className="grid2 tracker">
        <section className="card stack" aria-label="Log a trial">
          <div className="seg">{[['k', 'Killer'], ['s', 'Survivor']].map(([r, t]) => <button key={r} type="button" aria-pressed={role === r} onClick={() => setRole(r)}>{t}</button>)}</div>
          <label className="pick"><span>Playing as</span>
            <select value={c} onChange={e => { const id = e.target.value; change(d => { d.state.settings.last[role] = id; }); }}>{byName(role).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
          {role === 'k'
            ? <div className="res">{[0, 1, 2, 3, 4].map(k => <button key={k} type="button" className={k >= win ? 'win' : ''} onClick={() => log(k)} aria-label={k + ' kills'}>{k}K</button>)}</div>
            : <div className="res two"><button type="button" className="win" onClick={() => log(1)}>Escaped</button><button type="button" onClick={() => log(0)}>Died</button></div>}
          <div className="row between">
            {role === 'k' ? <label className="pick inline"><span>A win is</span><select value={win} onChange={e => { const v = +e.target.value; change(d => { d.state.settings.killerWin = v; }); }}><option value="2">2+ kills</option><option value="3">3+ kills</option><option value="4">4 kills</option></select></label> : <span className="hint">A win is an escape.</span>}
            <button type="button" className="btn small" onClick={undo} disabled={!data || !data.matches.length}>Undo</button>
          </div>
          <p className="hint" role="status">{!saved ? 'Your browser is blocking storage, so this won’t be saved.' : msg || (role === 'k' ? 'Keys: 0–4 to log, U to undo.' : 'Keys: E escaped, D died, U to undo.')}</p>
        </section>
        <section className="card" aria-label="Win streak">
          <Ring n={s.cur} />
          <div className="tstats"><div><b>{s.best}</b><span>Best with {R.cname(c)}</span></div><div><b>{w}–{today.length - w}</b><span>Today</span></div><div><b>{s.trials ? Math.round(s.wins / s.trials * 100) + '%' : '–'}</b><span>Win rate</span></div></div>
        </section>
      </div>
      <Ad slot="tool" />
      <section className="card gap" aria-label="Last trials">
        <h2 className="h3">Last trials <span className="cnt">{data ? data.matches.length : 0}</span></h2>
        {data && data.matches.length ? (
          <ul className="trials">{data.matches.slice(-10).reverse().map(m => (
            <li key={m.t}><b className={L.win(m, data.state) ? 'win' : ''}>{m.r === 'k' ? (m.k ?? 0) + 'K' : m.e ? 'Escaped' : 'Died'}</b><span>{R.cname(m.c)}</span><time>{time(m.t)}</time><button type="button" aria-label="Delete this trial" onClick={() => change(d => { d.matches = d.matches.filter(x => x.t !== m.t); })}>×</button></li>
          ))}</ul>
        ) : <p className="hint">No trials yet. Log your first one above.</p>}
        <div className="row" style={{ marginTop: 14 }}><button type="button" className="btn small" onClick={() => download(data)} disabled={!data || !data.matches.length}><Icon n="down" />Save my logs</button><span className="hint">Saved in this browser only. To move to the app, save them and restore the file under Data in Uro. That replaces what’s in the app, so do it before you log there.</span></div>
      </section>
    </>
  );
}

export default function WebApp() {
  const { pre } = useSite();
  return (
    <>
      <header className="phead"><h1>DBD win streak tracker</h1><p className="lead">Uro in your browser. Pick your killer or survivor, log each trial, watch the streak. No account, nothing to install.</p></header>
      <Tracker />
      <section className="card edge gap upsell">
        <div><h2 className="h3">The app has no ads</h2><p>And it does more: hotkeys while you play, an OBS overlay, 2v8 and squad streaks, Steam adept sync, codes, queue times, the shrine, themes and Spotify. Free for Windows and Linux.</p></div>
        <div className="row"><DlButton /><a className="btn" href={pre + 'uro/'}><Icon n="eye" />See features</a></div>
      </section>
    </>
  );
}
