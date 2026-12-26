/* The popup for choosing a character, perk, item or add-on. */
import { $, CH, T, cname, esc, ids, toast } from './env.js';
import { RARITY, charCard, fillPortraits, html, iconBox, setIcons, show, text, setPortrait, whyNot } from './ui.js';

let open = null; // { cards(query) -> html, filled(), done(id) }
const has = (words, q) => !q || words.toLowerCase().includes(q);
const words = id => CH[id].name + ' ' + (CH[id].sub || '');
export const findChars = (role, q) => ids(role).filter(id => has(words(id), q));
export const pickerOpen = () => !!open;

function openWith(title, p) {
  open = p; text('#pkTitle', title); $('#pkFind').value = ''; show('#picker', true);
  draw(); setTimeout(() => $('#pkFind').focus(), 30);
}
function draw() { if (open && html('#pkGrid', open.cards($('#pkFind').value.trim().toLowerCase()) || '<p class="hint">No match.</p>')) open.filled(); }
export function closePicker() { show('#picker', false); open = null; }

/* opts.only = the ids allowed (2v8 roster); opts.blocked = { id: reason }, greyed out with the reason on hover */
export function openPicker(role, current, title, done, { only, blocked = {} } = {}) {
  openWith(title, {
    done, filled: () => fillPortraits('#pkGrid'),
    cards: q => findChars(role, q).filter(id => !only || only.includes(id)).map(id => charCard(id, T.theme(id), 'data-pk', { on: current === id, why: blocked[id] })).join('')
  });
}
/* items = [{ id, n, img, kind, o?, ra? }] */
export function openList(title, items, current, done, { blocked = {} } = {}) {
  let list = [];
  const icon = x => x.kind + ':' + x.id;
  openWith(title, {
    done: id => done(items.find(x => x.id === id)),
    filled: async () => { const all = list.map(x => ({ key: icon(x), img: x.img, name: x.n })); for (let i = 0; i < all.length && open; i += 40) await setIcons(all.slice(i, i + 40), '#pkGrid'); },
    cards: q => {
      list = items.filter(x => has(x.n + ' ' + (x.o ? cname(x.o) : ''), q)).slice(0, 400);
      return list.map(x => { const why = blocked[x.id], small = x.o ? cname(x.o) : RARITY[x.ra];
        return `<button type="button" class="mc gi ${x.kind}${x.ra ? ' r-' + x.ra : ''}${current === x.id ? ' on' : ''}${why ? ' off' : ''}" data-pk="${esc(x.id)}"${why ? whyNot(why) : ''}>${iconBox(icon(x), x.n)}<b>${esc(x.n)}</b>${small ? `<small>${esc(small)}</small>` : ''}${why ? '<em>In build</em>' : ''}</button>`; }).join('');
    }
  });
}
$('#pkFind').addEventListener('input', draw);
$('#pkClose').onclick = closePicker;
$('#picker').addEventListener('click', e => {
  if (e.target.id === 'picker') return closePicker();
  const b = e.target.closest('[data-pk]'); if (!b || !open) return;
  if (b.classList.contains('off')) return toast(b.dataset.why);
  const { done } = open; closePicker(); done(b.dataset.pk);
});
addEventListener('keydown', e => {
  if (!open) return;
  if (e.key === 'Escape') closePicker();
  if (e.key === 'Enter') { const first = $('#pkGrid [data-pk]:not(.off)'); if (first) { e.preventDefault(); first.click(); } }
});

/* the button that shows a character and opens the picker */
export function setChar(btn, id) { btn = $(btn); text(btn.querySelector('b'), cname(id)); setPortrait(btn.querySelector('.mp'), id, 'sm'); }
