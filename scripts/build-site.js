/* Builds the website's live demo: copies the real app window (src/renderer + src/shared) into
   site/uro/app/ and adds demo.js, which feeds it sample data. Run with `npm run site` after changing the app.
   The website pages themselves are React (web/), built by scripts/build-web.js. */
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const root = path.join(__dirname, '..');
const out = path.join(root, 'site', 'uro', 'app');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, 'src', 'renderer'), path.join(out, 'renderer'), { recursive: true });
// the app loads its window files one by one from the computer; on the website they travel as one small file
fs.rmSync(path.join(out, 'renderer', 'app'), { recursive: true });
esbuild.buildSync({ entryPoints: [path.join(root, 'src/renderer/app/main.js')], outfile: path.join(out, 'renderer/app.js'), bundle: true, minify: true, format: 'iife', target: 'es2020', charset: 'utf8' });
fs.cpSync(path.join(root, 'src', 'shared'), path.join(out, 'shared'), { recursive: true });

// the browser version (site/uro/web, made by build-web.js) also needs the app's engine
fs.cpSync(path.join(root, 'src', 'core'), path.join(out, 'core'), { recursive: true });
fs.rmSync(path.join(out, 'core', 'tauri.js'));

// demo data: sample codes (clearly marked, not real), queue times shaped like Dead by Queue's
const feeds = fs.readFileSync(path.join(__dirname, 'site-demo-feeds.json'), 'utf8');
const demo = fs.readFileSync(path.join(__dirname, 'site-demo.js'), 'utf8').replace('__FEEDS__', feeds);
fs.writeFileSync(path.join(out, 'renderer', 'demo.js'), demo);

const idx = path.join(out, 'renderer', 'index.html');
let html = fs.readFileSync(idx, 'utf8');
html = html.replace('<script src="../shared/roster.js"></script>', '<script src="demo.js"></script>\n<script src="../shared/roster.js"></script>');
html = html.replace(/<!-- core:[\s\S]*?<!-- \/core -->\n/, ''); // the demo has no core: demo.js stands in for it
html = html.replace('<title>Uro</title>', '<title>Uro · live demo</title>\n<meta name="robots" content="noindex">');
html = html.replace('<script type="module" src="app/main.js">', '<script src="app.js">');
fs.writeFileSync(idx, html);
console.log('site/uro/app updated from src/');
