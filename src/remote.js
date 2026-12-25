// The other pilots' aircraft: lighter models, shared between everyone who flies the same plane in the same paint.
import * as THREE from 'three';
import { buildAircraft, LIVERIES } from './plane.js';
import { F } from './proto.js';
export function createRemotes(world, net, fx) {
  const { scene } = world, protos = new Map(), live = new Map(), glow = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.2, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const proto = (t, l) => { const k = t + l; if (!protos.has(k)) { const c = buildAircraft(t, LIVERIES[l] || LIVERIES[0], { lite: true }); fx.outline(t, c); protos.set(k, c); } return protos.get(k); };
  const drop = (id) => { const r = live.get(id); if (r) { scene.remove(r.root); r.shadow.drop(); live.delete(id); } };
  const make = (q) => { const P = proto(q.plane, q.livery), root = P.root.clone(true), find = (n) => { const a = []; root.traverse((o) => { if (o.name === n) a.push(o); }); return a; }, lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xff3020, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false })); lamp.position.set(0, 1.9, P.spec.len * 0.42); root.add(lamp); scene.add(root); return { root, key: q.plane + q.livery, disc: find('disc'), blades: find('blades'), gear: find('gear'), flame: find('flame'), lamp, spec: P.spec, shadow: fx.newShadow(), boom: false, show: null }; };
  const list = [];
  return { list, drop, clear() { for (const id of [...live.keys()]) drop(id); list.length = 0; },
    update(cam, t, night) {
      list.length = 0; for (const id of live.keys()) if (!net.players.has(id)) drop(id); if (!net.on) { for (const r of live.values()) { r.root.visible = false; r.shadow.hide(); } return; }
      for (const q of net.players.values()) {
        const s = net.where(q); let r = live.get(q.id); if (r && r.key !== q.plane + q.livery) { drop(q.id); r = null; } if (!s) { if (r) { r.root.visible = false; r.shadow.hide(); } continue; } if (!r) { r = make(q); live.set(q.id, r); }
        const dead = !!(s.f & F.crashed); if (dead && !r.boom) fx.boom(s.p[0], Math.max(s.p[1], world.solid(s.p[0], s.p[2])), s.p[2], world.water(s.p[0], s.p[2])); r.boom = dead; const d = Math.hypot(s.p[0] - cam.position.x, s.p[1] - cam.position.y, s.p[2] - cam.position.z); r.root.visible = !dead && d < 14000; r.root.position.set(...s.p); r.root.quaternion.set(...s.q); for (const o of r.disc) o.visible = s.rpm > 0.1; for (const o of r.blades) o.visible = s.rpm <= 0.1; for (const o of r.gear) o.visible = !r.spec.retract || s.gear > 0.5; for (const o of r.flame) { const k = Math.min(1, (s.rpm - 0.9) * 10); o.visible = k > 0.05; if (o.visible) o.scale.set(0.85 + 0.15 * k, 0.85 + 0.15 * k, (0.35 + 0.65 * k) * (1 + Math.sin(t * 90) * 0.06)); } const k = Math.max(0, Math.sin(t * 5 + q.id)) ** 5; r.lamp.scale.setScalar(Math.max(1.1, d * 0.012)); r.lamp.material.opacity = Math.max(k * (0.35 + 0.65 * night), 0.4 * night);
        const [x, y, z, w] = s.q, fw = [-2 * (x * z + w * y), -2 * (y * z - w * x), -(1 - 2 * (x * x + y * y))], agl = s.p[1] - r.spec.gear.h - world.solid(s.p[0], s.p[2]); if (dead || d > 1200 || agl > 170) r.shadow.hide(); else r.shadow.set(q.plane, s.p, Math.atan2(fw[0], -fw[2]), 1 - 2 * (x * x + z * z), agl, world.sunAt(s.p[0], s.p[1], s.p[2])); list.push({ id: q.id, name: q.name, x: s.p[0], y: s.p[1], z: s.p[2], v: s.v, dist: d, hdg: Math.atan2(fw[0], -fw[2]), dead, say: q.sayT && performance.now() - q.sayT < 5000 ? q.say : -1 });
      } } };
}
