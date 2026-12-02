/* Uro app window. Talks to the main process through window.uro (see preload.js).
   Opened in a normal browser (no window.uro), it runs on an in-memory preview API. */
(function () {
  const $ = s => document.querySelector(s);
  const R = window.UroRoster, L = window.UroLogic, T = window.UroThemes, esc = L.esc, CH = R.CH, ROLE = R.ROLE, ids = R.ids, cname = R.cname;

  // macOS: the hotkeys are Cmd+Option, so label them that way
  if (/Mac/.test(navigator.platform || navigator.userAgent)) document.querySelectorAll('.hk kbd').forEach(k => { k.textContent = k.textContent.replace('Ctrl Alt', '⌘ ⌥'); });

  /* ---------- preview API (browser only) ---------- */
  function previewApi() {
    const seed = window.__uroPreviewSeed; // the website's live demo passes sample data in
    const d = seed ? { matches: (seed.matches || []).map(L.cleanMatch).filter(Boolean), state: L.normState(seed.state) } : { matches: [], state: L.normState({}) }; const ls = [];
    const pf = window.__uroPreviewFeeds || { codes: { list: [], t: 0, error: null }, queues: { data: null, t: 0, error: null } };
    const feeds = { ...pf, sources: { codes: { name: 'DBD Coupons', url: 'https://www.dbdcoupons.com/' }, queues: { name: 'Dead by Queue', url: 'https://www.deadbyqueue.com/' } } };
    const out = () => ({ matches: d.matches, state: d.state, feeds, hasKey: false, overlay: null, watching: false, hotkeyErrors: [], pendingShot: null, preview: true, update: window.__uroPreviewUpdate || null });
    const emit = meta => ls.forEach(f => f(out(), meta || null));
    const ok = v => Promise.resolve(v || { ok: true });
    return {
      get: () => ok(out()),
      addMatch: m => { const r = L.applyAdd(d, m); if (r) emit({ toast: r.toast, milestone: r.milestone }); return ok(); },
      deleteMatch: t => { d.matches = d.matches.filter(m => m.t !== t); emit(); return ok(); },
      undo: () => { d.matches.pop(); emit(); return ok(); },
      setState: s => { d.state = L.normState(s); emit(); return ok(); },
      setSteamKey: () => ok(), steamSync: () => ok({ ok: false, error: 'Desktop app only.' }), pickFolder: () => ok({ ok: false }),
      dismissShot: () => ok(), copyText: s => navigator.clipboard.writeText(s).then(() => ({ ok: true }), () => ({ ok: false })),
      openExternal: u => { window.open(u); return ok(); }, showDataFile: () => ok(), refreshFeeds: () => ok(), portrait: id => ok((window.__uroPreviewPortraits || {})[id] || null),
      importData: x => { if (!x || !Array.isArray(x.matches)) return ok({ ok: false, error: 'Not an Uro backup.' }); d.matches = x.matches.map(L.cleanMatch).filter(Boolean); d.state = L.normState(x.state); emit({ toast: 'Restored' }); return ok(); },
      wipe: () => { d.matches = []; d.state = L.normState({}); emit({ toast: 'Cleared' }); return ok(); },
      onData: f => ls.push(f), onShot: () => {}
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
    const rm = data.matches.filter(m => m.r === role), n = L.run(rm, st()).cur, u = L.uroboros(data, role);
    if (mood === 'loss') { let k = 0; for (let i = rm.length - 1; i >= 0 && !L.win(rm[i], st()); i--) k++; return LOSS[Math.max(0, k - 1) % LOSS.length]; }
    if (u.on) return URO[(u.streak + rm.length) % URO.length];
    const set = n >= 10 ? Q.god : n >= 5 ? Q.hot : n > 0 ? Q.low : Q.zero;
    return set[(n + rm.length) % set.length];
  }
  function flashQuote(kind) {
    const q = $('#quote'); q.classList.remove('hit', 'miss'); void q.getBoundingClientRect(); q.classList.add(kind);
  }
  function applyUroboros() {
    const u = data ? L.uroboros(data, role) : { on: false, level: 0, streak: 0 };
    document.body.classList.toggle('uro', u.on);
    document.body.style.setProperty('--lv', u.level.toFixed(2));
    window.uroLevel = u.level;
    return u;
  }

  /* ---------- theme: the player's main, or Wesker by default (and as an easter egg) ---------- */
  let weskerEgg = false, themeId = '';
  const pal = () => T.active(st().settings, { wesker: weskerEgg });
  function applyTheme(uro) {
    const p = pal(), m = st().settings.main, root = document.documentElement.style, b = document.body.classList;
    const id = p.wesker ? 'wesker' : p.id;
    if (id !== themeId) {
      themeId = id;
      for (const [k, v] of [['--red', p.a], ['--red2', p.a2], ['--gold', p.b], ['--gold2', p.b2], ['--on-red', p.on], ['--acc-deep', p.aDeep], ['--acc-dark', p.aDark]]) p.wesker ? root.removeProperty(k) : root.setProperty(k, v);
      b.toggle('themed', !p.wesker); b.toggle('t-k', !p.wesker && p.role === 'k'); b.toggle('t-s', !p.wesker && p.role === 's');
      window.uroTheme = { rgb: p.a.slice(1).match(/../g).map(h => parseInt(h, 16)), role: p.wesker ? null : p.role };
    }
    // the menu shows your main; Wesker's quotes come back in the default look and in Uroboros mode
    const showMain = !p.wesker && !uro;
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
    return api.portrait(id, size).then(u => { if (typeof u === 'string' && u.startsWith('data:image/')) { c[id] = u; return u; } return null; }, () => null);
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

  /* ---------- log ---------- */
  function renderLog() {
    document.querySelectorAll('#role button').forEach(b => b.setAttribute('aria-pressed', b.dataset.r === role));
    const sel = $('#char'), want = st().settings.last[role];
    sel.innerHTML = ids(role).map(id => `<option value="${id}">${esc(CH[id].name)}</option>`).join('');
    sel.value = CH[want] && CH[want].r === role ? want : ids(role)[0];
    $('#adept').checked = st().settings.adeptMode;
    $('#hkOn').checked = st().settings.hotkeys;
    $('#hkErr').textContent = data.hotkeyErrors && data.hotkeyErrors.length ? 'In use by another app: ' + data.hotkeyErrors.join(', ') : '';
    const kw = st().settings.killerWin;
    if (role === 'k') { $('#res').className = 'res'; $('#res').innerHTML = [0, 1, 2, 3, 4].map(k => `<button type="button" data-v="${k}" class="${k >= kw ? 'win' : ''}">${k}K</button>`).join(''); }
    else { $('#res').className = 'res s'; $('#res').innerHTML = '<button type="button" data-v="1" class="win">Escaped</button><button type="button" data-v="0">Died</button>'; }
    const ms = data.matches, rm = ms.filter(m => m.r === role), r = L.run(rm, st()), c = sel.value, cr = L.run(rm.filter(m => m.c === c), st());
    const today = rm.filter(m => L.sameDay(m.t, Date.now())), tw = today.filter(win).length;
    const uro = L.uroboros(data, role).on, gp = uro ? null : pal(), gk = role + ':' + r.cur + ':' + (uro ? 'uro' : gp.wesker ? 'w' : gp.id);
    if (gk !== gaugeKey) { // only redraw when the streak or colours change, so the liquid keeps flowing
      const prev = gaugeKey && gaugeKey.split(':')[0] === role ? +gaugeKey.split(':')[1] : r.cur;
      $('#gauge').innerHTML = L.gaugeSVG(r.cur, 'main', { prev, see: true, pal: gp }); gaugeKey = gk;
    }
    showPortrait(c);
    renderSuggest();
    $('#gauge').setAttribute('aria-label', ROLE[role] + ' win streak ' + r.cur);
    $('#stats').innerHTML = `<div><b>${r.best}</b><span>Best</span></div><div><b>${tw}–${today.length - tw}</b><span>Today</span></div><div><b>${cr.cur}</b><span>${esc(cname(c).replace(/^The /, ''))}</span></div>`;
    const rec = ms.slice(-8).reverse();
    $('#recent').innerHTML = rec.length ? rec.map(m => `<li><span class="pill${win(m) ? ' w' : ''}">${m.r === 'k' ? (+m.k) + 'K' : m.e ? 'ESC' : 'DEAD'}</span><span>${esc(cname(m.c))}${m.a ? ' · adept' : ''}</span><time>${new Date(m.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time><button class="x" type="button" data-del="${m.t}" aria-label="Delete">×</button></li>`).join('')
      : '<li class="empty">No trials yet.</li>';
    const sh = data.pendingShot;
    $('#shot').hidden = !sh;
    if (sh) $('#shot').innerHTML = `<img alt="" src="${esc(fileUrl(sh.path))}"><div class="row between"><span>Scoreboard captured</span><button class="btn ghost" type="button" id="shotX">Dismiss</button></div>`;
  }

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
    $('#queuesCredit').innerHTML = credit(f, data.feeds.sources.queues);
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

  /* ---------- For you ---------- */
  function renderSuggest() {
    const list = L.suggest(data, data.feeds), box = $('#forYou');
    box.hidden = !list.length;
    $('#suggest').innerHTML = list.map((x, i) => `<li><button type="button" data-sg="${i}"><b>${esc(x.text)}</b><span>${esc(x.sub || '')}</span></button></li>`).join('');
    box._list = list;
  }
  $('#suggest').addEventListener('click', e => {
    const b = e.target.closest('[data-sg]'); if (!b) return; const x = $('#forYou')._list[+b.dataset.sg]; if (!x) return;
    if (x.char) { role = CH[x.char].r; setState(s => { s.settings.last[role] = x.char; if (x.adept) s.settings.adeptMode = true; }); if (x.adept) toast('Adept on for ' + cname(x.char)); }
    if (x.go === 'adepts') adeptFilter = 'left';
    if (x.go && x.go !== view) location.hash = '#' + x.go;
  });

  /* ---------- Theme tab: pick a main ---------- */
  let gridRole = null;
  function renderTheme() {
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
  $('#mainRoleSeg').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const r = b.dataset.m || null;
    gridRole = r;
    if (!r) { weskerEgg = false; setState(s => { s.settings.main = { role: null, id: null }; s.settings.asked = true; }); toast('Default Wesker look'); return; }
    setState(s => { if (s.settings.main.role !== r) s.settings.main = { role: r, id: null }; s.settings.asked = true; });
  });
  $('#mainFind').addEventListener('input', () => renderTheme());
  $('#mainGrid').addEventListener('click', e => {
    const b = e.target.closest('[data-main]'); if (!b) return; const id = b.dataset.main, r = CH[id].r;
    weskerEgg = false; role = r;
    setState(s => { s.settings.main = { role: r, id }; s.settings.last[r] = id; s.settings.asked = true; if (s.settings.ov.role !== 'auto') s.settings.ov.role = r; });
    toast(id === 'k28' ? 'The Mastermind. Of course.' : 'Uro is now themed after ' + cname(id));
    if (window.uroGlint) window.uroGlint();
  });

  /* ---------- first launch: who do you main? ---------- */
  function maybeWelcome() {
    const s = st().settings; $('#welcome').hidden = s.asked || !!s.main.role;
  }
  $('#welcome').addEventListener('click', e => {
    const b = e.target.closest('[data-w]'); if (!b) return; const r = b.dataset.w || null;
    $('#welcome').hidden = true; gridRole = r;
    setState(s => { s.settings.asked = true; if (r) s.settings.main = { role: r, id: null }; });
    if (r) location.hash = '#theme';
  });

  /* ---------- update bar ---------- */
  function renderUpdate() {
    const x = data.update, bar = $('#update');
    $('#appVer').textContent = data.version ? 'Uro v' + data.version : '';
    bar.hidden = !x || !x.state;
    if (!x || !x.state) return;
    const btn = $('#updBtn');
    if (x.state === 'downloading') { $('#updText').textContent = `Downloading Uro ${x.version || ''}… ${x.pct || 0}%`; btn.hidden = true; }
    else if (x.state === 'ready') { $('#updText').textContent = `Uro ${x.version} is ready.`; btn.hidden = false; btn.textContent = 'Restart to update'; }
    else { $('#updText').textContent = `Uro ${x.version} is out.`; btn.hidden = false; btn.textContent = 'Download'; }
  }

  /* ---------- overlay, connections ---------- */
  function renderOverlay() {
    const o = st().settings.ov;
    const v = L.overlayModel(data), u = L.uroboros(data, v.o.role === 'auto' ? null : v.o.role), pid = u.on ? 'k28' : v.c;
    const html = L.overlayHTML(data, 'prev', null, { portrait: id => pcache.lg[id] || null });
    if ($('#ovPreview').dataset.html !== html) { $('#ovPreview').dataset.html = html; $('#ovPreview').innerHTML = html; }
    if (!pcache.lg[pid]) loadPortrait(pid, 'lg').then(x => { if (x && view === 'overlay-setup') render(); });
    $('#ovRole').value = o.role; $('#ovBest').checked = o.best; $('#ovToday').checked = o.today;
    $('#ovUrl').textContent = data.overlay || (data.preview ? 'Desktop app only' : 'Restart Uro');
    $('#ovCopy').disabled = !data.overlay;
  }
  function renderConnections() {
    const s = st().settings, info = st().steamInfo;
    if (document.activeElement !== $('#stProfile')) $('#stProfile').value = s.steam.profile;
    $('#stAuto').checked = s.steam.auto;
    $('#stInfo').textContent = !info ? '' : info.error ? info.error : `${info.unlocked}/${info.total} adepts · ${ago(info.t)}`;
    $('#stKeyState').textContent = data.hasKey ? 'Saved' : '';
    $('#shDir').textContent = s.shotDir || 'No folder';
    $('#shWatch').checked = s.watch; $('#shWatch').disabled = !s.shotDir;
    $('#codeAlerts').checked = s.codeAlerts;
    $('#usageOn').checked = s.usage; $('#usageCard').hidden = !data.usageOn;
  }

  function render() {
    if (!data) return;
    document.querySelectorAll('main>section').forEach(s => { s.hidden = s.id !== 'v-' + view; });
    document.querySelectorAll('#nav a').forEach(a => a.getAttribute('href') === '#' + view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    $('#kWin').value = String(st().settings.killerWin);
    renderCodeBadge();
    ({ log: renderLog, adepts: renderAdepts, codes: renderCodes, queues: renderQueues, 'overlay-setup': renderOverlay, connections: renderConnections, theme: renderTheme, data: () => {} })[view]();
    const u = applyUroboros(); applyTheme(u.on); maybeWelcome(); renderUpdate();
    const mr = st().settings.main.role;
    $('#v-adepts').classList.toggle('sfirst', mr === 's'); document.body.dataset.main = mr || '';
    const qt = quote(); if ($('#headQuip').textContent !== qt) $('#headQuip').textContent = qt;
  }
  const VIEWS = ['log', 'adepts', 'codes', 'queues', 'overlay-setup', 'connections', 'theme', 'data'];
  function route() { const h = location.hash.slice(1); view = VIEWS.includes(h) ? h : 'log'; render(); }

  function logResult(v) {
    const c = $('#char').value; if (!CH[c]) return;
    const m = { c, a: st().settings.adeptMode }; if (role === 'k') m.k = v; else m.e = !!v;
    api.addMatch(m);
  }

  /* ---------- events ---------- */
  let clicks = [];
  $('#mark').onclick = () => {
    const m = $('#mark'); m.classList.remove('flash'); void m.getBoundingClientRect(); m.classList.add('flash'); if (window.uroGlint) window.uroGlint();
    // easter egg: three quick clicks on the sunglasses swaps your theme for the Wesker look (and back)
    const now = Date.now(); clicks = clicks.filter(t => now - t < 900).concat(now);
    if (clicks.length >= 3 && st().settings.main.id && !T.theme(st().settings.main.id).wesker) {
      clicks = []; weskerEgg = !weskerEgg; gaugeKey = ''; render();
      toast(weskerEgg ? 'Complete global saturation.' : 'Back to ' + cname(st().settings.main.id));
    }
  };
  $('#role').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { role = b.dataset.r; mood = null; render(); } });
  $('#char').addEventListener('change', e => setState(s => { s.settings.last[role] = e.target.value; }));
  $('#res').addEventListener('click', e => { const b = e.target.closest('button'); if (b) logResult(+b.dataset.v); });
  $('#adept').addEventListener('change', e => setState(s => { s.settings.adeptMode = e.target.checked; }));
  $('#undo').onclick = () => api.undo();
  $('#recent').addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (b) api.deleteMatch(+b.dataset.del); });
  $('#shot').addEventListener('click', e => { if (e.target.id === 'shotX') api.dismissShot(); });
  addEventListener('keydown', e => {
    const a = document.activeElement;
    if (view !== 'log' || e.ctrlKey || e.metaKey || e.altKey || /SELECT|TEXTAREA/.test(a && a.tagName) || (a && a.tagName === 'INPUT' && a.type !== 'checkbox')) return;
    const k = e.key.toLowerCase();
    if (role === 'k' && /^[0-4]$/.test(k)) logResult(+k); else if (role === 's' && k === 'e') logResult(1); else if (role === 's' && k === 'd') logResult(0); else if (k === 'u') api.undo();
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
  $('#ovCopy').onclick = () => data.overlay && api.copyText(data.overlay).then(() => toast('Copied'));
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
  $('#shPick').onclick = () => api.pickFolder();
  $('#shWatch').onchange = e => setState(s => { s.settings.watch = e.target.checked; });
  $('#hkOn').onchange = e => setState(s => { s.settings.hotkeys = e.target.checked; });
  $('#codeAlerts').onchange = e => setState(s => { s.settings.codeAlerts = e.target.checked; });
  $('#usageOn').onchange = e => setState(s => { s.settings.usage = e.target.checked; });
  $('#updBtn').onclick = () => api.installUpdate && api.installUpdate();
  $('#kWin').onchange = e => setState(s => { s.settings.killerWin = +e.target.value; });
  $('#exp').onclick = () => { const txt = JSON.stringify({ app: 'uro', version: 1, matches: data.matches, state: st() }); api.copyText(txt).then(r => { $('#expMsg').textContent = r && r.ok !== false ? 'Copied.' : ''; if (r && r.ok === false) $('#impText').value = txt; }); };
  $('#showFile').onclick = () => api.showDataFile();
  $('#imp').onclick = () => { let d; try { d = JSON.parse($('#impText').value); } catch (_) { return toast('Not an Uro backup'); } api.importData(d).then(r => { if (r && r.ok === false) toast(r.error); else $('#impText').value = ''; }); };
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
  api.onShot(() => { if (view !== 'log') location.hash = '#log'; });
  api.get().then(d => { data = d; if (d.state.settings.main.role) role = d.state.settings.main.role; route(); });
})();
