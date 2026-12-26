/* Builds the website (React): bundles web/ into site/js/app.js and prerenders every page to static HTML
   (site/index.html, site/uro/index.html, site/uro/download.html), so pages show instantly and React takes
   over in the browser. Run with `npm run web` (after `npm install`). site/js/release.js stays the one place
   to update for a release. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const esbuild = require('esbuild');

const root = path.join(__dirname, '..');
const site = path.join(root, 'site');
const common = { bundle: true, jsx: 'automatic', logLevel: 'warning', legalComments: 'none', nodePaths: (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean) };

const SITE = 'https://urowesk.com';

/* What search engines read: who runs the site, what Uro is, and the questions answered on a page. */
function structured(key, p, PAGES, FAQS, release) {
  const channel = { '@type': 'Person', '@id': SITE + '/#urowesk', name: 'UroWesk', url: SITE + '/', sameAs: ['https://www.youtube.com/@UroWesk', 'https://www.twitch.tv/urowesk'] };
  const out = [];
  if (key === 'home') out.push({ '@graph': [{ '@type': 'WebSite', '@id': SITE + '/#site', name: 'UroWesk', url: SITE + '/', publisher: { '@id': channel['@id'] } }, channel] });
  else out.push({ '@type': 'BreadcrumbList', itemListElement: [['UroWesk', '/'], ...(p.url.startsWith('/uro/') && key !== 'uro' ? [['Uro', '/uro/']] : []), [p.title.split(/[:|]/)[0].trim(), p.url]].map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + u })) });
  const app = { '@type': 'SoftwareApplication', name: 'Uro', applicationCategory: 'GameApplication', operatingSystem: 'Windows 10, Windows 11, Linux', softwareVersion: release.version, description: PAGES.uro.desc, url: SITE + '/uro/', downloadUrl: SITE + '/uro/download', image: SITE + '/img/share.png', author: channel, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } };
  if (key === 'uro' || key === 'dl') out.push(app);
  if (key === 'web') out.push({ '@type': 'WebApplication', name: 'Uro in your browser', applicationCategory: 'GameApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript', description: p.desc, url: SITE + p.url, author: channel, offers: app.offers });
  if (FAQS[key]) out.push({ '@type': 'FAQPage', mainEntity: FAQS[key].map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
  return out;
}

/* Uro in the browser: the app's own window (src/renderer/index.html) with web/uro-web.js in place of the Rust side. */
function webApp(html, v, ads) {
  const swap = (a, b) => { if (typeof a === 'string' ? html.split(a).length !== 2 : !a.test(html)) throw new Error('web app: not found in index.html: ' + a); html = html.replace(a, () => b); };
  const head = /[\s\S]*?<body>/, pic = 'src="icon.png"';
  swap(head, ''); swap(/<\/body>[\s\S]*$/, '');
  html = html.split(pic).join('src="../../img/icon.png"');
  swap(/<!-- core:[^\n]*\n/, `<script>window.URO_WEB = { version: '${require(path.join(root, 'package.json')).version}' };</script>\n`);
  swap('<script src="../core/tauri.js"></script>\n<!-- /core -->', '<script src="uro-web.js"></script>');
  swap('<script type="module" src="app/main.js">', '<script src="app.js">');
  html = html.replace(/<script src="(?:\.\.\/)?([\w/.-]+)"><\/script>/g, (m, f) => `<script src="${f === 'uro-web.js' ? f : '../app/' + (f.includes('/') ? f : 'renderer/' + f)}?v=${v}"></script>`);
  // what a browser can't do stays out of the way (the elements stay: app.js fills them in)
  swap('<a href="#overlay-setup">', '<a href="#overlay-setup" class="apponly">');
  swap('<div class="card stack">\n        <h3>Steam</h3>', '<div class="card stack apponly">\n        <h3>Steam</h3>');
  swap('<label class="check"><input type="checkbox" id="ntUpdate">', '<label class="check apponly"><input type="checkbox" id="ntUpdate">');
  swap('<label class="check"><input type="checkbox" id="hkOn">', '<label class="check apponly"><input type="checkbox" id="hkOn">');
  swap('<div><kbd>Ctrl Alt A</kbd><span>Adept</span></div>', '');
  swap('<h3>Hotkeys</h3>', '<h3>Keys</h3>');
  html = html.replace(/<kbd>Ctrl Alt (?:Shift )?/g, '<kbd>');
  swap('<h3>Notifications</h3>', '<h3>Notifications</h3><p class="hint">While this tab is open.</p>');
  swap('>Open folder</button>', '>Spreadsheet</button>');
  swap(/<p class="hint">Only your logs \(trials[\s\S]*?<\/p>/, '<p class="hint">Your logs are saved in this browser only, so back them up now and then. Restore reads a backup here or in the Uro app. Spreadsheet opens in Excel or Google Sheets.<span id="bkDir" hidden></span></p>');
  swap('  <figure class="quote"', '  <div class="webget"><a class="btn red" href="../download">Get the app</a><a href="../../">UroWesk home</a></div>\n  <figure class="quote"');
  const ad = ads.client && ads.slots.tool ? `<aside class="ad" aria-label="Advertisement"><small>Advertisement</small><ins class="adsbygoogle" style="display:block" data-ad-client="${ads.client}" data-ad-slot="${ads.slots.tool}" data-ad-format="auto" data-full-width-responsive="true"></ins></aside>
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ads.client}" crossorigin="anonymous"></script><script>(window.adsbygoogle = window.adsbygoogle || []).push({});</script>` : '';
  swap('</main>', `  <p class="status" id="webNote" hidden>Your browser is blocking storage, so nothing here will be saved.</p>
  ${ad}
  <footer class="webfoot"><h1>DBD win streak tracker</h1><p>Uro in your browser: free, no account. The <a href="../download">app</a> has no ads and adds hotkeys while you play, an OBS overlay, Steam adept sync and Spotify.</p><p><a href="../">About Uro</a> · <a href="../adepts/">Adept checklist</a> · <a href="../../guides/dbd-win-streak/">Win streak guide</a> · <a href="../../privacy/">Privacy</a></p><p>Fan project, not affiliated with or endorsed by Behaviour Interactive or Capcom.</p></footer>
</main>`);
  return html;
}

async function main() {
  // the browser bundle
  await esbuild.build({ ...common, entryPoints: [path.join(root, 'web/client.jsx')], outfile: path.join(site, 'js/app.js'), format: 'iife', minify: true, target: ['es2020'], define: { 'process.env.NODE_ENV': '"production"' } });

  // the prerenderer, run once in Node
  const tmp = path.join(root, 'web/.server.cjs');
  await esbuild.build({ ...common, entryPoints: [path.join(root, 'web/server.jsx')], outfile: tmp, platform: 'node', format: 'cjs', define: { 'process.env.NODE_ENV': '"production"' } });
  const { render, PAGES, FAQS } = require(tmp);
  fs.rmSync(tmp);

  // the same data the browser gets: release.js and the app's shared roster/themes
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(site, 'js/release.js'), 'utf8'), ctx);
  const release = ctx.window.URO_RELEASE;
  vm.runInNewContext(fs.readFileSync(path.join(site, 'js/ads.js'), 'utf8'), ctx);
  const ads = ctx.window.URO_ADS;
  if (ads.client && !/^ca-pub-\d{16}$/.test(ads.client)) throw new Error('site/js/ads.js: client should look like ca-pub-1234567890123456');
  globalThis.UroRoster = require(path.join(root, 'src/shared/roster.js'));
  globalThis.UroThemes = require(path.join(root, 'src/shared/themes.js'));
  globalThis.UroLogic = require(path.join(root, 'src/shared/logic.js'));

  const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const v = Date.now().toString(36); // cache-buster for the bundle and stylesheet
  const ld = o => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...o }).replace(/</g, '\\u003c')}</script>`;
  for (const [key, p] of Object.entries(PAGES)) {
    const pre = p.pre, app = key === 'web';
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.desc)}">
<link rel="canonical" href="${SITE + p.url}">
<meta property="og:type" content="website"><meta property="og:site_name" content="UroWesk"><meta property="og:url" content="${SITE + p.url}">
<meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="${esc(p.desc)}">
<meta property="og:image" content="${SITE}/img/share.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="Uro, the Dead by Daylight win streak tracker">
<meta name="twitter:card" content="summary_large_image">${ads.client ? `\n<meta name="google-adsense-account" content="${ads.client}">` : ''}
${structured(key, p, PAGES, FAQS, release).map(ld).join('\n')}
<meta name="theme-color" content="#111214">
<link rel="icon" href="${pre}img/icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Special+Elite&family=Saira+Stencil+One&family=Roboto:wght@400;700&family=Roboto+Condensed:wght@700&display=swap">
${app ? `<link rel="stylesheet" href="${pre}uro/app/renderer/style.css?v=${v}">
<link rel="stylesheet" href="uro-web.css?v=${v}">` : `<link rel="stylesheet" href="${pre}css/site.css?v=${v}">`}
</head>
<body>
${app ? webApp(fs.readFileSync(path.join(root, 'src/renderer/index.html'), 'utf8'), v, ads) : `<canvas id="bg" aria-hidden="true"></canvas>
<div id="root" data-page="${key}">${render(key, release, ads)}</div>
<script src="${pre}uro/app/shared/roster.js"></script>
<script src="${pre}uro/app/shared/themes.js"></script>
<script src="${pre}uro/app/shared/logic.js"></script>
<script>window.uroAmbient = .6; // calm Uroboros tentacles behind the whole site</script>
<script src="${pre}uro/app/renderer/bg.js"></script>
<script src="${pre}js/release.js?v=${v}"></script>
<script src="${pre}js/ads.js?v=${v}"></script>
<script src="${pre}js/app.js?v=${v}"></script>`}
</body>
</html>
`;
    fs.mkdirSync(path.dirname(path.join(site, p.out)), { recursive: true });
    fs.writeFileSync(path.join(site, p.out), html);
  }
  for (const f of ['uro-web.js', 'uro-web.css']) fs.copyFileSync(path.join(root, 'web', f), path.join(site, 'uro/web', f));
  const day = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(path.join(site, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Object.values(PAGES).map(p => `  <url><loc>${SITE + p.url}</loc><lastmod>${day}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  fs.writeFileSync(path.join(site, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  // AdSense checks this file; it only exists once ads are set up
  const adsTxt = path.join(site, 'ads.txt');
  if (ads.client) fs.writeFileSync(adsTxt, `google.com, ${ads.client.replace('ca-', '')}, DIRECT, f08c47fec0942fa0\n`); else fs.rmSync(adsTxt, { force: true });
  console.log('site/ built: ' + Object.values(PAGES).map(p => p.out).join(', ') + ', js/app.js (' + Math.round(fs.statSync(path.join(site, 'js/app.js')).size / 1024) + ' KB)');
}
main().catch(e => { console.error(e); process.exit(1); });
