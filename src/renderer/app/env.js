/* The basics every part of the window uses: finding elements, the shared game data and logic, short messages. */
export const $ = s => document.querySelector(s);
export const $$ = s => [...document.querySelectorAll(s)];
export const L = window.UroLogic, T = window.UroThemes, B = window.UroBuilds;
export const { CH, ROLE, ids, cname } = window.UroRoster, esc = L.esc;

let timer;
export function toast(t) {
  if (!t) return;
  const e = $('#toast'); e.textContent = t; e.classList.add('on');
  clearTimeout(timer); timer = setTimeout(() => e.classList.remove('on'), 2600);
}
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
