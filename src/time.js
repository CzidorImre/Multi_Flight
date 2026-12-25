// Clock, sun position and light. Asks the worker for a new sky and terrain shadow map whenever the sun has moved enough.
import * as THREE from 'three';
import { U, skyTexture, toHalf } from './gfx.js';
import { SN } from './core.js';
const D = Math.PI / 180;
export const sunAt = (hour) => { const lat = 47 * D, dec = 14 * D, ha = (hour - 12.6) * 15 * D, y = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha), e = -Math.cos(dec) * Math.sin(ha), n = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(ha); const l = Math.hypot(e, y, n); return [e / l, y / l, -n / l]; };
export function createTime(jobs) {
  U.uSky.value = skyTexture(); const sh = new THREE.DataTexture(new Uint8Array(SN * SN).fill(255), SN, SN, THREE.RedFormat); sh.minFilter = sh.magFilter = THREE.LinearFilter; sh.needsUpdate = true; U.uShadow.value = sh;
  const st = { hour: 18.4, rate: 0, haze: 3.2, exposure: 1, busy: false, last: null, onLight: null, sun: [0, 1, 0], light: [0, 1, 0] }; const tgt = {}; let first = true;
  const apply = (r, dir, light, night) => {
    const L = U.uSky.value.image.data; for (let i = 0; i < L.length; i++) L[i] = toHalf(r.lut[i]); U.uSky.value.needsUpdate = true; sh.image.data.set(r.sh); sh.needsUpdate = true;
    const moon = [0.085, 0.108, 0.160], mk = night, sc = r.sun.map((v, i) => v * Math.max(0, 1 - mk * 1.5) + moon[i] * mk), up = r.up.map((v, i) => v * 1.42 + [0.022, 0.032, 0.056][i] * mk), hz = r.hz.map((v, i) => v * 2.1 + [0.016, 0.022, 0.040][i] * mk), g = Math.max(0, light[1]);
    U.uSunCol.value.fromArray(sc); U.uAmbUp.value.fromArray(up); U.uAmbHz.value.fromArray(hz.map((v, i) => v * 0.6 + up[i] * 0.35)); U.uAmbDn.value.fromArray(sc.map((v, i) => (v * g + up[i]) * [0.15, 0.16, 0.10][i])); U.uLightDir.value.fromArray(light); U.uNight.value = night;
    const lum = (0.3 * sc[0] + 0.6 * sc[1] + 0.1 * sc[2]) * (0.25 + 0.75 * g) + (0.3 * up[0] + 0.6 * up[1] + 0.1 * up[2]) * 1.4; st.exposure = Math.min(5.2, 1.02 * Math.pow(3.1 / Math.max(lum, 0.02), 0.62)); st.sunCol = sc; st.ambUp = up; st.night = night; if (st.onLight) st.onLight(st); };
  st.update = async (dt, camY, force) => {
    st.hour = (st.hour + (dt * st.rate) / 3600 + 24) % 24; const d = sunAt(st.hour); U.uSunDir.value.fromArray(d); st.sun = d; if (st.busy) return; const l = st.last;
    if (!force && l && l[0] * d[0] + l[1] * d[1] + l[2] * d[2] > (Math.abs(d[1]) < 0.12 ? 0.99999 : 0.99996) && Math.abs(camY - l[3]) < 500 && l[4] === st.haze) return;
    st.busy = true; const night = 1 - Math.min(1, Math.max(0, (d[1] + 0.10) / 0.11)), light = night > 0.6 ? (() => { const m = [-0.42, 0.62, 0.66]; const q = Math.hypot(...m); return m.map((v) => v / q); })() : d.slice(); st.last = [d[0], d[1], d[2], camY, st.haze]; st.light = light;
    try { const r = await jobs.run('sun', { dir: d, light, alt: Math.max(0.05, camY / 1000), haze: st.haze }); apply(r, d, light, night); } finally { st.busy = false; }
  };
  return st;
}
