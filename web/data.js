/* The browser tracker's data: the same shape as the app's data file, kept in this browser only (localStorage),
   shared with Uro in the browser (uro-web.js). */
import { useEffect, useState } from 'react';
const KEY = 'uro-web-v1';
const L = () => globalThis.UroLogic;

function read() {
  let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage blocked or empty */ }
  const l = L();
  return { all: d, matches: ((d && Array.isArray(d.matches) && d.matches) || []).map(l.cleanMatch).filter(Boolean), state: l.normState((d && d.state) || {}) };
}
/* [data, change(fn), saved]. data is null while the page is prerendered and until the browser has read it. */
export function useUro() {
  const [data, setData] = useState(null), [saved, setSaved] = useState(true);
  useEffect(() => {
    setData(read());
    const other = e => { if (e.key === KEY) setData(read()); }; // logged in another tab
    addEventListener('storage', other); return () => removeEventListener('storage', other);
  }, []);
  const change = fn => {
    const d = read(), out = fn(d); d.state = L().normState(d.state);
    try { localStorage.setItem(KEY, JSON.stringify({ ...d.all, matches: d.matches, state: d.state })); setSaved(true); } catch { setSaved(false); }
    setData(d); return out;
  };
  return [data, change, saved];
}
