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
        hotkeys: true, watch: false, shotDir: '',
        steam: { profile: '', auto: true },
        region: 'eu-central-1', codeAlerts: true, usage: true,
        main: { role: null, id: null }, asked: false
      },
      adepts: {}, challenges: [], active: null, steamInfo: null, redeemed: {}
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
    for (const k of ['adeptMode', 'hotkeys', 'watch']) o.settings[k] = !!o.settings[k];
    o.settings.shotDir = typeof o.settings.shotDir === 'string' ? o.settings.shotDir.slice(0, 500) : '';
    o.settings.steam = { profile: String(o.settings.steam.profile || '').slice(0, 200), auto: !!o.settings.steam.auto };
    o.adepts = {}; for (const [k, v] of Object.entries(obj(s.adepts))) if (R.CH[k] && v === true) o.adepts[k] = true;
    o.challenges = (Array.isArray(s.challenges) ? s.challenges : []).filter(c => c && typeof c.id === 'string' && ['streak', 'ironman', 'adepts', 'list'].includes(c.type) && (c.role === 'k' || c.role === 's')).slice(0, 100);
    if (o.active && !o.challenges.some(c => c.id === o.active)) o.active = null;
    o.settings.region = /^[a-z]{2}-[a-z]+-\d$/.test(String(o.settings.region)) ? o.settings.region : 'eu-central-1';
    o.settings.codeAlerts = o.settings.codeAlerts !== false;
    o.settings.usage = o.settings.usage !== false;
    o.redeemed = {}; for (const [k, v] of Object.entries(obj(s.redeemed))) if (/^[A-Za-z0-9_-]{2,40}$/.test(k) && v === true) o.redeemed[k] = true;
    const mn = obj(o.settings.main);
    o.settings.main = (mn.role === 'k' || mn.role === 's') ? { role: mn.role, id: R.CH[mn.id] && R.CH[mn.id].r === mn.role ? mn.id : null } : { role: null, id: null };
    o.settings.asked = !!o.settings.asked;
    o.steamInfo = s.steamInfo && typeof s.steamInfo === 'object' ? s.steamInfo : null;
    return o;
  }

  function cleanMatch(m) {
    if (!m || !R.CH[m.c] || !Number.isFinite(+m.t)) return null;
    const r = R.CH[m.c].r;
    const c = { t: +m.t, r, c: String(m.c), a: !!m.a };
    if (r === 'k') c.k = Math.max(0, Math.min(4, Math.round(+m.k || 0))); else c.e = !!m.e;
    if (typeof m.shot === 'string' && m.shot.length < 600) c.shot = m.shot;
    return c;
  }

  const win = (m, st) => m.r === 'k' ? (+m.k >= +st.settings.killerWin) : !!m.e;
  function run(list, st) { let cur = 0, best = 0; for (const m of list) { if (win(m, st)) { cur++; best = Math.max(best, cur); } else cur = 0; } return { cur, best }; }
  const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
  const sorted = ms => ms.slice().sort((a, b) => a.t - b.t);

  function applyAdd(data, input, now) {
    const m = cleanMatch({ ...input, t: now || Date.now() });
    if (!m) return null;
    data.matches.push(m);
    data.matches.sort((a, b) => a.t - b.t);
    const st = data.state; let adept = false;
    if (m.a && !st.adepts[m.c] && (m.r === 's' ? m.e : m.k === 4)) { st.adepts[m.c] = true; adept = true; }
    const s = run(data.matches.filter(x => x.r === m.r), st), w = win(m, st);
    const res = m.r === 'k' ? m.k + 'K' : (m.e ? 'Escaped' : 'Died');
    return {
      m, adept, streak: s.cur, milestone: w && s.cur > 0 && s.cur % 5 === 0,
      toast: adept ? `Adept ${R.cname(m.c)} secured. Complete global saturation.` : `${w ? 'Win' : 'Loss'} · ${res} as ${R.cname(m.c)} · streak ${s.cur}`
    };
  }

  function progress(ch, data) {
    const st = data.state, ms = data.matches.filter(m => m.t >= ch.created && m.r === ch.role);
    if (ch.type === 'streak') { const l = ch.char ? ms.filter(m => m.c === ch.char) : ms; const r = run(l, st); return { n: Math.min(r.best, ch.target), of: ch.target, note: 'Current run ' + r.cur + (ch.char ? ' with ' + R.cname(ch.char) : '') }; }
    if (ch.type === 'ironman') { const order = Array.isArray(ch.order) ? ch.order : []; let i = 0; for (const m of ms) { if (i >= order.length) break; if (m.c !== order[i]) continue; i = win(m, st) ? i + 1 : 0; } return { n: i, of: order.length, note: i >= order.length ? 'Complete!' : 'Next up: ' + R.cname(order[i]) }; }
    if (ch.type === 'adepts') { const l = R.ids(ch.role); const n = l.filter(id => st.adepts[id]).length; return { n, of: l.length, note: (l.length - n) + ' left' }; }
    const it = Array.isArray(ch.items) ? ch.items : []; return { n: it.filter(x => x.done).length, of: it.length, note: '' };
  }
  function chName(ch) {
    if (ch.name) return ch.name;
    if (ch.type === 'streak') return ch.target + '-win ' + (ch.char ? R.cname(ch.char) : R.ROLE[ch.role]) + ' streak';
    if (ch.type === 'ironman') return R.ROLE[ch.role] + ' Ironman';
    if (ch.type === 'adepts') return 'All ' + R.ROLE[ch.role].toLowerCase() + ' adepts';
    return 'Checklist';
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
    const defs = `<defs>`
      + `<filter id="${uid}f" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".035 .09" numOctaves="2" seed="7" result="t"><animate attributeName="baseFrequency" values=".035 .09;.05 .07;.03 .1;.035 .09" dur="7s" repeatCount="indefinite"/></feTurbulence><feDisplacementMap in="SourceGraphic" in2="t" scale="4.5" xChannelSelector="R" yChannelSelector="G" result="w"/><feGaussianBlur in="w" stdDeviation="2.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="w"/></feMerge></filter>`
      + `<linearGradient id="${uid}l" gradientUnits="userSpaceOnUse" x1="20" y1="110" x2="200" y2="110" spreadMethod="reflect"><stop offset="0" stop-color="${LQ[0]}"/><stop offset=".35" stop-color="${LQ[1]}"/><stop offset=".5" stop-color="${LQ[2]}"/><stop offset=".65" stop-color="${LQ[3]}"/><stop offset="1" stop-color="${LQ[4]}"/><animateTransform attributeName="gradientTransform" type="rotate" from="0 110 110" to="360 110 110" dur="9s" repeatCount="indefinite"/></linearGradient>`
      + `<linearGradient id="${uid}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${G1}"/><stop offset=".5" stop-color="${G2}"/><stop offset="1" stop-color="${G1}"/></linearGradient></defs>`;
    return defs
      + `<circle cx="110" cy="110" r="108" fill="none" stroke="url(#${uid}g)" stroke-width="1.5"/><g stroke="${GB}" stroke-opacity=".55" stroke-width="1.2">${ticks}</g>${base}`
      + `<g class="liquid" filter="url(#${uid}f)" stroke="url(#${uid}l)" stroke-width="16" fill="none" stroke-dasharray="1 1">${liquid}<g stroke="${FLOW}" stroke-opacity=".45" stroke-width="2.4" stroke-linecap="round">${flow}</g></g>`
      + `<circle cx="110" cy="110" r="76" fill="${opts.see ? '#0c0d0f9e' : '#0c0d0fd9'}" stroke="url(#${uid}g)" stroke-width="1.2"/>`
      + `<text x="110" y="70" text-anchor="middle" fill="${GB}" font-size="11" font-weight="700" letter-spacing="3">WIN STREAK</text>`
      + `<text class="num" x="110" y="126" text-anchor="middle" fill="#ece6dc" font-size="${n > 999 ? 38 : 54}">${n}</text>`
      + `<path d="${ecg}" fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`
      + `<text x="110" y="181" text-anchor="middle" fill="${col}" font-weight="700" font-size="12" letter-spacing="2">${label}${lap ? ' · LAP ' + (lap + 1) : ''}</text>`;
  }

  /* Uroboros mode: on whenever The Mastermind is the selected killer.
     Intensity climbs with the current win streak as The Mastermind. */
  const WESKER = 'k28';
  function uroboros(data, role) {
    const st = data.state, ms = data.matches, last = ms[ms.length - 1];
    const r = role || (last ? last.r : 'k');
    const on = r === 'k' && st.settings.last.k === WESKER;
    let streak = 0; const runs = ms.filter(m => m.c === WESKER);
    for (let i = runs.length - 1; i >= 0; i--) { if (win(runs[i], st)) streak++; else break; }
    return { on, streak, level: on ? Math.min(1, .3 + streak * .14) : 0 };
  }

  function overlayModel(data, now) {
    const st = data.state, o = st.settings.ov, ms = data.matches, last = ms[ms.length - 1];
    const r = o.role === 'auto' ? (last ? last.r : (st.settings.main.role || 'k')) : o.role;
    const rm = ms.filter(m => m.r === r), s = run(rm, st), today = rm.filter(m => sameDay(m.t, now || Date.now())), tw = today.filter(m => win(m, st)).length;
    const ch = st.challenges.find(c => c.id === st.active);
    return { r, c: st.settings.last[r], s, tw, tl: today.length - tw, ch: (o.chal && ch) ? { name: chName(ch), p: progress(ch, data), type: ch.type } : null, o };
  }
  /* opts.portrait(id) -> image URL for a character portrait (the OBS page uses the local server, the app uses its cache).
     opts.wesker = the Wesker easter egg is on, so the default look wins over the main's theme. */
  function overlayHTML(data, uid, prev, opts) {
    opts = opts || {};
    const v = overlayModel(data);
    const l2 = [v.o.best ? 'Best ' + v.s.best : '', v.o.today ? 'Today ' + v.tw + '–' + v.tl : ''].filter(Boolean).join(' · ');
    const u = uroboros(data, v.o.role === 'auto' ? null : v.o.role);
    const pic = id => { const src = opts.portrait && opts.portrait(id); return src ? `<img class="op" alt="" src="${esc(src)}">` : ''; };
    if (u.on) {
      const tend = Array.from({ length: 7 }, (_, i) => `<path class="tn" style="--i:${i}" d="M${8 + i * 66} 100C${20 + i * 66} ${70 - i % 3 * 12} ${-4 + i * 66} ${46 + i % 2 * 14} ${18 + i * 66} ${10 + i % 3 * 8}"/>`).join('');
      return `<div class="ov uro" style="--lv:${u.level.toFixed(2)}"><svg class="tendrils" viewBox="0 0 460 100" preserveAspectRatio="none" aria-hidden="true">${tend}</svg><span class="og">${pic(WESKER)}<svg viewBox="0 0 220 220" aria-hidden="true">${gaugeSVG(u.streak, uid || 'ov', { prev: prev && prev.uro ? prev.n : undefined })}</svg></span><div><div class="t">Uroboros</div><div class="l2">The Mastermind · ${u.streak} in a row${v.o.best ? ' · best ' + v.s.best : ''}</div></div></div>`;
    }
    const pal = T.active(data.state.settings, { wesker: opts.wesker });
    const style = pal.wesker ? '' : ` style="--acc:${pal.a};--acc2:${pal.a2};--sec:${pal.b}"`;
    return `<div class="ov${pal.wesker ? '' : ' themed'}"${style}><span class="og">${pic(v.c)}<svg viewBox="0 0 220 220" aria-hidden="true">${gaugeSVG(v.s.cur, uid || 'ov', { prev: prev && !prev.uro && prev.r === v.r ? prev.n : undefined, pal, see: !!opts.portrait })}</svg></span><div><div class="t">${R.ROLE[v.r]} win streak</div>${l2 ? `<div class="l2">${l2}</div>` : ''}</div></div>`;
  }

  /* "For you": suggestions tailored to the player's main role. Each item: { text, sub, go, char?, adept? }.
     feeds = the app's cached codes/queues (optional). */
  function suggest(data, feeds, now) {
    const st = data.state, m = st.settings.main, r = m.role; if (!r) return [];
    now = now || Date.now();
    const out = [], ms = data.matches.filter(x => x.r === r), role = R.ROLE[r].toLowerCase();
    const main = m.id && R.CH[m.id] ? m.id : null;
    if (main) {
      const mm = ms.filter(x => x.c === main), cur = run(mm, st).cur, goal = (Math.floor(cur / 5) + 1) * 5;
      if (!st.adepts[main]) out.push({ text: `Adept ${R.cname(main)}`, sub: r === 'k' ? 'Get a 4K with Adept on, using only their own perks.' : 'Escape with Adept on, using only their own perks.', go: 'log', char: main, adept: true });
      out.push({ text: `${goal} in a row as ${R.cname(main)}`, sub: cur ? `You're on ${cur}. ${goal - cur} to go.` : (r === 'k' ? 'Start a streak with your main.' : 'Start an escape streak with your main.'), go: 'log', char: main });
    }
    const left = R.ids(r).filter(id => !st.adepts[id] && id !== main);
    if (left.length) {
      // pick the unearned adept you've played most, so it's a realistic next target
      const plays = id => ms.filter(x => x.c === id).length;
      const next = left.slice().sort((a, b) => plays(b) - plays(a) || R.ids(r).indexOf(a) - R.ids(r).indexOf(b))[0];
      out.push({ text: `Next ${role} adept: ${R.cname(next)}`, sub: `${R.ids(r).length - left.length - (main && !st.adepts[main] ? 1 : 0)} of ${R.ids(r).length} ${role} adepts done.`, go: 'adepts' });
    }
    const q = feeds && feeds.queues && feeds.queues.data, me = q && q.rows.find(x => x.id === st.settings.region);
    if (me && me.online) {
      const sec = r === 'k' ? me.killer : me.survivor, bonus = r === 'k' ? me.bonus.killer : me.bonus.survivor;
      const t = sec == null ? '?' : sec < 60 ? sec + 's' : Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
      out.push({ text: bonus ? `+${bonus}% bloodpoints for ${role}s right now` : `${R.ROLE[r]} queue: ${t}`, sub: `${me.name}${bonus ? ' · queue ' + t : ''}`, go: 'queues' });
    }
    const codes = feeds && feeds.codes && feeds.codes.list ? feeds.codes.list.filter(c => !st.redeemed[c.code]) : [];
    if (codes.length) out.push({ text: `${codes.length} code${codes.length > 1 ? 's' : ''} to redeem`, sub: codes[0].reward || codes[0].code, go: 'codes' });
    const today = ms.filter(x => sameDay(x.t, now)), tw = today.filter(x => win(x, st)).length;
    if (today.length) out.push({ text: `Today ${tw}–${today.length - tw} as ${role}`, sub: tw >= today.length - tw ? 'Keep it going.' : 'One more to turn it around.', go: 'log' });
    return out.slice(0, 5);
  }

  const L = { esc, suggest, uroboros, DEF, normState, cleanMatch, win, run, sameDay, sorted, applyAdd, progress, chName, gaugeSVG, overlayModel, overlayHTML };
  if (typeof module === 'object' && module.exports) module.exports = L; else root.UroLogic = L;
})(typeof self !== 'undefined' ? self : this);
