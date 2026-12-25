# Step 2: lake, airports, towns, roads, land cover, satellite colour map, packed data files.
import os; ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import numpy as np, cv2, json, zlib, struct, base64
from scipy import ndimage as ndi
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from PIL import Image
D=ROOT+'/build/world/'; O=ROOT+'/assets/'; N=2048; C=20.0
rng=np.random.default_rng(11)
ss=lambda a,b,x: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
Z=np.load(D+'s1.npz'); h=Z['h'].astype('f4'); vcx,vcy,vrim,vlvl=Z['volc']
A=np.fromfile(D+'area.f32','f4').reshape(N,N); rcv=np.fromfile(D+'rcv.i32','i4')
yy,xx=np.mgrid[0:N,0:N].astype('f4')
def noise(cells,seed,oct=4,gain=0.55):
    r=np.random.default_rng(seed); out=np.zeros((N,N),'f4'); a=1; t=0
    for o in range(oct):
        c=min(cells*2**o,N); g=r.normal(size=(c+7,c+7)).astype('f4'); k=N/c; z=cv2.resize(g,(int((c+7)*k),int((c+7)*k)),interpolation=cv2.INTER_CUBIC); p=int(3*k); out+=a*z[p:p+N,p:p+N]; t+=a*a; a*=gain
    return out/np.sqrt(t)
W=lambda g: (np.asarray(g,'f8')-N/2+0.5)*C   # grid -> metres
# ---- lake in the long valley between the ranges
def trace(gx,gy,n):
    w=A[gy-14:gy+15,gx-14:gx+15]; p=np.unravel_index(w.argmax(),w.shape); k=(gy-14+p[0])*N+gx-14+p[1]; o=[k]
    for _ in range(n):
        r=rcv[k]
        if r==k or r<0: break
        k=r; o.append(k)
    return np.array(o)
