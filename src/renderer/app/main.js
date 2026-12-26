/* The window: which tab is open, and drawing it again when something changes. Each tab is a file in tabs/. */
import { $$, L, calm, toast } from './env.js';
import { S, api, onRender, render, st } from './state.js';
import { attr, replay, show, text } from './ui.js';
import { applyUroboros, flashQuote, quote } from './wesker.js';
import { applyTheme } from './look.js';
import { renderShell } from './shell.js';
import { renderSpot } from './spotify.js';
import { renderLog } from './tabs/log.js';
import './share.js';
import { renderStreaks } from './tabs/streaks.js';
import { renderAdepts } from './tabs/adepts.js';
import { renderCodeBadge, renderCodes } from './tabs/codes.js';
import { renderQueues } from './tabs/queues.js';
import { renderBuilds } from './tabs/builds.js';
import { renderShrine } from './tabs/shrine.js';
import { renderOverlay } from './tabs/overlay.js';
import { renderSettings } from './tabs/settings.js';
import { renderTheme } from './tabs/theme.js';
import { renderData } from './tabs/data.js';

const TABS = { log: renderLog, streaks: renderStreaks, adepts: renderAdepts, codes: renderCodes, queues: renderQueues, builds: renderBuilds, shrine: renderShrine, 'overlay-setup': renderOverlay, connections: renderSettings, theme: renderTheme, data: renderData };

onRender(() => {
  if (!S.data) return;
  for (const s of $$('main>section')) show(s, s.id === 'v-' + S.view);
  for (const a of $$('#nav a')) if (a.getAttribute('href') === '#' + S.view) attr(a, 'aria-current', 'page'); else a.removeAttribute('aria-current');
  document.body.dataset.view = S.view; document.body.dataset.main = st().settings.main.role || '';
  applyTheme(applyUroboros().on); // before the tab: its colours are used there
  TABS[S.view]();
  renderCodeBadge(); renderShell(); renderSpot();
  text('#headQuip', quote());
});

const away = document.documentElement.classList; // set by bg.js while you're in another window
L.flow(document, () => away.contains('away') || calm() || !['log', 'overlay-setup'].includes(S.view));

function route() { const h = location.hash.slice(1); S.view = TABS[h] ? h : 'log'; render(); }
addEventListener('hashchange', route);

api.onData((d, meta) => {
  const said = (meta && meta.toast) || '', logged = /^(Win|Loss|Adept)/.test(said) && d.matches.length, old = S.data;
  if (logged) S.mood = L.win(d.matches[d.matches.length - 1], d.state) ? 'win' : 'loss';
  // the codes couldn't be fetched this time: keep showing the ones we have
  if (old && old.feeds && d.feeds && !(d.feeds.codes.list || []).length && (old.feeds.codes.list || []).length) d.feeds.codes = { ...old.feeds.codes, error: d.feeds.codes.error };
  S.data = d; render();
  if (logged) flashQuote(S.mood === 'win');
  toast(said);
  if (meta && meta.milestone) { replay('#gauge', 'dodge'); if (window.uroGlint) window.uroGlint(); }
  else if (said) replay('#gauge', 'bump');
});
api.get().then(d => { S.data = d; S.role = d.state.settings.main.role || S.role; route(); });
