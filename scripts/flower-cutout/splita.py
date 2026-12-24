"""f00–f64：整株（cut/）拆成植物與土堆。土堆畫在莖的前面（莖插進土堆頂端）。
盛開（4）原圖的土被葉子蓋掉大半 → 用同一朵花「成長 75%」的完整土堆，放在莖的正下方。"""
import sys,os,json
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as nd
A=os.path.dirname(os.path.abspath(__file__))+'/'; S8=np.ones((3,3))
OV=json.load(open(A+'ova.json')) if os.path.exists(A+'ova.json') else {}
def load(k): return np.array(Image.open(f'{A}cut/{k}.png').convert('RGBA'))
def soilmask(p,frac):
    rgb=p[...,:3]; a=p[...,3]/255.; hsv=cv2.cvtColor(rgb,cv2.COLOR_RGB2HSV).astype(float); h=hsv[...,0]*2; s=hsv[...,1]/255; v=hsv[...,2]/255
    ys=np.where((a>.5).any(1))[0]; H=ys.max(); y0=H-(H-ys.min())*frac
    b=(((h<=40)|(h>=350))&(s>.25)&(v>.2)&(a>.4)); b[:int(y0)]=False
    return b
def mound(p,ov):
    """回傳土堆遮罩（含莖擋住的部分補平）、頂端 y、中心 x"""
    b=soilmask(p,ov.get('frac',.24)); b=nd.binary_opening(b,S8,iterations=2); lb,n=nd.label(b,S8)
    if not n: return None
    H=p.shape[0]; sz=nd.sum(b,lb,range(1,n+1)); ob=nd.find_objects(lb); low=max(o[0].stop for o in ob)
    c=[i+1 for i in range(n) if ob[i][0].stop>=low-26 and sz[i]>60]; m=np.isin(lb,c)
    m=nd.binary_closing(np.pad(m,40),np.ones((3,31)),iterations=1)[40:-40,40:-40]; m=nd.binary_fill_holes(m)
    lb,n=nd.label(m,S8); m=lb==(int(np.argmax(nd.sum(m,lb,range(1,n+1))))+1)
    return m
def soft(m,s=1.1): return np.clip((nd.gaussian_filter(m.astype(float),s)-.3)*2.2,0,1)
def rgba(rgb,a): return Image.fromarray(np.dstack([rgb,np.clip(a,0,1)*255]).astype(np.uint8),'RGBA')
def finish(P,G,cx,ytop,S=None):
    """裁到內容，並讓莖底在正中央"""
    u=Image.new('RGBA',P.size); u.alpha_composite(P); u.alpha_composite(G); bb=u.getbbox(); half=int(max(cx-bb[0],bb[2]-cx))+3
    box=(int(cx-half),bb[1]-3,int(cx+half),bb[3]+2); P=P.crop(box); G=G.crop(box); return P,G,round((P.height-(ytop-box[1]))/P.height,3)
