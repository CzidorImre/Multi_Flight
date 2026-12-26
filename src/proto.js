// Wire format shared by the browser and the server. State is binary (it is sent all the time), everything else is JSON.
export const VERSION = 5, BODY = 36, TYPES = ['lerke', 'falk', 'orkan', 'bjorn', 'terne', 'hauk', 'make', 'lyn', 'dev_plane'], RATE = 15;
export const SAY = ['Follow me!', 'Race?', 'Nice one!', 'Watch this', 'Wait for me', 'Under the bridge!', 'Sorry!', 'Haha'];
// every map has one open world that anyone can join, and it overflows into world2, world3 and so on
export const OPEN = { skarvind: 'world', miskolc: 'miskolc' };
export const openMap = (room) => { const m = /^([a-z]+?)\d*$/.exec(room || ''); return m ? Object.keys(OPEN).find((k) => OPEN[k] === m[1]) || null : null; };
export const F = { ground: 1, smoke: 2, crashed: 4, away: 8, gun: 16, hurt: 32 };
// guns: speed m/s on top of the plane's own, life in seconds, gap between two shots, dmg per hit out of hp, hot: seconds of firing until the gun has to cool, goal: shot down this many wins
export const GUN = { speed: 1050, life: 1.2, gap: 1 / 18, dmg: 10, hp: 100, hot: 5.5, cool: 2.6, reach: 850, goal: 3 };
const c8 = (v) => Math.max(-127, Math.min(127, Math.round(v * 127))), c16 = (v, k) => Math.max(-32767, Math.min(32767, Math.round(v * k)));
// body: t u32 | pos 3*f32 | quat 4*i16 | vel 3*i16 (1/64 m/s) | aileron, elevator, rudder i8 | rpm u8 | flaps(4)+gear(4) u8 | flags u8
export function writeBody(dv, o, s) {
  dv.setUint32(o, s.t >>> 0, true); for (let i = 0; i < 3; i++) dv.setFloat32(o + 4 + i * 4, s.p[i], true); for (let i = 0; i < 4; i++) dv.setInt16(o + 16 + i * 2, c16(s.q[i], 32767), true); for (let i = 0; i < 3; i++) dv.setInt16(o + 24 + i * 2, c16(s.v[i], 64), true);
  dv.setInt8(o + 30, c8(s.d[0])); dv.setInt8(o + 31, c8(s.d[1])); dv.setInt8(o + 32, c8(s.d[2])); dv.setUint8(o + 33, Math.round(Math.max(0, Math.min(1, s.rpm)) * 255)); dv.setUint8(o + 34, (Math.round(s.flap * 15) & 15) | ((Math.round(s.gear * 15) & 15) << 4)); dv.setUint8(o + 35, s.f & 255);
}
export function readBody(dv, o) {
  const q = [0, 1, 2, 3].map((i) => dv.getInt16(o + 16 + i * 2, true) / 32767), l = Math.hypot(...q) || 1, fg = dv.getUint8(o + 34);
  return { t: dv.getUint32(o, true), p: [0, 1, 2].map((i) => dv.getFloat32(o + 4 + i * 4, true)), q: q.map((v) => v / l), v: [0, 1, 2].map((i) => dv.getInt16(o + 24 + i * 2, true) / 64), d: [dv.getInt8(o + 30) / 127, dv.getInt8(o + 31) / 127, dv.getInt8(o + 32) / 127], rpm: dv.getUint8(o + 33) / 255, flap: (fg & 15) / 15, gear: (fg >> 4) / 15, f: dv.getUint8(o + 35) };
}
export const packState = (s) => { const b = new ArrayBuffer(1 + BODY), d = new DataView(b); d.setUint8(0, 1); writeBody(d, 1, s); return b; };
// world packet: 2 | count u8 | (id u16 | body)*
export function readWorld(buf) { const d = new DataView(buf), n = d.getUint8(1), out = []; for (let i = 0, o = 2; i < n && o + 2 + BODY <= d.byteLength; i++, o += 2 + BODY) out.push([d.getUint16(o, true), readBody(d, o + 2)]); return out; }
export const saneBody = (dv, o) => { for (let i = 0; i < 3; i++) { const v = dv.getFloat32(o + 4 + i * 4, true); if (!Number.isFinite(v) || Math.abs(v) > (i === 1 ? 20000 : 80000)) return false; } return true; };
export const cleanName = (s) => String(s ?? '').normalize('NFC').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
export const cleanRoom = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);

// ---- smooth playback of someone else's flight
const slerp = (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1; if (d < 0) { d = -d; s = -1; } let x = 1 - t, y = t * s; if (d < 0.9995) { const th = Math.acos(d), n = Math.sin(th); x = Math.sin((1 - t) * th) / n; y = (Math.sin(t * th) / n) * s; } const q = a.map((v, i) => v * x + b[i] * y), l = Math.hypot(...q); return q.map((v) => v / l); };
const mix = (a, b, t) => a + (b - a) * t;
export function sampleTrack(tr, t) { // tr: states sorted by t, returns the state at time t (Hermite between, dead reckoning past the end)
  const n = tr.length; if (!n) return null; let i = n - 1; while (i > 0 && tr[i].t > t) i--; const a = tr[i], b = tr[i + 1];
  if (!b || t <= a.t) { const h = Math.max(-0.2, Math.min(0.6, (t - a.t) / 1000)); return { ...a, p: a.p.map((v, k) => v + a.v[k] * h), late: t - a.t }; }
  const dt = (b.t - a.t) / 1000, u = (t - a.t) / (b.t - a.t), far = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]) > 60 + dt * 700; if (far) return u < 0.5 ? a : b; // respawn or jump: do not smear across the map
  const u2 = u * u, u3 = u2 * u, h0 = 2 * u3 - 3 * u2 + 1, h1 = u3 - 2 * u2 + u, h2 = -2 * u3 + 3 * u2, h3 = u3 - u2;
  return { t, p: a.p.map((v, k) => h0 * v + h1 * dt * a.v[k] + h2 * b.p[k] + h3 * dt * b.v[k]), q: slerp(a.q, b.q, u), v: a.v.map((v, k) => mix(v, b.v[k], u)), d: a.d.map((v, k) => mix(v, b.d[k], u)), rpm: mix(a.rpm, b.rpm, u), flap: mix(a.flap, b.flap, u), gear: mix(a.gear, b.gear, u), f: u < 0.5 ? a.f : b.f, late: 0 };
}
