# 掃描：紅＝留在圖上、顏色像紙影的平滑色塊；藍＝沒留下、但模型覺得有東西的地方
import sys,numpy as np,cv2
from PIL import Image,ImageDraw
from scipy import ndimage as nd
from concurrent.futures import ProcessPoolExecutor
from recut import A,bgmodel,lab,S8
def one(k):
    rgb=np.array(Image.open(f'{A}raw/{k}.png').convert('RGB')).astype(float); c=np.array(Image.open(f'{A}cut/{k}.png')); al=c[...,3]/255.; I=np.array(Image.open(f'{A}raw/{k}-i.png').convert('L'))/255.
    B=np.array(Image.open(f'{A}raw/{k}-b.png').convert('L'))/255.
    bg,L=bgmodel(rgb,np.maximum(al,(I>.5)*1.)); L2=nd.gaussian_filter(L,(1.5,1.5,0)); g=nd.gaussian_gradient_magnitude(L[...,0],1.5)
    dl=bg[...,0]-L2[...,0]; same=(abs(L2[...,1]-bg[...,1])<6.5)&(abs(L2[...,2]-bg[...,2])<8)&(dl>-3)&(dl<42)&(L2[...,1]>-3.5)
    r=nd.binary_opening((al>.6)&same&(g<2.2),S8,iterations=2); lb,n=nd.label(r,S8); red=np.zeros_like(r); ra=0
    for i in range(1,n+1):
        q=lb==i; s=int(q.sum())
        if s>=140: red|=q; ra+=s
    near=nd.distance_transform_edt(al<.5)<=0; dd=nd.distance_transform_edt(~(al>.5)); yy=np.arange(al.shape[0])[:,None]
    d=np.sqrt(((L2-bg)**2).sum(2)); b=nd.binary_opening((al<.3)&((I>.35)|(B>.3))&(dd<60)&(yy<505)&(d>4),S8,iterations=2); lb,n=nd.label(b,S8); blue=np.zeros_like(r); ba=0
    for i in range(1,n+1):
        q=lb==i; s=int(q.sum())
        if s>=140: blue|=q; ba+=s
    return k,ra,ba,red,blue,rgb.astype(np.uint8),c
if __name__=='__main__':
    ids=[f'f{i:02d}' for i in range(int(sys.argv[1]),int(sys.argv[2]))]; ks=[f'{f}-{s}' for f in ids for s in(2,3,4)]
    with ProcessPoolExecutor(4) as ex: R=[r for r in ex.map(one,ks) if r[1] or r[2]]
    C=330; cols=8; n=len(R); sh=Image.new('RGB',(C*cols,C*((n+cols//2-1)//(cols//2))),'#2c3560'); d=ImageDraw.Draw(sh)
    for i,(k,ra,ba,red,blue,rgb,c) in enumerate(R):
        o=rgb.copy(); 
        for m,col in((red,(255,0,0)),(blue,(0,60,255))): e=m&~nd.binary_erosion(m,iterations=2); o[e]=col
        im=Image.fromarray(o); cc=Image.fromarray(c); bb=cc.getbbox(); bb=(max(0,bb[0]-14),max(0,bb[1]-14),min(im.width,bb[2]+14),min(im.height,bb[3]+14)); z=C/max(bb[2]-bb[0],bb[3]-bb[1])
        for t,x in enumerate((im,cc)):
            q=x.crop(bb).resize((int((bb[2]-bb[0])*z),int((bb[3]-bb[1])*z)),Image.LANCZOS); sh.paste(q,((i%(cols//2)*2+t)*C,i//(cols//2)*C),q if t else None)
        d.text((i%(cols//2)*2*C+3,i//(cols//2)*C+3),f'{k} r{ra} b{ba}',fill='#d00')
    sh.save(A+sys.argv[3]); print(n,'/',len(ks),sh.size,' '.join(f'{r[0]}:{r[1]}/{r[2]}' for r in R))