def layer(fid,st,g3):
    k=f'{fid}-{st}'; ov=OV.get(k,{}); p=load(k); rgb=p[...,:3].copy(); a=p[...,3]/255.; H,W=a.shape
    # 1) 拿掉原本殘缺的土
    b=soilmask(p,ov.get('frac',{1:.4,2:.24,3:.2,4:.13}[st])); b=nd.binary_opening(b,S8,iterations=1); lb,n=nd.label(b,S8); ys=np.where((a>.5).any(1))[0]; low=ys.max()
    if n:
        ob=nd.find_objects(lb); sz=nd.sum(b,lb,range(1,n+1)); b=np.isin(lb,[i+1 for i in range(n) if ob[i][0].stop>=low-ov.get('lowband',40) and sz[i]>30])
    if ov.get('nosoil'): b[:]=False
    if ov.get('soily'): b[:ov['soily']]=False
    rm=b&(a>.5); RM=int(rm.sum()); RH=int(np.ptp(np.where(rm.any(1))[0])) if RM else 0
    ground=np.where(b.any(1))[0].min() if b.any() else low
    pa=a*(1-np.clip(nd.gaussian_filter(nd.binary_dilation(b,S8,iterations=3).astype(float),.8)*1.2,0,1))
    c=pa>.5; lb,n=nd.label(c,S8); sz=nd.sum(c,lb,range(1,n+1)); pa=pa*nd.binary_dilation(np.isin(lb,[i+1 for i in range(n) if sz[i]>=300]),iterations=2)
    if RH>62: print('SOIL?',k,'area',RM,'height',RH)
    # 2) 莖底中心
    yb=np.where((pa>.5).any(1))[0].max(); yy=ov.get('stemy',min(yb,ground+8)); 
    band=pa[max(0,yy-16):yy-2]; r=band.mean(0); sx=np.arange(W)
    if 'cx' in ov: cx=ov['cx']
    else:
        lab,n=nd.label(r>.5); mid=(np.where((pa>.5).any(0))[0].min()+np.where((pa>.5).any(0))[0].max())/2
        # 離中線最近的幾段合起來（多枝莖）
        seg=[(np.where(lab==i)[0].mean(),(lab==i).sum()) for i in range(1,n+1)]; seg=[s for s in seg if abs(s[0]-mid)<W*.16] or seg
        cx=sum(s[0]*s[1] for s in seg)/sum(s[1] for s in seg) if seg else mid
    # 3) 完整土堆
    g=g3.crop(g3.getbbox()); bw=np.where((pa>.5).any(0))[0]; bw=bw.max()-bw.min(); k2=ov['k'] if 'k' in ov else {1:1,2:1.04,3:1.08,4:min(1.35,max(1.1,bw*.5/g.width))}[st]; g=g.resize((int(g.width*k2),int(g.height*k2)),Image.LANCZOS)
    pad=g.height+40; P=Image.new('RGBA',(W+240,H+pad)); P.paste(rgba(rgb,pa),(120,0)); G=Image.new('RGBA',P.size)
    ytop=yy-int(g.height*ov.get('sink',.30)); G.paste(g,(int(120+cx-g.width/2),ytop))
    return finish(P,G,120+cx,yy-2)

def cleanmound(fid):
    """從花苗那格取完整土堆：綠色（莖）部分用旁邊的土補"""
    p=load(f'{fid}-1'); m=mound(p,{'frac':.4}); rgb=p[...,:3].copy(); m=nd.binary_dilation(m,S8,iterations=1)&(p[...,3]>60)
    r,g,b=[rgb[...,i].astype(int) for i in range(3)]; bad=m&((g>r-10)|(p[...,3]<230)); bad=nd.binary_dilation(bad,S8,iterations=3)&m; src=m&~bad
    if src.sum()<500: return None
    ix=nd.distance_transform_edt(~src,return_distances=False,return_indices=True); f=cv2.GaussianBlur(rgb[ix[0],ix[1]],(0,0),2.5); t=nd.gaussian_filter(bad.astype(float),1)[...,None]; rgb=(rgb*(1-t)+f*t)
    inner=nd.binary_erosion(m,iterations=4); green=(bad&inner).sum()/m.sum()
    X=np.where(m.any(0))[0]; Y=np.where(m.any(1))[0]; im=rgba(rgb,soft(m)); return im.crop((X.min()-3,Y.min()-3,X.max()+4,Y.max()+4)),float(green),int(m.sum()),int(X.max()-X.min())
if __name__=='__main__':
    TAB=json.load(open(A+'seedtab.json')); os.makedirs(A+'new',exist_ok=True)
    if sys.argv[1]=='mounds':
        ch={}
        for f in sorted(TAB):
            if os.path.exists(f'{A}cut/{f}-1.png'):
                r=cleanmound(f); 
                if r: ch.setdefault(TAB[f][0],[]).append((f,)+r)
        C=230; sh=Image.new('RGB',(C*10,110*len(ch)),(44,53,96)); from PIL import ImageDraw; d=ImageDraw.Draw(sh)
        for i,(c,l) in enumerate(ch.items()):
            for j,(f,im,g,n,w) in enumerate(l[:10]):
                sh.paste(im.resize((im.width*2//3,im.height*2//3)),(j*C+2,i*110+16),im.resize((im.width*2//3,im.height*2//3))); d.text((j*C+2,i*110),f'{f} g{g:.2f} {n} w{w}',fill='yellow')
                im.save(f'{A}new/mound-{f}.png')
            print(c,[x[0] for x in l])
        sh.save(A+'mounds.png'); sys.exit()
    for fid in sys.argv[1].split(','):
        g=Image.open(f'{A}new/mound-{fid}.png')
        for st in (1,2,3,4):
            if not os.path.exists(f'{A}cut/{fid}-{st}.png'): continue
            P,G,pv=layer(fid,st,g); P.save(f'{A}new/{fid}-{st}.png'); G.save(f'{A}new/{fid}-{st}s.png'); json.dump(pv,open(f'{A}new/{fid}-{st}.piv','w'))
