"""把會動的零件排成每面牆一張圖集（gh-<牆>-fx.webp），並產生 src/greenhouse-fx.ts（位置、轉軸、點得到的範圍）
用法：python3 pack.py <public/garden> <src/greenhouse-fx.ts>"""
import sys,json,io,numpy as np,cv2
from PIL import Image
from scipy import ndimage as nd
OUT,TS=sys.argv[1].rstrip('/')+'/',sys.argv[2]
PIV={'lamp':(762,0),'post':(432,331),'b-hang':(1414,200),'f-hang':(258.5,192),'p-hang':(1101,56)}
# 桿子、鉤子：點到也算點到燈
MORE={'post':[[(378,335),(392,335),(392,640),(378,640)],[(378,300),(400,288),(425,292),(438,310),(438,332),(420,325),(400,308),(385,335)]],'lamp':[[(757,0),(767,0),(768,205),(757,205)]]}
def load(k):
    B=json.load(open(f'cut/{k}.json')); return {n:(b,np.asarray(Image.open(f'cut/{k}-{n}.png')).astype(np.float32)/255) for n,b in B.items()}
def bar():
    """左牆路燈前面的橫窗框：疊在路燈上面，路燈才會在窗外晃"""
    x0,y0,x1,y1=392,380,478,394; c=np.asarray(Image.open('out/left-base.png').convert('RGB')).astype(np.float32)[y0:y1,x0:x1]/255; a=np.zeros(y1-y0,np.float32); a[2:12]=1; a[1]=.5; a[12]=.35
    return [x0,y0,x1,y1],np.dstack([c,np.repeat(a[:,None],x1-x0,1)]).astype(np.float32)
def bleed(s):
    """透明的地方填最近的顏色，壓縮後邊緣才不會帶到黑色"""
    i=nd.distance_transform_edt(s[...,3]<.02,return_distances=False,return_indices=True); c=s[...,:3][tuple(i)]; return np.dstack([c,np.where(s[...,3]<.012,0,s[...,3])])
def shelves(sz,W,g=4):
    o={};x=y=g;h=0
    for n,(w,t) in sorted(sz.items(),key=lambda q:-q[1][1]):
        if x+w+g>W: x=g;y+=h+g;h=0
        o[n]=(x,y);x+=w+g;h=max(h,t)
    return o,y+h+g
def poly(a,x0,y0,part=None):
    m=(a>.35).astype(np.uint8)
    if part is not None: m[:part]=0
    p=np.argwhere(m>0)[:,::-1].astype(np.int32); h=cv2.approxPolyDP(cv2.convexHull(p),2.2,True)[:,0]; return [(int(x+x0),int(y+y0)) for x,y in h]
R=[];S={}
for k,pre in (('left','b'),('front','f'),('right','p')):
    P=load(k)
    if k=='left': P['bar']=bar()
    best=min((shelves({n:(b[2]-b[0],b[3]-b[1]) for n,(b,_) in P.items()},w)+(w,) for w in range(300,900,2)),key=lambda q:q[1]*q[2]); at,h,w=best; sheet=np.zeros((h,w,4),np.float32); full=np.zeros((h,w,4),np.float32); own=np.zeros((h,w),bool)
    for n,(b,s) in P.items():
        X,Y=at[n]; s=bleed(s); t,u=s.shape[:2]; sheet[Y:Y+t,X:X+u]=s; own[Y:Y+t,X:X+u]=True
    i=nd.distance_transform_edt(~own,return_distances=False,return_indices=True); sheet[...,:3]=sheet[...,:3][tuple(i)]
    im=Image.fromarray((sheet.clip(0,1)*255+.5).astype('uint8')); im.save(f'{OUT}gh-{k}-fx.webp',quality=88,alpha_quality=96,method=6,exact=True); im.save(f'pk/{k}-fx.png'); S[k]=(w,h)
    for n,(b,s) in sorted(P.items(),key=lambda q:(q[0]=='bar',q[0])):
        x0,y0,x1,y1=b; a=s[...,3]; kind='wisteria' if n[0] in 'LF' and n[1:].isdigit() else 'basket' if n.endswith('hang') else 'can' if n.startswith('can') else n
        idn=f'{pre}-v{n[1:]}' if kind=='wisteria' else n; q=dict(id=idn,kind=kind,wall=k,box=[x0,y0,x1-x0,y1-y0],at=list(at[n]))
        if kind=='wisteria': t=a[:16]; xs=np.arange(x1-x0); q['pivot']=[round(float(x0+(t.sum(0)*xs).sum()/t.sum()),1),y0+5]
        elif kind=='can':
            r=a[-10:-5].mean(0); xs=np.where(r>.5)[0]; q['pivot']=[round(float(x0+(xs[0]+xs[-1]+1)/2),1),y1-6]; q['half']=round(float((xs[-1]-xs[0])/2),1)
        elif kind!='bar': q['pivot']=list(PIV[n])
        if kind!='bar': q['hit']=[poly(a,x0,y0,195 if n=='lamp' else None)]+[[(int(u),int(v)) for u,v in m] for m in MORE.get(n,[])]
        R.append((q,int((a>.3).sum())))
J=lambda v: json.dumps(v,separators=(', ',': '),ensure_ascii=False).replace('"',"'")
f=lambda q: '{ '+', '.join(f'{k}: {J(v)}' for k,v in q.items())+' }'
open(TS,'w').write("""// 花房裡會動的零件（紫藤、掛籃、燈、澆水壺）。由 scripts/greenhouse/fx/pack.py 產生，不要手改
// 座標＝那面牆的圖片像素。box 是在牆上的位置（x, y, 寬, 高），at 是在圖集裡的位置，pivot 是晃動的轉軸，hit 是點得到的範圍
import type { WallId } from './greenhouse'

export type Kind = 'wisteria' | 'basket' | 'lamp' | 'post' | 'can' | 'bar'
export interface Piece {
  id: string; kind: Kind; wall: WallId
  box: [number, number, number, number]; at: [number, number]
  pivot?: [number, number]; hit?: [number, number][][]
  half?: number   // 澆水壺底部的半寬（左右搖的時候靠著底部的邊）
}
/** 每張圖集的大小 */
export const SHEET: Record<WallId, [number, number]> = { """+', '.join(f'{k}: [{w}, {h}]' for k,(w,h) in S.items())+""" }

export const PIECES: Piece[] = [
"""+''.join(f'  {f(q)},\n' for q,_ in R)+"]\n")
import os
for k in S: print(k,S[k],os.path.getsize(f'{OUT}gh-{k}-fx.webp')//1024,'KB')
