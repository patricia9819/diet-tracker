"""左右兩面牆：把每片玻璃的邊（尖拱的圓弧、直的窗框）對準圖裡真正的位置。輸出 m/arch_<牆>.json：{'arch':[多邊形…],'rect':[[x0,y0,x1,y1]…]}
用法：python3 arches.py <left|right>"""
import sys,json,numpy as np,cv2
from PIL import Image
sys.argv,k=['x'],sys.argv[1]; import night2 as Q
N=Q.N; ss=N.ss; H,W=1024,1536; rgb=np.asarray(Image.open(f'out/{k}-base.png').convert('RGB')).astype(np.float32)/255; l,a,b=Q.lab(cv2.GaussianBlur(rgb,(0,0),.5))
cream=ss(l,80,86)*ss(a,2,4)*(1-ss(a,10,13))*(1-ss(b,21,26)); bev=ss(a,7,10)*ss(b,24,29)*(1-ss(l,74,80)); F=np.maximum(np.maximum(cream,bev),ss(l,89.5,93))     # 木頭：奶油色或邊上的棕色斜面
V=cv2.dilate(np.load(f'm/vine_{k}.npy').astype(np.uint8),np.ones((9,9)))>0; Wt=1-V.astype(np.float32)
S=lambda im,p: cv2.remap(im,p[...,0].astype(np.float32),p[...,1].astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
def edge(p,n):
    """p：邊上的點；n：指向木頭那一側。外面是木頭、裡面不是，分數就高"""
    w=S(Wt,p); o=np.mean([S(F,p+n*d) for d in (1.2,2.2,3.4)],0); i=np.mean([S(F,p-n*d) for d in (1.2,2.4,4,6)],0); return float((w*(o-1.15*i)).sum()/max(w.sum(),6)), float(w.mean())
def arc(xb,yb,xa,ya,q):
    """從底 (xb,yb) 到尖 (xa,ya) 的圓弧，q 是鼓出去多少（和「底部垂直的圓弧」比）"""
    A=np.array([xb,yb],float);B=np.array([xa,ya],float);d=B-A;L=np.hypot(*d);dx=abs(xa-xb);R0=(dx*dx+(yb-ya)**2)/(2*dx);s=(R0-np.sqrt(max(R0*R0-L*L/4,0)))*q; nrm=np.array([d[1],-d[0]])/L
    if (nrm[0]>0)==(xa>xb): nrm=-nrm
    R=(L*L/4+s*s)/(2*s); c=(A+B)/2-nrm*(R-s); t0=np.arctan2(*(A-c)[::-1]);t1=np.arctan2(*(B-c)[::-1]); t1=t0+(t1-t0+np.pi)%(2*np.pi)-np.pi; t=np.linspace(t0,t1,40); u=np.stack([np.cos(t),np.sin(t)],1); return c+R*u,u
def fit(x0,x1,y0,y1):
    r=np.random.default_rng(3); p=np.array([x0,x1,(x0+x1)/2,y0,1.,1.]); lim=np.array([7,7,6,9,.35,.35]); best=p.copy()
    def sc(p):
        A,na=arc(p[0],y1,p[2],p[3],p[4]);B,nb=arc(p[1],y1,p[2],p[3],p[5]); (s,wa),(t,wb)=edge(A,na),edge(B,nb); return s*wa+t*wb-.004*(abs(p[4]-1)+abs(p[5]-1))-.0008*abs(p[0]-x0)-.0008*abs(p[1]-x1)
    v=sc(p); z=lim*.6
    for i in range(1100):
        if i%220==219: z*=.5
        c=np.clip(best+r.normal(size=6)*z*(r.random(6)<.5),p-lim,p+lim); u=sc(c)
        if u>v: v,best=u,c
    A,_=arc(best[0],y1,best[2],best[3],best[4]);B,_=arc(best[1],y1,best[2],best[3],best[5]); return best,v,np.vstack([A,B[::-1]])
def line(v0,rng,lo,hi,axis,sgn):
    """直邊：v0 附近找最像的位置。axis 0＝直的（v 是 x）"""
    t=np.arange(lo+4,hi-4,1.5); best=(-9,v0)
    for v in np.arange(v0-rng,v0+rng+.01,.5):
        p=np.stack([np.full_like(t,v),t],1) if axis==0 else np.stack([t,np.full_like(t,v)],1); n=np.array([sgn,0.]) if axis==0 else np.array([0.,sgn]); s,w=edge(p,n); s=s*min(1,w*3)-.003*abs(v-v0)
        if s>best[0]: best=(s,float(v))
    return best[1] if best[0]>.25 else v0
def bow(p,q,h):
    """p→q 的弧線，往左手邊鼓 h px"""
    p,q=np.array(p,float),np.array(q,float); t=np.linspace(0,1,26)[:,None]; d=(q-p)/np.hypot(*(q-p)); n=np.array([d[1],-d[0]]); c=p+(q-p)*t+n*h*4*t*(1-t); g=np.gradient(c,axis=0); g/=np.linalg.norm(g,axis=1,keepdims=True); return c,np.stack([g[:,1],-g[:,0]],1)
def kite(c):
    """兩個尖拱中間的菱形：上、右、下、左四個角＋四條弧"""
    r=np.random.default_rng(5); p=np.array([c,111,c+27,129,c,171,c-27,129,1.5,-3.5,-3.5,1.5],float); lim=np.array([5,5,6,5,5,7,6,5,3,3.5,3.5,3]); best=p.copy()
    def cv(p): P=[(p[0],p[1]),(p[2],p[3]),(p[4],p[5]),(p[6],p[7])]; return [bow(P[i],P[(i+1)%4],p[8+i]) for i in range(4)]
    def sc(p):
        t=0
        for C,n in cv(p): e,w=edge(C[2:-2],n[2:-2]); t+=e*w
        return t-.01*np.abs((p-q0)/lim).sum()
    q0=p.copy(); v=sc(p); z=lim*.6
    for i in range(1500):
        if i%300==299: z*=.5
        u=np.clip(best+r.normal(size=12)*z*(r.random(12)<.35),q0-lim,q0+lim); w=sc(u)
        if w>v: v,best=w,u
    return v,np.vstack([C[:-1] for C,_ in cv(best if v>1.4 else q0)])
out={'arch':[],'rect':[]}; log=[]
for c in N.COL[k]:
    if not c: out['rect']+=[[1192,222,1336,381],[1192,391,1336,655],[1192,666,1336,775]]; continue
    v,poly=kite((c[1]+c[2])/2); out['arch'].append(poly.round(2).tolist()); log.append(('菱形',round((c[1]+c[2])/2),round(float(v),2)))
    for x0,x1 in ((c[0]+(5 if (k,c[0])==('right',195) else 0),c[1]),(c[2],c[3])):
        b1,v,poly=fit(x0,x1,138,209.5)
        if v<.7: poly=np.vstack([arc(x0+.5,209.5,(x0+x1)/2+1,138,1.)[0],arc(x1-.5,209.5,(x0+x1)/2+1,138,1.)[0][::-1]])
        out['arch'].append(poly.round(2).tolist()); log.append((x0,x1,[round(float(q),1) for q in b1[:4]],round(float(v),2)))
        for y0,y1 in (((220,381),(391,655),(666,775)) if k=='left' else ((220,378),(389,775))):
            u0,u1=(b1[0],b1[1]) if v>=.7 else (x0,x1); a0=line(round(u0*2)/2,2.5,y0,y1,0,-1);a1=line(round(u1*2)/2,2.5,y0,y1,0,1);c0=line(y0,4,x0,x1,1,-1);c1=line(y1,4,x0,x1,1,1) if y1<770 else y1; out['rect'].append([a0,c0,a1,c1])
json.dump(out,open(f'm/arch_{k}.json','w')); print(k,log); print([r for r in out['rect']])
z=3; im=Image.fromarray((rgb*255).astype('uint8')).crop((0,100,W,232)).resize((W*z,132*z),Image.LANCZOS); im=np.array(im)
for p in out['arch']: cv2.polylines(im,[((np.array(p)-[0,100])*z).round().astype(np.int32)],True,(20,60,255),1,cv2.LINE_AA)
im=np.vstack([im[:,:W*z//2],im[:,W*z//2:]]); Image.fromarray(im).save(f'ar-{k}.png'); print(im.shape)
