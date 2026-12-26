/* Uro tests. Run with: npm test  (no extra packages needed) */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const L = require('../src/shared/logic');
const R = require('../src/shared/roster');
const steam = require('../src/core/steam');
const { Store, normalize } = require('../src/core/store');
const { nodeSys } = require('./node-sys');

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
  await t('challenges: win with each, a number of wins, a loss that starts it over', () => {
    const d = { matches: [], state: L.normState({ settings: { killerWin: 4 }, challenges: [{ id: 'c1', type: 'goal', role: 'k', goal: 'each', chars: ['k1', 'k2', 'k3', 's1', 'nope'], win: 3 }, { id: 'c2', type: 'goal', role: 'k', goal: 'wins', target: 2, reset: true, since: 2 }, { id: 'old', type: 'ironman', role: 'k', order: ['k1'] }], active: 'c1' }) };
    const [a, b] = d.state.challenges, p = c => { const { n, of, best, done } = L.goalProgress(c, d); return [n, of, best, done]; };
    assert.deepStrictEqual(a.chars, ['k1', 'k2', 'k3']); assert.strictEqual(b.chars.length, R.ids('k').length); assert.strictEqual(d.state.challenges.length, 3, 'old kinds stay in the file');
    assert.deepStrictEqual([L.goalName(a), L.goalName(b)], ['3 killers', '2 wins in a row']);
    L.applyAdd(d, { c: 'k1', k: 3 }, 1); L.applyAdd(d, { c: 'k2', k: 4 }, 2); L.applyAdd(d, { c: 'k3', k: 0 }, 3); L.applyAdd(d, { c: 'k1', k: 8, mode: 'duo' }, 4); L.applyAdd(d, { c: 's1', e: true }, 5);
    assert.deepStrictEqual(p(a), [2, 3, 2, 0]); assert.deepStrictEqual(p(b), [0, 2, 1, 0]);
    L.applyAdd(d, { c: 'k2', k: 4 }, 6); const r = L.applyAdd(d, { c: 'k3', k: 3 }, 7); // finishes both; it stays finished after a loss
    assert.ok(r.goal && /Challenge complete: 3 killers/.test(r.toast)); L.applyAdd(d, { c: 'k3', k: 0 }, 8);
    assert.deepStrictEqual(p(a), [3, 3, 3, 7]); assert.deepStrictEqual(p(b), [2, 2, 2, 7]);
    d.matches = d.matches.filter(m => m.t !== 7); assert.deepStrictEqual(p(a), [2, 3, 2, 0]); // undoing takes it back
    assert.strictEqual(L.normState({ challenges: [{ id: 'x', type: 'streak', role: 'k' }], active: 'x' }).active, null);
  });
  await t('stats: all time next to the last 30 days, best and worst', () => {
    const d = { matches: [], state: L.normState({}) }; let n = 0;
    for (let i = 0; i < 6; i++) { L.applyAdd(d, { c: 'k1', k: 4 }, ++n); L.applyAdd(d, { c: 'k2', k: i ? 1 : 3 }, ++n); } L.applyAdd(d, { c: 'k3', k: 0 }, ++n); L.applyAdd(d, { c: 'k3', k: 8, mode: 'duo' }, ++n); L.applyAdd(d, { c: 's1', e: true }, ++n);
    const s = L.stats(d, 'k', 12); assert.deepStrictEqual([s.all, s.recent], [{ trials: 13, wins: 7, kills: 32 }, { trials: 2, wins: 0, kills: 1 }]);
    assert.deepStrictEqual([s.best.id, s.worst.id, s.chars.length, s.spread], ['k1', 'k2', 3, [1, 5, 0, 1, 6]]);
    assert.strictEqual(L.stats(d, 's', 0).best, null); assert.strictEqual(L.stats({ matches: [], state: d.state }, 'k', 0).all.trials, 0);
  });
  await t('the today, challenge and build cards', () => {
    const now = Date.now(), d = { matches: [], state: L.normState({ challenges: [{ id: 'c', type: 'goal', role: 'k', goal: 'wins', target: 4, name: '<b>Mine' }], active: 'c', build: { role: 'k', char: 'k3', item: { k: 'power:X', n: 'Blink' }, addons: [{ k: 'addon:a"><', n: 'bad' }, null], perks: [{ k: 'perk:Ace_In_The_Hole', n: '<i>Ace' }] } }) };
    L.applyAdd(d, { c: 'k3', k: 4 }, now - 9 * 864e5); L.applyAdd(d, { c: 'k3', k: 4 }, now); L.applyAdd(d, { c: 's1', mode: 'squad', n: 0 }, now + 1);
    const more = JSON.parse(JSON.stringify(L.overlayData(d))).more, card = (s, at) => L.cardHTML(s, more, d.state.settings, { portrait: id => '/portrait/' + id, icon: k => '/icon/' + k }, at);
    assert.match(card('today', now), /2 trials · 50% won/); assert.match(card('today', now + 3 * 864e5), /No trials yet/);
    assert.match(card('challenge'), /bMine<.*width:50\.0%.*<b>2<\/b> of 4/s); assert.match(card('build'), /The Nurse.*iAce/s); assert.ok(!/bad|<b>Mine/.test(card('build') + card('challenge')));
    assert.match(L.cardHTML('challenge', L.moreData({ matches: [], state: L.normState({}) }), d.state.settings, {}), /Start one/);
  });
  await t('2v8 never holds a killer that is not in 2v8', () => {
    assert.strictEqual(L.normState({ settings: { mode: { k: 'duo' }, last: { k: 'k44' } } }).settings.mode.k, 'solo');
    const ok = L.normState({ settings: { mode: { k: 'duo' }, last: { k: 'k3' } } }).settings; assert.strictEqual(ok.mode.k, 'duo'); assert.strictEqual(ok.last.k, 'k3');
  });
  await t('Spotify panel: off until the player says yes, and the answer is kept', () => {
    const d = L.normState({}).settings; assert.strictEqual(d.spotify, false); assert.strictEqual(d.spotifyAsked, false);
    const s = L.normState({ settings: { spotify: true, spotifyAsked: true } }).settings; assert.strictEqual(s.spotify, true); assert.strictEqual(s.spotifyAsked, true);
    assert.strictEqual(L.normState({ settings: { spotify: 'yes' } }).settings.spotify, false);
  });
  await t('Spotify panel: lyrics are off until switched on; a dragged size is kept within limits', () => {
    const d = L.normState({}).settings; assert.strictEqual(d.spotLyrics, false); assert.strictEqual(d.spotW, 0);
    const s = L.normState({ settings: { spotLyrics: true, spotW: 412.6, spotH: 5000 } }).settings;
    assert.strictEqual(s.spotLyrics, true); assert.strictEqual(s.spotW, 413); assert.strictEqual(s.spotH, 900);
    assert.strictEqual(L.normState({ settings: { spotW: 'wide', spotH: -4 } }).settings.spotW, 0);
  });
  await t('lyrics: timed lines, titles, the right version of a song, and nothing asked twice', async () => {
    const Y = require('../src/core/lyrics');
    assert.deepStrictEqual(Y.parseLrc('[ar:X]\n[00:12.50]second\n[00:01.2][00:20]twice\n[00:15]\nno time'), [{ t: 1200, text: 'twice' }, { t: 12500, text: 'second' }, { t: 15000, text: '' }, { t: 20000, text: 'twice' }]);
    assert.strictEqual(Y.plainTitle('Song Name (feat. Someone) - 2011 Remaster'), 'Song Name'); assert.strictEqual(Y.plainTitle('Self - Control'), 'Self - Control');
    const song = { title: 'Fog', artist: 'Band, Guest', album: 'A', len: 200000 };
    const rows = [{ trackName: 'Fog', artistName: 'Other', duration: 200, syncedLyrics: '[00:01]wrong artist' }, { trackName: 'Fog', artistName: 'Band', duration: 320, syncedLyrics: '[00:01]live cut' }, { trackName: 'Fog', artistName: 'Band', duration: 201, syncedLyrics: '[00:01]right' }];
    assert.strictEqual(Y.pick(rows, song).duration, 201);
    assert.strictEqual(Y.shape({ duration: 320, syncedLyrics: '[00:01]live cut', plainLyrics: 'words' }, song).kind, 'plain', 'times from another cut are not used');
    const urls = [], y = new Y.Lyrics(async u => { urls.push(u); return u.includes('/get?') ? { ok: false, status: 404 } : { ok: true, status: 200, json: async () => rows }; });
    const r = await y.find(song); assert.strictEqual(r.kind, 'synced'); assert.strictEqual(r.lines[0].text, 'right');
    await y.find(song); assert.strictEqual(urls.length, 2); assert.ok(urls.every(u => u.startsWith('https://lrclib.net/api/')));
    let n = 0; const busy = new Y.Lyrics(async () => { n++; return { ok: false, status: 429, retryAfter: 60 }; });
    await assert.rejects(busy.find(song)); await assert.rejects(busy.find(song)); assert.strictEqual(n, 1, 'waits when LRCLIB says so');
  });
  await t('saved choices survive a restart or update: Streaks sort and hidden tips', () => {
    const s = L.normState({ settings: { skSort: 'best', hideSug: { goal: true, next: true, bogus: true, today: 'yes' } } });
    assert.strictEqual(s.settings.skSort, 'best');
    assert.deepStrictEqual(s.settings.hideSug, { goal: true, next: true });
    assert.strictEqual(L.normState(JSON.parse(JSON.stringify(s))).settings.skSort, 'best');
    assert.strictEqual(L.normState({ settings: { skSort: 'x' } }).settings.skSort, 'cur');
    const d = { matches: [], state: L.normState({ settings: { main: { role: 'k', id: 'k3' }, hideSug: { adept: true } } }) };
    assert.ok(!L.suggest(d).some(x => x.key === 'adept'));
    assert.ok(L.suggest(d, null, null, { all: true }).some(x => x.key === 'adept'));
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
    d.state.settings.last.k = 'k28'; d.state.settings.custom.on = true; assert.ok(!L.uroboros(d, 'k').on, 'a custom theme wins over Uroboros'); d.state.settings.custom.on = false; d.state.settings.last.k = 'k3';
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

  await t('per-character streaks, with a record and current streak brought in from before Uro', () => {
    const d = { matches: [], state: L.normState({ imported: { k20: { cur: 12, best: 30, t: 100 }, s4: { cur: 0, best: 0 }, nope: { cur: 3 } } }) };
    assert.deepStrictEqual(Object.keys(d.state.imported), ['k20'], 'empty and unknown entries dropped');
    assert.strictEqual(L.charStreak(d, 'k20').cur, 12);
    L.applyAdd(d, { c: 'k20', k: 4 }, 200); const r = L.applyAdd(d, { c: 'k20', k: 3 }, 300);
    assert.strictEqual(r.streak, 14, 'keeps counting from the imported streak'); assert.ok(/streak 14/.test(r.toast));
    L.applyAdd(d, { c: 'k3', k: 1 }, 350); // another killer's loss doesn't touch the Blight streak
    assert.strictEqual(L.charStreak(d, 'k20').cur, 14);
    L.applyAdd(d, { c: 'k20', k: 0 }, 400); assert.strictEqual(L.charStreak(d, 'k20').cur, 0); assert.strictEqual(L.charStreak(d, 'k20').best, 30);
    L.applyAdd(d, { c: 'k20', k: 4 }, 500); assert.strictEqual(L.charStreak(d, 'k20').cur, 1);
    const big = { matches: [], state: L.normState({ imported: { k3: { cur: 29, best: 25, t: 0 } } }) };
    assert.strictEqual(big.state.imported.k3.best, 29, 'a record is never lower than the current streak');
    L.applyAdd(big, { c: 'k3', k: 4 }, 10); assert.strictEqual(L.charStreak(big, 'k3').best, 30);
    big.state.settings.last.k = 'k3'; assert.ok(L.overlayHTML(big, 'x').includes('The Nurse streak'));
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
  const feeds = require('../src/core/feeds');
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

  await t('queue times: stale after 2 minutes; regions, bonuses and events fetched once an hour', async () => {
    const now = 1e12;
    assert.ok(!feeds.isStale({ t: now - 100 * 1000 }, now, feeds.QUEUE_MS));
    assert.ok(feeds.isStale({ t: now - 2 * 60 * 1000 }, now, feeds.QUEUE_MS));
    const hits = [];
    feeds.setFetch(async u => { hits.push(new URL(u).pathname); return { ok: true, status: 200, json: async () => ({ queues: { live: {} }, regions: {} }), text: async () => '' }; });
    await feeds.fetchQueues(now); await feeds.fetchQueues(now + 2 * 60 * 1000);
    assert.strictEqual(hits.filter(h => h === '/queues').length, 2);
    assert.strictEqual(hits.filter(h => h === '/regions').length, 1);
    await feeds.fetchQueues(now + 61 * 60 * 1000);
    assert.strictEqual(hits.filter(h => h === '/regions').length, 2);
    feeds.setFetch((u, o) => globalThis.fetch(u, o));
  });

  console.log('portraits');
  await t('maps roster ids to wiki portraits, downloads once, then reads from disk', async () => {
    const P = require('../src/core/portraits');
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
    const p = new P.Portraits(nodeSys(fake), dir);
    const [a, b] = await Promise.all([p.get('k28'), p.get('k28')]);
    assert.ok(a.startsWith('data:image/png;base64,')); assert.strictEqual(a, b); assert.strictEqual(calls, 1);
    assert.strictEqual(urls[0], 'https://deadbydaylight.wiki.gg/images/thumb/K29_TheMastermind_Portrait.png/256px-K29_TheMastermind_Portrait.png');
    const p2 = new P.Portraits(nodeSys(fake), dir); assert.strictEqual(await p2.get('k28'), a); assert.strictEqual(calls, 1);
    assert.ok(fs.existsSync(path.join(dir, 'k28.png')), 'saved as <id>.png, where the overlay server looks');
    const bad = new P.Portraits(nodeSys(async () => ({ ok: true, arrayBuffer: async () => Buffer.from('<html>') })), dir);
    assert.strictEqual(await bad.get('k3'), null);
    const off = new P.Portraits(nodeSys(async () => { throw new Error('offline'); }), dir);
    assert.strictEqual(await off.get('k4'), null);
    // a portrait the Electron version saved under the wiki's file name is reused, not downloaded again
    fs.writeFileSync(path.join(dir, 'K21_TheBlight_Portrait.png'), png);
    assert.ok((await off.get('k20')).startsWith('data:image/png')); await new Promise(r => setTimeout(r, 30));
    assert.ok(fs.existsSync(path.join(dir, 'k20.png')));
  });

  console.log('updates and player count');
  await t('version compare and GitHub release check', async () => {
    const U = require('../src/core/updater');
    assert.strictEqual(U.cmp('0.10.0', '0.9.9'), 1); assert.strictEqual(U.cmp('v0.8.0', '0.8.0'), 0); assert.strictEqual(U.cmp('0.8.0', '0.8.1'), -1);
    const gh = tag => async () => ({ ok: true, json: async () => ({ tag_name: tag, html_url: 'https://github.com/x/uro/releases/tag/' + tag }) });
    assert.deepStrictEqual(await U.checkGitHub('x/uro', '0.8.0', gh('v0.9.0')), { version: '0.9.0', url: 'https://github.com/x/uro/releases/tag/v0.9.0' });
    assert.strictEqual(await U.checkGitHub('x/uro', '0.9.0', gh('v0.9.0')), null);
    assert.strictEqual(await U.checkGitHub('x/uro', '0.8.0', gh('nightly')), null);
  });
  await t('anonymous ping: random id, version, OS only; off when disabled', async () => {
    const Us = require('../src/core/usage');
    const id = normalize({}).installId; assert.ok(/^[0-9a-f-]{36}$/.test(id));
    assert.deepStrictEqual(Object.keys(Us.payload(id, '0.8.0', 'darwin')), ['id', 'v', 'os']);
    assert.strictEqual(Us.payload(id, '0.8.0', 'freebsd').os, 'other');
    const sent = []; let on = true;
    const u = Us.start({ api: 'https://stats.example/', getId: () => id, enabled: () => on, version: '0.8.0', platform: 'win32', fetchImpl: async (url, o) => { sent.push([url, JSON.parse(o.body)]); return { ok: true }; } });
    u.ping(); await new Promise(r => setTimeout(r, 5)); on = false; u.ping(); await new Promise(r => setTimeout(r, 5)); u.stop();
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

  console.log('modes, backups, builds, shrine, icons');
  await t('2v8 duo and squad streaks are separate from solo, with their own win rules', () => {
    const d = { matches: [], state: L.normState({ settings: { duoWin: 6, squadWin: 3, name: 'Nihad', duo: { name: 'Uro', c: 'k3' }, squad: { names: 'A, B, C' } } }) };
    L.applyAdd(d, { c: 'k0', k: 4 }, 1);
    let r = L.applyAdd(d, { c: 'k0', k: 7, mode: 'duo', p: 'Uro', pc: 'k3' }, 2); assert.strictEqual(r.streak, 1); assert.ok(/duo streak 1/.test(r.toast));
    L.applyAdd(d, { c: 'k0', k: 5, mode: 'duo' }, 3); // 5 < 6: duo streak resets
    assert.strictEqual(L.run(L.stream(d.matches, 'k', 'duo'), d.state).cur, 0);
    assert.strictEqual(L.run(L.stream(d.matches, 'k', 'solo'), d.state).cur, 1, 'solo streak untouched');
    assert.strictEqual(L.cleanMatch({ t: 1, c: 'k0', k: 12, mode: 'duo' }).k, 8);
    assert.strictEqual(L.cleanMatch({ t: 1, c: 'k0', k: 6 }).k, 4, 'solo kills cap at 4');
    r = L.applyAdd(d, { c: 's4', mode: 'squad', n: 3, q: 'A, B, C' }, 4); assert.ok(/squad 3\/4 escaped/.test(r.toast)); assert.strictEqual(r.streak, 1);
    const ov = L.overlayHTML(d, 'x'); assert.ok(ov.includes('Squad escape streak') && ov.includes('Nihad · A · B · C'));
    d.state.settings.ov.mode = 'duo'; const ov2 = L.overlayHTML(d, 'x', null, { portrait: id => '/portrait/' + id });
    assert.ok(ov2.includes('2v8 duo streak') && ov2.includes('Nihad &amp; Uro') && ov2.includes('/portrait/k3'));
    assert.ok(!L.cleanMatch({ t: 1, c: 's4', mode: 'duo', k: 3 }).mode, 'duo is killer only');
    assert.strictEqual(L.normState({}).settings.squadWin, 3, 'squad: 3 or 4 out is a win, like a 3K / 4K');
    assert.strictEqual(L.normState({ settings: { squadWin: 4 } }).settings.squadWin, 3, '0.9 default moves to 3 once');
    assert.strictEqual(L.normState({ settings: { squadWin: 4, rulesV: 1 } }).settings.squadWin, 4, 'a later choice is kept');
    assert.strictEqual(L.cleanMatch({ t: 1, c: 'k0', k: 6, mode: 'duo', a: true }).a, false, 'no adepts in 2v8');
    assert.ok(L.DUO_KILLERS.length === 16 && L.DUO_KILLERS.includes('k28') && !L.DUO_KILLERS.includes('k13'), '2v8 roster');
    const dup = L.normState({ settings: { last: { k: 'k3' }, duo: { c: 'k3' } } }); assert.notStrictEqual(dup.settings.duo.c, 'k3', 'never the same killer twice');
    assert.strictEqual(L.normState({ settings: { duo: { c: 'k13' } } }).settings.duo.c, 'k1', 'partner must be a 2v8 killer');
  });
  await t('each squad keeps its own streak (same names in any order or case)', () => {
    const d = { matches: [], state: L.normState({}) }; let t0 = 1e12; const add = (n, q) => L.applyAdd(d, { c: 's1', mode: 'squad', n, q }, t0 += 1e6);
    add(4, 'Meg, Kate, Ace'); add(3, 'ace,  KATE ,meg'); const r = add(0, 'Uro, Wesk'); assert.strictEqual(r.streak, 0);
    assert.strictEqual(add(4, 'Kate & Meg / Ace').streak, 3, 'a loss with another squad leaves this one alone');
    assert.strictEqual(L.squadKey('Meg and Kate'), 'kate, meg'); assert.strictEqual(L.squadKey('Andy, Brandon'), 'andy, brandon');
    const q = L.squads(d).sort((a, b) => b.trials - a.trials);
    assert.deepStrictEqual(q.map(x => [x.label, x.trials, x.cur, x.best]), [['Kate, Meg, Ace', 3, 3, 3], ['Uro, Wesk', 1, 0, 0]]);
    d.state.settings.ov.mode = 'squad'; d.state.settings.squad.names = 'uro,wesk'; assert.strictEqual(L.overlayModel(d).s.cur, 0);
    d.state.settings.squad.names = 'Ace, Meg, Kate'; assert.strictEqual(L.overlayModel(d).s.cur, 3);
  });
  await t('log backups: dated files of trials only, newest 30 kept, readable again', async () => {
    const B = require('../src/core/backups'), sys = nodeSys(); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uro-b-'));
    const ms = [{ t: 1, r: 'k', c: 'k0', k: 4, a: false }];
    const b = await B.write(sys, dir, ms, '0.9.0', new Date(2026, 11, 2, 17, 40).getTime());
    assert.ok(b.file.endsWith('Uro logs 2026-12-02 17-40.json')); assert.strictEqual(b.count, 1);
    const j = JSON.parse(fs.readFileSync(b.file, 'utf8')); assert.deepStrictEqual(Object.keys(j), ['app', 'kind', 'version', 'created', 'count', 'matches']);
    assert.strictEqual(j.version, '0.9.0');
    assert.deepStrictEqual(await B.read(sys, b.file), ms);
    const b2 = await B.write(sys, dir, ms, '0.9.0', new Date(2026, 11, 2, 17, 40).getTime()); assert.ok(b2.file.endsWith('Uro logs 2026-12-02 17-40 (2).json'), 'same minute: numbered');
    for (let i = 0; i < 35; i++) await B.write(sys, dir, ms, '0.9.0', new Date(2026, 0, 1 + i).getTime());
    assert.strictEqual((await B.list(sys, dir)).length, 30);
    fs.writeFileSync(path.join(dir, 'x.json'), '{"nope":1}'); await assert.rejects(() => B.read(sys, path.join(dir, 'x.json')), /no Uro logs/);
    assert.strictEqual(fs.readdirSync(dir).filter(f => f.endsWith('.xlsx')).length, 30, 'spreadsheets are pruned with their JSON');
  });
  await t('backup spreadsheet: Summary with every character, Killers, Survivors, Squads, All trials, a real .xlsx', async () => {
    const B = require('../src/core/backups'), zlib = require('zlib'); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uro-x-'));
    const d = { matches: [], state: L.normState({ imported: { k20: { cur: 12, best: 30, t: 0 } }, adepts: { k3: true } }) }; let t0 = 1e12;
    for (const [c, k] of [['k20', 4], ['k20', 3], ['k3', 1]]) L.applyAdd(d, { c, k }, t0 += 1e6);
    L.applyAdd(d, { c: 'k20', k: 7, mode: 'duo', p: 'Uro', pc: 'k3' }, t0 += 1e6);
    const b = await B.write(nodeSys(), dir, d.matches, '0.11.0', new Date(2026, 11, 2, 17, 40).getTime(), d.state);
    assert.ok(b.xlsx.endsWith('Uro logs 2026-12-02 17-40.xlsx'));
    const buf = fs.readFileSync(b.xlsx), files = {}; let i = 0;
    while (buf.readUInt32LE(i) === 0x04034b50) { // local file headers
      const m = buf.readUInt16LE(i + 8), n = buf.readUInt32LE(i + 18), fl = buf.readUInt16LE(i + 26), xl = buf.readUInt16LE(i + 28);
      const name = buf.slice(i + 30, i + 30 + fl).toString(), raw = buf.slice(i + 30 + fl + xl, i + 30 + fl + xl + n);
      files[name] = (m === 8 ? zlib.inflateRawSync(raw) : raw).toString(); i += 30 + fl + xl + n;
    }
    for (const f of ['[Content_Types].xml', 'xl/workbook.xml', 'xl/styles.xml', 'xl/worksheets/sheet4.xml']) assert.ok(files[f], f);
    assert.deepStrictEqual([...files['xl/workbook.xml'].matchAll(/<sheet name="([^"]+)"/g)].map(x => x[1]), ['Summary', 'Killers', 'Survivors', 'Squads', 'All trials']);
    const S = B.sheets(d, '0.11.0', Date.now()), K = S[1].rows;
    assert.deepStrictEqual(K[0].slice(0, 8), ['The Blight', 2, 2, 0, { v: 1, s: 'pct' }, 14, 30, 30], 'brought-in streak carries on');
    assert.strictEqual(K.find(r => r[0] === 'The Nurse')[8], true);
    assert.strictEqual(S[2].rows.length, 55); assert.strictEqual(S[4].rows.length, 4);
    const names = S[0].rows.map(r => r[0]).filter(x => typeof x === 'string');
    for (const id of R.ids('k').concat(R.ids('s'))) assert.ok(names.includes(R.CH[id].name), 'Summary lists ' + R.CH[id].name);
    assert.deepStrictEqual(S[4].rows[0].slice(1, 10), ['Killer', '2v8 duo', 'The Blight', '7/8 kills', true, false, 'Uro', 'The Nurse', '']);
  });
  await t('game data: perks with numbers filled in and unsafe HTML removed, random builds, shrine', async () => {
    const D = require('../src/core/dbd'), S = require('./samples/dbd');
    const data = D.shape(S);
    assert.strictEqual(data.perks.Ace_In_The_Hole.d, 'Items from Chests have a <b>100%</b> chance of an add-on.<br>Keep them.');
    assert.ok(!/img|onerror/.test(data.perks.BloodHound.d)); assert.strictEqual(data.perks.BloodHound.o, 'k0');
    assert.strictEqual(data.perks.SecondWind.d, 'Become Broken Status after healing. Press the Active Ability button.');
    assert.strictEqual(data.perks.K26P01.n, "Dead Man's Switch"); assert.strictEqual(data.perks.K26P01.o, 'k28');
    assert.deepStrictEqual(data.items.map(i => i.n), ['Toolbox', 'Camping Aid Kit'], 'no event or special items');
    assert.strictEqual(data.powers.k0.addons.length, 4); assert.strictEqual(data.powers.k28.n, 'Virulent Bound');
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 30; i++) {
      const k = D.randomBuild(data, 'k', {}, rnd);
      assert.strictEqual(new Set(k.perks.map(p => p.id)).size, 4); assert.ok(k.perks.every(p => p.r === 'k'));
      assert.ok(k.item.power && k.addons.length === 2 && k.addons[0].id !== k.addons[1].id && data.powers[k.char].addons.some(a => a.id === k.addons[0].id));
      const sv = D.randomBuild(data, 's', {}, rnd);
      assert.ok(sv.perks.every(p => p.r === 's') && sv.addons.every(a => a.t === sv.item.t) && sv.char === null, 'no survivor character');
    }
    const first = D.randomBuild(data, 's', {}, rnd), locked = D.randomBuild(data, 's', { perks: [first.perks[0], null, null, first.perks[3]], item: first.item, addons: [null, first.addons[1]] }, rnd);
    assert.strictEqual(locked.perks[0].id, first.perks[0].id); assert.strictEqual(locked.perks[3].id, first.perks[3].id); assert.strictEqual(locked.item.id, first.item.id); assert.strictEqual(locked.addons[1].id, first.addons[1].id);
    // pick only the killer: perks and add-ons stay random, add-ons belong to that killer
    for (let i = 0; i < 10; i++) { const w = D.randomBuild(data, 'k', { char: 'k28' }, rnd); assert.strictEqual(w.char, 'k28'); assert.ok(w.addons.every(a => /Uroboros Addon/.test(a.n))); }
    // pick only perks: the killer is random, the chosen perks stay in their slots
    const chosen = [null, data.perks.BloodHound, null, null], kp = D.randomBuild(data, 'k', { perks: chosen }, rnd); assert.strictEqual(kp.perks[1].id, 'BloodHound'); assert.ok(!kp.perks.filter((p, i) => i !== 1).some(p => p.id === 'BloodHound'));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uro-d-')); let calls = 0;
    const fake = async url => { calls++; const k = url.split('/api/')[1]; return { ok: true, json: async () => S[k] }; };
    const db = new D.Dbd(nodeSys(fake), dir); const sh = await db.shrine();
    assert.strictEqual(sh.id, 621); assert.deepStrictEqual(sh.perks.map(p => p.n), ['Bloodhound', "Dead Man's Switch", 'Ace in the Hole', 'Second Wind']); assert.strictEqual(sh.perks[0].shards, 2000);
    const before = calls; await new D.Dbd(nodeSys(fake), dir).load(); assert.strictEqual(calls, before, 'game data cached for a day');
  });
  await t('icons: game file name first, then the wiki page picture; cached on disk', async () => {
    const { Icons } = require('../src/core/icons'); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uro-i-'));
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(100, 1)]); const asked = [];
    const fake = async (url, o) => {
      if (url.includes('api.php')) {
        const q = new URLSearchParams(o.body); asked.push(q.get('prop'));
        if (q.get('prop') === 'imageinfo') return { ok: true, json: async () => ({ query: { normalized: [{ from: 'File:IconPerks_aceInTheHole.png', to: 'File:IconPerks aceInTheHole.png' }], pages: [{ title: 'File:IconPerks aceInTheHole.png', imageinfo: [{ thumburl: 'https://w/ace.png' }] }, { title: 'File:IconPerks deadManSwitch.png', missing: true }] } }) };
        return { ok: true, json: async () => ({ query: { redirects: [{ from: "Dead Man's Switch", to: 'Dead Man\'s Switch (perk)' }], pages: [{ title: 'Dead Man\'s Switch (perk)', thumbnail: { source: 'https://w/dms.png' } }] } }) };
      }
      return { ok: true, arrayBuffer: async () => png };
    };
    const ic = new Icons(nodeSys(fake), dir);
    const got = await ic.get([{ key: 'perk:Ace', img: 'iconPerks_aceInTheHole', name: 'Ace in the Hole' }, { key: 'perk:DMS', img: 'iconPerks_deadManSwitch', name: 'Dead Man’s Switch' }]);
    assert.ok(got['perk:Ace'].startsWith('data:image/png;base64,') && got['perk:DMS'].startsWith('data:image/png'));
    assert.deepStrictEqual(asked, ['imageinfo', 'pageimages']);
    const again = await new Icons(nodeSys(async () => { throw new Error('offline'); }), dir).get([{ key: 'perk:Ace' }]); assert.ok(again['perk:Ace'], 'served from disk');
  });

  await t('power icons: the right file for every killer, never the bear trap from the "Powers" page; old ones cleared', async () => {
    const I = require('../src/core/icons'); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uro-pw-'));
    fs.writeFileSync(path.join(dir, 'map.json'), JSON.stringify({ 'power:Item_Slasher_DreamInducer': { u: 'https://w/trap.png' }, 'perk:x': { u: 'https://w/x.png' } }));
    fs.writeFileSync(path.join(dir, 'power_Item_Slasher_DreamInducer'), 'old');
    const files = { 'File:IconPowers dreamDemon.png': 'https://w/dream.png', 'File:IconPowers trap.png': 'https://w/trap.png', 'File:IconPowers hiddenPursuit.png': 'https://w/xeno.png', 'File:IconPowers newThing.png': 'https://w/new.png' };
    const fake = async (url, o) => {
      const q = new URLSearchParams(o.body), titles = q.get('titles').split('|');
      assert.ok(titles.length <= 50, 'wiki takes 50 titles at most');
      if (q.get('prop') === 'imageinfo') return { ok: true, json: async () => ({ query: { pages: titles.map(t => files[t] ? { title: t, imageinfo: [{ thumburl: files[t] }] } : { title: t, missing: true }) } }) };
      return { ok: true, json: async () => ({ query: { redirects: titles.map(t => ({ from: t, to: 'Powers' })), pages: [{ title: 'Powers', thumbnail: { source: 'https://w/trap.png' } }] } }) };
    };
    const ic = new I.Icons(nodeSys(fake), dir); await ic.ready;
    assert.ok(!ic.map['power:Item_Slasher_DreamInducer'] && ic.map['perk:x'], 'cached power icons are thrown away, others kept');
    assert.ok(!fs.existsSync(path.join(dir, 'power_Item_Slasher_DreamInducer')));
    const es = [{ key: 'power:Item_Slasher_DreamInducer', img: 'iconPowers_dreamMaster', name: 'Dream Demon' }, { key: 'power:Item_Slasher_Beartrap', img: 'iconPowers_trap', name: 'Bear Trap' },
      { key: 'power:Item_Slasher_K33Power', img: 'iconPowers_hiddenPursuit_active', name: 'Hidden Pursuit' }, { key: 'power:K99', img: 'T_UI_iconPowers_Odd', name: 'New Thing' }, { key: 'power:K98', img: 'T_UI_x', name: 'Mystery' }];
    for (let i = 0; i < 20; i++) es.push({ key: 'perk:p' + i, img: 'iconPerks_p' + i, name: 'P' + i });
    await ic.resolve(es);
    assert.deepStrictEqual(es.slice(0, 5).map(e => ic.map[e.key].u), ['https://w/dream.png', 'https://w/trap.png', 'https://w/xeno.png', 'https://w/new.png', null]);
    assert.strictEqual(I.camel("Playtime's Over"), 'playtimesOver');
  });
  await t('UroWesk channels: new video and going live notify once, not on first check', async () => {
    const { Social, parseFeed, isLive } = require('../src/core/social');
    const feed = id => `<feed><entry><yt:videoId>${id}</yt:videoId><title>Video ${id} &amp; more</title><link rel="alternate" href="https://www.youtube.com/watch?v=${id}"/><published>2026-12-01T10:00:00+00:00</published></entry></feed>`;
    assert.deepStrictEqual(parseFeed(feed('abc')).title, 'Video abc & more');
    assert.ok(!isLive('urowesk is offline') && isLive('1 hour, 4 minutes'));
    let vid = 'abc', up = 'urowesk is offline'; const notes = [];
    const fake = async url => ({ ok: true, text: async () => url.includes('youtube') ? feed(vid) : url.includes('/uptime/') ? up : 'Wesker adepts' });
    const so = new Social({ fetchImpl: fake, notify: (t, b, u) => notes.push([t, b, u]) });
    await so.checkVideo(); await so.checkLive(); assert.strictEqual(notes.length, 0, 'first check only remembers');
    vid = 'xyz'; await so.checkVideo(); up = '12 minutes'; await so.checkLive(); await so.checkLive();
    assert.deepStrictEqual(notes.map(n => n[0]), ['New UroWesk video', 'UroWesk is live on Twitch']);
    assert.strictEqual(notes[1][1], 'Wesker adepts'); assert.strictEqual(notes[1][2], 'https://www.twitch.tv/urowesk');
    const off = new Social({ fetchImpl: fake, notify: (t) => notes.push([t]), enabled: () => ({ video: false, live: false }), state: { seenVideo: 'old', live: false } });
    await off.checkVideo(); await off.checkLive(); assert.strictEqual(notes.length, 2, 'turned off in Settings');
  });

  console.log('0.17');
  await t('the overlay looks the same from its small package as from the whole log', () => {
    let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n, chars = ['k3', 'k20', 'k7', 's2', 's5'], now = Date.now();
    for (let round = 0; round < 150; round++) {
      const d = { matches: [], state: L.normState({}) }, s = d.state.settings, n = rnd(40);
      for (let i = 0; i < n; i++) { const c = chars[rnd(5)], k = c[0] === 'k';
        L.applyAdd(d, k ? rnd(4) ? { c, k: rnd(5) } : { c, k: rnd(9), mode: 'duo', p: 'Uro', pc: 'k3' } : rnd(3) ? { c, e: rnd(3) > 0 } : { c, mode: 'squad', n: rnd(5), q: rnd(2) ? 'Ace, Kate' : 'Meg' }, now - (n - i) * 7200e3); }
      s.last = { k: chars[rnd(3)], s: chars[3 + rnd(2)] }; s.squad.names = rnd(2) ? 'Kate, Ace' : ''; s.killerWin = 3 + rnd(2);
      if (rnd(2)) d.state.imported[s.last.k] = { cur: rnd(9), best: 20 };
      if (rnd(2)) s.main = { role: 'k', k: rnd(2) ? 'k20' : 'k7', s: 's2' };
      s.ov.mode = ['auto', 'solo', 'duo', 'squad'][rnd(4)]; s.ov.role = ['auto', 'k', 's'][rnd(3)];
      const sent = JSON.parse(JSON.stringify(L.overlayData(d)));
      assert.strictEqual(L.overlayHTML(sent, 'x'), L.overlayHTML(d, 'x'), JSON.stringify({ round, ov: s.ov, last: s.last }));
    }
    const big = { matches: [], state: L.normState({}) }; for (let i = 0; i < 3000; i++) big.matches.push(L.cleanMatch({ c: chars[i % 5], k: 4, e: true, t: now - (3000 - i) * 36e5 }));
    assert.ok(JSON.stringify(L.overlayData(big)).length < JSON.stringify(big).length / 3);
  });
  await t('the subscribe / follow animation: safe settings, turns, and your own words', () => {
    const p = L.normState({ settings: { pop: { on: 'both', yt: '<b>Join', tw: '  ', every: 7, stay: 12, anim: 'spin', mine: true, line: '' } } }).settings, d = L.normState({}).settings;
    assert.deepStrictEqual(p.pop, { on: 'both', name: '', line: '', yt: 'bJoin', tw: 'Follow', anim: 'slide', every: 10, stay: 12, mine: true, now: 0 }); assert.deepStrictEqual(L.popSites(p.pop), ['yt', 'tw']);
    assert.match(L.popHTML(d.pop, 'yt', { ...d, name: 'A&B' }), /A&amp;B.*Enjoying.*Subscribe<.*Subscribed</s); assert.match(L.popHTML(d.pop, 'tw', d), /Twitch.*Following</s); assert.match(L.popHTML(p.pop, 'yt', d), /bJoin.*Thank you</s);
    assert.strictEqual(L.overlayData({ matches: [], state: L.normState({}) }).more.pop.every, 10);
  });
  await t('today counts only today', () => {
    const noon = new Date(2026, 11, 26, 12).getTime(), day = 864e5, ms = [noon - day, noon - 36e5, noon, noon + day].map(t => ({ t }));
    assert.deepStrictEqual(L.today(ms, noon).map(m => m.t), [noon - 36e5, noon]); assert.deepStrictEqual(L.today([], noon), []);
  });
  await t('the moving background is on until you turn it off', () => {
    assert.strictEqual(L.normState({}).settings.bgMove, true); assert.strictEqual(L.normState({ settings: { bgMove: false } }).settings.bgMove, false);
  });

  console.log('store');
  await t('saves and reloads, survives a corrupt file', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uro-')), sys = nodeSys();
    const s = await Store.open(sys, dir); L.applyAdd(s.data, { c: 'k0', k: 4 }); s.data.secret.steamKey = 'abc'; await s.flush();
    const s2 = await Store.open(sys, dir); assert.strictEqual(s2.data.matches.length, 1); assert.strictEqual(s2.data.secret.steamKey, 'abc');
    s2.save(); L.applyAdd(s2.data, { c: 'k0', k: 1 }); s2.save(); await new Promise(r => setTimeout(r, 250)); assert.strictEqual(JSON.parse(fs.readFileSync(s.file, 'utf8')).matches.length, 2, 'save() writes shortly after');
    fs.writeFileSync(s.file, '{not json'); const s3 = await Store.open(sys, dir); assert.strictEqual(s3.data.matches.length, 0);
    assert.ok(fs.readdirSync(dir).some(f => f.includes('unreadable')));
    assert.strictEqual(normalize({ matches: [{ c: 'zzz', t: 1 }] }).matches.length, 0);
  });
  await t('updating keeps everything: logs, name, main, theme, adepts, streaks, Steam, settings (and a copy of the old file)', async () => {
    const sys = nodeSys(); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uro-up-'));
    // a data file as an older Uro (0.10) wrote it
    const old = { version: 1, installId: '0f8fad5b-d9cb-469f-a165-70867728950e', backup: { t: 5, file: 'x.json', count: 3 },
      matches: [{ t: 1e12, r: 'k', c: 'k20', k: 4, a: true }, { t: 1e12 + 1, r: 's', c: 's4', e: true, a: false }, { t: 1e12 + 2, r: 'k', c: 'k20', mode: 'duo', k: 7, p: 'Wesk', pc: 'k3' }, { t: 1e12 + 3, r: 's', c: 's4', mode: 'squad', n: 3, q: 'Ada, Chris' }],
      state: { adepts: { k20: true, s4: true }, redeemed: { CODE1: true }, steamInfo: { unlocked: 2, total: 100, t: 9 },
        settings: { name: 'Nihad', nameAsked: true, main: { role: 'k', id: 'k28' }, asked: true, killerWin: 4, duoWin: 7, squadWin: 2, rulesV: 1, adeptMode: true, hotkeys: true,
          last: { k: 'k20', s: 's4' }, region: 'eu-central-1', steamId: '76561198000000000', codeAlerts: false, mode: { k: 'duo', s: 'squad' }, duo: { name: 'Wesk', c: 'k3' }, squad: { names: 'Ada, Chris' },
          notify: { video: false, live: true, shrine: false, update: true }, collapsed: { hotkeys: true }, ov: { role: 'k', best: false, today: true, mode: 'duo' } } },
      feeds: { codes: { list: [{ code: 'A' }], t: 3 }, queues: { data: { x: 1 }, t: 4 }, seen: ['A'] }, secret: { steamKey: 'KEY123' } };
    fs.writeFileSync(path.join(dir, 'uro-data.json'), JSON.stringify(old));
    const s = await Store.open(sys, dir, '0.11.0'), st = s.data.state, set = st.settings;
    assert.strictEqual(s.data.matches.length, 4); assert.strictEqual(s.data.installId, old.installId); assert.strictEqual(s.data.secret.steamKey, 'KEY123');
    assert.deepStrictEqual(s.data.matches.map(m => m.mode || 'solo'), ['solo', 'solo', 'duo', 'squad']);
    assert.strictEqual(s.data.matches[3].q, 'Ada, Chris'); assert.strictEqual(s.data.matches[2].pc, 'k3');
    assert.deepStrictEqual([set.name, set.main.id, set.killerWin, set.duoWin, set.squadWin, set.steamId, set.codeAlerts, set.region], ['Nihad', 'k28', 4, 7, 2, '76561198000000000', false, 'eu-central-1']);
    assert.deepStrictEqual([set.mode.k, set.mode.s, set.duo.name, set.squad.names, set.notify.video, set.collapsed.hotkeys, set.ov.mode], ['duo', 'squad', 'Wesk', 'Ada, Chris', false, true, 'duo']);
    assert.ok(st.adepts.k20 && st.adepts.s4 && st.redeemed.CODE1); assert.strictEqual(s.data.feeds.codes.list.length, 1);
    assert.strictEqual(set.custom.on, false, 'new settings get their defaults');
    const copy = path.join(dir, 'uro-data from before 0.11.0.json'); assert.ok(fs.existsSync(copy)); assert.deepStrictEqual(JSON.parse(fs.readFileSync(copy, 'utf8')), old, 'the old file is kept as it was');
    assert.strictEqual(JSON.parse(fs.readFileSync(s.file, 'utf8')).appVersion, '0.11.0');
    for (const v of ['0.12.0', '0.13.0', '0.14.0', '0.15.0']) { await Store.open(sys, dir, v); await new Promise(r => setTimeout(r, 15)); } // copies: newest 3 only
    assert.deepStrictEqual(fs.readdirSync(dir).filter(f => f.startsWith('uro-data from')).sort(), ['uro-data from 0.12.0.json', 'uro-data from 0.13.0.json', 'uro-data from 0.14.0.json']);
    assert.strictEqual((await Store.open(sys, dir, '0.15.0')).data.state.settings.name, 'Nihad');
  });

  await t('Spotify panel: lyrics size and place are kept within limits', () => {
    const L = require('../src/shared/logic'), f = s => { const x = L.normState({ settings: s }).settings; return [x.spotText, x.spotPlace]; };
    assert.deepStrictEqual(f({}), [100, 'side']); assert.deepStrictEqual(f({ spotText: 140, spotPlace: 'bar' }), [140, 'bar']);
    assert.deepStrictEqual(f({ spotText: 9999, spotPlace: 'x' }), [220, 'side']);
  });

  console.log('releases');
  await t('release files: signed latest.json for Tauri, latest.yml files that move Electron copies over', () => {
    const { releaseFiles } = require('../scripts/release-files');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uro-rel-'));
    fs.writeFileSync(path.join(dir, 'Uro_0.12.0_x64-setup.exe'), 'installer bytes'); fs.writeFileSync(path.join(dir, 'Uro_0.12.0_x64-setup.exe.sig'), 'SIGWIN\n');
    fs.writeFileSync(path.join(dir, 'Uro_0.12.0_amd64.AppImage'), 'appimage bytes'); fs.writeFileSync(path.join(dir, 'Uro_0.12.0_amd64.AppImage.sig'), 'SIGLIN');
    fs.writeFileSync(path.join(dir, 'Uro_0.12.0_amd64.deb'), 'deb');
    const r = releaseFiles({ dir, tag: 'v0.12.0', repo: 'nihad-az/uro', now: Date.UTC(2026, 11, 3, 1, 2, 3) });
    assert.strictEqual(r.version, '0.12.0');
    const j = JSON.parse(fs.readFileSync(path.join(dir, 'latest.json'), 'utf8'));
    assert.strictEqual(j.version, '0.12.0'); assert.strictEqual(j.pub_date, '2026-12-03T01:02:03Z');
    assert.deepStrictEqual(j.platforms['windows-x86_64'], { signature: 'SIGWIN', url: 'https://github.com/nihad-az/uro/releases/download/v0.12.0/Uro_0.12.0_x64-setup.exe' });
    assert.strictEqual(j.platforms['linux-x86_64-appimage'].signature, 'SIGLIN');
    assert.ok(!JSON.stringify(j).includes('.deb'), 'the .deb is not offered as an update (installing it needs admin rights)');
    const y = fs.readFileSync(path.join(dir, 'latest.yml'), 'utf8');
    assert.ok(y.startsWith('version: 0.12.0\nfiles:\n  - url: Uro_0.12.0_x64-setup.exe\n'));
    assert.ok(y.includes('sha512: ' + require('crypto').createHash('sha512').update('installer bytes').digest('base64')) && y.includes('size: 15'));
    assert.ok(fs.readFileSync(path.join(dir, 'latest-linux.yml'), 'utf8').includes('path: Uro_0.12.0_amd64.AppImage'));
    assert.strictEqual(releaseFiles({ dir, tag: 'v0.12.0-test1', repo: 'x/y' }).version, '0.12.0', 'a test tag keeps the app version');
    fs.rmSync(path.join(dir, 'Uro_0.12.0_amd64.AppImage.sig')); assert.throws(() => releaseFiles({ dir, tag: 'v0.12.0', repo: 'x/y' }), /signature/);
  });

  console.log(`\n${passed} passed${failed ? `, ${failed} FAILED (see FAIL lines above)` : ''}${skipped ? `, ${skipped} skipped` : ''}`);
})();
