# Turns the Gemini images into game-ready textures (seamless tiles, keyed sprites).
import os; ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import numpy as np, cv2
from scipy import ndimage as ndi
from PIL import Image
A=ROOT+'/art/'; O=ROOT+'/assets/'
rd=lambda n: cv2.cvtColor(cv2.imread(A+n+'.jpg'),cv2.COLOR_BGR2RGB).astype('f4')/255
lin=lambda c: np.where(c<=0.04045,c/12.92,((c+0.055)/1.055)**2.4)
enc=lambda c: np.where(c<=0.0031308,c*12.92,1.055*np.maximum(c,1e-9)**(1/2.4)-0.055)
def save(n,a,q=82,**k):
    a=np.clip(a*255+0.5,0,255).astype('u1'); Image.fromarray(a).save(O+n,quality=q,method=6,**k)
rng=np.random.default_rng(3)
def pnoise(n,cells):
    r=np.zeros((n,n),'f4'); amp=1
    for c in cells:
        g=rng.normal(size=(c,c)).astype('f4'); g=np.pad(g,3,mode='wrap'); z=cv2.resize(g,None,fx=n/c,fy=n/c,interpolation=cv2.INTER_CUBIC); p=int(round(3*n/c)); r+=amp*z[p:p+n,p:p+n]; amp*=0.6
    return r
