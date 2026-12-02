// Runs the stats worker against an in-memory SQLite database (Node's built-in node:sqlite).
import assert from 'assert';
import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import worker, { validPing, sumDownloads } from '../server/stats-worker/worker.js';

const db = new DatabaseSync(':memory:');
db.exec(fs.readFileSync(new URL('../server/stats-worker/schema.sql', import.meta.url), 'utf8'));
const D1 = { prepare: sql => ({ bind: (...a) => ({ run: async () => db.prepare(sql.replace(/\?(\d)/g, '?')).run(...expand(sql, a)), first: async () => db.prepare(sql.replace(/\?(\d)/g, '?')).get(...expand(sql, a)) }) }) };
function expand(sql, a) { return [...sql.matchAll(/\?(\d)/g)].map(m => a[+m[1] - 1]); }
const store = new Map();
globalThis.caches = { default: { match: async k => store.get(k.url), put: async (k, r) => { store.set(k.url, r); } } };
globalThis.fetch = async u => ({ ok: true, json: async () => [{ assets: [{ name: 'Uro-Setup-0.8.0.exe', download_count: 40 }, { name: 'latest.yml', download_count: 900 }, { name: 'Uro-0.8.0-mac.dmg', download_count: 7 }] }, { assets: [{ name: 'Uro-0.7.0-linux-x64.AppImage', download_count: 3 }] }] });
const env = { DB: D1, REPO: 'x/uro', SITE_ORIGIN: 'https://urowesk.com' }, ctx = { waitUntil() {} };
const call = (method, path, body) => worker.fetch(new Request('https://stats.example' + path, { method, body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }), env, ctx);

assert.ok(!validPing({ id: 'nope', v: '1.0.0', os: 'win32' }));
assert.strictEqual(sumDownloads([{ assets: [{ name: 'a.zip', download_count: 2 }, { name: 'a.zip.blockmap', download_count: 50 }] }]), 2);
const ids = ['3f1c2b9e-6a4d-4c8e-9f12-0a1b2c3d4e5f', '7b2a1c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'];
assert.strictEqual((await call('POST', '/ping', { id: ids[0], v: '0.8.0', os: 'win32' })).status, 204);
assert.strictEqual((await call('POST', '/ping', { id: ids[0], v: '0.8.1', os: 'win32' })).status, 204); // same install twice = one player
assert.strictEqual((await call('POST', '/ping', { id: ids[1], v: '0.8.0', os: 'darwin' })).status, 204);
assert.strictEqual((await call('POST', '/ping', { id: 'x', v: '0.8.0', os: 'win32' })).status, 400);
const r = await call('GET', '/stats'); const s = await r.json();
assert.deepStrictEqual([s.downloads, s.players, s.active30, s.active1, s.os.win32, s.os.darwin], [50, 2, 2, 2, 1, 1]);
assert.strictEqual(r.headers.get('Access-Control-Allow-Origin'), 'https://urowesk.com');
console.log('  ok  stats worker: pings, counts, downloads, CORS');
