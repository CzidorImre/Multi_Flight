// Six degree of freedom flight model. Metres, seconds, radians. Body axes: +X right wing, +Y up, -Z nose.
import { clamp, lerp, smooth } from './core.js';
const G = 9.81, D2R = Math.PI / 180;
// price in kr: 0 = available from the start, anything else has to be bought in the hangar
export const AIRCRAFT = {
  lerke: { name: 'Lerke 200', role: 'Touring single', price: 0, mass: 1150, S: 13.5, b: 11, c: 1.23, I: [1500, 2300, 3300], prop: { P: 152e3, Ts: 3300 }, CL0: 0.30, CLa: 5.0, aStall: 15.5, CD0: 0.027, k: 0.045, flapL: 0.55, flapD: 0.045, roll: 1.75, pitch: 1.15, vne: 98, vs: 28, gmax: 4.4, ail: 0.68, rig: 0.60, pf: 0.27, gear: { h: 1.22, track: 1.35, base: 1.75, tail: 0.62 }, retract: false, len: 8.0, eye: [-0.0, 0.62, -0.25], cam: 13.5 },
  falk: { name: 'Falk X3', role: 'Aerobatic', price: 0, mass: 880, S: 10.8, b: 8.2, c: 1.33, I: [720, 1500, 1900], prop: { P: 255e3, Ts: 5600 }, CL0: 0.10, CLa: 5.1, aStall: 18, CD0: 0.030, k: 0.055, flapL: 0.35, flapD: 0.03, roll: 5.4, pitch: 2.1, vne: 125, vs: 30, gmax: 8, ail: 1, rig: 0.42, pf: 0.12, gear: { h: 1.18, track: 1.15, base: 1.6, tail: 0.6 }, retract: false, len: 7.0, eye: [0, 0.66, 0.35], cam: 12 },
  orkan: { name: 'Orkan J2', role: 'Light jet', price: 0, mass: 3600, S: 18.8, b: 10.4, c: 1.95, I: [6400, 15500, 20500], jet: { T: 19500 }, CL0: 0.16, CLa: 4.5, aStall: 16, CD0: 0.0205, k: 0.052, flapL: 0.75, flapD: 0.06, roll: 2.7, pitch: 1.25, vne: 235, vs: 44, gmax: 6.5, ail: 0.95, gear: { h: 1.38, track: 1.6, base: 3.6, tail: 0.55 }, retract: true, len: 11.6, eye: [0, 0.72, -1.7], cam: 18.5 },
};
export const v3 = (x = 0, y = 0, z = 0) => [x, y, z];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function rot(q, v) { const [x, y, z, w] = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2]; return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x]; }
export const inv = (q) => [-q[0], -q[1], -q[2], q[3]];
export function qmul(a, b) { return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]; }
export function qEuler(heading, pitch, bank) { const s = Math.sin, c = Math.cos, y = [0, s(-heading / 2), 0, c(-heading / 2)], x = [s(pitch / 2), 0, 0, c(pitch / 2)], z = [0, 0, s(-bank / 2), c(-bank / 2)]; return qmul(qmul(y, x), z); }

