/* The browser tracker's data: the same shape as the app's data file, kept in this browser only (localStorage),
   so a downloaded copy can be opened in the desktop app (Data > Restore). */
import { useEffect, useState } from 'react';
const KEY = 'uro-web-v1';
const L = () => globalThis.UroLogic;

function read() {
  let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage blocked or empty */ }
  const l = L();
  return { matches: ((d && Array.isArray(d.matches) && d.matches) || []).map(l.cleanMatch).filter(Boolean), state: l.normState((d && d.state) || {}) };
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
    try { localStorage.setItem(KEY, JSON.stringify(d)); setSaved(true); } catch { setSaved(false); }
    setData(d); return out;
  };
  return [data, change, saved];
}
export function download(data) {
  const a = document.createElement('a'), d = new Date(), p = n => String(n).padStart(2, '0');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'uro', from: 'web', savedAt: d.toISOString(), matches: data.matches, state: data.state }, null, 1)], { type: 'application/json' }));
  a.download = `Uro logs from browser ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
