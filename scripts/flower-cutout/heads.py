"""波斯菊：從原圖取出乾淨的花頭（不含莖葉與卡其色紙影）"""
import numpy as np, cv2, sys
from PIL import Image
from scipy import ndimage as nd
import os
A=os.path.dirname(os.path.abspath(__file__))+'/'
def heads(k,ymax,cut=None):
    p=np.array(Image.open(f'{A}cut/{k}.png').convert('RGBA')); r,g,b=[p[...,i].astype(int) for i in range(3)]; a=p[...,3]/255.
    pink=((r-g>16)&(r>222))|((r-g>34)&(r>=b-8))|((r>200)&(g>110)&(b<120)&(r-g>20))
    m=pink&(a>.4); m[ymax:]=False
    if cut is not None:
        q=np.zeros(m.shape,np.uint8); cv2.fillPoly(q,[np.array(c) for c in cut],1); m&=q>0
    m=nd.binary_opening(m,iterations=1); lb,n=nd.label(m,np.ones((3,3))); sz=nd.sum(m,lb,range(1,n+1)); m=np.isin(lb,[i+1 for i in range(n) if sz[i]>400])
    m=nd.binary_closing(np.pad(m,9),np.ones((3,3)),iterations=2)[9:-9,9:-9]; m=nd.binary_fill_holes(m)
    # 邊緣磨順，右下緣重畫一條細描邊（原圖的描邊跟紙影混在一起，直接留會毛毛的）
    f=nd.gaussian_filter(np.pad(m,4).astype(float),1.6)[4:-4,4:-4]; m=f>.5
    from scipy.special import erfinv
    s=np.clip((f-.5)*4+.5,0,1)
    D=np.where(f>.995,nd.distance_transform_edt(m)+1,1.6*1.414*erfinv(np.clip(2*f-1,-.999,.999))); g=nd.gaussian_filter(m.astype(float),2.2); gy,gx=np.gradient(g); q=np.hypot(gx,gy)+1e-6; l=-(gx*.55+gy*.83)/q
    o=(np.clip(2.5-D,0,1.4)/1.4*np.clip(.15+l*.95,0,1)*.78)[...,None]; ix=nd.distance_transform_edt(~(m&(D>1.6)),return_distances=False,return_indices=True); c=p[...,:3][ix[0],ix[1]].astype(float); c=c*(1-o)+np.array([112,58,56.])*o
    return c,s,m
if __name__=='__main__':
    o=Image.new('RGB',(1880,860),'#ffffff')
    for i,(k,y) in enumerate((('f09-4',402),('f09-3',330))):
        c,s,m=heads(k,y); im=Image.fromarray(np.dstack([c,s*255]).astype(np.uint8),'RGBA'); im.save(f'{A}heads/{k}.png'); im=im.resize((im.width*3//2,im.height*3//2),Image.LANCZOS); o.paste(im,(i*940,0),im)
    o.save(A+'q6.png')
