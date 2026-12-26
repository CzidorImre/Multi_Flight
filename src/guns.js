// Guns: bullets that really fly, where to aim for a moving target, and what counts as a hit. Pure code, for the page, the computer pilots and the tests.
import { clamp } from './core.js'; import { rot } from './physics.js'; import { GUN } from './proto.js';
export { GUN };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const noseOf = (q) => rot(q, [0, 0, -1]), angle = (a, b) => Math.acos(clamp(dot(a, b), -1, 1));
// which way to point the nose so that a bullet and the target arrive at the same spot. t: how long that takes, null when it gets away
export function lead(pos, vel, tPos, tVel) {
  const r = sub(tPos, pos), v = sub(tVel, vel), a = dot(v, v) - GUN.speed ** 2, b = 2 * dot(r, v), c = dot(r, r), D = b * b - 4 * a * c; if (D < 0 || a >= 0) return null;
  const t = (-b - Math.sqrt(D)) / (2 * a); return t > 0 ? { dir: unit([r[0] + v[0] * t, r[1] + v[1] * t, r[2] + v[2] * t]), t, dist: len(r) } : null;
}
export const sizeOf = (spec) => clamp(spec.len * 0.36, 3, 5.2); // how close a bullet has to pass
// a gun and its bullets in the air. me: { pos, vel, q, spec }, targets: [{ id, pos, vel, r }]
export function createGun({ spread = 0.0035, rnd = Math.random } = {}) {
  const G = { list: [], heat: 0, jam: false, shot: 0, firing: false }; let wait = 0;
  G.clear = () => { G.list.length = 0; G.heat = 0; G.jam = false; G.firing = false; };
  G.update = (dt, me, fire, targets = [], onHit = () => {}, { help = 0, ground = null, onGround = null } = {}) => {
    G.shot = 0; for (let i = G.list.length - 1; i >= 0; i--) {
      const b = G.list[i], step = Math.min(dt, b.l); let hit = null, best = 2; for (const t of targets) { // both move, so look at the bullet as the target sees it
        const r0 = sub(b.p, t.pos), rv = sub(b.v, t.vel), k = clamp(-dot(r0, rv) / (dot(rv, rv) || 1), 0, step), m = [r0[0] + rv[0] * k, r0[1] + rv[1] * k, r0[2] + rv[2] * k]; if (dot(m, m) < t.r * t.r && k / step < best) { best = k / step; hit = t; } }
      if (hit) { onHit(hit, b); G.list.splice(i, 1); continue; } b.p[0] += b.v[0] * dt; b.p[1] += b.v[1] * dt; b.p[2] += b.v[2] * dt; b.l -= dt; if (b.l <= 0) G.list.splice(i, 1); else if (ground && b.p[1] < ground(b.p[0], b.p[2])) { if (onGround) onGround(b.p); G.list.splice(i, 1); } }
    G.firing = !!fire && !G.jam && !!me; G.heat = clamp(G.heat + (G.firing ? dt / GUN.hot : -dt / GUN.cool), 0, 1); if (G.heat >= 1) G.jam = true; else if (G.jam && G.heat < 0.35) G.jam = false; if (!G.firing) { wait = Math.max(0, wait - dt); return G; }
    wait -= dt; while (wait <= 0) { wait += GUN.gap; const n = noseOf(me.q); let d = n; if (help) { let near = 0.06; for (const t of targets) { const L = lead(me.pos, me.vel, t.pos, t.vel); if (!L || L.dist > GUN.reach * 1.2) continue; const a = angle(n, L.dir); if (a < near) { near = a; d = unit([n[0] + (L.dir[0] - n[0]) * help, n[1] + (L.dir[1] - n[1]) * help, n[2] + (L.dir[2] - n[2]) * help]); } } }
      const s = () => (rnd() + rnd() - 1) * spread, w = unit([d[0] + s(), d[1] + s(), d[2] + s()]), o = rot(me.q, [me.spec.b * 0.045 * (G.list.length % 2 ? 1 : -1), -0.25, -me.spec.len * 0.42]);
      G.list.push({ p: [me.pos[0] + o[0], me.pos[1] + o[1], me.pos[2] + o[2]], v: [w[0] * GUN.speed + me.vel[0], w[1] * GUN.speed + me.vel[1], w[2] * GUN.speed + me.vel[2]], l: GUN.life }); G.shot++; }
    return G; };
  return G;
}
// the one you are fighting: near the middle of the view and not far away, and it does not jump back and forth
export function pick(me, list, now) { const n = noseOf(me.q); let best = null, bs = 1e9; for (const t of list) { const r = sub(t.pos, me.pos), d = len(r) || 1, a = angle(n, [r[0] / d, r[1] / d, r[2] / d]), s = d * (0.35 + a) * (now === t.id ? 0.7 : 1); if (s < bs) { bs = s; best = t; } } return best; }
// where to come back into a fight: some way off, flying past it instead of straight at it
export const backAt = (c, r, rnd = Math.random) => { const a = rnd() * Math.PI * 2, side = rnd() < 0.5 ? -1 : 1, h = a + Math.PI + side * 0.9; return { x: c.x + Math.sin(a) * r, y: c.y, z: c.z - Math.cos(a) * r, hdg: Math.atan2(Math.sin(h), Math.cos(h)) }; };
// places on a ring, everybody looks at the middle. i of n
export const ringAt = (c, r, i, n, turn = 0) => { const a = turn + (i / n) * Math.PI * 2; return { x: c.x + Math.sin(a) * r, y: c.y + (i % 3) * 40, z: c.z - Math.cos(a) * r, hdg: Math.atan2(-Math.sin(a), -Math.cos(a)) }; };