export function createPlane(type = 'lerke') {
  return { type, spec: AIRCRAFT[type], pos: v3(), vel: v3(), q: [0, 0, 0, 1], w: v3(), throttle: 0, rpm: 0, flaps: 0, flapPos: 0, gearDown: true, gearPos: 1, brake: false, mode: 'easy', stick: { x: 0, y: 0, r: 0 }, d: { a: 0, e: 0, r: 0 }, trim: 0, trimSet: 0, law: '', ball: 0, show: { a: 0, e: 0, r: 0 }, gammaRef: null, out: {}, onGround: false, wheels: [0, 0, 0], crashed: null, t: 0, engine: true, touch: null };
}
export const airDensity = (y) => 1.225 * Math.exp(-Math.max(0, y) / 9300);
// how much elevator a full pull and a full turn of the trim wheel give (same pitching moment for every aircraft)
const elevK = (s) => 0.25 / (s.pitch * 0.3844), trimK = (s) => 0.11 / (s.pitch * 0.3844);
const thrustAt = (s, rpm, V, rho, qb) => (s.jet ? rpm * s.jet.T * Math.pow(rho / 1.225, 0.75) * (1 - 0.22 * Math.min(1, V / 330)) : Math.min(rpm * s.prop.Ts * (1 - 0.0028 * V), (Math.pow(rpm, 1.35) * s.prop.P * 0.82) / Math.max(V, 12)) * Math.pow(rho / 1.225, 0.85) - (1 - rpm) * 0.10 * qb * 0.35);
// where the trim wheel has to be so that you can let go of the stick as you hold it now
// how far you have to hold the stick for this much elevator, with the trim wheel where it is and the air pushing back
export function stickFor(p, de) { const s = p.spec, V = p.out.V || 1, va = s.vs * Math.sqrt(s.gmax), soft = s.roll > 4 ? 0.48 : 0.60; let e = (de - p.trimSet * trimK(s)) / (elevK(s) * (va / Math.max(V, va)) ** 2); if (e < 0) e /= 0.8; const m = Math.min(1, Math.abs(e)); let v = Math.min(1, m / soft); for (let i = 0; i < 6; i++) v -= (v * (soft + (1 - soft) * v * v) - m) / (soft + 3 * (1 - soft) * v * v); return Math.sign(e) * clamp(v, 0, 1); }
export const trimHeld = (p) => clamp(p.d.e / trimK(p.spec), -1, 1);
// trim wheel position for level flight at speed V, and the power that holds it
export function trimFor(p, V) { const s = p.spec, rho = airDensity(p.pos[1]), CL = (2 * s.mass * G) / (rho * s.S * V * V), a = clamp((CL - s.CL0 - s.flapL * p.flapPos) / s.CLa, -0.06, s.aStall * D2R * 0.85); return clamp((0.62 * (a - 0.035) - 0.02 + 0.02 * p.flapPos) / (s.pitch * 0.3844) / trimK(s), -1, 1); }
export function powerFor(p, V) { const s = p.spec, rho = airDensity(p.pos[1]), qb = 0.5 * rho * V * V, CL = (s.mass * G) / (qb * s.S), D = qb * s.S * (s.CD0 + s.k * CL * CL + s.flapD * p.flapPos + 0.018 * p.gearPos * (s.retract ? 1 : 0)); let a = 0, b = 1; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (thrustAt(s, m, V, rho, qb) < D) a = m; else b = m; } return (a + b) / 2; }

