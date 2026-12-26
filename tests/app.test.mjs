// The Android app: addresses people type, what the server does for the app, and that both ends of the bridge fit together.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { app, serverUrl, shortUrl } from '../src/app.js'; import { createServer } from '../server/index.js'; import WebSocket from 'ws';

test('an address somebody types becomes a full one', () => {
  for (const [a, b] of [['192.168.1.20', 'http://192.168.1.20:8480/'], [' 192.168.1.20:9000 ', 'http://192.168.1.20:9000/'], ['http://192.168.1.20:8480/', 'http://192.168.1.20:8480/'], ['http://box.local:8480/#m=miskolc&r=abc', 'http://box.local:8480/'], ['https://fly.example.com/', 'https://fly.example.com/'], ['server', 'http://server:8480/'], ['', ''], [null, ''], ['not an address', 'http://notanaddress:8480/'], ['javascript:alert(1)', ''], ['http://a:b@c/', ''], ['1.2.3.4:99999', '']]) assert.equal(serverUrl(a), b, String(a));
  assert.equal(shortUrl('http://192.168.1.20:8480/'), '192.168.1.20:8480'); assert.equal(shortUrl('https://fly.example.com/'), 'https://fly.example.com'); assert.equal(shortUrl(''), '');
  assert.equal(app, null, 'a browser is not the app');
});

const APP = 'http://localhost', near = async (o, f) => { const s = createServer({ quiet: true, ...o }), port = await s.listen(0, '127.0.0.1'); try { await f(s, port); } finally { await s.close(); } };
const knock = (port, origin) => new Promise((ok) => { const w = new WebSocket(`ws://127.0.0.1:${port}/ws`, { origin }); w.on('open', () => { w.terminate(); ok(101); }); w.on('unexpected-response', (_, r) => { r.resume(); ok(r.statusCode); }); w.on('error', () => ok(0)); });

test('the server lets the app in, and still no other website', () => near({}, async (_, port) => {
  const ask = (origin) => fetch(`http://127.0.0.1:${port}/api/info`, { headers: { origin } });
  const a = await ask(APP); assert.equal(a.headers.get('access-control-allow-origin'), APP); assert.match(a.headers.get('vary'), /origin/i); assert.equal((await a.json()).game, 'multi-flight');
  assert.equal((await ask('https://evil.example')).headers.get('access-control-allow-origin'), null);
  assert.equal(await knock(port, APP), 101); assert.equal(await knock(port, 'https://evil.example'), 403); assert.equal(await knock(port, 'http://localhost:3000'), 403);
}));

test('the server hands out the newest app, and says which one it is', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apk-')); for (const [f, t] of [['multi-flight-2.9.0.apk', 'old'], ['multi-flight-2.10.1.apk', 'new'], ['multi-flight-9.9.apk', 'odd'], ['notes.txt', 'x']]) fs.writeFileSync(path.join(dir, f), t);
  await near({ appDir: dir }, async (_, port) => {
    const u = `http://127.0.0.1:${port}`; assert.deepEqual((await (await fetch(u + '/api/info')).json()).app, { name: '2.10.1', code: 21001, mb: 0 });
    const r = await fetch(u + '/multi-flight.apk'); assert.equal(r.headers.get('content-type'), 'application/vnd.android.package-archive'); assert.match(r.headers.get('content-disposition'), /attachment; filename="multi-flight-2\.10\.1\.apk"/); assert.equal(await r.text(), 'new');
    assert.equal((await fetch(u + '/multi-flight.apk', { headers: { 'if-none-match': r.headers.get('etag') } })).status, 304);
  });
  await near({ appDir: path.join(dir, 'nothing') }, async (_, port) => { const u = `http://127.0.0.1:${port}`; assert.equal((await (await fetch(u + '/api/info')).json()).app, undefined); assert.equal((await fetch(u + '/multi-flight.apk')).status, 404); });
  fs.rmSync(dir, { recursive: true });
});

const java = path.join(import.meta.dirname, '../android/src/io/github/czidorimre/multiflight/MainActivity.java');
test('everything the page asks the phone for exists there', { skip: !fs.existsSync(java) && 'no Android sources here' }, () => {
  const has = new Set([...fs.readFileSync(java, 'utf8').matchAll(/@JavascriptInterface\s+public \w+ (\w+)\(/g)].map((m) => m[1])), asks = new Set([...fs.readFileSync(path.join(import.meta.dirname, '../src/app.js'), 'utf8').matchAll(/\bA\.(\w+)\(/g)].map((m) => m[1]));
  assert.ok(asks.size > 5); for (const a of asks) assert.ok(has.has(a), a + ' is missing in MainActivity.java');
});
