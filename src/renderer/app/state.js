/* What the window is showing, and the way to Uro's core (window.uro: ../../core/core.js).
   Opened without it (the website's live demo), it runs on the in-memory preview. */
import { L } from './env.js';
import { previewApi } from './preview.js';

export const api = window.uro || previewApi();

export const S = {
  data: null,          // everything from the core: matches, state (settings, adepts...), feeds
  view: 'log',         // the open tab
  role: 'k',           // killer or survivor on the Log tab
  mood: null,          // 'win' | 'loss' after the last logged trial (Wesker's quotes)
  adeptFilter: 'all',
  openCase: null,      // the code whose case is open
  gridRole: null       // Theme tab: which mains are listed
};
export const st = () => S.data.state;
export const win = m => L.win(m, st());

let draw = () => {};
export const onRender = f => { draw = f; };
export const render = () => draw();

/* change(settings, state) edits a copy; it shows at once and the core saves it */
export function setState(change) {
  const s = JSON.parse(JSON.stringify(st())); change(s);
  S.data.state = L.normState(s); render();
  return api.setState(S.data.state);
}
export const setSetting = change => setState(s => change(s.settings));
