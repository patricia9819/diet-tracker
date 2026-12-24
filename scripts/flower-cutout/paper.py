"""紙雕風的莖葉：用筆畫（中心線＋粗細）畫出形狀，左上受光、右下暗邊，跟原圖的畫法一致。4 倍超取樣。"""
import numpy as np, cv2
from scipy import ndimage as nd
SS=4
def bez(P,n=60):
    P=np.array(P,float); t=np.linspace(0,1,n)[:,None]
    if len(P)==2: return P[0]*(1-t)+P[1]*t
    if len(P)==3: return P[0]*(1-t)**2+2*P[1]*t*(1-t)+P[2]*t**2
    return P[0]*(1-t)**3+3*P[1]*t*(1-t)**2+3*P[2]*t*t*(1-t)+P[3]*t**3
class Layer:
    def __init__(s,w,h): s.w,s.h=w,h; s.m=np.zeros((h*SS,w*SS),np.uint8)
    def stroke(s,pts,rad):
        """pts: n×2；rad: 粗細（半徑）沿著 0–1 的節點值"""
        n=len(pts); r=np.interp(np.linspace(0,1,n),np.linspace(0,1,len(rad)),rad)
        for i in range(n-1):
            k=max(2,int(np.hypot(*(pts[i+1]-pts[i]))*SS/1.5))
            for u in np.linspace(0,1,k,endpoint=i==n-2):
                x,y=(pts[i]*(1-u)+pts[i+1]*u)*SS; cv2.circle(s.m,(int(x*16),int(y*16)),int((r[i]*(1-u)+r[i+1]*u)*SS*16),255,-1,cv2.LINE_AA,4)
    def render(s,base,hi,lo,line,seed=0,edge=2.6,lw=1.15):
        ys=np.where(s.m.any(1))[0]; xs=np.where(s.m.any(0))[0]; y0=max(0,(ys.min()//SS-3)*SS); y1=min(s.m.shape[0],(ys.max()//SS+4)*SS); x0=max(0,(xs.min()//SS-3)*SS); x1=min(s.m.shape[1],(xs.max()//SS+4)*SS)
        M=(s.m[y0:y1,x0:x1]/255.).astype(np.float32); B=M>.5; D=nd.distance_transform_edt(B)/SS; G=cv2.GaussianBlur(M,(0,0),SS*2.0); gx=cv2.Sobel(G,cv2.CV_64F,1,0); gy=cv2.Sobel(G,cv2.CV_64F,0,1); q=np.hypot(gx,gy)+1e-6
        l=(gx*.62+gy*.78)/q          # 朝左上的邊 = 1，朝右下 = -1
        l=cv2.GaussianBlur(l,(0,0),SS*.7); e=np.exp(-D/edge)[...,None]; H,W=M.shape
        base,hi,lo,line=[np.array(c,float) for c in (base,hi,lo,line)]
        rng=np.random.default_rng(seed); t=cv2.resize(rng.normal(0,1,(H//90+2,W//90+2)),(W,H),interpolation=cv2.INTER_CUBIC)[...,None]*3.0
        yy=np.linspace(1.04,.93,H)[:,None,None]; c=np.broadcast_to(base,(H,W,3))*yy+t
        c=c+(hi-c)*np.clip(l,0,1)[...,None]*e*.95; c=c+(lo-c)*np.clip(-l,0,1)[...,None]*e*.85
        o=np.clip(1.25-D/lw,0,1)*np.clip(.30-l*.75,.10,1); c=c+(line-c)*(o[...,None])
        a=M; r=np.dstack([c*a[...,None],a[...,None]*255]); r=cv2.resize(r,((x1-x0)//SS,(y1-y0)//SS),interpolation=cv2.INTER_AREA)
        al=r[...,3:]/255; o=np.zeros((s.h,s.w,4)); o[y0//SS:y1//SS,x0//SS:x1//SS]=np.dstack([r[...,:3]/np.maximum(al,1e-4),al[...,0]]); return o
def over(dst,src,shadow=0.0):
    """dst、src：RGB 0–255＋alpha 0–1。shadow：src 投在 dst 上的紙影"""
    if shadow:
        s=cv2.GaussianBlur(np.roll(np.roll(src[...,3],2,0),1,1),(0,0),1.8)[...,None]*shadow; dst=dst.copy(); dst[...,:3]=dst[...,:3]*(1-s)+np.array([70,84,46.])*s
    a=src[...,3:]; b=dst[...,3:]; o=a+b*(1-a); c=(src[...,:3]*a+dst[...,:3]*b*(1-a))/np.maximum(o,1e-4); return np.dstack([c,o[...,0]])
def feather(L,P,sides,ln,wd,rib=(3.4,2.2),start=.34,end=.80,spread=46,tip=1.0,curl=8):
    """羽狀葉：主脈 P（貝茲）、sides 對小葉"""
    R=bez(P,80); L.stroke(R[:int(79*.985)],[rib[0],rib[0]*.86,rib[1]]); T=np.gradient(R,axis=0); T/=np.hypot(*T.T)[:,None]
    ts=np.linspace(start,end,sides)
    for i,t in enumerate(ts):
        for sd in (-1,1):
            u=min(.97,t+(.045 if sd>0 else 0)); k=int(u*79); d=T[k]; w=i/max(1,sides-1); g=np.radians(spread*(1-.12*w))*sd; l=ln*(1-.10*abs(w-.3)-.34*max(0,w-.3)); v=np.array([d[0]*np.cos(g)-d[1]*np.sin(g),d[0]*np.sin(g)+d[1]*np.cos(g)]); nrm=np.array([-v[1],v[0]])*sd
            p0=R[k]; p2=p0+v*l; p1=p0+v*l*.55+nrm*curl*.5; L.stroke(bez([p0,p1,p2-nrm*curl*.25],26),[wd*.42,wd*.62,wd,wd*.98,wd*.72])
    e=R[-1]; d=T[-1]; L.stroke(bez([R[70],e,e+d*ln*.5*tip],20),[rib[1],wd*.8,wd*.95,wd*.7])
