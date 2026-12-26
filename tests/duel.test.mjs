// Dogfights: bullets, aiming, computer pilots, and a server that does not believe everything.
import test from 'node:test'; import assert from 'node:assert/strict'; import WebSocket from 'ws';
import { createServer } from '../server/index.js'; import { packState, VERSION } from '../src/proto.js'; import { GUN, angle, backAt, createGun, lead, noseOf, pick, ringAt } from '../src/guns.js'; import { createBots, LEVELS } from '../src/bots.js'; import { fightDir } from '../src/aim.js'; import { AIRCRAFT, createPlane, placeInAir, step, trimFor } from '../src/physics.js';
const spec = AIRCRAFT.hauk, me = (o = {}) => ({ pos: [0, 1000, 0], vel: [0, 0, -100], q: [0, 0, 0, 1], spec, ...o }), dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const env = { ground: (x, z) => 150 * Math.sin(x / 900) * Math.cos(z / 700) + 100, normal: () => [0, 1, 0], water: () => false, wind: () => [0, 0, 0] };

test('aiming ahead: bullet and target arrive together', () => {
  for (const [p, v] of [[[0, 1000, -500], [80, 0, 0]], [[200, 1100, -400], [-60, 20, -90]], [[-300, 900, -600], [0, 0, 140]]]) { const m = me(), L = lead(m.pos, m.vel, p, v); for (let i = 0; i < 3; i++) assert.ok(Math.abs(m.pos[i] + (L.dir[i] * GUN.speed + m.vel[i]) * L.t - (p[i] + v[i] * L.t)) < 0.01); }
  assert.equal(lead([0, 0, 0], [0, 0, 0], [0, 0, -500], [0, 0, -1200]), null, 'faster than the bullet');
});
test('the gun hits what it is lined up with, at any frame rate, and nothing else', () => {
  for (const dt of [1 / 120, 1 / 60, 1 / 20]) { const g = createGun({ rnd: dice(5) }), t = [{ id: 1, pos: [0, 1000, -400], vel: [0, 0, -100], r: 4 }, { id: 2, pos: [60, 1000, -400], vel: [0, 0, -100], r: 4 }], n = {}; for (let s = 0; s < 1.5; s += dt) g.update(dt, me(), s < 1, t, (q) => { n[q.id] = (n[q.id] || 0) + 1; }); assert.ok(n[1] >= 13, `${n[1]} hits at ${dt}`); assert.equal(n[2], undefined); assert.ok(n[1] <= 1.1 / GUN.gap); }
});
test('it overheats, cools down and works again', () => { const g = createGun(); let t = 0; while (!g.jam && t < 20) { g.update(0.05, me(), true); t += 0.05; } assert.ok(Math.abs(t - GUN.hot) < 0.3, `after ${t} s`); assert.equal(g.update(0.05, me(), true).firing, false); for (let i = 0; i < 60; i++) g.update(0.05, me(), false); assert.equal(g.update(0.05, me(), true).firing, true); });
test('places to start from: everybody looks at the middle, and nobody comes back head on', () => {
  const c = { x: 500, y: 900, z: -300 }; for (let i = 0; i < 5; i++) { const s = ringAt(c, 1300, i, 5), d = [c.x - s.x, c.z - s.z], l = Math.hypot(...d); assert.ok(Math.abs(l - 1300) < 1 && (Math.sin(s.hdg) * d[0] - Math.cos(s.hdg) * d[1]) / l > 0.999); }
  for (let i = 0; i < 40; i++) { const s = backAt(c, 1900), d = [c.x - s.x, c.z - s.z], l = Math.hypot(...d), k = (Math.sin(s.hdg) * d[0] - Math.cos(s.hdg) * d[1]) / l; assert.ok(k > 0.5 && k < 0.75, String(k)); }
});
test('the target does not jump back and forth', () => { const a = { id: 1, pos: [30, 1000, -500], vel: [0, 0, 0] }, b = { id: 2, pos: [-28, 1000, -500], vel: [0, 0, 0] }; assert.equal(pick(me(), [a, b], 1).id, 1); assert.equal(pick(me(), [a, b], 2).id, 2); assert.equal(pick(me(), [], 1), null); });
test('the assisted stick: nothing keeps level, right goes right, and near a target it stays on it', () => {
  const p = createPlane('hauk'); placeInAir(p, 0, 1000, 0, 0, 100); assert.ok(angle(noseOf(p.q), fightDir(p, 0, 0, null).dir) < 0.01); assert.ok(fightDir(p, 1, 0, null).dir[0] > 0.8); assert.ok(fightDir(p, 0, 1, null).dir[1] > 0.6);
  const hot = { dir: noseOf(p.q).map((v, i) => v + [0.15, 0.05, 0][i]) }; assert.ok(fightDir(p, 0, 0, hot).w > 0.9); assert.equal(fightDir(p, -1, 0, hot).w, 0, 'pushing away lets go');
});
// a computer pilot against a plane that flies wide circles
const hunt = (type, level, seed, T = 90) => { const rnd = dice(seed), B = createBots(env, { rnd }), b = B.add(level, type, ringAt({ x: 0, y: 1200, z: 0 }, 1000, 0, 2)), p = createPlane(type); p.mode = 'easy'; placeInAir(p, 0, 1200, 700, 0, p.spec.vs * 2); let hits = 0, down = 0; for (let t = 0; t < T; t += 1 / 60) { p.stick.x = 0.35 * Math.sin(t / 9); p.throttle = 0.75; p.stick.y = Math.max(-0.4, Math.min(0.4, (1200 - p.pos[1]) / 300)); for (let i = 0; i < 2; i++) step(p, 1 / 120, env); B.update(1 / 60, { pos: p.pos, vel: p.vel, q: p.q, spec: p.spec, safe: false }, () => hits++, () => { down++; b.p.crashed = null; B.spawn(b, ringAt({ x: 0, y: 1200, z: 0 }, 1000, 0, 2)); }); } return { hits, down }; };
for (const type of ['lerke', 'bjorn', 'hauk', 'dev_plane']) test(`${type}: computer pilots stay out of the ground, and better ones shoot better`, () => { const sum = (l) => [3, 11, 29].reduce((a, s) => { const r = hunt(type, l, s); return { hits: a.hits + r.hits * LEVELS[l].hurt, down: a.down + r.down }; }, { hits: 0, down: 0 }), r = sum('rookie'), a = sum('ace'); assert.equal(r.down + a.down, 0); assert.ok(a.hits > r.hits, `ace ${a.hits}, rookie ${r.hits}`); });

