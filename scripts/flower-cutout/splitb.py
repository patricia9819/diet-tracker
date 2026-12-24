"""f65–f84：ex/（清理過的植物）＋完整土堆 → new/"""
import sys,os,json
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as nd
from splita import finish,rgba,soft,S8
A=os.path.dirname(os.path.abspath(__file__))+'/'
def ex(k): return np.array(Image.open(f'{A}ex/{k}.png').convert('RGBA'))
def seedsoil(fid):
    """種子階段：最下面的土堆 vs 上方的種子"""
    p=ex(f'{fid}-0'); m=p[...,3]>100; lb,n=nd.label(m,S8); ob=nd.find_objects(lb); sz=nd.sum(m,lb,range(1,n+1))
    low=[i+1 for i in range(n) if ob[i][0].stop>p.shape[0]*.8 and sz[i]==max(sz[j] for j in range(n) if ob[j][0].stop>p.shape[0]*.8)][0]
    s=nd.binary_dilation(lb==low,iterations=3); q=p.copy(); q[...,3]=np.where(s,0,q[...,3]); g=p.copy(); g[...,3]=np.where(s,g[...,3],0); return Image.fromarray(q),Image.fromarray(g)
def crop(im): return im.crop(im.getbbox())
MOUND={}
def mound(fid):
    src='f65' if int(fid[1:])<=74 else fid if fid in('f79','f83') else 'f82'
    if src not in MOUND: MOUND[src]=crop(seedsoil(src)[1])
    return MOUND[src]
W3=json.load(open(A+'mw65.json')) if os.path.exists(A+'mw65.json') else {}
OVB=json.load(open(A+'ovb.json')) if os.path.exists(A+'ovb.json') else {}
def place(k,P,cx=None):
    fid,st=k.split('-'); st=int(st); ov=OVB.get(k,{}); p=np.array(P); a=p[...,3]/255.; H,W=a.shape; ys=np.where((a>.5).any(1))[0]; yb=ys.max()
    r=a[yb-int(H*.05)-4:yb-3].mean(0); cx=ov.get('cx',cx) if ov.get('cx',cx) is not None else (r*np.arange(W)).sum()/max(r.sum(),1e-6)
    g=mound(fid); xs=np.where((a>.5).any(0))[0]; bw=xs.max()-xs.min(); w=ov.get('w') or min(max(W3.get(k,bw*.62),bw*.42,185),max(200,bw*.95 if st>1 else bw*1.25)); g=g.resize((int(w),int(g.height*w/g.width*ov.get('hs',1.12))),Image.LANCZOS)
    Q=Image.new('RGBA',(W+300,H+g.height+40)); Q.paste(P,(150,0)); G=Image.new('RGBA',Q.size); sink=ov.get('sink',.34); ytop=yb-int(g.height*sink); G.paste(g,(int(150+cx-g.width/2),ytop)); return finish(Q,G,150+cx,ytop+int(g.height*.1))
def rect(q,*r): x0,y0,x1,y1=[v*q for v in r]; return [[x0,y0],[x1,y0],[x1,y1],[x0,y1]]
def erase(p,polys):
    t=np.zeros(p.shape[:2],np.uint8)
    for q in polys: cv2.fillPoly(t,[np.array(q,np.int32)],1)
    p=p.copy(); p[...,3]=(p[...,3]*(1-nd.gaussian_filter(t.astype(float),.8))).astype(np.uint8); return p
def comp(base,bs,bpoly,hd,hs,at,anchor=(.5,1),flip=False,hpoly=[]):
    """花頭（hd）接到同一種花前一階段的莖葉（base）上；at 是 base 上的接點，anchor 是花頭上的接點（比例）"""
    B=Image.fromarray(erase(ex(base),bpoly)); B=B.resize((int(B.width*bs),int(B.height*bs)),Image.LANCZOS)
    h=Image.fromarray(erase(ex(hd),hpoly)); h=crop(h); h=h.transpose(Image.FLIP_LEFT_RIGHT) if flip else h; h=h.resize((int(h.width*hs),int(h.height*hs)),Image.LANCZOS)
    C=Image.new('RGBA',(B.width+800,B.height+700)); C.alpha_composite(B,(400,600)); C.alpha_composite(h,(int(400+at[0]*bs-h.width*anchor[0]),int(600+at[1]*bs-h.height*anchor[1]))); return crop(C)
BIG=[-50,-50]
COMP={
 'f65-4':('f65-3',1,[[[88,-5],[247,-5],[247,196],[88,196]]],'f65-4',.72,(168,232)),
 'f66-4':('f66-3',1,[[[-5,-5],[600,-5],[600,232],[-5,232]]],'f66-4',.86,(209,275),(.5,1)),
 'f71-4':('f71-3',1,[[[117,-5],[213,-5],[213,219],[117,219]]],'f71-4',.82,(161,262),(.5,1)),
 'f73-4':('f73-1',1.45,[],'f73-4',.72,(166,104)),
 'f74-4':('f74-3',1,[rect(.96,-5,-5,196,199),rect(.96,226,-5,420,186),rect(.96,-5,-5,420,120)],'f74-4',.82,(213,258),(.5,1)),
 'f79-4':('f79-3',1,[rect(.96,-5,-5,480,197)],'f79-4',.86,(156,200),(.17,1),True),
 'f80-4':('f80-3',1,[[[84,-5],[240,-5],[240,158],[84,158]]],'f80-4',.7,(156,205)),
 'f81-4':('f81-1',1.35,[],'f81-4',.86,(142,96),(.52,1),False,[[[12,290],[66,288],[86,304],[36,356],[8,352]]]),
 'f84-4':('f84-2',1.12,[[[78,-5],[206,-5],[206,104],[78,104]]],'f84-4',.76,(143,146)),
}
def save(k,P,G,pv): P.save(f'{A}new/{k}.png'); (G.save(f'{A}new/{k}s.png') if G else None); json.dump(pv,open(f'{A}new/{k}.piv','w'))
if __name__=='__main__':
    print({k:ex(k).shape[:2] for k in ('f65-3','f73-3','f80-3','f84-3','f66-4','f79-4','f81-4')})
    if not W3:
        from sheet import m,R
        for f in m:
            if 65<=int(f['id'][1:])<=84:
                at=Image.open(R+f['id']+'.webp').convert('RGBA')
                for st in(1,2,3):
                    b=f['atlas']['r'].get(f'{st}s')
                    if b: q=at.crop((b[0],b[1],b[0]+b[2],b[1]+b[3])).getbbox()
                    if b and q: W3[f"{f['id']}-{st}"]=q[2]-q[0]
        json.dump(W3,open(A+'mw65.json','w'))
    for n in range(65,85):
        fid=f'f{n}'
        if fid=='f78': continue
        for st in (1,2,3,4):
            k=f'{fid}-{st}'
            P=comp(*COMP[k]) if k in COMP else Image.open(f'{A}ex/{k}.png')
            save(k,*place(k,P))
