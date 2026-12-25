// Photo trees around the camera, streamed in 512 m chunks.
import * as THREE from 'three';
import { U, COMMON, LIGHT, pick, texFrom } from './gfx.js';
import { N, C, HALF, rng, fold } from './core.js';
const CH = 512, ASP = [0.562, 0.586, 0.978, 0.55], HT = [[15, 27], [14, 23], [10, 17], [11, 18]];
export function createTrees(world, avoid) {
  const { scene, Q, art, real } = world, R = Q.trees, group = new THREE.Group(); scene.add(group);
  const F = real ? fold : (v) => v, base = { p: new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3), i: [0, 1, 2, 0, 2, 3] };
  const uni = { ...pick('uCam', 'uSunDir', 'uSunCol', 'uLightDir', 'uAmbUp', 'uAmbHz', 'uAmbDn', 'uSky', 'uAir', 'uCloudFog', 'uNight', 'uTime', 'uShadow', 'uCloudMap', 'uCloudOff', 'uCloudBase', 'uWorld'), uTex: { value: texFrom(art.trees, { aniso: 2 }) }, uR: { value: R } };
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: uni, side: THREE.DoubleSide,
    vertexShader: COMMON + LIGHT + /* glsl */ `in vec4 aT; out vec2 vU; out vec3 vW; flat out vec4 vS; uniform float uR;
      void main(){ vec3 b=(modelMatrix*vec4(aT.xyz,1.)).xyz; float t=floor(aT.w), f=fract(aT.w); vec2 a=t<.5?vec2(${ASP[0]},15.):t<1.5?vec2(${ASP[1]},14.):t<2.5?vec2(${ASP[2]},10.):vec2(${ASP[3]},11.); float h=a.y*(1.+f*.75); vec3 e=uCam-b; float d=length(e); float k=smoothstep(uR,uR*.80,d); h*=k; vec3 r=normalize(vec3(e.z,0.,-e.x)+1e-5); vec3 up=normalize(vec3(0.,1.,0.)+normalize(vec3(-e.x,0.,-e.z)+1e-5)*clamp(e.y/d,0.,1.)*.85); float fl=fract(f*37.)>.5?-1.:1.;
        vec3 p=b+r*position.x*h*a.x+up*(position.y*h-.35); vU=vec2((t+.5+position.x*fl*.985)/4.,1.-position.y*.985-.008); vW=p; vS=vec4(sunVis(b+vec3(0.,h*.6,0.)),f,t,k); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: COMMON + LIGHT + /* glsl */ `in vec2 vU; in vec3 vW; flat in vec4 vS; out vec4 outC; uniform sampler2D uTex;
      void main(){ vec4 t=texture(uTex,vU); if(t.a<.42) discard; vec3 v=normalize(vW-uCam); float y=1.-vU.y; float wrap=.42+.58*max(dot(normalize(vec3(-v.x,.75,-v.z)),uLightDir),0.); float back=pow(max(dot(v,uLightDir),0.),4.)*.45; vec3 al=t.rgb*mix(vec3(.40,.52,.36),vec3(.66,.74,.46),vS.y); float ao=.42+.58*smoothstep(0.,.75,y);
        vec3 c=al/PI*(uSunCol*vS.x*(wrap+back)*(.55+.45*ao)+(uAmbUp*.75+uAmbHz*.4)*ao); outC=vec4(air(c,vW),1.); outC.rgb=toneMapping(outC.rgb); outC=linearToOutputTexel(outC); }` });
  const live = new Map(), queue = [], single = new Map(), S1 = world.town.trees; const nrm = world.nrm; for (let i = 0; i + 1 < S1.length; i += 2) { const k = Math.floor(S1[i] / CH) + ',' + Math.floor(S1[i + 1] / CH); (single.get(k) || single.set(k, []).get(k)).push([S1[i], S1[i + 1]]); }
  function make(ci, cj) {
    const r = rng((ci * 73856093) ^ (cj * 19349663)), step = 15 / Math.sqrt(Q.treeDen), n = Math.floor(CH / step), out = [], ox = ci * CH, oz = cj * CH;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = r(), b = r(), c = r(), e = r(), x = ox + (i + 0.1 + a * 0.8) * step, z = oz + (j + 0.1 + b * 0.8) * step, cv = world.cover(x, z), open = cv[1] > 0.4 ? (real ? 0.004 : 0.010) : cv[2] > 0.25 ? (real ? 0.34 : 0.05) : real ? 0.045 : 0.016;
      if (c > Math.max(cv[0] > 0.30 ? (cv[0] - 0.22) * 1.5 : 0, open)) continue; const y = world.ground(x, z); if (y < 1.6 || y > 1180 || world.water(x, z)) continue; const k = (Math.floor((F(z) + HALF) / C) * N + Math.floor((F(x) + HALF) / C)) * 4; if (nrm[k + 3] < 133) continue; if (avoid(x, z)) continue;
      const con = real ? (cv[0] > 0.6 && Math.sin(x * 0.0037 + 1.3) * Math.cos(z * 0.0031 + 0.4) + Math.sin(x * 0.0013) * 0.4 > 0.86 ? 0.8 : 0.03) : Math.min(0.96, Math.max(0.12, (y - 60) / 520 + Math.sin(x * 0.0021 + 1) * Math.cos(z * 0.0017) * 0.42 + 0.12)), t = e < con ? (e < con * 0.66 ? 0 : 1) : (e - con) / (1 - con) < (real ? 0.88 : 0.55) ? 2 : 3; out.push(x - ox, y, z - oz, t + 0.04 + 0.92 * ((a * 7919) % 1));
    }
    for (const [x, z] of single.get(ci + ',' + cj) || []) { const y = world.ground(x, z); out.push(x - ox, y, z - oz, 2 + 0.05 + 0.6 * r()); } // trees that stand on their own on the real map
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', base.p); g.setIndex(base.i); g.setAttribute('aT', new THREE.InstancedBufferAttribute(new Float32Array(out), 4)); g.instanceCount = out.length / 4; let lo = 1e9, hi = -1e9; for (let i = 1; i < out.length; i += 4) { lo = Math.min(lo, out[i]); hi = Math.max(hi, out[i]); } if (!out.length) lo = hi = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(CH / 2, (lo + hi) / 2, CH / 2), Math.hypot(CH * 0.71, (hi - lo) / 2 + 30));
    const m = new THREE.Mesh(g, mat); m.position.set(ox, 0, oz); m.updateMatrix(); m.updateMatrixWorld(); m.matrixAutoUpdate = false; m.visible = out.length > 0; group.add(m); return m;
  }
  return { group, get count() { let n = 0; for (const m of live.values()) n += m.geometry.instanceCount; return n; },
    update(cam, budget = 1) {
      const c = cam.position, agl = c.y - world.solid(c.x, c.z); group.visible = agl < R * 1.05; if (!group.visible) return; const k = Math.ceil(R / CH), ci = Math.floor(c.x / CH), cj = Math.floor(c.z / CH); queue.length = 0;
      for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) { const x = (ci + i + 0.5) * CH - c.x, z = (cj + j + 0.5) * CH - c.z, d = Math.hypot(x, z); if (d > R + CH * 0.72) continue; const key = ci + i + ',' + (cj + j); if (!live.has(key)) queue.push([d, ci + i, cj + j, key]); }
      queue.sort((a, b) => a[0] - b[0]); for (let q = 0; q < Math.min(budget, queue.length); q++) live.set(queue[q][3], make(queue[q][1], queue[q][2]));
      for (const [key, m] of live) { const x = m.position.x + CH / 2 - c.x, z = m.position.z + CH / 2 - c.z; if (Math.hypot(x, z) > R + CH * 1.6) { group.remove(m); m.geometry.dispose(); live.delete(key); } }
      return queue.length;
    } };
}
