/* Shared pieces for the tabs. The writers only touch the page when something is different, so an update
   costs nothing where nothing changed. An element is given as itself or as a selector. */
import { $, $$, cname, esc } from './env.js';
import { api, setSetting } from './state.js';

const at = e => typeof e === 'string' ? $(e) : e;

/* ---------- writing to the page ---------- */
const drawn = new WeakMap();
export function html(e, h) { e = at(e); if (drawn.get(e) === h) return false; drawn.set(e, h); e.innerHTML = h; return true; } // true: it was redrawn
/* a list: rows = [[key, html]], one element each. Rows that are the same stay; only new or changed ones are made. */
export function list(e, rows, empty) {
  e = at(e); if (!rows.length) { html(e, empty || ''); return; }
  const old = drawn.get(e) instanceof Map ? drawn.get(e) : (e.textContent = '', new Map()), now = new Map();
  for (const [key, h] of rows) {
    let row = old.get(key);
    if (!row || row.h !== h) { const t = document.createElement('template'); t.innerHTML = h; row = { h, el: t.content.firstElementChild }; }
    now.set(key, row);
  }
  for (const [key, row] of old) if (now.get(key) !== row) row.el.remove();
  let next = e.firstElementChild;
  for (const { el } of now.values()) if (el === next) next = next.nextElementSibling; else e.insertBefore(el, next);
  drawn.set(e, now);
}
export function text(e, t) { e = at(e); t = String(t); if (e.textContent !== t) e.textContent = t; }
export function show(e, on) { e = at(e); if (e.hidden === !!on) e.hidden = !on; }
export function value(e, v) { e = at(e); v = String(v); if (document.activeElement !== e && e.value !== v) e.value = v; } // never while you're typing in it
export function check(e, on) { e = at(e); if (e.checked !== !!on) e.checked = !!on; }
export function attr(e, k, v) { e = at(e); v = String(v); if (e.getAttribute(k) !== v) e.setAttribute(k, v); }

/* ---------- a row of buttons where one is picked: <button data-KEY="value"> ---------- */
export function pressed(box, key, v) { for (const b of at(box).querySelectorAll('button')) attr(b, 'aria-pressed', (b.dataset[key] || '') === (v || '')); }
export function onPick(box, key, go) { at(box).addEventListener('click', e => { const b = e.target.closest(`[data-${key}]`); if (b) go(b.dataset[key], b); }); }

/* ---------- form controls that are a setting: change(settings, value) ---------- */
export const bindCheck = (e, change) => { at(e).onchange = x => setSetting(s => change(s, x.target.checked)); };
export const bindValue = (e, change) => { at(e).addEventListener('change', x => setSetting(s => change(s, x.target.value))); };

/* a button that asks twice */
export function arm(btn, label, go) {
  btn = at(btn); let armed = false;
  const set = on => { armed = on; btn.textContent = on ? 'Tap again to confirm' : label; };
  btn.onclick = () => { if (armed) { set(false); go(); } else { set(true); setTimeout(() => set(false), 4000); } };
}

/* ---------- pictures ---------- */
const picture = (el, url) => { el.style.backgroundImage = `url("${url}")`; };
export const portraits = { lg: {}, sm: {} }; // the ones already here
/* a character's portrait, from the DBD Wiki (downloaded once, then cached); null when there is none yet */
export function loadPortrait(id, size) {
  size = size || 'lg';
  if (!id || !api.portrait) return Promise.resolve(null);
  const c = portraits[size]; if (c[id]) return Promise.resolve(c[id]);
  return api.portrait(id, size).then(u => { if (typeof u === 'string' && /^(data:image\/|https:\/\/deadbydaylight\.wiki\.gg\/)/.test(u)) { c[id] = u; return u; } return null; }, () => null);
}
/* one element that shows a character, now or as soon as the picture is here */
export function setPortrait(el, id, size, done) {
  el = at(el); if (el.dataset.id === id && el.style.backgroundImage) return;
  el.dataset.id = id; el.style.backgroundImage = '';
  loadPortrait(id, size).then(u => { if (u && el.dataset.id === id) { picture(el, u); if (done) done(el); } });
}
/* every <span class="mp" data-pid="k28"> inside box */
export const fillPortraits = box => at(box).querySelectorAll('[data-pid]').forEach(el => setPortrait(el, el.dataset.pid, 'sm'));
export const icons = {}; // the perk, item and add-on icons already here, by key
/* perk, item and add-on icons: list = [{ key, img, name }] for elements with data-ic="key" */
export function setIcons(list, box) {
  return api.icons(list).then(got => {
    for (const [k, u] of Object.entries(got || {})) if (u) { icons[k] = u; (box ? at(box) : document).querySelectorAll(`[data-ic="${CSS.escape(k)}"]`).forEach(el => { picture(el, u); el.classList.add('has'); }); }
  });
}
export const iconBox = (key, name, cls) => `<span class="ic${cls ? ' ' + cls : ''}" data-ic="${esc(key)}"><span class="ph">${esc((name || '?').slice(0, 1))}</span></span>`;

/* ---------- a character card in a grid (Theme tab, the picker); th = its theme colours ---------- */
export const charCard = (id, th, data, o) => `<button type="button" class="mc${o.on ? ' on' : ''}${o.why ? ' off' : ''}" ${data}="${id}"${o.why ? whyNot(o.why) : ''} style="--c:${th.a};--c2:${th.b}"><span class="mp" data-pid="${id}"></span><b>${esc(cname(id).replace(/^The /, ''))}</b><i></i>${o.why ? '<em>Taken</em>' : ''}</button>`;
export const whyNot = why => ` aria-disabled="true" data-why="${esc(why)}" title="${esc(why)}"`;

/* ---------- words ---------- */
export const RARITY = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', veryrare: 'Very rare', ultrarare: 'Ultra rare', visceral: 'Visceral' };
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const when = t => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const ago = t => { if (!t) return ''; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; };
export const credit = (f, src) => `Source: <a href="${esc(src.url)}" target="_blank" rel="noopener">${esc(src.name)}</a>${f && f.t ? ' · ' + ago(f.t) : ''}${f && f.error ? ` · <span class="err">${esc(f.error)}</span>` : ''}`;
export const link = (url, name) => `<a href="#" data-ext="${esc(url)}">${esc(name)}</a>`; // opens in your browser
document.addEventListener('click', e => { const a = e.target.closest('[data-ext]'); if (a) { e.preventDefault(); api.openExternal(a.dataset.ext); } });

export const replay = (el, cls) => { el = at(el); el.classList.remove(cls); void el.getBoundingClientRect(); el.classList.add(cls); }; // starts a CSS animation again
export { $, $$ };