function gearPoints(s) { const g = s.gear; return [[0, -g.h, -g.base], [-g.track, -g.h, g.tail], [g.track, -g.h, g.tail]]; }
const HULL = (s) => [[-s.b / 2, 0.05, 0.1], [s.b / 2, 0.05, 0.1], [0, -0.35, -s.len * 0.42], [0, -0.3, s.len * 0.45], [0, 1.4, s.len * 0.42], [0, -0.55, 0]];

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
  const rollMax = s.roll * clamp(V / (s.vs * 2.1), 0.25, 1.15), aLim = (s.aStall - (s.roll > 4 ? 4 : 2.4)) * D2R;
  if (p.mode === 'easy') {
    const inverted = up[1] < 0.05, acro = s.roll > 4, bankMax = (acro ? 69 : 62) * D2R; let pd;
    if (p.onGround && V < s.vs * 1.25) pd = -bank * 2; else { const want = st.x * bankMax; let e = want - bank; if (e > Math.PI) e -= 2 * Math.PI; if (e < -Math.PI) e += 2 * Math.PI; pd = clamp(e * 2.6, -rollMax, rollMax); }
    const cb = Math.max(0.28, Math.cos(bank)), turn = Math.abs(bank) < 1.45 ? (G / Math.max(V, 20)) * Math.sin(bank) * Math.tan(clamp(bank, -1.25, 1.25)) : 0;
    let qd; if (Math.abs(st.y) > 0.06 || p.onGround) { const sy = Math.sign(st.y) * Math.max(0, Math.abs(st.y) - 0.06) / 0.94; qd = sy * s.pitch * 0.62 * clamp(V / (s.vs * 1.8), 0.35, 1.1) * (sy > 0 ? 1 : 0.8) + turn * 0.96; p.gammaRef = null; if (!p.onGround) { if (pitch > 0.95 && sy > 0) qd *= smooth(1.25, 0.95, pitch); if (pitch < -1.0 && sy < 0) qd *= smooth(-1.3, -1.0, pitch); } }
    else { if (p.gammaRef === null) p.gammaRef = Math.abs(gamma) < 0.05 ? 0 : clamp(gamma, -0.45, 0.45); let gr = p.gammaRef; if (V < s.vs * 1.45 && gr > -0.05) gr = lerp(-0.07, gr, clamp((V - s.vs * 1.15) / (s.vs * 0.3), 0, 1)); qd = clamp((gr - gamma) * 1.5, -0.35, 0.35) * cb + turn; }
    if (alpha > aLim * 0.55) qd = Math.min(qd, (aLim - alpha) * 3.6 - 0.30 * p.w[0]); if (inverted && Math.abs(st.y) < 0.1) qd = Math.max(qd, 0);
    const gl = (4.4 * G) / Math.max(V, 20); qd = clamp(qd, -gl * 0.45, gl);
    const rd = (G / Math.max(V, 20)) * Math.sin(bank) * Math.cos(pitch) + st.r * 0.35;
    da = (pd - p.w[2] * -1) * 0.9 / Math.max(rollMax, 0.4) + pd / Math.max(rollMax * 1.02, 0.4); const qAct = p.w[0]; p.trim = clamp(p.trim + (qd - qAct) * dt * 1.6 * (p.onGround ? 0 : 1), -0.6, 0.6); if (p.onGround) p.trim *= 1 - dt * 2;
    de = (qd - qAct) * 1.25 + qd * 0.42 / Math.max(0.45, Math.min(1.4, V / (s.vs * 2))) + p.trim; dr = (rd - -p.w[1]) * 1.1 + beta * 1.6 + (p.onGround ? st.r + st.x : 0) * 0.6;
  } else {
    // your hands and feet move the surfaces. Above manoeuvring speed the air pushes back harder than your arm, so you can't pull the wings off
    const soft = s.roll > 4 ? 0.48 : 0.60, ex = (v) => v * (soft + (1 - soft) * v * v), va = s.vs * Math.sqrt(s.gmax), heavy = (va / Math.max(V, va)) ** 2, e = ex(st.y);
    da = ex(st.x) * s.ail * Math.pow(heavy, s.jet ? 0.5 : 0.8); de = e * elevK(s) * (e > 0 ? 1 : 0.8) * heavy + p.trimSet * trimK(s); dr = ex(st.r) * Math.pow(heavy, 0.8);
  }
  const rate = dt * (sim ? 4.6 : 7); p.d.a += clamp(clamp(da, -1, 1) - p.d.a, -rate, rate); p.d.e += clamp(clamp(de, -1, 1) - p.d.e, -rate, rate); p.d.r += clamp(clamp(dr, -1, 1) - p.d.r, -rate, rate); p.show.a = p.d.a; p.show.r = p.d.r; p.show.e = sim ? clamp(p.d.e / elevK(s), -1, 1) : p.d.e;

  // --- aerodynamics
  const as = (s.aStall + 1.5 * 0) * D2R - 0.03 * p.flapPos, a0 = Math.abs(alpha), sig = smooth(as, as + 0.13, a0), agl = y - s.gear.h - env.ground(p.pos[0], p.pos[2]);
  const ge = 1 - 0.42 * Math.exp((-7 * Math.max(0, agl)) / s.b) * (agl < s.b ? 1 : 0), CLlin = s.CL0 + s.CLa * alpha + s.flapL * p.flapPos + 0.28 * p.d.e * 0.35, CL = lerp(CLlin, 1.15 * Math.sin(2 * alpha), sig);
  const mach = V / 330, wave = s.jet ? 0.12 * Math.max(0, mach - 0.62) ** 2 * 4 : 0, over = Math.max(0, V - s.vne) / s.vne;
  const CD = s.CD0 + s.k * CL * CL * ge * (1 - sig) + s.flapD * p.flapPos + 0.018 * p.gearPos * (s.retract ? 1 : 0) + 1.75 * Math.sin(alpha) ** 2 * sig + 0.5 * beta * beta + wave + over * 0.12 + (s.jet && p.brake && !p.onGround ? 0.055 : 0), CY = -0.62 * beta + 0.10 * p.d.r;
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
  if (s.prop && sim) { const pw = p.rpm - s.rig, T = Math.min(s.prop.Ts, 4000); M[2] += pw * Math.min(s.prop.P, 190e3) * 0.0022; M[1] += T * s.pf * (pw * smooth(62, 18, V) + p.rpm * 2.8 * clamp(alpha - 0.05, 0, 0.25)); }
  let F = rot(p.q, Fb); F[1] -= s.mass * G;

  // --- wheels, hull, water
  p.onGround = false; p.wheels = [0, 0, 0]; const n0 = env.normal ? env.normal(p.pos[0], p.pos[2]) : [0, 1, 0]; let worst = 0;
  if (agl < 6) {
    if (p.gearPos > 0.9) gearPoints(s).forEach((g, i) => {
      const r = rot(p.q, g), x = p.pos[0] + r[0], z = p.pos[2] + r[2], gh = env.ground(x, z), pen = gh - (p.pos[1] + r[1]); if (pen <= 0) return;
      p.onGround = true; p.wheels[i] = pen; const wv = rot(p.q, cross(p.w, g)), v = [p.vel[0] + wv[0], p.vel[1] + wv[1], p.vel[2] + wv[2]], vn = dot(v, n0);
      const share = i === 0 ? 0.24 : 0.38, kk = (s.mass * G * share) / 0.075, cc = 2 * 0.62 * Math.sqrt(kk * s.mass * share); const N = clamp(kk * pen - cc * vn, 0, s.mass * G * 5); if (-vn > worst) worst = -vn;
      let fw = f; if (i === 0) { const sa = clamp(-(sim ? st.r : st.r + st.x), -1, 1) * 0.55 * clamp(14 / Math.max(6, speed), 0.12, 1), c = Math.cos(sa), sn = Math.sin(sa); fw = [f[0] * c + f[2] * sn, f[1], -f[0] * sn + f[2] * c]; }
      const d = dot(fw, n0); let w1 = [fw[0] - n0[0] * d, fw[1] - n0[1] * d, fw[2] - n0[2] * d]; const l1 = Math.hypot(...w1) || 1; w1 = w1.map((q) => q / l1); const w2 = cross(w1, n0), v1 = dot(v, w1), v2 = dot(v, w2);
      const mu = (env.rough ? env.rough(x, z) : 0.02) + (p.brake && i ? 0.42 : 0) + (p.throttle < 0.02 && speed < 1.5 ? 0.12 : 0), f1 = -N * mu * clamp(v1 / 0.6, -1, 1), f2 = -N * 0.85 * clamp(v2 / 1.6, -1, 1);
      const Fw = [n0[0] * N + w1[0] * f1 + w2[0] * f2, n0[1] * N + w1[1] * f1 + w2[1] * f2, n0[2] * N + w1[2] * f1 + w2[2] * f2]; F = [F[0] + Fw[0], F[1] + Fw[1], F[2] + Fw[2]]; const Mb = cross(g, rot(inv(p.q), Fw)); M = [M[0] + Mb[0], M[1] + Mb[1], M[2] + Mb[2]];
    });
    for (const g of HULL(s)) { const r = rot(p.q, g), x = p.pos[0] + r[0], z = p.pos[2] + r[2], gh = env.ground(x, z), pen = gh - (p.pos[1] + r[1]); if (pen > 0) { const wtr = env.water && env.water(x, z); if (!p.crashed) p.crashed = { kind: wtr ? 'water' : 'ground', speed, vs: p.vel[1] }; } }
  }
  if (p.onGround && env.water && env.water(p.pos[0], p.pos[2])) p.crashed = p.crashed || { kind: 'water', speed, vs: p.vel[1] };
  if (p.onGround) { if (!p.air0) { p.touch = { vs: worst, t: p.t, speed, x: p.pos[0], z: p.pos[2], bank, pitch }; if (worst > 6.2 && !p.crashed) p.crashed = { kind: 'hard', speed, vs: -worst }; } p.air0 = true; p.airT = 0; } else { p.airT = (p.airT || 0) + dt; if (p.airT > 0.7) p.air0 = false; }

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

