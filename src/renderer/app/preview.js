/* A stand-in for Uro's core that keeps everything in memory: the website's live demo, or src/renderer/index.html
   opened in a browser. The demo passes its sample data in window.__uroPreview*. */
import { B, L } from './env.js';

export function previewApi() {
  const seed = window.__uroPreviewSeed; // the website's live demo passes sample data in
  const d = seed ? { matches: (seed.matches || []).map(L.cleanMatch).filter(Boolean), state: L.normState(seed.state) } : { matches: [], state: L.normState({}) }; const ls = [], ms = [];
  const pf = window.__uroPreviewFeeds || { codes: { list: [], t: 0, error: null }, queues: { data: null, t: 0, error: null } };
  const feeds = { ...pf, sources: { codes: { name: 'DBD Coupons', url: 'https://www.dbdcoupons.com/' }, queues: { name: 'Dead by Queue', url: 'https://www.deadbyqueue.com/' } } };
  let bk = window.__uroPreviewBackup || null;
  const out = () => ({ matches: d.matches, state: d.state, feeds, hasKey: false, overlay: null, hotkeyErrors: [], preview: true, social: window.__uroPreviewSocial || null, update: window.__uroPreviewUpdate || null, backup: bk, backupDir: 'Documents › Uro Backups', shrine: window.__uroPreviewShrine || null, dbdSource: { name: 'dbd.tricky.lol', url: 'https://dbd.tricky.lol/' }, spotify: window.__uroPreviewSpotify ? { installed: true } : null });
  const emit = meta => ls.forEach(f => f(out(), meta || null));
  const ok = v => Promise.resolve(v || { ok: true });
  return {
    get: () => ok(out()),
    addMatch: m => { const r = L.applyAdd(d, m); if (r) emit({ toast: r.toast, milestone: r.milestone }); return ok(); },
    deleteMatch: t => { d.matches = d.matches.filter(m => m.t !== t); emit(); return ok(); },
    undo: () => { d.matches.pop(); emit(); return ok(); },
    setState: s => { d.state = L.normState(s); emit(); return ok(); },
    setSteamKey: () => ok(), steamSync: () => ok({ ok: false, error: 'Desktop app only.' }), pickFolder: () => ok({ ok: false }),
    copyText: s => navigator.clipboard.writeText(s).then(() => ({ ok: true }), () => ({ ok: false })),
    copyPicture: () => ok(), savePicture: () => ok(), setBuild: b => { d.state.build = L.cleanBuild(b); emit(); return ok(); },
    openExternal: u => { window.open(u); return ok(); }, showDataFile: () => ok(), refreshFeeds: () => ok(), portrait: id => ok((window.__uroPreviewPortraits || {})[id] || null),
    importData: x => { if (!x || !Array.isArray(x.matches)) return ok({ ok: false, error: 'Not an Uro backup.' }); d.matches = x.matches.map(L.cleanMatch).filter(Boolean); d.state = L.normState(x.state); emit({ toast: 'Restored' }); return ok(); },
    wipe: () => { d.matches = []; d.state = L.normState({}); emit({ toast: 'Cleared' }); return ok(); },
    deleteLogs: () => { d.matches = []; emit({ toast: 'Logs deleted' }); return ok(); },
    backupNow: () => { bk = { t: Date.now(), file: 'Uro logs (preview).json', count: d.matches.length }; emit({ toast: 'Backed up ' + d.matches.length + ' trials' }); return ok(); },
    openBackups: () => ok(), restoreBackup: () => ok({ ok: false }),
    // the website demo passes a slice of game data; without it the Builds/Shrine tabs explain they need the app
    randomBuild: (r, locks) => ok(window.__uroPreviewDbd ? { ok: true, build: B.randomBuild(window.__uroPreviewDbd, r, locks) } : { ok: false, error: 'Random builds load game data in the desktop app.' }),
    gameData: () => ok(window.__uroPreviewDbd ? { ok: true, data: window.__uroPreviewDbd } : { ok: false, error: 'The Randomizer loads game data in the desktop app.' }),
    icons: list => ok(Object.fromEntries(list.map(x => [x.key, (window.__uroPreviewIcons || {})[x.key] || null]))),
    refreshShrine: () => ok(),
    onData: f => ls.push(f),
    // the website demo can show the Spotify panel with a made-up song
    mediaWatch: on => { const n = window.__uroPreviewSpotify; if (on && n) setTimeout(() => ms.forEach(f => f({ ...n, posAt: Date.now() })), 50); return ok(); },
    mediaCmd: (a, v) => { const n = window.__uroPreviewSpotify; if (!n) return ok(); if (a === 'toggle') n.playing = !n.playing; if (a === 'shuffle') n.shuffle = v; if (a === 'repeat') n.repeat = v; if (a === 'seek') n.pos = +v; if (a === 'volume') { n.volume = +v; return ok(); } setTimeout(() => ms.forEach(f => f({ ...n, posAt: Date.now() })), 120); return ok(); },
    mediaOpen: () => ok(), mediaSearch: () => ok(),
    mediaLyrics: () => ok({ ok: true, ...(window.__uroPreviewLyrics || { kind: 'none' }) }),
    onMedia: f => ms.push(f)
  };
}

