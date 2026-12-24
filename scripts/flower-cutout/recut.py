"""BiRefNet（邊緣乾淨）＋ ISNet（認得白花瓣）合成遮罩，不再從邊緣剝色。"""
import sys,json,os
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as nd
A=os.path.dirname(os.path.abspath(__file__))+'/'
OV=json.load(open(A+'override.json')) if os.path.exists(A+'override.json') else {}
S8=np.ones((3,3))
def lab(rgb): return cv2.cvtColor(rgb.astype(np.float32)/255,cv2.COLOR_RGB2LAB).astype(float)
def bgmodel(rgb,a):
    """卡片底色：用遮罩外（離植物遠一點）的像素，往內插補"""
    out=(a<0.02)&(nd.distance_transform_edt(a<0.1)>10); 
    w=nd.gaussian_filter(out.astype(float),25); L=lab(rgb)
    return np.dstack([nd.gaussian_filter(np.where(out,L[...,k],0),25)/(w+1e-4) for k in range(3)]),L
def fringe(a,L,k,ov):
    """葉子、莖的深色輪廓外側黏著的米白色窄條（紙影）：和外面相連、很窄、內側貼著綠色或深色輪廓的才拿掉"""
    H,W=a.shape; m=a>.5
    pale=(L[...,0]>62)&(L[...,1]>-4)&(L[...,1]<14)&(L[...,2]<27)&(L[...,2]>2.5)
    for x0,y0,x1,y1 in ov.get('nopeel',[]): pale[y0:y1,x0:x1]=False
    out=~m; z=out|(pale&m); gl,_=nd.label(z,S8); r=(gl==gl[0,0])&m
    lb,n=nd.label(r,S8); hard=m&(((L[...,1]<-5)&(L[...,0]<76))|(L[...,0]<52)); rm=np.zeros((H,W),bool); ob=nd.find_objects(lb)
    for i in range(1,n+1):
        sl=tuple(slice(max(0,o.start-6),o.stop+6) for o in ob[i-1]); c=lb[sl]==i; ar=int(c.sum())
        if ar<14: continue
        th=nd.distance_transform_edt(np.pad(c,1))[1:-1,1:-1].max(); ring=nd.binary_dilation(c,S8,iterations=3)&m[sl]&~c
        if not ring.sum(): continue
        f=(hard[sl]&ring).sum()/ring.sum()
        fd=((L[...,0]<56)[sl]&ring).sum()/ring.sum()
        if (2<=th<=ov.get('fth',9) and f>.62) or (th<2 and ar>=20 and f>.62 and fd>.4): rm[sl]|=c
    return rm
