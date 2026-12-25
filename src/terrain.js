// Quadtree terrain (CDLOD): one instanced draw call covers 120 km of land and sea.
import * as THREE from 'three';
import { N, C, WORLD, HALF } from './core.js';
import { U, COMMON, LIGHT, pick, texFrom, pixels } from './gfx.js';
const GRID = 32, MAXN = 900;
export function createTerrain(scene, data, art, quality, map) {
  const REAL = map.real, nd = quality.decals.length, MR = THREE.MirroredRepeatWrapping, blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true; // the real map goes on as its own mirror image beyond the edge
  const hT = new THREE.DataTexture(data.h, N, N, THREE.RedFormat, THREE.FloatType); hT.minFilter = hT.magFilter = THREE.NearestFilter; hT.needsUpdate = true; U.uH.value = hT;
  const nT = new THREE.DataTexture(data.nrm, N, N, THREE.RGBAFormat, THREE.UnsignedByteType); nT.minFilter = THREE.LinearMipmapLinearFilter; nT.magFilter = THREE.LinearFilter; nT.generateMipmaps = true; nT.anisotropy = quality.aniso; if (REAL) nT.wrapS = nT.wrapT = MR; nT.needsUpdate = true; U.uNrm.value = nT;
  const n = 7, S = 512, buf = new Uint8Array(S * S * 4 * n); for (let i = 0; i < n; i++) buf.set(pixels(art.detail, S, S, 0, i * S), i * S * S * 4);
  const dT = new THREE.DataArrayTexture(buf, S, S, n); dT.format = THREE.RGBAFormat; dT.colorSpace = THREE.SRGBColorSpace; dT.wrapS = dT.wrapT = THREE.RepeatWrapping; dT.minFilter = THREE.LinearMipmapLinearFilter; dT.magFilter = THREE.LinearFilter; dT.generateMipmaps = true; dT.anisotropy = quality.aniso; dT.needsUpdate = true;
  const macro = texFrom(art.macro, { aniso: quality.aniso }), cover = texFrom(art.cover, { srgb: false }), fields = art.fields ? texFrom(art.fields, { repeat: true, aniso: quality.aniso }) : blank; if (REAL) for (const t of [macro, cover]) t.wrapS = t.wrapT = MR;
  // tileable wave normals
  const R = 256, w = new Uint8Array(R * R * 4), hgt = new Float32Array(R * R), waves = []; let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 46; i++) { const k = 1 + Math.floor(rnd() ** 1.6 * 26), a = rnd() * 6.283; const kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k); if (kx || ky) waves.push([kx, ky, rnd() * 6.283, 1 / Math.pow(Math.hypot(kx, ky), 1.05)]); }
  for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) { let v = 0; for (const [a, b, p, m] of waves) v += Math.sin(((a * x + b * y) / R) * 6.28318 + p) * m; hgt[y * R + x] = v; }
  for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) { const k = y * R + x, g = (hgt[y * R + ((x + 1) % R)] - hgt[y * R + ((x + R - 1) % R)]) * 2.1, q = (hgt[((y + 1) % R) * R + x] - hgt[((y + R - 1) % R) * R + x]) * 2.1; w[k * 4] = 127.5 - g * 60; w[k * 4 + 1] = 127.5 - q * 60; w[k * 4 + 2] = 127 + hgt[k] * 26; w[k * 4 + 3] = 255; }
  const wT = new THREE.DataTexture(w, R, R, THREE.RGBAFormat); wT.wrapS = wT.wrapT = THREE.RepeatWrapping; wT.minFilter = THREE.LinearMipmapLinearFilter; wT.magFilter = THREE.LinearFilter; wT.generateMipmaps = true; wT.anisotropy = 4; wT.needsUpdate = true;

  const g = new THREE.InstancedBufferGeometry(), pos = [], idx = [];
  for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) pos.push(i, j, 0);
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const a = j * (GRID + 1) + i, b = a + 1, c = a + GRID + 1, d = c + 1; idx.push(a, d, b, a, c, d); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const inst = new THREE.InstancedBufferAttribute(new Float32Array(MAXN * 4), 4); inst.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aNode', inst); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  const uni = { ...pick('uCam', 'uSunDir', 'uSunCol', 'uLightDir', 'uAmbUp', 'uAmbHz', 'uAmbDn', 'uSky', 'uAir', 'uCloudFog', 'uNight', 'uTime', 'uShadow', 'uCloudMap', 'uCloudOff', 'uCloudBase', 'uWorld', 'uNrm', 'uH'), uMacro: { value: macro }, uCover: { value: cover }, uDet: { value: dT }, uFields: { value: fields }, uWaves: { value: wT }, uR0: { value: quality.range }, uBio: { value: new THREE.Vector4(...map.bio) }, uSh: { value: blank }, uShC: { value: new THREE.Vector4() } }; for (let i = 0; i < nd; i++) { uni['uD' + i] = { value: blank }; uni['uDC' + i] = { value: new THREE.Vector4() }; }
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: uni, defines: { HQ: quality.hq ? 1 : 0, REAL: REAL ? 1 : 0, ND: nd },
    vertexShader: /* glsl */ `precision highp float; precision highp sampler2D; precision highp int;
      in vec4 aNode; uniform sampler2D uH; uniform vec3 uCam; uniform float uR0; out vec3 vW;
      #if REAL
      ivec2 fold(ivec2 p){ ivec2 m=(p+ivec2(${N * 16}))%ivec2(${N * 2}); return ivec2(m.x<${N}?m.x:${N * 2 - 1}-m.x,m.y<${N}?m.y:${N * 2 - 1}-m.y); }
      float hAt(ivec2 p){ return texelFetch(uH,fold(p),0).r; }
      #else
      float hAt(ivec2 p){ if(any(lessThan(p,ivec2(0)))||any(greaterThanEqual(p,ivec2(${N})))) return 0.; return max(texelFetch(uH,p,0).r,0.); }
      #endif
      void main(){ ivec2 g=ivec2(position.xy); int s=int(aNode.z); ivec2 p=ivec2(aNode.xy)+g*s; float h=hAt(p); vec2 w=(vec2(p)+.5)*${C}.-${HALF}.;
        float r=uR0*exp2(aNode.w); float d=distance(vec3(w.x,h,w.y),uCam); float k=clamp((d/r-.70)/.26,0.,1.);
        if(k>0.){ ivec2 o=g&1; if(o.x+o.y>0){ ivec2 e=o*s; h=mix(h,(hAt(p-e)+hAt(p+e))*.5,k); } }
        vec3 q=vec3(w.x,h,w.y); vW=q; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`,
    fragmentShader: COMMON + LIGHT + /* glsl */ `precision highp sampler2DArray;
      in vec3 vW; out vec4 outC; uniform sampler2D uNrm,uMacro,uCover,uFields,uWaves,uH; uniform sampler2DArray uDet; uniform vec4 uBio,uShC; uniform sampler2D uSh;
      vec4 dlv(sampler2D t,vec4 c,vec2 P,vec2 dx,vec2 dy,inout float left){ vec2 u=(P-c.xy)*c.z; float w=c.w*smoothstep(.497,.45,max(abs(u.x),abs(u.y)))*left; if(w<=0.) return vec4(0.); left-=w; return textureGrad(t,u+.5,dx*c.z,dy*c.z)*w; }
      uniform sampler2D uD0,uD1; uniform vec4 uDC0,uDC1;
      #if ND>2
      uniform sampler2D uD2; uniform vec4 uDC2;
      #endif
      vec4 decal(vec2 P,vec2 dx,vec2 dy){ float left=1.; vec4 c=dlv(uD0,uDC0,P,dx,dy,left); if(left>.002) c+=dlv(uD1,uDC1,P,dx,dy,left);
      #if ND>2
      if(left>.002) c+=dlv(uD2,uDC2,P,dx,dy,left);
      #endif
      return c; }
      vec3 det(float l,vec2 p,float s,vec2 dx,vec2 dy){ return textureGrad(uDet,vec3(p/s,l),dx/s,dy/s).rgb*2.857; }
      float mt(vec3 o,vec3 d){ // short march over the height map: do mountains show up in this reflection?
        float t=90.; for(int i=0;i<9;i++){ vec3 q=o+d*t; vec2 u=q.xz/uWorld+.5; if(q.y>2300.) return -1.; float h=texelFetch(uH,ivec2(clamp(u,0.,.9995)*${N}.),0).r; if(h>q.y) return t; t*=1.62; } return -1.; }
      vec3 water(vec3 p,vec3 v,float L,float depth,float vis,float calm,vec3 body){
        vec2 q=p.xz; float t=uTime; vec2 a=texture(uWaves,q/53.+vec2(t*.021,t*.013)).rg-.5, b=texture(uWaves,q/19.-vec2(t*.034,-t*.027)).rg-.5, c=texture(uWaves,q/410.+vec2(-t*.004,t*.006)).rg-.5, e=texture(uWaves,q.yx/2300.).rg-.5;
        vec2 n2=(a*.55+b*.45*exp(-L/900.)+c*.55)*calm*(.75+e.x*1.2); float far=smoothstep(300.,9000.,L); n2*=mix(.42,.16,far); vec3 n=normalize(vec3(n2.x,1.,n2.y));
        float cs=max(dot(n,-v),0.02); float rough=mix(.05,.20,far)*mix(.6,1.,calm); float F=.02+.98*pow(1.-cs,5.*exp(-2.2*rough))/(1.+9.*rough); vec3 r=reflect(v,n); r.y=abs(r.y)+.004+rough*.10; r=normalize(r); vec3 rc=skyLut(r);
        #if HQ
        vec3 r2=normalize(vec3(r.x,max(r.y,.02),r.z)); float m=L<14000.?mt(p,r2):-1.; if(m>0.){ vec3 hp=p+r2*m; vec3 mc=texture(uMacro,hp.xz/uWorld+.5).rgb; vec3 hv; float hl; vec3 lit=mc/PI*(uSunCol*.45*sunVis(hp)+uAmbUp*.8); float ex=1.-exp(-m*4e-5*uAir.y*.3); rc=mix(rc,mix(lit,rc,ex),.80*(1.-far*.5)); }
        #endif
        vec3 hv=normalize(uLightDir-v); float nh=max(dot(n,hv),0.), al=rough*rough*1.1+.0018, dn=nh*nh*(al*al-1.)+1.; float D=al*al/(PI*dn*dn); vec3 gl=uSunCol*vis*min(D*.25*(.02+.98*pow(1.-max(dot(hv,-v),0.),5.)),60.)*step(0.,uLightDir.y);
        float ab=exp(-depth*.20); vec3 bed=vec3(.42,.38,.28)*exp(-vec3(.40,.085,.07)*depth*1.7); vec3 bc=mix(body,bed,ab); vec3 bd=bc/PI*(uSunCol*max(uLightDir.y,0.)*vis*.85+uAmbUp);
        return bd*(1.-F)+rc*F+gl; }
      float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      void main(){
        vec3 v; float L; vec3 T=airT(vW,v,L); vec2 P=vW.xz, uv=P/uWorld+.5; vec4 nm=texture(uNrm,uv);
        #if !REAL
        if(any(greaterThan(abs(uv-.5),vec2(.4985)))) nm=vec4(.5,.5,0.,1.);
        #endif
       
        float eb=nm.b*2.-1., elev=eb*abs(eb)*64., rv=(nm.a*2.-1.)*64.; vec2 nx=nm.rg*2.-1.; nx*=abs(nx);
        #if REAL
        nx*=1.-2.*mod(floor(uv),2.);
        #endif
        vec3 n=normalize(vec3(nx.x,sqrt(max(.04,1.-dot(nx,nx))),nx.y)); float vis=sunVis(vW); vec3 col; if(uShC.w>0.){ vec2 q=(P-uShC.xy)*uShC.z; float e=smoothstep(.497,.45,max(abs(q.x),abs(q.y)))*uShC.w; if(e>0.) vis*=1.-.92*e*textureGrad(uSh,q+.5,dFdx(P)*uShC.z,dFdy(P)*uShC.z).r; }
        float px=L*.0016; float sea=smoothstep(.12+px*.02,-.12-px*.02,elev), riv=smoothstep(1.6+px*.5,-1.6-px*.5,rv)*(1.-sea), wtr=max(sea,riv);
        if(wtr<.999){
          vec2 dx=dFdx(P),dy=dFdy(P); vec3 m=texture(uMacro,uv).rgb; vec3 cv=texture(uCover,uv).rgb; float lum=dot(m,vec3(.3,.6,.1)), tn=length(n.xz)/n.y, big=texture(uWaves,P/900.).b;
          float wR=smoothstep(.86,1.24,tn+(big-.5)*.34+.34*smoothstep(uBio.x,uBio.y,vW.y)), wS=REAL>0?0.:smoothstep(.36,.60,lum), wF=smoothstep(.25,.62,cv.r+(big-.5)*.35), wA=smoothstep(.35,.6,cv.g), alp=smoothstep(uBio.z,uBio.w,vW.y), wB=REAL>0?0.:smoothstep(4.5,1.5,elev)*step(.2,lum);
          
          #if REAL
          m*=mix(vec3(1.12,1.,.84),vec3(1.42,.98,.66),wF); float bt=smoothstep(.06,.30,cv.b); m=mix(m,mix(min(m,vec3(.145,.135,.105)),vec3(.085,.105,.045),.35)*(.75+.5*big),bt*.85);
          #endif
          vec3 d=vec3(1.); float nearK=smoothstep(26000.,9000.,L);
          if(nearK>0.){
            d=alp>.5?det(5.,P,95.,dx,dy):det(0.,P,85.,dx,dy)*(.55+.45*det(0.,P.yx+37.,640.,dx.yx,dy.yx));
            if(L<520.&&wF<.9) d*=mix(vec3(1.),det(0.,P,7.3,dx,dy)*det(5.,P.yx,31.,dx.yx,dy.yx),.55*smoothstep(520.,140.,L));
            #if REAL
            if(wA>.01) d=mix(d,(.55+.45*det(0.,P,34.,dx,dy))*mix(vec3(1.),det(0.,P,5.1,dx,dy),.6*smoothstep(420.,60.,L)),wA*.8);
            if(cv.b>.05) d=mix(d,mix(vec3(1.),det(0.,P,27.,dx,dy)*mix(vec3(1.),det(6.,P,7.1,dx,dy)*det(0.,P.yx,5.3,dx.yx,dy.yx),smoothstep(500.,90.,L)),.8),bt);
            #else
            if(wA>.01){ vec2 q=P/2350.; vec3 f=textureGrad(uFields,q,dx/2350.,dy/2350.).rgb*2.857; f*=mix(vec3(1.),det(0.,P,34.,dx,dy),.55); d=mix(d,f,wA); }
            #endif
            if(wF>.01) d=mix(d,det(1.,P,330.,dx,dy)*mix(1.,.72,smoothstep(2600.,300.,L)),wF);
            if(wR>.01){ vec2 ax=dFdx(vW.zy),ay=dFdy(vW.zy),bx=dFdx(vW.xy),by=dFdy(vW.xy); float k=smoothstep(.38,.62,abs(n.x)/(abs(n.x)+abs(n.z)+1e-4)); vec3 q=k<.99?det(2.,vW.xy*vec2(1.,-1.),170.,bx,by*vec2(1.,-1.)):vec3(0.); if(k>.01) q=mix(q,det(2.,vW.zy*vec2(1.,-1.),170.,ax,ay*vec2(1.,-1.)),k); d=mix(d,q*(.72+.56*big),wR); }
            if(wS>.01) d=mix(d,mix(det(3.,P,210.,dx,dy),vec3(1.),.2),wS); if(wB>.01) d=mix(d,det(4.,P,38.,dx,dy),wB);
            d=mix(vec3(1.),d,nearK);
          }
          vec3 al=min(m*d,vec3(.95)); if(L<16000.){ vec4 dc=decal(P,dx,dy); if(dc.a>.003){ vec3 q=dc.rgb/dc.a; al=mix(al,q*q,dc.a); wF*=1.-dc.a; wS*=1.-dc.a; } } float wl=smoothstep(9.,0.,min(rv,abs(elev)*22.)); al*=1.-.38*wl*(1.-wtr);
          vec3 nn=n; float dl=dot(d,vec3(.33)); nn=normalize(n+vec3(dFdx(dl),0.,dFdy(dl))*0.); float nl=max(dot(nn,uLightDir),0.); nl=mix(nl,nl*.75+.10*max(uLightDir.y,0.),wF*.6);
          col=al/PI*(uSunCol*nl*vis+amb(nn)); if(wS>.01) col+=wS*al*uSunCol*vis*.06*pow(max(dot(reflect(v,nn),uLightDir),0.),12.);
          if(uNight>.01&&cv.b>.05){ vec2 c=floor(P/26.); float h=hash(c); vec2 f=fract(P/26.)-.5; float s=smoothstep(.16+px*.02,.02,length(f+ (h-.5)*.5)); col+=vec3(1.,.62,.28)*uNight*cv.b*(step(.45,h)*s*.30+.008); }
        }
        if(wtr>.001){
          float dep=sea>riv?max(-elev,0.)+max(-elev-56.,0.)*2.:clamp(-rv*(REAL>0?1.1:.16),0.,14.)+(REAL>0?14.:0.); vec3 body=REAL>0?texture(uMacro,uv).rgb*vec3(.62,.62,.58)+vec3(.0,.004,.002):sea>=riv?mix(vec3(.018,.085,.095),vec3(.006,.030,.052),smoothstep(3.,45.,dep)):vec3(.015,.050,.050);
          vec3 w=water(vW,v,L,dep,vis,sea>=riv?1.:.35,body);
          if(sea>.5&&elev>-1.6&&L<9000.){ float s=texture(uWaves,P/31.+uTime*.012).b, k=sin(elev*5.5+uTime*.9+s*5.)*.5+.5; float fo=smoothstep(-1.5,-.15,elev)*smoothstep(.45,.95,k*.55+s*.6)*smoothstep(9000.,3000.,L); w=mix(w,vec3(.80,.84,.86)/PI*(uSunCol*max(uLightDir.y,0.)*vis+uAmbUp),fo*.75); }
          col=wtr>.999?w:mix(col,w,wtr);
        }
        outC=vec4(air(col,vW),1.); gl_FragColor_HACK
      }`.replace('gl_FragColor_HACK', ''),
  });
  mat.fragmentShader = mat.fragmentShader.replace('outC=vec4(air(col,vW),1.);', 'outC=vec4(air(col,vW),1.); outC.rgb=toneMapping(outC.rgb); outC=linearToOutputTexel(outC);');
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; scene.add(mesh);
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), box = new THREE.Box3(), pyr = data.pyr; let count = 0;
  const T = N; // texels per root
  function visit(tx, tz, lod, cam) {
    const step = 1 << lod, size = GRID * step, x0 = (tx + 0.5) * C - HALF, z0 = (tz + 0.5) * C - HALF, sz = size * C, rx = Math.floor(tx / T), rz = Math.floor(tz / T), out = rx || rz; let lo = 0, hi = 0;
    if (REAL || !out) { const l = Math.min(lod, 6), n = 64 >> l; let i = Math.floor((tx - rx * T) / size), j = Math.floor((tz - rz * T) / size); if (rx & 1) i = n - 1 - i; if (rz & 1) j = n - 1 - j; const k = (j * n + i) * 2; lo = pyr[l][k]; hi = pyr[l][k + 1]; if (out) { lo -= 40; hi += 40; } }
    box.min.set(x0, lo - 2, z0); box.max.set(x0 + sz, hi + 2, z0 + sz); if (!fr.intersectsBox(box)) return;
    if (lod > 0) {
      const r = uni.uR0.value * (1 << (lod - 1)), dx = Math.max(x0 - cam.x, 0, cam.x - x0 - sz), dy = Math.max(lo - cam.y, 0, cam.y - hi), dz = Math.max(z0 - cam.z, 0, cam.z - z0 - sz);
      if (dx * dx + dy * dy + dz * dz < r * r && (REAL || !out || lod > 4)) { const h = size / 2; visit(tx, tz, lod - 1, cam); visit(tx + h, tz, lod - 1, cam); visit(tx, tz + h, lod - 1, cam); visit(tx + h, tz + h, lod - 1, cam); return; }
    }
    if (count >= MAXN) return; const a = inst.array, o = count++ * 4; a[o] = tx; a[o + 1] = tz; a[o + 2] = step; a[o + 3] = lod;
  }
  return { mesh, uni, update(camera) { pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm); count = 0; const c = camera.position, oi = REAL ? Math.floor((c.x + HALF) / WORLD) : 0, oj = REAL ? Math.floor((c.z + HALF) / WORLD) : 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) visit((oi + i) * T, (oj + j) * T, 6, c); g.instanceCount = count; inst.needsUpdate = true; inst.clearUpdateRanges(); inst.addUpdateRange(0, count * 4); }, get count() { return count; } };
}
