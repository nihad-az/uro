/* Live demo for urowesk.com: runs the real Uro window in the browser with sample data.
   ?s=log|codes|queues|adepts|overlay|uro|survivor picks the scene, &still freezes the background. */
(function () {
  const q = new URLSearchParams(location.search), scene = q.get('s') || 'log';
  if (q.has('still')) window.__uroStill = true;
  window.__uroPreviewFeeds = __FEEDS__;
  const now = Date.now(), H = 3600e3, M = [];
  let t = now - 30 * H;
  const k = (c, kills, a) => { t += .8 * H; M.push({ t, r: 'k', c, k: kills, a: !!a }); };
  const s = (c, esc, a) => { t += .8 * H; M.push({ t, r: 's', c, e: !!esc, a: !!a }); };

  // a believable evening: some losses earlier, then a hot killer streak
  [['k3', 4], ['k7', 2], ['k12', 3], ['k3', 1], ['k20', 4], ['k22', 3], ['k7', 4], ['k3', 0], ['k12', 4]].forEach(([c, n]) => k(c, n));
  s('s0', true); s('s1', false); s('s4', true); s('s25', true); s('s4', false);
  if (scene === 'uro') { k('k20', 4); k('k3', 1); for (const n of [4, 3, 4, 4, 4]) k('k28', n, n === 4); }
  else if (scene === 'survivor') { k('k20', 4); for (const e of [true, true, false, true, true, true]) s('s4', e); }
  else { for (const [c, n] of [['k20', 4], ['k20', 3], ['k3', 4], ['k20', 4], ['k7', 4], ['k20', 3], ['k20', 4]]) k(c, n, c === 'k20' && n === 4 && t > now - 3 * H); }

  const shift = now - 20 * 60 * 1000 - t; M.forEach(m => { m.t += shift; }); // the last trial was 20 minutes ago
  const adepts = {}; ['k0', 'k2', 'k3', 'k7', 'k11', 'k17', 'k21', 's0', 's1', 's2', 's3', 's4', 's9', 's25', 's26'].forEach(id => { adepts[id] = true; });
  const state = {
    settings: { killerWin: 3, last: { k: scene === 'uro' ? 'k28' : 'k20', s: 's4' }, region: 'eu-central-1', asked: true,
      main: scene === 'survivor' ? { role: 's', id: 's4' } : { role: null, id: null } },
    adepts, steamInfo: { unlocked: 15, total: 100, t: now - 40 * 60 * 1000 }, redeemed: { 'SAMPLE-SPIKE': true }
  };
  window.__uroPreviewSeed = { matches: M, state };

  const view = { log: 'log', uro: 'log', survivor: 'log', codes: 'codes', queues: 'queues', adepts: 'adepts', overlay: 'overlay-setup' }[scene] || 'log';
  history.replaceState(null, '', location.pathname + location.search + '#' + view);
  if (scene === 'codes') addEventListener('load', () => setTimeout(() => { const b = document.querySelector('#codeList .lidbtn'); if (b) b.click(); }, 500));
})();