export function placeInAir(p, x, y, z, heading, speed) { p.pos = [x, y, z]; p.q = qEuler(heading, 0.03, 0); p.vel = [Math.sin(heading) * speed, 0, -Math.cos(heading) * speed]; p.w = v3(); p.crashed = null; p.onGround = false; p.air0 = false; p.airT = 9; p.gammaRef = 0; p.trim = 0; p.flaps = p.flapPos = 0; p.throttle = p.rpm = 0.72; p.brake = false; p.gearDown = !p.spec.retract; p.gearPos = p.gearDown ? 1 : 0; p.trimSet = trimFor(p, speed); p.law = ''; p.ball = 0; p.d = { a: 0, e: p.mode === 'sim' ? p.trimSet * trimK(p.spec) : 0, r: 0 }; if (p.mode === 'sim') p.throttle = p.rpm = powerFor(p, speed); p.touch = null; }
export function placeOnRunway(p, x, elev, z, heading) { const h = p.spec.gear.h; p.pos = [x, elev + h - 0.06, z]; p.q = qEuler(heading, 0, 0); p.vel = v3(); p.w = v3(); p.crashed = null; p.onGround = true; p.air0 = true; p.gammaRef = null; p.trim = 0; p.flaps = p.flapPos = 0.33; p.throttle = p.rpm = 0; p.brake = false; p.gearDown = true; p.gearPos = 1; p.trimSet = trimFor(p, p.spec.vs * 1.45); p.law = ''; p.ball = 0; p.d = { a: 0, e: 0, r: 0 }; p.touch = null; }
