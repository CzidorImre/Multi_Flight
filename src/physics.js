// Six degree of freedom flight model. Metres, seconds, radians. Body axes: +X right wing, +Y up, -Z nose.
import { clamp, lerp, smooth } from './core.js';
const G = 9.81, D2R = Math.PI / 180;
// price in kr: 0 = available from the start, anything else has to be bought in the hangar
export const AIRCRAFT = {
  lerke: { name: 'Lerke 200', role: 'Touring single', price: 0, mass: 1150, S: 13.5, b: 11, c: 1.23, I: [1500, 2300, 3300], prop: { P: 152e3, Ts: 3300 }, CL0: 0.30, CLa: 5.0, aStall: 15.5, CD0: 0.027, k: 0.045, flapL: 0.55, flapD: 0.045, roll: 1.75, pitch: 1.15, vne: 98, vs: 28, gmax: 4.4, ail: 0.68, rig: 0.60, pf: 0.27, gear: { h: 1.22, track: 1.35, base: 1.75, tail: 0.62 }, retract: false, len: 8.0, eye: [-0.0, 0.62, -0.25], cam: 13.5 },
  falk: { name: 'Falk X3', role: 'Aerobatic', price: 0, mass: 880, S: 10.8, b: 8.2, c: 1.33, I: [720, 1500, 1900], prop: { P: 255e3, Ts: 5600 }, CL0: 0.10, CLa: 5.1, aStall: 18, CD0: 0.030, k: 0.055, flapL: 0.35, flapD: 0.03, roll: 5.4, pitch: 2.1, vne: 125, vs: 30, gmax: 8, ail: 1, rig: 0.42, pf: 0.12, gear: { h: 1.18, track: 1.15, base: 1.6, tail: 0.6 }, retract: false, len: 7.0, eye: [0, 0.66, 0.35], cam: 12 },
  orkan: { name: 'Orkan J2', role: 'Light jet', price: 0, mass: 3600, S: 18.8, b: 10.4, c: 1.95, I: [6400, 15500, 20500], jet: { T: 19500 }, CL0: 0.16, CLa: 4.5, aStall: 16, CD0: 0.0205, k: 0.052, flapL: 0.75, flapD: 0.06, roll: 2.7, pitch: 1.25, vne: 235, vs: 44, gmax: 6.5, ail: 0.95, gear: { h: 1.38, track: 1.6, base: 3.6, tail: 0.55 }, retract: true, len: 11.6, eye: [0, 0.72, -1.7], cam: 18.5 },
  // gear.aft: the third wheel is under the tail, gear.low is how far that one hangs below the centre
  bjorn: { name: 'Bjørn 9', tame: true, role: 'Radial biplane, slow and unbreakable', price: 0, mass: 4800, S: 71.5, b: 18.2, c: 2.35, I: [30000, 27000, 46000], prop: { P: 745e3, Ts: 19500, tq: 3200, Tc: 17000 }, CL0: 0.34, CLa: 4.7, aStall: 17, CD0: 0.052, k: 0.050, flapL: 0.70, flapD: 0.055, roll: 1.05, pitch: 0.85, vne: 85, vs: 25, gmax: 3.6, ail: 0.85, rig: 0.66, pf: 0.34, gear: { h: 2.05, track: 1.75, fwd: 1.05, aft: 5.5, low: 0.92 }, retract: false, len: 12.6, eye: [-0.42, 1.36, -1.95], cam: 20 },
  terne: { name: 'Terne S', role: 'Seaplane with wheels in the floats', price: 0, mass: 1520, S: 17.2, b: 11.6, c: 1.5, I: [2500, 3300, 4700], prop: { P: 236e3, Ts: 6100 }, CL0: 0.33, CLa: 5.0, aStall: 16, CD0: 0.040, k: 0.046, flapL: 0.60, flapD: 0.050, roll: 1.6, pitch: 1.1, vne: 84, vs: 27, gmax: 4.0, ail: 0.72, rig: 0.60, pf: 0.22, gear: { h: 1.98, track: 1.28, base: 2.35, tail: 0.75 }, float: { x: 1.28, f: 2.7, a: 2.1, h: 1.80 }, retract: true, len: 8.4, eye: [-0.24, 0.42, -0.75], cam: 14.5 },
  hauk: { name: 'Hauk 9', role: 'Wartime fighter', price: 0, mass: 3000, S: 22.5, b: 11.2, c: 2.08, I: [4800, 9200, 12800], prop: { P: 1100e3, Ts: 15500, tq: 3000, Tc: 9000 }, CL0: 0.14, CLa: 4.9, aStall: 17, CD0: 0.0215, k: 0.050, flapL: 0.45, flapD: 0.06, roll: 3.1, pitch: 1.55, vne: 205, vs: 38, gmax: 8, acro: true, ail: 0.95, rig: 0.34, pf: 0.22, gear: { h: 1.72, track: 1.05, fwd: 0.92, aft: 4.55, low: 0.52 }, retract: true, len: 9.2, eye: [0, 0.78, 0.55], cam: 15 },
  make: { name: 'Måke 18', role: 'Glider. The lever is the air brake', price: 0, mass: 460, S: 10.6, b: 18, c: 0.62, I: [1500, 720, 2150], glide: true, CL0: 0.36, CLa: 5.7, aStall: 14.5, CD0: 0.0118, k: 0.0122, flapL: 0.35, flapD: 0.02, roll: 1.25, pitch: 1.0, vne: 75, vs: 19, gmax: 5.3, ail: 1, gear: { h: 0.66, track: 0.42, fwd: 0.16, aft: 4.2, low: 0.12 }, retract: false, len: 7.2, eye: [0, 0.42, -1.05], cam: 16 },
  lyn: { name: 'Lyn 39', role: 'Fighter jet with afterburner', price: 0, mass: 8600, S: 30, b: 8.6, c: 4.3, I: [16000, 78000, 90000], jet: { T: 56000, ab: 84000 }, m0: 0.92, CL0: 0.06, CLa: 3.05, aStall: 23, CD0: 0.0195, k: 0.115, flapL: 0.18, flapD: 0.03, roll: 4.6, pitch: 1.7, vne: 420, vs: 62, gmax: 9, acro: true, ail: 0.9, gear: { h: 1.82, track: 1.2, base: 4.7, tail: 0.85 }, retract: true, len: 14.4, eye: [0, 0.80, -4.5], cam: 23 },
  dev_plane: { name: 'dev_plane', role: 'JAS 39 Gripen of the Hungarian Air Force, afterburner included', price: 0, paint: false, mass: 8800, S: 30, b: 8.6, c: 4.3, I: [16200, 78000, 90000], jet: { T: 54000, ab: 80500 }, m0: 0.92, CL0: 0.06, CLa: 3.05, aStall: 23, CD0: 0.0190, k: 0.115, flapL: 0.18, flapD: 0.03, roll: 4.7, pitch: 1.7, vne: 420, vs: 62, gmax: 9, acro: true, ail: 0.9, gear: { h: 1.785, track: 1.13, base: 4.17, tail: 0.85 }, retract: true, len: 14.1, eye: [0, 0.72, -3.7], cam: 22 },
};
export const wild = (s) => s.roll > 4 || !!s.acro;
export const v3 = (x = 0, y = 0, z = 0) => [x, y, z];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function rot(q, v) { const [x, y, z, w] = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2]; return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x]; }
export const inv = (q) => [-q[0], -q[1], -q[2], q[3]];
export function qmul(a, b) { return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]; }
export function qEuler(heading, pitch, bank) { const s = Math.sin, c = Math.cos, y = [0, s(-heading / 2), 0, c(-heading / 2)], x = [s(pitch / 2), 0, 0, c(pitch / 2)], z = [0, 0, s(-bank / 2), c(-bank / 2)]; return qmul(qmul(y, x), z); }

