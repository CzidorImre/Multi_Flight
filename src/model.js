// Aircraft that were modelled in Blender instead of being computed here. The file comes from tools/dev_plane/export.py.
import * as THREE from 'three';
import { createFlame, setFlame, flicker } from './flame.js';
import { clamp } from './core.js';
const FILES = {}, CONF = { dev_plane: { nozzle: [0.1, 5.8, 0.385], tip: [4.105, 0.03, 0.6], tail: [0, 2.14, 4.9], beacon: [0, 0.80, 0.6] } };
export const modelReady = (type) => !!FILES[type];
export function addModel(type, bytes, image) {
  const b = bytes.byteOffset % 4 ? bytes.slice() : bytes, n = new DataView(b.buffer, b.byteOffset, 4).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), at = (T, o, c) => new T(b.buffer, b.byteOffset + 4 + n + o, c);
  for (const l of Object.values(head)) for (const e of l) { e.P = new Float32Array(e.n * 3); const p = at(Int16Array, e.p, e.n * 4); for (let i = 0; i < e.n; i++) for (let k = 0; k < 3; k++) e.P[i * 3 + k] = p[i * 4 + k] / 1000; e.N = at(Int8Array, e.nr, e.n * 4); e.C = at(Uint8Array, e.c, e.n * 4); e.I = at(e.wide ? Uint32Array : Uint16Array, e.ix, e.i); if (e.uv !== undefined) e.UV = at(Uint16Array, e.uv, e.n * 2); if (e.m !== undefined) e.M = at(Uint8Array, e.m, e.n); }
  const t = image ? new THREE.Texture(image) : null; if (t) { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; } FILES[type] = { head, map: t };
}
// the light of the afterburner on the tail. Worked out per corner, it only matters at dusk and at night
const lit = (m, burn, open, z) => { m.onBeforeCompile = (s) => { s.uniforms.uBurn = burn; s.uniforms.uOpen = open; s.vertexShader = 'uniform float uOpen; attribute float aOut; varying float vBurn;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.xy=vec2(0.,${z[0].toFixed(3)})+(transformed.xy-vec2(0.,${z[0].toFixed(3)}))*(1.+aOut*uOpen*.27);
      { vec3 d=vec3(0.,${z[0].toFixed(3)},${(z[1] + 1.1).toFixed(3)})-position; float l=dot(d,d); vBurn=max(dot(normal,d)/sqrt(l)+.12,0.)*1.5/(1.+l*.55); }`); s.fragmentShader = 'uniform float uBurn; varying float vBurn;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(1.,.42,.14)*uBurn*vBurn*(.10+diffuseColor.rgb*1.1);'); }; return m; };
export function buildModel(type, S, opt = {}) {
  const F = FILES[type], X = CONF[type], root = new THREE.Group(), lite = !!opt.lite, parts = { ail: [], can: [], rud: [], gear: [] }, burn = { value: 0 }, open = { value: 0 };
  if (F) for (const e of F.head[lite ? 'far' : 'own']) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(e.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(e.N, 4, true)); g.setIndex(new THREE.BufferAttribute(e.I, 1)); if (e.UV) g.setAttribute('uv', new THREE.BufferAttribute(e.UV, 2, true)); if (e.kind !== 'glass') g.setAttribute('color', new THREE.BufferAttribute(e.C, 4, true));
    const body = e.part === 'body', M = e.kind === 'glass' ? new THREE.MeshPhysicalMaterial({ color: 0x1b262b, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.30, envMapIntensity: 1.9, side: THREE.DoubleSide, depthWrite: false }) : e.kind === 'skin' ? new THREE.MeshStandardMaterial({ map: F.map, color: new THREE.Color(1.55, 1.55, 1.55), vertexColors: true, roughness: 0.52, metalness: 0.05 }) : e.kind === 'hot' ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.72, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ color: new THREE.Color(1.25, 1.25, 1.25), vertexColors: true, roughness: 0.55, metalness: 0.08 });
    if (body && (e.kind === 'skin' || e.kind === 'hot')) { g.setAttribute('aOut', new THREE.BufferAttribute(e.M || new Uint8Array(e.n), 1, true)); lit(M, burn, open, X.nozzle); }
    const o = new THREE.Mesh(g, M); o.castShadow = o.receiveShadow = e.kind !== 'glass'; if (e.kind === 'glass') o.renderOrder = 8; o.frustumCulled = false;
    if (body) { root.add(o); continue; } const ax = new THREE.Vector3(...e.axis), left = /_L$/.test(e.part);
    if (e.part.startsWith('gear_')) { let q = parts.gear.find((k) => k.id === e.part); if (!q) { const w = new THREE.Group(), leg = new THREE.Group(); w.name = 'gear'; w.position.set(...e.pivot); w.add(leg); root.add(w); const nose = e.part === 'gear_nose'; q = { id: e.part, g: w, leg, nose, i: nose ? 0 : left ? 1 : 2 }; parts.gear.push(q); } q.leg.add(o); continue; }
    o.position.set(...e.pivot); root.add(o); (e.part === 'rudder' ? parts.rud : e.part.startsWith('canard') ? parts.can : parts.ail).push({ o, ax, s: left ? -1 : 1, k: e.part.includes('_in') ? 0.7 : 1 });
  }
  const flame = createFlame(X.nozzle[2], { lite, steps: opt.hq === false ? 18 : 30, haze: !!opt.hq && !lite }); flame.position.set(0, X.nozzle[0], X.nozzle[1]); root.add(flame);
  let cone = null; if (!lite && opt.cone) { cone = opt.cone(); root.add(cone); }
  const lamp = ([x, y, z], c, r = 0.045) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6, roughness: 0.3 })); o.position.set(x, y, z); o.frustumCulled = false; if (!lite) root.add(o); return o; }, [tx, ty, tz] = X.tip;
  const lights = [{ o: lamp([-tx, ty + 0.05, tz], 0xff2418), c: [1, 0.10, 0.06], k: 'nav' }, { o: lamp([tx, ty + 0.05, tz], 0x18ff50), c: [0.08, 1, 0.28], k: 'nav' }, { o: lamp(X.tail, 0xffffff, 0.035), c: [1, 1, 0.95], k: 'nav' }, { o: lamp(X.beacon, 0xff2020, 0.05), c: [1, 0.08, 0.05], k: 'beacon' }, { o: lamp([-tx, ty + 0.05, tz + 0.4], 0xffffff, 0.03), c: [1, 1, 1], k: 'strobe' }, { o: lamp([tx, ty + 0.05, tz + 0.4], 0xffffff, 0.03), c: [1, 1, 1], k: 'strobe' }];
  let t = 0, ab = 0;
  return { root, parts, lights, span: S.b / 2, spec: S, type, wheelY: -S.gear.h, tips: [[-tx, ty, 3.2], [tx, ty, 3.2]],
    update(p, dt) {
      const d = p.show || p.d, set = (l, a) => { for (const e of l) e.o.quaternion.setFromAxisAngle(e.ax, a(e)); }; t += dt;
      set(parts.ail, (e) => -e.s * d.a * 0.36 * e.k - d.e * 0.30 + (p.flapPos || 0) * 0.16); set(parts.can, () => d.e * 0.34 - (p.flapPos || 0) * 0.08); set(parts.rud, () => d.r * 0.42);
      const want = clamp((p.rpm - 0.90) / 0.1, 0, 1) * (p.engine ? 1 : 0); ab += (want - ab) * Math.min(1, dt * 5); setFlame(flame, ab); open.value = Math.max(ab, (1 - clamp(p.rpm * 1.6, 0, 1)) * 0.75); burn.value = ab * flicker(t); // the nozzle is also open while the engine idles
      if (cone) { const m = p.out.mach || 0, k = clamp(1 - Math.abs(m - 0.985) / 0.035, 0, 1); cone.visible = k > 0.02 && p.pos[1] < 4500; cone.material.opacity = k * 0.5; }
      for (const e of parts.gear) { const c = clamp(p.wheels[e.i] || 0, 0, 0.16), k = 1 - p.gearPos; e.leg.position.y = c; e.g.rotation.set(e.nose ? -k * 1.6 : 0, 0, e.nose ? 0 : (e.i === 1 ? 1 : -1) * k * 1.45); e.g.visible = k < 0.98; }
    } };
}
