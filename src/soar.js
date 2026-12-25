// Rising air. Warm bubbles live under the bigger clouds, strongest in the middle of the day and halfway up, with a ring of sinking air around them.
const TAU = 26000; // the cloud field repeats after this many metres
export function updraft(clouds, x, y, z, agl, sun) {
  if (!clouds || sun < 0.1 || agl < 25) return 0; const C = clouds.clouds, off = clouds.off, amt = clouds.amount; let up = 0;
  for (let i = 0; i < C.length; i++) { const c = C[i]; if ((i * 0.618) % 1 > amt || c.y > 2200) continue; let dx = (c.x + off.x - x) % TAU, dz = (c.z + off.z - z) % TAU; if (dx > TAU / 2) dx -= TAU; if (dx < -TAU / 2) dx += TAU; if (dz > TAU / 2) dz -= TAU; if (dz < -TAU / 2) dz += TAU; const r = 170 + c.w * 0.13, d = Math.hypot(dx, dz) / r; if (d > 2) continue; const top = Math.max(0, Math.min(1, (c.y + 60 - y) / 260)), low = Math.min(1, agl / 220), s = (2.1 + c.w / 1500) * Math.min(1, sun * 1.7) * top * low; up += s * (d < 1 ? Math.cos((d * Math.PI) / 2) ** 1.4 : -0.28 * Math.sin((d - 1) * Math.PI)); }
  return Math.max(-1.6, Math.min(5.5, up));
}
