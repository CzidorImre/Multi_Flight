import * as THREE from 'three';
import { U, COMMON, pick, texFrom } from './gfx.js';
import { rng, WORLD } from './core.js';
export function createSky(scene, art) {
  const g = new THREE.PlaneGeometry(2, 2), cir = texFrom(art.cirrus, { srgb: false, repeat: true });
  const uni = { ...pick('uCam', 'uSunDir', 'uSunCol', 'uLightDir', 'uAmbUp', 'uAmbHz', 'uAmbDn', 'uSky', 'uAir', 'uCloudFog', 'uNight', 'uTime'), uInv: { value: new THREE.Matrix4() }, uCir: { value: cir }, uCirrus: { value: 0.75 }, uSunDisc: { value: 1 } };
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: uni, depthWrite: false, depthFunc: THREE.LessEqualDepth,
    vertexShader: 'uniform mat4 uInv; out vec3 vD; void main(){ vec4 a=uInv*vec4(position.xy,1.,1.); vD=a.xyz/a.w-cameraPosition; gl_Position=vec4(position.xy,1.,1.); }',
    fragmentShader: COMMON + /* glsl */ `in vec3 vD; out vec4 outC; uniform sampler2D uCir; uniform float uCirrus,uSunDisc;
      float h3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      void main(){ vec3 d=normalize(vD); vec3 c=skyLut(vec3(d.x,max(d.y,-.002),d.z)); float cs=dot(d,uSunDir);
        if(d.y>.012&&uCirrus>.01){ vec2 q=d.xz/(d.y+.10); vec2 p=q*.17+uTime*.00035+uCam.xz*7e-6; float a=texture(uCir,p).r*.75+texture(uCir,p.yx*2.3+.37).r*.35; a=smoothstep(.16,.95,a)*uCirrus*smoothstep(.012,.16,d.y); vec3 l=(uSunCol*(.13+.9*pow(max(cs,0.),6.)*.35)+uAmbUp*.45)/PI*1.5; c=mix(c,l,a*.8); }
        float st=smoothstep(.99983,.99991,cs); c+=uSunCol*uSunDisc*(st*34.+pow(max(cs,0.),900.)*1.6+pow(max(cs,0.),70.)*.10)*step(-.004,d.y);
        if(uNight>.02){ vec3 p=d*230.; vec3 i=floor(p); float h=h3(i); vec3 f=fract(p)-.5; float s=step(.9965,h)*smoothstep(.34,.02,length(f)); c+=vec3(.75,.85,1.)*s*uNight*.055*(.4+fract(h*913.))*smoothstep(0.,.2,d.y); float md=dot(d,uLightDir); c+=vec3(.95,.97,1.)*uNight*(smoothstep(.99993,.99996,md)*.35+pow(max(md,0.),900.)*.012); }
        c=mix(c,(uSunCol*.16+uAmbUp*.55)/PI*1.6,clamp(uCloudFog*300.,0.,1.));
        outC=vec4(c,1.); outC.rgb=toneMapping(outC.rgb); outC=linearToOutputTexel(outC); }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; scene.add(mesh);
  return { mesh, uni, update(cam) { uni.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); } };
}

// Photo-sprite cumulus: every cloud is a cluster of depth-sorted billboards, lit per pixel by the current sun.
export function createClouds(scene, art, quality) {
  const SP = 26000, r = rng(77), clouds = [], MAX = quality.clouds * 5;
  const place = (n, w0, w1, types, yb) => { for (let i = 0, t = 0; i < n && t < n * 40; t++) { const x = r() * SP, z = r() * SP, w = w0 + (w1 - w0) * r() ** 1.6; if (clouds.some((c) => { let dx = Math.abs(c.x - x), dz = Math.abs(c.z - z); dx = Math.min(dx, SP - dx); dz = Math.min(dz, SP - dz); return Math.hypot(dx, dz) < (c.w + w) * 0.52; })) continue; clouds.push({ x, z, w, y: yb + (r() - 0.5) * 160, types, parts: [] }); i++; } };
  place(Math.round(quality.clouds * 0.16), 2600, 3900, [6, 7, 8], 1480); place(Math.round(quality.clouds * 0.62), 900, 2300, [0, 1, 2, 3, 4, 5], 1500); place(Math.round(quality.clouds * 0.22), 1400, 2800, [9, 10, 11], 2650);
  for (const c of clouds) {
    const pickT = () => c.types[Math.floor(r() * c.types.length)], flat = c.types[0] === 9, tall = c.types[0] === 6, H = 340 / 512; c.h = c.w * H;
    c.parts.push([0, 0, 0, c.w, pickT(), r() < 0.5]); const k = flat ? 2 : tall ? 4 : 3;
    for (let i = 0; i < k; i++) { const a = (i / k) * 6.28 + r() * 1.2, d = c.w * (0.20 + 0.16 * r()), s = c.w * (0.46 + 0.26 * r()), y = -(c.w - s) * H * 0.36; c.parts.push([Math.cos(a) * d, y, Math.sin(a) * d, s, tall && i > 1 ? Math.floor(r() * 6) : pickT(), r() < 0.5]); }
  }
  // tileable coverage map, used for the moving cloud shadows
  const R = 256, map = new Float32Array(R * R); for (const c of clouds) { const rr = c.w * 0.46, k = Math.ceil((rr / SP) * R) + 1, ci = (c.x / SP) * R, cj = (c.z / SP) * R, st = c.types[0] === 9 ? 0.6 : 1; for (let b = -k; b <= k; b++) for (let a = -k; a <= k; a++) { const i = Math.floor(ci) + a, j = Math.floor(cj) + b, d = (Math.hypot(i + 0.5 - ci, j + 0.5 - cj) / R) * SP / rr, o = (((j % R) + R) % R) * R + (((i % R) + R) % R); map[o] = Math.max(map[o], st * Math.min(1, Math.max(0, 1 - d) * 2.4)); } }
  const u8 = new Uint8Array(R * R); for (let i = 0; i < R * R; i++) u8[i] = map[i] * 255; const cm = new THREE.DataTexture(u8, R, R, THREE.RedFormat); cm.wrapS = cm.wrapT = THREE.RepeatWrapping; cm.minFilter = cm.magFilter = THREE.LinearFilter; cm.needsUpdate = true; U.uCloudMap.value = cm; U.uCloudOff.value.z = 1 / SP;
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aA', A); g.setAttribute('aB', B); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  const uni = { ...pick('uCam', 'uSunDir', 'uSunCol', 'uLightDir', 'uAmbUp', 'uAmbHz', 'uAmbDn', 'uSky', 'uAir', 'uCloudFog', 'uNight', 'uTime', 'uH', 'uWorld', 'uCloudBase'), uTex: { value: texFrom(art.clouds, { srgb: false, aniso: 2 }) } };
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: uni, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `in vec4 aA,aB; out vec2 vU; out vec3 vW,vN; out float vF; flat out vec4 vI; uniform vec3 uCam;
      void main(){ vec3 c=aA.xyz; vec3 f=normalize(uCam-c); vec3 up=abs(f.y)>.96?vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]):vec3(0.,1.,0.); vec3 r=normalize(cross(up,f)); up=normalize(cross(f,r)); up=normalize(mix(up,vec3(0.,1.,0.),.35)); vec2 q=position.xy; float flip=aB.y>.5?-1.:1.; vec3 p=c+r*q.x*aA.w+up*(q.y+.08)*aA.w*${(340 / 512).toFixed(5)};
        float t=aB.x; vU=(vec2(mod(t,4.),floor(t/4.))*vec2(512.,341.33)+vec2((q.x*flip+.5)*508.+2.,(.5-q.y)*336.+2.))/vec2(2048.,1024.); vW=p; vN=normalize(r*q.x*1.7+up*q.y*1.9+f*.75); vI=vec4(aB.z,aB.w,aA.w,c.y); float d=distance(uCam,c); vF=smoothstep(aA.w*.10,aA.w*.42,d)*aB.z; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: COMMON + /* glsl */ `in vec2 vU; in vec3 vW,vN; in float vF; flat in vec4 vI; out vec4 outC; uniform sampler2D uTex,uH; uniform float uWorld,uCloudBase;
      void main(){ vec4 t=texture(uTex,vU); float a=t.a*vF; if(a<.012) discard; vec2 uv=clamp(vW.xz/uWorld+.5,0.,.9995); float h=texelFetch(uH,ivec2(uv*2048.),0).r; a*=smoothstep(-20.,190.,vW.y-max(h,0.)); a*=smoothstep(4.,60.,distance(vW,uCam)); if(a<.012) discard;
        vec3 v=normalize(vW-uCam); float s=clamp((t.r-.26)/.62,0.,1.); vec3 n=normalize(vN); float nl=dot(n,uLightDir)*.5+.5; float top=smoothstep(-.34,.40,(vW.y-vI.w)/(vI.z*.66)); float cs=max(dot(v,uLightDir),0.);
        float lit=mix(.10,1.,nl*nl)*(.28+.95*s)*(.55+.45*top); vec3 c=(uSunCol*lit*1.05+uAmbUp*(.42+.75*s*(.5+.5*top))+uAmbHz*.35+uAmbDn*.5*(1.-top))/PI*.98; c+=uSunCol/PI*pow(cs,7.)*(1.-t.a*.75)*1.1; c+=uSunCol/PI*pow(cs,40.)*(1.-t.a)*2.2;
        outC=vec4(air(c,vW),a); outC.rgb=toneMapping(outC.rgb); outC=linearToOutputTexel(outC); }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 10; scene.add(mesh);
  const list = [], off = { x: 0, z: 0 };
  return { mesh, clouds, off, amount: 1,
    update(cam, dt, wind) {
      off.x = (off.x + wind[0] * dt + SP) % SP; off.z = (off.z + wind[2] * dt + SP) % SP; U.uCloudOff.value.x = off.x; U.uCloudOff.value.y = off.z; let n = 0, inside = 0; const c = cam.position, amt = this.amount;
      for (let i = 0; i < clouds.length; i++) { const q = clouds[i]; if ((i * 0.618) % 1 > amt) continue; let dx = (q.x + off.x - c.x) % SP, dz = (q.z + off.z - c.z) % SP; if (dx > SP / 2) dx -= SP; if (dx < -SP / 2) dx += SP; if (dz > SP / 2) dz -= SP; if (dz < -SP / 2) dz += SP; const dist = Math.hypot(dx, dz), fade = 1 - Math.min(1, Math.max(0, (dist - SP * 0.40) / (SP * 0.095))); if (fade <= 0) continue;
        const ex = dx / (q.w * 0.40), ez = dz / (q.w * 0.40), ey = (q.y - c.y) / (q.h * 0.40), e = ex * ex + ey * ey + ez * ez; if (e < 1) inside = Math.max(inside, 1 - e);
        for (const p of q.parts) { if (n >= MAX) break; const e2 = list[n] || (list[n] = {}); e2.x = c.x + dx + p[0]; e2.y = q.y + p[1]; e2.z = c.z + dz + p[2]; e2.w = p[3]; e2.t = p[4]; e2.f = p[5] ? 1 : 0; e2.a = fade; e2.d = (e2.x - c.x) ** 2 + (e2.y - c.y) ** 2 + (e2.z - c.z) ** 2; n++; } }
      const v = list.slice(0, n).sort((a, b) => b.d - a.d); for (let i = 0; i < n; i++) { const e = v[i], o = i * 4; A.array[o] = e.x; A.array[o + 1] = e.y; A.array[o + 2] = e.z; A.array[o + 3] = e.w; B.array[o] = e.t; B.array[o + 1] = e.f; B.array[o + 2] = e.a; B.array[o + 3] = 0; } A.needsUpdate = B.needsUpdate = true; g.instanceCount = n;
      const tgt = Math.min(1, inside * 2.2) * 0.012; U.uCloudFog.value += (tgt - U.uCloudFog.value) * Math.min(1, dt * 2.5); return inside;
    } };
}
