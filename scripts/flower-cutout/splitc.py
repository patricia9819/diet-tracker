"""f85–f104：把原圖切下的整株（植物＋完整土堆）拆成兩層；土堆被莖擋住的地方補滿。"""
import sys,os,json
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree
A=os.path.dirname(os.path.abspath(__file__))+'/'
OV=json.load(open(A+'ovc.json')) if os.path.exists(A+'ovc.json') else {}
S8=np.ones((3,3))
def split(k):
    im=np.array(Image.open(f'{A}craw/{k}.webp').convert('RGBA')); rgb=im[...,:3].copy(); a=im[...,3]/255.; H,W=a.shape
    ov=OV.get(k,{})
    lab=cv2.cvtColor(rgb.astype(np.float32)/255,cv2.COLOR_RGB2LAB)
    hsv=cv2.cvtColor(rgb,cv2.COLOR_RGB2HSV).astype(float); hue=hsv[...,0]*2; sat=hsv[...,1]/255; L=lab[...,0]
    br=(hue>=8)&(hue<=45)&(sat>.15)&(L<56)&(sat<.7)&(a>.5); br[:int(H*ov.get('low',{1:.62,2:.68,3:.72,4:.79}[int(k[-1])]))]=False
    # 土堆輪廓：左右兩側（離莖遠）每欄最高的土，中間用兩側內插
    cx=W/2; X=np.arange(W); 
    m=nd.binary_opening(br,iterations=3); lb,n=nd.label(m); 
    if not n: return None
    sz=nd.sum(m,lb,range(1,n+1)); m=lb==(int(np.argmax(sz))+1); m=nd.binary_closing(m,S8,iterations=6)
    cols=m.any(0); top=np.where(cols,m.argmax(0),H).astype(float); bot=np.where(cols,H-m[::-1].argmax(0),0)
    hw=ov.get('hw',.17)*W; side=cols&(np.abs(X-cx)>hw)
    # 樣本：兩側土 vs 土堆上方的植物
    ys,xs=np.mgrid[:H,:W]
    x0,x1=X[cols].min(),X[cols].max(); h=np.interp(X,X[cols],H-nd.median_filter(top[cols],9)); w2=int(2*hw)|1
    hc=nd.grey_closing(h,w2); h=np.where(np.abs(X-cx)<hw*1.15,hc,h); h=nd.gaussian_filter1d(np.minimum(h,np.percentile(h[side],99)+W*.03),4); surf=H-h
    soilS=lab[(a>.95)&(ys>surf[None]+6)&(np.abs(xs-cx)>hw)]
    ymin=np.percentile(top[side],3)
    pz=(a>.95)&(ys<ymin-14)&(ys>ymin-14-ov.get('band',.3)*H)&(np.abs(xs-cx)<W*ov.get('pw',.12)); plantS=lab[pz]
    rng=np.random.default_rng(0)
    so=soilS[rng.choice(len(soilS),min(3000,len(soilS)))]; pl=plantS[rng.choice(len(plantS),min(3000,len(plantS)))]
    zone=(a>.4)&(ys>ymin-30); q=lab[zone]
    ds=cKDTree(so).query(q,8)[0].mean(1); dp=cKDTree(pl).query(q,8)[0].mean(1)
    sc=np.zeros((H,W)); sc[zone]=np.clip(ds-dp,-12,12)
    sc=cv2.bilateralFilter(sc.astype(np.float32),9,12,4)
    isS=zone&(sc<ov.get('t',0)); 
    above=ys<surf[None]-3
    dark=(L<27)&zone&~above; isS|=dark
    plant=(a>.3)&~isS&(np.abs(xs-cx)<ov.get('maxw',.2)*W); plant|=(a>.05)&above&~(isS&(ys>surf[None]-26)&(np.abs(xs-cx)<hw)&br)
    near=(ys>surf[None]-34); core=nd.binary_opening(plant&(a>.3),S8,iterations=2); c5=nd.binary_opening(plant&(a>.3),nd.iterate_structure(nd.generate_binary_structure(2,1),ov.get('op',7)))
    core=np.where(near,core&nd.binary_dilation(c5,iterations=1),core); plant&=~near|nd.binary_dilation(c5,iterations=2)
    lb,n=nd.label(core,S8); sz=nd.sum(core,lb,range(1,n+1))
    big=[i+1 for i in range(n) if sz[i]>60 and nd.find_objects(lb)[i][0].start<ymin-10]
    pm=nd.binary_dilation(np.isin(lb,big),S8,iterations=3)&plant
    pm=nd.binary_closing(pm,S8,iterations=2); 
    # 植物透明度：土堆外沿用原本；土堆內用分類（柔邊）
    inside=~above; soft=np.clip(nd.gaussian_filter(pm.astype(float),1.0),0,1)
    pa=np.where(inside,np.minimum(a,np.clip((soft-.35)*2,0,1)),a*nd.binary_dilation(pm,iterations=3))
    keepup=ys<surf[None]-ov.get('up',34); pa=np.where(keepup,a,pa); thin=(ys<surf[None]-4)&~nd.binary_dilation(isS,iterations=1)&(a>.05); tl,tn=nd.label(thin|(pa>.5),S8); tz=nd.sum(thin,tl,range(1,tn+1)); thin&=np.isin(tl,[i+1 for i in range(tn) if tz[i]>150]); pa=np.maximum(pa,np.where(thin,a,0))   # 土面以上只有植物：細線、捲鬚原封不動
    # 土層
    hull=np.zeros((H,W),bool)
    b2=np.interp(X,X[cols],nd.median_filter(bot[cols],5)); hull=(ys>=surf[None])&(ys<b2[None])&(X[None]>=X[cols].min())&(X[None]<=X[cols].max())
    hull|=(isS&~nd.binary_dilation(pm,iterations=2)&(ys>surf[None]-14))
    hull=nd.binary_opening(hull,S8,iterations=2)
    lb,n=nd.label(hull); hull=lb==(int(np.argmax(nd.sum(hull,lb,range(1,n+1))))+1); hull=nd.binary_fill_holes(hull)
    good=hull&isS&~nd.binary_dilation(pm,iterations=5)&(a>.95); hole=hull&~good
    ix=nd.distance_transform_edt(~good,return_distances=False,return_indices=True); srgb=rgb[ix[0],ix[1]].astype(float)
    srgb=np.where(hole[...,None],cv2.GaussianBlur(srgb,(0,0),5),srgb)
    hx=np.where((hole&(np.abs(xs-cx)<hw)).any(0))[0]
    if len(hx):                                   # 用旁邊的土（同樣深度）平移過來補，質感一致
        s0=hx.max()-hx.min()+8
        for sg in (1,-1):
            src=np.roll(good,sg*s0,1)&hole; dep=(ys>surf[None]+5)
            t=nd.gaussian_filter((nd.binary_erosion(src&dep,iterations=2)).astype(float),2)[...,None]
            srgb=srgb*(1-t)+np.roll(rgb,sg*s0,1)*t
    sa=np.clip((nd.gaussian_filter(hull.astype(float),1.2)-.3)*2.2,0,1)
    py=surf[int(cx)]; col=pm[:, int(cx-W*.1):int(cx+W*.1)]; yb=np.where(col.any(1))[0].max()
    P=Image.fromarray(np.dstack([rgb,pa*255]).astype(np.uint8),'RGBA'); G=Image.fromarray(np.dstack([srgb,sa*255]).astype(np.uint8),'RGBA')
    return P,G,round(float((H-yb+3)/H),3)
if __name__=='__main__':
    for fid in sys.argv[1].split(','):
        for st in (1,2,3,4):
            k=f'{fid}-{st}'
            if not os.path.exists(f'{A}craw/{k}.webp'): continue
            r=split(k); 
            if not r: print(k,'none'); continue
            r[0].save(f'{A}new/{k}.png'); r[1].save(f'{A}new/{k}s.png'); json.dump(r[2],open(f'{A}new/{k}.piv','w'))
