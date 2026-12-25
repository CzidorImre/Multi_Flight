// Unpacks roads, rails, streams, painted areas, single trees, power lines and buildings. Pure code: runs in the worker.
import { inflateSync } from 'fflate';
import { Earcut } from 'three/src/extras/Earcut.js';
import { HALF, WORLD } from './core.js';
export const TILE = 1280, NT = 32;
const tileOf = (x, z) => Math.min(NT - 1, Math.max(0, Math.floor((z + HALF) / TILE))) * NT + Math.min(NT - 1, Math.max(0, Math.floor((x + HALF) / TILE)));
// classes: 0 motorway 1 main road 2 road 3 street 4 track 5 path 6 cycleway 7 railway 8 tram 9 stream. Flags: 1 paved, 2 one way, 4 bridge
export function unpackLines(packed) {
  const b = inflateSync(packed), dv = new DataView(b.buffer, b.byteOffset, b.byteLength), S = []; for (let o = 0; o < b.length;) { const n = dv.getUint32(o, true); S.push([o + 4, n]); o += 4 + n; }
  const lines = []; { let o = S[0][0]; const n = dv.getUint32(o, true), m = dv.getUint32(o + 4, true); o += 8; const X = o + n * 16, Z = X + m * 2; let k = 0; for (let i = 0; i < n; i++, o += 16) { const c = dv.getUint16(o + 4, true), p = new Float32Array(c * 2); let x = dv.getInt32(o + 8, true), z = dv.getInt32(o + 12, true); p[0] = x / 8; p[1] = z / 8; for (let j = 1; j < c; j++, k++) { x += dv.getInt16(X + k * 2, true); z += dv.getInt16(Z + k * 2, true); p[j * 2] = x / 8; p[j * 2 + 1] = z / 8; } lines.push({ k: b[o], w: b[o + 1] / 8, f: b[o + 2], p }); } }
  const areas = []; { let o = S[1][0]; const n = dv.getUint32(o, true); o += 4; for (let i = 0; i < n; i++) { const c = dv.getUint16(o + 2, true), p = new Float32Array(c * 2), x0 = dv.getInt32(o + 4, true) / 8, z0 = dv.getInt32(o + 8, true) / 8; p[0] = x0; p[1] = z0; const h = { k: b[o], a: (b[o + 1] / 255) * Math.PI, p }; o += 12; for (let j = 1; j < c; j++, o += 4) { p[j * 2] = x0 + dv.getInt16(o, true) / 8; p[j * 2 + 1] = z0 + dv.getInt16(o + 2, true) / 8; } areas.push(h); } }
  const trees = []; { let o = S[2][0]; const n = dv.getUint32(o, true); o += 4; for (let i = 0; i < n; i++, o += 4) trees.push(dv.getInt16(o, true) / 1.5, dv.getInt16(o + 2, true) / 1.5); }
  const power = []; { let o = S[3][0]; const n = dv.getUint32(o, true); o += 4; for (let i = 0; i < n; i++) { const c = dv.getUint16(o, true), kv = dv.getUint16(o + 2, true), p = []; o += 4; for (let j = 0; j < c; j++, o += 4) p.push(dv.getInt16(o, true) / 1.5, dv.getInt16(o + 2, true) / 1.5); power.push({ kv, p }); } }
  return { lines, areas, trees, power };
}
// every straight piece becomes one stretched quad; pieces are grouped in square tiles so only the near ones are drawn.
// Inside a tile the order is what lies on top of what: streams, paths, tracks, streets, main roads, rails
const ORDER = [9, 5, 4, 6, 3, 2, 1, 0, 7, 8];
export function buildStrips(lines) {
  const cnt = new Uint32Array(NT * NT), use = lines.filter((l) => !(l.f & 4)); for (const l of use) for (let i = 0; i + 3 < l.p.length; i += 2) cnt[tileOf((l.p[i] + l.p[i + 2]) / 2, (l.p[i + 1] + l.p[i + 3]) / 2)]++;
  const out = Array.from(cnt, (n) => (n ? { n: 0, a: new Float32Array(n * 4), b: new Float32Array(n * 4), c: new Float32Array(n * 4) } : null));
  for (const want of ORDER) for (const l of use) {
    if (l.k !== want) continue; const p = l.p, m = p.length / 2, N = new Float32Array(m * 2), D = new Float32Array(m); for (let i = 1; i < m; i++) D[i] = D[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]);
    for (let i = 0; i < m; i++) { let ax = 0, az = 0, bx = 0, bz = 0; if (i) { const d = D[i] - D[i - 1] || 1; ax = -(p[i * 2 + 1] - p[i * 2 - 1]) / d; az = (p[i * 2] - p[i * 2 - 2]) / d; } if (i < m - 1) { const d = D[i + 1] - D[i] || 1; bx = -(p[i * 2 + 3] - p[i * 2 + 1]) / d; bz = (p[i * 2 + 2] - p[i * 2]) / d; } if (!i) { ax = bx; az = bz; } if (i === m - 1) { bx = ax; bz = az; } const x = ax + bx, z = az + bz, q = x * x + z * z, k = 2 / Math.max(q, 0.9); N[i * 2] = x * k; N[i * 2 + 1] = z * k; }
    for (let i = 0; i < m - 1; i++) { const t = out[tileOf((p[i * 2] + p[i * 2 + 2]) / 2, (p[i * 2 + 1] + p[i * 2 + 3]) / 2)], o = t.n++ * 4; t.a.set([p[i * 2], p[i * 2 + 1], p[i * 2 + 2], p[i * 2 + 3]], o); t.b.set([N[i * 2], N[i * 2 + 1], N[i * 2 + 2], N[i * 2 + 3]], o); t.c.set([l.k + (l.f & 3) * 16, l.w, D[i], D[i + 1]], o); }
  }
  return out;
}
// painted areas: position, kind and the place inside the area (metres along and across, half length, half width)
export function buildAreas(areas) {
  const P = [], K = [], Q = [], I = []; for (const a of areas) {
    const n = a.p.length / 2, c = Math.cos(a.a), s = Math.sin(a.a); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (let i = 0; i < n; i++) { const x = a.p[i * 2] - a.p[0], z = a.p[i * 2 + 1] - a.p[1], u = x * c + z * s, v = -x * s + z * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const f = Earcut.triangulate(Array.from(a.p, (v, i) => v - a.p[i & 1]), []); if (!f.length) continue; const o = P.length / 2, um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
    for (let i = 0; i < n; i++) { const x = a.p[i * 2] - a.p[0], z = a.p[i * 2 + 1] - a.p[1]; P.push(a.p[i * 2], a.p[i * 2 + 1]); K.push(a.k); Q.push(x * c + z * s - um, -x * s + z * c - vm, (u1 - u0) / 2, (v1 - v0) / 2); } for (const t of f) I.push(o + t);
  }
  return { p: new Float32Array(P), k: new Float32Array(K), q: new Float32Array(Q), i: new Uint32Array(I) };
}
// one bit per 8 m square that is a road or a building, so that no tree grows there
export const BC = 8, BN = WORLD / BC;
export function busyMap(lines, boxes, areas) {
  const b = new Uint8Array((BN * BN) >> 3), set = (x, z) => { const i = Math.floor((x + HALF) / BC), j = Math.floor((z + HALF) / BC); if (i < 0 || j < 0 || i >= BN || j >= BN) return; const k = j * BN + i; b[k >> 3] |= 1 << (k & 7); };
  for (const l of lines) { if (l.k === 4 || l.k === 5) continue; const r = Math.max(0, l.w / 2 + (l.k === 9 ? 0 : 3)); for (let i = 0; i + 3 < l.p.length; i += 2) { const ax = l.p[i], az = l.p[i + 1], dx = l.p[i + 2] - ax, dz = l.p[i + 3] - az, L = Math.hypot(dx, dz) || 1, n = Math.ceil(L / 6); for (let k = 0; k <= n; k++) for (let s = -r; s <= r + 0.1; s += Math.max(2, r)) set(ax + (dx * k) / n - (dz / L) * s, az + (dz * k) / n + (dx / L) * s); } }
  if (boxes) for (let i = 0; i < boxes.length; i += 5) { const x = boxes[i], z = boxes[i + 1], a = boxes[i + 2], w = boxes[i + 3] / 2 + 3, d = boxes[i + 4] / 2 + 3, c = Math.cos(a), s = Math.sin(a), su = Math.min(6, w), sv = Math.min(6, d); for (let u = -w; u <= w + 0.1; u += su) for (let v = -d; v <= d + 0.1; v += sv) set(x + u * c - v * s, z + u * s + v * c); }
  for (const a of areas || []) { if (a.k > 5 && a.k !== 12) continue; const p = a.p; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); } for (let z = z0; z <= z1 + 4; z += 5) for (let x = x0; x <= x1 + 4; x += 5) { let q = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) q = !q; if (q) set(x, z); } }
  return b;
}
// buildings: straight pieces with a roof in tiles, and outlines for everything that is not made of rectangles
export function unpackBuildings(packed) {
  const b = inflateSync(packed), dv = new DataView(b.buffer, b.byteOffset, b.byteLength), n1 = dv.getUint32(0, true); let o = 4; const n = dv.getUint32(o, true); o += 4; const tiles = new Uint32Array(NT * NT + 1); for (let i = 0; i < NT * NT; i++, o += 4) tiles[i + 1] = tiles[i] + dv.getUint32(o, true);
  // f: x z angle width depth eave roof | c: kind+hip*16 r g b seed
  const f = new Float32Array(n * 7), c = new Uint8Array(n * 5), O = (k) => o + k * n; for (let t = 0, i = 0; t < NT * NT; t++) { const x0 = (t % NT) * TILE - HALF, z0 = Math.floor(t / NT) * TILE - HALF; for (; i < tiles[t + 1]; i++) { const q = i * 7, r = i * 5, h = dv.getUint16(O(10) + i * 2, true); f[q] = x0 + (dv.getUint16(O(0) + i * 2, true) / 65535) * TILE; f[q + 1] = z0 + (dv.getUint16(O(2) + i * 2, true) / 65535) * TILE; f[q + 2] = (b[O(4) + i] / 256) * Math.PI; f[q + 3] = b[O(5) + i] / 4; f[q + 4] = b[O(6) + i] / 4; f[q + 5] = b[O(7) + i] / 4; f[q + 6] = b[O(8) + i] / 20; c[r] = b[O(9) + i]; c[r + 1] = ((h >> 11) * 255) / 31; c[r + 2] = (((h >> 5) & 63) * 255) / 63; c[r + 3] = ((h & 31) * 255) / 31; c[r + 4] = b[O(12) + i]; } }
  const outl = []; o = 4 + n1; const m = dv.getUint32(o, true); o += 4; for (let i = 0; i < m; i++) { const q = dv.getUint16(o, true), h = dv.getUint16(o + 6, true), p = new Float32Array(q * 2), x = dv.getInt32(o + 8, true) / 20, z = dv.getInt32(o + 12, true) / 20, e = { k: b[o + 2], h: b[o + 3] / 4, s: b[o + 4], c: [((h >> 11) * 255) / 31, (((h >> 5) & 63) * 255) / 63, ((h & 31) * 255) / 31], p }; p[0] = x; p[1] = z; o += 16; for (let j = 1; j < q; j++, o += 4) { p[j * 2] = x + dv.getInt16(o, true) / 20; p[j * 2 + 1] = z + dv.getInt16(o + 2, true) / 20; } outl.push(e); }
  return { n, tiles, f, c, outl };
}