export function createPlane(type = 'lerke') {
  return { type, spec: AIRCRAFT[type], pos: v3(), vel: v3(), q: [0, 0, 0, 1], w: v3(), throttle: 0, rpm: 0, flaps: 0, flapPos: 0, gearDown: true, gearPos: 1, brake: false, mode: 'easy', stick: { x: 0, y: 0, r: 0 }, d: { a: 0, e: 0, r: 0 }, trim: 0, trimSet: 0, law: '', ball: 0, show: { a: 0, e: 0, r: 0 }, gammaRef: null, out: {}, onGround: false, wheels: [0, 0, 0], crashed: null, t: 0, engine: true, touch: null, tow: null, onWater: false };
}
export const airDensity = (y) => 1.225 * Math.exp(-Math.max(0, y) / 9300);
// how much elevator a full pull and a full turn of the trim wheel give (same pitching moment for every aircraft)
const elevK = (s) => (s.tame ? 0.165 : 0.25) / (s.pitch * 0.3844), trimK = (s) => 0.11 / (s.pitch * 0.3844);
const thrustAt = (s, rpm, V, rho, qb) => (s.glide ? 0 : s.jet ? (rpm * s.jet.T + (s.jet.ab ? smooth(0.90, 1, rpm) * (s.jet.ab - s.jet.T) : 0)) * Math.pow(rho / 1.225, 0.75) * (1 - 0.22 * Math.min(1, V / 330)) : Math.min(rpm * s.prop.Ts * (1 - 0.0028 * V), (Math.pow(rpm, 1.35) * s.prop.P * 0.82) / Math.max(V, 12)) * Math.pow(rho / 1.225, 0.85) - (1 - rpm) * 0.10 * qb * 0.35);
// where the trim wheel has to be so that you can let go of the stick as you hold it now
// how far you have to hold the stick for this much elevator, with the trim wheel where it is and the air pushing back
export function stickFor(p, de) { const s = p.spec, V = p.out.V || 1, va = s.vs * Math.sqrt(s.gmax), soft = wild(s) ? 0.48 : 0.60; let e = (de - p.trimSet * trimK(s)) / (elevK(s) * (va / Math.max(V, va)) ** 2); if (e < 0) e /= 0.8; const m = Math.min(1, Math.abs(e)); let v = Math.min(1, m / soft); for (let i = 0; i < 6; i++) v -= (v * (soft + (1 - soft) * v * v) - m) / (soft + 3 * (1 - soft) * v * v); return Math.sign(e) * clamp(v, 0, 1); }
export const trimHeld = (p) => clamp(p.d.e / trimK(p.spec), -1, 1);
// trim wheel position for level flight at speed V, and the power that holds it
export function trimFor(p, V) { const s = p.spec, rho = airDensity(p.pos[1]), CL = (2 * s.mass * G) / (rho * s.S * V * V), a = clamp((CL - s.CL0 - s.flapL * p.flapPos) / s.CLa, -0.06, s.aStall * D2R * 0.85); return clamp((0.62 * (a - 0.035) - 0.02 + 0.02 * p.flapPos) / (s.pitch * 0.3844) / trimK(s), -1, 1); }
export function powerFor(p, V) { const s = p.spec, rho = airDensity(p.pos[1]), qb = 0.5 * rho * V * V, CL = (s.mass * G) / (qb * s.S), D = qb * s.S * (s.CD0 + s.k * CL * CL + s.flapD * p.flapPos + 0.018 * p.gearPos * (s.retract ? 1 : 0)); let a = 0, b = 1; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (thrustAt(s, m, V, rho, qb) < D) a = m; else b = m; } return (a + b) / 2; }