def tile(img,n,flat=0.8,soft=0.05):
    img=cv2.resize(img,(n,n),interpolation=cv2.INTER_AREA); L=lin(img)
    lo=cv2.GaussianBlur(np.pad(L,((n//2,n//2),(n//2,n//2),(0,0)),mode='reflect'),(0,0),n/7)[n//2:-n//2,n//2:-n//2]
    L=L*(1-flat+flat*L.mean((0,1))/lo)
    B=np.roll(L,(n//2,n//2),(0,1)); y,x=np.mgrid[0:n,0:n]/n
    e=np.minimum(np.minimum(x,1-x),np.minimum(y,1-y))
    m=np.clip((e+0.028*pnoise(n,[8,16,32,64])-0.13)/soft+0.5,0,1); m[(e<0.012)]=0; m=m[...,None]
    return L*m+B*(1-m)
K=0.35; means={}
def ratio(name,L):
    mean=L.mean((0,1)); means[name]=mean; return enc(np.clip(L/mean*K,0,1))
c1,c2,c3,c4=rd('cap1'),rd('cap2'),rd('cap3'),rd('cap4'); h=784
src={'grass':c3[:,h:],'forest':c3[:,:h],'rock':c2[:,h:],'snow':c2[:,:h],'sand':c1[:,h:],'scree':c1[:,:h],'asphalt':c4[:,:h]}
strip=np.concatenate([ratio(k,tile(v[4:-4,4:-4],512)) for k,v in src.items()],0)
save('detail.webp',strip,80); print('detail strip',strip.shape)
f=tile(rd('cap5')[2:-2,2:-2],1024,flat=0.5,soft=0.012); save('fields.webp',ratio('fields',f),78)
for k,v in means.items(): print(k,np.round(v,4).tolist())
# cirrus: tileable luminance
ci=rd('cap6').mean(-1); ci=np.clip(ci-0.05,0,1); ci=np.repeat(ci[...,None],3,-1)
t=tile(ci**0.8,512,flat=0.6,soft=0.25)[...,0]; t=enc(np.clip(t/t.max()*1.6,0,1)); save('cirrus.webp',t,70)
# clouds: alpha from brightness, holes filled, shading un-premultiplied
CW,CH=512,340; atlas=np.zeros((CH*3+4,CW*4,2),'f4'); boxes=[]; k=0
for sheet in ('cap10','cap9'):
    im=rd(sheet); H,W=im.shape[:2]; lum=im.max(-1)
    for r in range(2):
        for c in range(3):
            y0,y1=int(H*r/2),int(H*(r+1)/2); x0,x1=int(W*c/3),int(W*(c+1)/3); l=lum[y0:y1,x0:x1].copy()
            l=np.clip(l-0.045,0,1)/0.955
            core=ndi.binary_fill_holes(cv2.GaussianBlur(l,(0,0),2)>0.22); lab,n=ndi.label(core); 
            if n>1: core=lab==(1+np.argmax(ndi.sum(core,lab,range(1,n+1))))
            wi=np.clip((ndi.distance_transform_edt(core)-3)/16,0,1); wi=wi*wi*(3-2*wi)
            E=cv2.GaussianBlur(cv2.dilate(l,np.ones((25,25))),(0,0),7)*0.96+0.02
            a=np.clip(l/np.maximum(E,0.35),0,1); a=a*(1-wi)+wi
            far=ndi.distance_transform_edt(~core); a*=np.clip(1-(far-34)/18,0,1)
            ys,xs=np.where(a>0.03); yy0,yy1,xx0,xx1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
            a=a[yy0:yy1,xx0:xx1]; l=l[yy0:yy1,xx0:xx1]; Ec=E[yy0:yy1,xx0:xx1]; wc=wi[yy0:yy1,xx0:xx1]; sh=np.clip(l*wc+np.maximum(l,Ec)*(1-wc),0,1)
            s=min((CW-24)/a.shape[1],(CH-24)/a.shape[0]); nw,nh=int(a.shape[1]*s),int(a.shape[0]*s)
            a=cv2.resize(a,(nw,nh),interpolation=cv2.INTER_AREA if s<1 else cv2.INTER_CUBIC); sh=cv2.resize(sh,(nw,nh),interpolation=cv2.INTER_AREA if s<1 else cv2.INTER_CUBIC)
            cx,cy=(k%4)*CW+(CW-nw)//2,(k//4)*CH+(CH-nh)//2
            atlas[cy:cy+nh,cx:cx+nw,0]=np.clip(sh,0,1); atlas[cy:cy+nh,cx:cx+nw,1]=np.clip(a,0,1); boxes.append([round(nw/CW,3),round(nh/CH,3)]); k+=1
atlas=atlas[:1024]; al=atlas[...,1]; sh=atlas[...,0]; w=(al>0.02).astype('f4'); fill=cv2.GaussianBlur(sh*w,(0,0),14)/np.maximum(cv2.GaussianBlur(w,(0,0),14),1e-3); sh=np.where(w>0,sh,fill)
save('clouds.webp',np.dstack([sh,sh,sh,al]),78,alpha_quality=88); print('clouds',boxes)
# trees: magenta key with despill
im=rd('cap11'); key=np.clip((np.minimum(im[...,0],im[...,2])-im[...,1])*1.12-0.04,0,1); a=1-key
rgb=(im-(1-a[...,None])*np.array([1,0,1]))/np.maximum(a[...,None],0.15); sp=np.clip(np.minimum(rgb[...,0],rgb[...,2])-rgb[...,1],0,1)*1.7; rgb[...,0]-=sp; rgb[...,2]-=sp; g=rgb[...,1]
XX=np.arange(im.shape[1])[None]; YY=np.arange(im.shape[0])[:,None]; trunk=np.zeros(im.shape[:2],bool)
for tx,tw_ in ((190,16),(505,46),(883,34),(1268,16)): trunk|=(np.abs(XX-tx)<tw_)&(YY>250)
rgb[...,0]=np.where(trunk,rgb[...,0],np.minimum(rgb[...,0],g*1.06+0.01)); rgb[...,2]=np.where(trunk,rgb[...,2],np.minimum(rgb[...,2],g*0.82)); rgb=np.clip(rgb,0,1)
cuts=[(20,362),(312,684),(625,1125),(1115,1440)]; T=np.zeros((512,1024,4),'f4'); asp=[]
lab,n=ndi.label(cv2.GaussianBlur(a,(0,0),2)>0.12)
for i,(x0,x1) in enumerate(cuts):
    sub=a[:,x0:x1].copy(); L=lab[:,x0:x1]; ids=np.bincount(L[L>0].ravel()); sub*=np.maximum(cv2.GaussianBlur((L==ids.argmax()).astype('f4'),(0,0),1.5)>0.05,0)
    ys,xs=np.where(sub>0.3); yy0,yy1,xx0,xx1=ys.min(),ys.max()+1,xs.min(),xs.max()+1; asp.append(round((xx1-xx0)/(yy1-yy0),3))
    c=np.dstack([rgb[yy0:yy1,x0+xx0:x0+xx1]*sub[yy0:yy1,xx0:xx1,None],sub[yy0:yy1,xx0:xx1]]); c=cv2.resize(c.astype('f4'),(244,502),interpolation=cv2.INTER_AREA)
    T[8:510,i*256+6:i*256+250]=c
al=T[...,3]; col=T[...,:3]; un=col/np.maximum(al[...,None],0.02)
w=al; f1=np.stack([cv2.GaussianBlur(col[...,j],(0,0),6)/np.maximum(cv2.GaussianBlur(w,(0,0),6),1e-3) for j in range(3)],-1); f2=np.stack([cv2.GaussianBlur(col[...,j],(0,0),40)/np.maximum(cv2.GaussianBlur(w,(0,0),40),1e-3) for j in range(3)],-1)
t=np.clip(cv2.GaussianBlur(w,(0,0),6)*30,0,1)[...,None]; un=np.where(al[...,None]>0.35,un,f1*t+f2*(1-t))
save('trees.webp',np.dstack([np.clip(un,0,1),al]),84,alpha_quality=90,exact=True); print('tree aspect',asp)
# cockpit: green key
im=rd('cap8')[2:-1,1:-1]; gr=im[...,1]-np.maximum(im[...,0],im[...,2]); a=1-np.clip(gr*1.35-0.05,0,1); a=cv2.GaussianBlur(a,(0,0),0.7); rgb=im.copy(); rgb[...,1]=np.minimum(rgb[...,1],np.maximum(rgb[...,0],rgb[...,2])*1.02); rgb*=np.where(a[...,None]<0.98,a[...,None]**0.5,1)
save('cockpit.webp',np.dstack([rgb,a]),82,alpha_quality=92); print('cockpit',rgb.shape)
# buildings atlas: 4 house facades on top, office grid bottom left, roof tiles / metal bottom right. alpha = lit-window mask
im=rd('cap7'); at=np.zeros((1024,1024,4),'f4')
for i,(x0,x1,y0,y1) in enumerate([(4,361,42,745),(376,724,42,745),(732,1090,42,745),(1097,1452,42,745)]):
    c=cv2.resize(im[y0:y1,x0:x1],(256,512),interpolation=cv2.INTER_AREA); m=np.zeros((512,256),'f4')
    for wy in ([66,200],[288,430],[524,664]):
        for wx in ([56,144],[218,306],[412,516],[574,680],[784,870],[950,1037],[1156,1228],[1322,1394]):
            if wx[0]>=x0 and wx[1]<=x1:
                if wy[0]==524 and wx[0] in (218,574,950,1156): continue
                a0,a1=int((wx[0]+5-x0)/(x1-x0)*256),int((wx[1]-5-x0)/(x1-x0)*256); b0,b1=int((wy[0]+5-y0)/(y1-y0)*512),int((wy[1]-6-y0)/(y1-y0)*512); m[b0:b1,a0:a1]=1
    at[:512,i*256:(i+1)*256,:3]=c; at[:512,i*256:(i+1)*256,3]=m*(c.mean(-1)<0.62)
tw=c4[:,784:]; tw=cv2.resize(tw[2:,2:],(512,512),interpolation=cv2.INTER_AREA); m=np.zeros((512,512),'f4')
for r in range(8):
    for c in range(8):
        x=int((796-784+c*97.7)/784*512)+2; y=int((24+r*95.4)/784*512)+2; m[y:y+44,x:x+47]=1
at[512:,:512,:3]=tw; at[512:,:512,3]=m
yy,xx=np.mgrid[0:256,0:256]; rows=(yy//12); off=(rows%2)*7; sh=0.72+0.28*np.clip(((yy%12)/12),0,1)-0.18*(((xx+off)%14)<1.5); n=cv2.GaussianBlur(rng.normal(size=(256,256)).astype('f4'),(0,0),5)*3
at[512:768,512:768,:3]=(sh+n*0.25)[...,None]*np.array([0.62,0.62,0.62])
rib=0.80+0.16*np.sin(xx/256*2*np.pi*24)+n*0.12; at[512:768,768:,:3]=rib[...,None]*np.array([0.80,0.82,0.84])
at[768:,512:,:3]=(0.62+0.25*cv2.GaussianBlur(rng.normal(size=(256,512)).astype('f4'),(0,0),3))[...,None]*np.array([0.72,0.72,0.70])
save('buildings.webp',np.clip(at,0,1),82,alpha_quality=80,exact=True)
save('loading.webp',cv2.resize(rd('cap12')[1:-1,1:-1],(1280,720),interpolation=cv2.INTER_AREA),74)
