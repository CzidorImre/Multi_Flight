// Turns "fly over there" into stick, pedals and pull, and a phone's gravity sensor into a control wheel. Pure code.
import { clamp } from './core.js'; import { stickFor, wild } from './physics.js';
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
