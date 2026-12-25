// The autopilot: flies to a point or holds a heading, climbs over high ground and goes around what it cannot climb over.
// It moves the same stick as you do and needs the Assisted control laws.
import { clamp } from './core.js';
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
// how close counts as being there: a fast jet cannot turn on a small circle
export const reach = (p) => Math.max(520, (p.out.V || 0) ** 2 / 11);
const WAYS = [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.4, -1.4, 2, -2, 2.7, -2.7];
// to: { x, z } or { hdg }, plus alt (height above the sea) and clear (least height above the ground). Returns the height it is aiming for
export function autopilot(p, to, solid) {
  const o = p.out, s = p.spec, V = Math.max(o.V || 0, s.vs), hd = o.heading || 0, far = Math.max(1, V / 95), want = to.x === undefined ? to.hdg : Math.atan2(to.x - p.pos[0], -(to.z - p.pos[2]));
  let n = p.nav; if (!n || p.t > n.t || p.t < n.t - 1) { // a few times a second: fly every way in the head first
    const ds = 60 * far, turn = (9.81 * 0.85 * ds) / (V * V), climb = s.glide ? -0.02 : 0.10; let best = null;
    for (const w of WAYS) { const a = want + w; let x = p.pos[0], z = p.pos[2], h = hd, need = -9, hi = -1e9; for (let d = ds; d < 3900 * far; d += ds) { h += clamp(wrap(a - h), -turn, turn); x += Math.sin(h) * ds; z -= Math.cos(h) * ds; const g = solid(x, z) + to.clear; need = Math.max(need, (g - p.pos[1]) / d); hi = Math.max(hi, g - Math.max(0, d - 900 * far) * 0.05); }
      const c = Math.abs(w) * 0.25 + Math.max(0, need - climb) * 4 - (n && Math.abs(wrap(a - n.hdg)) < 0.12 ? 0.05 : 0); if (!best || c < best.c) best = { c, hdg: a, hi, need }; }
    n = p.nav = { ...best, t: p.t + 0.25 };
  }
  const alt = Math.max(to.alt, n.hi), dy = alt - p.pos[1]; p.stick.x = clamp(wrap(n.hdg - hd) * 1.5, -0.72, 0.72);
  if (s.glide) { p.stick.y = 0; p.throttle = 1; return alt; } // no engine: hold the speed and hope for rising air
  const up = Math.max(clamp(dy * 0.09, -5 * far, Math.max(9, V * 0.17)), Math.min(V * 0.3, n.need * V * 1.25)); // the second one is what the ground ahead asks for
  p.stick.y = clamp((up - p.vel[1]) * 0.10 * Math.min(1, 75 / V), -0.45, 0.62); p.throttle = s.jet ? clamp(0.5 + (s.vs * 2.4 - V) * 0.03 + dy * 0.002, 0, 0.9) : clamp(0.68 + dy * 0.004, 0.45, 1); return alt;
}
