/* urowesk.com: download buttons for the visitor's OS, the live app frames, the OBS overlay demo,
   theme swatches, scroll reveals and the sunglasses easter egg. Uses the app's own shared code. */
(function () {
  const $ = (s, el) => (el || document).querySelector(s), $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  const JS = new URL('.', document.currentScript.src), URO = new URL('../uro/', JS); // works from any page of the site
  const REL = window.URO_RELEASE, L = window.UroLogic, T = window.UroThemes, R = window.UroRoster;
  const ICON = {
    win: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 5.2 10.4 4v7.3H3zM11.4 3.9 21 2.5v8.8h-9.6zM3 12.6h7.4V20L3 18.8zm8.4 0H21v8.9l-9.6-1.4z"/></svg>',
    linux: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2c-2.2 0-3.6 1.8-3.6 4.3 0 1.3.3 2.2-.4 3.4C6.9 11.6 5 13.9 5 16.6c0 .6.1 1.1.3 1.6-.6.3-1.3.6-1.3 1.3 0 .9 1.6 1 2.6 1.4 1 .5 1.6 1.1 2.6 1.1.8 0 1.3-.4 1.6-.9h2.4c.3.5.8.9 1.6.9 1 0 1.6-.6 2.6-1.1 1-.4 2.6-.5 2.6-1.4 0-.7-.7-1-1.3-1.3.2-.5.3-1 .3-1.6 0-2.7-1.9-5-3-6.9-.7-1.2-.4-2.1-.4-3.4C15.6 3.8 14.2 2 12 2zm-1.4 3.6c.4 0 .7.5.7 1.1s-.3 1.1-.7 1.1-.7-.5-.7-1.1.3-1.1.7-1.1zm2.8 0c.4 0 .7.5.7 1.1s-.3 1.1-.7 1.1-.7-.5-.7-1.1.3-1.1.7-1.1zM12 8.4c.8 0 1.9.5 1.9.9s-1.1 1-1.9 1-1.9-.6-1.9-1 1.1-.9 1.9-.9z"/></svg>',
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0 5-5m-5 5-5-5M4 20h16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  /* ---------- which computer is this? ---------- */
  function detectOS() {
    const p = ((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '') + ' ' + navigator.userAgent;
    if (/Android|iPhone|iPad|iPod/i.test(p)) return null; // phones: show both
    if (/Win/i.test(p)) return 'win';
    if (/Mac/i.test(p)) return 'mac'; // no Mac version: the page says so
    if (/Linux|X11|CrOS/i.test(p)) return 'linux';
    return null;
  }
  const os = detectOS();
  const href = f => new URL(REL.base + f.file.replace('{v}', REL.version), URO).href;
  const fname = f => f.file.replace('{v}', REL.version);

  function fillLinks() {
    // every "Download" button on the site points at the visitor's best file (or the download page)
    $$('[data-dl]').forEach(a => {
      const p = os && REL.platforms[os];
      if (p) { const f = p.files.find(x => x.main); a.href = href(f); a.setAttribute('download', ''); a.innerHTML = `${ICON.down}Download for ${p.name}`; }
      else { a.href = new URL('download.html', URO).href; a.innerHTML = `${ICON.down}Download Uro`; }
    });
    $$('[data-version]').forEach(e => { e.textContent = 'v' + REL.version; });

    // download page: the big card for this OS and one card per platform
    const primary = $('#primary');
    if (primary) {
      const p = os && REL.platforms[os];
      if (p) {
        $('#pOS').innerHTML = `${ICON[os]} ${p.name} detected`;
        $('#pRow').innerHTML = p.files.map(f => `<a class="btn ${f.main ? 'red' : ''}" href="${href(f)}" download>${ICON.down}${f.kind} <small>${f.ext}</small></a>`).join('');
        $('#pMeta').innerHTML = `Uro v${REL.version} · ${p.note} · <a href="#all">Other systems</a>`;
      } else if (os === 'mac') {
        $('#pOS').textContent = 'No Mac version';
        $('#pRow').innerHTML = '<a class="btn red" href="#all">Windows and Linux downloads</a>';
        $('#pMeta').textContent = 'Uro is for Windows and Linux. On a Mac you can still try the live demo on the Uro page.';
      } else {
        $('#pOS').textContent = 'Pick your system below';
        $('#pRow').innerHTML = '<a class="btn red" href="#all">See all downloads</a>';
        $('#pMeta').textContent = 'Uro is a desktop app for Windows and Linux.';
      }
    }
    $$('.plat').forEach(card => {
      const key = card.dataset.os, p = REL.platforms[key];
      card.classList.toggle('me', key === os);
      if (!$('h3 svg', card)) $('h3', card).insertAdjacentHTML('afterbegin', ICON[key]);
      $('.note', card).textContent = p.note;
      $('.fl', card).innerHTML = p.files.map(f => `<a class="fbtn${f.main ? ' main' : ''}" href="${href(f)}" download title="${fname(f)}"><span class="ext">${f.ext}</span><span><b>${f.kind}</b><small>${f.hint}</small></span>${ICON.down}</a>`).join('');
    });
  }
  fillLinks();
  $$('[data-yt]').forEach(a => { a.href = REL.youtube; });

  /* Newest release, straight from GitHub: when a new version is published, every download button and
     version label on the site switches to it by itself (release.js is only the fallback). */
  if (REL.repo && $('[data-dl], #primary, [data-version]')) {
    fetch(`https://api.github.com/repos/${REL.repo}/releases/latest`).then(r => r.ok ? r.json() : null).then(rel => {
      if (!rel || !rel.tag_name) return;
      const v = String(rel.tag_name).replace(/^v/, ''), names = new Set((rel.assets || []).map(x => x.name));
      const all = Object.values(REL.platforms).flatMap(p => p.files);
      if (v === REL.version || !all.filter(f => f.main).every(f => names.has(f.file.replace('{v}', v)))) return; // not fully built yet
      REL.version = v; REL.base = `https://github.com/${REL.repo}/releases/download/${rel.tag_name}/`;
      fillLinks();
    }).catch(() => {});
  }

  $$('[data-platform-icons]').forEach(e => { e.insertAdjacentHTML('afterbegin', ICON.win + ICON.linux); });

  /* ---------- live app frames (the real Uro window running in the browser) ---------- */
  const fit = sc => { const f = $('iframe', sc); if (f) f.style.transform = `scale(${sc.clientWidth / 1360})`; };
  const ro = 'ResizeObserver' in window ? new ResizeObserver(es => es.forEach(e => fit(e.target))) : null;
  function mount(sc) {
    if ($('iframe', sc)) return;
    const f = document.createElement('iframe');
    f.src = `${new URL('app/renderer/index.html', URO).href}?s=${encodeURIComponent(sc.dataset.scene)}${sc.classList.contains('static') ? '&still' : ''}`;
    f.title = 'Uro app: ' + sc.dataset.scene; f.loading = 'lazy'; f.tabIndex = sc.classList.contains('static') ? -1 : 0;
    f.setAttribute('scrolling', 'no');
    f.onload = () => { const l = $('.load', sc); if (l) l.remove(); };
    sc.appendChild(f); fit(sc); if (ro) ro.observe(sc);
  }
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { mount(e.target); io.unobserve(e.target); } }), { rootMargin: '300px' }) : null;
  $$('.screen[data-scene]').forEach(sc => { sc.insertAdjacentHTML('beforeend', '<div class="load">Loading Uro…</div>'); io ? io.observe(sc) : mount(sc); });
  addEventListener('resize', () => $$('.screen').forEach(fit));

  // gallery: click a screenshot to open it full size, and it's interactive there
  $$('.shots figure').forEach(fig => fig.addEventListener('click', () => {
    const scene = $('.screen', fig).dataset.scene, box = document.createElement('div');
    box.className = 'lightbox'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Uro live demo');
    box.innerHTML = `<button class="x" type="button" aria-label="Close">×</button><div class="window"><div class="bar"><i></i><i></i><i></i><span>Uro</span><b>Live demo · sample data</b></div><div class="screen" data-scene="${scene}"></div></div>`;
    document.body.appendChild(box); mount($('.screen', box));
    const close = () => { box.remove(); removeEventListener('keydown', esc); };
    const esc = e => { if (e.key === 'Escape') close(); };
    box.addEventListener('click', e => { if (e.target === box || e.target.closest('.x')) close(); });
    addEventListener('keydown', esc);
  }));

  /* ---------- OBS overlay demo: the real overlay card, a streak that keeps climbing ---------- */
  function overlayDemo(host, mainId) {
    if (!host || !L) return;
    let n = 0, prev = 0, main = mainId || null;
    const data = () => {
      const now = Date.now(), ms = [];
      for (let i = 0; i < n; i++) ms.push({ t: now - (n - i) * 60000, r: main && main[0] === 's' ? 's' : 'k', c: main || 'k20', k: 4, e: true, a: false });
      return { matches: ms, state: L.normState({ settings: { main: main ? { role: main[0], id: main } : {}, last: main ? { [main[0]]: main } : { k: 'k20' }, ov: { role: 'auto', best: true, today: true } } }) };
    };
    const draw = () => { host.innerHTML = L.overlayHTML(data(), host.id, { uro: false, n: prev, r: main && main[0] === 's' ? 's' : 'k' }); prev = n; };
    draw();
    host._set = id => { main = id; prev = n; draw(); };
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setInterval(() => { n = n >= 12 ? 0 : n + 1; draw(); }, 2400);
  }
  overlayDemo($('#ovDemo'));
  overlayDemo($('#themeDemo'), 'k3');

  // feature card: the liquid streak ring on its own
  const fg = $('#fGauge');
  if (fg && L) { let n = 3, p = 3; const g = () => { fg.innerHTML = L.gaugeSVG(n, 'fg', { prev: p }); p = n; }; g(); setInterval(() => { n = n >= 10 ? 1 : n + 1; g(); }, 2000); }

  // theme swatches recolour the overlay card next to them
  const sw = $('#swatches');
  if (sw && T) {
    const picks = ['k3', 'k12', 'k22', 'k20', 'k6', 'k14', 's4', 's25', 's8', 's39', 's53', 's31'];
    sw.innerHTML = picks.map((id, i) => { const t = T.theme(id); return `<button type="button" class="sw" data-id="${id}" aria-pressed="${i === 0}" style="--a:${t.a};--b:${t.b}"><i></i>${R.cname(id).replace(/^The /, '')}</button>`; }).join('');
    sw.addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (!b) return; $$('.sw', sw).forEach(x => x.setAttribute('aria-pressed', x === b)); $('#themeDemo')._set(b.dataset.id); });
  }

  /* ---------- download and player counts ---------- */
  const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : n.toLocaleString('en');
  async function stats() {
    if (REL.statsApi) { const r = await fetch(REL.statsApi.replace(/\/$/, '') + '/stats'); if (r.ok) return r.json(); }
    if (REL.repo) { // no worker yet: add up the GitHub release downloads directly
      const r = await fetch(`https://api.github.com/repos/${REL.repo}/releases?per_page=100`);
      if (r.ok) { let n = 0; for (const rel of await r.json()) for (const a of rel.assets || []) if (/\.(exe|zip|dmg|AppImage|deb)$/i.test(a.name)) n += a.download_count || 0; return { downloads: n }; }
    }
    return null;
  }
  if ($('[data-stats]')) stats().then(s => {
    if (!s) return;
    $$('[data-stat]').forEach(e => { const v = s[e.dataset.stat]; if (typeof v === 'number') { e.textContent = fmt(v); e.closest('[data-stat-wrap]') && (e.closest('[data-stat-wrap]').hidden = false); } });
    $$('[data-stats]').forEach(e => { e.hidden = !$$('[data-stat-wrap]', e).some(w => !w.hidden); });
  }).catch(() => {});

  /* ---------- Twitch player (Twitch needs the site's own domain in the link) ---------- */
  $$('iframe[data-twitch]').forEach(f => {
    const host = location.hostname;
    if (host) f.src = `https://player.twitch.tv/?channel=${f.dataset.twitch}&parent=${host}&muted=true&autoplay=false`;
    else f.outerHTML = `<div class="off">Watch at <a href="https://www.twitch.tv/${f.dataset.twitch}" target="_blank" rel="noopener">twitch.tv/${f.dataset.twitch}</a></div>`;
  });

  /* ---------- a Wesker line in the menu, like the app ---------- */
  const LINES = ['Seven minutes. Seven minutes is all I can spare to play with you.', 'Complete global saturation.', 'Your future hinges upon this fight.', 'Just accept your fate!', 'There’s no point in hiding.', 'You’re merely postponing the inevitable!'];
  const qq = $('#quip'); if (qq) qq.textContent = LINES[Math.floor(Math.random() * LINES.length)];

  /* ---------- reveal on scroll ---------- */
  const rv = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); rv.unobserve(e.target); } }), { threshold: .12 }) : null;
  $$('.reveal').forEach(el => rv ? rv.observe(el) : el.classList.add('in'));

  /* ---------- the sunglasses: click to flash, seven quick clicks = 7 seconds of Uroboros, then it eases back ---------- */
  const mark = $('#mark'); let clicks = [], eggT = [];
  function egg() {
    const b = document.body; eggT.forEach(clearTimeout); b.classList.remove('uro-out'); b.classList.add('uro'); window.uroLevel = .85; b.style.setProperty('--lv', '.85');
    eggT = [
      setTimeout(() => { window.uroLevel = 0; b.style.setProperty('--lv', '0'); }, 7000),
      setTimeout(() => { b.classList.add('uro-out'); b.classList.remove('uro'); }, 9600),
      setTimeout(() => b.classList.remove('uro-out'), 11800)
    ];
  }
  if (mark) mark.addEventListener('click', () => {
    mark.classList.remove('flash'); void mark.getBoundingClientRect(); mark.classList.add('flash'); if (window.uroGlint) window.uroGlint();
    const now = Date.now(); clicks = (clicks.length && now - clicks[clicks.length - 1] < 700 ? clicks : []).concat(now);
    if (clicks.length >= 7) { clicks = []; egg(); }
  });
})();
