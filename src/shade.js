// Shadows of buildings on the ground: every building is flattened along the sunlight into one texture around the camera.
import * as THREE from 'three';
import { clamp } from './core.js';
export function createShade(world) {
  const { renderer: R, Q } = world, [N, px] = Q.shade, E = N * px, scene = new THREE.Scene(), cam = new THREE.Camera(), list = [], uC = { value: new THREE.Vector4() }, uS = { value: new THREE.Vector2() }, st = { x: 1e9, z: 1e9, l: [0, 0, 0], u: new THREE.Vector4(0, 0, 1 / E, 0) }; scene.matrixWorldAutoUpdate = false;
  const rt = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false, stencilBuffer: false, format: THREE.RedFormat, type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: Q.aniso }), tu = world.terrain.uni; tu.uSh.value = rt.texture; tu.uShC.value = st.u; const fw = new THREE.Vector3(), old = new THREE.Color();
  return { st,
    // vert has to set "vec2 g" (place on the ground) and "float y" (height above it)
    material: (decl, body) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uC, uS }, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, toneMapped: false, vertexShader: `${decl} uniform vec4 uC; uniform vec2 uS; void main(){ ${body} g-=uS*max(y,0.); gl_Position=vec4((g-uC.xy)*uC.z*2.,0.,1.); }`, fragmentShader: 'precision highp float; out vec4 o; void main(){ o=vec4(1.); }' }),
    add(geo, mat, x, z, r) { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m); list.push({ m, x, z, r }); },
    update(camera, agl) {
      const l = world.time.light; st.u.w = l[1] > 0.05 ? clamp(2 - agl / (E * 0.7), 0, 1) : 0; if (!st.u.w) return; fw.set(0, 0, -1).applyQuaternion(camera.quaternion); const h = Math.hypot(fw.x, fw.z) || 1, k = 0.27 * E * Math.min(1, h * 1.3), g = px * 32, x = Math.round((camera.position.x + (fw.x / h) * k) / g) * g, z = Math.round((camera.position.z + (fw.z / h) * k) / g) * g;
      if (Math.max(Math.abs(x - st.x), Math.abs(z - st.z)) < E * 0.09 && l[0] * st.l[0] + l[1] * st.l[1] + l[2] * st.l[2] > 0.99997) return;
      st.x = x; st.z = z; st.l = l.slice(); st.u.x = x; st.u.y = z; uC.value.set(x, z, 1 / E, px); const q = 1 / Math.max(l[1], 0.16); uS.value.set(l[0] * q, l[2] * q); for (const o of list) o.m.visible = Math.abs(o.x - x) < E / 2 + o.r && Math.abs(o.z - z) < E / 2 + o.r;
      const a = R.getClearAlpha(), was = R.shadowMap.autoUpdate; R.getClearColor(old); R.shadowMap.autoUpdate = false; R.setRenderTarget(rt); R.setClearColor(0, 0); R.clear(true, false, false); R.render(scene, cam); R.setRenderTarget(null); R.setClearColor(old, a); R.shadowMap.autoUpdate = was;
    } };
}
