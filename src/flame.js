// The afterburner: a small volume of burning gas behind the nozzle, computed for every pixel it covers.
// The jet leaves faster than sound, so it pinches itself together again and again. Every pinch burns bright (the shock
// diamonds), in between it is a dim blue to orange tube, and the end tears apart into flickering shreds.
import * as THREE from 'three';
const VERT = 'out vec3 vP; out vec3 vC; void main(){ vP=position; vC=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const NOISE = `
float h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 e=vec2(0.,1.);
  return mix(mix(mix(h3(i),h3(i+e.yxx),f.x),mix(h3(i+e.xyx),h3(i+e.yyx),f.x),f.y),mix(mix(h3(i+e.xxy),h3(i+e.yxy),f.x),mix(h3(i+e.xyy),h3(i+e.yyy),f.x),f.y),f.z); }`;
// lengths are in nozzle radii, z runs away from the nozzle
const FRAG = (steps) => `precision highp float; precision highp int; uniform float uT,uK,uSeed; in vec3 vP; in vec3 vC; out vec4 outC; ${NOISE}
vec4 gas(vec3 p){
  float z=p.z, L=mix(5.5,14.,uK), t=z/L; if(t>1.||z<-1.2) return vec4(0.);
  float T=uT+uSeed, puff=n3(vec3(3.7,z*.5-T*17.,T*3.));                                     // surges that run down the flame
  vec2 sway=(vec2(n3(vec3(z*.42-T*13.,1.3,T)),n3(vec3(7.1,z*.42-T*13.,T)))-.5)*.55*t*t*3.; // the far end whips about
  float r=length(p.xy-sway), cell=2.25*(1.-.12*t)*mix(.8,1.,uK), ph=(z-.15)/cell, f=fract(ph), id=floor(ph);
  float edge=(.80+.07*cos(6.2832*f))*(1.-.42*t)*(.96+.08*puff);                            // the tube breathes with the shocks
  float nz=n3(vec3(p.xy*3.1,z*1.25-T*31.))*.62+n3(vec3(p.xy*7.3,z*3.1-T*47.))*.38;         // turbulence rushing past
  float torn=smoothstep(0.,.55,nz+.62-t*1.15), q=r/max(edge,.05);
  float skin=exp(-pow((q-.86)/.17,2.)), fill=smoothstep(1.02,.25,q);
  float fade=pow(max(1.-t,0.),1.35), wake=exp(-id*.38);                                    // every diamond is weaker than the one before
  float d=abs(f-.5)*2., cone=smoothstep(.24,.0,abs(r-edge*(.06+.80*d)))*(1.-d*.8);         // oblique shocks, seen as two cones tip to tip
  float dd=abs(f-.5)/.21+r/(edge*.50), disc=exp(-dd*dd*2.1)*step(-.02,ph);                  // where they meet the gas burns brightest: a diamond
  float hot=(disc*2.3+cone*.24)*wake*step(-.05,ph)*(.72+.56*nz);
  vec3 c=vec3(.16,.26,1.)*skin*.10*(1.-.75*t)*(.5+nz)*step(0.,z);                          // blue where fresh air gets in
  c+=vec3(1.,.30,.07)*fill*(.14+1.05*nz*nz)*mix(.75,1.1,t)*fade*.95;                       // the body, orange and uneven
  c+=vec3(1.,.52,.20)*hot*1.05; c+=vec3(1.,.82,.52)*disc*disc*wake*.9;                     // the diamonds, almost white in the middle
  c+=vec3(1.,.44,.14)*smoothstep(.7,-1.,z)*fill*.75;                                       // glowing inside the pipe
  return vec4(c*torn*mix(fade,1.,.25),fill*.16*torn*fade)*smoothstep(0.,.25,uK);
}
void main(){
  vec3 ro=vC, rd=normalize(vP-vC); float R=1.45, a=dot(rd.xy,rd.xy), b=dot(ro.xy,rd.xy), c=dot(ro.xy,ro.xy)-R*R, D=b*b-a*c; if(D<0.) discard;
  float s=sqrt(D), t0=max((-b-s)/max(a,1e-5),0.), t1=(-b+s)/max(a,1e-5), z0=(-1.2-ro.z)/rd.z, z1=(14.2-ro.z)/rd.z; t0=max(t0,min(z0,z1)); t1=min(t1,max(z0,z1));
  float te=-ro.z/rd.z; vec3 pe=ro+rd*te; if(ro.z<0.) t0=max(t0,te); else if(rd.z<0.&&length(pe.xy)>.96) t1=min(t1,te); if(t1<=t0) discard; // into the pipe only through its opening
 
  float dt=(t1-t0)/float(${steps}), t=t0+dt*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uT*7.13); vec3 col=vec3(0.); float al=0.; dt=min(dt,1.2);
  for(int i=0;i<${steps};i++){ vec4 g=gas(ro+rd*t); col+=g.rgb*dt*(1.-al); al+=(1.-al)*min(g.a*dt,1.); t+=dt; }
  if(max(col.r,max(col.g,col.b))<.003) discard;
  outC=vec4(col*mix(.85,1.25,uK)*pow(max(toneMappingExposure,.05),-.45),al); // a camera that opens up at dusk must not burn it out
  outC.rgb=toneMapping(outC.rgb); outC=linearToOutputTexel(outC); }`;
// hot air bends the light behind it. Needs a copy of the picture so far, so only strong machines get it
const HAZE = `precision highp float; uniform sampler2D uS; uniform vec2 uR; uniform float uT,uK; in vec3 vP; in vec3 vC; out vec4 outC; ${NOISE}
void main(){ vec3 rd=normalize(vP-vC); float a=dot(rd.xy,rd.xy), k=-dot(vC.xy,rd.xy)/max(a,1e-5); vec3 p=vC+rd*k; float r=length(p.xy)/(1.1+p.z*.055), t=p.z/34.; if(t<0.||t>1.||k<0.) discard;
  float m=smoothstep(1.,.2,r)*smoothstep(1.,.3,t)*smoothstep(0.,.03,t)*uK; vec2 o=vec2(n3(vec3(p.xy*1.7,p.z*.9-uT*24.)),n3(vec3(p.yx*1.7+9.,p.z*.9-uT*24.)))-.5; vec2 u=gl_FragCoord.xy/uR;
  outC=vec4(texture(uS,u+o*m*.016).rgb,smoothstep(0.,.12,m)); }`;

let T0 = 0; export const flameClock = (t) => { T0 = t % 600; };
const seeds = () => Math.random() * 50, box = (r, z0, z1) => { const g = new THREE.CylinderGeometry(r, r, z1 - z0, 14, 1); g.rotateX(Math.PI / 2); g.translate(0, 0, (z0 + z1) / 2); return g; };
// what a flame needs before it is drawn. Copies of a plane share the material, so every one sets its own numbers
export function lightUp(o) { o.onBeforeRender = (renderer, scene, cam, geo, m) => { const u = m.uniforms; u.uT.value = T0; u.uK.value = o.userData.k ?? 1; if (u.uSeed) u.uSeed.value = o.userData.seed ?? 0; if (u.uS) { const s = renderer.getDrawingBufferSize(u.uR.value); let t = u.uS.value; if (!t || t.image.width !== s.x || t.image.height !== s.y) { if (t) t.dispose(); t = u.uS.value = new THREE.FramebufferTexture(s.x, s.y); t.minFilter = t.magFilter = THREE.LinearFilter; } renderer.copyFramebufferToTexture(t); } m.uniformsNeedUpdate = true; }; }
// r: radius of the nozzle in metres. Comes back as a group called flame, set(k) with k from 0 (out) to 1 (full)
export function createFlame(r, { lite = false, haze = false, steps = 30 } = {}) {
  const g = new THREE.Group(); g.name = 'flame'; g.scale.setScalar(r); g.visible = false;
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG(lite ? 12 : steps), uniforms: { uT: { value: 0 }, uK: { value: 0 }, uSeed: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
  const f = new THREE.Mesh(box(1.5, -1.2, 14.2), m); f.renderOrder = 9; f.name = 'fire'; f.frustumCulled = false; f.userData.seed = seeds(); lightUp(f);
  if (haze) { const h = new THREE.Mesh(box(3.1, 0, 34), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: HAZE, uniforms: { uT: { value: 0 }, uK: { value: 0 }, uS: { value: null }, uR: { value: new THREE.Vector2(1, 1) } }, transparent: true, depthWrite: false, toneMapped: false })); h.renderOrder = 8.5; h.name = 'haze'; h.frustumCulled = false; lightUp(h); g.add(h); }
  g.add(f); return g;
}
export function setFlame(g, k) { g.visible = k > 0.02; for (const c of g.children) c.userData.k = k; }
// the reaction of the nozzle: how far it opens (0 dry, 1 full afterburner), and a flicker for everything the fire lights up
export const flicker = (t) => 0.86 + 0.09 * Math.sin(t * 61.7) + 0.05 * Math.sin(t * 143.1 + 1.3) + 0.04 * Math.sin(t * 27.9);
