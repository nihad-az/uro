/* Building blocks shared by every page: icons, scroll reveals, the release/OS context behind every
   download button, the live Uro window, the OBS overlay demo and the sunglasses wordmark. */
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { ICONS, MARK } from './svg.js';

export const YT = 'https://www.youtube.com/@UroWesk';
export const TW = 'https://www.twitch.tv/urowesk';
export const DC = 'https://discord.com/invite/qXVwZrDerB';
export const AV = 'https://yt3.googleusercontent.com/KLM2g1Zcj-b9n5gR-j42Gv85gdBva4cQy28zxYibeXkphAsU3xY27lC-1tNyjKi_f9lleKlQ=s160-c-k-c0x00ffffff-no-rj';
export const AVBIG = AV.replace('=s160-', '=s400-');
export const UPLOADS = 'UUFxm4NM7xel_O6JwOfPvKAg';
const ext = { target: '_blank', rel: 'noopener' };
export const extLink = ext;

export const Icon = ({ n }) => <svg viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[n] }} />;

/* ---------- site context: page, path prefix, release, visitor's OS, counts ---------- */
const Site = createContext(null);
export const useSite = () => useContext(Site);

function detectOS() {
  const p = ((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '') + ' ' + navigator.userAgent;
  if (/Android|iPhone|iPad|iPod/i.test(p)) return null; // phones: show both
  if (/Win/i.test(p)) return 'win';
  if (/Mac/i.test(p)) return 'mac'; // no Mac version: the download page says so
  if (/Linux|X11|CrOS/i.test(p)) return 'linux';
  return null;
}

async function fetchStats(REL) {
  if (REL.statsApi) { const r = await fetch(REL.statsApi.replace(/\/$/, '') + '/stats'); if (r.ok) return r.json(); }
  if (REL.repo) { // no worker: add up the GitHub release downloads directly
    const r = await fetch(`https://api.github.com/repos/${REL.repo}/releases?per_page=100`);
    if (r.ok) { let n = 0; for (const rel of await r.json()) for (const a of rel.assets || []) if (/\.(exe|zip|dmg|AppImage|deb)$/i.test(a.name)) n += a.download_count || 0; return { downloads: n }; }
  }
  return null;
}

export function SiteProvider({ page, pre, release, ads, children }) {
  // first render matches the prerendered HTML exactly; OS, newest release and counts arrive after
  const [rel, setRel] = useState({ version: release.version, base: release.base });
  const [os, setOs] = useState(null);
  const [stats, setStats] = useState(null);
  useEffect(() => {
    setOs(detectOS());
    const REL = release;
    /* Newest release straight from GitHub: when a new version is published every download button and
       version label switches to it by itself (release.js is only the fallback). */
    if (REL.repo) fetch(`https://api.github.com/repos/${REL.repo}/releases/latest`).then(r => (r.ok ? r.json() : null)).then(x => {
      if (!x || !x.tag_name) return;
      const v = String(x.tag_name).replace(/^v/, ''), names = new Set((x.assets || []).map(a => a.name));
      const mains = Object.values(REL.platforms).flatMap(p => p.files).filter(f => f.main);
      if (v === REL.version || !mains.every(f => names.has(f.file.replace('{v}', v)))) return; // not fully built yet
      setRel({ version: v, base: `https://github.com/${REL.repo}/releases/download/${x.tag_name}/` });
    }).catch(() => {});
    fetchStats(REL).then(s => s && setStats(s)).catch(() => {});
  }, []);
  const file = f => f.file.replace('{v}', rel.version);
  const href = f => (/^https?:/.test(rel.base) ? rel.base : pre + 'uro/' + rel.base) + file(f);
  const value = { page, pre, ads, os, stats, version: rel.version, platforms: release.platforms, file, href };
  return <Site.Provider value={value}>{children}</Site.Provider>;
}

/* ---------- panels slide in when they scroll into view ---------- */
export function Reveal({ as: Tag = 'div', className = '', shown = false, children, ...rest }) {
  const ref = useRef(null);
  const [inView, setIn] = useState(shown);
  useEffect(() => {
    if (inView) return;
    const el = ref.current;
    if (!('IntersectionObserver' in window)) { setIn(true); return; }
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { setIn(true); io.disconnect(); } }, { threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <Tag ref={ref} className={`${className} reveal${inView ? ' in' : ''}`} {...rest}>{children}</Tag>;
}

/* ---------- buttons that follow the visitor's OS ---------- */
export function DlButton({ className = 'btn red' }) {
  const { os, platforms, href, pre } = useSite();
  const p = os && platforms[os];
  if (p) { const f = p.files.find(x => x.main); return <a className={className} href={href(f)} download><Icon n="down" />Download for {p.name}</a>; }
  return <a className={className} href={pre + 'uro/download'}><Icon n="down" />Download Uro</a>;
}
export const Version = () => <>v{useSite().version}</>;

const fmt = n => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : n.toLocaleString('en'));
export function Counts() {
  const { stats } = useSite();
  if (!stats) return null;
  const items = [['downloads', 'downloads'], ['active30', 'players this month'], ['players', 'players all time']].filter(([k]) => typeof stats[k] === 'number');
  if (!items.length) return null;
  return <div className="counts">{items.map(([k, label]) => <span key={k}><b>{fmt(stats[k])}</b><small>{label}</small></span>)}</div>;
}

/* ---------- the real Uro window running in the browser with sample data ---------- */
export function Screen({ scene, still = false, eager = false }) {
  const { pre } = useSite();
  const ref = useRef(null), frame = useRef(null);
  const [on, setOn] = useState(eager);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!on) {
      if (!('IntersectionObserver' in window)) { setOn(true); return; }
      const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { setOn(true); io.disconnect(); } }, { rootMargin: '300px' });
      io.observe(el);
      return () => io.disconnect();
    }
    const fit = () => { if (frame.current) frame.current.style.transform = `scale(${el.clientWidth / 1360})`; };
    fit();
    const ro = 'ResizeObserver' in window ? new ResizeObserver(fit) : null;
    if (ro) ro.observe(el); else addEventListener('resize', fit);
    return () => (ro ? ro.disconnect() : removeEventListener('resize', fit));
  }, [on]);
  return (
    <div ref={ref} className={'screen' + (still ? ' static' : '')}>
      {on && <iframe ref={frame} src={`${pre}uro/app/renderer/index.html?s=${encodeURIComponent(scene)}${still ? '&still' : ''}`} title={'Uro app: ' + scene} loading="lazy" tabIndex={still ? -1 : 0} scrolling="no" onLoad={() => setLoaded(true)} />}
      {!loaded && <div className="load">Loading Uro…</div>}
    </div>
  );
}
export function AppWindow({ title = 'Uro', badge, scene, still, eager }) {
  return (
    <div className="window">
      <div className="bar"><i /><i /><i /><span>{title}</span><b>{badge}</b></div>
      <Screen scene={scene} still={still} eager={eager} />
    </div>
  );
}

