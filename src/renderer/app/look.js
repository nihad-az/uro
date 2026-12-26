/* The look: colours, background, font and cursor from the player's main or their own theme; Wesker by default. */
import { ROLE, T, cname } from './env.js';
import { st } from './state.js';
import { setPortrait, show, text } from './ui.js';

export const pal = () => T.active(st().settings);
let shown = '';
export function applyTheme(uro) {
  const p = pal(), s = st().settings, m = s.main, root = document.documentElement.style, b = document.body.classList;
  applyCursor(p, uro);
  window.uroStill = !s.bgMove; // Theme tab: "Moving background"
  const id = (p.wesker ? 'wesker' : [p.id, p.a, p.b, p.bg, p.font].join(':')) + s.bgMove;
  if (id !== shown) {
    shown = id;
    for (const [k, v] of [['--red', p.a], ['--red2', p.a2], ['--gold', p.b], ['--gold2', p.b2], ['--on-red', p.on], ['--acc-deep', p.aDeep], ['--acc-dark', p.aDark]]) p.wesker ? root.removeProperty(k) : root.setProperty(k, v);
    b.toggle('themed', !p.wesker); b.toggle('t-k', !p.wesker && p.bg === 'k'); b.toggle('t-s', !p.wesker && p.bg === 's');
    b.toggle('fdbd', p.font === 'dbd'); // the Dead by Daylight site's type; typewriter otherwise
    window.uroTheme = { rgb: p.a.slice(1).match(/../g).map(h => parseInt(h, 16)), role: p.wesker ? null : p.bg };
    if (window.uroWake) window.uroWake(); // ease over to the new colours, also while the background is paused
  }
  // the menu shows your main (also with a custom theme); Wesker's quotes come back in the default look and in Uroboros mode
  const main = !!m.id && !T.theme(m.id).wesker && !uro;
  show('#quote', !main); show('#mainChip', main);
  if (main) { text('#mainName', cname(m.id)); text('#mainRole', ROLE[m.role] + ' main'); setPortrait('#mainPic', m.id, 'sm'); }
}

/* ---------- cursor: shaped and coloured after your main (Wesker red and gold by default) ---------- */
let cursorKey = '';
function applyCursor(p, uro) {
  const a = uro ? '#ff2040' : p.a, b = uro ? '#1a0306' : p.wesker ? '#c9a24a' : p.b, shape = uro ? 'uro' : p.cursor || 'w';
  const key = a + b + shape; if (key === cursorKey) return; cursorKey = key;
  const svg = (body, w, h) => 'url("data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`) + '")';
  const arrow = {
    w: `<path d="M2 2 2 22 7.5 16.5 11 25 14.5 23.5 11 15 18.5 15Z" fill="#0b0b0d" stroke="${b}" stroke-width="1.5" stroke-linejoin="round"/><path d="M4.5 6.5 4.5 17 7.6 13.9 Z" fill="${a}"/>`,
    k: `<path d="M2 2 22 9 13 12 10 22Z" fill="#0b0b0d" stroke="${a}" stroke-width="1.6" stroke-linejoin="round"/><path d="M4.5 4.5 16 8.5 11.4 10.3Z" fill="${a}"/><path d="M10 22 12.5 14" stroke="${b}" stroke-width="1.2"/>`,
    s: `<path d="M3 3 3 21 8 16.5 11.5 24 14.5 22.6 11.2 15.3 17.5 15Z" fill="#0b0b0d" stroke="${a}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/><circle cx="6.2" cy="9.5" r="2.2" fill="${b}"/>`,
    uro: `<path d="M2 2 2 22 7.5 16.5 11 25 14.5 23.5 11 15 18.5 15Z" fill="#050203" stroke="${a}" stroke-width="1.8" stroke-linejoin="round"/><path d="M5 6c3 3 1 6 4 8" fill="none" stroke="${a}" stroke-width="1.4" stroke-linecap="round"/>`
  }[shape];
  // the hand (links and buttons) and the text cursor (typing) follow the same shape and colours
  const line = shape === 'w' ? b : a, acc = shape === 'w' ? a : b, sw = shape === 'k' ? 1.6 : 1.5, cap = shape === 's' ? 'round' : 'butt';
  const hand = `<path d="M9 2.5c1.1 0 2 .9 2 2V11l.6-.1c1-.1 1.9.5 2.1 1.4l.1.4.6-.2c1-.3 2 .2 2.4 1.1l.1.3.6-.1c1.1-.1 2.1.7 2.2 1.8V20c0 3.3-2.7 6-6 6h-2.4c-1.8 0-3.4-.9-4.4-2.3L3 18.2c-.6-.9-.4-2.1.5-2.7.8-.5 1.9-.4 2.5.4L7 17.3V4.5c0-1.1.9-2 2-2z" fill="${uro ? '#050203' : '#0b0b0d'}" stroke="${line}" stroke-width="${sw}" stroke-linejoin="round"/>`
    + (shape === 's' ? `<circle cx="9" cy="6.6" r="1.6" fill="${acc}"/>` : `<path d="M9 5v5" stroke="${acc}" stroke-width="2" stroke-linecap="${cap}"/>`)
    + (uro ? `<path d="M12.5 15c1.5 1.5.5 3.5 2 5" fill="none" stroke="${a}" stroke-width="1.3" stroke-linecap="round"/>` : '');
  const beam = `<path d="M4.5 2.5h2.5c.6 0 1 .4 1 1v17c0 .6-.4 1-1 1H4.5M11.5 2.5H9c-.6 0-1 .4-1 1v17c0 .6.4 1 1 1h2.5" fill="none" stroke="#0b0b0d" stroke-width="4" stroke-linecap="round"/>`
    + `<path d="M4.5 2.5h2.5c.6 0 1 .4 1 1v17c0 .6-.4 1-1 1H4.5M11.5 2.5H9c-.6 0-1 .4-1 1v17c0 .6.4 1 1 1h2.5" fill="none" stroke="${line}" stroke-width="1.6" stroke-linecap="${cap === 'round' ? 'round' : 'square'}"/>`
    + `<path d="M8 9v6" stroke="${acc}" stroke-width="1.6"/>`;
  const r = document.documentElement.style;
  r.setProperty('--cur', svg(arrow, 26, 28) + ' 2 2, auto');
  r.setProperty('--cur-pt', svg(hand, 22, 28) + ' 9 3, pointer');
  r.setProperty('--cur-txt', svg(beam, 16, 24) + ' 8 12, text');
}
