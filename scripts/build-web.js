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
    const pre = p.pre;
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
<link rel="stylesheet" href="${pre}css/site.css?v=${v}">
</head>
<body>
<canvas id="bg" aria-hidden="true"></canvas>
<div id="root" data-page="${key}">${render(key, release, ads)}</div>
<script src="${pre}uro/app/shared/roster.js"></script>
<script src="${pre}uro/app/shared/themes.js"></script>
<script src="${pre}uro/app/shared/logic.js"></script>
<script>window.uroAmbient = .6; // calm Uroboros tentacles behind the whole site</script>
<script src="${pre}uro/app/renderer/bg.js"></script>
<script src="${pre}js/release.js?v=${v}"></script>
<script src="${pre}js/ads.js?v=${v}"></script>
<script src="${pre}js/app.js?v=${v}"></script>
</body>
</html>
`;
    fs.mkdirSync(path.dirname(path.join(site, p.out)), { recursive: true });
    fs.writeFileSync(path.join(site, p.out), html);
  }
  const day = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(path.join(site, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Object.values(PAGES).map(p => `  <url><loc>${SITE + p.url}</loc><lastmod>${day}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  fs.writeFileSync(path.join(site, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  // AdSense checks this file; it only exists once ads are set up
  const adsTxt = path.join(site, 'ads.txt');
  if (ads.client) fs.writeFileSync(adsTxt, `google.com, ${ads.client.replace('ca-', '')}, DIRECT, f08c47fec0942fa0\n`); else fs.rmSync(adsTxt, { force: true });
  console.log('site/ built: ' + Object.values(PAGES).map(p => p.out).join(', ') + ', js/app.js (' + Math.round(fs.statSync(path.join(site, 'js/app.js')).size / 1024) + ' KB)');
}
main().catch(e => { console.error(e); process.exit(1); });