const wait = (ms) => new Promise((r) => setTimeout(r, ms)), up = async (o) => { const s = createServer({ quiet: true, joinMs: 5000, countMs: 40, backMs: 60, ...o }); s.port = await s.listen(0, '127.0.0.1'); return s; };
const client = (s, name) => new Promise((ok, no) => { const ws = new WebSocket(`ws://127.0.0.1:${s.port}/ws`), c = { ws, msgs: [], send: (o) => ws.send(JSON.stringify(o)), of: (k) => c.msgs.filter((m) => m.k === k), at: (x) => ws.send(packState({ t: 1000, p: [x, 900, 0], q: [0, 0, 0, 1], v: [0, 0, -60], d: [0, 0, 0], rpm: 0.7, flap: 0, gear: 1, f: 0 })) }; ws.on('message', (d, b) => { if (b) return; const m = JSON.parse(d); c.msgs.push(m); if (m.k === 'you') { c.id = m.id; ok(c); } }); ws.on('error', no); ws.on('open', () => c.send({ k: 'hi', v: VERSION, name })); });
const ready = (s) => { for (const w of s.rooms.get('world').duel.who.values()) { w.back = 0; w.ev = 30; } };
const begin = async (s, all, plane = 'hauk') => { all[0].send({ k: 'duel', plane }); await wait(30); for (const c of all.slice(1)) c.send({ k: 'djoin' }); await wait(30); all[0].send({ k: 'dnow' }); await wait(70); all.forEach((c, i) => c.at(i * 200)); await wait(20); ready(s); };

