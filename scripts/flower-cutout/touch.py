"""拆層之後的細修（座標＝new/<k>.png 的像素）。原圖在莖葉之間有卡其色／灰色的紙影、褪色的葉子、斷掉的細莖和小黑點。
g 整塊改成葉子的綠｜a 只把卡其色、灰色的部分改成綠｜c 整塊改成指定顏色｜e 擦掉｜w 只擦白點｜k 只擦黑點｜kc 黑點改色｜s 補莖（b 在後面）｜d 往下延長莖（y0,y1 之間的莖往下複製到 yend）｜i 用周圍葉子的顏色補
每次都從 new/orig/ 的原檔重做，可以重複執行。"""
import sys, os, json, shutil
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as nd
from concurrent.futures import ProcessPoolExecutor
A=os.path.dirname(os.path.abspath(__file__))+'/'
sys.path.insert(0,A)
from paper import Layer, bez, over
T=json.load(open(A+'touch.json'))
def lum(c): return c[...,0]*.3+c[...,1]*.59+c[...,2]*.11
def one(k):
    o=f'{A}new/orig/{k}.png'; n=f'{A}new/{k}.png'; os.makedirs(A+'new/orig',exist_ok=True)
    if not os.path.exists(o) or os.path.getmtime(n)>os.path.getmtime(o)+1 and not os.path.exists(o+'.t'): shutil.copy(n,o)
    p=np.array(Image.open(o).convert('RGBA')).astype(float); rgb=p[...,:3]; a=p[...,3]/255.; H,W=a.shape; c8=rgb.astype(np.uint8)
    def hsv(): h=cv2.cvtColor(rgb.clip(0,255).astype(np.uint8),cv2.COLOR_RGB2HSV).astype(float); return h[...,0]*2,h[...,1]/255,h[...,2]/255
    h,s,v=hsv(); g=(h>=56)&(h<=128)&(s>.24)&(a>.9)&(v>.46)&(v<.84); g[:int(H*.3)]=False
    leaf=np.median(rgb[g],axis=0) if g.sum()>200 else np.array([150,168,96.])
    if 'leaf' in T[k]: leaf=np.array(T[k]['leaf'],float)
    for op in T[k]['ops']:
        t=op[0]
        if t=='d':
            y0,y1,x0,x1,ye=op[1:]; L0=y1-y0; rows=[y1-1-(L0-1-abs((i%(2*L0-2))-(L0-1))) for i in range(1,ye-y1+1)]; sr,sa=rgb[y0:y1].copy(),a[y0:y1].copy(); a[y1:]=0
            for i,r in enumerate(rows):
                if y1+i<H: rgb[y1+i,x0:x1]=sr[r-y0,x0:x1]; a[y1+i,x0:x1]=sa[r-y0,x0:x1]
            continue
        if t in('s','b'):
            c=np.array(op[3] if len(op)>3 and op[3] else leaf*.95,float); L=Layer(W,H); L.stroke(bez(op[1]),op[2]); r=L.render(c,np.minimum(255,c*1.17),c*.78,c*.52,edge=2.0); cur=np.dstack([rgb,a]); cur=over(r,cur) if t=='b' else over(cur,r); rgb=cur[...,:3]; a=cur[...,3]; continue
        q=np.zeros((H,W),np.uint8); cv2.fillPoly(q,[np.array(op[1],np.int32)],1); q=q>0; h,s,v=hsv(); vis=a>.15
        if t=='i':
            w=((h>=56)&(h<=128)&(s>.2)&(a>.8)&~nd.binary_dilation(q,iterations=1)).astype(float); G=lambda z: nd.gaussian_filter(z,op[2] if len(op)>2 else 3); W0=G(w)+1e-6; f=nd.gaussian_filter((q&vis).astype(float),.6)[...,None]; rgb=rgb*(1-f)+np.dstack([G(rgb[...,c]*w)/W0 for c in range(3)])*f; continue
        if t in('g','c'): m=q
        elif t=='a': m=q&(((nd.gaussian_filter(rgb[...,1]-rgb[...,0],1)<=(op[3] if len(op)>3 else 1))&(h>=18)&(h<=76)&(s>.07)&(s<.50)&(v>.38)&(v<.93))|((s<.15)&(v>.36)&(v<.90)))&vis; m=nd.binary_opening(m,np.ones((3,3))); lb,nn=nd.label(m,np.ones((3,3))); sz=nd.sum(m,lb,range(1,nn+1)) if nn else []; m=np.isin(lb,[i+1 for i in range(nn) if sz[i]>=36]); m=nd.binary_dilation(m,iterations=1)&q
        elif t=='e': m=q
        elif t=='w': m=q&(s<.16)&(v>.78)
        elif t in('k','kc'): m=q&(v<.26)
        elif t=='x': m=q&(s<.16)
        elif t=='wc': m=nd.binary_dilation(q&(s<.22)&(v>.76)&vis,iterations=1)
        elif t=='dc': m=nd.binary_dilation(q&(s<.36)&(v<.66)&vis,iterations=1)
        f=nd.gaussian_filter(m.astype(float),.7)
        if t in('w','k','x'): f=np.clip(nd.gaussian_filter(nd.binary_dilation(m,iterations=1).astype(float),.6)*1.3,0,1)
        if t in('e','w','k','x'): a=a*(1-f); continue
        tg=(np.array(op[2],float) if t in('c','kc','wc','dc') and len(op)>2 else leaf*(op[2] if len(op)>2 and op[2] else .95)); Y=lum(rgb); r=m&(a>.6)
        if not r.any(): print('EMPTY',k,op[:2]); continue
        md=np.median(Y[r]); q2=np.clip(Y/md,.42,1.18) if t not in('kc','dc') else np.ones_like(Y)*.8; new=tg[None,None,:]*q2[...,None]; rgb=rgb*(1-f[...,None])+new*f[...,None]
    # 補莖或擦掉之後，丟掉剩下的小碎片
    lb,nn=nd.label(a>.35,np.ones((3,3)))
    if nn>1: sz=nd.sum(a>.35,lb,range(1,nn+1)); small=np.isin(lb,[i+1 for i in range(nn) if sz[i]<T[k].get('min',70)]); a=a*(1-nd.binary_dilation(small,iterations=2))
    Image.fromarray(np.dstack([rgb,a*255]).clip(0,255).astype(np.uint8),'RGBA').save(n); open(o+'.t','w').write('1'); return k
if __name__=='__main__':
    ks=[k for k in T if len(sys.argv)<2 or k in sys.argv[1].split(',')]
    with ProcessPoolExecutor(4) as ex: print(len(list(ex.map(one,ks))))
