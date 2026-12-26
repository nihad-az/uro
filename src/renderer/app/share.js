/* The Share button on the streak ring: the streak as a picture, to copy or save. Drawn here; nothing is uploaded. */
import { $, T, toast } from './env.js';
import { api, st } from './state.js';
import { loadPortrait, show } from './ui.js';
import { pal } from './look.js';
import { ringNow } from './tabs/log.js';

const W = 1200, H = 630, X = 315, Y = 315, K = 2.55; // the ring's centre, and its size next to the 220-unit one on screen
const load = src => new Promise(ok => { if (!src) return ok(null); const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

async function draw() {
  const r = ringNow(), p = r.uro ? T.active(st().settings, { wesker: true }) : pal(), g = $('#shPic').getContext('2d'), font = getComputedStyle(document.body).getPropertyValue('--stencil').trim() || 'monospace', dbd = p.font === 'dbd';
  const type = (size, colour, align = 'left') => { g.font = `${dbd ? 700 : 400} ${size}px ${font}`; g.fillStyle = colour; g.textAlign = align; };
  const pics = (await Promise.all(r.who.map(id => loadPortrait(id, 'lg').then(load)))).filter(Boolean);
  await document.fonts.load(`${dbd ? 700 : 400} 60px ${font}`).catch(() => {});
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.shadowBlur = 0;
  g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(X, H, 40, X, H, 900); glow.addColorStop(0, p.a + '66'); glow.addColorStop(1, p.a + '00'); g.fillStyle = glow; g.fillRect(0, 0, W, H);
  g.fillStyle = p.a; g.fillRect(0, 0, 10, H);
  // who, faint, behind the ring
  pics.forEach((im, i) => { const size = 2 * 76 * K, w = size / pics.length; g.save(); g.beginPath(); g.arc(X, Y, 76 * K, 0, 7); g.clip(); g.beginPath(); g.rect(X - size / 2 + i * w, Y - size / 2, w, size); g.clip(); g.globalAlpha = .38; g.drawImage(im, X - size / 2 + (i + .5) * w - size / 2, Y - size / 2, size, size); g.restore(); });
  // the ring: ten segments a lap, like the one on screen
  const lit = r.n > 0 ? (r.n - 1) % 10 + 1 : 0, lap = Math.floor(Math.max(r.n - 1, 0) / 10), arc = (rad, a, b) => { g.beginPath(); g.arc(X, Y, rad * K, a * Math.PI / 180, b * Math.PI / 180); g.stroke(); };
  g.strokeStyle = p.b; g.lineWidth = 3; arc(108, 0, 360); arc(76, 0, 360);
  g.lineWidth = 16 * K;
  const liquid = g.createLinearGradient(X - 92 * K, 0, X + 92 * K, 0); p.liq.forEach((c, i) => liquid.addColorStop(i / (p.liq.length - 1), c));
  for (let i = 0; i < 10; i++) { const a = -90 + i * 36 + 2.5; g.strokeStyle = i < lit ? liquid : '#ffffff17'; g.shadowColor = p.a2; g.shadowBlur = i < lit ? 26 : 0; arc(92, a, a + 31); }
  g.shadowBlur = 0;
  type(28, p.b2, 'center'); g.fillText('WIN STREAK', X, Y - 88);
  type(r.n > 999 ? 104 : 150, '#ffffff', 'center'); g.fillText(String(r.n), X, Y + 52);
  if (lap) { type(26, p.b2, 'center'); g.fillText('LAP ' + (lap + 1), X, Y + 122); }
  // the words
  const left = 660, room = W - left - 50; let y = 190, size = 68;
  type(size, '#ffffff'); while (size > 34 && r.title.split(' ').some(w => g.measureText(w.toUpperCase()).width > room)) type(size -= 4, '#ffffff');
  let line = ''; const lines = []; for (const w of r.title.toUpperCase().split(' ')) { const next = line ? line + ' ' + w : w; if (line && g.measureText(next).width > room) { lines.push(line); line = w; } else line = next; } lines.push(line);
  for (const l of lines.slice(0, 3)) { g.fillText(l, left, y); y += size * 1.08; }
  if (r.sub) { type(30, p.b2); g.fillText(r.sub, left, y, room); y += 40; }
  y = Math.max(y + 40, 360);
  r.facts.forEach(([n, name], i) => { const x = left + i * 170; type(54, '#ffffff'); g.fillText(String(n), x, y + 40, 155); type(22, '#b8b0a6'); g.fillText(name, x, y + 76, 155); });
  g.fillStyle = '#ffffff24'; g.fillRect(left, H - 92, room, 2);
  type(26, '#ece6dc'); g.fillText('Uro', left, H - 46); type(22, '#b8b0a6'); g.textAlign = 'right'; g.fillText('urowesk.com', W - 50, H - 46);
}
const png = () => $('#shPic').toDataURL('image/png').split(',')[1];
const name = () => { const r = ringNow(); return `uro-${r.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-streak-${r.n}.png`; };
const close = () => show('#share', false);

$('#shareBtn').onclick = () => { show('#share', true); draw(); $('#shCopy').focus(); };
$('#shClose').onclick = close;
$('#share').addEventListener('click', e => { if (e.target.id === 'share') close(); });
addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
$('#shCopy').onclick = async () => { const r = await api.copyPicture(png()); toast(r.ok ? 'Picture copied. Paste it anywhere.' : 'Couldn\'t copy it. Try Save picture.'); };
$('#shSave').onclick = async () => { const r = await api.savePicture(name(), png()); if (r.ok) toast('Picture saved'); else if (r.error) toast('Couldn\'t save it: ' + r.error); };
