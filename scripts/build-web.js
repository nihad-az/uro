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

async function main() {
  // the browser bundle
  await esbuild.build({ ...common, entryPoints: [path.join(root, 'web/client.jsx')], outfile: path.join(site, 'js/app.js'), format: 'iife', minify: true, target: ['es2020'], define: { 'process.env.NODE_ENV': '"production"' } });

  // the prerenderer, run once in Node
  const tmp = path.join(root, 'web/.server.cjs');
  await esbuild.build({ ...common, entryPoints: [path.join(root, 'web/server.jsx')], outfile: tmp, platform: 'node', format: 'cjs', define: { 'process.env.NODE_ENV': '"production"' } });
  const { render, PAGES } = require(tmp);
  fs.rmSync(tmp);

  // the same data the browser gets: release.js and the app's shared roster/themes
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(site, 'js/release.js'), 'utf8'), ctx);
  const release = ctx.window.URO_RELEASE;
  globalThis.UroRoster = require(path.join(root, 'src/shared/roster.js'));
  globalThis.UroThemes = require(path.join(root, 'src/shared/themes.js'));

  const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const v = Date.now().toString(36); // cache-buster for the bundle and stylesheet
  for (const [key, p] of Object.entries(PAGES)) {
    const pre = p.pre;
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.desc)}">
<meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="${esc(p.desc)}"><meta property="og:image" content="https://yt3.googleusercontent.com/KLM2g1Zcj-b9n5gR-j42Gv85gdBva4cQy28zxYibeXkphAsU3xY27lC-1tNyjKi_f9lleKlQ=s400-c-k-c0x00ffffff-no-rj">
<meta name="theme-color" content="#111214">
<link rel="icon" href="${pre}img/icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Special+Elite&family=Saira+Stencil+One&family=Roboto:wght@400;700&family=Roboto+Condensed:wght@700&display=swap">
<link rel="stylesheet" href="${pre}css/site.css?v=${v}">
</head>
<body>
<canvas id="bg" aria-hidden="true"></canvas>
<div id="root" data-page="${key}">${render(key, release)}</div>
<script src="${pre}uro/app/shared/roster.js"></script>
<script src="${pre}uro/app/shared/themes.js"></script>
<script src="${pre}uro/app/shared/logic.js"></script>
<script>window.uroAmbient = .6; // calm Uroboros tentacles behind the whole site</script>
<script src="${pre}uro/app/renderer/bg.js"></script>
<script src="${pre}js/release.js"></script>
<script src="${pre}js/app.js?v=${v}"></script>
</body>
</html>
`;
    fs.mkdirSync(path.dirname(path.join(site, p.out)), { recursive: true });
    fs.writeFileSync(path.join(site, p.out), html);
  }
  console.log('site/ built: ' + Object.values(PAGES).map(p => p.out).join(', ') + ', js/app.js (' + Math.round(fs.statSync(path.join(site, 'js/app.js')).size / 1024) + ' KB)');
}
main().catch(e => { console.error(e); process.exit(1); });
