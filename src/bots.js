// Computer pilots for a dogfight. They fly the same physics with the same stick as everybody else, they only decide where to go and when to shoot.
import { clamp } from './core.js'; import { AIRCRAFT, createPlane, placeInAir, step, trimFor } from './physics.js'; import { chase, feet } from './aim.js'; import { inv, rot } from './physics.js'; import { GUN, angle, createGun, lead, noseOf, sizeOf } from './guns.js'; import { F } from './proto.js';
// off: how badly they aim (radians), see: how long until they notice you, pull: how hard they turn, hurt: how much their hits count,
// every, rest: how often they lose you out of sight and fly straight on, and for how long (seconds)
export const LEVELS = { rookie: { name: 'Rookie', off: 0.032, see: 1.5, pull: 0.45, hurt: 0.45, every: 9, rest: 6 }, veteran: { name: 'Veteran', off: 0.017, see: 0.8, pull: 0.7, hurt: 0.7, every: 13, rest: 4 }, ace: { name: 'Ace', off: 0.006, see: 0.25, pull: 1, hurt: 1.1, every: 45, rest: 1.8 } };
const NAMES = ['Kobra', 'Sólyom', 'Puma', 'Farkas', 'Holló', 'Medve'], DT = 1 / 60, unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
export function createBots(env, { rnd = Math.random } = {}) {
  const B = { list: [], players: new Map(), on: false }; let acc = 0;
  B.clear = () => { B.list.length = 0; B.players.clear(); B.on = false; };
  B.add = (level, plane, at) => { const i = B.list.length, L = LEVELS[level], b = { id: 90001 + i, name: `${NAMES[i % NAMES.length]}`, plane, livery: (i + 2) % 4, L, hp: GUN.hp, gun: createGun({ spread: 0.005, rnd }), dead: 0, k: 0, d: 0, t: rnd() * 9, plan: 'hunt', until: 0, hitAt: -9, seed: rnd() * 100 }; B.list.push(b); B.players.set(b.id, { id: b.id, name: b.name, plane, livery: b.livery }); B.spawn(b, at); B.on = true; return b; };
  B.spawn = (b, at) => { const p = (b.p = createPlane(b.plane)); p.mode = 'sim'; placeInAir(p, at.x, Math.max(at.y, env.ground(at.x, at.z) + 260), at.z, at.hdg, p.spec.vs * 2.3); p.throttle = p.rpm = 0.85; p.gearDown = false; p.gearPos = 0; if (p.mode === 'sim') p.trimSet = trimFor(p, p.spec.vs * 2.2); b.hp = GUN.hp; b.dead = 0; b.safe = 2.5; b.plan = 'hunt'; b.ft = 0; b.gun.clear(); };
  const think = (b, foe) => {
    const p = b.p, o = p.out, L = b.L, r = foe ? [foe.pos[0] - p.pos[0], foe.pos[1] - p.pos[1], foe.pos[2] - p.pos[2]] : null, d = r ? Math.hypot(...r) : 1e9, n = noseOf(p.q), V = o.V || 60, vs = p.spec.vs; let dir = [n[0], 0, n[2]], thr = 0.85, fire = false;
    if (foe) {
      const to = unit(r), fn = noseOf(foe.q), behind = angle(fn, [-to[0], -to[1], -to[2]]), chased = d < 900 && behind < 0.2 && angle(n, to) > 1.2;
      const nose = d < 1300 && behind < 0.35 && angle(n, to) < 0.35; if (b.t > b.until) { if (nose && b.t - (b.pass || -99) > 14) { b.plan = 'break'; b.pass = b.t; b.until = b.t + 1.6; b.way = rnd() < 0.5 ? -1 : 1; } else if (b.plan === 'hunt' && !b.on && d > 160 && b.t > (b.lost ?? (b.lost = b.t + L.every * (0.6 + rnd() * 0.8)))) { b.plan = 'lost'; b.until = b.t + L.rest * (0.7 + rnd() * 0.6); b.lost = b.until + L.every * (0.6 + rnd() * 0.8); } else if (d < 110) { b.plan = 'break'; b.until = b.t + 2.2; b.way = rnd() < 0.5 ? -1 : 1; } else if ((chased || b.t - b.hitAt < 0.6) && rnd() < 0.9 && b.t - (b.last || -9) > L.see + 1.5) { b.plan = 'dodge'; b.until = b.t + 1.8 + rnd() * 1.6; b.last = b.until; b.way = rnd() < 0.5 ? -1 : 1; } else b.plan = 'hunt'; }
      if (b.plan === 'hunt') {
        const A = lead(p.pos, p.vel, foe.pos, foe.vel), w = (f, k) => Math.sin(b.t * f + b.seed + k) * L.off, a = A && d < 1500 ? A.dir : unit([r[0] + foe.vel[0] * d / 900, r[1] + foe.vel[1] * d / 900, r[2] + foe.vel[2] * d / 900]); dir = unit([a[0] + w(1.3, 0), a[1] + w(1.7, 2), a[2] + w(1.1, 4)]);
        const off = A ? angle(n, A.dir) : 9; b.on = off < 0.06 ? (b.on || 0) + DT * 6 : 0; fire = !!A && d < GUN.reach * 0.85 && off < 0.045 + sizeOf(foe.spec) / Math.max(60, d) && b.on > L.see * 0.4 && (b.t % 1.7) < 1.0 && !foe.safe; thr = clamp(0.6 + (Math.hypot(...foe.vel) - V) * 0.03 + (d - 190) * 0.004, 0.1, 1); const D = b.wasD; b.wasD = A ? A.dir : null; if (D && A) { const w = angle(D, A.dir) < 0.2 ? [0, 1, 2].map((i) => (A.dir[i] - D[i]) / (3 * DT)) : [0, 0, 0], l = rot(inv(p.q), w), f = 0.25; b.bend = [(b.bend || [0, 0])[0] * (1 - f) + l[0] * f, (b.bend || [0, 0])[1] * (1 - f) + l[1] * f]; } else b.bend = [0, 0];
      } else if (b.plan === 'lost') { b.bend = [0, 0]; b.wasD = null; if (b.t - b.hitAt < L.see) b.until = 0; dir = unit([n[0], Math.sin(b.t * 0.7 + b.seed) * 0.08, n[2]]); thr = 0.7; }
      else { b.bend = [0, 0]; b.wasD = null; const s = b.way * (b.plan === 'dodge' ? 1.35 : 1.0), c = Math.cos(s), k = Math.sin(s), h = Math.hypot(n[0], n[2]) || 1, u = b.plan === 'dodge' ? Math.sin(b.t * 1.9 + b.seed) * 0.45 : 0.3; dir = unit([(n[0] * c - n[2] * k) / h, u, (n[0] * k + n[2] * c) / h]); thr = 1; }
    }
    if (foe && d < 1600 && V > Math.max(vs * 3.3, Math.hypot(...foe.vel) * 1.12)) thr = Math.min(thr, 0.25); // nobody turns well at full speed
    if (V < vs * 1.45) { dir = unit([dir[0], Math.min(dir[1], -0.12), dir[2]]); thr = 1; }                     // speed before everything
    let low = 1e9; for (const t of [0.5, 2, 4, 6.5]) low = Math.min(low, p.pos[1] + p.vel[1] * t - env.ground(p.pos[0] + p.vel[0] * t, p.pos[2] + p.vel[2] * t) - 30 * t); if (low < 90) { dir = unit([dir[0], Math.max(dir[1], clamp(0.18 + (90 - low) / 260, 0.18, 0.85)), dir[2]]); thr = 1; if (low < 0) fire = false; } // and the ground before that
    if (p.pos[1] > 4200) dir = unit([dir[0], Math.min(dir[1], -0.05), dir[2]]); b.dir = dir; b.thr = thr; b.pull = low < 260 ? 1 : b.plan === 'lost' ? Math.max(0.6, L.pull) : L.pull; b.fire = fire;
  };
  // one step for all of them. foe: { pos, vel, q, spec, safe } or null. onHit(bot) when one of their bullets finds you
  B.update = (dt, foe, onHit, onDown) => {
    acc = Math.min(acc + dt, 0.12); const go = []; while (acc >= DT) { acc -= DT; go.push(DT); } for (const b of B.list) {
      if (b.dead > 0) { b.dead -= dt; b.gun.update(dt, null, false); continue; } b.safe = Math.max(0, b.safe - dt); const p = b.p; for (const h of go) { b.t += h; if (((b.n = (b.n || 0) + 1) + b.id) % 3 === 0 || !b.dir) think(b, foe); const s = chase(p, b.dir, b.pull, b.bend); p.stick.x = s.x; p.stick.y = s.y; b.ft = feet(p, b.ft || 0, h); p.stick.r = p.mode === 'sim' ? b.ft : 0; p.throttle += clamp(b.thr - p.throttle, -h, h); step(p, h, env); if (p.crashed) break; }
      if (p.crashed) { onDown(b); continue; } b.gun.update(dt, { pos: p.pos, vel: p.vel, q: p.q, spec: p.spec }, b.fire && !b.safe, foe && !foe.safe ? [{ id: 0, pos: foe.pos, vel: foe.vel, r: sizeOf(foe.spec) * 0.9 }] : [], () => onHit(b)); } };
  // for the code that draws other pilots
  B.where = (q) => { const b = B.list.find((v) => v.id === q.id); if (!b || !b.p) return null; const p = b.p; return { p: p.pos, q: p.q, v: p.vel, rpm: p.rpm, flap: 0, gear: 0, f: (b.dead > 0 ? F.crashed : 0) | (b.gun.firing ? F.gun : 0) | (b.hp < 45 && !b.dead ? F.hurt : 0) }; };
  B.targets = () => B.list.filter((b) => !(b.dead > 0) && !b.safe).map((b) => ({ id: b.id, pos: b.p.pos, vel: b.p.vel, r: sizeOf(AIRCRAFT[b.plane]) }));
  return B;
}
