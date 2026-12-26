/* Animated background: charcoal, a breathing glow from below, and Uroboros veins that sway
   slowly while pulses of light travel along them. Clicking the URO sunglasses flashes it.
   Themes (window.uroTheme, set by app.js): killer mains get veins in their colour; survivor mains get
   drifting fog and campfire embers instead. Uroboros mode always turns everything Wesker red.
   The slow parts (the dark, the glow, the veins, the fog) are kept as one picture, the scene, refreshed four times a second.
   In between only the pulses and embers move, so a frame repaints just the few spots they touch. It stands still while you're in another window or in DBD (uroWake = play a moment, for a
   theme change), and always with window.uroStill, the "Moving background" switch in Theme. */
(function () {
  const cv = document.getElementById('bg');
  if (!cv) return;
  const ctx = cv.getContext('2d', { alpha: false });
  const calm = !!window.__uroStill || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const still = () => calm || !!window.uroStill;
  let W = 0, H = 0, flashAt = -1e9, lvNow = 0;
  window.uroLevel = 0;
  window.uroTheme = window.uroTheme || { rgb: [215, 26, 46], role: null };
  const cur = [215, 26, 46]; let surv = 0; // eased accent colour and survivor-look amount
  const EMBERS = Array.from({ length: 70 }, (_, i) => ({ x: (i * 97.13) % 1, s: .4 + (i * 53 % 10) / 10, ph: i * 1.618, r: 1 + (i * 31 % 7) / 3.5 }));
  const rgba = (c, a, k) => `rgba(${c.map(v => Math.round(Math.min(255, v * (k || 1)))).join(',')},${a})`;

  const D = [
    ['M-20 160C120 210 190 120 320 180S470 330 600 300 760 160 880 220 1040 120 1180 150', 6, 0],
    ['M320 180C340 260 300 330 360 420S330 560 400 620 380 760 450 900', 3.5, 1.7],
    ['M1460 90C1330 150 1260 110 1150 200S1010 260 960 380 880 470 780 520 640 600 560 700', 6, 3.1],
    ['M1150 200C1180 290 1260 330 1250 450S1300 600 1380 680', 3, 4.4],
    ['M-30 700C90 650 160 720 280 690S420 760 520 900', 5, 2.2],
    ['M1470 760C1360 700 1300 780 1190 760S1060 820 1000 900', 5, 5.3],
    ['M600 300C640 360 700 350 720 420S800 480 820 560', 3, .8]
  ];
  // measure each vein once so pulses can travel along it
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.style.position = 'absolute';
  document.body.appendChild(svg);
  const VEINS = D.map(([d, w, ph]) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); svg.appendChild(p);
    const len = p.getTotalLength() || 1500, at = Array.from({ length: Math.ceil(len / 10) + 1 }, (_, i) => { const q = p.getPointAtLength(i * 10); return [q.x, q.y]; }); // a point every 10
    return { p: new Path2D(d), w, ph, len, at }; });
  svg.remove();

  function resize() {
    W = innerWidth; H = innerHeight;
    cv.width = W; cv.height = H; // one dot per CSS pixel: it's a soft picture behind everything
    kept.clear(); sceneAt = -1e9; wake();
  }

  /* pictures drawn once: made again when the size, the colour or the strength changes */
  const kept = new Map();
  function picture(name, key, w, h, paint) {
    const had = kept.get(name); if (had && had.key === key) return had.c;
    const c = had && had.c.width === w && had.c.height === h ? had.c : document.createElement('canvas');
    c.width = w; c.height = h; paint(c.getContext('2d')); kept.set(name, { key, c }); return c;
  }
  function darken(g, w, h) { // the darker corners, only where something is already drawn
    const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .35, w / 2, h / 2, Math.max(w, h) * .8);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.6)');
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = v; g.fillRect(0, 0, w, h);
  }
  const M = 24; // room around the veins, which sway a few pixels
  const dark = () => picture('dark', '', W, H, g => {
    const l = g.createLinearGradient(0, 0, 0, H); l.addColorStop(0, '#141518'); l.addColorStop(1, '#0c0d0f');
    g.fillStyle = l; g.fillRect(0, 0, W, H); darken(g, W, H);
  });
  const glowing = A => picture('glow', rgba(A, 1), W, Math.ceil(H * .6), g => {
    const h = H * .6, l = g.createLinearGradient(0, h, 0, 0);
    l.addColorStop(0, rgba(A, 1)); l.addColorStop(.4, rgba(A, .3, .55)); l.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = l; g.fillRect(0, 0, W, h); g.translate(0, h - H); darken(g, W, H);
  });
  const veins = (A, f, lv) => picture('veins', rgba(A, 1) + f + lv, W + 2 * M, H + 2 * M, g => {
    g.translate(M, M); place(g); g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = rgba(A, .45 + .4 * Math.max(f, lv), .45 + .55 * Math.max(f, lv * .6));
    for (const v of VEINS) { g.lineWidth = v.w * (1 + .8 * lv); g.stroke(v.p); }
    g.setTransform(1, 0, 0, 1, 0, 0); darken(g, W + 2 * M, H + 2 * M);
  });
  function place(g) { const sc = Math.max(W / 1440, H / 900); g.translate((W - 1440 * sc) / 2, (H - 900 * sc) / 2); g.scale(sc, sc); }

  /* Uroboros tentacles: black, glossy, red-rimmed; they reach in from the edges and writhe */
  const ROOTS = [[0, .92, -.35], [0, .55, .1], [1, .8, Math.PI + .35], [1, .35, Math.PI - .1], [.18, 1, -1.35], [.55, 1, -1.75], [.85, 1, -1.9], [0, .2, .35], [1, .1, Math.PI - .4], [.35, 1, -1.5]];
  // window.uroAmbient (0..1): calm tentacles without the shake, used by the urowesk.com website.
  // They lean toward the mouse pointer.
  let px = -1, py = -1;
  addEventListener('pointermove', e => { px = e.clientX; py = e.clientY; }, { passive: true });
  function drawTentacles(t, lv) {
    const amb = window.uroAmbient || 0, k = Math.max(lv, amb);
    const n = Math.round(3 + 7 * k), S = Math.min(W, H), speed = 1 + 2.2 * lv;
    for (let kk = 0; kk < n; kk++) {
      const [rx, ry, a0] = ROOTS[kk], segs = 14, len = S * (.22 + .3 * k) * (.8 + .4 * ((kk * 37) % 10) / 10);
      let x = rx * W, y = ry * H, a = a0;
      const pts = [[x, y]];
      for (let i = 1; i <= segs; i++) {
        a += Math.sin(t / 1000 * speed + kk * 1.7 + i * .55) * (.16 + .1 * lv);
        if (px >= 0 && amb && i > segs / 2) { const want = Math.atan2(py - y, px - x); let d = want - a; d = Math.atan2(Math.sin(d), Math.cos(d)); a += d * .035 * amb; }
        x += Math.cos(a) * len / segs; y += Math.sin(a) * len / segs; pts.push([x, y]);
      }
      for (const [wMul, col] of [[1, 'rgba(4,2,3,.96)'], [.28, `rgba(255,40,60,${.25 + .45 * k})`]]) {
        for (let i = 1; i < pts.length; i++) {
          const w = (1 - i / pts.length) * (16 + 18 * k) * wMul + .8;
          ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(pts[i - 1][0], pts[i - 1][1]); ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke();
        }
      }
      // tiny suckers along the tentacle
      ctx.fillStyle = `rgba(255,60,70,${.35 * k})`;
      for (let i = 2; i < pts.length - 2; i += 2) { ctx.beginPath(); ctx.arc(pts[i][0], pts[i][1], 1.6 + 1.4 * k, 0, 6.283); ctx.fill(); }
    }
  }

  /* ---------- the scene: everything that moves slowly ---------- */
  let scene = null, sceneAt = -1e9, sway = [0, 0];
  function paintScene(t, A, f, lv) {
    if (!scene || scene.width !== W || scene.height !== H) { scene = document.createElement('canvas'); scene.width = W; scene.height = H; }
    const g = scene.getContext('2d', { alpha: false }), step = v => Math.round(v * 10) / 10, shake = lv ? (Math.random() - .5) * 3 * lv : 0;
    sway = [Math.sin(t / 7000) * 8 + shake, Math.cos(t / 9000) * 6 - shake]; sceneAt = t;
    g.globalAlpha = 1; g.drawImage(dark(), 0, 0);
    g.globalAlpha = Math.min(1, .2 + .1 * Math.sin(t / (2100 - 1300 * lv)) + .35 * f + .35 * lv + .12 * (window.uroAmbient || 0));
    g.drawImage(glowing(A), 0, H - Math.ceil(H * .6));
    if (surv < .98) { g.globalAlpha = 1 - surv; g.drawImage(veins(A, step(f), step(lv)), sway[0] - M, sway[1] - M); } // veins fade out for survivor themes
    if (surv > .02) { g.globalAlpha = surv; g.drawImage(fog(t), 0, 0, W, H); }
  }
  // the Entity's fog rolling across the floor: it's a blur, so it's painted small and shown big
  const fog = t => picture('fog', t, Math.ceil(W / 8), Math.ceil(H / 8), g => {
    const w = W / 8, h = H / 8;
    for (let i = 0; i < 5; i++) {
      const x = w * (((i * .27 + t / (60000 + i * 9000)) % 1.4) - .2), y = h * (.62 + .1 * Math.sin(t / 8000 + i * 2)), r = Math.max(w, h) * (.28 + .06 * i);
      const c = g.createRadialGradient(x, y, 0, x, y, r); c.addColorStop(0, 'rgba(190,196,205,.05)'); c.addColorStop(1, 'rgba(190,196,205,0)');
      g.fillStyle = c; g.fillRect(0, 0, w, h);
    }
  });

  /* ---------- the quick parts; each says which spot it painted, to be cleaned up on the next frame ---------- */
  let spots = [];
  function spot(x0, y0, x1, y1) { const x = Math.max(0, Math.floor(x0)), y = Math.max(0, Math.floor(y0)), w = Math.min(W, Math.ceil(x1)) - x, h = Math.min(H, Math.ceil(y1)) - y; if (w > 0 && h > 0) spots.push([x, y, w, h]); }
  /* a pulse of light running along each vein: a bright line inside two wide faint ones */
  function drawPulses(t, lv, bright) {
    const sc = Math.max(W / 1440, H / 900), ox = (W - 1440 * sc) / 2 + sway[0], oy = (H - 900 * sc) / 2 + sway[1];
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = rgba(bright, 1);
    for (const v of VEINS) {
      const seg = 90 + 60 * lv, cyc = (7000 + v.ph * 900) / (1 + 2.5 * lv), pos = ((t + v.ph * 1000) % cyc) / cyc * (v.len + seg), from = Math.max(0, pos - seg), to = Math.min(v.len, pos);
      if (to <= from) continue;
      const point = d => { const i = Math.min(v.at.length - 1, d / 10), a = v.at[Math.floor(i)], b = v.at[Math.min(v.at.length - 1, Math.floor(i) + 1)], k = i % 1; return [ox + (a[0] + (b[0] - a[0]) * k) * sc, oy + (a[1] + (b[1] - a[1]) * k) * sc]; };
      const line = [point(from)]; for (let i = Math.floor(from / 10) + 1; i * 10 < to; i++) line.push(point(i * 10)); line.push(point(to));
      ctx.beginPath(); line.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      const w = Math.max(1.6, v.w * .45), xs = line.map(q => q[0]), ys = line.map(q => q[1]), m = (w + 16) * sc / 2 + 2;
      for (const [more, a] of [[14, .07], [6, .14], [0, .75]]) { ctx.globalAlpha = a * (1 - surv); ctx.lineWidth = (w + more) * sc; ctx.stroke(); }
      spot(Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) + m, Math.max(...ys) + m);
    }
  }
  /* survivor look: embers rising from a campfire below */
  function drawEmbers(t, A, bright) {
    const ember = picture('ember', rgba(A, 1), 32, 32, g => { g.fillStyle = rgba(bright, 1); g.shadowColor = rgba(A, 1); g.shadowBlur = 8; g.beginPath(); g.arc(16, 16, 4, 0, 6.283); g.fill(); });
    for (const e of EMBERS) {
      const life = ((t / 1000) * e.s * .09 + e.ph) % 1, y = H * (1.02 - life * 1.05), x = W * e.x + Math.sin(t / 900 * e.s + e.ph * 3) * 18 * e.s, r = e.r * 4;
      const a = surv * Math.sin(life * Math.PI) * (.55 + .45 * Math.sin(t / 120 + e.ph * 7)); if (a < .01) continue;
      ctx.globalAlpha = a; ctx.drawImage(ember, x - r, y - r, 2 * r, 2 * r); spot(x - r, y - r, x + r, y + r);
    }
  }

  function draw(t) {
    const ease = k => still() ? 1 : k; // standing still: straight to the new colours
    lvNow += ((window.uroLevel || 0) - lvNow) * ease(.06); // ease in and out of Uroboros mode
    const lv = lvNow < .01 ? 0 : lvNow;
    const th = window.uroTheme || {}, want = lv > .01 ? [215, 26, 46] : (th.rgb || [215, 26, 46]), camp = th.role === 's' && lv < .01 ? 1 : 0;
    let changing = lv > 0;
    for (let i = 0; i < 3; i++) if (cur[i] !== want[i]) { changing = true; cur[i] += (want[i] - cur[i]) * ease(.08); if (Math.abs(want[i] - cur[i]) < .5) cur[i] = want[i]; }
    if (surv !== camp) { changing = true; surv += (camp - surv) * ease(.05); if (Math.abs(camp - surv) < .01) surv = camp; }
    const A = cur, bright = A.map(v => Math.min(255, v * 1.15 + 40)), f = Math.max(0, 1 - (t - flashAt) / 900); // red flash after a click on the sunglasses
    const whole = changing || f > 0 || !!window.uroAmbient || t - sceneAt > 240 || t < sceneAt;
    ctx.globalAlpha = 1;
    if (whole) { paintScene(t, A, f, lv); ctx.drawImage(scene, 0, 0); } else for (const [x, y, w, h] of spots) ctx.drawImage(scene, x, y, w, h, x, y, w, h);
    spots = [];
    if (surv < .98) drawPulses(t, lv, bright);
    if (surv > .02) drawEmbers(t, A, bright);
    ctx.globalAlpha = 1;
    if (lv || window.uroAmbient) drawTentacles(t, lv);
    const red = .12 * f + lv * (.05 + .04 * Math.sin(t / (500 - 250 * lv)));
    if (red > 0) { ctx.fillStyle = rgba(A, red); ctx.fillRect(0, 0, W, H); }
  }

  /* ---------- when it moves ---------- */
  let here = true, until = 0, running = false, last = 0;
  const moving = t => !still() && !document.hidden && (here || t < until);
  function loop(t) {
    if (!moving(t)) { running = false; return; }
    requestAnimationFrame(loop);
    if (t - last >= 38) { last = t; draw(t); } // 25 a second
  }
  function run() { if (!running && moving(performance.now())) { running = true; requestAnimationFrame(loop); } }
  function wake() { until = performance.now() + 2500; if (still()) draw(last); else run(); }
  window.uroWake = wake;
  window.uroGlint = () => { flashAt = performance.now(); wake(); };
  function atWindow(on) { // in another window the other endless animations rest too (.away in style.css, the ring in main.js)
    if (on === here) return; here = on; run();
    document.documentElement.classList.toggle('away', !on);
  }
  addEventListener('blur', () => atWindow(false));
  for (const e of ['focus', 'pointerdown', 'keydown']) addEventListener(e, () => atWindow(true), { passive: true });
  document.addEventListener('visibilitychange', run);
  addEventListener('resize', resize);
  resize();
})();
