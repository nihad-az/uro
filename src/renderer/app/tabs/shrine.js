/* Shrine of Secrets: this week's perks. */
import { $, cname, esc } from '../env.js';
import { S, api } from '../state.js';
import { html, iconBox, link, setIcons, text } from '../ui.js';

function left(ms) {
  if (ms <= 0) return 'changing now';
  const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4);
  return 'changes in ' + (d ? d + 'd ' : '') + (d || h ? h + 'h ' : '') + m + 'm';
}
export function renderShrine() {
  const sh = S.data.shrine;
  html('#shrineCredit', `From ${link('https://dbd.tricky.lol/', 'dbd.tricky.lol')}, checked daily · icons: ${link('https://deadbydaylight.wiki.gg/', 'Dead by Daylight Wiki')}${S.data.shrineErr ? ' · ' + esc(S.data.shrineErr) : ''}`);
  text('#shrineLeft', sh ? left(sh.end - Date.now()) : '');
  if (!sh) { html('#shrineList', '<p class="hint">Loading the shrine…</p>'); return; }
  const changed = html('#shrineList', sh.perks.map(p => `<article class="sp${p.r ? ' ' + p.r : ''}">${iconBox('perk:' + p.id, p.n, 'big')}
    <div><h4>${esc(p.n)}</h4><p class="who">${p.o ? esc(cname(p.o)) + ' · ' : ''}${p.r === 'k' ? 'Killer' : p.r === 's' ? 'Survivor' : ''} perk</p><div class="desc">${p.d || ''}</div>
    <p class="cost"><span class="shard" data-ic="ui:shards" title="Iridescent Shards"></span>${(p.shards || 0).toLocaleString()} Iridescent Shards</p></div></article>`).join(''));
  // perk icons plus the game's Iridescent Shards icon, all from the DBD Wiki
  if (changed) setIcons(sh.perks.map(p => ({ key: 'perk:' + p.id, img: p.img, name: p.n })).concat([{ key: 'ui:shards', img: 'iconCurrency_iridescentShards', name: 'Iridescent Shards' }]), '#shrineList');
}
$('#shrineRefresh').onclick = () => api.refreshShrine();