// the steered wheel first (nose or tail), then left and right
export function gearPoints(s) { const g = s.gear; return g.aft ? [[0, -g.low, g.aft], [-g.track, -g.h, -g.fwd], [g.track, -g.h, -g.fwd]] : [[0, -g.h, -g.base], [-g.track, -g.h, g.tail], [g.track, -g.h, g.tail]]; }
// nose up angle of an aircraft that sits on its tail wheel
export const sitting = (s) => (s.gear.aft ? Math.atan2(s.gear.h - s.gear.low, s.gear.fwd + s.gear.aft) : 0);
const HULL = (s) => [[-s.b / 2, 0.05, 0.1], [s.b / 2, 0.05, 0.1], [0, -0.35, -s.len * 0.42], [0, -0.3, s.len * 0.45], [0, 1.4, s.len * 0.42], [0, -0.55, 0]].map((q, i) => (s.gear.aft ? [[q[0], s.glide ? 0.5 : q[1], q[2]], [q[0], s.glide ? 0.5 : q[1], q[2]], [0, -0.42, -s.len * 0.36], [0, 0.1, s.len * 0.45], q, [0, -0.45, 0]][i] : q)).map((q, i) => (s.float && i > 4 ? [0, -0.8, 0] : q));

// env: { ground(x,z)->height, normal(x,z)->[x,y,z], water(x,z)->bool, wind(p,t)->[x,y,z] }
export function step(p, dt, env) {
  const s = p.spec, y = p.pos[1], rho = airDensity(y), W = env.wind ? env.wind(p.pos, p.t) : [0, 0, 0]; p.t += dt;
  const va = [p.vel[0] - W[0], p.vel[1] - W[1], p.vel[2] - W[2]], vb = rot(inv(p.q), va), V = Math.max(0.5, Math.hypot(vb[0], vb[1], vb[2]));
  const u = -vb[2], alpha = Math.atan2(-vb[1], Math.max(u, 0.5)), beta = Math.asin(clamp(vb[0] / V, -1, 1)), qb = 0.5 * rho * V * V, qS = qb * s.S;
  const f = rot(p.q, [0, 0, -1]), up = rot(p.q, [0, 1, 0]), rt = rot(p.q, [1, 0, 0]);
  const pitch = Math.asin(clamp(f[1], -1, 1)), bank = Math.atan2(-rt[1], up[1]), speed = Math.hypot(...p.vel), gamma = Math.asin(clamp(p.vel[1] / Math.max(speed, 1), -1, 1));
  p.gearPos = clamp(p.gearPos + (s.retract && !p.gearDown ? -dt : dt) / 2.2, 0, 1); p.flapPos += clamp(p.flaps - p.flapPos, -dt * 0.22, dt * 0.22);
  const target = p.engine ? p.throttle : 0; p.rpm += (target - p.rpm) * Math.min(1, dt * (s.jet ? 0.55 + 0.6 * p.rpm : 2.4));

  // --- control laws
  const eff = clamp(qb / (0.5 * 1.225 * (s.vs * 1.75) ** 2), 0.02, 3.2), Vs = V / Math.sqrt(1), st = p.stick; let da, de, dr;
  const sim = p.mode === 'sim'; if (sim && p.law === 'easy') p.trimSet = clamp(p.d.e / trimK(s), -1, 1); else if (!sim && p.law === 'sim') { p.trim = clamp(p.d.e, -0.6, 0.6); p.gammaRef = null; } p.law = p.mode;
  const rollMax = s.roll * clamp(V / (s.vs * 2.1), 0.25, 1.15), aLim = (s.aStall - (wild(s) ? 4 : 2.4)) * D2R;
  if (p.mode === 'easy') {
    const inverted = up[1] < 0.05, acro = wild(s), bankMax = (acro ? 69 : 62) * D2R; let pd;
    if (p.onGround && V < s.vs * 1.25) pd = -bank * 2; else { const want = st.x * bankMax; let e = want - bank; if (e > Math.PI) e -= 2 * Math.PI; if (e < -Math.PI) e += 2 * Math.PI; pd = clamp(e * 2.6, -rollMax, rollMax); }
    const cb = Math.max(0.28, Math.cos(bank)), turn = Math.abs(bank) < 1.45 ? (G / Math.max(V, 20)) * Math.sin(bank) * Math.tan(clamp(bank, -1.25, 1.25)) : 0;
    let qd; if (Math.abs(st.y) > 0.06 || p.onGround) { const sy = Math.sign(st.y) * Math.max(0, Math.abs(st.y) - 0.06) / 0.94; qd = sy * s.pitch * 0.62 * clamp(V / (s.vs * 1.8), 0.35, 1.1) * (sy > 0 ? 1 : 0.8) + turn * 0.96; p.gammaRef = null; if (!p.onGround) { if (pitch > 0.95 && sy > 0) qd *= smooth(1.25, 0.95, pitch); if (pitch < -1.0 && sy < 0) qd *= smooth(-1.3, -1.0, pitch); if (!acro && sy > 0 && V < s.vs * 1.8) qd = Math.min(qd, (0.10 + 0.62 * (V / s.vs - 1) - pitch) * 1.4 + turn); } }
    else { if (p.gammaRef === null) p.gammaRef = Math.abs(gamma) < 0.05 ? 0 : clamp(gamma, -0.45, 0.45); let gr = p.gammaRef; if (s.glide) gr = clamp((V - s.vs * 1.45 / Math.sqrt(cb)) * 0.035, -0.30, 0.22) + W[1] / Math.max(V, 15); else if (V < s.vs * 1.45 && gr > -0.05) gr = lerp(-0.07, gr, clamp((V - s.vs * 1.15) / (s.vs * 0.3), 0, 1)); const ql = s.glide ? 0.09 : 0.35; qd = clamp((gr - gamma) * 1.5, -ql, ql) * cb + turn; } // hands off a glider holds its speed, everything else holds its flight path
    if (alpha > aLim * 0.55) qd = Math.min(qd, (aLim - alpha) * 3.6 - 0.30 * p.w[0]); if (inverted && Math.abs(st.y) < 0.1) qd = Math.max(qd, 0);
    const gl = (4.4 * G) / Math.max(V, 20); qd = clamp(qd, -gl * 0.45, gl);
    const rd = (G / Math.max(V, 20)) * Math.sin(bank) * Math.cos(pitch) + st.r * 0.35;
    da = (pd - p.w[2] * -1) * 0.9 / Math.max(rollMax, 0.4) + pd / Math.max(rollMax * 1.02, 0.4); const qAct = p.w[0]; p.trim = clamp(p.trim + (qd - qAct) * dt * 1.6 * (p.onGround ? 0 : 1), -0.6, 0.6); if (p.onGround) p.trim *= 1 - dt * 2;
    de = (qd - qAct) * 1.25 + qd * 0.42 / Math.max(0.45, Math.min(1.4, V / (s.vs * 2))) + p.trim; dr = (rd - -p.w[1]) * 1.1 + beta * 1.6 + (p.onGround ? st.r + st.x : 0) * 0.6;
  } else {
    // your hands and feet move the surfaces. Above manoeuvring speed the air pushes back harder than your arm, so you can't pull the wings off
    const soft = wild(s) ? 0.48 : 0.60, ex = (v) => v * (soft + (1 - soft) * v * v), va = s.vs * Math.sqrt(s.gmax), heavy = (va / Math.max(V, va)) ** 2, e = ex(st.y);
    da = ex(st.x) * s.ail * Math.pow(heavy, s.jet ? 0.5 : 0.8); de = e * elevK(s) * (e > 0 ? 1 : 0.8) * heavy + p.trimSet * trimK(s); dr = ex(st.r) * Math.pow(heavy, 0.8);
  }
  const rate = dt * (sim ? 4.6 : 7); p.d.a += clamp(clamp(da, -1, 1) - p.d.a, -rate, rate); p.d.e += clamp(clamp(de, -1, 1) - p.d.e, -rate, rate); p.d.r += clamp(clamp(dr, -1, 1) - p.d.r, -rate, rate); p.show.a = p.d.a; p.show.r = p.d.r; p.show.e = sim ? clamp(p.d.e / elevK(s), -1, 1) : p.d.e;

  // --- aerodynamics
  const as = (s.aStall + 1.5 * 0) * D2R - 0.03 * p.flapPos, a0 = Math.abs(alpha), sig = smooth(as, as + 0.13, a0), agl = y - s.gear.h - env.ground(p.pos[0], p.pos[2]);
  const ge = 1 - 0.42 * Math.exp((-7 * Math.max(0, agl)) / s.b) * (agl < s.b ? 1 : 0), CLlin = s.CL0 - (s.glide ? 0.30 * (1 - p.rpm) : 0) + s.CLa * alpha + s.flapL * p.flapPos + 0.28 * p.d.e * 0.35, CL = lerp(CLlin, (s.tame ? 1.6 : 1.15) * Math.sin(2 * alpha), sig);
  const air = s.glide ? 1 - p.rpm : 0; const mach = V / 330, wave = s.jet ? (s.m0 ? 0.0145 * smooth(s.m0, 1.04, mach) : 0.12 * Math.max(0, mach - 0.62) ** 2 * 4) : 0, over = Math.max(0, V - s.vne) / s.vne;
  const CD = s.CD0 + s.k * CL * CL * ge * (1 - sig) + s.flapD * p.flapPos + 0.018 * p.gearPos * (s.retract ? 1 : 0) + 1.75 * Math.sin(alpha) ** 2 * sig + 0.5 * beta * beta + wave + air * 0.11 + over * 0.12 + (s.jet && p.brake && !p.onGround ? 0.055 : 0), CY = -0.62 * beta + 0.10 * p.d.r;
  const vh = [vb[0] / V, vb[1] / V, vb[2] / V], ld = [0, -vh[2], vh[1]], ll = Math.hypot(ld[1], ld[2]) || 1; // lift is perpendicular to the airflow, in the plane of symmetry
  const thrust = thrustAt(s, p.rpm, V, rho, qb);
  const Fb = [qS * CY - qS * CD * vh[0], (qS * CL * ld[1]) / ll - qS * CD * vh[1], (qS * CL * ld[2]) / ll - qS * CD * vh[2] - thrust];
  const pr = -p.w[2], qr = p.w[0], rr = -p.w[1], b2 = s.b / (2 * V), c2 = s.c / (2 * V), ef = 1 - 0.65 * sig, buf = sig * Math.sin(p.t * 47) * 0.012;
  const clp = -0.46, cda = (s.roll * -clp * s.b) / (2 * s.vs * 2.1), wd = sig * 0.05 * Math.sign(Math.sin(p.t * 0.7) + beta * 6);
  let Cl = -0.075 * beta + clp * pr * b2 + 0.12 * rr * b2 + cda * p.d.a * ef - wd * 0.6, Cn = 0.085 * beta - 0.16 * rr * b2 - 0.03 * pr * b2 - 0.085 * -p.d.r * 0.75 - 0.012 * p.d.a;
  if (sim) { // the aileron that goes down drags its wing back, the rudder is only as strong as a real one, and a stalled wing keeps rolling (that is a spin)
    const x = pr * b2, lift = Math.max(0, CL); Cl = -0.075 * beta + clp * x * (1 - sig) + sig * (0.11 * x) / (1 + (x / 0.16) ** 2) - sig * 0.5 * x * Math.abs(x) + (0.06 + 0.16 * lift) * rr * b2 + cda * p.d.a * ef - wd * 0.5;
    Cn = 0.085 * beta - 0.16 * rr * b2 - (0.02 + 0.05 * lift) * x * (1 - sig) + sig * 0.09 * x + 0.030 * p.d.r - (0.005 + 0.019 * lift) * p.d.a * ef;
  }
  const cme = s.pitch * 0.62, Cm = 0.02 - 0.62 * (alpha - 0.035) - 14 * qr * c2 + cme * p.d.e * ef * 0.62 - 0.25 * sig * Math.sign(alpha) + buf - 0.02 * p.flapPos;
  let M = [qS * s.c * Cm, -qS * s.b * Cn, -qS * s.b * Cl];
  // propeller: torque rolls you left, and with much power at low speed the nose wants to go left. Rigged to cancel at cruise power
  if (s.prop && sim) { const pw = p.rpm - s.rig * clamp((V / (s.vs * 2)) ** 2, 0, 1), T = Math.min(s.prop.Ts, s.prop.Tc || 4000); M[2] += pw * (s.prop.tq || Math.min(s.prop.P, 190e3) * 0.0022); M[1] += T * s.pf * (pw * smooth(62, 18, V) + p.rpm * 2.8 * clamp(alpha - 0.05, 0, 0.25)); }
  let F = rot(p.q, Fb); F[1] -= s.mass * G;

  // --- wheels, hull, water
  p.onGround = false; p.wheels = [0, 0, 0]; const n0 = env.normal ? env.normal(p.pos[0], p.pos[2]) : [0, 1, 0]; let worst = 0;
  const wet = agl < 6 && env.water && env.water(p.pos[0], p.pos[2]); p.onWater = false;
  if (p.tow) { // winch: a cable from the hook to a drum far down the field, it falls off when it hangs steeply or when you brake
    const t = p.tow, d = [t.x - p.pos[0], t.y - p.pos[1], t.z - p.pos[2]], l = Math.hypot(...d), drop = Math.asin(clamp(-d[1] / l, -1, 1)); t.t += dt; const pull = s.mass * 11 * smooth(0, 1.6, t.t) * clamp((s.vs * 1.75 - speed) / 7 + 0.35, 0.12, 1); if (drop > 1.12 || l < 90 || t.t > 45 || (p.brake && t.t > 3)) { p.released = { h: agl, t: p.t }; p.tow = null; } else { F = [F[0] + (d[0] / l) * pull, F[1] + (d[1] / l) * pull * 0.5, F[2] + (d[2] / l) * pull]; }
  }
  if (agl < 6) {
    const tail = !!s.gear.aft;
    if (p.gearPos > 0.9 || tail) gearPoints(s).forEach((g, i) => {
      if (i && p.gearPos <= 0.9) return; if (wet && s.float) return;
      const r = rot(p.q, g), x = p.pos[0] + r[0], z = p.pos[2] + r[2], gh = env.ground(x, z), pen = gh - (p.pos[1] + r[1]); if (pen <= 0) return;
      p.onGround = true; p.wheels[i] = pen; const wv = rot(p.q, cross(p.w, g)), v = [p.vel[0] + wv[0], p.vel[1] + wv[1], p.vel[2] + wv[2]], vn = dot(v, n0);
      const share = tail ? (i === 0 ? 0.14 : 0.43) : i === 0 ? 0.24 : 0.38, kk = (s.mass * G * share) / 0.075, cc = 2 * 0.62 * Math.sqrt(kk * s.mass * share); const N = clamp(kk * pen - cc * vn, 0, s.mass * G * 5); if (-vn > worst && (i || !tail)) worst = -vn;
      let fw = f; if (i === 0) { const sa = clamp(-(sim ? st.r : st.r + st.x), -1, 1) * 0.55 * clamp(14 / Math.max(6, speed), 0.12, 1) * (tail ? -1 : 1), c = Math.cos(sa), sn = Math.sin(sa); fw = [f[0] * c + f[2] * sn, f[1], -f[0] * sn + f[2] * c]; }
      const d = dot(fw, n0); let w1 = [fw[0] - n0[0] * d, fw[1] - n0[1] * d, fw[2] - n0[2] * d]; const l1 = Math.hypot(...w1) || 1; w1 = w1.map((q) => q / l1); const w2 = cross(w1, n0), v1 = dot(v, w1), v2 = dot(v, w2);
      const mu = (env.rough ? env.rough(x, z) : 0.02) + (p.brake && i ? (tail ? 0.26 : 0.42) : 0) + (p.throttle < 0.02 && !s.glide && speed < 1.5 ? 0.12 : 0), f1 = -N * mu * clamp(v1 / 0.6, -1, 1), f2 = -N * (tail && i ? 0.5 : 0.85) * clamp(v2 / 1.6, -1, 1);
      const Fw = [n0[0] * N + w1[0] * f1 + w2[0] * f2, n0[1] * N + w1[1] * f1 + w2[1] * f2, n0[2] * N + w1[2] * f1 + w2[2] * f2]; F = [F[0] + Fw[0], F[1] + Fw[1], F[2] + Fw[2]]; const Mb = cross(g, rot(inv(p.q), Fw)); M = [M[0] + Mb[0], M[1] + Mb[1], M[2] + Mb[2]];
    });
    if (tail && p.onGround) { M[1] -= p.w[1] * s.I[1] * (s.glide ? 3 : 1.6); if (s.glide) M[2] += (bank * 9 - -p.w[2] * -4) * s.I[2]; } // a locked tail wheel, and somebody holding the glider's wing
    if (s.float && wet) { // floats: they carry the weight about 35 cm deep, drag like a boat and then climb onto the step
      const fl = s.float, u1 = p.vel[0] * f[0] + p.vel[2] * f[2], wave = 0.05 * Math.sin(p.t * 1.35 + p.pos[0] * 0.21) + 0.035 * Math.sin(p.t * 2.1 + p.pos[2] * 0.27); let deep = 0;
      for (const [fx, fz] of [[-fl.x, -fl.f], [fl.x, -fl.f], [-fl.x, fl.a], [fl.x, fl.a]]) {
        const g = [fx, -fl.h, fz], r = rot(p.q, g), x = p.pos[0] + r[0], z = p.pos[2] + r[2], pen = env.ground(x, z) + wave - (p.pos[1] + r[1]); if (pen <= 0) continue; deep += pen; p.onGround = p.onWater = true; const wv = rot(p.q, cross(p.w, g)), v = [p.vel[0] + wv[0], p.vel[1] + wv[1], p.vel[2] + wv[2]], share = fz < 0 ? fl.a / (fl.a + fl.f) / 2 : fl.f / (fl.a + fl.f) / 2, kk = (s.mass * G * share) / 0.34, step_ = clamp(u1 / 13, 0, 1);
        const N = clamp(kk * pen * (1 + 1.5 * step_ * step_) - 1.5 * Math.sqrt(kk * s.mass * share) * v[1], 0, s.mass * G * 4); if (-v[1] > worst) worst = -v[1] * 0.75; const drag = N * (0.035 + 0.13 * Math.exp(-(((Math.abs(u1) - 8) / 5) ** 2))) * clamp(u1 / 2, -1, 1), side = p.vel[0] * rt[0] + p.vel[2] * rt[2], fs = -N * 0.45 * clamp(side / 2.5, -1, 1); const Fw = [-f[0] * drag + rt[0] * fs, N, -f[2] * drag + rt[2] * fs]; F = [F[0] + Fw[0], F[1] + Fw[1], F[2] + Fw[2]]; const Mb = cross(g, rot(inv(p.q), Fw)); M = [M[0] + Mb[0], M[1] + Mb[1], M[2] + Mb[2]]; }
      if (p.onWater) { const turn = sim ? st.r : clamp(st.r + st.x, -1, 1); M[1] += (-turn * 0.55 * clamp(1.4 - speed / 16, 0.15, 1) - p.w[1] * 1.5) * s.I[1]; if (p.gearPos > 0.5 && speed > 9 && !p.crashed) p.crashed = { kind: 'dig', speed, vs: p.vel[1] }; p.wet = deep; }
    }
    HULL(s).forEach((g, i) => { const r = rot(p.q, g), x = p.pos[0] + r[0], z = p.pos[2] + r[2], gh = env.ground(x, z), pen = gh - (p.pos[1] + r[1]); if (pen <= 0) return; if (i < 2 && s.glide && speed < s.vs * 1.3) { F[1] += pen * s.mass * 30; M[2] += (i ? 1 : -1) * pen * s.I[2] * 60; return; } const wtr = env.water && env.water(x, z); if (!p.crashed) p.crashed = { kind: wtr ? 'water' : 'ground', speed, vs: p.vel[1] }; });
  }
  if (p.onGround && !p.onWater && env.water && env.water(p.pos[0], p.pos[2])) p.crashed = p.crashed || { kind: 'water', speed, vs: p.vel[1] };
  if (p.onGround) { if (!p.air0) { p.touch = { vs: worst, t: p.t, speed, x: p.pos[0], z: p.pos[2], bank, pitch, water: p.onWater }; if (worst > 6.2 && !p.crashed) p.crashed = { kind: 'hard', speed, vs: -worst }; } p.air0 = true; p.airT = 0; } else { p.airT = (p.airT || 0) + dt; if (p.airT > 0.7) p.air0 = false; }

  // --- integrate
  const a = [F[0] / s.mass, F[1] / s.mass, F[2] / s.mass]; for (let i = 0; i < 3; i++) { p.vel[i] += a[i] * dt; p.pos[i] += p.vel[i] * dt; }
  const Iw = [s.I[0] * p.w[0], s.I[1] * p.w[1], s.I[2] * p.w[2]]; // I = [pitch, yaw, roll] set below
  const gy = cross(p.w, Iw); for (let i = 0; i < 3; i++) p.w[i] = clamp(p.w[i] + ((M[i] - gy[i]) / s.I[i]) * dt, -9, 9);
  const [wx, wy, wz] = p.w, h = dt / 2, q = p.q, dq = qmul(q, [wx * h, wy * h, wz * h, 0]); for (let i = 0; i < 4; i++) q[i] += dq[i]; const l = Math.hypot(...q); for (let i = 0; i < 4; i++) q[i] /= l;
  const nb = rot(inv(p.q), [a[0], a[1] + G, a[2]]), ng = nb[1] / G; p.ball = (p.ball || 0) + (clamp(-nb[0] / Math.max(4, Math.abs(nb[1])) / 0.16, -1, 1) - (p.ball || 0)) * Math.min(1, dt * 5);
  p.out = { V, speed, alpha, beta, pitch, bank, gamma, heading: (Math.atan2(f[0], -f[2]) + 2 * Math.PI) % (2 * Math.PI), agl, vs: p.vel[1], g: ng, stall: sig, stallWarn: smooth(as - 0.07, as - 0.01, alpha) * (V > 8 ? 1 : 0) * (p.onGround ? 0 : 1), thrust, mach, ias: V * Math.sqrt(rho / 1.225), fwd: f, up, rt, over };
  return p;
}
// inertia is given as [roll, pitch, yaw] in the table above; the integrator wants [pitch(x), yaw(y), roll(z)]
for (const k in AIRCRAFT) { const [r, pi, y] = AIRCRAFT[k].I; AIRCRAFT[k].I = [pi, y, r]; }