test('a dogfight on the server: join, hits, three kills, result', async () => {
  const s = await up(), a = await client(s, 'A'), b = await client(s, 'B'), c = await client(s, 'C'); await begin(s, [a, b]); const go = b.of('dgo')[0]; assert.equal(go.plane, 'hauk'); assert.deepEqual(go.who, [a.id, b.id]); assert.equal(go.at, a.of('dgo')[0].at);
  c.send({ k: 'race', id: 'fjord' }); await wait(30); assert.equal(c.of('busy').length, 1, 'no race during a dogfight'); a.send({ k: 'hit', id: b.id, n: 4 }); await wait(30); assert.deepEqual(b.of('dhit')[0], { k: 'dhit', id: b.id, by: a.id, hp: GUN.hp - 4 * GUN.dmg });
  for (let i = 0; i < 3; i++) { ready(s); a.send({ k: 'hit', id: b.id, n: 8 }); a.send({ k: 'hit', id: b.id, n: 8 }); await wait(40); } assert.equal(b.of('dkill').length, 3); const e = c.of('dend')[0]; assert.deepEqual(e.l, [[a.id, 3, 0], [b.id, 0, 3]]); assert.equal(e.names[a.id], 'A'); assert.equal(s.rooms.get('world').duel, null); for (const q of [a, b, c]) q.ws.close(); await s.close();
});
test('hits that cannot be true do not count', async () => {
  const s = await up(), a = await client(s, 'A'), b = await client(s, 'B'), c = await client(s, 'C'); await begin(s, [a, b]); const d = s.rooms.get('world').duel, hp = () => d.who.get(b.id).hp;
  c.send({ k: 'hit', id: b.id, n: 8 }); a.send({ k: 'hit', id: a.id, n: 8 }); a.send({ k: 'hit', id: c.id, n: 8 }); a.send({ k: 'hit', id: 'x', n: 'y' }); await wait(40); assert.equal(hp(), GUN.hp); assert.equal(d.who.get(a.id).hp, GUN.hp);
  b.at(9000); await wait(30); a.send({ k: 'hit', id: b.id, n: 8 }); await wait(30); assert.equal(hp(), GUN.hp, 'far out of reach'); b.at(200); await wait(30); d.who.get(b.id).back = Date.now() + 5000; a.send({ k: 'hit', id: b.id, n: 8 }); await wait(30); assert.equal(hp(), GUN.hp, 'just came back');
  ready(s); d.who.get(a.id).ev = 3; d.who.get(a.id).evT = Date.now(); a.send({ k: 'hit', id: b.id, n: 1e9 }); await wait(30); assert.ok(hp() >= GUN.hp - 4 * GUN.dmg, 'more than the gun can fire'); for (const q of [a, b, c]) q.ws.close(); await s.close();
});
test('crashing counts for whoever hit you last, latecomers may join, leaving ends it', async () => {
  const s = await up(), a = await client(s, 'A'), b = await client(s, 'B'), c = await client(s, 'C'); await begin(s, [a, b]); a.send({ k: 'hit', id: b.id, n: 2 }); await wait(20); b.send({ k: 'down' }); await wait(30); assert.deepEqual([b.of('dkill')[0].by, b.of('dkill')[0].l[0]], [a.id, [a.id, 1, 0]]); ready(s); a.send({ k: 'down' }); await wait(30); assert.equal(a.of('dkill')[1].by, 0, 'nobody gets a point for that');
  c.send({ k: 'djoin' }); await wait(30); assert.equal(c.of('dgo').length, 2 - 0, 'told about the start, then let in'); assert.equal(a.of('dst').at(-1).l.length, 3); b.send({ k: 'dquit' }); await wait(30); assert.equal(a.of('dend').length, 0); c.ws.close(); await wait(50); assert.equal(a.of('dend').length, 1); assert.equal(s.rooms.get('world').duel, null); for (const q of [a, b]) q.ws.close(); await s.close();
});
test('nobody comes: it is called off, and time runs out', async () => {
  const s = await up({ joinMs: 60, duelMs: 200 }), a = await client(s, 'A'), b = await client(s, 'B'); a.send({ k: 'duel', plane: 'nonsense' }); await wait(120); assert.equal(b.of('duel').at(-1).why, 'alone'); a.send({ k: 'duel', plane: 'hauk' }); await wait(20); b.send({ k: 'djoin' }); await wait(400); assert.equal(a.of('dend').length, 1); for (const q of [a, b]) q.ws.close(); await s.close();
});
