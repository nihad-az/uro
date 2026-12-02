/* Uro tests. Run with: npm test  (no extra packages needed) */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const L = require('../src/shared/logic');
const R = require('../src/shared/roster');
const steam = require('../src/steam');
const { Store, normalize } = require('../src/store');
const { startServer } = require('../src/server');

let passed = 0, failed = 0, skipped = 0;
console.log(`Uro ${require('../package.json').version} tests · Node ${process.version}`);
const t = async (name, fn) => { try { const r = await fn(); if (r === 'skip') { skipped++; return; } passed++; console.log('  ok  ' + name); } catch (e) { failed++; console.error('  FAIL ' + name + '\n       ' + (e.stack || e)); process.exitCode = 1; } };

(async () => {
  console.log('roster');
  await t('45 killers and 55 survivors', () => { assert.strictEqual(R.ids('k').length, 45); assert.strictEqual(R.ids('s').length, 55); });

  console.log('logic');
  await t('streaks and win rule', () => {
    const d = { matches: [], state: L.normState({}) };
    [4, 3, 4, 1, 4, 4].forEach((k, i) => L.applyAdd(d, { c: 'k3', k }, 1000 + i));
    let r = L.run(d.matches, d.state); assert.deepStrictEqual(r, { cur: 2, best: 3 });
    d.state.settings.killerWin = 4; r = L.run(d.matches, d.state); assert.deepStrictEqual(r, { cur: 2, best: 2 });
  });
  await t('role comes from the character, not the input', () => {
    const d = { matches: [], state: L.normState({}) };
    const res = L.applyAdd(d, { c: 's5', r: 'k', k: 4, e: true }, 5);
    assert.strictEqual(res.m.r, 's'); assert.strictEqual(res.m.e, true); assert.strictEqual(res.m.k, undefined);
  });
  await t('adept attempt auto-ticks on escape / 4K only', () => {
    const d = { matches: [], state: L.normState({}) };
    L.applyAdd(d, { c: 's0', a: true, e: false }, 1); assert.ok(!d.state.adepts.s0);
    L.applyAdd(d, { c: 's0', a: true, e: true }, 2); assert.ok(d.state.adepts.s0);
    L.applyAdd(d, { c: 'k28', a: true, k: 3 }, 3); assert.ok(!d.state.adepts.k28);
    const r = L.applyAdd(d, { c: 'k28', a: true, k: 4 }, 4); assert.ok(d.state.adepts.k28 && r.adept);
  });
  await t('milestone every 5 wins', () => {
    const d = { matches: [], state: L.normState({}) }; let r;
    for (let i = 0; i < 5; i++) r = L.applyAdd(d, { c: 'k0', k: 4 }, 10 + i);
    assert.ok(r.milestone); assert.strictEqual(r.streak, 5);
  });
  await t('ironman resets on a loss', () => {
    const d = { matches: [], state: L.normState({}) };
    const ch = { id: 'c1', type: 'ironman', role: 'k', created: 0, order: ['k1', 'k2', 'k3'] };
    L.applyAdd(d, { c: 'k1', k: 4 }, 1); L.applyAdd(d, { c: 'k2', k: 4 }, 2);
    assert.strictEqual(L.progress(ch, d).n, 2);
    L.applyAdd(d, { c: 'k3', k: 0 }, 3); assert.strictEqual(L.progress(ch, d).n, 0);
  });
  await t('normState drops junk', () => {
    const s = L.normState({ adepts: { k1: true, bogus: true, k2: 'yes' }, challenges: [{ id: 'x', type: 'evil', role: 'k' }], active: 'nope', settings: { killerWin: 9, last: { k: 's3' } } });
    assert.deepStrictEqual(s.adepts, { k1: true }); assert.strictEqual(s.challenges.length, 0); assert.strictEqual(s.active, null);
    assert.strictEqual(s.settings.killerWin, 3); assert.strictEqual(s.settings.last.k, 'k0');
  });
  await t('overlay HTML escapes challenge names', () => {
    const d = { matches: [], state: L.normState({ challenges: [{ id: 'c', type: 'list', role: 'k', created: 0, name: '<img onerror=x>', items: [] }], active: 'c' }) };
    assert.ok(!L.overlayHTML(d).includes('<img onerror'));
  });

  await t('Uroboros mode: on when The Mastermind is selected, intensity grows with his win streak', () => {
    const d = { matches: [], state: L.normState({ settings: { adeptMode: false, last: { k: 'k28' } } }) };
    let u = L.uroboros(d, 'k'); assert.ok(u.on); assert.strictEqual(u.streak, 0); assert.strictEqual(u.level, .3);
    for (let i = 0; i < 3; i++) L.applyAdd(d, { c: 'k28', k: 4, a: i === 1 }, 10 + i);
    u = L.uroboros(d, 'k'); assert.strictEqual(u.streak, 3); assert.ok(Math.abs(u.level - .72) < 1e-9);
    L.applyAdd(d, { c: 'k28', k: 1, a: false }, 20); assert.strictEqual(L.uroboros(d, 'k').streak, 0);
    assert.ok(!L.uroboros(d, 's').on);
    d.state.settings.last.k = 'k3'; assert.ok(!L.uroboros(d, 'k').on);
    d.state.settings.adeptMode = true; assert.ok(!L.uroboros(d, 'k').on, 'adept alone does not trigger it');
    d.state.settings.last.k = 'k28'; d.state.settings.adeptMode = false; assert.ok(L.overlayHTML(d).includes('ov uro'));
  });

  await t('main + themes: default is Wesker, a main gets its own palette, suggestions follow the role', () => {
    const T = require('../src/shared/themes');
    assert.strictEqual(T.K.length, R.ids('k').length); assert.strictEqual(T.S.length, R.ids('s').length);
    const st = L.normState({});
    assert.deepStrictEqual(st.settings.main, { role: null, id: null }); assert.ok(T.active(st.settings).wesker);
    assert.deepStrictEqual(L.normState({ settings: { main: { role: 'k', id: 's3' } } }).settings.main, { role: 'k', id: null });
    const k = L.normState({ settings: { main: { role: 'k', id: 'k3' } } });
    const p = T.active(k.settings); assert.ok(!p.wesker); assert.strictEqual(p.a, '#6fa9d6'); assert.ok(T.active(k.settings, { wesker: true }).wesker, 'easter egg brings Wesker back');
    assert.ok(T.theme('k28').wesker, 'The Mastermind as main keeps the Wesker look');
    for (const id of [...R.ids('k'), ...R.ids('s')]) { const th = T.theme(id); assert.ok(/^#[0-9a-f]{6}$/.test(th.a) && th.liq.length === 5, id); }
    assert.ok(L.gaugeSVG(3, 'x', { pal: p }).includes(p.liq[2]));
    const d = { matches: [], state: k };
    const feeds = { codes: { list: [{ code: 'ABC', reward: 'Charm' }] }, queues: { data: { rows: [{ id: 'eu-central-1', name: 'Frankfurt', online: true, killer: 72, survivor: 5, bonus: { killer: 25, survivor: 0 } }] } } };
    const sg = L.suggest(d, feeds);
    assert.strictEqual(sg[0].text, 'Adept The Nurse'); assert.ok(sg.some(x => x.text === '+25% bloodpoints for killers right now')); assert.ok(sg.some(x => x.go === 'codes'));
    d.state = L.normState({ settings: { main: { role: 's', id: 's0' } } });
    assert.ok(L.suggest(d, feeds).some(x => x.text === 'Survivor queue: 5s'));
    assert.deepStrictEqual(L.suggest({ matches: [], state: L.normState({}) }, feeds), []);
  });

  console.log('steam');
  await t('profile links', () => {
    assert.deepStrictEqual(steam.parseProfile('https://steamcommunity.com/id/UroWesk/'), { vanity: 'UroWesk' });
    assert.deepStrictEqual(steam.parseProfile('https://steamcommunity.com/profiles/76561198000000000'), { id64: '76561198000000000' });
    assert.throws(() => steam.parseProfile('https://example.com/nope'));
  });
  await t('adept names map to characters', () => {
    // names as Steam/Epic list them
    const cases = { 'Adept Dwight': 's0', 'Adept Ada': 's31', 'Adept Cage': 's37', 'Adept Krasue': 'k40', 'Adept Lara': 's42', 'Adept Kate': 's12', 'Adept Knight': 'k29', 'Adept Ace': 's6', 'Adept Blight': 'k20', 'Adept Felix': 's22', 'Adept Jeff': 's14', 'Adept Jill': 's25', 'Adept Cannibal': 'k8', 'Adept Cheryl': 's21', 'Adept Claudette': 's2', 'Adept Clown': 'k11', 'Adept Legion': 'k13', 'Adept Lich': 'k35', 'Adept Alan': 's39', 'Adept Animatronic': 'k39', 'Adept First': 'k41', 'Adept Bill': 's7', 'Adept Hillbilly': 'k2', 'Adept Onryō': 'k26', 'Adept Ghost Face': 'k15', 'Adept David': 's9', 'Adept Tapp': 's11', 'Adept Mastermind': 'k28', 'Adept Leon': 's26', 'Adept Élodie': 's23' };
    for (const [n, id] of Object.entries(cases)) assert.strictEqual(steam.lookup(n), id, n);
  });
  await t('XML parsing + private profile message', () => {
    const xml = '<?xml version="1.0"?><playerstats><game><gameName>Dead by Daylight</gameName></game><achievements>'
      + '<achievement closed="1"><apiname>ACH_A</apiname><name><![CDATA[Adept Dwight]]></name></achievement>'
      + '<achievement closed="0"><apiname>ACH_B</apiname><name><![CDATA[Adept Nurse]]></name></achievement>'
      + '<achievement closed="1"><apiname>ACH_C</apiname><name>Adept Mystery Person</name></achievement>'
      + '<achievement closed="1"><apiname>ACH_D</apiname><name>Backdoor Escape</name></achievement></achievements></playerstats>';
    const r = steam.mapAdepts(steam.parseAchievementXml(xml));
    assert.deepStrictEqual(r.matched, ['s0']); assert.deepStrictEqual(r.unmatched, ['Adept Mystery Person']);
    assert.strictEqual(r.totalAdepts, 3); assert.strictEqual(r.unlockedAdepts, 2);
    assert.throws(() => steam.parseAchievementXml('<html>This profile is private.</html>'), /private/);
  });

  console.log('feeds');
  const feeds = require('../src/feeds');
  const S = require('./samples/feeds');
  await t('reads DBD Coupons code list', () => {
    const list = feeds.parseCodesPage(S.codesHtml);
    assert.deepStrictEqual(list.map(c => c.code), ['HARTSHORNE', 'NOTTODAY', 'DBDDY', 'GRASPINGTHEDARKNESS', 'IFLOOKSCOULDCHILL', 'PRIDE']);
    const h = list[0]; assert.ok(h.isNew); assert.strictEqual(h.reward, 'Bunny Ride Charm'); assert.deepStrictEqual(h.types, ['charm']); assert.strictEqual(h.expires, 'First of January 2027'); assert.strictEqual(h.added, '30 November');
    assert.deepStrictEqual(list[3].types, ['badge', 'banner']); assert.deepStrictEqual(list[4].types, ['cosmetic']);
    assert.throws(() => feeds.parseCodesPage('<html>redesigned</html>'), /changed their page/);
  });
  await t('shapes Dead by Queue data', () => {
    const q = feeds.shapeQueues(S.queues, S.regions, S.incentives, S.misc);
    const eu = q.rows.find(r => r.id === 'eu-central-1');
    assert.deepStrictEqual(eu, { id: 'eu-central-1', name: 'Germany, Frankfurt', online: true, killer: 72, survivor: 5, bonus: { killer: 0, survivor: 10 } });
    assert.strictEqual(q.rows.find(r => r.id === 'ap-south-1').bonus.killer, 25);
    const oh = q.rows.find(r => r.id === 'us-east-2'); assert.ok(oh && !oh.online && oh.killer === null);
    assert.strictEqual(q.updated, 1796160636000);
    assert.deepStrictEqual(q.events.upcoming.map(e => e.name), ['Winter event']);
    assert.strictEqual(q.rows[0].id, 'us-east-1'); // ordered like the site
  });

  await t('feed cache: kept for 1 hour, then stale', () => {
    const now = 1e12;
    assert.ok(feeds.isStale(null, now)); assert.ok(feeds.isStale({ list: [] }, now));
    assert.ok(!feeds.isStale({ t: now - 59 * 60 * 1000 }, now));
    assert.ok(feeds.isStale({ t: now - 60 * 60 * 1000 }, now));
    assert.ok(!feeds.isStale({ t: now - 1000, error: 'offline' }, now), 'a fresh cache survives a failed fetch');
  });

  console.log('portraits');
  await t('maps roster ids to wiki portraits, downloads once, then reads from disk', async () => {
    const P = require('../src/portraits');
    assert.strictEqual(P.fileName('k28'), 'K29_TheMastermind_Portrait.png');
    assert.strictEqual(P.fileName('k0'), 'K01_TheTrapper_Portrait.png');
    assert.strictEqual(P.fileName('k44'), 'K45_TheTerrifier_Portrait.png');
    assert.strictEqual(P.FILES.length, R.ids('k').length);
    assert.strictEqual(P.SFILES.length, R.ids('s').length);
    assert.strictEqual(P.fileName('s0'), 'S01_DwightFairfield_Portrait.png'); assert.strictEqual(P.fileName('s24'), 'S25_LeeYun-jin_Portrait.png'); assert.strictEqual(P.fileName('s41'), 'S42_TheTroupe_Portrait.png');
    assert.ok(P.url('s0', 'sm').endsWith('/96px-S01_DwightFairfield_Portrait.png'));
    assert.strictEqual(P.fileName('k45'), null); assert.strictEqual(P.fileName('s55'), null); assert.strictEqual(P.fileName('../x'), null);
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(100, 7)]);
    let calls = 0; const urls = [];
    const fake = async u => { calls++; urls.push(u); return { ok: true, arrayBuffer: async () => png }; };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uro-p-'));
    const p = new P.Portraits(dir, fake);
    const [a, b] = await Promise.all([p.get('k28'), p.get('k28')]);
    assert.ok(a.startsWith('data:image/png;base64,')); assert.strictEqual(a, b); assert.strictEqual(calls, 1);
    assert.strictEqual(urls[0], 'https://deadbydaylight.wiki.gg/images/thumb/K29_TheMastermind_Portrait.png/256px-K29_TheMastermind_Portrait.png');
    const p2 = new P.Portraits(dir, fake); assert.strictEqual(await p2.get('k28'), a); assert.strictEqual(calls, 1);
    const bad = new P.Portraits(dir, async () => ({ ok: true, arrayBuffer: async () => Buffer.from('<html>') }));
    assert.strictEqual(await bad.get('k3'), null);
    const off = new P.Portraits(dir, async () => { throw new Error('offline'); });
    assert.strictEqual(await off.get('k4'), null);
  });

  console.log('updates and player count');
  await t('version compare and GitHub release check', async () => {
    const U = require('../src/updater');
    assert.strictEqual(U.cmp('0.10.0', '0.9.9'), 1); assert.strictEqual(U.cmp('v0.8.0', '0.8.0'), 0); assert.strictEqual(U.cmp('0.8.0', '0.8.1'), -1);
    const gh = tag => async () => ({ ok: true, json: async () => ({ tag_name: tag, html_url: 'https://github.com/x/uro/releases/tag/' + tag }) });
    assert.deepStrictEqual(await U.checkGitHub('x/uro', '0.8.0', gh('v0.9.0')), { version: '0.9.0', url: 'https://github.com/x/uro/releases/tag/v0.9.0' });
    assert.strictEqual(await U.checkGitHub('x/uro', '0.9.0', gh('v0.9.0')), null);
    assert.strictEqual(await U.checkGitHub('x/uro', '0.8.0', gh('nightly')), null);
    // an unpackaged app (dev) falls back to the GitHub check and reports "available"
    const states = []; const app = { getVersion: () => '0.8.0', isPackaged: false };
    const u = U.start({ app, repo: 'x/uro', downloadPage: 'https://urowesk.com/uro/download.html', onState: st => states.push(st), fetchImpl: gh('v0.9.0') });
    u.check(); await new Promise(r => setTimeout(r, 20)); u.stop();
    assert.deepStrictEqual(states[0], { state: 'available', version: '0.9.0', url: 'https://urowesk.com/uro/download.html' });
    assert.strictEqual(u.install(), false);
  });
  await t('anonymous ping: random id, version, OS only; off when disabled', async () => {
    const Us = require('../src/usage');
    const id = Us.newId(); assert.ok(/^[0-9a-f-]{36}$/.test(id));
    assert.deepStrictEqual(Object.keys(Us.payload(id, '0.8.0', 'darwin')), ['id', 'v', 'os']);
    assert.strictEqual(Us.payload(id, '0.8.0', 'freebsd').os, 'other');
    const sent = []; let on = true;
    const u = Us.start({ api: 'https://stats.example/', getId: () => id, enabled: () => on, version: '0.8.0', platform: 'win32', fetchImpl: async (url, o) => { sent.push([url, JSON.parse(o.body)]); return { ok: true }; } });
    u.ping(); on = false; u.ping(); u.stop();
    assert.strictEqual(sent.length, 1); assert.strictEqual(sent[0][0], 'https://stats.example/ping'); assert.strictEqual(sent[0][1].id, id);
    assert.strictEqual(Us.start({ api: '' }).ping, undefined, 'no stats URL, no pings');
    assert.strictEqual(L.normState({}).settings.usage, true); assert.strictEqual(L.normState({ settings: { usage: false } }).settings.usage, false);
    const n1 = normalize({}), n2 = normalize({ installId: n1.installId }); assert.strictEqual(n2.installId, n1.installId);
  });
  await t('stats worker (Cloudflare) counts players and downloads', async () => {
    try { require('node:sqlite'); } catch (_) { console.log('  skip stats worker test (needs Node 22.5 or newer for node:sqlite)'); return 'skip'; }
    const out = require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'worker.mjs')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    assert.ok(out.includes('ok'));
  });

  console.log('store');
  await t('saves and reloads, survives a corrupt file', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uro-'));
    const s = new Store(dir); L.applyAdd(s.data, { c: 'k0', k: 4 }); s.data.secret.steamKey = 'abc'; s.flush();
    const s2 = new Store(dir); assert.strictEqual(s2.data.matches.length, 1); assert.strictEqual(s2.data.secret.steamKey, 'abc');
    fs.writeFileSync(s.file, '{not json'); const s3 = new Store(dir); assert.strictEqual(s3.data.matches.length, 0);
    assert.ok(fs.readdirSync(dir).some(f => f.includes('unreadable')));
    assert.strictEqual(normalize({ matches: [{ c: 'zzz', t: 1 }] }).matches.length, 0);
  });

  console.log('overlay server');
  await t('serves overlay, data without secrets, live events, rejects other hosts', async () => {
    let payload = { matches: [], state: L.normState({}) };
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    const srv = await startServer({ getData: () => payload, portrait: id => id === 'k28' ? png : null, port: 47990, root: path.join(__dirname, '..', 'src') });
    const get = (p, host) => new Promise((res, rej) => http.get({ host: '127.0.0.1', port: srv.port, path: p, headers: host ? { Host: host } : {} }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => res({ code: r.statusCode, body: b })); }).on('error', rej));
    assert.strictEqual((await get('/overlay')).code, 200);
    assert.strictEqual((await get('/shared/logic.js')).code, 200);
    assert.strictEqual((await get('/../main.js')).code, 404);
    assert.strictEqual((await get('/shared/themes.js')).code, 200);
    assert.strictEqual((await get('/portrait/k28')).code, 200);
    assert.strictEqual((await get('/portrait/k3')).code, 404);
    assert.strictEqual((await get('/portrait/..%2Fmain')).code, 404);
    assert.strictEqual((await get('/overlay', 'evil.example:80')).code, 403);
    const d = JSON.parse((await get('/api/data')).body); assert.ok(Array.isArray(d.matches) && !('secret' in d));
    const got = await new Promise((res, rej) => {
      const req = http.get({ host: '127.0.0.1', port: srv.port, path: '/events' }, r => { let n = 0; r.on('data', c => { if (String(c).startsWith('data:') && ++n === 2) { req.destroy(); res(String(c)); } }); });
      req.on('error', () => {});
      setTimeout(() => { payload = { ...payload, matches: [{ t: 1, r: 'k', c: 'k0', k: 4, a: false }] }; srv.push(payload); }, 100);
      setTimeout(() => rej(new Error('no event')), 2000);
    });
    assert.ok(got.includes('"k0"'));
    srv.close();
  });

  console.log(`\n${passed} passed${failed ? `, ${failed} FAILED (see FAIL lines above)` : ''}${skipped ? `, ${skipped} skipped` : ''}`);
})();
