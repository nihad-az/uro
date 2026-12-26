/* Wesker: his quotes in the menu, and Uroboros mode (The Mastermind, or seven quick clicks on the sunglasses). */
import { $, L, toast } from './env.js';
import { S, render, st } from './state.js';
import { replay } from './ui.js';

/* quotes from Resident Evil 5 and the Resident Evil 4 remake */
const Q = {
  zero: ['A poor performance indeed.', 'Is that all you have?', 'You’re merely postponing the inevitable!'],
  low: ['Your future hinges upon this fight.', 'There’s no point in hiding.'],
  hot: ['Seven minutes. Seven minutes is all I can spare to play with you.', 'Just accept your fate!'],
  god: ['Complete global saturation.', 'Consider the village infected. Complete local saturation.']
};
const LOSS = ['How disappointing.', 'A poor performance indeed.', 'Is that all you have?', 'You’re merely postponing the inevitable!'];
const URO = ['Complete global saturation.', 'Seven minutes. Seven minutes is all I can spare to play with you.', 'Just accept your fate!', 'There’s no point in hiding.'];

export function quote() {
  const rm = L.played(S.data.matches, S.role), n = L.run(rm, st()).cur, u = uroNow();
  if (S.mood === 'loss') { let k = 0; for (let i = rm.length - 1; i >= 0 && !L.win(rm[i], st()); i--) k++; return LOSS[Math.max(0, k - 1) % LOSS.length]; }
  if (u.on) return URO[(u.streak + rm.length) % URO.length];
  const set = n >= 10 ? Q.god : n >= 5 ? Q.hot : n > 0 ? Q.low : Q.zero;
  return set[(n + rm.length) % set.length];
}
export function flashQuote(won) { $('#quote').classList.remove('hit', 'miss'); replay('#quote', won ? 'hit' : 'miss'); }

/* the easter egg: 7 seconds of Uroboros, whatever theme you're on (custom too), then it eases back to your
   own look. egg: null | 'on' | 'fading' */
let egg = null, timers = [];
const EGG_MS = 7000, EGG_FADE = 2600;
export const eggOn = () => !!egg;
export function uroNow() {
  const u = L.uroboros(S.data, S.role);
  if (u.on || !egg) return u;
  return { on: true, level: egg === 'on' ? .85 : 0, streak: u.streak, egg: true };
}
function startEgg() {
  timers.forEach(clearTimeout); egg = 'on'; render();
  toast('Complete global saturation.');
  timers = [
    setTimeout(() => { egg = 'fading'; render(); }, EGG_MS), // the glow drains away while the colours hold...
    setTimeout(() => { egg = null; document.body.classList.add('uro-out'); render(); }, EGG_MS + EGG_FADE), // ...then the colours slide back
    setTimeout(() => document.body.classList.remove('uro-out'), EGG_MS + EGG_FADE + 2200)
  ];
}
let shown = '';
export function applyUroboros() {
  const u = uroNow(), key = u.on + u.level.toFixed(2);
  if (key !== shown) {
    shown = key;
    document.body.classList.toggle('uro', u.on);
    document.body.style.setProperty('--lv', u.level.toFixed(2));
    window.uroLevel = u.level; if (window.uroWake) window.uroWake();
  }
  return u;
}

let clicks = [];
$('#mark').onclick = () => {
  replay('#mark', 'flash'); if (window.uroGlint) window.uroGlint();
  const now = Date.now(); clicks = (clicks.length && now - clicks[clicks.length - 1] < 700 ? clicks : []).concat(now); // each within 0.7 s of the last
  if (clicks.length >= 7) { clicks = []; startEgg(); }
};
