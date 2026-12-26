/* Uro shared logic: streaks, challenges, adding matches and the HUD gauge.
   Used by the main process, the app window, the OBS overlay and the tests. */
(function (root) {
  const R = (typeof module === 'object' && module.exports) ? require('./roster.js') : root.UroRoster;
  const T = (typeof module === 'object' && module.exports) ? require('./themes.js') : root.UroThemes;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function DEF() {
    return {
      settings: {
        killerWin: 3, last: { k: 'k0', s: 's0' }, adeptMode: false,
        ov: { role: 'auto', best: true, today: true, chal: true },
        hotkeys: true,
        steam: { profile: '', auto: true },
        region: 'eu-central-1', codeAlerts: true, usage: true, tray: true,
        main: { role: null, id: null }, asked: false,
        // modes: killer 'solo' | 'duo' (2v8 with a partner), survivor 'solo' | 'squad' (whole team escape)
        mode: { k: 'solo', s: 'solo' }, duoWin: 6, squadWin: 3,
        duo: { name: '', c: 'k1' }, squad: { names: '' },
        name: '', nameAsked: false,
        notify: { video: true, live: true, shrine: true, update: true }, collapsed: {},
        custom: { on: false, a: '#d71a2e', b: '#c9a24a', bg: 'k', font: 'tw', cursor: 'w' },
        skSort: 'cur', hideSug: {}, spotify: false, spotifyAsked: false, spotLyrics: false, spotW: 0, spotH: 0, spotText: 100, spotPlace: 'side', bgMove: true,
        pop: { on: 'yt', name: '', line: 'Enjoying the stream?', yt: 'Subscribe', tw: 'Follow', anim: 'slide', every: 10, stay: 8, mine: false, now: 0 } // the subscribe / follow animation for OBS
      },
      adepts: {}, challenges: [], active: null, build: null, steamInfo: null, redeemed: {}, imported: {}
    };
  }
  const obj = v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};

  function normState(s) {
    const d = DEF(); s = obj(s);
    const st = obj(s.settings);
    const o = { ...d, ...s };
    o.settings = { ...d.settings, ...st, last: { ...d.settings.last, ...obj(st.last) }, ov: { ...d.settings.ov, ...obj(st.ov) }, steam: { ...d.settings.steam, ...obj(st.steam) } };
    o.settings.killerWin = [2, 3, 4].includes(+o.settings.killerWin) ? +o.settings.killerWin : 3;
    for (const r of ['k', 's']) if (!R.CH[o.settings.last[r]] || R.CH[o.settings.last[r]].r !== r) o.settings.last[r] = r + '0';
    if (!['auto', 'k', 's'].includes(o.settings.ov.role)) o.settings.ov.role = 'auto';
    for (const k of ['best', 'today', 'chal']) o.settings.ov[k] = !!o.settings.ov[k];
    for (const k of ['adeptMode', 'hotkeys']) o.settings[k] = !!o.settings[k];
    delete o.settings.watch; delete o.settings.shotDir; // screenshot capture was removed in 0.10
    o.settings.steam = { profile: String(o.settings.steam.profile || '').slice(0, 200), auto: !!o.settings.steam.auto };
    o.adepts = {}; for (const [k, v] of Object.entries(obj(s.adepts))) if (R.CH[k] && v === true) o.adepts[k] = true;
    o.challenges = (Array.isArray(s.challenges) ? s.challenges : []).filter(c => c && typeof c.id === 'string' && ['goal', 'streak', 'ironman', 'adepts', 'list'].includes(c.type) && (c.role === 'k' || c.role === 's')).slice(0, 100).map(c => isGoal(c) ? cleanGoal(c) : c);
    if (!o.challenges.some(c => isGoal(c) && c.id === o.active)) o.active = null; // the one on the OBS challenge overlay
    o.build = cleanBuild(s.build);
    o.settings.region = /^[a-z]{2}-[a-z]+-\d$/.test(String(o.settings.region)) ? o.settings.region : 'eu-central-1';
    o.settings.codeAlerts = o.settings.codeAlerts !== false;
    o.settings.tray = o.settings.tray !== false; // closing the window keeps Uro running in the tray
    o.settings.startupAsked = !!o.settings.startupAsked; // the first start set start-with-the-computer once
    o.settings.usage = o.settings.usage !== false;
    o.redeemed = {}; for (const [k, v] of Object.entries(obj(s.redeemed))) if (/^[A-Za-z0-9_-]{2,40}$/.test(k) && v === true) o.redeemed[k] = true;
    const mn = obj(o.settings.main);
    o.settings.main = (mn.role === 'k' || mn.role === 's') ? { role: mn.role, id: R.CH[mn.id] && R.CH[mn.id].r === mn.role ? mn.id : null } : { role: null, id: null };
    o.settings.asked = !!o.settings.asked;
    const md = obj(st.mode);
    o.settings.mode = { k: md.k === 'duo' ? 'duo' : 'solo', s: md.s === 'squad' ? 'squad' : 'solo' };
    if (o.settings.mode.k === 'duo' && !DUO_KILLERS.includes(o.settings.last.k)) o.settings.mode.k = 'solo'; // a killer that isn't in 2v8 can't be on the 2v8 tab
    o.settings.duoWin = Math.max(1, Math.min(8, Math.round(+o.settings.duoWin) || 6));
    o.settings.squadWin = Math.max(1, Math.min(4, Math.round(+o.settings.squadWin) || 3)); // like a 3K / 4K: 3 or 4 of the squad out is a win
    if (!st.rulesV) { o.settings.squadWin = 3; } o.settings.rulesV = 1; // 0.9 saved "all 4" by default; 0.10 makes 3+ the rule once
    const du = obj(st.duo);
    o.settings.duo = { name: String(du.name || '').slice(0, 30), c: DUO_KILLERS.includes(du.c) ? du.c : 'k1' };
    if (o.settings.duo.c === o.settings.last.k) o.settings.duo.c = DUO_KILLERS.find(k => k !== o.settings.last.k); // never the same killer twice
    o.settings.squad = { names: String(obj(st.squad).names || '').slice(0, 90) };
    o.settings.name = String(o.settings.name || '').replace(/[<>]/g, '').trim().slice(0, 24);
    o.settings.nameAsked = !!o.settings.nameAsked;
    const nt = obj(st.notify);
    o.settings.notify = { video: nt.video !== false, live: nt.live !== false, shrine: nt.shrine !== false && st.shrineAlerts !== false, update: nt.update !== false };
    delete o.settings.shrineAlerts; // moved into notify.shrine in 0.10
    const cu = obj(st.custom), hex = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d;
    o.settings.custom = { on: !!cu.on, a: hex(cu.a, '#d71a2e'), b: hex(cu.b, '#c9a24a'), bg: cu.bg === 's' ? 's' : 'k', font: cu.font === 'dbd' ? 'dbd' : 'tw', cursor: ['k', 's'].includes(cu.cursor) ? cu.cursor : 'w' };
    o.settings.collapsed = {}; for (const [k, v] of Object.entries(obj(st.collapsed))) if (/^[a-z]{2,12}$/.test(k) && v === true) o.settings.collapsed[k] = true;
    if (!['auto', 'solo', 'duo', 'squad'].includes(o.settings.ov.mode)) o.settings.ov.mode = 'auto';
    o.settings.skSort = ['cur', 'best', 'trials', 'name'].includes(st.skSort) ? st.skSort : 'cur'; // Streaks tab sort
    o.settings.spotify = st.spotify === true; o.settings.spotifyAsked = st.spotifyAsked === true; // Spotify panel on the Log page
    o.settings.spotLyrics = st.spotLyrics === true; // lyrics: the one part of the panel that goes online, so it's asked for on its own
    const px = (v, lo, hi) => Number.isFinite(v) && v > 0 ? Math.min(hi, Math.max(lo, Math.round(v))) : 0;
    o.settings.spotW = px(st.spotW, 220, 720); o.settings.spotH = px(st.spotH, 110, 900); // the size you dragged it to (0 = normal)
    o.settings.spotText = Number.isFinite(st.spotText) ? Math.min(220, Math.max(70, Math.round(st.spotText))) : 100; // lyrics text size, percent
    o.settings.spotPlace = st.spotPlace === 'bar' ? 'bar' : 'side'; // wide windows: a column on the right, or the slim bar at the bottom
    o.settings.bgMove = st.bgMove !== false; // the moving background
    o.settings.pop = cleanPop(st.pop, d.settings.pop);
    o.settings.hideSug = {}; for (const [k, v] of Object.entries(obj(st.hideSug))) if (SUG_KEYS.includes(k) && v === true) o.settings.hideSug[k] = true; // hidden "For you" tips
    o.steamInfo = s.steamInfo && typeof s.steamInfo === 'object' ? s.steamInfo : null;
    // streaks people bring in from before Uro: per character, their record and the streak they're on (counted on from t)
    o.imported = {};
    for (const [id, v] of Object.entries(obj(s.imported))) {
      if (!R.CH[id] || !v || typeof v !== 'object') continue;
      const cur = Math.max(0, Math.min(99999, Math.round(+v.cur || 0))), best = Math.max(cur, Math.min(99999, Math.round(+v.best || 0)));
      if (cur || best) o.imported[id] = { cur, best, t: Number.isFinite(+v.t) ? +v.t : 0 };
    }
    return o;
  }

  function cleanMatch(m) {
    if (!m || !R.CH[m.c] || !Number.isFinite(+m.t)) return null;
    const r = R.CH[m.c].r;
    const c = { t: +m.t, r, c: String(m.c), a: !!m.a };
    if (r === 'k' && m.mode === 'duo') { // 2v8: kills out of 8, the partner's name and killer
      c.mode = 'duo'; c.a = false; c.k = Math.max(0, Math.min(8, Math.round(+m.k || 0)));
      c.p = String(m.p || '').replace(/[<>]/g, '').slice(0, 30); if (R.CH[m.pc] && R.CH[m.pc].r === 'k') c.pc = m.pc;
    } else if (r === 's' && m.mode === 'squad') { // squad: how many of the 4 escaped
      c.mode = 'squad'; c.a = false; c.n = Math.max(0, Math.min(4, Math.round(+m.n || 0))); c.e = c.n > 0;
      c.q = String(m.q || '').replace(/[<>]/g, '').slice(0, 90);
    } else if (r === 'k') c.k = Math.max(0, Math.min(4, Math.round(+m.k || 0))); else c.e = !!m.e;
    return c;
  }

  const modeOf = m => m.mode || 'solo';
  const win = (m, st) => m.mode === 'duo' ? +m.k >= +st.settings.duoWin : m.mode === 'squad' ? +m.n >= +st.settings.squadWin : m.r === 'k' ? (+m.k >= +st.settings.killerWin) : !!m.e;
  /* The logs sorted into piles once, so a screen full of streaks doesn't go through every trial again and again:
     per role, per role and mode, and per character (solo). Remembered per list until something is added or removed. */
  const piles = new WeakMap(), NONE = [];
  function pile(ms, key) {
    const last = ms.length ? ms[ms.length - 1].t : 0;
    let p = piles.get(ms);
    if (!p || p.n !== ms.length || p.last !== last) {
      p = { n: ms.length, last, by: new Map() };
      const put = (k, m) => { const l = p.by.get(k); if (l) l.push(m); else p.by.set(k, [m]); };
      for (const m of ms) { put(m.r, m); put(m.r + ' ' + modeOf(m), m); if (!m.mode) put(m.c, m); }
      piles.set(ms, p);
    }
    return p.by.get(key) || NONE;
  }
  const played = (ms, r) => pile(ms, r);
  // one streak per role and mode: solo killer, 2v8 duo, solo survivor, squad
  const stream = (ms, r, mode) => pile(ms, r + ' ' + (mode || 'solo'));
  function run(list, st) { let cur = 0, best = 0; for (const m of list) { if (win(m, st)) { cur++; best = Math.max(best, cur); } else cur = 0; } return { cur, best }; }
  /* One character's streak (solo trials only), including a streak brought in from before Uro:
     the imported current streak keeps growing with every win logged after it was entered, until a loss. */
  function charStreak(data, id) {
    const st = data.state, imp = st.imported[id], all = pile(data.matches, id);
    const wins = all.filter(m => win(m, st)).length, r = run(all, st);
    if (!imp) return { cur: r.cur, best: r.best, trials: all.length, wins, imported: null };
    const after = all.filter(m => m.t >= imp.t), ra = run(after, st), unbroken = ra.cur === after.length;
    const cur = unbroken ? imp.cur + after.length : ra.cur;
    let lead = 0; for (const m of after) { if (win(m, st)) lead++; else break; }
    return { cur, best: Math.max(imp.best, imp.cur + lead, r.best, cur), trials: all.length, wins, imported: imp };
  }
  /* Squads: each group of teammates keeps its own streak. Same names in any order or case are the same squad;
     no names at all is its own group (randoms). */
  const squadNames = q => { const seen = new Set(), out = []; for (const n of String(q || '').split(/[,;/&+]|\band\b/i).map(x => x.trim()).filter(Boolean)) { const k = n.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(n); } } return out; };
  const squadKey = q => squadNames(q).map(n => n.toLowerCase()).sort().join(', ');
  const squadOf = (ms, q) => { const k = squadKey(q); return stream(ms, 's', 'squad').filter(m => squadKey(m.q) === k); };
  function squads(data) {
    const st = data.state, by = new Map();
    for (const m of stream(data.matches, 's', 'squad')) { const k = squadKey(m.q); if (!by.has(k)) by.set(k, []); by.get(k).push(m); }
    return [...by].map(([key, list]) => { const last = list[list.length - 1], r = run(list, st), names = squadNames(last.q);
      return { key, q: last.q || '', label: names.length ? names.join(', ') : 'Randoms (no names)', trials: list.length, wins: list.filter(m => win(m, st)).length, cur: r.cur, best: r.best, last: last.t }; });
  }
  const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
  // today's trials of a list (oldest first), looking back from the newest only as far as needed
  function today(list, now) {
    const d = new Date(now || Date.now()), from = d.setHours(0, 0, 0, 0), to = d.setDate(d.getDate() + 1);
    let i = list.length; while (i && list[i - 1].t >= from) i--;
    return list.slice(i).filter(m => m.t < to);
  }
  const sorted = ms => ms.slice().sort((a, b) => a.t - b.t);

  function applyAdd(data, input, now) {
    const m = cleanMatch({ ...input, t: now || Date.now() });
    if (!m) return null;
    data.matches.push(m);
    data.matches.sort((a, b) => a.t - b.t);
    const st = data.state; let adept = false;
    if (m.a && !m.mode && !st.adepts[m.c] && (m.r === 's' ? m.e : m.k === 4)) { st.adepts[m.c] = true; adept = true; }
    const goal = m.mode ? null : st.challenges.find(c => isGoal(c) && c.role === m.r && goalProgress(c, data).done === m.t); // this trial finished it
    const s = m.mode === 'squad' ? run(squadOf(data.matches, m.q), st) : m.mode ? run(stream(data.matches, m.r, modeOf(m)), st) : charStreak(data, m.c), w = win(m, st);
    const res = m.mode === 'duo' ? `2v8 ${m.k}/8 kills${m.p ? ' with ' + m.p : ''}` : m.mode === 'squad' ? `squad ${m.n}/4 escaped${squadNames(m.q).length ? ' with ' + squadNames(m.q).join(', ') : ''}` : m.r === 'k' ? m.k + 'K' : (m.e ? 'Escaped' : 'Died');
    return {
      m, adept, streak: s.cur, milestone: w && s.cur > 0 && s.cur % 5 === 0,
      goal: goal || null,
      toast: goal ? `${w ? 'Win' : 'Loss'} · Challenge complete: ${goalName(goal)}` : adept ? `Adept ${R.cname(m.c)} secured. Complete global saturation.` : `${w ? 'Win' : 'Loss'} · ${res} as ${R.cname(m.c)} · ${m.mode === 'duo' ? 'duo ' : m.mode === 'squad' ? 'squad ' : ''}streak ${s.cur}`
    };
  }

  /* ---------- challenges (Streaks tab) ----------
     { id, type: 'goal', role, name, goal: 'each' (win once with every character in chars) | 'wins' (target wins with any of them),
       chars, target, win (killers: kills that count as a win), reset (a loss starts it over), since (trials from then on count) }.
     Nothing is stored about how far you are: it's worked out from the logs, so undo and delete just work. */
  function cleanGoal(c) {
    const role = c.role === 's' ? 's' : 'k', all = R.ids(role), chars = [...new Set(Array.isArray(c.chars) ? c.chars : [])].filter(id => all.includes(id)), goal = c.goal === 'wins' ? 'wins' : 'each';
    return { id: c.id.slice(0, 40), type: 'goal', role, goal, chars: chars.length ? chars : all.slice(), target: Math.max(1, Math.min(9999, Math.round(+c.target) || 10)),
      win: [2, 3, 4].includes(+c.win) ? +c.win : 3, reset: !!c.reset, since: Number.isFinite(+c.since) ? +c.since : 0, name: String(c.name || '').replace(/[<>]/g, '').trim().slice(0, 40) };
  }
  const isGoal = c => c.type === 'goal'; // other types are from versions before 0.10: kept in the file, not shown
  function goalName(c) {
    if (c.name) return c.name;
    const all = c.chars.length >= R.ids(c.role).length, who = all ? 'All ' + R.ROLE[c.role] + 's' : c.chars.length === 1 ? R.cname(c.chars[0]) : c.chars.length + ' ' + R.ROLE[c.role].toLowerCase() + 's';
    return c.goal === 'each' ? who : `${c.target} ${c.role === 's' ? 'escapes' : 'wins'}${c.reset ? ' in a row' : ''}${all ? '' : ' · ' + who}`;
  }
  /* how far a challenge is: n of of, best (the furthest you got before a loss), won = the characters done, done = when it was finished */
  function goalProgress(c, data) {
    const mine = new Set(c.chars), of = c.goal === 'each' ? c.chars.length : c.target, won = new Set();
    let n = 0, best = 0, done = 0;
    for (const m of stream(data.matches, c.role, 'solo')) {
      if (m.t < c.since || !mine.has(m.c)) continue;
      if (c.role === 'k' ? m.k >= c.win : m.e) { won.add(m.c); n = c.goal === 'each' ? won.size : n + 1; best = Math.max(best, n); if (n >= of) { done = m.t; break; } }
      else if (c.reset) { n = 0; won.clear(); }
    }
    return { n, of, best, won, done };
  }

  /* ---------- stats (Streaks tab): solo trials of one role, everything and since a moment ---------- */
  function stats(data, role, since) {
    const st = data.state, tally = () => ({ trials: 0, wins: 0, kills: 0 }), all = tally(), recent = tally(), spread = [0, 0, 0, 0, 0], by = new Map();
    for (const m of stream(data.matches, role, 'solo')) {
      let c = by.get(m.c); if (!c) by.set(m.c, c = { id: m.c, all: tally(), recent: tally() });
      const w = win(m, st) ? 1 : 0, k = m.k || 0, add = x => { x.trials++; x.wins += w; x.kills += k; };
      add(all); add(c.all); if (m.t >= since) { add(recent); add(c.recent); }
      if (role === 'k') spread[k]++;
    }
    const chars = [...by.values()], rate = x => x.wins / x.trials;
    const ranked = chars.filter(c => c.all.trials >= RANKED).sort((a, b) => rate(b.all) - rate(a.all) || b.all.trials - a.all.trials);
    return { all, recent, spread, chars, best: ranked.length > 1 ? ranked[0] : null, worst: ranked.length > 1 ? ranked[ranked.length - 1] : null };
  }
  const RANKED = 5; // trials a character needs before it can be your best or worst

  /* Makes the liquid in every ring inside `box` flow, 22 times a second (left to itself the browser redraws it 60 times,
     for the same look). resting() = true: it stands still. */
  function flow(box, resting) {
    const STEP = 45; let t = 0;
    setInterval(() => {
      if (document.hidden || resting()) return;
      t += STEP / 1000;
      for (const g of box.querySelectorAll('.liquid')) { const s = g.ownerSVGElement; if (!s.animationsPaused()) s.pauseAnimations(); s.setCurrentTime(t); }
    }, STEP);
  }

  /* Segmented ring gauge with a heartbeat trace. 10 segments per lap. */
  /* The win-streak ring. Lit segments are "liquid": a red fluid that flows around the ring
     (rotating sheen), wobbles at the edges (animated turbulence) and carries a moving current.
     opts.prev = the value shown before, so a newly won segment pours in and lost ones drain out.
     opts.see = a slightly see-through core (the app shows the killer portrait behind it). */
  function gaugeSVG(n, uid, opts) {
    uid = uid || 'g'; opts = opts || {};
    const pal = opts.pal && !opts.pal.wesker ? opts.pal : null; // a main's theme; null = Wesker red and gold
    const LQ = pal ? pal.liq : ['#7a0a18', '#c8142a', '#ff4157', '#c8142a', '#7a0a18'];
    const G1 = pal ? pal.b2 : '#ecd08a', G2 = pal ? T.mix(pal.b, '#000000', .45) : '#8a6a2a', GB = pal ? pal.b : '#c9a24a';
    const HOT = pal ? pal.b2 : '#ecd08a', STEADY = pal ? pal.a2 : '#ff3b50', FLOW = pal ? T.mix(pal.a, '#ffffff', .75) : '#ffd0d6';
    const P = (r, a) => [110 + r * Math.cos(a * Math.PI / 180), 110 + r * Math.sin(a * Math.PI / 180)].map(v => v.toFixed(2));
    const litOf = v => v > 0 ? ((v - 1) % 10) + 1 : 0, lapOf = v => Math.floor(Math.max(v - 1, 0) / 10);
    const lit = litOf(n), lap = lapOf(n);
    const prev = typeof opts.prev === 'number' ? opts.prev : n;
    const pLit = lapOf(prev) === lap ? litOf(prev) : (prev > n ? 10 : 0);
    let base = '', liquid = '', flow = '';
    for (let i = 0; i < 10; i++) {
      const a0 = -90 + i * 36 + 2.5, a1 = a0 + 31, [x0, y0] = P(92, a0), [x1, y1] = P(92, a1), d = `M${x0} ${y0}A92 92 0 0 1 ${x1} ${y1}`;
      base += `<path d="${d}" stroke="#ffffff17" stroke-width="16" fill="none"/>`;
      if (i < lit) {
        const pour = n > prev && i >= pLit ? ` class="pour" style="animation-delay:${((i - pLit) * .18).toFixed(2)}s"` : '';
        liquid += `<path d="${d}" pathLength="1"${pour}/>`;
        const [fx0, fy0] = P(87, a0 + 1), [fx1, fy1] = P(87, a1 - 1);
        const late = pour ? ` class="late" style="animation-delay:${((i - pLit) * .18 + .5).toFixed(2)}s"` : '';
        flow += `<path d="M${fx0} ${fy0}A87 87 0 0 1 ${fx1} ${fy1}" pathLength="1" stroke-dasharray=".18 .32"${late}><animate attributeName="stroke-dashoffset" from="${(i * .37 % 1).toFixed(2)}" to="${(i * .37 % 1 - 1).toFixed(2)}" dur="${(2.6 + i % 3 * .4).toFixed(1)}s" repeatCount="indefinite"/></path>`;
      } else if (i < pLit && n < prev) {
        liquid += `<path d="${d}" pathLength="1" class="drain"/>`;
      }
    }
    const label = n >= 5 ? 'HOT' : n > 0 ? 'STEADY' : 'RESET', col = n >= 5 ? HOT : n > 0 ? STEADY : '#9d978f';
    let ticks = ''; for (let i = 0; i < 60; i++) { const a = i * 6, long = i % 5 === 0, [x0, y0] = P(long ? 101 : 103, a), [x1, y1] = P(107, a); ticks += `<path d="M${x0} ${y0}L${x1} ${y1}"/>`; }
    const ecg = n > 0 ? 'M66 152h22l6-12 8 24 8-30 8 26 5-8h31' : 'M66 152h88';
    const defs = `<defs>` + (!liquid ? '' // an empty ring has nothing that flows
      : `<filter id="${uid}f" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".035 .09" numOctaves="2" seed="7" result="t"><animate attributeName="baseFrequency" values=".035 .09;.05 .07;.03 .1;.035 .09" dur="7s" repeatCount="indefinite"/></feTurbulence><feDisplacementMap in="SourceGraphic" in2="t" scale="4.5" xChannelSelector="R" yChannelSelector="G" result="w"/><feGaussianBlur in="w" stdDeviation="2.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="w"/></feMerge></filter>`
      + `<linearGradient id="${uid}l" gradientUnits="userSpaceOnUse" x1="20" y1="110" x2="200" y2="110" spreadMethod="reflect"><stop offset="0" stop-color="${LQ[0]}"/><stop offset=".35" stop-color="${LQ[1]}"/><stop offset=".5" stop-color="${LQ[2]}"/><stop offset=".65" stop-color="${LQ[3]}"/><stop offset="1" stop-color="${LQ[4]}"/><animateTransform attributeName="gradientTransform" type="rotate" from="0 110 110" to="360 110 110" dur="9s" repeatCount="indefinite"/></linearGradient>`)
      + `<linearGradient id="${uid}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${G1}"/><stop offset=".5" stop-color="${G2}"/><stop offset="1" stop-color="${G1}"/></linearGradient></defs>`;
    return defs
      + `<circle cx="110" cy="110" r="108" fill="none" stroke="url(#${uid}g)" stroke-width="1.5"/><g stroke="${GB}" stroke-opacity=".55" stroke-width="1.2">${ticks}</g>${base}`
      + (!liquid ? '' : `<g class="liquid" filter="url(#${uid}f)" stroke="url(#${uid}l)" stroke-width="16" fill="none" stroke-dasharray="1 1">${liquid}<g stroke="${FLOW}" stroke-opacity=".45" stroke-width="2.4" stroke-linecap="round">${flow}</g></g>`)
      + `<circle cx="110" cy="110" r="76" fill="${opts.see ? '#0c0d0f9e' : '#0c0d0fd9'}" stroke="url(#${uid}g)" stroke-width="1.2"/>`
      + `<text x="110" y="70" text-anchor="middle" fill="${GB}" font-size="11" font-weight="700" letter-spacing="3">WIN STREAK</text>`
      + `<text class="num" x="110" y="126" text-anchor="middle" fill="#ece6dc" font-size="${n > 999 ? 38 : 54}">${n}</text>`
      + `<path d="${ecg}" fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`
      + `<text x="110" y="181" text-anchor="middle" fill="${col}" font-weight="700" font-size="12" letter-spacing="2">${label}${lap ? ' · LAP ' + (lap + 1) : ''}</text>`;
  }

  /* Uroboros mode: on whenever The Mastermind is the selected killer.
     Intensity climbs with the current win streak as The Mastermind. */
  const WESKER = 'k28';
  /* Killers playable in 2v8 (DBD Wiki, 2v8 page, checked 2 Dec 2026: 16 killers since the ninth run).
     Each killer can only be picked by one of the two killers. Update this list when BHVR adds more. */
  const DUO_KILLERS = ['k0', 'k1', 'k2', 'k3', 'k7', 'k12', 'k15', 'k17', 'k18', 'k19', 'k20', 'k23', 'k28', 'k32', 'k33', 'k36'];
  function uroboros(data, role) {
    const st = data.state, ms = data.matches, last = ms[ms.length - 1];
    const r = role || (last ? last.r : 'k');
    // Uroboros mode comes with The Mastermind, unless the player put a custom theme on: then their theme stays
    const on = r === 'k' && st.settings.last.k === WESKER && !(st.settings.custom && st.settings.custom.on);
    const streak = charStreak(data, WESKER).cur;
    return { on, streak, level: on ? Math.min(1, .3 + streak * .14) : 0 };
  }

  function overlayModel(data, now) {
    const st = data.state, o = st.settings.ov, ms = data.matches, last = ms[ms.length - 1];
    // mode: auto follows your last trial; duo implies killer, squad implies survivor
    let mode = o.mode === 'auto' ? (last ? modeOf(last) : 'solo') : o.mode;
    let r = mode === 'duo' ? 'k' : mode === 'squad' ? 's' : o.role === 'auto' ? (last ? last.r : (st.settings.main.role || 'k')) : o.role;
    if (o.mode === 'auto' && o.role !== 'auto' && last && last.r !== o.role) { r = o.role; mode = 'solo'; }
    const rm = mode === 'squad' ? squadOf(ms, st.settings.squad.names) : stream(ms, r, mode), td = today(rm, now), tw = td.filter(m => win(m, st)).length;
    const c = st.settings.last[r], s = mode === 'solo' ? charStreak(data, c) : run(rm, st); // solo: the selected character's streak
    return { r, mode, duo: st.settings.duo, squad: st.settings.squad, me: st.settings.name, c, s, tw, tl: td.length - tw, o };
  }
  /* What the OBS page is sent: only the trials and settings its card shows (that streak, today's score, your last
     trial for "auto"), not the whole log. The page draws it with overlayHTML like any other data. */
  function overlayData(data) {
    const { matches: ms, state: st } = data, v = overlayModel(data), s = st.settings, last = ms[ms.length - 1];
    const shown = new Set(v.mode === 'squad' ? squadOf(ms, s.squad.names) : v.mode === 'duo' ? stream(ms, 'k', 'duo') : pile(ms, v.c).concat(today(stream(ms, v.r, 'solo'))));
    if (last) shown.add(last);
    const { ov, main, custom, duo, squad, name, killerWin, duoWin, squadWin } = s, imp = st.imported[v.c];
    return { matches: sorted([...shown]), state: { settings: { ov, main, custom, last: s.last, duo, squad, name, killerWin, duoWin, squadWin }, imported: imp ? { [v.c]: imp } : {}, challenges: [] }, more: moreData(data) };
  }

  /* ---------- the other OBS cards: /overlay?show=today, ?show=challenge, ?show=build ---------- */
  const SHOWS = ['streak', 'today', 'challenge', 'build', 'subscribe'];
  function moreData(data) {
    const st = data.state, c = st.challenges.find(x => x.id === st.active), p = c && goalProgress(c, data);
    return { today: today(data.matches).map(m => [m.t, win(m, st) ? 1 : 0]), // with their times: the page itself starts a new day at midnight
      goal: c ? { name: goalName(c), n: p.n, of: p.of, best: p.best, done: !!p.done, reset: c.reset, each: c.goal === 'each' } : null, build: st.build, pop: st.settings.pop };
  }

  /* ---------- /overlay?show=subscribe: a small animation that asks viewers to subscribe or follow ----------
     every = minutes between two, stay = seconds on screen, on = 'yt' | 'tw' | 'both' (they take turns), mine = Uro's colours
     instead of the site's, now = changes when "Show it in OBS now" is pressed. It moves with CSS alone (overlay.css);
     between two of them the page is empty, so it costs nothing. */
  const POP = { every: [1, 2, 3, 5, 10, 15, 20, 30, 45, 60], stay: [5, 8, 12], anim: ['slide', 'pop', 'drop'] };
  function cleanPop(p, d) {
    p = obj(p); const txt = (v, or, n) => v === undefined ? or : String(v).replace(/[<>]/g, '').slice(0, n), one = (list, v, or) => list.includes(v) ? v : or;
    return { on: one(['yt', 'tw', 'both'], p.on, d.on), name: txt(p.name, d.name, 30), line: txt(p.line, d.line, 60), yt: txt(p.yt, d.yt, 20).trim() || d.yt, tw: txt(p.tw, d.tw, 20).trim() || d.tw,
      anim: one(POP.anim, p.anim, d.anim), every: one(POP.every, +p.every, d.every), stay: one(POP.stay, +p.stay, d.stay), mine: p.mine === true, now: Number.isFinite(p.now) ? p.now : 0 };
  }
  const popSites = p => p.on === 'both' ? ['yt', 'tw'] : [p.on];
  const PICS = { yt: '<rect x="2" y="5" width="20" height="14" rx="4.5" fill="currentColor"/><path d="m10 8.8 5.4 3.2-5.4 3.2z" fill="var(--c)"/>',
    tw: '<path d="M4 4h16v11l-4 4h-3l-3 3v-3H4z" fill="currentColor"/><path d="M12 15.2 8.7 12a2.1 2.1 0 0 1 3.3-2.6A2.1 2.1 0 0 1 15.3 12z" fill="var(--c)"/>' };
  /* hold: stay on screen at the end (the preview in the window) */
  function popHTML(p, site, settings, hold) {
    const pal = T.active(settings), done = { Subscribe: 'Subscribed', Follow: 'Following' }[p[site]] || 'Thank you', name = p.name.trim() || settings.name || (site === 'yt' ? 'YouTube' : 'Twitch');
    const c = p.mine ? pal.a : site === 'yt' ? '#e0142b' : '#8344f0', font = p.mine && pal.font !== 'dbd' ? ' type' : '';
    return `<div class="pop ${site} ${p.anim}${font}${hold ? ' hold' : ''}" style="--c:${c};--stay:${p.stay}s"><span class="pi"><svg viewBox="0 0 24 24" aria-hidden="true">${PICS[site]}</svg></span>`
      + `<span class="pt"><b>${esc(name)}</b>${p.line.trim() ? `<small>${esc(p.line)}</small>` : ''}</span><span class="pb"><i>${esc(p[site])}</i><i>${done}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></i></span>`
      + `<svg class="pc" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 2.5v17l4.6-4.3 3 6.5 3.2-1.5-3-6.3h6.2z" fill="#fff" stroke="#000" stroke-width="1.4" stroke-linejoin="round"/></svg></div>`;
  }
  /* The build on the Randomizer tab, only what the card shows: { role, char, item, addons, perks } of { k: icon key, n: name }. */
  function cleanBuild(b) {
    b = obj(b); if (b.role !== 'k' && b.role !== 's') return null;
    const thing = x => x && /^(perk|addon|item|power):[\w .\-']{1,110}$/.test(x.k) ? { k: x.k, n: String(x.n || '').replace(/[<>]/g, '').slice(0, 80) } : null, list = (l, n) => (Array.isArray(l) ? l : []).slice(0, n).map(thing);
    return { role: b.role, char: b.role === 'k' && R.CH[b.char] && R.CH[b.char].r === 'k' ? b.char : null, item: thing(b.item), addons: list(b.addons, 2), perks: list(b.perks, 4) };
  }
  /* more = moreData(); opts: portrait(id) and icon(key) -> picture URL or null, wesker as in overlayHTML */
  function cardHTML(show, more, settings, opts, now) {
    const pal = T.active(settings, { wesker: opts.wesker }), img = (src, cls) => src ? `<img class="${cls}" alt="" src="${esc(src)}">` : `<span class="${cls} none"></span>`;
    const card = (cls, body) => `<div class="ov ${cls}${pal.wesker ? '' : ' themed'}${pal.font === 'dbd' ? ' fdbd' : ''}"${pal.wesker ? '' : ` style="--acc:${pal.a};--acc2:${pal.a2};--sec:${pal.b}"`}>${body}</div>`;
    if (show === 'today') {
      const td = more.today.filter(x => sameDay(x[0], now || Date.now())), w = td.filter(x => x[1]).length;
      return card('today', `<b class="score">${w}<i>–</i>${td.length - w}</b><div><div class="t">Today</div><div class="l2">${td.length ? `${td.length} trial${td.length > 1 ? 's' : ''} · ${Math.round(w / td.length * 100)}% won` : 'No trials yet'}</div><div class="dots">${td.slice(-14).map(x => `<i class="${x[1] ? 'w' : 'l'}"></i>`).join('')}</div></div>`);
    }
    if (show === 'challenge') {
      const g = more.goal; if (!g) return card('goal', '<div><div class="t">Challenge</div><div class="l2">Start one in Uro: Streaks › Challenges.</div></div>');
      return card('goal' + (g.done ? ' done' : ''), `<div><div class="t">${esc(g.name)}</div><div class="pbar"><i style="width:${(g.n / g.of * 100).toFixed(1)}%"></i></div><div class="l2"><b>${g.n}</b> of ${g.of}${g.done ? ' · Complete' : g.reset ? ` · a loss starts it over${g.best > g.n ? ' · best ' + g.best : ''}` : ''}</div></div>`);
    }
    const b = more.build; if (!b) return card('bcard', '<div><div class="t">Random build</div><div class="l2">Roll one in Uro\'s Randomizer.</div></div>');
    const ic = (x, cls) => x ? `<span class="bi ${cls}">${img(opts.icon(x.k), 'bimg')}<small>${esc(x.n)}</small></span>` : '';
    return card('bcard', `<div class="bhead">${b.char ? img(opts.portrait(b.char), 'bpic') : ''}<div class="t">${b.char ? esc(R.cname(b.char)) : 'Survivor build'}</div>${b.role === 's' ? ic(b.item, 'g') : ''}${b.addons.map(x => ic(x, 'g')).join('')}</div><div class="bperk">${b.perks.map(x => ic(x, 'p')).join('')}</div>`);
  }
  /* opts.portrait(id) -> image URL for a character portrait (the OBS page uses the local server, the app uses its cache).
     opts.wesker = the Wesker easter egg is on, so the default look wins over the main's theme. */
  function overlayHTML(data, uid, prev, opts) {
    opts = opts || {};
    const v = overlayModel(data);
    const l2 = [v.o.best ? 'Best ' + v.s.best : '', v.o.today ? 'Today ' + v.tw + '–' + v.tl : ''].filter(Boolean).join(' · ');
    const u = v.mode === 'solo' ? uroboros(data, v.o.role === 'auto' ? null : v.o.role) : { on: false };
    const mini = id => { const src = opts.portrait && opts.portrait(id); return src ? `<img class="mini" alt="" src="${esc(src)}">` : ''; };
    const pic = id => { const src = opts.portrait && opts.portrait(id); return src ? `<img class="op" alt="" src="${esc(src)}">` : ''; };
    if (u.on) {
      const tend = Array.from({ length: 7 }, (_, i) => `<path class="tn" style="--i:${i}" d="M${8 + i * 66} 100C${20 + i * 66} ${70 - i % 3 * 12} ${-4 + i * 66} ${46 + i % 2 * 14} ${18 + i * 66} ${10 + i % 3 * 8}"/>`).join('');
      return `<div class="ov uro" style="--lv:${u.level.toFixed(2)}"><svg class="tendrils" viewBox="0 0 460 100" preserveAspectRatio="none" aria-hidden="true">${tend}</svg><span class="og">${pic(WESKER)}<svg viewBox="0 0 220 220" aria-hidden="true">${gaugeSVG(u.streak, uid || 'ov', { prev: prev && prev.uro ? prev.n : undefined })}</svg></span><div><div class="t">Uroboros</div><div class="l2">The Mastermind · ${u.streak} in a row${v.o.best ? ' · best ' + v.s.best : ''}</div></div></div>`;
    }
    const pal = T.active(data.state.settings, { wesker: opts.wesker });
    const style = pal.wesker ? '' : ` style="--acc:${pal.a};--acc2:${pal.a2};--sec:${pal.b}"`, fdbd = pal.font === 'dbd' ? ' fdbd' : '';
    const me = v.me || 'You';
    const title = v.mode === 'duo' ? '2v8 duo streak' : v.mode === 'squad' ? 'Squad escape streak' : R.cname(v.c) + ' streak';
    const who = v.mode === 'duo' ? `<div class="who"><span>${esc(me)} &amp; ${esc(v.duo.name || 'partner')}</span></div><div class="who2">${esc(R.cname(v.c).replace(/^The /, ''))} + ${esc(R.cname(v.duo.c).replace(/^The /, ''))}</div>`
      : v.mode === 'squad' ? `<div class="who"><span>${esc([me].filter(Boolean).concat(squadNames(v.squad.names)).slice(0, 4).join(' · '))}</span></div>` : '';
    // 2v8: both killers peek out from behind the ring, one each side
    const behind = v.mode === 'duo' ? ['k1', 'k2'].map((cls, i) => { const src = opts.portrait && opts.portrait(i ? v.duo.c : v.c); return src ? `<img class="pk ${cls}" alt="" src="${esc(src)}">` : `<span class="pk ${cls} none"></span>`; }).join('') : '';
    return `<div class="ov ${v.mode}${pal.wesker ? '' : ' themed'}${fdbd}"${style}><span class="og${v.mode === 'duo' ? ' duo' : ''}">${behind}${v.mode === 'duo' ? '' : pic(v.c)}<svg viewBox="0 0 220 220" aria-hidden="true">${gaugeSVG(v.s.cur, uid || 'ov', { prev: prev && !prev.uro && prev.r === v.r && prev.mode === v.mode ? prev.n : undefined, pal, see: !!opts.portrait && v.mode !== 'duo' })}</svg></span><div><div class="t">${title}</div>${who}${l2 ? `<div class="l2">${l2}</div>` : ''}</div></div>`;
  }

  /* "For you": suggestions tailored to the player's main role. Each item: { key, text, sub, go, char?, adept? }.
     key says which kind of tip it is; the player can hide kinds they don't want (settings.hideSug).
     feeds = the app's cached codes/queues (optional). opts.all = include hidden ones too. */
  function suggest(data, feeds, now, opts) {
    const st = data.state, m = st.settings.main, r = m.role; if (!r) return [];
    now = now || Date.now();
    const out = [], ms = stream(data.matches, r, 'solo'), role = R.ROLE[r].toLowerCase();
    const main = m.id && R.CH[m.id] ? m.id : null;
    if (main) {
      const cur = charStreak(data, main).cur, goal = (Math.floor(cur / 5) + 1) * 5;
      if (!st.adepts[main]) out.push({ key: 'adept', text: `Adept ${R.cname(main)}`, sub: r === 'k' ? 'Get a 4K with Adept on, using only their own perks.' : 'Escape with Adept on, using only their own perks.', go: 'log', char: main, adept: true });
      out.push({ key: 'goal', text: `${goal} in a row as ${R.cname(main)}`, sub: cur ? `You're on ${cur}. ${goal - cur} to go.` : (r === 'k' ? 'Start a streak with your main.' : 'Start an escape streak with your main.'), go: 'log', char: main });
    }
    const left = R.ids(r).filter(id => !st.adepts[id] && id !== main);
    if (left.length) {
      // pick the unearned adept you've played most, so it's a realistic next target
      const plays = id => pile(data.matches, id).length;
      const next = left.slice().sort((a, b) => plays(b) - plays(a) || R.ids(r).indexOf(a) - R.ids(r).indexOf(b))[0];
      out.push({ key: 'next', text: `Next ${role} adept: ${R.cname(next)}`, sub: `${R.ids(r).length - left.length - (main && !st.adepts[main] ? 1 : 0)} of ${R.ids(r).length} ${role} adepts done.`, go: 'adepts' });
    }
    const q = feeds && feeds.queues && feeds.queues.data, me = q && q.rows.find(x => x.id === st.settings.region);
    if (me && me.online) {
      const sec = r === 'k' ? me.killer : me.survivor, bonus = r === 'k' ? me.bonus.killer : me.bonus.survivor;
      const t = sec == null ? '?' : sec < 60 ? sec + 's' : Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
      out.push({ key: 'queue', text: bonus ? `+${bonus}% bloodpoints for ${role}s right now` : `${R.ROLE[r]} queue: ${t}`, sub: `${me.name}${bonus ? ' · queue ' + t : ''}`, go: 'queues' });
    }
    const codes = feeds && feeds.codes && feeds.codes.list ? feeds.codes.list.filter(c => !st.redeemed[c.code]) : [];
    if (codes.length) out.push({ key: 'codes', text: `${codes.length} code${codes.length > 1 ? 's' : ''} to redeem`, sub: codes[0].reward || codes[0].code, go: 'codes' });
    const td = today(ms, now), tw = td.filter(x => win(x, st)).length;
    if (td.length) out.push({ key: 'today', text: `Today ${tw}–${td.length - tw} as ${role}`, sub: tw >= td.length - tw ? 'Keep it going.' : 'One more to turn it around.', go: 'log' });
    const hide = st.settings.hideSug || {};
    return (opts && opts.all ? out : out.filter(x => !hide[x.key])).slice(0, 6);
  }
  const SUG_KEYS = ['adept', 'goal', 'next', 'queue', 'codes', 'today'];
  const SUG_NAMES = { adept: 'Adept your main', goal: 'Streak goal', next: 'Next adept', queue: 'Queue time', codes: 'Codes to redeem', today: 'Today\'s score' };

  const L = { esc, suggest, SUG_KEYS, SUG_NAMES, played, stream, today, squadNames, squadKey, squadOf, squads, modeOf, charStreak, DUO_KILLERS, uroboros, DEF, normState, cleanMatch, win, run, sameDay, sorted, applyAdd, isGoal, goalName, goalProgress, stats, RANKED, SHOWS, moreData, cleanBuild, cardHTML, POP, popSites, popHTML, flow, gaugeSVG, overlayModel, overlayData, overlayHTML };
  if (typeof module === 'object' && module.exports) module.exports = L; else root.UroLogic = L;
})(typeof self !== 'undefined' ? self : this);
