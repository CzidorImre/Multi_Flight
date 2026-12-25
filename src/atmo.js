// Physically based sky on the CPU (Rayleigh + Mie + ozone, with multiple scattering after Hillaire 2020).
// Produces a small sky-view table plus sun and ambient colours, so every material shares the same light.
const Rg = 6360, Rt = 6460, E0 = [4.35, 4.22, 4.1], PI = Math.PI;
const bR = [5.802e-3, 13.558e-3, 33.1e-3], bO = [0.65e-3, 1.881e-3, 0.085e-3];
export const LW = 64, LH = 96;
export function makeAtmosphere(haze = 3.2) {
  const bMs = 3.996e-3 * haze, bMt = 4.44e-3 * haze, NH = 40, NM = 220, tr = new Float32Array(NH * NM * 3);
  const dens = (h) => [Math.exp(-h / 8), Math.exp(-h / 1.25), Math.max(0, 1 - Math.abs(h - 25) / 15)];
  const muOf = (i) => -0.22 + (1.22 * i) / (NM - 1), hOf = (i) => 100 * (i / (NH - 1)) ** 2.4;
  const top = (r, mu) => -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + Rt * Rt));
  const hitG = (r, mu) => mu < 0 && r * r * (mu * mu - 1) + Rg * Rg >= 0;
  for (let j = 0; j < NH; j++) for (let i = 0; i < NM; i++) {
    const r = Rg + hOf(j) + 1e-3, mu = muOf(i), o = (j * NM + i) * 3; if (hitG(r, mu)) continue;
    const L = top(r, mu), n = 40; let a = 0, b = 0, c = 0, pt = 0;
    for (let s = 1; s <= n; s++) { const t = L * (s / n) ** 2, m = (t + pt) / 2, h = Math.sqrt(r * r + m * m + 2 * r * mu * m) - Rg, d = dens(h), w = t - pt; a += d[0] * w; b += d[1] * w; c += d[2] * w; pt = t; }
    for (let k = 0; k < 3; k++) tr[o + k] = Math.exp(-(bR[k] * a + bMt * b + bO[k] * c));
  }
  const T = (h, mu, out) => {
    const y = Math.min(NH - 1.001, (Math.max(0, h) / 100) ** (1 / 2.4) * (NH - 1)), x = Math.min(NM - 1.001, Math.max(0, ((mu + 0.22) / 1.22) * (NM - 1))), j = y | 0, i = x | 0, fy = y - j, fx = x - i, o = (j * NM + i) * 3, q = o + NM * 3;
    for (let k = 0; k < 3; k++) out[k] = (tr[o + k] * (1 - fx) + tr[o + 3 + k] * fx) * (1 - fy) + (tr[q + k] * (1 - fx) + tr[q + 3 + k] * fx) * fy;
    return out;
  };
  // multiple scattering table over (height, sun angle)
  const MH = 12, MS = 28, ms = new Float32Array(MH * MS * 3), tmp = [0, 0, 0];
  for (let j = 0; j < MH; j++) for (let i = 0; i < MS; i++) {
    const h0 = 60 * (j / (MH - 1)) ** 2 + 0.01, mus = -0.3 + (1.3 * i) / (MS - 1), r = Rg + h0, L2 = [0, 0, 0], F = [0, 0, 0], nd = 48;
    for (let d = 0; d < nd; d++) {
      const y = 1 - (2 * (d + 0.5)) / nd, ph = d * 2.399963, s = Math.sqrt(1 - y * y), vx = s * Math.cos(ph), sx = Math.sqrt(Math.max(0, 1 - mus * mus)), ground = hitG(r, y);
      const len = ground ? -r * y - Math.sqrt(Math.max(0, r * r * (y * y - 1) + Rg * Rg)) : top(r, y), n = 14, tv = [1, 1, 1]; let pt = 0;
      for (let q = 1; q <= n; q++) {
        const t = len * (q / n) ** 1.6, m = (t + pt) / 2, w = t - pt; pt = t;
        const px = vx * m, py = r + y * m, pz = s * Math.sin(ph) * m, pr = Math.hypot(px, py, pz), h = pr - Rg, dn = dens(h), mu = (px * sx + py * mus) / pr; T(h, mu, tmp);
        for (let k = 0; k < 3; k++) { const sc = bR[k] * dn[0] + bMs * dn[1], ex = bR[k] * dn[0] + bMt * dn[1] + bO[k] * dn[2], st = Math.exp(-ex * w), g = ((1 - st) / Math.max(ex, 1e-9)) * tv[k]; L2[k] += (g * sc * tmp[k]) / (4 * PI) / nd; F[k] += (g * sc) / nd; tv[k] *= st; }
      }
      if (ground && mus > 0) { T(0, mus, tmp); for (let k = 0; k < 3; k++) L2[k] += (tv[k] * tmp[k] * mus * 0.18) / PI / nd; }
    }
    for (let k = 0; k < 3; k++) ms[(j * MS + i) * 3 + k] = L2[k] / (1 - Math.min(0.96, F[k]));
  }
  const M = (h, mus, out) => { const y = Math.min(MH - 1.001, Math.sqrt(Math.max(0, h) / 60) * (MH - 1)), x = Math.min(MS - 1.001, Math.max(0, ((mus + 0.3) / 1.3) * (MS - 1))), j = y | 0, i = x | 0, fy = y - j, fx = x - i, o = (j * MS + i) * 3, q = o + MS * 3; for (let k = 0; k < 3; k++) out[k] = (ms[o + k] * (1 - fx) + ms[o + 3 + k] * fx) * (1 - fy) + (ms[q + k] * (1 - fx) + ms[q + 3 + k] * fx) * fy; return out; };
  const elOf = (j) => { const v = ((j + 0.5) / LH) * 2 - 1; return Math.sign(v) * v * v * (PI / 2); };
  return {
    // sunEl in radians, altKm of the viewer
    view(sunEl, altKm = 0.4) {
      const lut = new Float32Array(LW * LH * 4), sy = Math.sin(sunEl), sx = Math.cos(sunEl), r = Rg + Math.max(0.02, altKm), a = [0, 0, 0], b = [0, 0, 0], g = 0.78, up = [0, 0, 0], hz = [0, 0, 0]; let hw = 0;
      for (let j = 0; j < LH; j++) {
        const el = elOf(j), y = Math.sin(el), ce = Math.cos(el), gnd = hitG(r, y), len = gnd ? -r * y - Math.sqrt(Math.max(0, r * r * (y * y - 1) + Rg * Rg)) : top(r, y), n = 22;
        for (let i = 0; i < LW; i++) {
          const az = (i / (LW - 1)) * PI, vx = ce * Math.cos(az), vz = ce * Math.sin(az), cs = vx * sx + y * sy, pR = (3 / (16 * PI)) * (1 + cs * cs), pM = ((3 / (8 * PI)) * ((1 - g * g) * (1 + cs * cs))) / ((2 + g * g) * Math.pow(Math.max(1e-4, 1 + g * g - 2 * g * cs), 1.5));
          let o0 = 0, o1 = 0, o2 = 0, t0 = 1, t1 = 1, t2 = 1, pt = 0;
          for (let q = 1; q <= n; q++) {
            const t = len * (q / n) ** 2, m = (t + pt) / 2, w = t - pt; pt = t;
            const px = vx * m, py = r + y * m, pz = vz * m, pr = Math.sqrt(px * px + py * py + pz * pz), h = pr - Rg, dR = Math.exp(-h / 8), dM = Math.exp(-h / 1.25), dO = Math.max(0, 1 - Math.abs(h - 25) / 15), mu = (px * sx + py * sy) / pr; T(h, mu, a); M(h, mu, b);
            const f = (k, tv) => { const sr = bR[k] * dR, sm = bMs * dM, ex = sr + bMt * dM + bO[k] * dO, st = Math.exp(-ex * w); return [((sr * pR + sm * pM) * a[k] + (sr + sm) * b[k]) * ((1 - st) / Math.max(ex, 1e-9)) * tv, st]; };
            let z = f(0, t0); o0 += z[0]; t0 *= z[1]; z = f(1, t1); o1 += z[0]; t1 *= z[1]; z = f(2, t2); o2 += z[0]; t2 *= z[1];
          }
          const o = (j * LW + i) * 4; lut[o] = o0 * E0[0]; lut[o + 1] = o1 * E0[1]; lut[o + 2] = o2 * E0[2]; lut[o + 3] = 1;
          if (el > 0) { const v = ((j + 0.5) / LH) * 2 - 1, dE = (2 / LH) * 2 * v * (PI / 2), dw = ce * dE * (PI / (LW - 1)) * 2 * (i === 0 || i === LW - 1 ? 0.5 : 1); for (let k = 0; k < 3; k++) up[k] += lut[o + k] * y * dw; if (el < 0.35) { for (let k = 0; k < 3; k++) hz[k] += lut[o + k] * dw; hw += dw; } }
        }
      }
      T(Math.max(0, altKm), Math.max(-0.05, sy), a); const vis = Math.min(1, Math.max(0, (sunEl + 0.012) / 0.02));
      return { lut, sun: a.map((v, k) => v * E0[k] * vis), up, hz: hz.map((v) => v / Math.max(hw, 1e-6)) };
    },
  };
}
