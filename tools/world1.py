# Step 1: shape the eroded terrain (valley floors, coast, seabed, volcano) and find the rivers.
import os; ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import numpy as np, cv2
from scipy import ndimage as ndi
D=ROOT+'/build/world/'; N=2048; C=20.0
ss=lambda a,b,x: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
raw=np.fromfile(D+'height.f32','f4').reshape(N,N); lnd=np.fromfile(D+'land.f32','f4').reshape(N,N)
A=np.fromfile(D+'area.f32','f4').reshape(N,N); rcv=np.fromfile(D+'rcv.i32','i4').reshape(N,N)
h=raw-9.0; h=np.where(lnd>0,h,-1.0)
h=np.where(h>0,h*(1+0.52*ss(120,900,h)),h)
land=h>0
# river network, widening valley floors
riv=(A>5e6)&land
dist,idx=ndi.distance_transform_edt(~riv,return_indices=True); dist*=C
hr=h[idx[0],idx[1]]; Ar=A[idx[0],idx[1]]/1e6
wv=np.clip(50+42*np.sqrt(Ar),60,620)*(0.75+0.5*ss(0.9,0.2,hr/900))
t=ss(wv*0.35,wv*1.7,dist); target=np.minimum(h,hr+1.5+0.012*dist)
h=np.where(land,target*(1-t)+h*t,h)
sm=cv2.GaussianBlur(h,(0,0),2.2); lowflat=ss(70,15,h)*land; h=h*(1-0.75*lowflat)+sm*0.75*lowflat
land=h>0.4
# beaches and seabed
ds=ndi.distance_transform_edt(land)*C
hb=cv2.GaussianBlur(np.maximum(h,0),(0,0),14)
beach=ss(60,20,hb); lim=0.35+0.030*ds; h=np.where(land&(ds<260),np.minimum(h,lim*beach+h*(1-beach)+0*lim),h)
dl,ix=ndi.distance_transform_edt(~land,return_indices=True); dl*=C
st=np.clip(hb[ix[0],ix[1]]/160,0,1); st=cv2.GaussianBlur(st.astype('f4'),(0,0),6)
dep=-(0.8+dl*(0.016+0.16*st)); dep=np.maximum(dep,-60-0.02*dl); h=np.where(land,h,np.maximum(dep,-240))
# volcano crater
cy,cx=[int((v*20480/C)+N/2) for v in ((-0.50+0.01)/0.89,(0.635+0.03)/0.89)]
w=h[cy-60:cy+60,cx-60:cx+60]; p=np.unravel_index(cv2.GaussianBlur(w,(0,0),5).argmax(),w.shape); cy+=p[0]-60; cx+=p[1]-60
yy,xx=np.mgrid[0:N,0:N]; rr=np.hypot(yy-cy,xx-cx)*C; a=np.arctan2(yy-cy,xx-cx); R=300+26*np.sin(a*3+1)+14*np.sin(a*7)
cone=1180-0.62*rr+90*np.sin(a*11+rr*0.004)*np.clip(rr/1500,0,1)*np.clip(1-rr/2600,0,1); near=ss(2600,300,rr)
h=np.where(rr<2600,h*(1-near)+np.maximum(h,cone)*near,h)
rim=float(np.median(h[(rr>R)&(rr<R+30)])); bowl=rim-150+150*(rr/R)**2.2; h=np.where(rr<R*1.02,np.minimum(h,bowl),h); lvl=rim-118
h=h.astype('f4')
print('volcano',cx,cy,'rim',rim,'lake',lvl)
np.savez(D+'s1.npz',h=h.astype('f4'),volc=np.array([cx,cy,rim,lvl]))
def view(h,extra=None,name='v1.jpg'):
    gx=cv2.Sobel(h,cv2.CV_32F,1,0,ksize=3)/160; gy=cv2.Sobel(h,cv2.CV_32F,0,1,ksize=3)/160; nz=1/np.sqrt(1+gx*gx+gy*gy); s=np.clip((gx*0.6+gy*0.6+0.62)*nz,0,1.4)
    t=np.clip(h/2000,0,1); col=np.stack([70+90*t,130+40*t,90+90*t],-1); hi=ss(1250,1600,h)[...,None]; col=col*(1-hi)+250*hi; img=col*(0.25+0.9*s[...,None])
    w=h<0; dd=np.clip(-h/60,0,1)[...,None]; img=np.where(w[...,None],np.array([190,170,70])*(1-dd)+np.array([110,60,20])*dd,img); img[riv&(h>0)]=(220,150,60)
    im=cv2.resize(np.clip(img,0,255).astype('u1'),(1024,1024),interpolation=cv2.INTER_AREA)
    for g in range(0,1024,128): cv2.line(im,(g,0),(g,1023),(255,255,255),1) if 0 else cv2.putText(im,str(g*2),(g,10),0,0.35,(255,255,255),1); cv2.putText(im,str(g*2),(0,g+10),0,0.35,(255,255,255),1)
    if extra: extra(im)
    cv2.imwrite(D+name,im)
view(h); print('max',h.max(),'land km2',(h>0).sum()*C*C/1e6)
