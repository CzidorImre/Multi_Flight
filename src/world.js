// Boots the renderer and everything that is "the world" (no gameplay in here).
import * as THREE from 'three';
import SK from '../assets/world.json';
import { U, b64, bitmap, pixels, COMMON, pick } from './gfx.js';
import { heightAt, fold, C, N, HALF, WORLD } from './core.js';
import { makeJobs } from './worker.js';
import { createTerrain } from './terrain.js';
import { createSky, createClouds } from './sky.js';
import { createTime } from './time.js';
import { createDecals } from './decal.js';
import { inflateSync } from 'fflate';
export const QUALITY = {
  low: { range: 1900, clouds: 46, dpr: 1.0, hq: false, aniso: 2, trees: 900, treeDen: 0.45, shadow: 0, far: 60000, decals: [[1024, 0.9], [1024, 5]], shade: [1024, 2.4], town: 0.55 },
  medium: { range: 2700, clouds: 70, dpr: 1.35, hq: false, aniso: 4, trees: 1500, treeDen: 0.7, shadow: 512, far: 75000, decals: [[1024, 0.55], [1024, 2.4], [1024, 9.6]], shade: [1024, 1.7], town: 0.8 },
  high: { range: 3800, clouds: 92, dpr: 1.75, hq: true, aniso: 8, trees: 2300, treeDen: 1, shadow: 1024, far: 90000, decals: [[2048, 0.35], [2048, 1.4], [2048, 5.6]], shade: [2048, 1.0], town: 1.15 },
};
export const datum = (id) => { const e = document.getElementById('d-' + id); if (!e) return null; const t = e.textContent; e.remove(); return t; };
export const link = (id) => (window.__ASSETS || {})[id];
export const bytes = async (id) => { const t = datum(id); if (t) return b64(t); const r = await fetch(link(id)); if (!r.ok) throw new Error(`could not load ${id} (${r.status})`); if (/\.json$/.test(link(id)) && !/world$/.test(id)) return b64((await r.json()).b64); return new Uint8Array(await r.arrayBuffer()); };
function startJobs() {
  const local = makeJobs(); let w = null, id = 0; const wait = new Map();
  try { w = new Worker(URL.createObjectURL(new Blob([__WORKER__], { type: 'text/javascript' }))); } catch { w = null; }
  const fail = () => { if (!w) return; w = null; for (const q of wait.values()) q.redo(); wait.clear(); };
  if (w) { w.onmessage = (e) => { const q = wait.get(e.data.id); if (!q) return; wait.delete(e.data.id); e.data.err ? q.no(new Error(e.data.err)) : q.ok(e.data.r); }; w.onerror = (e) => { e.preventDefault && e.preventDefault(); fail(); }; }
  let keep = null;
  return { run(job, arg) { if (job === 'load') keep = arg; return new Promise((ok, no) => { const redo = () => setTimeout(() => { try { if (job !== 'load' && keep && !local.ready) { local.load(keep); local.ready = true; } if (job === 'load') local.ready = true; ok(local[job](arg)); } catch (e) { no(e); } }, 0); if (!w) return redo(); wait.set(++id, { ok, no, redo }); w.postMessage({ id, job, arg }); }); } };
}
// Skarvind keeps its houses and roads inside world.json
const skLines = (W) => { const raw = inflateSync(b64(W.buildings)), dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength), n = raw.byteLength / 10, boxes = new Float32Array(n * 5); for (let i = 0; i < n; i++) { const o = i * 10; boxes.set([dv.getInt16(o, true), dv.getInt16(o + 2, true), (raw[o + 4] / 256) * 6.28318, raw[o + 6] / 4, raw[o + 7] / 4], i * 5); } return { boxes, list: [...W.streets.map((p) => ({ k: 3, w: 6.2, f: 1, p })), ...W.roads.map((p) => ({ k: 1, w: 8.4, f: 1, p }))] }; };
export async function createWorld(canvas, qname, onStep, map) {
  const Q = QUALITY[qname], art = {}, real = map.real, full = qname === 'high' || (qname === 'medium' && (navigator.deviceMemory || 0) >= 6); onStep(0.04, 'Unpacking the map'); await new Promise((r) => setTimeout(r, 30));
  const jobs = startJobs(), files = real ? { macro: full ? 'm_macro' : 'm_macrolo', cover: 'm_cover', detail: 'detail', cirrus: 'cirrus', clouds: 'clouds', trees: 'trees' } : { macro: 'macro', cover: 'cover', detail: 'detail', fields: 'fields', cirrus: 'cirrus', clouds: 'clouds', trees: 'trees', buildings: 'buildings' }, names = Object.keys(files);
  const wp = real ? bytes('m_world').then((b) => JSON.parse(new TextDecoder().decode(b))) : Promise.resolve(SK), lp = bytes(map.pre + 'height').then((packed) => jobs.run('load', { packed, rivers: real ? null : SK.rivers })); let done = 0;
  const gp = real ? Promise.all([bytes('m_lines'), bytes('m_buildings')]).then(([packed, houses]) => jobs.run('lines', { packed, houses })) : jobs.run('lines', skLines(SK));
  await Promise.all(names.map(async (n) => { art[n] = await bitmap(await bytes(files[n])); onStep(0.05 + 0.3 * (++done / names.length), 'Loading satellite photos'); }));
  const [data, town, W] = await Promise.all([lp, gp, wp]); onStep(0.55, 'Raising the mountains'); await new Promise((r) => setTimeout(r, 0));
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false }); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.autoClear = true; renderer.setClearColor(0x9fb4c4); renderer.info.autoReset = true;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 1.2, Q.far); scene.matrixWorldAutoUpdate = true;
  const time = createTime(jobs), terrain = createTerrain(scene, data, art, Q, map), sky = createSky(scene, art), clouds = createClouds(scene, art, Q);
  const cov = pixels(art.cover), CV = art.cover.width, h = data.h, F = real ? fold : (v) => v, hAt = real ? (x, z) => heightAt(h, Math.min(HALF - C, Math.max(C - HALF, fold(x))), Math.min(HALF - C, Math.max(C - HALF, fold(z)))) : (x, z) => heightAt(h, x, z);
  // image based light for the aircraft, rebuilt from the same sky whenever the sun moves
  const envScene = new THREE.Scene(), envMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false, uniforms: { ...pick('uCam', 'uSunDir', 'uSunCol', 'uLightDir', 'uAmbUp', 'uAmbHz', 'uAmbDn', 'uSky', 'uAir', 'uCloudFog', 'uNight', 'uTime') }, vertexShader: 'out vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: COMMON + 'in vec3 vD; out vec4 outC; void main(){ vec3 d=normalize(vD); vec3 s=skyLut(vec3(d.x,max(d.y,.01),d.z)); vec3 cl=(uSunCol*.30+uAmbUp*.6)/PI; float c=smoothstep(.35,.8,sin(d.x*5.+1.)*sin(d.z*4.+2.)*.5+.5)*smoothstep(.0,.25,d.y)*smoothstep(.9,.4,d.y); s=mix(s,cl,c*.55); vec3 g=(uSunCol*max(uLightDir.y,0.)*.7+uAmbUp)/PI*vec3(.105,.115,.07); outC=vec4(mix(g,s,smoothstep(-.05,.03,d.y)),1.); }' });
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), envMat)); const pm = new THREE.PMREMGenerator(renderer); let envT = null;
  const sun = new THREE.DirectionalLight(0xffffff, 1); scene.add(sun, sun.target); if (Q.shadow) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; sun.castShadow = true; sun.shadow.mapSize.set(Q.shadow, Q.shadow); const c = sun.shadow.camera; c.left = c.bottom = -8; c.right = c.top = 8; c.near = 1; c.far = 60; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; }
  time.onLight = () => { const r = pm.fromScene(envScene, 0, 0.1, 50); if (envT) envT.dispose(); envT = r; scene.environment = r.texture; };
  const world = { W, Q, map, real, town, sun, U, nrm: data.nrm, qname, art, renderer, scene, camera, time, terrain, sky, clouds, h, cov, jobs, ground: hAt, solid: (x, z) => Math.max(0, hAt(x, z)),
    cover(x, z) { const i = Math.floor((F(x) / WORLD + 0.5) * CV), j = Math.floor((F(z) / WORLD + 0.5) * CV); if (i < 0 || j < 0 || i >= CV || j >= CV) return [0, 0, 0]; const k = (j * CV + i) * 4; return [cov[k] / 255, cov[k + 1] / 255, cov[k + 2] / 255]; },
    water(x, z) { const i = Math.floor((F(x) + HALF) / C), j = Math.floor((F(z) + HALF) / C); if (i < 0 || j < 0 || i >= N || j >= N) return !real; if (!real && heightAt(h, x, z) < 0.25) return true; return data.nrm[(j * N + i) * 4 + 3] < 122; },
    normal(x, z) { const e = 6, a = this.solid(x + e, z) - this.solid(x - e, z), b = this.solid(x, z + e) - this.solid(x, z - e), l = Math.hypot(a, 2 * e, b); return [-a / l, (2 * e) / l, -b / l]; },
    // how much direct sun reaches a point in the air (mountain shadows, then clouds)
    sunAt(x, y, z) { const l = time.light, hz = Math.hypot(l[0], l[2]) || 1e-4; let v = 1; if (l[1] <= 0) return 0; for (let t = 60, i = 0; i < 26 && v > 0; i++, t *= 1.22) { const q = y + l[1] * t; if (q > 2350) break; const g = this.solid(x + l[0] * t, z + l[2] * t); v = Math.min(v, Math.max(0, 1 + (q - g) / (6 + t * 0.02))); } return v; },
    lightAt(p, dt) { const v = this.sunAt(p[0], p[1], p[2]) * (1 - Math.min(0.8, (this.inCloud || 0) * 2)); this.sv = this.sv === undefined ? v : this.sv + (v - this.sv) * Math.min(1, dt * 5); const c = time.sunCol || [3, 3, 3]; sun.color.setRGB(c[0], c[1], c[2]); sun.intensity = this.sv; sun.target.position.set(...p); sun.position.set(p[0] + time.light[0] * 30, p[1] + time.light[1] * 30, p[2] + time.light[2] * 30); scene.environmentIntensity = 0.92; },
    frame(dt, wind) { U.uTime.value += dt; U.uCam.value.copy(camera.position); camera.updateMatrixWorld(); sky.update(camera); terrain.update(camera); this.inCloud = clouds.update(camera, dt, wind); this.decals.update(camera, camera.position.y - this.solid(camera.position.x, camera.position.z)); renderer.toneMappingExposure = time.exposure; } };
  world.decals = createDecals(world, town, real); return world;
}
