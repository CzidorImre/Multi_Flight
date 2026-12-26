// Turns "fly over there" into stick, pedals and pull, and a phone's gravity sensor into a control wheel. Pure code.
import { clamp } from './core.js'; import { inv, rot, stickFor, wild } from './physics.js';
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
// p: aircraft, dir: unit vector in the world where the pilot wants to go
export function aimStick(p, dir, dt = 1 / 120) {
  const o = p.out, s = p.spec, acro = wild(s) || !!s.jet, V = Math.max(20, o.V || 20), ex = wrap(Math.atan2(dir[0], -dir[2]) - (o.heading || 0)), el = Math.asin(clamp(dir[1], -0.98, 0.98)), slow = clamp((V / s.vs - 1.12) / 0.5, 0, 1);
  if (p.onGround) return { x: 0, y: V > s.vs * 0.92 ? clamp(0.28 + el * 2.2, -0.2, 0.75) : clamp(el * 1.2, -0.3, 0.35), r: clamp(ex * 2.4, -1, 1) };
  const top = (acro ? 1.18 : 0.98) * (0.45 + 0.55 * slow), want = clamp(ex * 1.9, -top, top), bank = o.bank || 0, climb = clamp(el, -1.1, acro ? 1.1 : 0.62) * (el > 0 ? slow : 1), e0 = s.glide ? Math.min(climb, (V / s.vs - 1.38) * 0.45) : climb, ey = e0 - (o.gamma || 0);
  if (p.mode !== 'sim') return { x: clamp(want / ((wild(s) ? 69 : 62) * Math.PI / 180), -1, 1), y: Math.abs(ey) < 0.012 ? 0 : clamp(ey * 2.6 + Math.sign(ey) * 0.06, -0.8, 0.95), r: 0 };
  // your own hands: bank first, then the pull the turn needs, held by the same law the assisted mode uses and turned back into a stick position
  const pr = -p.w[2], q = p.w[0], cb = Math.max(0.28, Math.cos(bank)), a = o.alpha || 0, aLim = (s.aStall - (wild(s) ? 4 : 2.6)) * Math.PI / 180, gl = (4.2 * 9.81) / V;
  let qd = clamp(ey * 1.5, -0.35, 0.35) * cb + (Math.abs(bank) < 1.45 ? (9.81 / V) * Math.sin(bank) * Math.tan(clamp(bank, -1.25, 1.25)) : 0); if (a > aLim * 0.55) qd = Math.min(qd, (aLim - a) * 3.6 - 0.3 * q); qd = clamp(qd, -gl * 0.45, gl);
  p.aimI = clamp((p.aimI ?? p.d.e) + (qd - q) * dt * 1.6, -0.6, 0.6); const y = stickFor(p, (qd - q) * 1.25 + (qd * 0.42) / clamp(V / (s.vs * 2), 0.45, 1.4) + p.aimI); p.trimSet = clamp(p.trimSet + clamp(y * 0.2, -0.05, 0.05) * dt, -1, 1); // and the trim wheel slowly takes the load off
  return { x: clamp((want - bank) * 1.7 - pr * 0.42, -1, 1), y, r: 0 };
}
// pedals that keep the slip ball in the middle by themselves, for the ways of steering that leave no thumb for them
export const feet = (p, r, dt) => { const o = p.out, w = p.onGround ? 0 : clamp(((9.81 / Math.max(20, o.V || 20)) * Math.sin(o.bank || 0) * Math.cos(o.pitch || 0) + p.w[1]) * 1.4 + (o.beta || 0) * 2.4, -0.8, 0.8); return r + (w - r) * Math.min(1, dt * 9); };
// gravity in the phone's own axes (x right, y up, z out of the glass) and how far the picture is turned
export function tiltAngles(gx, gy, gz, turn) { const t = (turn * Math.PI) / 180, x = gx * Math.cos(t) + gy * Math.sin(t), y = -gx * Math.sin(t) + gy * Math.cos(t), l = Math.hypot(gx, gy, gz) || 1; return { roll: Math.hypot(x, y) / l < 0.18 ? 0 : Math.atan2(-x, y), pitch: Math.atan2(gz, Math.hypot(x, y)) }; }
// two thumbs on a wheel: turning it rolls, pulling it towards you climbs. One thumb alone works like a stick
export function wheelStick(l, r, k) {
  if (l && r) { const a = (r.y - r.y0 - l.y + l.y0) / 2; return { x: clamp(a / (78 * k), -1, 1), // the same thumb travel on every screen, however wide the wheel is
    y: clamp((l.y - l.y0 + r.y - r.y0) / 2 / (62 * k), -1, 1) }; }
  const q = l || r; return q ? { x: clamp((q.x - q.x0) / (74 * k), -1, 1), y: clamp((q.y - q.y0) / (62 * k), -1, 1) } : { x: 0, y: 0 };
}
// How a fighter pilot turns: roll until the target is straight up in the canopy, then pull. Close to the target only small corrections.
// dir: where the nose should go, bend: how fast that direction itself is turning (rad/s, body right and up)
export function chase(p, dir, pull = 1, bend = [0, 0], dt = 1 / 60) {
  const o = p.out, s = p.spec, V = Math.max(25, o.V || 25), b = rot(inv(p.q), dir), off = Math.acos(clamp(-b[2], -1, 1)), q = p.w[0], pr = -p.w[2], near = clamp(1.25 - off / 0.14, 0, 1);
  // where the lift has to point: at the target, plus enough against gravity, plus along with a target that keeps moving
  const g = rot(inv(p.q), [0, 9.81 / V, 0]), rx = b[0] * 2.6 + bend[0] + g[0], ry = b[1] * 2.6 + bend[1] + g[1], roll = off > 0.03 || Math.hypot(rx, ry) > 0.05 ? Math.atan2(rx, Math.abs(ry) < 1e-4 && Math.abs(rx) < 1e-4 ? 1 : ry) : 0;
  const lined = Math.cos(roll), gmax = (s.gmax * 0.88 * pull * 9.81) / V, aLim = (s.aStall - 3.0) * Math.PI / 180, a = o.alpha || 0;
  let qd = near > 0 ? b[1] * 5.5 + bend[1] + g[1] * 0.6 : 0; qd = qd * near + (1 - near) * (lined > 0 ? Math.min(gmax, off * 3.2 + 0.05) * lined : off > 2.4 ? gmax * 0.5 : g[1]); qd = clamp(qd, -gmax * 0.4, gmax); if (a > aLim * 0.6) qd = Math.min(qd, (aLim - a) * 3.4 - 0.25 * q);
  p.chI = clamp((p.chI ?? p.d.e) + (qd - q) * dt * 2.4, -0.6, 0.6); const y = stickFor(p, (qd - q) * 1.3 + (qd * 0.42) / clamp(V / (s.vs * 2), 0.45, 1.4) + p.chI), want = clamp(roll * (2.2 + near), -s.roll * 0.75, s.roll * 0.75);
  return { x: clamp((want - pr * 0.55) / (s.roll * 0.62), -1, 1), y: clamp(y, -0.7, 1), off };
}
// Assisted steering in a dogfight: the stick says where the nose should go, and the plane pulls there as hard as it can take.
// With the thumb nearly still and a target close to the nose, it stays on the target by itself. hot: { dir, bend } or null
export function fightDir(p, x, y, hot) {
  const n = rot(p.q, [0, 0, -1]), m = Math.hypot(x, y), hd = Math.atan2(n[0], -n[2]), el = Math.asin(clamp(n[1], -1, 1)), H = hd + x * 1.25, E = clamp(m < 0.05 ? el * 0.985 : el + y * 0.95, -1.2, 1.2); let dir = [Math.sin(H) * Math.cos(E), Math.sin(E), -Math.cos(H) * Math.cos(E)], w = 0;
  if (hot) { const c = n[0] * hot.dir[0] + n[1] * hot.dir[1] + n[2] * hot.dir[2], off = Math.acos(clamp(c, -1, 1)), a = [hot.dir[0] - n[0], hot.dir[1] - n[1], hot.dir[2] - n[2]], b = [dir[0] - n[0], dir[1] - n[1], dir[2] - n[2]], same = m < 0.05 ? 1 : (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / ((Math.hypot(...a) || 1) * (Math.hypot(...b) || 1)); w = clamp(1.6 - off / 0.45, 0, 1) * clamp(0.35 + same, 0, 1) * clamp(1.75 - m, 0, 1); const d = dir.map((v, i) => v + (hot.dir[i] - v) * w), l = Math.hypot(...d) || 1; dir = d.map((v) => v / l); }
  return { dir, w };
}
