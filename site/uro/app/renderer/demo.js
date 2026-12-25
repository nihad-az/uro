/* Live demo for urowesk.com: runs the real Uro window in the browser with sample data.
   ?s=log|streaks|squads|duo|custom|codes|queues|adepts|overlay|uro|survivor|spotify picks the scene, &still freezes the background. */
(function () {
  const q = new URLSearchParams(location.search), scene = q.get('s') || 'log';
  if (q.has('still')) window.__uroStill = true;
  window.__uroPreviewFeeds = {"codes":{"list":[{"code":"SAMPLE-CHARM","reward":"Sample: Bunny Ride Charm","desc":"","expires":"","types":["charm"],"isNew":true,"priority":6,"added":""},{"code":"SAMPLE-BP","reward":"Sample: 200k Bloodpoints","desc":"","expires":"","types":["bloodpoints"],"isNew":false,"priority":5,"added":""},{"code":"SAMPLE-BANNER","reward":"Sample: Grasping Hallway Banner","desc":"","expires":"","types":["banner"],"isNew":false,"priority":4,"added":""},{"code":"SAMPLE-SPIKE","reward":"Sample: Spiked Bat Charm","desc":"","expires":"","types":["charm"],"isNew":false,"priority":3,"added":""},{"code":"SAMPLE-OUTFIT","reward":"Sample: Outfit piece","desc":"","expires":"","types":["cosmetic"],"isNew":false,"priority":2,"added":""},{"code":"SAMPLE-BADGE","reward":"Sample: Eyes in the Darkness Badge","desc":"","expires":"","types":["badge"],"isNew":false,"priority":1,"added":""}],"t":0,"error":null},"queues":{"data":{"updated":1796160636000,"rows":[{"id":"us-east-1","name":"USA, Virginia","online":true,"killer":216,"survivor":12,"bonus":{"killer":0,"survivor":25}},{"id":"us-east-2","name":"USA, Ohio","online":false,"killer":null,"survivor":null,"bonus":{"killer":0,"survivor":0}},{"id":"us-west-2","name":"USA, Oregon","online":true,"killer":223,"survivor":5,"bonus":{"killer":0,"survivor":0}},{"id":"eu-central-1","name":"Germany, Frankfurt","online":true,"killer":72,"survivor":5,"bonus":{"killer":0,"survivor":10}},{"id":"eu-west-1","name":"Ireland, Dublin","online":true,"killer":57,"survivor":12,"bonus":{"killer":0,"survivor":0}},{"id":"eu-west-2","name":"United Kingdom, London","online":false,"killer":null,"survivor":null,"bonus":{"killer":0,"survivor":0}},{"id":"ap-south-1","name":"India, Mumbai","online":true,"killer":5,"survivor":189,"bonus":{"killer":25,"survivor":0}},{"id":"ap-southeast-2","name":"Australia, Sydney","online":true,"killer":368,"survivor":154,"bonus":{"killer":0,"survivor":150}},{"id":"sa-east-1","name":"Brazil, São Paulo","online":true,"killer":504,"survivor":12,"bonus":{"killer":0,"survivor":0}}],"events":{"current":[],"upcoming":[{"name":"Winter event","start":1796745600000,"end":1799164800000}]},"online":true},"t":0,"error":null}};
  const now = Date.now(), H = 3600e3, M = [];
  let t = now - 30 * H;
  const k = (c, kills, a) => { t += .8 * H; M.push({ t, r: 'k', c, k: kills, a: !!a }); };
  const s = (c, esc, a) => { t += .8 * H; M.push({ t, r: 's', c, e: !!esc, a: !!a }); };
  const duo = (c, kills, pc) => { t += .5 * H; M.push({ t, r: 'k', c, mode: 'duo', k: kills, a: false, p: 'Wesk', pc }); };
  const sq = (c, n, q) => { t += .5 * H; M.push({ t, r: 's', c, mode: 'squad', n, a: false, e: n > 0, q }); };

  // a believable evening: some losses earlier, then a hot killer streak
  [['k3', 4], ['k7', 2], ['k12', 3], ['k3', 1], ['k20', 4], ['k22', 3], ['k7', 4], ['k3', 0], ['k12', 4]].forEach(([c, n]) => k(c, n));
  s('s0', true); s('s1', false); s('s4', true); s('s25', true); s('s4', false);
  if (scene === 'uro') { k('k20', 4); k('k3', 1); for (const n of [4, 3, 4, 4, 4]) k('k28', n, n === 4); }
  else if (scene === 'survivor') { k('k20', 4); for (const e of [true, true, false, true, true, true]) s('s4', e); }
  else if (scene === 'duo') { for (const n of [5, 7, 8, 6, 3, 6, 7, 8]) duo('k20', n, 'k3'); }
  else if (scene === 'squads') { for (const n of [4, 3, 1, 3, 4]) sq('s4', n, 'Wesk, Ada, Chris'); for (const n of [2, 3]) sq('s4', n, 'Jill, Leon'); for (const n of [3, 4, 3, 4]) sq('s4', n, 'Chris, Ada, Wesk'); }
  else { for (const [c, n] of [['k20', 4], ['k20', 3], ['k3', 4], ['k20', 4], ['k7', 4], ['k20', 3], ['k20', 4]]) k(c, n, c === 'k20' && n === 4 && t > now - 3 * H); }

  const shift = now - 20 * 60 * 1000 - t; M.forEach(m => { m.t += shift; }); // the last trial was 20 minutes ago
  const adepts = {}; ['k0', 'k2', 'k3', 'k7', 'k11', 'k17', 'k21', 's0', 's1', 's2', 's3', 's4', 's9', 's25', 's26'].forEach(id => { adepts[id] = true; });
  const state = {
    settings: { killerWin: 3, last: { k: scene === 'uro' ? 'k28' : 'k20', s: 's4' }, region: 'eu-central-1', asked: true, name: 'UroWesk', nameAsked: true,
      main: scene === 'survivor' ? { role: 's', id: 's4' } : scene === 'custom' ? { role: 'k', id: 'k20' } : { role: null, id: null },
      mode: { k: scene === 'duo' ? 'duo' : 'solo', s: scene === 'squads' ? 'squad' : 'solo' },
      duo: { name: 'Wesk', c: 'k3' }, squad: { names: 'Wesk, Ada, Chris' },
      custom: scene === 'custom' ? { on: true, a: '#2fb6a8', b: '#e8c35a', bg: 'k', font: 'tw', cursor: 'w' } : undefined,
      spotify: scene === 'spotify', spotifyAsked: true, spotLyrics: scene === 'spotify',
      collapsed: { foryou: true } },
    // streaks brought in from before Uro (the Streaks tab)
    imported: { k20: { cur: 14, best: 31, t: 0 }, k3: { cur: 2, best: 18, t: 0 }, k12: { cur: 0, best: 9, t: 0 } },
    adepts, steamInfo: { unlocked: 15, total: 100, t: now - 40 * 60 * 1000 }, redeemed: { 'SAMPLE-SPIKE': true }
  };
  window.__uroPreviewSeed = { matches: M, state };
  // the Spotify panel with a made-up song (the real app reads the Spotify app on the computer)
  if (scene === 'spotify') {
    const art = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a0a12"/><stop offset="1" stop-color="#0b0b0d"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><circle cx="50" cy="50" r="30" fill="none" stroke="#d71a2e" stroke-width="3"/><circle cx="50" cy="50" r="6" fill="#c9a24a"/></svg>');
    window.__uroPreviewSpotify = { state: 'on', title: 'Seven Minutes', artist: 'The Fog Choir', album: 'Entity', playing: true, pos: 74000, len: 221000, posAt: now, shuffle: false, repeat: 'none', canSeek: true, volume: 64, art };
    // made-up words for the made-up song
    window.__uroPreviewLyrics = { kind: 'synced', lines: ['The generators hum below', 'I count the lights, I count them slow', '', 'Seven minutes on the clock', 'Seven doors I need to lock', 'You can run into the fog', 'I already know the song', '', 'Sunglasses on in the dead of night', 'Nobody gets out of sight', 'Seven minutes, make it last', 'You were never quite that fast', '', 'The hook is cold, the gate is near', 'I was never far from here'].map((text, i) => ({ t: 52000 + i * 5200, text })) };
  }

  const view = { log: 'log', spotify: 'log', uro: 'log', survivor: 'log', duo: 'log', custom: 'log', streaks: 'streaks', squads: 'streaks', codes: 'codes', queues: 'queues', adepts: 'adepts', overlay: 'overlay-setup' }[scene] || 'log';
  history.replaceState(null, '', location.pathname + location.search + '#' + view);
  if (scene === 'squads') addEventListener('load', () => setTimeout(() => { const b = document.querySelector('#skRole [data-r=q]'); if (b) b.click(); }, 400));
  if (scene === 'codes') addEventListener('load', () => setTimeout(() => { const b = document.querySelector('#codeList .lidbtn'); if (b) b.click(); }, 500));
})();
