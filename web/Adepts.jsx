/* /uro/adepts/: a checklist of every adept achievement, saved in the browser. */
import { useState } from 'react';
import { Ad, DlButton } from './ui.jsx';
import { useUro } from './data.js';

export default function Adepts() {
  const [data, change] = useUro(), [left, setLeft] = useState(false);
  const R = globalThis.UroRoster, got = data ? data.state.adepts : {};
  const list = (r, title) => {
    const ids = R.ids(r), n = ids.filter(id => got[id]).length;
    return (
      <section className="card" key={r}>
        <h2 className="h3">{title} <span className="cnt">{n} / {ids.length}</span></h2>
        <ul className="checks">{ids.filter(id => !left || !got[id]).map(id => (
          <li key={id}><label><input type="checkbox" checked={!!got[id]} onChange={() => change(d => { if (d.state.adepts[id]) delete d.state.adepts[id]; else d.state.adepts[id] = true; })} /><span>Adept {R.cname(id).replace(/^The /, '')}</span></label></li>
        ))}</ul>
      </section>
    );
  };
  const k = R.ids('k').length, s = R.ids('s').length;
  return (
    <>
      <header className="phead"><h1>DBD adept checklist</h1><p className="lead">All {k} killers and {s} survivors in Dead by Daylight. Tick off the adepts you have; your list is saved in this browser.</p></header>
      <section className="card stack">
        <p className="body">An adept is the achievement for winning with only a character’s own three perks. As a killer you need a merciless victory; as a survivor you need to escape. Uro for Windows and Linux can read your Steam achievements and tick these off for you.</p>
        <div className="row"><DlButton /><button type="button" className="btn" aria-pressed={left} onClick={() => setLeft(!left)}>{left ? 'Show all' : 'Show what’s left'}</button></div>
      </section>
      <div className="grid2 gap top">{list('k', 'Killer adepts')}{list('s', 'Survivor adepts')}</div>
      <Ad slot="tool" />
    </>
  );
}