/* ---------- OBS overlay demo: the app's own overlay card, with a streak that keeps climbing ---------- */
export function OverlayDemo({ id, main }) {
  const ref = useRef(null), st = useRef({ n: 0, prev: 0 });
  useEffect(() => {
    const L = window.UroLogic, host = ref.current;
    if (!L || !host) return;
    const s = st.current;
    const draw = () => {
      const now = Date.now(), ms = [], m = main || null, r = m && m[0] === 's' ? 's' : 'k';
      for (let i = 0; i < s.n; i++) ms.push({ t: now - (s.n - i) * 60000, r, c: m || 'k20', k: 4, e: true, a: false });
      const state = L.normState({ settings: { main: m ? { role: m[0], id: m } : {}, last: m ? { [m[0]]: m } : { k: 'k20' }, ov: { role: 'auto', best: true, today: true } } });
      host.innerHTML = L.overlayHTML({ matches: ms, state }, id, { uro: false, n: s.prev, r });
      s.prev = s.n;
    };
    draw();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => { s.n = s.n >= 12 ? 0 : s.n + 1; draw(); }, 2400);
    return () => clearInterval(t);
  }, [main]);
  return <div className="ovhost" id={id} ref={ref} />;
}

export function Gauge() {
  const ref = useRef(null);
  useEffect(() => {
    const L = window.UroLogic;
    if (!L) return;
    let n = 3, p = 3;
    const g = () => { ref.current.innerHTML = L.gaugeSVG(n, 'fg', { prev: p }); p = n; };
    g();
    const t = setInterval(() => { n = n >= 10 ? 1 : n + 1; g(); }, 2000);
    return () => clearInterval(t);
  }, []);
  return <svg className="gauge" ref={ref} viewBox="0 0 220 220" aria-hidden="true" />;
}

