// World data: heights, normals, water masks, terrain shadows. Pure code: runs in a worker, on the main thread or in Node.
import { inflateSync } from 'fflate';
export const N = 2048, C = 20, WORLD = N * C, HALF = WORLD / 2;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function decodeHeights(packed) {
  const b = inflateSync(packed), dv = new DataView(b.buffer, b.byteOffset), n = dv.getUint32(0, true), ne = dv.getUint32(4, true);
  const q = new Int32Array(N * N), h = new Float32Array(N * N);
  let e = 8 + n;
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) {
    let z = b[8 + k]; if (z === 255) { z = dv.getUint32(e, true); e += 4; }
    const r = z & 1 ? -((z + 1) >> 1) : z >> 1;
    const l = x ? q[k - 1] : 0, u = y ? q[k - N] : 0, d = x && y ? q[k - N - 1] : 0;
    const v = (q[k] = l + u - d + r), a = v < 0 ? -v : v;
    let m = a <= 1000 ? a / 10 : 100 * ((a - 1000) / 3000 + 1) ** 2;
    h[k] = v < 0 ? -m : m;
  }
  const lk = b.subarray(8 + n + ne * 4), lake = new Uint8Array(N * N), at = N * N / 8, shore = lk.length >= at + N * N ? lk.slice(at, at + N * N) : null; // shore: distance to the water's edge, measured from real outlines
  for (let k = 0; k < N * N; k++) lake[k] = (lk[k >> 3] >> (7 - (k & 7))) & 1;
  return { h, lake, shore };
}

// Height exactly on the LOD0 triangles that the GPU draws (diagonal from (i,j) to (i+1,j+1))
export function heightAt(h, x, z) {
  const gx = (x + HALF) / C - 0.5, gz = (z + HALF) / C - 0.5;
  if (gx < 0 || gz < 0 || gx >= N - 1 || gz >= N - 1) return -200;
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * N + i;
  const a = h[k], d = h[k + N + 1];
  return fx > fz ? a + (h[k + 1] - a) * fx + (d - h[k + 1]) * fz : a + (h[k + N] - a) * fz + (d - h[k + N]) * fx;
}

