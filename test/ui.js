/* Clicks through Uro like a player would, in a real browser: every tab, logging, themes, the Randomizer, backups,
   the Spotify panel and the OBS overlay. Any error in the window fails it. The release workflow runs this before it
   builds anything.
   Uro runs here as its browser version (web/uro-web.js in place of the Rust side); nothing goes online.
   Run: npm run test:ui (needs Google Chrome or Chromium; or its path in UI_BROWSER). */
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright-core');
const L = require('../src/shared/logic');
const dbd = require('./samples/dbd');

const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
let overlay = null; const viewers = []; // what the overlay page is sent, and who's watching
const push = to => (to || viewers).forEach(r => r.write(`data: ${JSON.stringify(L.overlayData(overlay))}\n\n`));
const server = http.createServer((q, r) => {
  const url = decodeURIComponent(q.url.split('?')[0]);
  if (/^\/(icon|portrait)\//.test(url)) { r.writeHead(200, { 'Content-Type': 'image/png' }).end(fs.readFileSync(path.join(root, 'src/renderer/icon.png'))); return; }
  if (url === '/events') { r.writeHead(200, { 'Content-Type': 'text/event-stream' }); viewers.push(r); push([r]); return; }
  const f = path.join(root, url.startsWith('/web/') ? url : '/src' + url);
  if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404).end(); return; }
  let body = fs.readFileSync(f);
  if (url === '/renderer/index.html' && q.url.includes('?app')) body = String(body).replace('../core/tauri.js', '/web/uro-web.js');
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }).end(body);
});

