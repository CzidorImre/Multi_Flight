// Roads, rails, streams, pitches and car parks. They are drawn from straight above into a few square textures around the
// camera, each one coarser and wider than the one before, and the terrain shader lays those over the ground.
import * as THREE from 'three';
import { TILE, NT } from './lines.js';
import { HALF, clamp } from './core.js';
const VERT = /* glsl */ `precision highp float; uniform vec4 uC; vec4 put(vec2 p){ return vec4((p-uC.xy)*uC.z*2.,0.,1.); }`; // uC: centre x z, 1/extent, metres per pixel
const HEAD = /* glsl */ `precision highp float; precision highp sampler2DArray; precision highp sampler2D; uniform sampler2DArray uDet; uniform sampler2D uCover; uniform vec4 uC; uniform vec2 uW; out vec4 o;
  float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  vec3 tx(float l,vec2 p){ return texture(uDet,vec3(p,l)).rgb*2.857; }
  float cov(float d,float h){ float q=uC.w*.5; return clamp((min(d+q,h)-max(d-q,-h))/uC.w,0.,1.); }           // how much of a pixel at d lies inside -h..h
  float bar(float d,float c,float h){ return cov(d-c,h); }
  float dash(float s,float on,float all){ float f=mod(s,all), q=max(uC.w*.5,.01); return mix(clamp((min(f+q,on)-max(f-q,0.))/(2.*q),0.,1.),on/all,smoothstep(all*.35,all*.8,uC.w)); }
  void fin(vec3 c,float a){ a=clamp(a,0.,1.); o=vec4(sqrt(max(c,0.))*a,a); }`;