/* ---------- the URO wordmark: click flashes the shades, seven quick clicks = 7 seconds of Uroboros ---------- */
let clicks = [], eggT = [];
function egg() {
  const b = document.body;
  eggT.forEach(clearTimeout);
  b.classList.remove('uro-out'); b.classList.add('uro'); window.uroLevel = 0.85; b.style.setProperty('--lv', '.85');
  eggT = [
    setTimeout(() => { window.uroLevel = 0; b.style.setProperty('--lv', '0'); }, 7000),
    setTimeout(() => { b.classList.add('uro-out'); b.classList.remove('uro'); }, 9600),
    setTimeout(() => b.classList.remove('uro-out'), 11800)
  ];
}
export function Wordmark() {
  const ref = useRef(null);
  const click = () => {
    const m = ref.current;
    m.classList.remove('flash'); void m.getBoundingClientRect(); m.classList.add('flash');
    if (window.uroGlint) window.uroGlint();
    const now = Date.now();
    clicks = (clicks.length && now - clicks[clicks.length - 1] < 700 ? clicks : []).concat(now);
    if (clicks.length >= 7) { clicks = []; egg(); }
  };
  return (
    <button className="wordmark" id="mark" ref={ref} type="button" aria-label="Uro: click the sunglasses" onClick={click}>
      <svg viewBox="0 14 220 86" aria-hidden="true" dangerouslySetInnerHTML={{ __html: MARK }} />
    </button>
  );
}

/* ---------- Twitch player (Twitch needs the site's own domain in the link) ---------- */
export function TwitchPlayer({ channel }) {
  const [host, setHost] = useState(undefined);
  useEffect(() => setHost(location.hostname || ''), []);
  if (host === '') return <div className="off">Watch at <a href={'https://www.twitch.tv/' + channel} {...ext}>twitch.tv/{channel}</a></div>;
  return <iframe src={host ? `https://player.twitch.tv/?channel=${channel}&parent=${host}&muted=true&autoplay=false` : undefined} title="UroWesk on Twitch" loading="lazy" allowFullScreen />;
}

/* ---------- an ad (Google AdSense, set up in site/js/ads.js; nothing at all until then) ---------- */
export function Ad({ slot }) {
  const { ads } = useSite(), ref = useRef(null), id = ads && ads.client && ads.slots && ads.slots[slot];
  useEffect(() => {
    if (!id || !ref.current || ref.current.dataset.on) return;
    ref.current.dataset.on = '1';
    if (!document.getElementById('adsbygoogle')) {
      const s = document.createElement('script'); s.id = 'adsbygoogle'; s.async = true; s.crossOrigin = 'anonymous';
      s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(ads.client);
      document.head.appendChild(s);
    }
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  }, [id]);
  if (!id) return null;
  return (
    <aside className="ad" aria-label="Advertisement">
      <small>Advertisement</small>
      <ins ref={ref} className="adsbygoogle" style={{ display: 'block' }} data-ad-client={ads.client} data-ad-slot={id} data-ad-format="auto" data-full-width-responsive="true" />
    </aside>
  );
}