const errors = [];
(async () => {
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const site = 'http://127.0.0.1:' + server.address().port, browser = await chromium.launch(process.env.UI_BROWSER ? { executablePath: process.env.UI_BROWSER } : { channel: 'chrome' });
  let n = 0;
  async function open(url, setup, arg) {
    const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, bypassCSP: true }), p = await c.newPage();
    p.setDefaultTimeout(8000);
    p.on('pageerror', e => errors.push(e.stack)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await c.route(/^https:/, r => { // game data and codes: samples; everything else is offline
      const f = (/uro\/data\/(\w+)\.json$/.exec(r.request().url()) || [])[1], day = 86400, now = Math.floor(Date.now() / 1000);
      const body = f === 'codes' ? { list: [{ code: 'TESTCODE', reward: 'A charm', desc: '', expires: 'January 1 2030', types: ['charm'], isNew: true }] } : f === 'shrine' ? { ...dbd.shrine, start: now - day, end: now + 4 * day } : dbd[f];
      return body ? r.fulfill({ headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) }) : r.abort();
    });
    await p.addInitScript(() => { window.URO_WEB = { version: 'test' }; });
    if (setup) await p.addInitScript(setup, arg);
    await p.goto(site + url); return p;
  }
  const test = async (name, fn) => { await fn(); await new Promise(ok => setTimeout(ok, 50)); assert.deepStrictEqual(errors, [], name); n++; console.log('  ok  ' + name); };
  const go = async (p, tab) => { await p.evaluate(t => { location.hash = t; }, tab); await p.waitForSelector(`#v-${tab}:not([hidden])`); };
  const kept = p => p.evaluate(() => window.uro.get().then(d => ({ matches: d.matches, state: d.state })));
  const until = async (fn, want, what) => { let got; for (let i = 0; i < 60; i++) { got = await fn(); if (got === want) return; await new Promise(ok => setTimeout(ok, 50)); } assert.strictEqual(got, want, what); };

  console.log('the window');
  const p = await open('/renderer/index.html?app');
  const streak = () => p.textContent('#gauge .num');

  await test('every tab opens and shows something', async () => {
    await p.waitForSelector('#res button');
    for (const a of await p.$$eval('#nav a', l => l.map(x => x.getAttribute('href').slice(1)))) { await go(p, a); assert.ok((await p.innerText('#v-' + a)).trim().length > 20, a + ' is empty'); }
    await go(p, 'log');
  });
  await test('logging: buttons, keys, undo, delete', async () => {
    await p.click('#res [data-v="4"]'); await until(streak, '1'); await p.keyboard.press('3'); await until(streak, '2');
    await p.keyboard.press('0'); await until(streak, '0'); await p.keyboard.press('u'); await until(streak, '2');
    await p.click('#recent [data-del]'); await until(streak, '1'); assert.strictEqual((await kept(p)).matches.length, 1);
  });
  await test('picking a killer, 2v8, squads, survivors', async () => {
    await p.click('#charBtn'); await p.fill('#pkFind', 'nurse'); await p.keyboard.press('Enter'); await until(() => p.textContent('#charBtn b'), 'The Nurse'); await until(streak, '0');
    await p.click('#mode [data-m=duo]'); await p.fill('#duoName', 'Meg'); await p.press('#duoName', 'Tab'); await p.click('#res [data-v="7"]'); await until(streak, '1');
    await p.click('#role [data-r=s]'); await p.click('#res [data-v="1"]'); await until(streak, '1');
    await p.click('#mode [data-m=squad]'); await p.fill('#squadNames', 'Ace, Kate'); await p.press('#squadNames', 'Tab'); await p.click('#res [data-v="3"]'); await until(streak, '1');
    const m = (await kept(p)).matches; assert.deepStrictEqual(m.map(x => x.mode || 'solo'), ['solo', 'duo', 'solo', 'squad']); assert.strictEqual(m[1].p, 'Meg');
  });
  await test('streaks: bringing in old ones, sorting, playing one', async () => {
    await go(p, 'streaks'); await p.click('#skRole [data-r=k]'); await p.click('#skEdit');
    await p.fill('[data-imp=k7][data-k=cur]', '9'); await p.fill('[data-imp=k7][data-k=best]', '31'); await p.click('#skSave');
    await until(() => p.textContent('#skList .sk:first-child .cur b'), '9'); assert.strictEqual(await p.locator('#skList .sk').count(), await p.evaluate(() => window.UroRoster.ids('k').length));
    await p.selectOption('#skSort', 'name'); await p.click('#skRole [data-r=q]'); assert.match(await p.innerText('#skList'), /Ace, Kate/);
    await p.click('#skRole [data-r=k]'); await p.click('[data-play=k7]'); await until(streak, '9'); await p.click('#res [data-v="4"]'); await until(streak, '10');
  });
  await test('stats', async () => {
    await go(p, 'streaks'); await p.click('#skPage [data-p=stats]'); await p.waitForSelector('#stList .sr'); assert.match(await p.innerText('#stTiles'), /100%/); assert.strictEqual(await p.locator('#stBars div').count(), 5);
    await p.click('#stRole [data-r=s]'); await p.selectOption('#stSort', 'rate'); assert.match(await p.innerText('#stTiles'), /escape rate/i);
  });
  await test('challenges: making one, finishing it, deleting it', async () => {
    await p.click('#skPage [data-p=challenges]'); await p.click('#chAll'); await p.click('#chWho [data-w=some]'); await p.click('[data-chc=k3]'); await p.click('[data-chc=k7]'); await p.fill('#chName', 'Two of them'); await p.click('#chForm [type=submit]');
    await until(() => p.textContent('.ch .chn'), '0of 2'); assert.ok((await kept(p)).state.active);
    for (const id of ['k3', 'k7']) { await go(p, 'streaks'); await p.click(`#chList [data-play=${id}]`); await p.waitForSelector('#v-log:not([hidden])'); await p.click('#res [data-v="4"]'); }
    await until(() => p.textContent('#toast'), 'Win · Challenge complete: Two of them'); await go(p, 'streaks'); await p.waitForSelector('.ch.done');
    await p.click('[data-chdel]'); await p.click('[data-chdel]'); await until(() => p.locator('.ch').count(), 0); await p.click('#skPage [data-p=streaks]');
  });
  await test('sharing the ring as a picture', async () => {
    await go(p, 'log'); await p.click('#shareBtn'); const before = (await kept(p)).matches.length; await p.keyboard.press('4'); // no logging behind it
    const [f] = await Promise.all([p.waitForEvent('download'), p.click('#shSave')]); assert.match(f.suggestedFilename(), /^uro-.+-streak-\d+\.png$/); assert.ok(fs.statSync(await f.path()).size > 20000);
    await p.keyboard.press('Escape'); await p.waitForSelector('#share', { state: 'hidden' }); assert.strictEqual((await kept(p)).matches.length, before);
  });
  await test('adepts and codes', async () => {
    await go(p, 'adepts'); await p.click('[data-ad=k7]'); await until(() => p.getAttribute('[data-ad=k7]', 'aria-pressed'), 'true');
    await p.click('#adeptFilter [data-f=left]'); await until(() => p.locator('[data-ad=k7]').count(), 0);
    await go(p, 'codes'); await p.click('[data-open=TESTCODE]'); await p.click('[data-red=TESTCODE]'); await until(async () => (await kept(p)).state.redeemed.TESTCODE, true);
  });
  await test('the Randomizer: rolling, locking, choosing', async () => {
    await go(p, 'builds'); await p.click('#bRole [data-r=k]'); await p.waitForSelector('#build .bslot.perk');
    await p.click('#build [data-lock=p0]'); const first = await p.textContent('[data-slot=p0] b'); await p.click('#roll'); await p.click('#roll'); assert.strictEqual(await p.textContent('[data-slot=p0] b'), first);
    await p.click('[data-slot=p1] b'); await p.click('#pkGrid [data-pk]:not(.off):not(.on)'); await p.waitForSelector('[data-slot=p1].kept');
    await p.click('#bRole [data-r=s]'); await p.waitForSelector('#build.s .bslot.item'); await p.click('#bClear');
    const names = await p.locator('#build .bslot.perk > b').allTextContents(); await until(async () => ((await kept(p)).state.build || { perks: [] }).perks.map(x => x.n).join(), names.join()); // kept for the overlay and the next start
    await p.reload(); await p.waitForSelector('#build.s .bslot.perk'); assert.deepStrictEqual(await p.locator('#build .bslot.perk > b').allTextContents(), names);
  });
  await test('themes: a main, your own colours, the moving background', async () => {
    await go(p, 'theme'); await p.click('#mainRoleSeg [data-m=s]'); await p.click('[data-main=s2]'); await p.waitForSelector('body.themed.t-s');
    await p.click('#cuBg [data-v=k]'); await p.waitForSelector('body.themed.t-k'); await p.uncheck('#bgMove'); await until(() => p.evaluate(() => window.uroStill), true);
    await p.click('#mainRoleSeg [data-m=""]'); await p.uncheck('#cuOn'); await p.waitForSelector('body:not(.themed)');
  });
  await test('the subscribe / follow animation', async () => {
    await go(p, 'overlay-setup'); for (const s of ['today', 'challenge', 'build']) { await p.click(`#ovShows [data-s=${s}]`); await p.waitForSelector('#ovPreview .ov'); }
    await p.click('#ovShows [data-s=subscribe]'); await p.fill('#popYt', 'Join'); await p.press('#popYt', 'Tab'); await until(() => p.textContent('#ovPreview .pb i'), 'Join');
    await p.click('#popOn [data-v=tw]'); await until(() => p.textContent('#ovPreview .pb i'), 'Follow'); await p.selectOption('#popEvery', '5'); await until(async () => (await kept(p)).state.settings.pop.every, 5);
  });
  await test('settings and overlay options are saved', async () => {
    await go(p, 'connections'); await p.uncheck('#ntVideo'); await go(p, 'data'); await p.selectOption('#kWin', '4');
    const s = (await kept(p)).state.settings; assert.strictEqual(s.notify.video, false); assert.strictEqual(s.killerWin, 4);
  });
  await test('everything is still there after a restart; backup, delete, restore', async () => {
    const before = await kept(p); await p.reload(); await p.waitForSelector('#v-data:not([hidden])'); assert.deepStrictEqual(await kept(p), before);
    const [f] = await Promise.all([p.waitForEvent('download'), p.click('#bkNow')]), file = await f.path();
    await p.click('#wipe'); await p.click('#wipe'); await until(async () => (await kept(p)).matches.length, 0);
    const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click('#bkRestore')]); await c.setFiles({ name: 'b.json', mimeType: 'application/json', buffer: fs.readFileSync(file) });
    await until(async () => (await kept(p)).matches.length, before.matches.length);
  });
  await test('in another window the background rests, back in Uro it moves', async () => {
    const pic = () => p.evaluate(() => { const c = document.getElementById('bg'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.reduce((a, b) => (a * 31 + b) | 0, 0); }), wait = ms => new Promise(ok => setTimeout(ok, ms));
    await p.evaluate(() => window.uro.get().then(d => { d.state.settings.bgMove = true; return window.uro.setState(d.state); })); await wait(3000);
    let a = await pic(); await wait(400); assert.notStrictEqual(await pic(), a, 'moves');
    await p.evaluate(() => dispatchEvent(new Event('blur'))); await wait(300); a = await pic(); await wait(400); assert.strictEqual(await pic(), a, 'rests');
    await p.evaluate(() => dispatchEvent(new Event('focus'))); await wait(400); assert.notStrictEqual(await pic(), a, 'moves again');
  });

  console.log('Spotify panel');
  const s = await open('/renderer/index.html', () => {
    window.__uroPreviewSeed = { matches: [], state: { settings: { nameAsked: true, asked: true, spotify: true, spotifyAsked: true } } };
    window.__uroPreviewSpotify = { state: 'on', title: 'A song', artist: 'Someone', album: 'Album', playing: true, pos: 1000, len: 200000, shuffle: false, repeat: 'none', canSeek: true, volume: 60, art: '' };
    window.__uroPreviewLyrics = { kind: 'synced', lines: [{ t: 0, text: 'one' }, { t: 60000, text: 'two' }] };
  });
  await test('playing, volume, lyrics, moving it to the bottom', async () => {
    await until(() => s.textContent('#spotTitle'), 'A song'); await s.click('#spotPlay'); await until(() => s.getAttribute('#spotPlay', 'title'), 'Play');
    await s.click('#spotMute'); await until(() => s.textContent('#spotVolN'), '0');
    await s.click('#spotLyr'); await s.click('#lyrBox button[data-ly="1"]'); await until(() => s.textContent('#spotPos'), '1:00');
    const size = () => s.evaluate(() => document.body.style.getPropertyValue('--lyrsize')); await s.click('#lyrMore'); await until(size, '1.1');
    await s.click('#spotMove'); await s.waitForSelector('body.spot-bar'); await s.click('#spotMove'); await s.waitForSelector('body:not(.spot-bar)');
  });

  console.log('OBS overlay');
  await test('shows the streak it is sent', async () => {
    overlay = { matches: [], state: L.normState({ settings: { last: { k: 'k3' } } }) }; for (let i = 0; i < 6; i++) L.applyAdd(overlay, { c: 'k3', k: 4 }, Date.now() - 1e6 + i);
    overlay.state = L.normState({ ...overlay.state, challenges: [{ id: 'c', type: 'goal', role: 'k', goal: 'wins', target: 12 }], active: 'c', build: { role: 'k', char: 'k3', item: null, addons: [{ k: 'addon:a', n: 'One' }, { k: 'addon:b', n: 'Two' }], perks: ['Hex: Ruin', 'Corrupt Intervention', 'Pop Goes the Weasel', 'Barbecue & Chilli'].map((n, i) => ({ k: 'perk:p' + i, n })) } });
    for (const [show, has] of [['today', '6–0'], ['challenge', '6 of 12'], ['build', 'Corrupt Intervention']]) { const x = await open('/overlay/index.html?show=' + show); await x.waitForSelector('.ov'); assert.ok((await x.innerText('.ov')).includes(has), show); if (process.env.UI_SHOTS) await x.screenshot({ path: path.join(process.env.UI_SHOTS, 'ov-' + show + '.png'), clip: { x: 0, y: 0, width: 480, height: 240 } }); }
    const o2 = overlay.state.settings; o2.pop.now = 1; const x = await open('/overlay/index.html?show=subscribe'); await x.waitForTimeout(300); assert.strictEqual(await x.innerHTML('#root'), '', 'nothing until it is time');
    o2.pop.now = 2; push(); await x.waitForSelector('.pop.yt');
    const o = await open('/overlay/index.html'); await o.waitForSelector('.ov'); assert.strictEqual(await o.textContent('.ov .num'), '6'); assert.match(await o.innerText('.ov'), /nurse/i);
  });

  await browser.close(); server.close(); console.log(`\n${n} passed`);
})().catch(e => { console.error('\nFAILED\n' + (e.stack || e) + (errors.length ? '\nErrors in the window:\n' + errors.join('\n') : '')); process.exit(1); });