// beyond the edge the land goes on as a mirror image
export const fold = (v) => { const w = 2 * WORLD; v = (((v + HALF) % w) + w) % w; return (v > WORLD ? w - v : v) - HALF; };
const sq = (v) => (v < 0 ? -Math.sqrt(-v) : Math.sqrt(v));
export function buildNormalMap(h, lake, rivers, shore) {
  const out = new Uint8Array(N * N * 4), sd = new Float32Array(N * N).fill(64);
  if (!shore) for (const r of rivers) for (let s = 0; s + 5 < r.length; s += 3) {
    const ax = r[s], az = r[s + 1], aw = r[s + 2] / 2, bx = r[s + 3], bz = r[s + 4], bw = r[s + 5] / 2, m = 66 + Math.max(aw, bw);
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - m + HALF) / C)), i1 = Math.min(N - 1, Math.ceil((Math.max(ax, bx) + m + HALF) / C));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz) - m + HALF) / C)), j1 = Math.min(N - 1, Math.ceil((Math.max(az, bz) + m + HALF) / C));
    const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = (i + 0.5) * C - HALF - ax, pz = (j + 0.5) * C - HALF - az, t = clamp((px * dx + pz * dz) / L, 0, 1);
      const d = Math.hypot(px - t * dx, pz - t * dz) - (aw + (bw - aw) * t), k = j * N + i; if (d < sd[k]) sd[k] = d;
    }
  }
  if (!shore) for (let j = 4; j < N - 4; j++) for (let i = 4; i < N - 4; i++) {
    const k = j * N + i; if (!lake[k]) continue; sd[k] = Math.min(sd[k], -64);
    if (lake[k - 1] && lake[k + 1] && lake[k - N] && lake[k + N]) continue;
    for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) {
      const m = k + b * N + a, d = Math.hypot(a, b) * C - C / 2;
      if (lake[m]) sd[m] = Math.max(sd[m] === -64 ? -65 : sd[m], -64) < -64 ? -Math.max(d + C, C / 2) : Math.max(sd[m], -(d + C)); else if (d < sd[m]) sd[m] = d;
    }
  }
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
    const l = i ? k - 1 : k, r = i < N - 1 ? k + 1 : k, u = j ? k - N : k, d = j < N - 1 ? k + N : k;
    const gx = Math.max(h[r], 0) - Math.max(h[l], 0), gz = Math.max(h[d], 0) - Math.max(h[u], 0), s = 1 / Math.sqrt(gx * gx + gz * gz + 4 * C * C), o = k * 4;
    out[o] = 127.5 + 127.5 * sq(-gx * s); out[o + 1] = 127.5 + 127.5 * sq(-gz * s);
    out[o + 2] = 127.5 + 127.5 * sq(clamp(h[k] / 64, -1, 1)); out[o + 3] = shore ? shore[k] : 127.5 + 127.5 * clamp(sd[k] / 64, -1, 1);
  }
  return out;
}
// min/max height per quadtree node; level 0 nodes are 32 texels wide
export function buildPyramid(h) {
  const lv = []; let n = N / 32, a = new Float32Array(n * n * 2);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let lo = 1e9, hi = -1e9;
    for (let y = j * 32; y <= Math.min(N - 1, j * 32 + 32); y++) for (let x = i * 32; x <= Math.min(N - 1, i * 32 + 32); x++) { const v = Math.max(0, h[y * N + x]); if (v < lo) lo = v; if (v > hi) hi = v; }
    a[(j * n + i) * 2] = lo; a[(j * n + i) * 2 + 1] = hi;
  }
  lv.push(a);
  while (n > 1) {
    const m = n / 2, b = new Float32Array(m * m * 2), p = lv[lv.length - 1];
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      let lo = 1e9, hi = -1e9;
      for (const [q, w] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = ((j * 2 + w) * n + i * 2 + q) * 2; lo = Math.min(lo, p[k]); hi = Math.max(hi, p[k + 1]); }
      b[(j * m + i) * 2] = lo; b[(j * m + i) * 2 + 1] = hi;
    }
    lv.push(b); n = m;
  }
  return lv;
}
// Sun shadows over the whole map in one sweep away from the sun. 1024x1024, 255 = lit.
export const SN = 1024;
export function halfHeights(h) { const o = new Float32Array(SN * SN); for (let j = 0, k = 0; j < SN; j++) for (let i = 0; i < SN; i++, k++) { const a = j * 2 * N + i * 2; o[k] = Math.max(0, (h[a] + h[a + 1] + h[a + N] + h[a + N + 1]) / 4); } return o; }
export function sweepShadows(hh, sx, sy, sz, out = new Uint8Array(SN * SN)) {
  const c2 = C * 2, xm = Math.abs(sx) > Math.abs(sz), a = xm ? sx : sz, b = xm ? sz : sx, r = b / Math.max(1e-5, Math.abs(a)), step = c2 * Math.sqrt(1 + r * r);
  const tan = Math.max(sy, 0.004) / Math.max(1e-4, Math.hypot(sx, sz)), dh = tan * step, S = [new Float32Array(SN), new Float32Array(SN)], D = [new Float32Array(SN), new Float32Array(SN)];
  const str = xm ? 1 : SN, sti = xm ? SN : 1; let p = 0;
  S[0].fill(-1e6);
  for (let n = 0; n < SN; n++) {
    const m = a > 0 ? SN - 1 - n : n, P = S[p], Q = S[1 - p], DP = D[p], DQ = D[1 - p]; // start on the sunny side
    for (let i = 0; i < SN; i++) {
      const u = i + r, f = Math.floor(u), t = u - f, k = m * str + i * sti, h = hh[k];
      const s0 = f >= 0 && f < SN ? P[f] : -1e6, s1 = f + 1 >= 0 && f + 1 < SN ? P[f + 1] : -1e6, sh = s0 + (s1 - s0) * t - dh;
      const d0 = f >= 0 && f < SN ? DP[f] : 0, d1 = f + 1 >= 0 && f + 1 < SN ? DP[f + 1] : 0;
      if (sh > h) { Q[i] = sh; const ds = (DQ[i] = d0 + (d1 - d0) * t + step), pen = 5 + ds * 0.012; out[k] = 255 * (1 - clamp((sh - h) / pen, 0, 1)); } else { Q[i] = h; DQ[i] = 0; out[k] = 255; }
    }
    p = 1 - p;
  }
  return out;
}
