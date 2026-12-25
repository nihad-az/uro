/* Uro app window. Talks to Uro's core through window.uro (see ../core/core.js and ../core/tauri.js).
   Opened in a normal browser (no window.uro), it runs on an in-memory preview API. */
(function () {
  const $ = s => document.querySelector(s);
  const R = window.UroRoster, L = window.UroLogic, T = window.UroThemes, B = window.UroBuilds, esc = L.esc, CH = R.CH, ROLE = R.ROLE, ids = R.ids, cname = R.cname;


  /* ---------- preview API (browser only) ---------- */
  function previewApi() {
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
  const api = window.uro || previewApi();

  let data = null, role = 'k', adeptFilter = 'all', view = 'log', openCase = null;
  const st = () => data.state;
  const win = m => L.win(m, st());
  let tt; const toast = t => { if (!t) return; const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2600); };
  const status = t => { $('#status').textContent = t || ''; $('#status').hidden = !t; };
  const fileUrl = p => 'file:///' + String(p).replace(/\\/g, '/').replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/').replace(/^([A-Za-z])%3A/, '$1:');
  function setState(mut) { const s = JSON.parse(JSON.stringify(st())); mut(s); data.state = L.normState(s); render(); return api.setState(data.state); }

  /* ---------- Wesker (quotes from Resident Evil 5 and the Resident Evil 4 remake) ---------- */
  const Q = {
    zero: ['A poor performance indeed.', 'Is that all you have?', 'You’re merely postponing the inevitable!'],
    low: ['Your future hinges upon this fight.', 'There’s no point in hiding.'],
    hot: ['Seven minutes. Seven minutes is all I can spare to play with you.', 'Just accept your fate!'],
    god: ['Complete global saturation.', 'Consider the village infected. Complete local saturation.']
  };
  const LOSS = ['How disappointing.', 'A poor performance indeed.', 'Is that all you have?', 'You\u2019re merely postponing the inevitable!'];
  const URO = ['Complete global saturation.', 'Seven minutes. Seven minutes is all I can spare to play with you.', 'Just accept your fate!', 'There\u2019s no point in hiding.'];
  let mood = null; // 'win' | 'loss' after the last logged trial
  function quote() {
    if (!data) return Q.low[0];
    const rm = data.matches.filter(m => m.r === role), n = L.run(rm, st()).cur, u = uroNow();
    if (mood === 'loss') { let k = 0; for (let i = rm.length - 1; i >= 0 && !L.win(rm[i], st()); i--) k++; return LOSS[Math.max(0, k - 1) % LOSS.length]; }
    if (u.on) return URO[(u.streak + rm.length) % URO.length];
    const set = n >= 10 ? Q.god : n >= 5 ? Q.hot : n > 0 ? Q.low : Q.zero;
    return set[(n + rm.length) % set.length];
  }
  function flashQuote(kind) {
    const q = $('#quote'); q.classList.remove('hit', 'miss'); void q.getBoundingClientRect(); q.classList.add(kind);
  }
  /* Easter egg: seven quick clicks on the sunglasses = 7 seconds of Uroboros, whatever theme you're on (custom too),
     then it eases back to your own look. egg: null | 'on' | 'fading' */
  let egg = null, eggTimers = [];
  const EGG_MS = 7000, EGG_FADE = 2600;
  function uroNow() {
    const u = data ? L.uroboros(data, role) : { on: false, level: 0, streak: 0 };
    if (u.on || !egg) return u;
    return { on: true, level: egg === 'on' ? .85 : 0, streak: u.streak, egg: true };
  }
  function startEgg() {
    eggTimers.forEach(clearTimeout); egg = 'on'; gaugeKey = ''; render();
    toast('Complete global saturation.');
    eggTimers = [
      setTimeout(() => { egg = 'fading'; render(); }, EGG_MS), // the glow drains away while the colours hold...
      setTimeout(() => { egg = null; gaugeKey = ''; document.body.classList.add('uro-out'); render(); }, EGG_MS + EGG_FADE), // ...then the colours slide back
      setTimeout(() => document.body.classList.remove('uro-out'), EGG_MS + EGG_FADE + 2200)
    ];
  }
  function applyUroboros() {
    const u = uroNow();
    document.body.classList.toggle('uro', u.on);
    document.body.style.setProperty('--lv', u.level.toFixed(2));
    window.uroLevel = u.level;
    return u;
  }

  /* ---------- theme: the player's main, or Wesker by default (and as an easter egg) ---------- */
  let weskerEgg = false, themeId = '';
  const pal = () => T.active(st().settings, { wesker: weskerEgg });
  function applyTheme(uro) {
    applyCursor(pal(), uro);
    const p = pal(), m = st().settings.main, root = document.documentElement.style, b = document.body.classList;
    const id = p.wesker ? 'wesker' : [p.id, p.a, p.b, p.bg, p.font].join(':');
    if (id !== themeId) {
      themeId = id;
      for (const [k, v] of [['--red', p.a], ['--red2', p.a2], ['--gold', p.b], ['--gold2', p.b2], ['--on-red', p.on], ['--acc-deep', p.aDeep], ['--acc-dark', p.aDark]]) p.wesker ? root.removeProperty(k) : root.setProperty(k, v);
      b.toggle('themed', !p.wesker); b.toggle('t-k', !p.wesker && p.bg === 'k'); b.toggle('t-s', !p.wesker && p.bg === 's');
      b.toggle('fdbd', p.font === 'dbd'); // the Dead by Daylight site's type; typewriter otherwise
      window.uroTheme = { rgb: p.a.slice(1).match(/../g).map(h => parseInt(h, 16)), role: p.wesker ? null : p.bg };
    }
    // the menu shows your main (also with a custom theme); Wesker's quotes come back in the default look and in Uroboros mode
    const showMain = !!m.id && !T.theme(m.id).wesker && !weskerEgg && !uro;
    $('#quote').hidden = showMain; $('#mainChip').hidden = !showMain;
    if (showMain) {
      $('#mainName').textContent = cname(m.id); $('#mainRole').textContent = ROLE[m.role] + ' main';
      loadPortrait(m.id, 'sm').then(u => { const el = $('#mainPic'); if (u && el.dataset.id !== m.id) { el.style.backgroundImage = `url("${u}")`; el.dataset.id = m.id; } });
    }
  }
  const pcache = { lg: {}, sm: {} };
  function loadPortrait(id, size) {
    size = size || 'lg';
    if (!id || !api.portrait) return Promise.resolve(null);
    const c = pcache[size]; if (c[id]) return Promise.resolve(c[id]);
    return api.portrait(id, size).then(u => { if (typeof u === 'string' && /^(data:image\/|https:\/\/deadbydaylight\.wiki\.gg\/)/.test(u)) { c[id] = u; return u; } return null; }, () => null);
  }

  /* ---------- character portrait behind the ring (downloaded once from the DBD Wiki, then cached) ---------- */
  let gaugeKey = '', kpWant = null;
  function showPortrait(id) {
    if (id === kpWant) return; kpWant = id;
    const el = $('#kp'); el.classList.remove('on');
    if (!id) return;
    loadPortrait(id, 'lg').then(url => {
      if (kpWant !== id) return;
      if (!url) { kpWant = null; return; } // try again next time (offline)
      el.style.backgroundImage = `url("${url}")`; el.classList.add('on');
    });
  }

  /* 2v8: you and your partner's killers peek out from behind the ring, like on the overlay */
  let duoWant = '';
  function showDuo(pair) {
    const box = $('#kpDuo'), key = pair ? pair.join('+') : '';
    if (key === duoWant) return; duoWant = key;
    box.innerHTML = ''; box.hidden = !pair; if (!pair) return;
    pair.forEach((id, i) => {
      const el = document.createElement('span'); el.className = 'pk ' + (i ? 'k2' : 'k1'); el.title = (i ? 'Partner: ' : 'You: ') + cname(id); box.appendChild(el);
      loadPortrait(id, 'lg').then(u => { if (u && duoWant === key) { el.style.backgroundImage = `url("${u}")`; el.classList.add('has'); } }); // no picture yet: nothing shows
    });
  }

  /* ---------- log ---------- */
  function renderLog() {
    document.querySelectorAll('#role button').forEach(b => b.setAttribute('aria-pressed', b.dataset.r === role));
    const want = st().settings.last[role], c = CH[want] && CH[want].r === role ? want : ids(role)[0];
    const mode = st().settings.mode[role];
    $('#mode').innerHTML = (role === 'k' ? [['solo', 'Solo'], ['duo', '2v8 duo']] : [['solo', 'Solo'], ['squad', 'Squad']]).map(([v, t]) => `<button type="button" data-m="${v}" aria-pressed="${mode === v}">${t}</button>`).join('');
    setChar($('#charBtn'), c);
    $('#duoBox').hidden = !(role === 'k' && mode === 'duo'); $('#squadBox').hidden = !(role === 's' && mode === 'squad');
    $('#adept').closest('label').hidden = mode !== 'solo'; // no adepts in 2v8 or squads
    if (role === 'k' && mode === 'duo') { setChar($('#duoBtn'), st().settings.duo.c); if (document.activeElement !== $('#duoName')) $('#duoName').value = st().settings.duo.name; }
    if (role === 's' && mode === 'squad' && document.activeElement !== $('#squadNames')) $('#squadNames').value = st().settings.squad.names;
    $('#logCount').textContent = data.matches.length ? data.matches.length + ' trials logged' : '';
    $('#adept').checked = st().settings.adeptMode;
    $('#hkOn').checked = st().settings.hotkeys;
    $('#hkErr').textContent = data.hotkeyErrors && data.hotkeyErrors.length ? 'In use by another app: ' + data.hotkeyErrors.join(', ') : '';
    const kw = st().settings.killerWin, dw = st().settings.duoWin, sw = st().settings.squadWin;
    if (role === 'k' && mode === 'duo') { $('#res').className = 'res duo'; $('#res').innerHTML = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => `<button type="button" data-v="${k}" class="${k >= dw ? 'win' : ''}">${k}</button>`).join(''); }
    else if (role === 'k') { $('#res').className = 'res'; $('#res').innerHTML = [0, 1, 2, 3, 4].map(k => `<button type="button" data-v="${k}" class="${k >= kw ? 'win' : ''}">${k}K</button>`).join(''); }
    else if (mode === 'squad') { $('#res').className = 'res'; $('#res').innerHTML = [0, 1, 2, 3, 4].map(n => `<button type="button" data-v="${n}" class="${n >= sw ? 'win' : ''}">${n}/4</button>`).join(''); }
    else { $('#res').className = 'res s'; $('#res').innerHTML = '<button type="button" data-v="1" class="win">Escaped</button><button type="button" data-v="0">Died</button>'; }
    const ms = data.matches, rm = mode === 'squad' ? L.squadOf(ms, st().settings.squad.names) : L.stream(ms, role, mode), all = L.run(rm, st()); // squads: this group of teammates only
    // solo: the ring is the selected character's streak (with anything you brought in); 2v8 / squad: the team streak
    const r = mode === 'solo' ? L.charStreak(data, c) : all;
    const today = rm.filter(m => L.sameDay(m.t, Date.now())), tw = today.filter(win).length;
    const uro = (mode === 'solo' || egg) && uroNow().on, gp = uro ? null : pal(), gk = role + mode + ':' + r.cur + ':' + (uro ? 'uro' : gp.wesker ? 'w' : gp.id);
    if (gk !== gaugeKey) { // only redraw when the streak or colours change, so the liquid keeps flowing
      const prev = gaugeKey && gaugeKey.split(':')[0] === role ? +gaugeKey.split(':')[1] : r.cur;
      $('#gauge').innerHTML = L.gaugeSVG(r.cur, 'main', { prev, see: mode !== 'duo', pal: gp }); gaugeKey = gk;
    }
    showPortrait(mode === 'duo' ? null : c); showDuo(mode === 'duo' ? [c, st().settings.duo.c] : null);
    renderSuggest();
    $('#gauge').setAttribute('aria-label', (mode === 'solo' ? cname(c) : ROLE[role]) + ' win streak ' + r.cur);
    const third = mode === 'duo' ? `<div><b>${dw}+</b><span>of 8 to win</span></div>` : mode === 'squad' ? `<div><b>${L.squads(data).length}</b><span>Squads</span></div>` : `<div><b>${all.cur}</b><span>All ${ROLE[role].toLowerCase()}s</span></div>`;
    $('#stats').innerHTML = `<div><b>${r.best}</b><span>${mode === 'duo' ? 'Best duo' : mode === 'squad' ? 'Best, this squad' : 'Best'}</span></div><div><b>${tw}–${today.length - tw}</b><span>Today</span></div>${third}`;
    const rec = ms.slice(-8).reverse();
    $('#recent').innerHTML = rec.length ? rec.map(m => `<li><span class="pill${win(m) ? ' w' : ''}">${m.mode === 'duo' ? m.k + '/8' : m.mode === 'squad' ? m.n + '/4' : m.r === 'k' ? (+m.k) + 'K' : m.e ? 'ESC' : 'DEAD'}</span><span>${esc(cname(m.c))}${m.mode === 'duo' ? ' · 2v8' + (m.p ? ' with ' + esc(m.p) : '') : m.mode === 'squad' ? ' · squad' + (L.squadNames(m.q).length ? ' with ' + esc(L.squadNames(m.q).join(', ')) : '') : ''}${m.a && !m.mode ? ' · adept' : ''}</span><time>${new Date(m.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time><button class="x" type="button" data-del="${m.t}" aria-label="Delete">×</button></li>`).join('')
      : '<li class="empty">No trials yet.</li>';
  }

  /* ---------- Streaks: every character's own streak, and bringing in streaks from before Uro ---------- */
  let skRole = null, skEditing = false;
  function renderStreaks() {
    skRole = skRole || st().settings.main.role || role;
    document.querySelectorAll('#skRole button').forEach(b => b.setAttribute('aria-pressed', b.dataset.r === skRole));
    $('#skEdit').hidden = skEditing || skRole === 'q'; $('#skBar').hidden = !skEditing; $('#skSort').disabled = skEditing;
    if (document.activeElement !== $('#skSort')) $('#skSort').value = st().settings.skSort; // the sort you picked last time
    if (skRole === 'q') return renderSquads();
    $('#skHint').textContent = skEditing ? 'Bringing in streaks: fill in only the characters you have streaks with.' : 'Every character keeps their own streak. Click one to play them.';
    const sort = st().settings.skSort, rows = ids(skRole).map(id => ({ id, ...L.charStreak(data, id) }));
    const by = { cur: (a, b) => b.cur - a.cur || b.best - a.best, best: (a, b) => b.best - a.best || b.cur - a.cur, trials: (a, b) => b.trials - a.trials, name: (a, b) => CH[a.id].name.localeCompare(CH[b.id].name) }[sort];
    if (!skEditing) rows.sort((a, b) => by(a, b) || ids(skRole).indexOf(a.id) - ids(skRole).indexOf(b.id));
    const key = JSON.stringify([skRole, sort, skEditing, rows]); if ($('#skList').dataset.key === key) return; $('#skList').dataset.key = key;
    const word = skRole === 'k' ? 'wins' : 'escapes';
    $('#skList').innerHTML = rows.map(x => {
      const imp = st().imported[x.id], idle = !x.trials && !imp;
      if (skEditing) return `<div class="sk edit"><span class="mp" data-pid="${x.id}"></span><b>${esc(cname(x.id))}</b>
        <label><span>Current</span><input type="number" min="0" max="99999" inputmode="numeric" data-imp="${x.id}" data-k="cur" value="${imp ? imp.cur : ''}" placeholder="0"></label>
        <label><span>Best ever</span><input type="number" min="0" max="99999" inputmode="numeric" data-imp="${x.id}" data-k="best" value="${imp ? imp.best : ''}" placeholder="0"></label></div>`;
      return `<button type="button" class="sk${idle ? ' idle' : ''}${x.id === st().settings.last[skRole] ? ' on' : ''}" data-play="${x.id}"><span class="mp" data-pid="${x.id}"></span>
        <span class="nm"><b>${esc(cname(x.id))}</b><small>${x.trials ? `${x.trials} trial${x.trials === 1 ? '' : 's'} · ${Math.round(x.wins / x.trials * 100)}% ${word}` : imp ? 'Brought in' : 'Not played yet'}</small></span>
        <span class="n cur"><b>${x.cur}</b><small>Current</small></span><span class="n"><b>${x.best}</b><small>Best</small></span></button>`;
    }).join('');
    rows.forEach(x => loadPortrait(x.id, 'sm').then(u => { const el = document.querySelector(`#skList [data-pid="${x.id}"]`); if (u && el) el.style.backgroundImage = `url("${u}")`; }));
  }
  function renderSquads() {
    $('#skHint').textContent = 'Every group of teammates keeps its own streak (same names in any order). Click one to play with them.';
    const sort = st().settings.skSort, cur = L.squadKey(st().settings.squad.names), rows = L.squads(data);
    const by = { cur: (a, b) => b.cur - a.cur || b.best - a.best, best: (a, b) => b.best - a.best || b.cur - a.cur, trials: (a, b) => b.trials - a.trials, name: (a, b) => a.label.localeCompare(b.label) }[sort];
    rows.sort((a, b) => by(a, b) || b.last - a.last);
    const key = JSON.stringify(['q', sort, cur, rows]); if ($('#skList').dataset.key === key) return; $('#skList').dataset.key = key;
    $('#skList').innerHTML = rows.length ? rows.map(x => `<button type="button" class="sk${x.key === cur ? ' on' : ''}" data-squad="${esc(x.q)}"><span class="mp sq">${x.key ? x.label.split(', ').length + 1 : '?'}</span>
        <span class="nm"><b>${esc(x.label)}</b><small>${x.trials} trial${x.trials === 1 ? '' : 's'} · ${Math.round(x.wins / x.trials * 100)}% escaped</small></span>
        <span class="n cur"><b>${x.cur}</b><small>Current</small></span><span class="n"><b>${x.best}</b><small>Best</small></span></button>`).join('')
      : '<p class="hint">No squad trials yet. On the Log tab pick Survivor, then Squad, and type your teammates\' names.</p>';
  }
  $('#skRole').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !skEditing) { skRole = b.dataset.r; render(); } });
  $('#skSort').onchange = e => setState(s => { s.settings.skSort = e.target.value; }); // saved, so it survives restarts and updates
  $('#skEdit').onclick = () => { skEditing = true; render(); const f = $('#skList input'); if (f) f.focus(); };
  $('#skCancel').onclick = () => { skEditing = false; render(); };
  $('#skSave').onclick = () => {
    const vals = {}; document.querySelectorAll('#skList input[data-imp]').forEach(i => { (vals[i.dataset.imp] = vals[i.dataset.imp] || {})[i.dataset.k] = i.value === '' ? 0 : Math.max(0, Math.round(+i.value || 0)); });
    let n = 0;
    setState(s => {
      for (const [id, v] of Object.entries(vals)) {
        const old = s.imported[id], cur = v.cur || 0, best = Math.max(cur, v.best || 0);
        if (!cur && !best) { delete s.imported[id]; continue; }
        if (old && old.cur === cur && old.best === best) continue; // unchanged: keep counting from when it was entered
        s.imported[id] = { cur, best, t: Date.now() }; n++;
      }
    });
    skEditing = false; render(); toast(n ? `Saved ${n} streak${n > 1 ? 's' : ''}. Uro counts on from here.` : 'No changes');
  };
  $('#skList').addEventListener('click', e => { const q = e.target.closest('[data-squad]'); if (!q) return; role = 's'; setState(s => { s.settings.squad.names = q.dataset.squad; s.settings.mode.s = 'squad'; }); location.hash = '#log'; });
  $('#skList').addEventListener('click', e => { const b = e.target.closest('[data-play]'); if (!b) return; const id = b.dataset.play; role = CH[id].r; setState(s => { s.settings.last[role] = id; s.settings.mode[role] = 'solo'; }); location.hash = '#log'; });

  /* ---------- adepts ---------- */
  function renderAdepts() {
    $('#adeptBars').innerHTML = ['k', 's'].map(r => { const l = ids(r), n = l.filter(id => st().adepts[id]).length;
      return `<div class="card"><h3>${ROLE[r]}s <span class="cnt">${n}/${l.length}</span></h3><div class="bar"><i style="width:${l.length ? n / l.length * 100 : 0}%"></i></div></div>`; }).join('');
    document.querySelectorAll('#adeptFilter button').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === adeptFilter));
    for (const r of ['k', 's']) $(r === 'k' ? '#adeptK' : '#adeptS').innerHTML = ids(r).filter(id => adeptFilter === 'all' || !st().adepts[id]).map(id => `<button type="button" class="slotb" data-ad="${id}" aria-pressed="${!!st().adepts[id]}">${esc(CH[id].name.replace(/^The /, ''))}</button>`).join('') || '<p class="hint">All done.</p>';
  }

  /* ---------- codes as supply cases (DBD Coupons) ---------- */
  const fmtQ = v => v == null ? '–' : v < 60 ? v + 's' : Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0');
  const ago = t => { if (!t) return ''; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; };
  const credit = (f, src) => `Source: <a href="${esc(src.url)}" target="_blank" rel="noopener">${esc(src.name)}</a>${f && f.t ? ' · ' + ago(f.t) : ''}${f && f.error ? ` · <span class="err">${esc(f.error)}</span>` : ''}`;
  const CASE = `<svg class="case" viewBox="0 0 120 90" aria-hidden="true"><g class="spray"><rect x="49" y="22" width="22" height="46" rx="5"/><rect x="54" y="12" width="12" height="12" rx="2"/><rect x="52" y="38" width="16" height="16" rx="2" class="lbl"/></g><rect class="body" x="8" y="40" width="104" height="44" rx="4"/><path class="cross" d="M60 50v24M48 62h24" stroke-width="6"/><g class="lid"><rect x="8" y="14" width="104" height="26" rx="4"/><path d="M44 14V6h32v8" fill="none" stroke-width="5"/><rect x="22" y="34" width="10" height="10" rx="2" class="latch"/><rect x="88" y="34" width="10" height="10" rx="2" class="latch"/></g></svg>`;
  function renderCodeBadge() {
    const list = (data.feeds && data.feeds.codes && data.feeds.codes.list) || [];
    const n = list.filter(c => c.isNew && !st().redeemed[c.code]).length;
    $('#codeBadge').hidden = !n; $('#codeBadge').textContent = n;
  }
  function renderCodes() {
    const f = data.feeds.codes, red = st().redeemed, list = f.list || [];
    $('#codesCredit').innerHTML = credit(f, data.feeds.sources.codes);
    $('#codeList').innerHTML = list.length ? list.map(c => {
      const open = openCase === c.code, used = !!red[c.code], kind = c.isNew ? 'anti' : 'spray';
      return `<article class="sc ${kind}${open ? ' open' : ''}${used ? ' used' : ''}"><button type="button" class="lidbtn" data-open="${esc(c.code)}" aria-expanded="${open}" aria-label="${esc(c.reward)}">${CASE}${c.isNew && !used ? '<i class="nw"></i>' : ''}<span class="cbar"><i></i></span></button>`
        + `<p class="rw">${esc(c.reward || 'Reward')}</p>`
        + (open ? `<div class="reveal"><div class="code">${esc(c.code)}</div><div class="row"><button class="btn red" type="button" data-copy="${esc(c.code)}">Copy</button><button class="btn ghost" type="button" data-red="${esc(c.code)}">${used ? 'Used ✓' : 'Used'}</button></div>${c.expires ? `<p class="hint">Expires ${esc(c.expires)}</p>` : ''}</div>` : '')
        + '</article>'; }).join('')
      : `<p class="hint">${f.error ? esc(f.error) : 'Loading…'}</p>`;
  }

  /* ---------- queues (Dead by Queue) ---------- */
  function renderQueues() {
    const f = data.feeds.queues, q = f.data, reg = st().settings.region, rows = q ? q.rows : [];
    $('#queuesCredit').innerHTML = credit(q && q.updated ? { ...f, t: q.updated } : f, data.feeds.sources.queues); // when Dead by Queue last updated
    const sel = $('#region');
    if (document.activeElement !== sel) sel.innerHTML = (rows.length ? rows : [{ id: reg, name: reg }]).map(r => `<option value="${esc(r.id)}"${r.id === reg ? ' selected' : ''}>${esc(r.name)}</option>`).join('');
    const me = rows.find(r => r.id === reg);
    const tile = (cls, label, v, b) => `<div class="q ${cls}${st().settings.main.role === cls ? ' mine' : ''}"><span>${label}</span><b>${me && me.online ? fmtQ(v) : '–'}</b>${b ? `<i class="bonus">+${b}%</i>` : ''}</div>`;
    $('#qbig').innerHTML = !q ? `<p class="hint">${f.error ? esc(f.error) : 'Loading…'}</p>` : !me ? '' : tile('k', 'Killer', me.killer, me.bonus.killer) + tile('s', 'Survivor', me.survivor, me.bonus.survivor);
    $('#qtable').innerHTML = rows.length ? '<thead><tr><th>Region</th><th class="n">Killer</th><th class="n">Survivor</th></tr></thead><tbody>' + rows.map(r => `<tr class="${r.id === reg ? 'me' : ''}${r.online ? '' : ' down'}"><td>${esc(r.name)}</td><td class="n">${r.online ? fmtQ(r.killer) + (r.bonus.killer ? ` <i class="bonus">+${r.bonus.killer}%</i>` : '') : 'offline'}</td><td class="n">${r.online ? fmtQ(r.survivor) + (r.bonus.survivor ? ` <i class="bonus">+${r.bonus.survivor}%</i>` : '') : ''}</td></tr>`).join('') + '</tbody>' : '';
    const d = x => x ? new Date(x).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '?';
    const ev = q ? [...q.events.current.map(e => ({ ...e, now: true })), ...q.events.upcoming] : [];
    $('#events').innerHTML = ev.length ? ev.map(e => `<div class="ev"><b>${esc(e.name)}</b><span>${e.now ? 'Live · ends ' + d(e.end) : d(e.start) + ' – ' + d(e.end)}</span></div>`).join('') : '<p class="hint">None announced.</p>';
  }

  /* ---------- For you: tips you can hide one kind at a time; hidden ones fold into one small line ---------- */
  let sugShowHidden = false;
  function renderSuggest() {
    const list = L.suggest(data, data.feeds), box = $('#forYou'), hide = st().settings.hideSug;
    const hidden = L.SUG_KEYS.filter(k => hide[k]);
    box.hidden = !st().settings.main.role || (!list.length && !hidden.length);
    const key = JSON.stringify([list, hidden, sugShowHidden]); if (box.dataset.key === key) return; box.dataset.key = key;
    const eye = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 4.4-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    $('#suggest').innerHTML = list.map((x, i) => `<li><button type="button" data-sg="${i}"><b>${esc(x.text)}</b><span>${esc(x.sub || '')}</span></button><button type="button" class="sghide" data-hide="${x.key}" title="Hide this tip" aria-label="Hide: ${esc(L.SUG_NAMES[x.key])}">${eye}</button></li>`).join('')
      || '<li class="empty">All tips are hidden.</li>';
    $('#sugHidden').hidden = !hidden.length;
    $('#sugHidden').innerHTML = !hidden.length ? '' : `<button type="button" class="sglink" data-toggle aria-expanded="${sugShowHidden}">${hidden.length} hidden ${sugShowHidden ? '▴' : '▾'}</button>`
      + (sugShowHidden ? hidden.map(k => `<button type="button" class="sgchip" data-unhide="${k}" title="Show again">${esc(L.SUG_NAMES[k])}<i>+</i></button>`).join('') + (hidden.length > 1 ? '<button type="button" class="sglink" data-unhide="*">Show all</button>' : '') : '');
    box._list = list;
  }
  $('#suggest').addEventListener('click', e => {
    const h = e.target.closest('[data-hide]');
    if (h) { const k = h.dataset.hide; setState(s => { s.settings.hideSug[k] = true; }); toast(`Hidden: ${L.SUG_NAMES[k]}. Bring it back under "hidden".`); return; }
    const b = e.target.closest('[data-sg]'); if (!b) return; const x = $('#forYou')._list[+b.dataset.sg]; if (!x) return;
    if (x.char) { role = CH[x.char].r; setState(s => { s.settings.last[role] = x.char; if (role === 'k' && !L.DUO_KILLERS.includes(x.char)) s.settings.mode.k = 'solo'; if (x.adept) s.settings.adeptMode = true; }); if (x.adept) toast('Adept on for ' + cname(x.char)); }
    if (x.go === 'adepts') adeptFilter = 'left';
    if (x.go && x.go !== view) location.hash = '#' + x.go;
  });
  $('#sugHidden').addEventListener('click', e => {
    if (e.target.closest('[data-toggle]')) { sugShowHidden = !sugShowHidden; renderSuggest(); return; }
    const u = e.target.closest('[data-unhide]'); if (!u) return; const k = u.dataset.unhide;
    if (k === '*' || Object.keys(st().settings.hideSug).length <= 1) sugShowHidden = false; // nothing left hidden: fold the line away
    setState(s => { if (k === '*') s.settings.hideSug = {}; else delete s.settings.hideSug[k]; });
  });

  /* ---------- Theme tab: pick a main ---------- */
  let gridRole = null;
  function renderTheme() {
    renderCustom();
    const m = st().settings.main; gridRole = gridRole || m.role;
    const show = gridRole;
    document.querySelectorAll('#mainRoleSeg button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.m || null) === (show || null)));
    $('#themeHint').textContent = !show ? 'The Wesker look. Pick a main to theme Uro after them.' : m.id && m.role === show ? `Themed after ${cname(m.id)}. Click the URO sunglasses three times for the Wesker look.` : `Pick your ${ROLE[show].toLowerCase()} below.`;
    $('#mainGridCard').hidden = !show;
    if (!show) return;
    $('#mainGridTitle').textContent = 'Pick your ' + ROLE[show].toLowerCase();
    const q = $('#mainFind').value.trim().toLowerCase();
    const list = ids(show).filter(id => !q || (CH[id].name + ' ' + CH[id].sub).toLowerCase().includes(q));
    const key = show + '|' + q + '|' + m.id;
    if ($('#mainGrid').dataset.key !== key) {
      $('#mainGrid').dataset.key = key;
      $('#mainGrid').innerHTML = list.map(id => { const th = T.theme(id); return `<button type="button" class="mc${m.id === id ? ' on' : ''}" data-main="${id}" style="--c:${th.a};--c2:${th.b}"><span class="mp" data-pid="${id}"></span><b>${esc(CH[id].name.replace(/^The /, ''))}</b><i></i></button>`; }).join('') || '<p class="hint">No match.</p>';
      list.forEach(id => loadPortrait(id, 'sm').then(u => { const el = document.querySelector(`#mainGrid [data-pid="${id}"]`); if (u && el) el.style.backgroundImage = `url("${u}")`; }));
    }
  }
  /* ---------- custom theme ---------- */
  function renderCustom() {
    const c = st().settings.custom;
    $('#cuOn').checked = c.on; $('#cuBody').classList.toggle('off', !c.on);
    if (document.activeElement !== $('#cuA')) $('#cuA').value = c.a; if (document.activeElement !== $('#cuB')) $('#cuB').value = c.b;
    $('#cuAv').textContent = c.a; $('#cuBv').textContent = c.b;
    for (const [id, v] of [['#cuBg', c.bg], ['#cuFont', c.font], ['#cuCur', c.cursor]]) document.querySelectorAll(id + ' button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
    $('#cuFromMain').hidden = !st().settings.main.id;
    $('#cuUro').hidden = st().settings.main.id !== 'k28' && st().settings.last.k !== 'k28';
  }
  const setCustom = fn => setState(s => { fn(s.settings.custom); s.settings.custom.on = true; });
  $('#cuOn').onchange = e => setState(s => { s.settings.custom.on = e.target.checked; });
  const cuT = {}; // colour pickers update live, saved a moment after you stop dragging
  for (const [id, k] of [['#cuA', 'a'], ['#cuB', 'b']]) $(id).addEventListener('input', e => { clearTimeout(cuT[k]); const v = e.target.value; cuT[k] = setTimeout(() => setCustom(c => { c[k] = v; }), 60); });
  for (const [id, k] of [['#cuBg', 'bg'], ['#cuFont', 'font'], ['#cuCur', 'cursor']]) $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (b) setCustom(c => { c[k] = b.dataset.v; }); });
  $('#cuFromMain').onclick = () => { const t = T.theme(st().settings.main.id); setCustom(c => { c.a = t.a; c.b = t.b; c.bg = t.role || 'k'; }); };

  $('#mainRoleSeg').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const r = b.dataset.m || null;
    gridRole = r;
    if (!r) { weskerEgg = false; setState(s => { s.settings.main = { role: null, id: null }; s.settings.asked = true; }); toast('Default Wesker look'); return; }
    setState(s => { if (s.settings.main.role !== r) s.settings.main = { role: r, id: null }; s.settings.asked = true; });
  });
  $('#mainFind').addEventListener('input', () => renderTheme());
  $('#mainGrid').addEventListener('click', e => {
    const b = e.target.closest('[data-main]'); if (!b) return; const id = b.dataset.main, r = CH[id].r;
    weskerEgg = false;
    // only the theme changes: the Log keeps the killer or survivor (and role and mode) you had picked
    setState(s => { s.settings.main = { role: r, id }; s.settings.asked = true; if (s.settings.ov.role !== 'auto') s.settings.ov.role = r; });
    toast(id === 'k28' ? 'The Mastermind. Of course.' : 'Uro is now themed after ' + cname(id));
    if (window.uroGlint) window.uroGlint();
  });

  /* ---------- first launch: who do you main? ---------- */
  function maybeWelcome() {
    const s = st().settings, needName = !s.name && !s.nameAsked, needMain = !s.asked && !s.main.role;
    // asked once, also after an update: only when the Spotify app is on this computer
    const needSpot = !s.spotifyAsked && !!(data.spotify && data.spotify.installed);
    $('#welcome').hidden = !(needName || needMain || needSpot);
    $('#wName').hidden = !needName; $('#wMain').hidden = needName || !needMain; $('#wSpot').hidden = needName || needMain || !needSpot;
  }
  $('#nameForm').addEventListener('submit', e => { e.preventDefault(); const n = $('#nameIn').value.trim(); setState(s => { s.settings.name = n; s.settings.nameAsked = true; }); if (n) toast(greeting() + ', ' + n); });
  $('#nameSkip').onclick = () => setState(s => { s.settings.nameAsked = true; });
  $('#nameEdit').addEventListener('change', e => setState(s => { s.settings.name = e.target.value; s.settings.nameAsked = true; }));

  /* ---------- greeting, by the time on this computer ---------- */
  function greeting(d) { const h = (d || new Date()).getHours(); return h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : 'Good evening'; }
  function renderGreet() {
    const n = st().settings.name, g = $('#greet'), t = greeting() + (n ? ', ' : '') ;
    if (g.dataset.t !== t + n) { g.dataset.t = t + n; g.innerHTML = esc(t) + (n ? `<b>${esc(n)}</b>` : ''); }
    if (document.activeElement !== $('#nameEdit')) $('#nameEdit').value = n;
  }
  const when = t => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  // a new day (and the greeting) at midnight, after sleep, and every minute
  (function tick() { const n = new Date(), next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 1); setTimeout(() => { render(); tick(); }, Math.min(next - n, 60000)); })();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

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

  /* ---------- Randomizer: random builds, with any slot chosen by you ----------
     Click a slot to choose it yourself (it stays on every roll); click its lock to make it random again.
     Killer: killer, power add-ons, 4 perks. Survivor: item, add-ons, 4 perks (no character: it doesn't matter who you play). */
  let bRole = null, build = null, game = null, gameErr = null, rollingNow = false; const chosen = {}; // slot -> true when you picked or locked it
  const RAR = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', veryrare: 'Very rare', ultrarare: 'Ultra rare', visceral: 'Visceral' };
  const iconKey = (kind, x) => kind + ':' + x.id;
  const lockBtn = (slot, on) => `<button type="button" class="lock${on ? ' on' : ''}" data-lock="${slot}" aria-pressed="${!!on}" title="${on ? 'Kept: click to randomize again' : 'Keep on the next roll'}"><svg viewBox="0 0 24 24"><path d="M7 11V8a5 5 0 0 1 ${on ? '10 0v3' : '9.6-2'}" fill="none" stroke="currentColor" stroke-width="2.2"/><rect x="5" y="11" width="14" height="10" rx="1.5" fill="currentColor"/></svg></button>`;
  function slotHTML(kind, x, slot, lockAs) {
    const on = chosen[lockAs || slot]; // a killer's power is part of the killer: it locks with them
    if (!x) return `<div class="bslot empty ${kind}" data-slot="${slot}"><span class="ic"><span class="ph">+</span></span><b>Choose</b></div>`;
    return `<div class="bslot ${kind}${x.ra ? ' r-' + x.ra : ''}${on ? ' kept' : ''}" data-slot="${slot}" tabindex="0" role="button" aria-label="${esc(x.n)}: choose another"><span class="ic" data-ic="${esc(iconKey(kind, x))}"><span class="ph">${esc(x.n.slice(0, 1))}</span></span>${lockBtn(lockAs || slot, on)}<b>${esc(x.n)}</b>${x.ra && RAR[x.ra] ? `<small>${RAR[x.ra]}</small>` : ''}${x.o ? `<small>${esc(cname(x.o))}</small>` : ''}${kind === 'power' && build && build.char ? `<small>${esc(cname(build.char))}'s power${on ? ' · locked with them' : ''}</small>` : ''}<div class="tip">${x.d || ''}</div></div>`;
  }
  async function loadGame() {
    if (game) return game;
    const r = await api.gameData();
    if (!r || !r.ok) { gameErr = (r && r.error) || 'Couldn\'t load game data.'; return null; }
    if (r.error) toast('Using saved game data: ' + r.error);
    game = r.data; gameErr = null; return game;
  }
  function renderBuilds() {
    bRole = bRole || st().settings.main.role || role;
    document.querySelectorAll('#bRole button').forEach(b => b.setAttribute('aria-pressed', b.dataset.r === bRole));
    $('#bCredit').innerHTML = `Game data: <a href="#" data-ext="https://dbd.tricky.lol/">dbd.tricky.lol</a> · icons: <a href="#" data-ext="https://deadbydaylight.wiki.gg/">Dead by Daylight Wiki</a>`;
    if (!build && !gameErr && !rollingNow) { rollingNow = true; roll().finally(() => { rollingNow = false; }); } // first visit: roll one right away
    if (gameErr && !build) { $('#build').innerHTML = `<p class="hint">${esc(gameErr)}</p>`; $('#build').dataset.key = ''; return; }
    if (!build || build.role !== bRole) return;
    const b = build, key = JSON.stringify([b, chosen]); if ($('#build').dataset.key === key) return; $('#build').dataset.key = key;
    $('#build').className = 'build ' + (b.role === 'k' ? 'k' : 's');
    const charHTML = b.role === 'k' ? `<div class="bchar${chosen.char ? ' kept' : ''}" data-slot="char" role="button" tabindex="0" aria-label="Choose the killer"><span class="bp" id="bPic"></span>${lockBtn('char', chosen.char)}<b>${esc(cname(b.char))}</b><small>${chosen.char ? 'Your pick' : 'Random killer'}</small></div>` : '';
    $('#build').innerHTML = `${charHTML}
      <div class="bgear"><div class="bitem">${b.role === 'k' ? slotHTML('power', b.item, 'item', 'char') : slotHTML('item', b.item, 'item')}</div><div class="badd">${b.addons.map((x, i) => slotHTML('addon', x, 'a' + i)).join('')}</div></div>
      <div class="bperks">${b.perks.map((x, i) => slotHTML('perk', x, 'p' + i)).join('')}</div>`;
    if (b.char) loadPortrait(b.char, 'lg').then(u => { const el = $('#bPic'); if (u && el) el.style.backgroundImage = `url("${u}")`; });
    const want = [[b.role === 'k' ? 'power' : 'item', b.item], ...b.addons.map(a => ['addon', a]), ...b.perks.map(p => ['perk', p])].filter(x => x[1]);
    setIcons(want.map(([k, x]) => ({ key: iconKey(k, x), img: x.img, name: x.n })));
  }
  function setIcons(list, scope) {
    return api.icons(list).then(got => {
      for (const [k, u] of Object.entries(got || {})) if (u) (scope || document).querySelectorAll(`[data-ic="${CSS.escape(k)}"]`).forEach(el => { el.style.backgroundImage = `url("${u}")`; el.classList.add('has'); });
    });
  }
  async function roll() {
    if (!(await loadGame())) return render();
    const keep = build && build.role === bRole ? {
      char: chosen.char ? build.char : null, item: chosen.item ? build.item : null,
      perks: [0, 1, 2, 3].map(i => chosen['p' + i] ? build.perks[i] : null), addons: [0, 1].map(i => chosen['a' + i] ? build.addons[i] : null) } : {};
    $('#build').classList.remove('rolling'); void $('#build').offsetWidth; $('#build').classList.add('rolling');
    build = B.randomBuild(game, bRole, keep); render();
  }
  // choosing a slot yourself
  async function chooseSlot(slot) {
    if (!(await loadGame()) || !build) return;
    const b = build, set = (fn, label) => { fn(); chosen[slot] = true; $('#build').dataset.key = ''; render(); if (label) toast(label); };
    if (slot === 'char') return openPicker('k', b.char, 'Randomize with this killer', id => set(() => {
      b.char = id; const pw = game.powers[id]; if (!pw) return;
      b.item = { id: pw.id, n: pw.n, d: pw.d, img: pw.img, power: true };
      const kept = [0, 1].map(i => chosen['a' + i] && pw.addons.some(x => x.id === b.addons[i].id) ? b.addons[i] : null);
      [0, 1].forEach(i => { if (!kept[i]) delete chosen['a' + i]; });
      b.addons = B.randomBuild(game, 'k', { char: id, addons: kept }).addons;
    }));
    if (slot === 'item' && b.role === 'k') return chooseSlot('char');
    if (slot === 'item') return openList('Choose an item', game.items.map(x => ({ ...x, kind: 'item' })), b.item && b.item.id, x => set(() => {
      b.item = x; const kept = [0, 1].map(i => chosen['a' + i] && b.addons[i] && b.addons[i].t === x.t ? b.addons[i] : null);
      [0, 1].forEach(i => { if (!kept[i]) delete chosen['a' + i]; });
      b.addons = B.randomBuild(game, 's', { item: x, addons: kept }).addons;
    }));
    if (/^a\d$/.test(slot)) {
      const i = +slot[1], pool = b.role === 'k' ? (game.powers[b.char] || { addons: [] }).addons : game.addons.filter(a => a.t === b.item.t);
      const other = b.addons[1 - i];
      return openList('Choose an add-on', pool.map(x => ({ ...x, kind: 'addon' })), b.addons[i] && b.addons[i].id, x => set(() => { b.addons[i] = x; }), { blocked: other ? { [other.id]: 'Already in this build' } : {} });
    }
    if (/^p\d$/.test(slot)) {
      const i = +slot[1], pool = Object.values(game.perks).filter(p => p.r === b.role).sort((x, y) => x.n.localeCompare(y.n)), blocked = {};
      b.perks.forEach((p, j) => { if (p && j !== i) blocked[p.id] = 'Already in this build'; });
      return openList('Choose a perk', pool.map(x => ({ ...x, kind: 'perk' })), b.perks[i] && b.perks[i].id, x => set(() => { b.perks[i] = x; }), { blocked });
    }
  }
  $('#roll').onclick = roll;
  $('#bRole').addEventListener('click', e => { const b = e.target.closest('button'); if (b && b.dataset.r !== bRole) { bRole = b.dataset.r; build = null; Object.keys(chosen).forEach(k => delete chosen[k]); $('#build').dataset.key = ''; roll(); } });
  $('#build').addEventListener('click', e => {
    const l = e.target.closest('[data-lock]'); if (l) { e.stopPropagation(); chosen[l.dataset.lock] = !chosen[l.dataset.lock]; $('#build').dataset.key = ''; render(); return; }
    const s2 = e.target.closest('[data-slot]'); if (s2) chooseSlot(s2.dataset.slot);
  });
  $('#build').addEventListener('keydown', e => { const s2 = e.target.closest('[data-slot]'); if (s2 && (e.key === 'Enter')) { e.preventDefault(); chooseSlot(s2.dataset.slot); } });
  $('#bClear').onclick = () => { Object.keys(chosen).forEach(k => delete chosen[k]); $('#build').dataset.key = ''; render(); toast('Everything is random again'); };
  addEventListener('keydown', e => { if (view === 'builds' && $('#picker').hidden && (e.key === ' ' || e.key === 'r') && !/INPUT|TEXTAREA|BUTTON/.test(document.activeElement.tagName)) { e.preventDefault(); roll(); } });

  /* ---------- Shrine of Secrets ---------- */
  function left(ms) { if (ms <= 0) return 'changing now'; const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4); return 'changes in ' + (d ? d + 'd ' : '') + (d || h ? h + 'h ' : '') + m + 'm'; }
  function renderShrine() {
    const sh = data.shrine;
    $('#shrineCredit').innerHTML = `From <a href="#" data-ext="https://dbd.tricky.lol/">dbd.tricky.lol</a>, checked daily · icons: <a href="#" data-ext="https://deadbydaylight.wiki.gg/">Dead by Daylight Wiki</a>${data.shrineErr ? ' · ' + esc(data.shrineErr) : ''}`;
    $('#shrineLeft').textContent = sh ? left(sh.end - Date.now()) : '';
    const key = sh ? sh.id + ':' + sh.t : 'none'; if ($('#shrineList').dataset.key === key) return; $('#shrineList').dataset.key = key;
    if (!sh) { $('#shrineList').innerHTML = '<p class="hint">Loading the shrine…</p>'; return; }
    $('#shrineList').innerHTML = sh.perks.map(p => `<article class="sp${p.r ? ' ' + p.r : ''}"><span class="ic big" data-ic="perk:${esc(p.id)}"><span class="ph">${esc((p.n || '?').slice(0, 1))}</span></span>
      <div><h4>${esc(p.n)}</h4><p class="who">${p.o ? esc(cname(p.o)) + ' · ' : ''}${p.r === 'k' ? 'Killer' : p.r === 's' ? 'Survivor' : ''} perk</p><div class="desc">${p.d || ''}</div>
      <p class="cost"><span class="shard" data-ic="ui:shards" title="Iridescent Shards"></span>${(p.shards || 0).toLocaleString()} Iridescent Shards</p></div></article>`).join('');
    // perk icons plus the game's Iridescent Shards icon, all from the DBD Wiki
    setIcons(sh.perks.map(p => ({ key: 'perk:' + p.id, img: p.img, name: p.n })).concat([{ key: 'ui:shards', img: 'iconCurrency_iridescentShards', name: 'Iridescent Shards' }]), $('#shrineList'));
  }
  $('#shrineRefresh').onclick = () => api.refreshShrine();
  document.addEventListener('click', e => { const a = e.target.closest('[data-ext]'); if (a) { e.preventDefault(); api.openExternal(a.dataset.ext); } });
  $('#welcome').addEventListener('click', e => {
    const b = e.target.closest('[data-w]'); if (!b) return; const r = b.dataset.w || null;
    $('#welcome').hidden = true; gridRole = r;
    setState(s => { s.settings.asked = true; if (r) s.settings.main = { role: r, id: null }; });
    if (r) location.hash = '#theme';
  });

  /* ---------- foldable cards (Hotkeys, For you): remembered, with a smooth open/close ---------- */
  function renderFolds() {
    document.querySelectorAll('.fold').forEach(f => { const closed = !!st().settings.collapsed[f.dataset.fold]; f.classList.toggle('closed', closed); f.querySelector('.foldhead').setAttribute('aria-expanded', String(!closed)); });
  }
  document.addEventListener('click', e => { const h = e.target.closest('.foldhead'); if (!h) return; const k = h.closest('.fold').dataset.fold; setState(s => { if (s.settings.collapsed[k]) delete s.settings.collapsed[k]; else s.settings.collapsed[k] = true; }); });

  /* ---------- update bar ---------- */
  function renderUpdate() {
    const x = data.update, bar = $('#update');
    $('#appVer').textContent = data.version ? 'Uro v' + data.version : '';
    bar.hidden = !x || !x.state;
    if (!x || !x.state) return;
    const btn = $('#updBtn');
    if (x.state === 'downloading') { $('#updText').textContent = `Downloading Uro ${x.version || ''}… ${x.pct || 0}%`; btn.hidden = true; }
    else if (x.state === 'ready') { $('#updText').textContent = `Uro ${x.version} is ready.`; btn.hidden = false; btn.textContent = 'Restart to update'; }
    else { $('#updText').textContent = x.error ? `Uro ${x.version} couldn't install by itself. Download it here.` : `Uro ${x.version} is out.`; $('#updText').title = x.error || ''; btn.hidden = false; btn.textContent = 'Download'; }
  }


  /* ---------- Spotify panel on the Log page: a column on the right in a wide window, a bar at the bottom in a
     smaller one. The desktop app reads Spotify through the computer's own media controls and sends "now playing"
     here (api.onMedia). It only looks while the panel is on screen. ---------- */
  let spot = null, spotWatching = false, spotTick = null, spotBusy = false, volHold = 0, volBack = 50;
  const spotWide = matchMedia('(min-width: 1400px)');
  const spotBar = () => !spotWide.matches || st().settings.spotPlace === 'bar';
  const spotEnabled = () => !!(data && data.spotify && st().settings.spotify);
  const mmss = ms => { const t = Math.max(0, Math.round((ms || 0) / 1000)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  const spotPos = () => !spot || spot.state !== 'on' ? 0 : Math.min(spot.len || Infinity, spot.pos + (spot.playing ? Math.max(0, Date.now() - spot.posAt) : 0));
  function spotWatch() {
    const want = spotEnabled() && view === 'log' && !document.hidden;
    if (want !== spotWatching) { spotWatching = want; api.mediaWatch && api.mediaWatch(want); }
  }
  function renderSpot() {
    const on = spotEnabled();
    document.body.classList.toggle('spot-on', on); document.body.classList.toggle('spot-bar', on && spotBar());
    $('#spotCol').hidden = !on;
    spotWatch();
    if (!on) return;
    const s = spot, live = s && s.state === 'on', set = st().settings;
    if (!sizing) spotSize(set.spotW, set.spotH);
    document.body.style.setProperty('--lyrsize', set.spotText / 100);
    $('#spotMove').hidden = !spotWide.matches; $('#spotMove').title = spotBar() ? 'Move to the right side' : 'Move to the bottom';
    $('#spotOn').hidden = !live; $('#spotOff').hidden = live;
    $('#spot').classList.toggle('playing', !!(live && s.playing)); $('#spot').classList.toggle('idle', !live);
    $('#spotLive').hidden = !(live && s.playing);
    $('#spotLyr').setAttribute('aria-pressed', set.spotLyrics); $('#spotLyr').title = set.spotLyrics ? 'Hide lyrics' : 'Lyrics';
    const none = !live && (s ? s.state : (data.spotify.installed ? 'idle' : 'none')) === 'none';
    $('#spotFind').hidden = $('#spotSearch').hidden = none;
    if (!live) {
      $('#spotLyrics').hidden = true;
      $('#spotMsg').textContent = !s && data.spotify.installed ? 'Looking for Spotify…' : none ? 'Spotify isn\'t installed on this computer.' : 'Nothing playing in Spotify.';
      $('#spotOpen').textContent = none ? 'Get Spotify' : 'Open Spotify'; $('#spotOpen').dataset.get = none ? '1' : '';
      clearInterval(spotTick); spotTick = null; return;
    }
    if ($('#spotTitle').textContent !== s.title) { $('#spotTitle').textContent = s.title || 'Unknown song'; $('#spotTitle').title = s.title; }
    if ($('#spotArtist').textContent !== s.artist) { $('#spotArtist').textContent = s.artist; $('#spotArtist').title = s.artist + (s.album ? ' · ' + s.album : ''); }
    const img = $('#spotImg'), art = s.art || '';
    if ((img.dataset.src || '') !== art) { img.dataset.src = art; if (!art) { img.removeAttribute('src'); img.hidden = true; } else plainCover(art).then(src => { if (img.dataset.src === art) { img.src = src; img.hidden = false; } }); }
    $('#spotPlay').title = s.playing ? 'Pause' : 'Play';
    $('#spotShuffle').hidden = s.shuffle == null; $('#spotShuffle').setAttribute('aria-pressed', !!s.shuffle);
    $('#spotRepeat').hidden = s.repeat == null; $('#spotRepeat').setAttribute('aria-pressed', !!s.repeat && s.repeat !== 'none');
    $('#spotOne').hidden = s.repeat !== 'track'; $('#spotRepeat').title = { track: 'Repeat: this song', list: 'Repeat: on' }[s.repeat] || 'Repeat: off';
    $('#spotBar').classList.toggle('fixed', !s.canSeek || !s.len);
    $('#spotVol').hidden = s.volume == null;
    if (s.volume != null) {
      const r = $('#spotVolR'); if (+r.value !== s.volume) r.value = s.volume;
      r.style.setProperty('--v', s.volume + '%'); $('#spotVolN').textContent = s.volume; $('#spotVol').classList.toggle('muted', !s.volume); $('#spotMute').title = s.volume ? 'Mute Spotify' : 'Unmute Spotify';
    }
    lyricsFor(s, set.spotLyrics);
    spotProgress();
    if (s.playing && !spotTick) spotTick = setInterval(spotProgress, 250);
    if (!s.playing && spotTick) { clearInterval(spotTick); spotTick = null; }
  }
  function spotProgress() {
    if (!spot || spot.state !== 'on') return;
    const p = spotPos(), len = spot.len || 0;
    $('#spotFill').style.width = len ? Math.min(100, p / len * 100) + '%' : '0';
    $('#spotPos').textContent = mmss(p); $('#spotLen').textContent = len ? mmss(len) : '–:––';
    $('#spotBar').setAttribute('aria-valuemax', String(Math.round(len / 1000))); $('#spotBar').setAttribute('aria-valuenow', String(Math.round(p / 1000)));
    lyricsAt(p);
  }
  if (api.onMedia) api.onMedia((s, err) => {
    if (err) { if (spotBusy) toast(err); return; }
    if (spot && s.volume != null && Date.now() < volHold) s.volume = spot.volume; // the slider is being moved: don't jump back
    spot = s; if (data) renderSpot();
  });
  spotWide.addEventListener('change', () => data && renderSpot());
  document.addEventListener('visibilitychange', () => data && spotWatch());
  function spotCmd(action, value, local) {
    if (!api.mediaCmd || !spot || spot.state !== 'on') return;
    if (local) { local(spot); renderSpot(); } // shows at once; Spotify's own answer follows in a moment
    spotBusy = true; setTimeout(() => { spotBusy = false; }, 1500);
    api.mediaCmd(action, value);
  }
  $('#spotPlay').onclick = () => spotCmd('toggle', null, s => { s.pos = spotPos(); s.posAt = Date.now(); s.playing = !s.playing; });
  $('#spotNext').onclick = () => spotCmd('next');
  $('#spotPrev').onclick = () => spotCmd('prev');
  $('#spotShuffle').onclick = () => spotCmd('shuffle', !spot.shuffle, s => { s.shuffle = !s.shuffle; });
  $('#spotRepeat').onclick = () => { const n = { none: 'list', list: 'track', track: 'none' }[spot.repeat] || 'list'; spotCmd('repeat', n, s => { s.repeat = n; }); };
  const spotGo = ms => spotCmd('seek', ms, s => { s.pos = ms; s.posAt = Date.now(); });
  const spotSeek = frac => { if (spot.canSeek && spot.len) spotGo(Math.round(Math.max(0, Math.min(1, frac)) * spot.len)); };
  $('#spotBar').addEventListener('click', e => { const r = e.currentTarget.getBoundingClientRect(); spotSeek((e.clientX - r.left) / r.width); });
  $('#spotBar').addEventListener('keydown', e => { if (!spot || !spot.len) return; const d = e.key === 'ArrowRight' ? 10000 : e.key === 'ArrowLeft' ? -10000 : 0; if (d) { e.preventDefault(); spotSeek((spotPos() + d) / spot.len); } });
  $('#spotOpen').onclick = () => { if ($('#spotOpen').dataset.get) api.openExternal('https://www.spotify.com/download/'); else if (api.mediaOpen) api.mediaOpen().then(r => { if (r && r.ok === false && r.error) toast(r.error); }); };
  $('#spotSet').onchange = e => setState(s => { s.settings.spotify = e.target.checked; s.settings.spotifyAsked = true; });
  $('#wSpotYes').onclick = () => { setState(s => { s.settings.spotify = true; s.settings.spotifyAsked = true; }); toast(spotBar() ? 'Spotify is at the bottom of the Log page' : 'Spotify is on the right of the Log page'); };
  $('#wSpotNo').onclick = () => setState(s => { s.settings.spotify = false; s.settings.spotifyAsked = true; });

  /* volume: Spotify's own, not the computer's */
  let volTimer = null, volNext = null;
  function spotVolume(v) {
    volHold = Date.now() + 1500; volNext = v; spot.volume = v; if (v) volBack = v; renderSpot();
    if (!volTimer) (function send() { if (volNext == null) { volTimer = null; return; } spotCmd('volume', volNext); volNext = null; volTimer = setTimeout(send, 80); })(); // while dragging: at most 12 a second
  }
  $('#spotVolR').addEventListener('input', e => { if (spot && spot.volume != null) spotVolume(+e.target.value); });
  $('#spotMute').onclick = () => { if (spot && spot.volume != null) { if (spot.volume) { volBack = spot.volume; spotVolume(0); } else spotVolume(volBack || 50); } };

  /* search: opens in the Spotify app */
  $('#spotFind').onclick = () => { const on = $('#spot').classList.toggle('searching'); $('#spotFind').setAttribute('aria-pressed', on); if (on) $('#spotQ').focus(); };
  $('#spotSearch').addEventListener('submit', e => {
    e.preventDefault(); const q = $('#spotQ').value.trim(); if (!q || !api.mediaSearch) return;
    api.mediaSearch(q).then(r => { if (r && r.ok === false) toast(r.error || 'Couldn\'t open Spotify'); else { $('#spotQ').value = ''; $('#spot').classList.remove('searching'); $('#spotFind').setAttribute('aria-pressed', false); toast('Opened in Spotify'); } });
  });

  /* Windows gets the cover from Spotify shrunk into a square with Spotify's logo printed underneath. When a picture
     has that frame (plain strips left and right, plain corners below), only the cover inside it is shown. */
  const covers = new Map();
  function plainCover(src) {
    if (!src.startsWith('data:')) return Promise.resolve(src);
    if (!covers.has(src)) {
      if (covers.size > 12) covers.delete(covers.keys().next().value);
      covers.set(src, new Promise(done => {
        const im = new Image(); im.onerror = () => done(src);
        im.onload = () => {
          try {
            const w = im.naturalWidth, h = im.naturalHeight; if (w !== h || w < 100) return done(src);
            const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = 100; x.drawImage(im, 0, 0, 100, 100);
            const px = x.getImageData(0, 0, 100, 100).data, at = (i, j) => (j * 100 + i) * 4, z = at(1, 1);
            const plain = (x0, x1, y0, y1) => { for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const p = at(i, j); if (px[p + 3] < 12 && px[z + 3] < 12) continue; for (let k = 0; k < 4; k++) if (Math.abs(px[p + k] - px[z + k]) > 10) return false; } return true; };
            if (!plain(0, 10, 0, 100) || !plain(90, 100, 0, 100) || plain(11, 89, 0, 100) || plain(11, 89, 80, 100)) return done(src); // no frame, or nothing printed below
            const side = Math.round(w * .78); c.width = c.height = side; x.drawImage(im, Math.round(w * .11), 0, side, side, 0, 0, side, side); done(c.toDataURL('image/png'));
          } catch (_) { done(src); }
        };
        im.src = src;
      }));
    }
    return covers.get(src);
  }

  /* lyrics (LRCLIB), only when switched on: timed lines follow the song, click one to jump there */
  let lyr = { key: '', kind: '', lines: [] }, lyrLine = -1, lyrTimer = null, lyrHands = 0;
  function lyricsFor(s, on) {
    const box = $('#lyrBox'); $('#spotLyrics').hidden = !on;
    if (!on) { lyr = { key: '', kind: '', lines: [] }; clearTimeout(lyrTimer); return; }
    const key = [s.title, s.artist, s.album, Math.round((s.len || 0) / 1000)].join('\u0001'); if (key === lyr.key) return;
    lyr = { key, kind: 'wait', lines: [] }; lyrLine = -1; box.className = 'lyrbox note'; box.textContent = 'Looking for lyrics…'; box.scrollTop = 0;
    clearTimeout(lyrTimer);
    lyrTimer = setTimeout(() => { // a moment, so skipping through songs doesn't ask for each one
      if (!api.mediaLyrics) return;
      api.mediaLyrics({ title: s.title, artist: s.artist, album: s.album, len: s.len }).then(r => {
        if (lyr.key !== key) return;
        lyr.kind = r.ok ? r.kind : 'error'; lyr.lines = r.lines || [];
        const note = { none: 'No lyrics for this song.', off: '', instrumental: 'Instrumental.', error: 'Couldn\'t reach LRCLIB for lyrics.' }[lyr.kind];
        box.className = 'lyrbox ' + (note != null ? 'note' : lyr.kind);
        if (note != null) { box.textContent = note; return; }
        const go = lyr.kind === 'synced' && spot && spot.canSeek;
        box.innerHTML = lyr.lines.map((l, i) => go && l.text ? `<button type="button" data-ly="${i}">${esc(l.text)}</button>` : `<p${lyr.kind === 'synced' ? ` data-ly="${i}"` : ''}>${esc(l.text) || (lyr.kind === 'synced' ? '♪' : '&nbsp;')}</p>`).join('');
        lyricsAt(spotPos());
      });
    }, 500);
  }
  function lyricsAt(p) {
    if (lyr.kind !== 'synced') return;
    let i = -1; while (i + 1 < lyr.lines.length && lyr.lines[i + 1].t <= p + 200) i++;
    if (i === lyrLine) return; lyrLine = i;
    const box = $('#lyrBox'), old = box.querySelector('.now'), now = box.querySelector(`[data-ly="${i}"]`);
    if (old) old.classList.remove('now'); if (now) now.classList.add('now');
    if (Date.now() - lyrHands < 4000) return; // you scrolled: let you read
    box.scrollTo({ top: now ? now.offsetTop - (box.clientHeight - now.offsetHeight) / 2 : 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  for (const ev of ['wheel', 'pointerdown', 'keydown']) $('#lyrBox').addEventListener(ev, () => { lyrHands = Date.now(); }, { passive: true });
  $('#lyrBox').addEventListener('click', e => { const b = e.target.closest('button[data-ly]'); if (b && lyr.lines[+b.dataset.ly]) { lyrHands = 0; spotGo(lyr.lines[+b.dataset.ly].t); } });
  function setLyrics(on) { setState(s => { s.settings.spotLyrics = on; }); if (on) toast('Lyrics on. Uro sends the song\'s title and artist to lrclib.net'); }
  $('#spotLyr').onclick = () => setLyrics(!st().settings.spotLyrics);
  $('#lyrSet').onchange = e => setLyrics(e.target.checked);

  const lyrText = d => setState(s => { s.settings.spotText += d; });
  $('#lyrLess').onclick = () => lyrText(-10); $('#lyrMore').onclick = () => lyrText(10);
  $('#spotMove').onclick = () => setState(s => { s.settings.spotPlace = s.settings.spotPlace === 'bar' ? 'side' : 'bar'; });

  /* resizing: the left edge for the width, the bottom of the lyrics for their height; remembered */
  let sizing = false;
  const SPOT_W = 300, SPOT_H = 260;
  const spotMaxW = () => Math.max(260, Math.min(720, $('#v-log').clientWidth - 32 - 640)); // the log and the ring keep their room
  function spotSize(w, h) { const b = document.body.style; b.setProperty('--spotw', Math.min(w || SPOT_W, spotMaxW()) + 'px'); if (h) b.setProperty('--spoth', h + 'px'); else b.removeProperty('--spoth'); }
  function grip(el, prop, start, clamp, delta) {
    const save = v => setState(s => { s.settings[prop] = v; });
    const show = v => spotSize(prop === 'spotW' ? v : st().settings.spotW, prop === 'spotH' ? v : st().settings.spotH);
    el.addEventListener('pointerdown', e => {
      if (e.button) return; e.preventDefault(); el.setPointerCapture(e.pointerId); sizing = true; document.body.classList.add('sizing');
      const from = start(), x = e.clientX, y = e.clientY; let v = from;
      const move = m => { v = clamp(from + delta(m.clientX - x, m.clientY - y)); show(v); };
      const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); sizing = false; document.body.classList.remove('sizing'); if (v !== from) save(v); };
      el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    });
    el.addEventListener('dblclick', () => save(0));
    el.addEventListener('keydown', e => { const d = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key]; if (d && delta(...d)) { e.preventDefault(); save(clamp(start() + delta(...d))); } });
  }
  grip($('#spotGrip'), 'spotW', () => $('#spotCol').offsetWidth, v => Math.round(Math.max(220, Math.min(spotMaxW(), v))), dx => -dx);
  grip($('#lyrGrip'), 'spotH', () => $('#lyrBox').offsetHeight, v => Math.round(Math.max(110, Math.min(900, v))), (dx, dy) => spotBar() ? -dy : dy);
  addEventListener('resize', () => { if (spotEnabled() && !sizing) spotSize(st().settings.spotW, st().settings.spotH); });
  if ('ResizeObserver' in window) new ResizeObserver(() => document.body.style.setProperty('--spotbar', $('#spotCol').offsetHeight + 'px')).observe($('#spotCol')); // the page ends above the bar

  /* ---------- overlay, connections ---------- */
  function renderOverlay() {
    const o = st().settings.ov;
    const v = L.overlayModel(data), u = L.uroboros(data, v.o.role === 'auto' ? null : v.o.role), pid = u.on ? 'k28' : v.c;
    const html = L.overlayHTML(data, 'prev', null, { portrait: id => pcache.lg[id] || null });
    if ($('#ovPreview').dataset.html !== html) { $('#ovPreview').dataset.html = html; $('#ovPreview').innerHTML = html; }
    for (const id of [pid, v.mode === 'duo' ? v.duo.c : null]) if (id && !pcache.lg[id]) loadPortrait(id, 'lg').then(x => { if (x && view === 'overlay-setup') render(); });
    $('#ovRole').value = o.role; $('#ovMode').value = o.mode; $('#ovBest').checked = o.best; $('#ovToday').checked = o.today;
    $('#ovUrl').textContent = data.overlay || (data.preview ? 'Desktop app only' : 'Restart Uro');
    $('#ovCopy').disabled = !data.overlay;
  }
  function renderConnections() {
    const s = st().settings, info = st().steamInfo;
    if (document.activeElement !== $('#stProfile')) $('#stProfile').value = s.steam.profile;
    $('#stAuto').checked = s.steam.auto;
    $('#stInfo').textContent = !info ? '' : info.error ? info.error : `${info.unlocked}/${info.total} adepts · ${ago(info.t)}`;
    $('#stKeyState').textContent = data.hasKey ? 'Saved' : '';
    for (const [id, k] of [['#ntVideo', 'video'], ['#ntLive', 'live'], ['#ntShrine', 'shrine'], ['#ntUpdate', 'update']]) $(id).checked = s.notify[k];
    const so = data.social || {};
    $('#uwStatus').innerHTML = so.live ? `<b class="livedot">Live on Twitch</b> ${esc(so.live.title || '')}` : so.video ? `Latest video: <a href="#" data-ext="${esc(so.video.url)}">${esc(so.video.title)}</a>` : 'Dead by Daylight, Wesker and way too much Uroboros.';
    $('#codeAlerts').checked = s.codeAlerts;
    $('#usageOn').checked = s.usage; $('#usageCard').hidden = !data.usageOn;
    $('#pcCard').hidden = typeof data.startup !== 'boolean'; // only in the desktop app
    $('#startupOn').checked = !!data.startup; $('#trayOn').checked = s.tray !== false;
    $('#spotCard').hidden = !data.spotify; $('#spotSet').checked = !!s.spotify; $('#lyrSet').checked = !!s.spotLyrics; // the desktop app only
  }

  function render() {
    if (!data) return;
    document.querySelectorAll('main>section').forEach(s => { s.hidden = s.id !== 'v-' + view; });
    document.querySelectorAll('#nav a').forEach(a => a.getAttribute('href') === '#' + view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    $('#kWin').value = String(st().settings.killerWin); $('#dWin').value = String(st().settings.duoWin); $('#sqWin').value = String(st().settings.squadWin);
    const b = data.backup;
    $('#lastBackup').innerHTML = b ? `Last backup <b>${esc(when(b.t))}</b> · ${b.count} trials` : (data.matches.length ? 'Not backed up yet.' : 'Nothing to back up yet.');
    $('#bkDir').textContent = data.backupDir || 'Documents › Uro Backups';
    renderCodeBadge();
    ({ log: renderLog, streaks: renderStreaks, adepts: renderAdepts, codes: renderCodes, queues: renderQueues, builds: renderBuilds, shrine: renderShrine, 'overlay-setup': renderOverlay, connections: renderConnections, theme: renderTheme, data: () => {} })[view]();
    renderGreet(); renderFolds();
    const u = applyUroboros(); applyTheme(u.on); maybeWelcome(); renderUpdate();
    document.body.dataset.view = view; renderSpot();
    const mr = st().settings.main.role;
    $('#v-adepts').classList.toggle('sfirst', mr === 's'); document.body.dataset.main = mr || '';
    const qt = quote(); if ($('#headQuip').textContent !== qt) $('#headQuip').textContent = qt;
  }
  const VIEWS = ['log', 'streaks', 'adepts', 'codes', 'queues', 'builds', 'shrine', 'overlay-setup', 'connections', 'theme', 'data'];
  function route() { const h = location.hash.slice(1); view = VIEWS.includes(h) ? h : 'log'; render(); }

  function logResult(v) {
    const c = st().settings.last[role]; if (!CH[c] || CH[c].r !== role) return;
    const mode = st().settings.mode[role], m = { c, a: mode === 'solo' && st().settings.adeptMode };
    if (role === 'k' && mode === 'duo') Object.assign(m, { mode: 'duo', k: v, p: st().settings.duo.name, pc: st().settings.duo.c });
    else if (role === 's' && mode === 'squad') Object.assign(m, { mode: 'squad', n: v, q: st().settings.squad.names });
    else if (role === 'k') m.k = Math.min(4, v); else m.e = !!v;
    api.addMatch(m);
  }

  /* ---------- character button + picker popup ---------- */
  function setChar(btn, id) {
    if (!CH[id]) return;
    const pic = btn.querySelector('.mp'), name = btn.querySelector('b');
    name.textContent = cname(id);
    if (pic.dataset.id !== id) { pic.dataset.id = id; pic.style.backgroundImage = ''; loadPortrait(id, 'sm').then(u => { if (u && pic.dataset.id === id) pic.style.backgroundImage = `url("${u}")`; }); }
  }
  let pickFor = null;
  // opts.only = the ids allowed (2v8 roster); opts.blocked = { id: reason } shown greyed out with the reason on hover
  function openPicker(r, current, title, done, opts) {
    pickFor = { r, current, done, only: (opts && opts.only) || null, blocked: (opts && opts.blocked) || {} };
    $('#pkTitle').textContent = title; $('#pkFind').value = ''; $('#picker').hidden = false;
    renderPicker(); setTimeout(() => $('#pkFind').focus(), 30);
  }
  // the same popup, for perks / items / add-ons: items = [{ id, n, img, kind, o?, ra? }]
  function openList(title, items, current, done, opts) {
    pickFor = { list: items, current, done: id => done(items.find(x => x.id === id)), blocked: (opts && opts.blocked) || {} };
    $('#pkTitle').textContent = title; $('#pkFind').value = ''; $('#picker').hidden = false;
    renderPicker(); setTimeout(() => $('#pkFind').focus(), 30);
  }
  function renderPicker() {
    if (!pickFor) return;
    const q = $('#pkFind').value.trim().toLowerCase();
    if (pickFor.list) {
      const list = pickFor.list.filter(x => !q || (x.n + ' ' + (x.o ? cname(x.o) : '')).toLowerCase().includes(q)).slice(0, 400);
      $('#pkGrid').innerHTML = list.map(x => { const why = pickFor.blocked[x.id]; return `<button type="button" class="mc gi ${x.kind}${x.ra ? ' r-' + x.ra : ''}${pickFor.current === x.id ? ' on' : ''}${why ? ' off' : ''}" data-pk="${esc(x.id)}"${why ? ` aria-disabled="true" data-why="${esc(why)}" title="${esc(why)}"` : ''}><span class="ic" data-ic="${esc(x.kind + ':' + x.id)}"><span class="ph">${esc(x.n.slice(0, 1))}</span></span><b>${esc(x.n)}</b>${x.o ? `<small>${esc(cname(x.o))}</small>` : x.ra && RAR[x.ra] ? `<small>${RAR[x.ra]}</small>` : ''}${why ? '<em>In build</em>' : ''}</button>`; }).join('') || '<p class="hint">No match.</p>';
      const all = list.map(x => ({ key: x.kind + ':' + x.id, img: x.img, name: x.n }));
      (async () => { for (let i = 0; i < all.length; i += 40) { if (!pickFor) return; await setIcons(all.slice(i, i + 40), $('#pkGrid')); } })();
      return;
    }
    const list = ids(pickFor.r).filter(id => (!pickFor.only || pickFor.only.includes(id)) && (!q || (CH[id].name + ' ' + (CH[id].sub || '')).toLowerCase().includes(q)));
    $('#pkGrid').innerHTML = list.map(id => { const th = T.theme(id), why = pickFor.blocked[id]; return `<button type="button" class="mc${pickFor.current === id ? ' on' : ''}${why ? ' off' : ''}" data-pk="${id}"${why ? ` aria-disabled="true" data-why="${esc(why)}" title="${esc(why)}"` : ''} style="--c:${th.a};--c2:${th.b}"><span class="mp" data-pid="${id}"></span><b>${esc(CH[id].name.replace(/^The /, ''))}</b><i></i>${why ? '<em>Taken</em>' : ''}</button>`; }).join('') || '<p class="hint">No match.</p>';
    list.forEach(id => loadPortrait(id, 'sm').then(u => { const el = document.querySelector(`#pkGrid [data-pid="${id}"]`); if (u && el) el.style.backgroundImage = `url("${u}")`; }));
  }
  const closePicker = () => { $('#picker').hidden = true; pickFor = null; };
  $('#pkFind').addEventListener('input', renderPicker);
  $('#pkClose').onclick = closePicker;
  $('#picker').addEventListener('click', e => {
    if (e.target.id === 'picker') return closePicker();
    const b = e.target.closest('[data-pk]'); if (!b || !pickFor) return;
    if (b.classList.contains('off')) { toast(b.dataset.why); return; }
    const done = pickFor.done; closePicker(); done(b.dataset.pk);
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#picker').hidden) closePicker(); if (e.key === 'Enter' && !$('#picker').hidden) { const first = $('#pkGrid [data-pk]:not(.off)'); if (first) first.click(); } });
  const isDuo = () => role === 'k' && st().settings.mode.k === 'duo';
  const sameMsg = () => 'In 2v8 the two killers can\'t be the same.';
  $('#charBtn').onclick = () => {
    if (isDuo()) return openPicker('k', st().settings.last.k, 'Your 2v8 killer', id => setState(s => { s.settings.last.k = id; }), { only: L.DUO_KILLERS, blocked: { [st().settings.duo.c]: `Your partner is playing ${cname(st().settings.duo.c)}. ` + sameMsg(st().settings.duo.c) } });
    openPicker(role, st().settings.last[role], role === 'k' ? 'Pick your killer' : 'Pick your survivor', id => setState(s => { s.settings.last[role] = id; }));
  };
  $('#duoBtn').onclick = () => openPicker('k', st().settings.duo.c, 'Your partner\'s killer', id => setState(s => { s.settings.duo.c = id; }), { only: L.DUO_KILLERS, blocked: { [st().settings.last.k]: `You're playing ${cname(st().settings.last.k)}. ` + sameMsg(st().settings.last.k) } });
  $('#mode').addEventListener('click', e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    setState(s => {
      s.settings.mode[role] = b.dataset.m;
      // 2v8 only has some killers: switch to one that's allowed (and not your partner's)
      if (role === 'k' && b.dataset.m === 'duo' && !L.DUO_KILLERS.includes(s.settings.last.k)) {
        const was = s.settings.last.k; s.settings.last.k = L.DUO_KILLERS.find(k => k !== s.settings.duo.c);
        toast(`${cname(was)} isn't in 2v8. Switched to ${cname(s.settings.last.k)}.`);
      }
    });
  });
  $('#duoName').addEventListener('change', e => setState(s => { s.settings.duo.name = e.target.value; }));
  $('#squadNames').addEventListener('change', e => setState(s => { s.settings.squad.names = e.target.value; }));

  /* ---------- events ---------- */
  let clicks = [];
  $('#mark').onclick = () => {
    const m = $('#mark'); m.classList.remove('flash'); void m.getBoundingClientRect(); m.classList.add('flash'); if (window.uroGlint) window.uroGlint();
    // easter egg: seven quick clicks (each within 0.7 s of the last) = 7 seconds of Uroboros
    const now = Date.now(); clicks = (clicks.length && now - clicks[clicks.length - 1] < 700 ? clicks : []).concat(now);
    if (clicks.length >= 7) { clicks = []; startEgg(); }
  };
  $('#role').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { role = b.dataset.r; mood = null; render(); } });
  $('#res').addEventListener('click', e => { const b = e.target.closest('button'); if (b) logResult(+b.dataset.v); });
  $('#adept').addEventListener('change', e => setState(s => { s.settings.adeptMode = e.target.checked; }));
  $('#undo').onclick = () => api.undo();
  $('#recent').addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (b) api.deleteMatch(+b.dataset.del); });
  addEventListener('keydown', e => {
    const a = document.activeElement;
    if (view !== 'log' || !$('#picker').hidden || e.ctrlKey || e.metaKey || e.altKey || /SELECT|TEXTAREA/.test(a && a.tagName) || (a && a.tagName === 'INPUT' && a.type !== 'checkbox')) return;
    const k = e.key.toLowerCase(), digit = /^(Digit|Numpad)([0-9])$/.exec(e.code || ''), n = digit ? +digit[2] : /^[0-9]$/.test(k) ? +k : -1; // top row or numpad
    const mode = st().settings.mode[role], max = role === 'k' ? (mode === 'duo' ? 8 : 4) : (mode === 'squad' ? 4 : -1);
    if (n >= 0 && n <= max) logResult(n); else if (role === 's' && mode === 'solo' && k === 'e') logResult(1); else if (role === 's' && mode === 'solo' && k === 'd') logResult(0); else if (k === 'u') api.undo();
  });
  $('#adeptFilter').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { adeptFilter = b.dataset.f; render(); } });
  $('#v-adepts').addEventListener('click', e => { const b = e.target.closest('[data-ad]'); if (!b) return; const id = b.dataset.ad; setState(s => { if (s.adepts[id]) delete s.adepts[id]; else s.adepts[id] = true; }); });
  // supply cases: hold-to-search like DBD, then the lid opens
  $('#codeList').addEventListener('click', e => {
    const o = e.target.closest('[data-open]'), c = e.target.closest('[data-copy]'), r = e.target.closest('[data-red]');
    if (o) {
      const code = o.dataset.open;
      if (openCase === code) { openCase = null; render(); return; }
      const card = o.closest('.sc'); if (card.classList.contains('searching')) return;
      card.classList.add('searching');
      setTimeout(() => { openCase = code; render(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 650);
    }
    if (c) api.copyText(c.dataset.copy).then(() => toast('Copied ' + c.dataset.copy));
    if (r) setState(s => { if (s.redeemed[r.dataset.red]) delete s.redeemed[r.dataset.red]; else s.redeemed[r.dataset.red] = true; });
  });
  $('#region').onchange = e => setState(s => { s.settings.region = e.target.value; });
  for (const [id, key] of [['#ovBest', 'best'], ['#ovToday', 'today']]) $(id).onchange = e => setState(s => { s.settings.ov[key] = e.target.checked; });
  $('#ovRole').onchange = e => setState(s => { s.settings.ov.role = e.target.value; });
  $('#ovMode').onchange = e => setState(s => { s.settings.ov.mode = e.target.value; });
  $('#ovCopy').onclick = () => data.overlay && api.copyText(data.overlay).then(() => toast('Copied'));
  // the link starts blurred every time, so it never shows on stream by accident
  $('#ovShow').onclick = () => {
    const show = $('#ovUrl').classList.toggle('masked') === false;
    $('#ovShow').setAttribute('aria-pressed', show); $('#ovShow').title = show ? 'Hide the link' : 'Show the link';
    $('#ovShow span').textContent = show ? 'Hide' : 'Show';
  };
  $('#stProfile').addEventListener('change', e => setState(s => { s.settings.steam.profile = e.target.value.trim(); }));
  $('#stAuto').onchange = e => setState(s => { s.settings.steam.auto = e.target.checked; });
  $('#stSync').onclick = async () => {
    const b = $('#stSync'), v = $('#stProfile').value.trim();
    if (v !== st().settings.steam.profile) await setState(s => { s.settings.steam.profile = v; });
    b.disabled = true; const r = await api.steamSync(); b.disabled = false;
    toast(r && r.ok ? r.toast : (r && r.error) || 'Sync failed');
  };
  $('#stKeySave').onclick = () => { const k = $('#stKey').value.trim(); if (k) { api.setSteamKey(k); $('#stKey').value = ''; } };
  $('#stKeyDel').onclick = () => api.setSteamKey('');
  for (const [id, k] of [['#ntVideo', 'video'], ['#ntLive', 'live'], ['#ntShrine', 'shrine'], ['#ntUpdate', 'update']]) $(id).onchange = e => setState(s => { s.settings.notify[k] = e.target.checked; });
  $('#hkOn').onchange = e => setState(s => { s.settings.hotkeys = e.target.checked; });
  $('#codeAlerts').onchange = e => setState(s => { s.settings.codeAlerts = e.target.checked; });
  $('#usageOn').onchange = e => setState(s => { s.settings.usage = e.target.checked; });
  $('#startupOn').onchange = e => { if (api.setStartup) api.setStartup(e.target.checked); };
  $('#trayOn').onchange = e => setState(s => { s.settings.tray = e.target.checked; });
  $('#updBtn').onclick = () => api.installUpdate && api.installUpdate();
  $('#kWin').onchange = e => setState(s => { s.settings.killerWin = +e.target.value; });
  $('#dWin').onchange = e => setState(s => { s.settings.duoWin = +e.target.value; });
  $('#sqWin').onchange = e => setState(s => { s.settings.squadWin = +e.target.value; });
  $('#bkNow').onclick = () => api.backupNow();
  $('#bkOpen').onclick = () => api.openBackups();
  $('#bkRestore').onclick = () => api.restoreBackup();
  const arm = (btn, label, go) => { let armed = false; btn.onclick = () => { if (!armed) { armed = true; btn.textContent = 'Tap again to confirm'; setTimeout(() => { armed = false; btn.textContent = label; }, 4000); return; } armed = false; btn.textContent = label; go(); }; };
  arm($('#delLogs'), 'Delete logs', () => { mood = null; api.deleteLogs(); });
  let wipeArm = false;
  $('#wipe').onclick = () => {
    if (!wipeArm) { wipeArm = true; $('#wipe').textContent = 'Tap again to confirm'; setTimeout(() => { wipeArm = false; $('#wipe').textContent = 'Delete all data'; }, 4000); return; }
    wipeArm = false; $('#wipe').textContent = 'Delete all data'; mood = null; api.wipe();
  };
  addEventListener('hashchange', route);

  api.onData((d, meta) => {
    const logged = meta && meta.toast && /^(Win|Loss|Adept)/.test(meta.toast) && d.matches.length;
    if (logged) mood = L.win(d.matches[d.matches.length - 1], d.state) ? 'win' : 'loss';
    if (data && data.feeds && d.feeds && !(d.feeds.codes.list || []).length && (data.feeds.codes.list || []).length) d.feeds.codes = { ...data.feeds.codes, error: d.feeds.codes.error };
    data = d; render();
    if (logged) flashQuote(mood === 'win' ? 'hit' : 'miss');
    if (meta && meta.toast) toast(meta.toast);
    const g = $('#gauge');
    if (meta && meta.milestone) { g.classList.remove('dodge'); void g.getBoundingClientRect(); g.classList.add('dodge'); if (window.uroGlint) window.uroGlint(); }
    else if (meta && meta.toast) { g.classList.remove('bump'); void g.getBoundingClientRect(); g.classList.add('bump'); }
  });
  api.get().then(d => { data = d; if (d.state.settings.main.role) role = d.state.settings.main.role; route(); });
})();