FR={}
def cut(fid,st,log=True):
    k=f'{fid}-{st}'; ov=OV.get(k,{})
    rgb=np.array(Image.open(f'{A}raw/{k}.png').convert('RGB')).astype(float)
    I=np.array(Image.open(f'{A}raw/{k}-i.png').convert('L')).astype(float)/255
    bp=f'{A}raw/{k}-b.png'; B=np.array(Image.open(bp).convert('L')).astype(float)/255 if os.path.exists(bp) and st>1 else np.clip((I-.25)/.55,0,1)
    H,W=B.shape
    if st>0:
        ylim=ov.get('ylim',518); B[ylim:]=0; I[ylim:]=0
    a=B.copy(); bg,L=bgmodel(rgb,np.maximum(B,(I>.5)*1.))
    dist=np.sqrt(((L-bg)**2).sum(2)); notes=[]
    # 主體
    m=a>.5; lb,n=nd.label(m,S8)
    if not n: return None
    sz=nd.sum(m,lb,range(1,n+1)); main=int(np.argmax(sz))+1
    # 開口處漏掉的花瓣
    miss=(I>.62)&(a<.5); miss=nd.binary_opening(miss,S8,iterations=4); ml,mn=nd.label(miss,S8)
    for i in range(1,mn+1):
        r=ml==i; ar=r.sum()
        if ar<150: continue
        touch=(nd.binary_dilation(r,S8,iterations=6)&(lb==main)).any()
        d=dist[r].mean(); y,x=[int(v.mean()) for v in np.where(r)]
        ok=touch and d>ov.get('dmin',5) and not any(abs(x-p[0])<p[2] and abs(y-p[1])<p[2] for p in ov.get('noadd',[]))
        notes.append(f'open {x},{y} a{ar} d{d:.1f} {"ADD" if ok else "-"}')
        if ok: a=np.maximum(a,nd.gaussian_filter(nd.binary_dilation(r,S8,iterations=4).astype(float),1.2)*(np.maximum(I,.0)>.35))
    # 破洞
    m=a>.5; ho=nd.binary_fill_holes(m)&~m; hl,hn=nd.label(ho)
    for i in range(1,hn+1):
        r=hl==i; ar=r.sum()
        if ar<6: a[r]=1; continue
        core=nd.binary_erosion(r,iterations=2); core=core if core.any() else r
        iv=I[core].mean(); d=dist[core].mean(); y,x=[int(v.mean()) for v in np.where(r)]
        ok=iv>.42 or (ar<60)
        if any(abs(x-p[0])<=p[2] and abs(y-p[1])<=p[2] for p in ov.get('fill',[])): ok=True
        if any(abs(x-p[0])<=p[2] and abs(y-p[1])<=p[2] for p in ov.get('gap',[])): ok=False
        if ar>=40: notes.append(f'hole {x},{y} a{ar} i{iv:.2f} d{d:.1f} {"FILL" if ok else "-"}')
        if ok: a=np.maximum(a,nd.binary_dilation(r,S8,iterations=3)*1.)
    for x0,y0,x1,y1 in ov.get('erase',[]): a[y0:y1,x0:x1]=0
    for poly in ov.get('poly+',[]):
        t=np.zeros((H,W),np.uint8); cv2.fillPoly(t,[np.array(poly,np.int32)],1); a=np.maximum(a,nd.gaussian_filter(t.astype(float),1))
    for poly in ov.get('poly-',[]):
        t=np.zeros((H,W),np.uint8); cv2.fillPoly(t,[np.array(poly,np.int32)],1); a=a*(1-nd.gaussian_filter(t.astype(float),.8))
    if st>1:
        rm=fringe(a,L,k,ov); FR[k]=rm; a[nd.binary_dilation(rm,iterations=1)&(L[...,0]>45)]=0
        if rm.sum()>60: notes.append(f'fringe {int(rm.sum())}')
    for key,top in (('pale-',90),('cream-',101)):   # 範圍內只拿掉米、灰色的紙影（不動有顏色的花瓣和葉子）
        for poly in ov.get(key,[]):
            t=np.zeros((H,W),np.uint8); cv2.fillPoly(t,[np.array(poly,np.int32)],1); t=t>0; LS=nd.gaussian_filter(L,(1,1,0))
            q=t&(LS[...,2]<27)&(LS[...,2]>1.5)&(LS[...,1]>-9)&(LS[...,1]<10.5)&(LS[...,0]<top)&(LS[...,0]>42)&(a>.3)
            q=nd.binary_closing(nd.binary_opening(q,S8),S8,iterations=3)&t; ql,qn=nd.label(q,S8)
            for i in range(1,qn+1):
                if (ql==i).sum()<40: q[ql==i]=False
            a=a*(1-np.clip(nd.gaussian_filter(nd.binary_dilation(q,S8,iterations=1).astype(float),.8)*1.2,0,1))
    for poly in ov.get('paint',[]):   # 葉面上的白痕：用周圍顏色補
        t=np.zeros((H,W),np.uint8); cv2.fillPoly(t,[np.array(poly,np.int32)],1); q=nd.binary_dilation((t>0)&(L[...,0]>72)&(L[...,1]>-14),S8,iterations=5)
        rgb=cv2.inpaint(rgb.astype(np.uint8),q.astype(np.uint8),5,cv2.INPAINT_TELEA).astype(float); L=lab(rgb)
    for x0,y0,x1,y1,w,col in ov.get('stroke',[]):   # 補一小段花梗
        t=np.zeros((H*4,W*4),np.uint8); cv2.line(t,(x0*4,y0*4),(x1*4,y1*4),1,w*4,cv2.LINE_8); t=cv2.resize(t.astype(np.float32),(W,H),interpolation=cv2.INTER_AREA); n0=(t>.4)&(a<.5); rgb[n0]=col; a=np.maximum(a,t)
    # 連通
    m=a>.4; lb,n=nd.label(m,S8); sz=nd.sum(m,lb,range(1,n+1)); main=int(np.argmax(sz))+1
    dm=nd.distance_transform_edt(lb!=main); keep=[main]
    ob=nd.find_objects(lb)
    for i in range(1,n+1):
        if i==main or sz[i-1]<120: continue
        dd=dm[lb==i].min(); ok=dd<ov.get('near',30)
        x0,x1=ob[i-1][1].start,ob[i-1][1].stop; c=lb==i; chev=(x0<46 or x1>W-46) and sz[i-1]<1800 and (L[...,1][c].mean()>6) and (L[...,2][c].mean()>18)  # 流程圖的箭頭
        ok=ok and not chev and not any(abs(x0-p[0])<9 and abs(ob[i-1][0].start-p[1])<9 for p in ov.get('drop',[]))
        notes.append(f'comp {ob[i-1][1].start},{ob[i-1][0].start} a{int(sz[i-1])} dist{dd:.0f} {"KEEP" if ok else "-"}')
        if ok: keep.append(i)
    a=a*nd.binary_dilation(np.isin(lb,keep),iterations=3)
    if st==1:   # 幼苗沒有白花瓣：和外面相連的米色殘邊可以安心拿掉
        cream=(L[...,0]>58)&(L[...,1]>-2)&(L[...,2]<24)&(np.arange(H)[:,None]<np.where((a>.5).any(1))[0].max()-52)
        for x0,y0,x1,y1 in ov.get('nopeel',[]): cream[y0:y1,x0:x1]=False
        out=a<.5; gl,_=nd.label(out|cream,S8); a=np.where(cream&(gl==gl[0,0]),0,a)
    # 貼在邊緣、顏色等於底色的陰影條：兩個模型都不太確定的才拿掉
    # 邊緣內縮半個像素、柔化，半透明處改用內側實心像素的顏色（不帶底色）
    a=np.clip((nd.gaussian_filter(a,.7)-.5)*1.7+.42,0,1)
    solid=nd.binary_erosion(a>.97,iterations=2)
    if solid.any():
        ix=nd.distance_transform_edt(~solid,return_distances=False,return_indices=True)
        far=nd.distance_transform_edt(~solid)
        t=np.clip(a,0,1)[...,None]; rep=rgb[ix[0],ix[1]]
        rgb=np.where((far<=5)[...,None],rgb*(t**2)+rep*(1-t**2),np.where(a[...,None]<.9,rep,rgb))
    if log: print(k,'|',' ; '.join(notes),flush=True)
    return Image.fromarray(np.dstack([rgb,a*255]).clip(0,255).astype(np.uint8),'RGBA')
if __name__=='__main__':
    os.makedirs(A+'cut',exist_ok=True)
    for fid in sys.argv[2].split(','):
        for st in map(int,sys.argv[1]):
            if (st<2 or os.path.exists(f'{A}raw/{fid}-{st}-b.png')) and os.path.exists(f'{A}raw/{fid}-{st}-i.png'):
                o=cut(fid,st)
                if o: o.save(f'{A}cut/{fid}-{st}.png')
