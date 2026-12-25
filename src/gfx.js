// Shared light + air. Every material pulls the same uniforms so ground, water, trees, houses and sky always agree.
import * as THREE from 'three';
import { LW, LH } from './atmo.js';
import { WORLD } from './core.js';
const V = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) });
export const U = {
  uCam: V(), uSunDir: V(0, 1, 0), uSunCol: V(3, 3, 3), uLightDir: V(0, 1, 0), uAmbUp: V(0.4, 0.5, 0.8), uAmbHz: V(0.3, 0.4, 0.5), uAmbDn: V(0.1, 0.1, 0.1),
  uSky: { value: null }, uAir: { value: new THREE.Vector4(1, 1, 8000, 1250) }, uCloudFog: { value: 0 }, uTime: { value: 0 }, uNight: { value: 0 }, uShadow: { value: null }, uCloudMap: { value: null },
  uCloudOff: { value: new THREE.Vector4(0, 0, 1 / 26000, 0.6) }, uCloudBase: { value: 1500 }, uNrm: { value: null }, uH: { value: null }, uWorld: { value: WORLD }, uWet: { value: 0 },
};
export const pick = (...k) => Object.fromEntries(k.map((n) => [n, U[n]]));
export const COMMON = /* glsl */ `
precision highp float; precision highp sampler2D;
uniform vec3 uCam,uSunDir,uSunCol,uLightDir,uAmbUp,uAmbHz,uAmbDn; uniform sampler2D uSky; uniform vec4 uAir; uniform float uCloudFog,uNight,uTime;
const float PI=3.14159265;
vec3 skyLut(vec3 d){ float el=asin(clamp(d.y,-1.,1.)); float v=.5+.5*sign(el)*sqrt(abs(el)/(PI*.5)); vec2 h=normalize(d.xz+vec2(1e-6,0.)); vec2 s=normalize(uSunDir.xz+vec2(1e-6,0.)); float u=acos(clamp(dot(h,s),-1.,1.))/PI; return texture(uSky,vec2((u*${LW - 1}.+.5)/${LW}.,v)).rgb+vec3(.0016,.0026,.0052)*uNight*(1.4-max(d.y,0.)); }
float airLen(float y0,float dy,float L,float H){ float t=dy/H; float f=abs(t)<1e-3?1.-t*.5:(1.-exp(-t))/t; return exp(-max(y0,0.)/H)*f*L; }
vec3 airT(vec3 p,out vec3 v,out float L){ vec3 d=p-uCam; L=length(d); v=d/max(L,1e-3); float r=airLen(uCam.y,d.y,L,uAir.z),m=airLen(uCam.y,d.y,L,uAir.w); return exp(-(vec3(5.8,13.5,33.1)*1e-6*uAir.x*r+4.4e-6*uAir.y*m)-uCloudFog*L); }
vec3 air(vec3 c,vec3 p){ vec3 v; float L; vec3 T=airT(p,v,L); vec3 s=skyLut(normalize(vec3(v.x,max(v.y,0.)*.9+.018,v.z))); s=mix(s,(uSunCol*.16+uAmbUp*.55)/PI*1.6,clamp(uCloudFog*600.,0.,1.)); return c*T+s*(1.-T); }
`;
export const LIGHT = /* glsl */ `
uniform sampler2D uShadow,uCloudMap; uniform vec4 uCloudOff; uniform float uCloudBase,uWorld;
float cloudShade(vec3 p){ vec2 q=p.xz+uLightDir.xz/max(uLightDir.y,.12)*max(uCloudBase-p.y,0.); float d=texture(uCloudMap,(q-uCloudOff.xy)*uCloudOff.z).r; return p.y>uCloudBase?1.:1.-d*uCloudOff.w; }
float sunVis(vec3 p){ vec2 uv=p.xz/uWorld+.5; float t=texture(uShadow,uv).r; if(any(greaterThan(abs(uv-.5),vec2(.499)))) t=1.; return t*cloudShade(p); }
vec3 amb(vec3 n){ float u=n.y*.5+.5; return mix(mix(uAmbDn,uAmbHz,smoothstep(0.,.55,u)),uAmbUp,smoothstep(.35,1.,u)); }
`;
export const OUT = `#include <tonemapping_fragment>\n#include <colorspace_fragment>`;
export function skyTexture() { const t = new THREE.DataTexture(new Uint16Array(LW * LH * 4), LW, LH, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; }
const fbuf = new Float32Array(1), ibuf = new Uint32Array(fbuf.buffer);
export function toHalf(v) { fbuf[0] = v; const x = ibuf[0], e = (x >> 23) & 0xff, m = x & 0x7fffff; if (e < 103) return 0; if (e < 113) return (m | 0x800000) >> (126 - e); if (e > 142) return 0x7bff; return ((e - 112) << 10) | (m >> 13); }
export function b64(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
export async function bitmap(bytes, type = 'image/webp') { const bl = new Blob([bytes], { type }); try { return await createImageBitmap(bl, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { return await createImageBitmap(bl); } }
export function texFrom(bm, { srgb = true, repeat = false, aniso = 4, mips = true } = {}) { const t = new THREE.Texture(bm); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = aniso; t.generateMipmaps = mips; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.premultiplyAlpha = false; t.needsUpdate = true; return t; }
export function pixels(bm, w = bm.width, h = bm.height, sx = 0, sy = 0) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bm, -sx, -sy); return x.getImageData(0, 0, w, h).data; }