export function createDecals(world, data, real) {
  const { renderer, Q } = world, scene = new THREE.Scene(), cam = new THREE.Camera(), uC = { value: new THREE.Vector4() }, det = world.terrain.uni.uDet, cover = world.terrain.uni.uCover, uW = { value: new THREE.Vector2(HALF * 2, 1) }; scene.matrixWorldAutoUpdate = false;
  const base = { depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, side: THREE.DoubleSide, glslVersion: THREE.GLSL3, toneMapped: false };
  // ---- strips
  const strip = new THREE.ShaderMaterial({ ...base, uniforms: { uC, uDet: det, uCover: cover, uW },
    vertexShader: VERT + /* glsl */ `in vec4 aA,aB,aL; out float vD,vS; out vec2 vP; flat out vec3 vK; void main(){ float t=position.x, k=mod(aL.x,16.), f=floor(aL.x/16.); float ex=k<.5?1.5:k<2.5?1.:k<3.5?2.3:k>6.5&&k<7.5?1.2:k>8.5?1.:.5; float h=aL.y*.5+ex+uC.w; vec2 dir=normalize(aA.zw-aA.xy+1e-5); vec2 p=mix(aA.xy,aA.zw,t)+mix(aB.xy,aB.zw,t)*position.y*h+dir*(t*2.-1.)*min(.3,uC.w); vD=position.y*h; vS=mix(aL.z,aL.w,t); vP=p; vK=vec3(k,aL.y,f); gl_Position=put(p); }`,
    fragmentShader: HEAD + /* glsl */ `in float vD,vS; in vec2 vP; flat in vec3 vK;
      void main(){ float k=vK.x,w=vK.y,h=w*.5,d=vD,a=cov(d,h); vec3 c; vec3 n1=tx(6.,vP/9.), n2=tx(6.,vP/53.); float rough=.62+.38*n2.g; vec3 cv=texture(uCover,vP/uW.x+.5).rgb; float wood=smoothstep(.3,.7,cv.r);
        if(k<3.5){ // asphalt with markings
          float age=h2(floor(vP/700.))*.25; c=mix(vec3(.082,.080,.079),vec3(.135,.130,.123),k<.5?.15:clamp(k*.3+age,0.,1.))*n1*rough; c*=1.-.14*(bar(d,h*.5-.7,.35)+bar(d,h*.5+.7,.35)+bar(d,-h*.5-.7,.35)+bar(d,-h*.5+.7,.35))*step(4.5,w); float m=0.;
          if(k<.5){ m=max(bar(d,-h+.8,.09),bar(d,h-3.,.09)); m=max(m,bar(d,-h+4.55,.07)*dash(vS,6.,18.)); }
          else if(k<1.5&&w>6.){ m=max(bar(d,h-.35,.07),bar(d,-h+.35,.07)); m=max(m,bar(d,0.,.07)*(vK.z>1.5?0.:mix(dash(vS,3.,9.),1.,step(.72,h2(floor(vec2(vS/160.,w)))))));if(vK.z>1.5||w>10.) m=max(m,bar(mod(d+h,3.5)-1.75,1.7,.07)*dash(vS,3.,9.)*step(abs(d),h-1.2)); }
          else if(k<2.5&&w>5.6) m=bar(d,0.,.06)*dash(vS,3.,9.);
          c=mix(c,vec3(.62,.61,.58),m*.88);
          float sh=0.; if(k<2.6){ sh=(cov(d,h+(k<.5?1.5:.8))-a)*.75; vec3 g=k<.5?vec3(.20,.19,.17):vec3(.22,.20,.155)*n1; c=(c*a+g*sh)/max(a+sh,1e-3); a+=sh; }
          else { float town=smoothstep(.08,.3,cv.b)*step(4.,w); sh=(cov(d,h+2.1)-cov(d,h+.6))*town*.72+(cov(d,h+.6)-a)*town*.35; vec3 g=vec3(.25,.24,.22)*n1; c=(c*a+g*sh)/max(a+sh,1e-3); a+=sh; }
        } else if(k<4.5){ float hard=step(.5,mod(vK.z,2.)); float rut=max(bar(d,.78,.42),bar(d,-.78,.42)); float mid=cov(d,h)*(.35+.25*n2.r); c=mix(vec3(.225,.180,.118),vec3(.27,.255,.225),hard)*n1*(.8+.35*n2.g); a=max(rut*.85,mid)*mix(1.,.30,wood); if(uC.w>1.) a=cov(d,h)*.62*mix(1.,.30,wood); }
        else if(k<5.5){ c=vec3(.26,.225,.165)*n1; a*=.72*mix(1.,.22,wood); }
        else if(k<6.5){ c=vec3(.150,.105,.090)*n1; float m=bar(d,0.,.05)*dash(vS,1.,3.); c=mix(c,vec3(.6),m*.7); }
        else if(k<8.5){ bool tr=k>7.5; float s=tr?.5:.72; float rail=max(bar(d,s,.045),bar(d,-s,.045)); float sl=cov(d,1.28)*mix(step(.55,fract(vS/.62)),.45,smoothstep(.2,.45,uC.w)); c=tr?vec3(.19,.185,.175)*n1:vec3(.150,.138,.122)*(.55+.45*n1.g)*rough; if(!tr) c=mix(c,vec3(.235,.225,.21)*n1.g,sl*.55); c=mix(c,vec3(.20,.17,.15),rail*.9); float wd=tr?h:h+1.; a=cov(d,wd)*(tr?.9:1.); if(!tr) a*=.6+.4*cov(d,h); }
        else { float q=cov(d,h*.75); c=mix(vec3(.075,.105,.045)*tx(0.,vP/7.),vec3(.022,.036,.032),q); a=max(q*.92,cov(d,h+.8)*.6)*mix(1.,.35,wood); }
        fin(c,a); }` });
  const quad = [new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3), [0, 1, 2, 0, 2, 3]], tiles = data.tiles.map((t, i) => {
    if (!t) return null; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', quad[0]); g.setIndex(quad[1]); g.setAttribute('aA', new THREE.InstancedBufferAttribute(t.a, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(t.b, 4)); g.setAttribute('aL', new THREE.InstancedBufferAttribute(t.c, 4)); g.instanceCount = t.n; const m = new THREE.Mesh(g, strip); m.frustumCulled = false; m.renderOrder = 2; m.matrixAutoUpdate = false; m.userData = { x: ((i % NT) + 0.5) * TILE - HALF, z: (Math.floor(i / NT) + 0.5) * TILE - HALF }; scene.add(m); return m; }).filter(Boolean);
  // ---- areas
  if (data.areas && data.areas.i.length) {
    const g = new THREE.BufferGeometry(), n = data.areas.k.length, P = new Float32Array(n * 3); for (let i = 0; i < n; i++) { P[i * 3] = data.areas.p[i * 2]; P[i * 3 + 1] = data.areas.p[i * 2 + 1]; P[i * 3 + 2] = data.areas.k[i]; } g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aQ', new THREE.BufferAttribute(data.areas.q, 4)); g.setIndex(new THREE.BufferAttribute(data.areas.i, 1));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...base, uniforms: { uC, uDet: det, uCover: cover, uW }, vertexShader: VERT + 'in vec4 aQ; out vec2 vP,vQ; flat out vec3 vK; void main(){ vP=position.xy; vQ=aQ.xy; vK=vec3(position.z,aQ.zw); gl_Position=put(position.xy); }',
      fragmentShader: HEAD + /* glsl */ `in vec2 vP,vQ; flat in vec3 vK; float ring(vec2 q,float r,float w){ return cov(length(q)-r,w); } float rect(vec2 q,vec2 b,float w){ vec2 d=abs(q)-b; return max(cov(d.x,w)*step(d.y,w),cov(d.y,w)*step(d.x,w)); }
      void main(){ float k=vK.x; vec2 q=vQ,b=vK.yz; vec3 n1=tx(6.,vP/9.),g1=tx(0.,vP/6.); float n2=tx(6.,vP/53.).g; vec3 c=vec3(.2); float a=1.; vec3 wh=vec3(.66,.66,.63); float lw=.07;
        if(k<.5||k>11.5){ c=vec3(.125,.121,.115)*n1*(.6+.4*n2); if(k<.5){ float r=mod(q.y+b.y,16.); float bay=step(r,5.)+step(11.,r); float l=bar(mod(q.x,2.5)-1.25,0.,.06)*min(bay,1.); c=mix(c,wh,l*.75); } }
        else if(k<1.5){ float mow=step(.5,fract(q.x/11.)); c=mix(vec3(.050,.105,.022),vec3(.066,.130,.030),mow)*g1; vec2 f=min(b-1.5,vec2(53.,34.)); if(b.x>24.&&b.y>13.){ float m=rect(q,f,lw); m=max(m,bar(q.x,0.,lw)*step(abs(q.y),f.y)); float s=f.x/52.; m=max(m,ring(q,9.15*s,lw)); vec2 e=vec2(f.x-abs(q.x),q.y); m=max(m,max(cov(e.x-16.5*s,lw)*step(abs(e.y),20.*s),cov(abs(e.y)-20.*s,lw)*step(e.x,16.5*s)*step(0.,e.x))); m=max(m,max(cov(e.x-5.5*s,lw)*step(abs(e.y),9.*s),cov(abs(e.y)-9.*s,lw)*step(e.x,5.5*s)*step(0.,e.x))); c=mix(c,wh,m); } }
        else if(k<2.5){ c=(b.x>32.?vec3(.185,.078,.052):vec3(.25,.095,.055))*(.7+.3*n1); vec2 cell=vec2(36.,18.); vec2 r=b.x>30.?vec2(q.x,mod(q.y+b.y,18.)-9.):q; float m=rect(r,vec2(11.9,5.5),.05); m=max(m,max(cov(abs(r.y)-4.1,.05)*step(abs(r.x),11.9),cov(abs(r.x)-6.4,.05)*step(abs(r.y),4.1))); m=max(m,bar(r.x,0.,.06)*step(abs(r.y),6.)); c=mix(c,wh,m*step(9.,b.x)*step(b.x,60.)); }
        else if(k<3.5){ float s=h2(floor(b*7.)); c=(s<.4?vec3(.055,.12,.20):s<.7?vec3(.06,.16,.085):vec3(.28,.085,.055))*(.75+.25*n1); vec2 f=b-.9; float m=max(rect(q,f,.05),max(bar(q.x,0.,.05),ring(q,1.8,.05))); m=max(m,cov(length(vec2(f.x-abs(q.x),q.y))-min(6.,f.y*.8),.05)); c=mix(c,wh,m); }
        else if(k<4.5) c=vec3(.52,.44,.30)*tx(4.,vP/8.); else if(k<5.5){ c=vec3(.10,.42,.52); c=mix(vec3(.55,.54,.50),c,step(.5,min(b.x-abs(q.x),b.y-abs(q.y)))); }
        else if(k<6.5){ float r=dash(q.y+.6,1.1,2.4); c=mix(vec3(.24,.19,.12)*n1,vec3(.055,.105,.022)*g1,r); a=.62; }
        else if(k<7.5){ vec2 f=(fract(q/5.5)-.5)*5.5; float r=smoothstep(1.9,1.2,length(f)+(h2(floor(q/5.5))-.5)*.8); c=mix(vec3(.10,.14,.04)*g1,vec3(.032,.07,.017)*g1,r); a=.60*mix(1.,.8,step(1.,uC.w)); }
        else if(k<8.5){ vec2 f=fract(q/vec2(2.6,1.6)); float r=step(.25,f.x)*step(f.x,.75)*step(.2,f.y)*step(f.y,.62)*step(.25,h2(floor(q/vec2(2.6,1.6)))); r=mix(r,.18,smoothstep(.5,1.4,uC.w)); c=mix(vec3(.075,.115,.035)*g1,mix(vec3(.17),vec3(.45,.44,.42),h2(floor(q/vec2(2.6,1.6))+7.)),r); a=.72; }
        else if(k<9.5){ c=vec3(.215,.205,.185)*n1*(.6+.4*n2); a=.40; }
        else if(k<10.5){ c=vec3(.072,.125,.032)*g1*(.75+.25*n2); a=.38; }
        else { vec2 id=floor(q/vec2(9.,17.)); float s=h2(id); vec2 f=fract(q/vec2(9.,17.)); vec3 v=s<.3?vec3(.20,.155,.10):s<.7?vec3(.075,.12,.032):vec3(.12,.15,.05); float r=dash(q.x,.5,1.1); c=v*g1*(.85+.3*r); c=mix(c,vec3(.10,.13,.05),step(f.x,.06)+step(f.y,.04)); a=.55; }
        fin(c,a); }` })); m.frustumCulled = false; m.renderOrder = 1; m.matrixAutoUpdate = false; scene.add(m);
  }
  // ---- the textures
  const gl = renderer.getContext(), L = Q.decals.map(([size, px]) => { const t = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, stencilBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: Q.aniso, colorSpace: THREE.NoColorSpace }); return { t, size, px, E: size * px, x: 1e9, z: 1e9, u: new THREE.Vector4(0, 0, 1 / (size * px), 0) }; }), uni = world.terrain.uni; void gl;
  L.forEach((l, i) => { uni['uD' + i].value = l.t.texture; uni['uDC' + i].value = l.u; }); const old = new THREE.Color();
  const draw = (l, x, z) => {
    l.x = x; l.z = z; l.u.x = x; l.u.y = z; l.u.w = 1; uC.value.set(x, z, 1 / l.E, l.px); const r = l.E / 2 + TILE / 2 + 60; for (const m of tiles) m.visible = Math.abs(m.userData.x - x) < r && Math.abs(m.userData.z - z) < r;
    const rt = renderer.getRenderTarget(), a = renderer.getClearAlpha(), sm = renderer.shadowMap.autoUpdate; renderer.getClearColor(old); renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(l.t); renderer.setClearColor(0x000000, 0); renderer.clear(true, false, false); renderer.render(scene, cam); renderer.setRenderTarget(rt); renderer.setClearColor(old, a); renderer.shadowMap.autoUpdate = sm; };
  const f = new THREE.Vector3();
  return { L, draws: 0, update(camera, agl, all) { // one texture per frame at most, the one that is the most out of place
    f.set(0, 0, -1).applyQuaternion(camera.quaternion); const h = Math.hypot(f.x, f.z) || 1, k = clamp(h * 1.3, 0, 1) * 0.27; let worst = null, wd = 0.085;
    L.forEach((l, i) => { const vis = agl < l.px * 1700 || i === L.length - 1; l.u.w = vis && l.x < 1e8 ? clamp(2 - agl / (l.px * 850), 0, 1) || (i === L.length - 1 ? 1 : 0) : 0; if (!vis) return; const g = l.px * 64, x = Math.round((camera.position.x + (f.x / h) * k * l.E) / g) * g, z = Math.round((camera.position.z + (f.z / h) * k * l.E) / g) * g, d = Math.max(Math.abs(x - l.x), Math.abs(z - l.z)) / l.E; if (all && d > 0) { draw(l, x, z); this.draws++; } else if (d > wd) { wd = d; worst = [l, x, z]; } });
    if (worst) { draw(...worst); this.draws++; } } };
}
