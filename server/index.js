// Multi Flight server: hosts the game files and relays players to each other. No database, no accounts, nothing stored.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { VERSION, BODY, TYPES, RATE, SAY, OPEN, openMap, cleanName, cleanRoom, saneBody } from '../src/proto.js';
const HERE = path.dirname(fileURLToPath(import.meta.url)), MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.bin': 'application/octet-stream', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8' };
const APP = new Set(['http://localhost']); // the pages inside the Android app come from this address, no website can use it
const num = (v, a, b, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };

export function createServer(opt = {}) {
  const E = { dir: process.env.PUBLIC_DIR || path.join(HERE, '../dist/public'), appDir: process.env.APP_DIR || path.join(HERE, '../app'), perRoom: num(process.env.MAX_PER_ROOM, 2, 64, 24), total: num(process.env.MAX_PLAYERS, 2, 1000, 120), perIp: num(process.env.MAX_PER_IP, 1, 200, 12), trust: process.env.TRUST_PROXY !== '0', joinMs: 15000, countMs: 6000, tailMs: 90000, beatMs: 10000, quiet: false, ...opt }, log = (...a) => E.quiet || console.log(new Date().toISOString(), ...a);
  // ---- static files, read once and kept in memory, so no request ever touches the disk
  const files = new Map(); const walk = (d, base = '') => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name), u = base + '/' + f.name; if (f.isDirectory()) walk(p, u); else { const raw = fs.readFileSync(p), ext = path.extname(f.name), zip = ['.html', '.js', '.json', '.webmanifest', '.txt'].includes(ext); files.set(u, { raw, br: zip ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } }) : null, gz: zip ? zlib.gzipSync(raw, { level: 9 }) : null, type: MIME[ext] || 'application/octet-stream', tag: '"' + crypto.createHash('sha1').update(raw).digest('base64url').slice(0, 20) + '"', keep: /\.[0-9a-f]{8}\.\w+$/.test(f.name) }); } } };
  if (fs.existsSync(E.dir)) walk(E.dir); else log('no game files in', E.dir, '(run "npm run build" first)');
  // the Android app, if one was built: the newest app/multi-flight-1.2.3.apk
  const apk = (() => { try { const best = fs.readdirSync(E.appDir).map((f) => /^multi-flight-(\d+)\.(\d+)\.(\d+)\.apk$/.exec(f)).filter(Boolean).map((m) => ({ file: m[0], name: m.slice(1).join('.'), code: +m[1] * 10000 + +m[2] * 100 + +m[3] })).sort((x, y) => y.code - x.code)[0]; if (!best) return null; const raw = fs.readFileSync(path.join(E.appDir, best.file)); return { ...best, raw, tag: '"' + crypto.createHash('sha1').update(raw).digest('base64url').slice(0, 20) + '"' }; } catch { return null; } })();
  const rooms = new Map(); let nextId = 1, online = 0; const ips = new Map(), started = Date.now();
  const head = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' blob:; worker-src blob: 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src data:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'" };
  const srv = http.createServer((q, r) => {
    const u = (q.url || '/').split('?')[0]; if (q.method !== 'GET' && q.method !== 'HEAD') { r.writeHead(405, { Allow: 'GET, HEAD' }); return r.end(); }
    if (u === '/api/info') { const o = q.headers.origin; r.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin', ...(APP.has(o) ? { 'Access-Control-Allow-Origin': o } : {}), ...head }); return r.end(JSON.stringify({ game: 'multi-flight', v: VERSION, online, worlds: Object.fromEntries(Object.keys(OPEN).map((m) => [m, [...rooms.values()].filter((R) => R.map === m).reduce((n, R) => n + R.p.size, 0)])), max: E.perRoom, ...(apk ? { app: { name: apk.name, code: apk.code, mb: Math.round(apk.raw.length / 1048576) } } : {}), up: Math.round((Date.now() - started) / 1000) })); }
    if (u === '/multi-flight.apk' && apk) { const h = { ...head, 'Content-Type': 'application/vnd.android.package-archive', 'Content-Disposition': `attachment; filename="multi-flight-${apk.name}.apk"`, 'Cache-Control': 'no-cache', ETag: apk.tag }; if (q.headers['if-none-match'] === apk.tag) { r.writeHead(304, h); return r.end(); } r.writeHead(200, { ...h, 'Content-Length': apk.raw.length }); return r.end(q.method === 'HEAD' ? undefined : apk.raw); }
    const f = files.get(u === '/' ? '/index.html' : u); if (!f) { r.writeHead(404, { 'Content-Type': 'text/plain', ...head }); return r.end('Not found'); }
    const h = { ...head, 'Content-Type': f.type, ETag: f.tag, 'Cache-Control': f.keep ? 'public, max-age=31536000, immutable' : 'no-cache', Vary: 'Accept-Encoding' }; if (q.headers['if-none-match'] === f.tag) { r.writeHead(304, h); return r.end(); }
    const enc = String(q.headers['accept-encoding'] || ''), z = f.br && /\bbr\b/.test(enc) ? ['br', f.br] : f.gz && /\bgzip\b/.test(enc) ? ['gzip', f.gz] : null, body = z ? z[1] : f.raw; if (z) h['Content-Encoding'] = z[0]; h['Content-Length'] = body.length; r.writeHead(200, h); r.end(q.method === 'HEAD' ? undefined : body);
  }); srv.headersTimeout = 15000; srv.requestTimeout = 60000;
  // ---- players
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false });
  const ipOf = (q) => { const a = q.socket.remoteAddress || '?', x = q.headers['x-forwarded-for']; return E.trust && x && /^(::ffff:)?(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|^::1$/.test(a) ? String(x).split(',')[0].trim() : a; };
  srv.on('upgrade', (q, s, h) => {
    const no = (c, t) => { s.write(`HTTP/1.1 ${c} ${t}\r\nConnection: close\r\n\r\n`); s.destroy(); }; s.on('error', () => {});
    if ((q.url || '').split('?')[0] !== '/ws') return no(404, 'Not Found'); const o = q.headers.origin; if (o && !APP.has(o)) { let host = ''; try { host = new URL(o).host; } catch { return no(403, 'Forbidden'); } if (![q.headers.host, q.headers['x-forwarded-host']].includes(host)) return no(403, 'Forbidden'); }
    const ip = ipOf(q); if (online >= E.total || (ips.get(ip) || 0) >= E.perIp) return no(503, 'Server Full'); wss.handleUpgrade(q, s, h, (ws) => join(ws, ip));
  });
  const tell = (c, m) => { if (c.ws.readyState === 1) c.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); }, all = (R, m, but) => { const s = JSON.stringify(m); for (const c of R.p.values()) if (c !== but) tell(c, s); };
  const card = (c) => ({ id: c.id, name: c.name, plane: c.plane, livery: c.livery }), hourOf = (R) => (R.hour + ((Date.now() - R.at) / 3600000) * 24) % 24;
  // a room belongs to the map of whoever opened it. Someone on the other map is told which one to load
  const roomFor = (want, map) => { let n = want || OPEN[map], i = 1; const open = openMap(n), base = open && OPEN[open]; if (open && open !== map) return { why: 'map', map: open }; while ((rooms.get(n)?.p.size || 0) >= E.perRoom) { if (n !== base && !(open && i > 1)) return { why: 'full' }; n = base + ++i; } let R = rooms.get(n); if (R && R.map !== map) return { why: 'map', map: R.map }; if (!R) { R = { name: n, map, p: new Map(), hour: 17.6, at: Date.now(), race: null, tick: 0 }; rooms.set(n, R); } return R; };
  function join(ws, ip) {
    online++; ips.set(ip, (ips.get(ip) || 0) + 1); const c = { ws, ip, id: 0, room: null, body: Buffer.alloc(BODY), has: false, seen: Date.now(), alive: true, ev: 20, evT: Date.now(), st: 40, stT: Date.now(), bad: 0 }; ws.binaryType = 'nodebuffer';
    const hello = setTimeout(() => { if (!c.room) ws.close(4000, 'no hello'); }, 8000);
    ws.on('pong', () => { c.alive = true; }); ws.on('error', () => {});
    ws.on('close', () => { clearTimeout(hello); online--; const k = (ips.get(ip) || 1) - 1; k > 0 ? ips.set(ip, k) : ips.delete(ip); const R = c.room; if (!R) return; R.p.delete(c.id); all(R, { k: 'out', id: c.id }); dropRacer(R, c.id); if (!R.p.size) rooms.delete(R.name); log('left', c.name, R.name, `${online} online`); });
    ws.on('message', (m, bin) => {
      const now = Date.now(); if (bin) { c.st = Math.min(40, c.st + ((now - c.stT) / 1000) * 40); c.stT = now; if (c.st < 1) return; c.st--; if (!c.room || m.length !== BODY + 1 || m[0] !== 1) return; const d = new DataView(m.buffer, m.byteOffset, m.length); if (!saneBody(d, 1)) return; m.copy(c.body, 0, 1); c.has = true; c.fresh = true; c.seen = now; return; }
      c.ev = Math.min(20, c.ev + ((now - c.evT) / 1000) * 8); c.evT = now; if (c.ev < 1) { if (++c.bad > 200) ws.close(4008, 'too fast'); return; } c.ev--; let q; try { q = JSON.parse(m.toString()); } catch { return; } if (!q || typeof q !== 'object') return; try { handle(c, q, now); } catch (e) { log('bad message', e.message); }
    });
  }
  function handle(c, q, now) {
    if (q.k === 'ping') return tell(c, { k: 'pong', t: num(q.t, 0, 1e15, 0), s: now });
    if (q.k === 'hi') { if (c.room) return; if (q.v !== VERSION) { tell(c, { k: 'no', why: 'old' }); return c.ws.close(4001, 'version'); } const R = roomFor(cleanRoom(q.room), OPEN[q.map] ? q.map : 'skarvind'); if (R.why) { tell(c, { k: 'no', ...R }); return c.ws.close(4002, R.why); } do { c.id = nextId; nextId = (nextId % 65000) + 1; } while (R.p.has(c.id)); setMe(c, q); c.room = R; R.p.set(c.id, c); tell(c, { k: 'you', id: c.id, room: R.name, now, hour: hourOf(R), players: [...R.p.values()].filter((o) => o !== c).map(card), race: R.race && R.race.phase === 'join' ? lobby(R) : null }); all(R, { k: 'in', p: card(c) }, c); return log('joined', c.name, R.name, `${online} online`); }
    const R = c.room; if (!R) return;
    if (q.k === 'me') { setMe(c, q); all(R, { k: 'is', p: card(c) }, c); }
    else if (q.k === 'say') { const i = num(q.i, 0, SAY.length - 1, -1); if (i >= 0 && now - (c.said || 0) > 900) { c.said = now; all(R, { k: 'say', id: c.id, i: Math.floor(i) }, c); } }
    else if (q.k === 'time') { if (now - (R.set || 0) < 400) return; R.set = now; R.hour = num(q.h, 0, 24, 12); R.at = now; all(R, { k: 'time', h: R.hour, by: c.id }, c); }
    else if (q.k === 'race') { const id = String(q.id || '').replace(/[^a-z0-9-]/g, '').slice(0, 16); if (!id || (R.race && R.race.phase !== 'done')) return tell(c, { k: 'busy' }); R.race = { id, by: c.id, phase: 'join', end: now + E.joinMs, who: new Map([[c.id, { g: 0, t: 0, fin: 0 }]]) }; clearTimeout(R.rt); R.rt = setTimeout(() => go(R), E.joinMs); all(R, lobby(R)); }
    else if (q.k === 'join') { const r = R.race; if (r && r.phase === 'join' && !r.who.has(c.id)) { r.who.set(c.id, { g: 0, t: 0, fin: 0 }); all(R, lobby(R)); } }
    else if (q.k === 'now') { const r = R.race; if (r && r.phase === 'join' && r.by === c.id) { clearTimeout(R.rt); go(R); } }
    else if (q.k === 'gate' || q.k === 'fin') { const r = R.race, w = r && r.phase === 'run' && r.who.get(c.id); if (!w || w.fin || w.out) return; const t = num(q.t, 0, 3600, 0); if (t < w.t) return; if (q.k === 'gate') { const i = num(q.i, 0, 60, 0); if (i !== w.g + 1) return; w.g = i; w.t = t; } else { if (now < r.at + 5000) return; w.fin = Math.max(0.1, t); w.t = t; w.g = 99; if (!r.tail) r.tail = setTimeout(() => done(R), E.tailMs); } r.dirty = true; if (q.k === 'fin') stand(R); if ([...r.who.values()].every((v) => v.fin || v.out)) done(R); }
    else if (q.k === 'quit') dropRacer(R, c.id);
  }
  const setMe = (c, q) => { c.name = cleanName(q.name) || 'Pilot ' + c.id; c.plane = TYPES.includes(q.plane) ? q.plane : TYPES[0]; c.livery = Math.floor(num(q.livery, 0, 15, 0)); };
  // ---- races
  const lobby = (R) => ({ k: 'race', id: R.race.id, by: R.race.by, left: Math.max(0, R.race.end - Date.now()), who: [...R.race.who.keys()] });
  function go(R) { const r = R.race; if (!r || r.phase !== 'join') return; r.phase = 'run'; r.at = Date.now() + E.countMs; all(R, { k: 'go', id: r.id, at: r.at, who: [...r.who.keys()] }); }
  const order = (r) => [...r.who.entries()].sort(([, a], [, b]) => (a.out || 0) - (b.out || 0) || (a.fin && b.fin ? a.fin - b.fin : a.fin ? -1 : b.fin ? 1 : b.g - a.g || a.t - b.t)).map(([id, w]) => [id, w.g, +(w.fin || 0).toFixed(2), w.out ? 1 : 0]);
  const stand = (R) => { R.race.dirty = false; all(R, { k: 'stand', l: order(R.race) }); };
  function done(R) { const r = R.race; if (!r || r.phase === 'done') return; clearTimeout(r.tail); r.phase = 'done'; const names = Object.fromEntries([...r.who.keys()].map((id) => [id, R.p.get(id)?.name || 'Gone'])); all(R, { k: 'res', id: r.id, l: order(r), names }); R.race = null; }
  function dropRacer(R, id) { const r = R.race, w = r && r.who.get(id); if (!w) return; if (r.phase === 'join') { r.who.delete(id); if (r.by === id || !r.who.size) { clearTimeout(R.rt); R.race = null; if (R.p.size) all(R, { k: 'race', id: null }); } else all(R, lobby(R)); return; } if (!w.fin) { w.out = 1; r.dirty = true; } if ([...r.who.values()].every((v) => v.fin || v.out)) done(R); }
  // ---- relay: everyone nearby at full rate, far away players a few times a second
  const px = (c, i) => c.body.readFloatLE(4 + i * 4); const relay = setInterval(() => {
    const now = Date.now(); for (const R of rooms.values()) { R.tick++; if (R.race && R.race.phase === 'run' && R.race.dirty && R.tick % 4 === 0) stand(R); if (R.p.size < 2) continue; const L = [...R.p.values()].filter((c) => c.has && now - c.seen < 4000);
      for (const c of R.p.values()) { if (c.ws.readyState !== 1 || c.ws.bufferedAmount > 65536) continue; const out = []; for (const o of L) { if (o === c || !o.fresh && R.tick % 15) continue; if (c.has) { const d = Math.hypot(px(o, 0) - px(c, 0), px(o, 2) - px(c, 2)); if (d > 6000 && (R.tick + o.id) % 5) continue; } out.push(o); if (out.length === 63) break; } if (!out.length) continue; const b = Buffer.allocUnsafe(2 + out.length * (2 + BODY)); b[0] = 2; b[1] = out.length; out.forEach((o, i) => { const k = 2 + i * (2 + BODY); b.writeUInt16LE(o.id, k); o.body.copy(b, k + 2); }); c.ws.send(b); }
      for (const o of L) o.fresh = false; }
  }, 1000 / RATE);
  const beat = setInterval(() => { for (const ws of wss.clients) { const c = [...rooms.values()].flatMap((R) => [...R.p.values()]).find((q) => q.ws === ws); if (c && !c.alive) { ws.terminate(); continue; } if (c) c.alive = false; ws.ping(); } }, E.beatMs);
  return { srv, rooms, E, listen: (port = 0, host = '0.0.0.0') => new Promise((r) => srv.listen(port, host, () => { log(`Multi Flight on port ${srv.address().port}, ${files.size} files`); r(srv.address().port); })), close: () => new Promise((r) => { clearInterval(relay); clearInterval(beat); for (const R of rooms.values()) { clearTimeout(R.rt); if (R.race) clearTimeout(R.race.tail); } for (const w of wss.clients) w.terminate(); srv.close(() => r()); srv.closeAllConnections?.(); }) };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { const s = createServer(); await s.listen(num(process.env.PORT, 1, 65535, 8080)); for (const e of ['SIGTERM', 'SIGINT']) process.on(e, () => s.close().then(() => process.exit(0))); }
