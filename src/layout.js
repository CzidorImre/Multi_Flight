// Where every control sits on the screen, for each way of steering. Pure code, so the tests can check that nothing overlaps.
import { clamp } from './core.js';
export const STEER = ['stick', 'aim', 'sticks', 'wheel', 'tilt'];
// the button for the guns, next to a thumb that is there anyway
const fireAt = (L) => { const { k, R, W, port } = L, d = L.sw ? 1 : -1, r = 32 * k; if (L.type === 'sticks') { const a = L.joy.x < L.joy2.x ? L.joy : L.joy2; return { x: a.x, y: a.y - R - 14 * k - r, r }; } if (L.type === 'wheel') return { x: W / 2 + L.whl.r, y: L.whl.y - 60 * k - r, r }; if (port) return { x: L.lev.x, y: L.lev.y - 36 * k - r, r }; return L.sim ? { x: L.trm.x + d * (36 * k + r), y: L.trm.y + L.trm.h - 10 * k, r } : { x: L.lev.x + d * (36 * k + r), y: L.lev.y + L.lev.h - 16 * k, r }; };
export function layoutFor(W, H, safe, S) { const L = place(W, H, safe, S); const f = (L.fire = fireAt(L)), q = L.ped; f.x = clamp(f.x, safe.l + f.r + 6, W - safe.r - f.r - 6); if (q && Math.abs(f.x - q.x) < q.w / 2 + f.r + 4 && f.y + f.r > q.y - 8 * L.k) f.y = q.y - 10 * L.k - f.r; return L; }
function place(W, H, safe, S) {
  const sim = S.mode === 'sim', type = STEER.includes(S.steer) ? S.steer : 'stick', port = H > W, k = clamp(Math.min(W, H) / 390, 0.86, 1.45) * clamp(S.size || 1, 0.8, 1.35), sw = !!S.swap, d = sw ? 1 : -1, low = H - safe.b;
  const L = { type, k, W, H, port, sw, sim, R: (sim ? 66 : 60) * k, joy: null, joy2: null, lev: null, flp: null, trm: null, ped: null, whl: null }, R = L.R;
  if (type === 'sticks') { // like the transmitter of a model plane: left throttle and rudder, right pitch and roll (sides swap with the setting)
    const y = low - (port ? 96 : 26) - R, a = safe.l + (port ? 18 : 40) + R, b = W - safe.r - (port ? 18 : 40) - R; L.joy = { x: sw ? a : b, y }; L.joy2 = { x: sw ? b : a, y };
    if (sim) { const h = Math.min(104 * k, H * 0.30), room = b - a - 2 * R; if (port || room < 190 * k) { const yy = y - R - 70 * k - h; L.flp = { x: W - safe.r - 34 * k, y: yy, h }; L.trm = { x: W - safe.r - 88 * k, y: yy, h }; } else { const yy = low - 34 * k - h; L.flp = { x: a + R + 34 * k, y: yy, h }; L.trm = { x: b - R - 32 * k, y: yy, h }; } } // next to the sticks, so the plane stays in view
    return L;
  }
  if (type === 'wheel') { // the grips are where your thumbs are, everything else sits between them
    const gx = Math.max(safe.l, safe.r) + (port ? 46 : 78) * k, r = W / 2 - gx, y = low - (port ? 190 : 118) * k; L.whl = { x: W / 2, y, r, g: 46 * k }; const h = Math.min((sim ? 112 : 130) * k, H * 0.34), yy = low - 34 * k - h;
    const off = r - 104 * k, wide = !port && off > 120 * k; L.lev = { x: W / 2 + (wide ? off : sim ? 54 * k : 0), y: yy, h, w: 56 * k }; if (sim) { L.flp = { x: wide ? W / 2 - off : W / 2, y: yy, h }; L.trm = { x: W / 2 - (wide ? off - 54 * k : 54 * k), y: yy, h }; } return L;
  }
  const lh = Math.min((sim ? 160 : 170) * k, H * 0.46), lx = Math.max(port ? 30 : 40, 25 * k + 3), v = (L.lev = { x: sw ? safe.l + lx : W - safe.r - lx, y: low - (port ? Math.max(90, 16 + 72 * k) : Math.max(26, 18 * k)) - lh, h: lh, w: 56 * k });
  if (type === 'stick') { const jx = safe.l + (port ? 26 : 44) + R; L.joy = { x: sw ? W - (safe.r + (port ? 26 : 44) + R) : jx, y: low - (port ? Math.max(96, 18 + 57 * k) : 26) - R }; }
  if (sim) { v.y -= 16 * k; const h = lh * 0.66, y = v.y + lh - h; L.flp = { x: v.x + d * 55 * k, y, h }; L.trm = { x: v.x + d * 108 * k, y, h }; const w = Math.min(200 * k, W * (port ? 0.44 : 0.26)); L.ped = { x: type === 'stick' ? W / 2 : sw ? W - safe.r - 30 * k - w / 2 : safe.l + 30 * k + w / 2, w, h: 50 * k, y: low - (port ? 14 : 12) - 50 * k }; }
  return L;
}
// what lies under a finger
export function zoneAt(L, x, y) {
  if (L.ped && Math.abs(x - L.ped.x) < L.ped.w / 2 + 12 && y > L.ped.y - 12) return 'ped';
  let best = null, bd = 34 * L.k; for (const [n, w] of [['lever', L.lev], ['flap', L.flp], ['trim', L.trm]]) { if (!w) continue; const d = Math.abs(x - w.x); if (d < bd && y > w.y - 30 && y < w.y + w.h + 34) { bd = d; best = n; } } if (best) return best;
  if (L.type === 'sticks') { if (y > L.H * (L.port ? 0.5 : 0.28)) return (x < L.W / 2) === L.joy.x < L.W / 2 ? 'joy' : 'joy2'; return 'look'; }
  if (L.type === 'wheel') { if (y < L.whl.y - 108 * L.k) return 'look'; const half = (L.W / 2 - L.whl.r) + 74 * L.k; return x < half ? 'gripL' : x > L.W - half ? 'gripR' : 'look'; }
  if (L.type === 'aim') return 'aim'; if (L.type === 'tilt') return 'look';
  return (L.sw ? x > L.W * 0.56 : x < L.W * 0.44) && y > L.H * (L.port ? 0.52 : 0.30) ? 'joy' : 'look';
}
// the boxes that are drawn, used by the tests
export function boxes(L, fight = false) {
  const k = L.k, foot = (L.sim ? 33 : 13) * k, o = []; if (L.joy) o.push(['joy', L.joy.x - L.R, L.joy.y - L.R, L.joy.x + L.R, L.joy.y + L.R]); if (L.joy2) o.push(['joy2', L.joy2.x - L.R, L.joy2.y - L.R, L.joy2.x + L.R, L.joy2.y + L.R]);
  if (L.lev) o.push(['lev', L.lev.x - 24 * k, L.lev.y - 22 * k, L.lev.x + 24 * k, L.lev.y + L.lev.h + foot]); if (L.flp) o.push(['flp', L.flp.x - 26 * k, L.flp.y - 13 * k, L.flp.x + 24 * k, L.flp.y + L.flp.h + 33 * k]); if (L.trm) o.push(['trm', L.trm.x - 24 * k, L.trm.y - 13 * k, L.trm.x + 22 * k, L.trm.y + L.trm.h + 33 * k]);
  if (L.ped) o.push(['ped', L.ped.x - L.ped.w / 2, L.ped.y - 5 * k, L.ped.x + L.ped.w / 2, L.ped.y + L.ped.h]); if (L.whl) for (const s of [-1, 1]) o.push([s < 0 ? 'gripL' : 'gripR', L.whl.x + s * L.whl.r - 22 * k, L.whl.y - 46 * k, L.whl.x + s * L.whl.r + 22 * k, L.whl.y + 46 * k]); if (fight) o.push(['fire', L.fire.x - L.fire.r, L.fire.y - L.fire.r, L.fire.x + L.fire.r, L.fire.y + L.fire.r]); return o;
}