path=trace(900,740,1200); px,py=path%N,path//N
i1=int(np.argmin(np.hypot(px-752,py-888))); i0=max(0,i1-250); lp=path[i0:i1]; lvl=float(h.ravel()[path[i1]])+4
s=np.arange(len(lp))/len(lp); prof=(np.sin(np.pi*np.clip(s*1.02,0,1))**0.6)*(300+150*np.sin(s*9)+70*np.sin(s*23+1))+40
m=np.ones((N,N),bool); m.ravel()[lp]=False; dist,ix=ndi.distance_transform_edt(m,return_indices=True); dist*=C
wid=np.zeros(N*N,'f4'); wid[lp]=prof; ww=cv2.GaussianBlur(wid[(ix[0]*N+ix[1])].reshape(N,N).astype('f4'),(0,0),4)
dl=dist-ww-60*noise(64,5); near=dist<1600
h=np.where(near,np.where(dl<0,np.minimum(h,lvl+np.maximum(-26,dl*0.12)),np.minimum(h,lvl+1.0+dl*0.55+np.maximum(0,h-lvl-1)*ss(150,1100,dl))),h)
lake=(h<lvl-0.3)&near&(dist<1200); lab,n=ndi.label(lake); ids=np.bincount(lab[lab>0]); lake=lab==ids.argmax(); print('lake level %.0f area %.2f km2'%(lvl,lake.sum()*4e-4))
rr=np.hypot(yy-vcy,xx-vcx)*C; crater=(rr<330)&(h<vlvl); print('crater lake km2',crater.sum()*4e-4)
wet=lake|crater; hs=np.where(lake,lvl,np.where(crater,vlvl,h)).astype('f4')
# ---- airports: flattest runway-sized strip near a wanted spot
def slope(z): gx=cv2.Sobel(z,cv2.CV_32F,1,0,ksize=3)/160; gy=cv2.Sobel(z,cv2.CV_32F,0,1,ksize=3)/160; return gx,gy
river=(A>5e6)&(h>0.4)
bad=((h<2.0)|wet|ndi.binary_dilation(river,iterations=2)).astype('f4')
hb=cv2.GaussianBlur(hs,(0,0),1.5)
def samp(z,x,y): return cv2.remap(z,x.astype('f4'),y.astype('f4'),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
AP=[('SKH','Vesterholm International',1190,1560,2400,46,70,0,'asphalt'),('NKV','Nordkap Regional',1560,640,1500,32,90,0,'asphalt'),('SKF','Skarfjord',330,1075,900,24,90,0,'asphalt'),
    ('LGN','Langøya',1745,1140,1000,26,80,0,'asphalt'),('EKR','Eldkra Volcano Strip',1740,600,820,22,80,0,'gravel'),('SYD','Sydhavn',330,1750,900,24,110,0,'grass'),
    ('LKE','Isvatn Lakeside',745,935,760,22,75,60,'grass'),('ALT','Tindhytta Altiport',1010,690,560,22,150,620,'asphalt')]
airports=[]
for code,name,gx,gy,L,wd,R,minh,surf in AP:
    best=None; nl=int(L/C/2)+4
    for a in np.arange(0,180,10):
        ca,sa=np.cos(np.radians(a)),np.sin(np.radians(a)); u=np.arange(-nl,nl+1,2); v=np.array([-3,0,3])
        U,V=np.meshgrid(u,v); ox=(U*ca-V*sa).ravel(); oy=(U*sa+V*ca).ravel()
        cy,cx=np.mgrid[gy-R:gy+R+1:4,gx-R:gx+R+1:4]; X=cx.ravel()[:,None]+ox; Y=cy.ravel()[:,None]+oy
        z=samp(hb,X,Y); b=samp(bad,X,Y).max(1); mn=z.mean(1); dev=np.abs(z-mn[:,None]).max(1)
        obs=np.zeros(len(mn))
        for sg in (-1,1):
            d=np.array([20,45,80,120])+0; ex=cx.ravel()[:,None]+sg*(nl+d)*ca; ey=cy.ravel()[:,None]+sg*(nl+d)*sa; zz=samp(hb,ex,ey); over=np.maximum(0,zz-mn[:,None]-d*C*0.055).max(1); obs=over if sg==-1 else (np.minimum(obs,over)*0.7+np.maximum(obs,over)*0.3)
        sc=dev+b*400+obs*(0.35 if minh<500 else 0.05)+np.hypot(cx.ravel()-gx,cy.ravel()-gy)*0.10+np.maximum(0,minh-mn)*3; k=int(sc.argmin())
        if best is None or sc[k]<best[0]: best=(sc[k],a,int(cx.ravel()[k]),int(cy.ravel()[k]),float(mn[k]),float(dev[k]),float(obs[k]))
    sc,a,cx,cy,e,dev,obs=best; e=max(e,3.2); ca,sa=np.cos(np.radians(a)),np.sin(np.radians(a))
    al=(xx-cx)*ca+(yy-cy)*sa; ac=-(xx-cx)*sa+(yy-cy)*ca; hl=L/C/2+7; hw=wd/C/2+ (13 if L>1200 else 7)
    side=1 if samp(hb,np.array([[cx-sa*(-18)]]),np.array([[cy+ca*(-18)]]))[0,0]>0 else 1
    dd=np.hypot(np.maximum(np.abs(al)-hl,0),np.maximum(np.abs(ac)-hw,0))*C; t=ss(0,340 if minh<500 else 220,dd); h=(e*(1-t)+h*t).astype('f4'); hs=np.where(wet,hs,h).astype('f4')
    airports.append(dict(code=code,name=name,x=round(float(W(cx)),1),z=round(float(W(cy)),1),elev=round(e,2),hdg=float(a),len=L,wid=wd,surf=surf)); print(code,'at',cx,cy,'hdg',a,'elev %.0f dev %.0f obs %.0f'%(e,dev,obs))
    river&=~(dd<60); bad=np.maximum(bad,(dd<120).astype('f4'))
apmask=bad.copy()
gx,gy=slope(h); tan=np.hypot(gx,gy)
# ---- towns: best flat land near the wanted spots
TW=[('Vesterholm',1290,1385,1500),('Skarfjord',345,1128,400),('Nordvik',655,455,380),('Nordkap',1590,700,480),('Kaldnes',1500,820,420),('Midtdal',800,1085,480),('Sydvik',1000,1770,430),('Eikeland',1160,1690,420),
    ('Isvatn',770,905,330),('Langøya',1760,1185,340),('Sørholm',340,1780,300),('Østerby',1600,1470,460),('Vestnes',205,1000,360),('Fjellby',1190,800,360),('Halvøya',1090,1200,340),('Brattvik',850,262,340)]
towns=[]; flat=cv2.GaussianBlur((tan<0.10).astype('f4')*(1-bad),(0,0),8); coastd=ndi.distance_transform_edt(h>0.4)*C
for nm,tx,ty,rad in TW:
    R=60; w=flat[ty-R:ty+R,tx-R:tx+R]-np.hypot(*np.mgrid[-R:R,-R:R])/R*0.35+0.12*ss(900,200,coastd[ty-R:ty+R,tx-R:tx+R]); p=np.unravel_index(w.argmax(),w.shape); cx,cy=tx-R+p[1],ty-R+p[0]
    towns.append(dict(name=nm,x=round(float(W(cx)),1),z=round(float(W(cy)),1),r=rad,g=(int(cx),int(cy)))); print(nm,cx,cy,'h %.0f flat %.2f'%(h[cy,cx],flat[cy,cx]))
# ---- road network: cheapest paths over the terrain (512 grid)
q=4; M=N//q; hc=h.reshape(M,q,M,q).mean((1,3)); bc=apmask.reshape(M,q,M,q).max((1,3)); sea=(h<1).reshape(M,q,M,q).mean((1,3))>0.4; wt=wet.reshape(M,q,M,q).any((1,3)); rvc=river.reshape(M,q,M,q).any((1,3)); hard=np.zeros((M,M),bool)
for a in airports:
    al=(np.mgrid[0:M,0:M][1]*q+1.5-(a['x']/C+N/2))*np.cos(np.radians(a['hdg']))+(np.mgrid[0:M,0:M][0]*q+1.5-(a['z']/C+N/2))*np.sin(np.radians(a['hdg'])); ac=-(np.mgrid[0:M,0:M][1]*q+1.5-(a['x']/C+N/2))*np.sin(np.radians(a['hdg']))+(np.mgrid[0:M,0:M][0]*q+1.5-(a['z']/C+N/2))*np.cos(np.radians(a['hdg'])); hard|=(np.abs(al)<a['len']/C/2+10)&(np.abs(ac)<9)
idx=np.arange(M*M).reshape(M,M); I=[];J=[];V=[]
base=1+rvc*2.5+wt*60+sea*45+hard*80
for dx,dy in ((1,0),(0,1),(1,1),(1,-1)):
    y0,y1=(0,M-dy) if dy>=0 else (1,M); a=idx[y0:y1,0:M-dx]; b=idx[y0+dy:y1+dy,dx:M]; L=np.hypot(dx,dy)*C*q; g=np.abs(hc.ravel()[a]-hc.ravel()[b])/L; c=L*(1+(g/0.055)**2)*(base.ravel()[a]+base.ravel()[b])/2; I+=[a.ravel(),b.ravel()];J+=[b.ravel(),a.ravel()];V+=[c.ravel(),c.ravel()]
G=coo_matrix((np.concatenate(V),(np.concatenate(I),np.concatenate(J))),shape=(M*M,M*M)).tocsr()
def apnode(a):
    c_,s_=np.cos(np.radians(a['hdg'])),np.sin(np.radians(a['hdg'])); o=(a['wid']/2+190)/C; gx_=a['x']/C+N/2-s_*o; gy_=a['z']/C+N/2+c_*o; return int(np.clip(gy_//q,0,M-1))*M+int(np.clip(gx_//q,0,M-1))
nodes=[(t['g'][1]//q)*M+t['g'][0]//q for t in towns]+[apnode(a) for a in airports]
dm,pr=dijkstra(G,indices=nodes,return_predecessors=True); K=len(nodes); E=sorted((dm[i,nodes[j]],i,j) for i in range(K) for j in range(i+1,K)); par=list(range(K))
def fnd(i):
    while par[i]!=i: i=par[i]
    return i
used=np.zeros(M*M,bool); roads=[]; cnt=0
for d,i,j in E:
    same=fnd(i)==fnd(j)
    if d>9e5 or (same and not (cnt<4 and d<2.2e4)): continue
    if same: cnt+=1
    par[fnd(i)]=fnd(j); k=nodes[j]; p=[]
    while k!=nodes[i] and k>=0: p.append(k); k=pr[i,k]
    p.append(nodes[i]); p=np.array(p); seg=[]; prev=False
    crossing=(sea.ravel()[p]|wt.ravel()[p]).sum()
    if crossing>10: continue
    for n_,k in enumerate(p):
        new=not used[k]
        if new and not seg and n_>0: seg.append(p[n_-1])
        if new: seg.append(k)
        elif seg: seg.append(k); roads.append(seg); seg=[]
    if seg: roads.append(seg)
    used[p]=True
def smooth(p,step=24):
    P=np.array([[k%M*q+q/2-0.5,k//M*q+q/2-0.5] for k in p],'f8')
    if len(P)>4: Q=np.pad(P,((4,4),(0,0)),mode='edge'); g=np.exp(-np.arange(-4,5)**2/6.); g/=g.sum(); S=np.stack([np.convolve(Q[:,i],g,'valid') for i in (0,1)],1); S[0]=P[0]; S[-1]=P[-1]; P=S
    P=W(P); d=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; n=max(2,int(d[-1]/step)); t=np.linspace(0,d[-1],n+1); return np.stack([np.interp(t,d,P[:,i]) for i in (0,1)],1)
RD=[smooth(r) for r in roads if len(r)>1]; print('roads',len(RD),'km %.0f'%(sum(np.hypot(*np.diff(r,axis=0).T).sum() for r in RD)/1000))
# grade the ground under the roads
G2=lambda p:(p/C+N/2-0.5)
rm=np.ones((N,N),bool); re=np.zeros((N,N),'f4')
for r in RD:
    g=G2(r); z=samp(h,g[None,:,0],g[None,:,1])[0]; z=np.maximum(z,2.5); k=np.exp(-np.arange(-6,7)**2/18.); k/=k.sum(); z=np.convolve(np.pad(z,6,mode='edge'),k,'valid') if len(z)>3 else z
    for (gx_,gy_),e in zip(g,z): i,j=int(round(gx_)),int(round(gy_)); rm[j,i]=False; re[j,i]=e
rdist,ix=ndi.distance_transform_edt(rm,return_indices=True); rdist*=C; t=ss(18,85,rdist); keep=apmask>0.5; h2=re[ix[0],ix[1]]*(1-t)+h*t; h=np.where(keep|wet|(h<0.6),h,h2).astype('f4')
# ---- streets and buildings
streets=[]; blds=[]; occ=np.zeros((N*2,N*2),bool)  # 10 m occupancy
def hat(x,z): g=G2(np.array([x,z])); return float(samp(h,np.array([[g[0]]]),np.array([[g[1]]]))[0,0])
apm2=apmask; tanm=cv2.GaussianBlur(np.hypot(*slope(h)),(0,0),1.2)
def free(x,z,r=1):
    g=G2(np.array([x,z])); i,j=int(round(g[0])),int(round(g[1]))
    if not(2<i<N-3 and 2<j<N-3) or h[j,i]<2.2 or wet[j,i] or apm2[j,i]>0.5 or tanm[j,i]>0.22 or river[j-1:j+2,i-1:i+2].any(): return False
    a,b=int((x/10)+N),int((z/10)+N); return not occ[b-r:b+r+1,a-r:a+r+1].any()
def put(x,z,r=1): a,b=int((x/10)+N),int((z/10)+N); occ[b-r:b+r+1,a-r:a+r+1]=True
def mark(P):
    for p,q_ in zip(P[:-1],P[1:]):
        for t in np.linspace(0,1,max(2,int(np.hypot(*(q_-p))/6))): c=p+(q_-p)*t; occ[int(c[1]/10+N),int(c[0]/10+N)]=True
for r in RD: mark(r)
for t in towns:
    big=t['r']>1000; c=np.array([t['x'],t['z']]); best=None
    for r in RD:
        d=np.hypot(*(r-c).T); k=int(d.argmin())
        if best is None or d[k]<best[0]: a=r[min(k+2,len(r)-1)]-r[max(k-2,0)]; best=(d[k],np.arctan2(a[1],a[0]))
    th=best[1]; e1=np.array([np.cos(th),np.sin(th)]); e2=np.array([-e1[1],e1[0]]); sp=(130,105) if big else (120,70); n1,n2=int(t['r']/sp[0])+1,int(t['r']/sp[1])+1; loc=[]
    for ax,(ea,eb,na,nb,sa_,sb_) in enumerate(((e1,e2,n1,n2,*sp),(e2,e1,n2,n1,sp[1],sp[0]))):
        for i in range(-nb,nb+1):
            if not big and (i%2) and ax==1: continue
            run=[]
            for u in np.arange(-t['r'],t['r']+1,20.):
                wob=18*np.sin(u/170.+i*1.3)*(0 if big else 1); p=c+ea*u+eb*(i*sb_+wob); rad=np.hypot(*(p-c)); lim=t['r']*(0.80+0.20*np.sin(np.arctan2(p[1]-c[1],p[0]-c[0])*3+t['x']))
                g=G2(p); a_,b_=int(round(g[0])),int(round(g[1])); ok=rad<lim and 2<a_<N-3 and 2<b_<N-3 and h[b_,a_]>2.0 and not wet[b_,a_] and apm2[b_,a_]<0.5 and tanm[b_,a_]<0.2 and not river[b_,a_]
                if ok: run.append(p)
                if (not ok or u>=t['r']) and run:
                    if len(run)>=4: loc.append(np.array(run))
                    run=[]
    for s_ in loc: mark(s_); streets.append(s_)
    for s_ in loc:
        step=30 if big else 24
        d=np.r_[0,np.cumsum(np.hypot(*np.diff(s_,axis=0).T))]
        for u in np.arange(12,d[-1]-8,step):
            p=np.array([np.interp(u,d,s_[:,i]) for i in (0,1)]); k=min(len(s_)-2,int(np.searchsorted(d,u))-0); tv=s_[min(k+1,len(s_)-1)]-s_[max(k-1,0)]; an=np.arctan2(tv[1],tv[0]); nv=np.array([-np.sin(an),np.cos(an)]); rad=np.hypot(*(p-c))/t['r']
            for sd in (-1,1):
                if rng.random()<0.12+0.25*rad*(not big): continue
                core=big and rad<0.42; mid=big and rad<0.72
                if core: w,dp=rng.uniform(22,30),rng.uniform(20,28); hh=rng.choice([24,32,44,60,84,110,140],p=[.18,.22,.22,.16,.11,.07,.04])*(1.25-rad); ty=2; off=dp/2+11; r_=1
                elif mid: w,dp=rng.uniform(14,24),rng.uniform(12,16); hh=rng.uniform(11,20); ty=1; off=dp/2+10; r_=1
                else: w,dp=rng.uniform(9,14),rng.uniform(8,10.5); hh=rng.uniform(5.2,7.6); ty=0; off=dp/2+9+rng.uniform(0,6); r_=0
                b=p+nv*sd*off
                if free(b[0],b[1],r_): put(b[0],b[1],r_); blds.append((b[0],b[1],an+(0 if sd>0 else np.pi),ty,w,dp,hh,rng.integers(0,256)))
# scattered farms
fl=(tan<0.09)&(h>4)&(h<240); ys,xs=np.where(fl[::9,::9]); sel=rng.permutation(len(ys))[:900]
for k in sel:
    x,z=W(xs[k]*9)+rng.uniform(-60,60),W(ys[k]*9)+rng.uniform(-60,60)
    if rng.random()<0.5 and free(x,z,3):
        a=rng.uniform(0,np.pi); put(x,z,3); blds.append((x,z,a,0,12,9,6.5,rng.integers(0,256))); blds.append((x+24*np.cos(a+1.2),z+24*np.sin(a+1.2),a,3,24,12,7,rng.integers(0,256)))
print('streets',len(streets),'buildings',len(blds))
# ---- smooth coastline contour
lm=cv2.GaussianBlur((h>0.4).astype('f4'),(0,0),1.5); sdf=np.where(lm>0.5,ndi.distance_transform_edt(lm>0.5),-ndi.distance_transform_edt(lm<=0.5))*C; near=np.exp(-(sdf/75.)**2)*(apmask<0.5)*(~wet)
tgt=np.where(sdf>0,np.clip(sdf*0.05,0.5,9),np.clip(sdf*0.05,-9,-0.9)); hb2=cv2.GaussianBlur(np.where((h>9)|(h<-9),h,h*0.4+tgt*0.6).astype('f4'),(0,0),1.35); hb2=np.where((sdf>0)&(hb2<0.5),0.5,np.where((sdf<=0)&(hb2>-0.7),-0.7,hb2)); h=(h*(1-near)+hb2*near).astype('f4'); coastd=ndi.distance_transform_edt(h>0.4)*C
# ---- open sea channel into the west fjord (this is where the bridge goes)
cx_=np.array([60,120,170,205,235,262,300]); cz_=np.array([1118,1121,1122,1124,1128,1132,1142]); hw_=np.array([700,560,260,120,125,190,330.]); m=np.ones((N,N),bool); wv_=np.zeros((N,N),'f4')
tt=np.linspace(0,1,900); px_=np.interp(tt*(len(cx_)-1),range(len(cx_)),cx_); pz_=np.interp(tt*(len(cx_)-1),range(len(cx_)),cz_); pw_=np.interp(tt*(len(cx_)-1),range(len(cx_)),hw_)
for a_,b_,c_ in zip(px_,pz_,pw_): m[int(round(b_)),int(round(a_))]=False; wv_[int(round(b_)),int(round(a_))]=c_
dd,ix=ndi.distance_transform_edt(m,return_indices=True); dd*=C; ww=cv2.GaussianBlur(wv_[ix[0],ix[1]],(0,0),2)*(1+0.10*noise(120,77)); q_=dd-ww; ch=np.where(q_<0,np.maximum(-26,q_*0.24)-1.2,0.8+q_*0.62); h=np.where(q_<260,np.minimum(h,np.where(q_>0,ch+np.maximum(0,h-ch)*ss(20,260,q_),ch)),h).astype('f4'); coastd=ndi.distance_transform_edt(h>0.4)*C
# ---- land cover
gx,gy=slope(h); tan=np.hypot(gx,gy); n1,n2,n3=noise(24,21),noise(90,22),noise(400,23,2); sm1=cv2.GaussianBlur(h,(0,0),10)
urb=np.zeros((N,N),'f4')
for b in blds:
    if b[3] in(0,1,2): g=G2(np.array(b[:2])); urb[int(g[1]),int(g[0])]+=(0.6 if b[3]==0 else 1.4)
urb=np.clip(cv2.GaussianBlur(urb,(0,0),2.2)*2.6,0,1)
apd=(apmask>0.5)&(ndi.distance_transform_edt(~(river|wet|(h<2)))>2)
farm=ss(0.115,0.06,tan)*ss(3,6,h)*ss(330,190,h+40*n2)*ss(-1.15,-0.65,n1+0.35*n2)*(1-urb)*(1-apd); farm=cv2.GaussianBlur(farm.astype('f4'),(0,0),0.8); farm=ss(0.35,0.7,farm)
tl=1010+90*n1+70*n2; forest=ss(-0.35,0.15,n1*0.55+n2*0.75+n3*0.25+ss(0.10,0.30,tan)*1.25-0.75)*ss(tl+60,tl-160,h)*ss(1.28,0.92,tan+0.10*n3)*ss(3,8,h)*(1-farm)*(1-urb*0.9)*(1-apd)
rd2=ndi.distance_transform_edt(rm)*C; forest*=ss(16,34,rd2); wat=river|wet|(h<0.4); wd=ndi.distance_transform_edt(~wat)*C; forest*=ss(24,60,wd)
forest=cv2.GaussianBlur(forest.astype('f4'),(0,0),0.6)
rock=ss(0.98,1.34,tan+0.16*n3+0.10*n2+0.34*ss(500,1250,h)); lap=h-cv2.GaussianBlur(h,(0,0),3)
snl=1330+120*n1+90*n2-140*(-gy/np.maximum(tan,0.05))*np.clip(tan,0,1); snow=ss(-110,150,h-snl-lap*5)*ss(1.42,0.92,tan+0.08*n3); scree=ss(tl-60,tl+160,h)
# ---- satellite colours (linear light), using the mean colours of the Gemini textures
c=lambda *v: np.array(v,'f4')
gA,gB,gC=c(.105,.150,.036),c(.170,.180,.058),c(.200,.170,.085)
t1=ss(-1.2,1.4,n2+0.4*n3)[...,None]; t2=ss(-0.2,1.8,n1+0.5*n3)[...,None]; col=gA*(1-t1)+gB*t1; col=col*(1-0.35*t2)+gC*0.35*t2
alp=ss(520,1000,h)[...,None]; col=col*(1-alp)+(c(.155,.150,.070)*(1+0.10*n3[...,None]))*alp
sc=c(.185,.170,.142)*(1+0.12*n3[...,None]); s_=(scree*ss(-0.8,0.6,n3+n2*0.6+ss(0.3,0.8,tan)))[...,None]; col=col*(1-s_)+sc*s_
fm=c(.262,.196,.082)*(1+0.10*n2[...,None]); col=col*(1-farm[...,None])+fm*farm[...,None]
fo=c(.038,.055,.022)*(1+0.22*n3[...,None]+0.16*n2[...,None])+c(.020,.012,0)*ss(0.2,1.6,n2)[...,None]; ff=forest[...,None]*0.96; col=col*(1-ff)+fo*ff
rk=(c(.170,.155,.140)*(1+0.18*n3[...,None]))*(1-0.25*ss(0.5,1.6,n2)[...,None]); r_=rock[...,None]; col=col*(1-r_)+rk*r_
col=col*(1-urb[...,None]*0.62)+c(.20,.19,.175)*urb[...,None]*0.62
sd=ss(4.2,1.8,h)*ss(150,50,coastd)*ss(0.5,0.2,tan); ix2=ndi.distance_transform_edt(h<=0.6,return_distances=False,return_indices=True); sd=np.where(h<=0.6,sd[ix2[0],ix2[1]],sd); col=np.where((h<=0.6)[...,None],col[ix2[0],ix2[1]],col); sd=sd[...,None]; col=col*(1-sd)+c(.40,.345,.26)*sd
rb=(ss(46,18,ndi.distance_transform_edt(~river)*C)*(h>1))[...,None]*0.5; col=col*(1-rb)+c(.26,.24,.20)*rb
sn=snow[...,None]; col=col*(1-sn)+c(.74,.79,.86)*sn
rdl=np.clip(1-rd2/16,0,1)[...,None]*0.45; col=col*(1-rdl)+c(.17,.16,.15)*rdl
ao=1.0; 
for sg,k in ((3,0.020),(9,0.0075),(28,0.0028)): ao=ao*np.clip(1+(h-cv2.GaussianBlur(h,(0,0),sg))*k,0.45,1.22)
ao=np.where(h>0,ao,1); col=np.clip(col*ao[...,None],0,1)
enc=lambda c_: np.where(c_<=0.0031308,c_*12.92,1.055*np.maximum(c_,1e-9)**(1/2.4)-0.055)
u8=lambda a: np.clip(a*255+0.5,0,255).astype('u1')
Image.fromarray(u8(enc(col))).save(O+'macro.webp',quality=90,method=6)
cov=np.dstack([forest,farm,np.maximum(urb,0)]).astype('f4'); cov=cv2.resize(cov,(1024,1024),interpolation=cv2.INTER_AREA); Image.fromarray(u8(cov)).save(O+'cover.webp',quality=74,method=6)
# ---- rivers as polylines
rv=[]; seen=np.zeros(N*N,bool); rf=river.ravel(); af=A.ravel(); src=[k for k in np.where(rf)[0]]; ind=np.zeros(N*N,'i4'); np.add.at(ind,rcv[np.array(src)],1); heads=[k for k in src if ind[k]==0]; heads.sort(key=lambda k:-af[k])
for k in heads:
    p=[k]
    while True:
        seen[k]=True; r=rcv[k]
        if r==k or r<0: break
        p.append(r)
        if seen[r] or h.ravel()[r]<-1.5: break
        k=r
    if len(p)<8: continue
    p=np.array(p); P=np.stack([W(p%N),W(p//N)],1); wdt=np.clip(7+7.5*np.sqrt(af[p]/1e6),16,64); Q=np.pad(P,((5,5),(0,0)),mode='edge'); g=np.exp(-np.arange(-5,6)**2/10.); g/=g.sum(); S=np.stack([np.convolve(Q[:,i],g,'valid') for i in (0,1)],1); S[0]=P[0]; S[-1]=P[-1]; S=S[::2] if len(S)%2 else np.vstack([S[::2],S[-1:]]); ws=np.interp(np.linspace(0,1,len(S)),np.linspace(0,1,len(wdt)),wdt); rv.append(np.column_stack([S,ws]))
print('rivers',len(rv),'pts',sum(map(len,rv)))
# ---- pack: heights (0.1 m near sea level growing to ~0.7 m on peaks), then everything else
z=np.where(lake,lvl,np.where(crater,vlvl,h)); QH=lambda v: np.sign(v)*np.where(np.abs(v)<100,np.abs(v)*10,1000+(np.sqrt(np.maximum(np.abs(v),100)/100)-1)*3000)
qv=np.round(QH(z)).astype('i4'); inv=lambda q_: np.sign(q_)*np.where(np.abs(q_)<=1000,np.abs(q_)/10,100*((np.abs(q_)-1000)/3000+1)**2); print('height error max %.2f m'%np.abs(inv(qv)-z).max(),'range',qv.min(),qv.max())
P=np.pad(qv,((1,0),(1,0))); pred=P[1:,:-1]+P[:-1,1:]-P[:-1,:-1]; rs=qv-pred; zz=np.where(rs>=0,rs*2,-rs*2-1).astype('u4').ravel(); lo=np.where(zz<255,zz,255).astype('u1'); esc=zz[zz>=255].astype('<u4')
def defl(b): o=zlib.compressobj(9,zlib.DEFLATED,-15,9,zlib.Z_DEFAULT_STRATEGY); return o.compress(b)+o.flush()
lakes=np.zeros((N,N),'u1'); lakes[lake]=1; lakes[crater]=2; lk=np.packbits(lakes>0)
blob=struct.pack('<II',len(lo),len(esc))+lo.tobytes()+esc.tobytes()+lk.tobytes(); cz=defl(blob); open(O+'height.bin','wb').write(cz); print('height.bin MB %.2f'%(len(cz)/1e6))
b=np.array(blds,dtype='f8'); n=len(b); bb=np.zeros(n,dtype=[('x','<i2'),('z','<i2'),('r','u1'),('t','u1'),('w','u1'),('d','u1'),('h','u1'),('s','u1')]); bb['x']=np.round(b[:,0]);bb['z']=np.round(b[:,1]);bb['r']=np.round((b[:,2]%(2*np.pi))/(2*np.pi)*256)%256;bb['t']=b[:,3];bb['w']=np.round(b[:,4]*4);bb['d']=np.round(b[:,5]*4);bb['h']=np.clip(np.round(b[:,6]*1.5),1,255);bb['s']=b[:,7]
def pl(L,w=False): return [np.round(p).astype(int).ravel().tolist() for p in L]
pk=np.unravel_index(h.argmax(),h.shape)
J=dict(airports=airports,towns=[{k:v for k,v in t.items() if k!='g'} for t in towns],roads=pl([r[::2] if len(r)%2 else np.vstack([r[::2],r[-1:]]) for r in RD]),streets=pl([np.vstack([s_[::3],s_[-1:]]) if (len(s_)-1)%3 else s_[::3] for s_ in streets]),rivers=pl(rv),peak=[round(float(W(pk[1]))),round(float(W(pk[0]))),round(float(h.max()))],volcano=[round(float(W(vcx))),round(float(W(vcy))),round(float(vrim)),round(float(vlvl))],lake=[round(float(W(np.where(lake)[1].mean()))),round(float(W(np.where(lake)[0].mean()))),round(lvl)],buildings=base64.b64encode(defl(bb.tobytes())).decode())
json.dump(J,open(O+'world.json','w'),separators=(',',':'),ensure_ascii=False); import os; print('world.json KB',os.path.getsize(O+'world.json')//1024,'macro KB',os.path.getsize(O+'macro.webp')//1024,'cover KB',os.path.getsize(O+'cover.webp')//1024)
np.savez(D+'s2.npz',h=z.astype('f4'),lake=lake|crater,river=river); 
nz=1/np.sqrt(1+gx*gx+gy*gy); sh=np.clip((gx*0.6+gy*0.6+0.62)*nz,0,1.4)[...,None]; im=enc(np.clip(col*(0.35+1.5*sh),0,1)); im=np.where(((h<0)|wet)[...,None],c(.10,.26,.36)*(1-0.75*np.clip(-h/50,0,1)[...,None]),im); im=(im[...,::-1]*255).astype('u1').copy()
for r in rv: cv2.polylines(im,[np.round(G2(r[:,:2])).astype('i4')],False,(150,120,60),2)
cv2.imwrite(D+'full.png',im); v=cv2.resize(im,(1024,1024),interpolation=cv2.INTER_AREA)
for a in airports: cx,cy=(a['x']/C+N/2)/2,(a['z']/C+N/2)/2; l=a['len']/80; ca,sa=np.cos(np.radians(a['hdg'])),np.sin(np.radians(a['hdg'])); cv2.line(v,(int(cx-l*ca),int(cy-l*sa)),(int(cx+l*ca),int(cy+l*sa)),(0,0,255),3); cv2.putText(v,a['code'],(int(cx)+8,int(cy)),0,0.45,(0,0,255),1)
for t in towns: cv2.putText(v,t['name'],(int((t['x']/C+N/2)/2)+6,int((t['z']/C+N/2)/2)),0,0.36,(255,255,255),1)
cv2.imwrite(D+'v2.jpg',v)