export function placeInAir(p, x, y, z, heading, speed) { p.pos = [x, y, z]; p.q = qEuler(heading, 0.03, 0); p.vel = [Math.sin(heading) * speed, 0, -Math.cos(heading) * speed]; p.w = v3(); p.crashed = null; p.onGround = false; p.air0 = false; p.airT = 9; p.gammaRef = 0; p.trim = 0; p.flaps = p.flapPos = 0; p.tow = null; p.throttle = p.rpm = p.spec.glide ? 1 : 0.72; p.brake = false; p.gearDown = !p.spec.retract; p.gearPos = p.gearDown ? 1 : 0; p.trimSet = trimFor(p, speed); p.law = ''; p.ball = 0; p.d = { a: 0, e: p.mode === 'sim' ? p.trimSet * trimK(p.spec) : 0, r: 0 }; if (p.mode === 'sim' && !p.spec.glide) p.throttle = p.rpm = powerFor(p, speed); p.touch = null; }
// on its wheels, or on its floats when afloat is set
export function placeOnRunway(p, x, elev, z, heading, afloat = false) { const s = p.spec, h = afloat ? s.float.h - 0.28 : s.gear.h, sit = afloat ? 0 : sitting(s); p.tow = null; p.pos = [x, elev + h * Math.cos(sit) + (s.gear.aft && !afloat ? s.gear.fwd * Math.sin(sit) * -1 : 0) - 0.06, z]; p.q = qEuler(heading, sit, 0); p.vel = v3(); p.w = v3(); p.crashed = null; p.onGround = true; p.air0 = true; p.gammaRef = null; p.trim = 0; p.flaps = p.flapPos = 0.33; p.throttle = p.rpm = 0; p.brake = false; p.gearDown = !afloat; p.gearPos = afloat ? 0 : 1; if (s.glide) { p.throttle = p.rpm = 1; p.flaps = p.flapPos = 0; } p.trimSet = trimFor(p, p.spec.vs * 1.45); p.law = ''; p.ball = 0; p.d = { a: 0, e: 0, r: 0 }; p.touch = null; }
