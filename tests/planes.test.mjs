// Every aircraft: the model you see has to match the one the physics flies. Canvas is faked, only the shapes are measured.
import test from 'node:test'; import assert from 'node:assert/strict';
const ctx = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {}, width: 10 })), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document = { createElement: () => { const c = ctx(); return { width: 1, height: 1, style: {}, getContext: () => c }; } };
const THREE = await import('three'), { buildAircraft, LIVERIES, shapeOf } = await import('../src/plane.js'), { AIRCRAFT, createPlane, gearPoints, placeInAir, placeOnRunway, step } = await import('../src/physics.js'), { TYPES } = await import('../src/proto.js');
const { addModel } = await import('../src/model.js'); addModel('dev_plane', new Uint8Array((await import('node:fs')).readFileSync(new URL('../assets/dev_plane.bin', import.meta.url))), null);
const flat = { ground: () => 0, normal: () => [0, 1, 0], water: () => false };
const each = (root, f) => { root.updateMatrixWorld(true); const v = new THREE.Vector3(); root.traverse((o) => { if (!o.isMesh) return; let q = o, shown = true; while (q) { if (!q.visible) shown = false; q = q.parent; } const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) f(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld), o, shown); }); };
test('the network protocol knows every aircraft', () => { assert.deepEqual([...TYPES].sort(), Object.keys(AIRCRAFT).sort()); });
for (const id of Object.keys(AIRCRAFT)) {
  const S = AIRCRAFT[id];
  test(`${id}: model and physics agree`, () => {
    const c = buildAircraft(id, LIVERIES[0]), p = createPlane(id); p.wheels = [0, 0, 0]; placeInAir(p, 0, 500, 0, 0, S.vs * 2); p.gearPos = 1; step(p, 1 / 120, { ...flat, ground: () => 0 }); p.gearPos = 1; p.d = { a: 0, e: 0, r: 0 }; p.show = { ...p.d }; c.update(p, 0.016);
    let w = 0, lo = 1e9, nose = 1e9, tail = -1e9, bad = 0; each(c.root, (v, o, shown) => { if (!Number.isFinite(v.x + v.y + v.z)) bad++; if (!shown || ['disc', 'fire', 'haze'].includes(o.name) || o.material.blending === THREE.AdditiveBlending) return; w = Math.max(w, Math.abs(v.x)); lo = Math.min(lo, v.y); nose = Math.min(nose, v.z); tail = Math.max(tail, v.z); });
    assert.equal(bad, 0, 'broken vertices'); assert.ok(Math.abs(w * 2 - S.b) < S.b * 0.06, `span ${(w * 2).toFixed(2)} instead of ${S.b}`); assert.ok(Math.abs(tail - nose - S.len) < S.len * 0.14, `length ${(tail - nose).toFixed(2)} instead of ${S.len}`);
    const wheel = Math.min(...gearPoints(S).map((g) => g[1])); assert.ok(Math.abs(lo - wheel) < 0.09, `lowest point ${lo.toFixed(2)}, wheels touch at ${wheel}`);
    const P = shapeOf(id).prop; if (P) assert.ok(P.R < S.gear.h - 0.02, 'the propeller hits the ground');
  });
  test(`${id}: light version for other players`, () => { const c = buildAircraft(id, LIVERIES[1], { lite: true }); let n = 0, tri = 0; const names = new Set(); c.root.traverse((o) => { if (o.name) names.add(o.name); if (o.isMesh) { n++; const g = o.geometry; tri += (g.index ? g.index.count : g.attributes.position.count) / 3; } }); assert.ok(n <= 16, n + ' draw calls'); assert.ok(tri < 26000, tri + ' triangles'); assert.ok(names.has('gear')); if (S.prop) assert.ok(names.has('disc') && names.has('blades')); if (S.jet && S.jet.ab) assert.ok(names.has('flame')); console.log(id, n, 'draw calls', Math.round(tri), 'triangles'); });
  test(`${id}: all moving parts move without breaking`, () => { const c = buildAircraft(id, LIVERIES[2]), p = createPlane(id); placeOnRunway(p, 0, 0, 0, 0); for (let i = 0; i < 600; i++) { p.throttle = 1; p.stick.x = Math.sin(i / 9); p.stick.y = Math.cos(i / 7) * 0.4; if (i > 60) p.gearDown = i % 200 < 100; step(p, 1 / 60, { ...flat, wind: () => [2, 0, 1] }); if (p.crashed) { p.crashed = null; placeInAir(p, 0, 300, 0, 0, S.vs * 2); } if (i % 20 === 0) c.update(p, 1 / 60); } let bad = 0; each(c.root, (v) => { if (!Number.isFinite(v.x + v.y + v.z)) bad++; }); assert.equal(bad, 0); });
}
