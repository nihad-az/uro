/* Animated background: charcoal, a breathing glow from below, and Uroboros veins that sway
   slowly while pulses of light travel along them. Clicking the URO sunglasses flashes it.
   Themes (window.uroTheme, set by app.js): killer mains get veins in their colour; survivor mains get
   drifting fog and campfire embers instead. Uroboros mode always turns everything Wesker red. */
(function () {
  const cv = document.getElementById('bg');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const still = !!window.__uroStill || matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, dpr = 1, flashAt = -1e9, lvNow = 0;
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
  const VEINS = D.map(([d, w, ph]) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); svg.appendChild(p); return { p: new Path2D(d), w, ph, len: p.getTotalLength() || 1500 }; });
  svg.remove();

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    if (still) draw(0);
  }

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

  /* survivor look: the Entity's fog rolling across the floor, embers rising from a campfire below */
  function drawCamp(t, k, A, bright) {
    for (let i = 0; i < 5; i++) {
      const x = W * (((i * .27 + t / (60000 + i * 9000)) % 1.4) - .2), y = H * (.62 + .1 * Math.sin(t / 8000 + i * 2)), r = Math.max(W, H) * (.28 + .06 * i);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(190,196,205,${.05 * k})`); g.addColorStop(1, 'rgba(190,196,205,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    for (const e of EMBERS) {
      const life = ((t / 1000) * e.s * .09 + e.ph) % 1, y = H * (1.02 - life * 1.05), x = W * e.x + Math.sin(t / 900 * e.s + e.ph * 3) * 18 * e.s;
      const a = k * Math.sin(life * Math.PI) * (.55 + .45 * Math.sin(t / 120 + e.ph * 7));
      ctx.fillStyle = rgba(bright, Math.max(0, a)); ctx.shadowColor = rgba(A, 1); ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(x, y, e.r, 0, 6.283); ctx.fill();
    }
    ctx.shadowBlur = 0;
  }

  function draw(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lvNow += ((window.uroLevel || 0) - lvNow) * .06; // ease in and out of Uroboros mode
    const lv = lvNow < .01 ? 0 : lvNow;
    const th = window.uroTheme || {}, want = lv > .01 ? [215, 26, 46] : (th.rgb || [215, 26, 46]);
    for (let i = 0; i < 3; i++) cur[i] += (want[i] - cur[i]) * .08;
    surv += ((th.role === 's' && lv < .01 ? 1 : 0) - surv) * .05;
    const A = cur, bright = A.map(v => Math.min(255, v * 1.15 + 40));
    const base = ctx.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, '#141518'); base.addColorStop(1, '#0c0d0f');
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    const f = Math.max(0, 1 - (t - flashAt) / 900); // red flash after a click on the sunglasses
    const glow = .2 + .1 * Math.sin(t / (2100 - 1300 * lv)) + .35 * f + .35 * lv + .12 * (window.uroAmbient || 0);
    const lg = ctx.createLinearGradient(0, H, 0, H * .4);
    lg.addColorStop(0, rgba(A, glow)); lg.addColorStop(.4, rgba(A, glow * .3, .55)); lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);

    const sc = Math.max(W / 1440, H / 900), ox = (W - 1440 * sc) / 2, oy = (H - 900 * sc) / 2;
    const shake = lv ? (Math.random() - .5) * 3 * lv : 0;
    ctx.save(); ctx.translate(ox + Math.sin(t / 7000) * 8 * sc + shake, oy + Math.cos(t / 9000) * 6 * sc - shake); ctx.scale(sc, sc);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const vk = 1 - surv; // veins fade out for survivor themes
    for (const v of vk > .02 ? VEINS : []) {
      ctx.setLineDash([]);
      ctx.strokeStyle = rgba(A, (.45 + .4 * Math.max(f, lv)) * vk, .45 + .55 * Math.max(f, lv * .6)); ctx.lineWidth = v.w * (1 + .8 * lv); ctx.stroke(v.p);
      // a pulse of light running along the vein
      const seg = 90 + 60 * lv, cyc = (7000 + v.ph * 900) / (1 + 2.5 * lv), pos = ((t + v.ph * 1000) % cyc) / cyc * (v.len + seg);
      ctx.setLineDash([seg, v.len + seg]); ctx.lineDashOffset = -pos + seg;
      ctx.shadowColor = rgba(bright, 1); ctx.shadowBlur = 16;
      ctx.strokeStyle = rgba(bright, .75 * vk); ctx.lineWidth = Math.max(1.6, v.w * .45); ctx.stroke(v.p);
      ctx.shadowBlur = 0;
    }
    ctx.restore(); ctx.setLineDash([]);
    if (surv > .02) drawCamp(t, surv, A, bright);
    if (lv || window.uroAmbient) drawTentacles(t, lv);
    const red = .12 * f + lv * (.05 + .04 * Math.sin(t / (500 - 250 * lv)));
    if (red > 0) { ctx.fillStyle = rgba(A, red); ctx.fillRect(0, 0, W, H); }
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.max(W, H) * .8);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.6)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }

  let fpsT = 0;
  function loop(t) { requestAnimationFrame(loop); if (document.hidden || t - fpsT < 33) return; fpsT = t; draw(t); }
  window.uroGlint = () => { flashAt = performance.now(); if (still) draw(flashAt); };
  addEventListener('resize', resize);
  resize();
  if (!still) requestAnimationFrame(loop);
})();
