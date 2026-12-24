"""歐洲組原圖是黑底：把鏤空處、縫隙裡殘留的黑底變透明"""
import numpy as np, cv2, sys
from PIL import Image
from scipy import ndimage as nd
for k,mode in (('f96-1','lace'),('f96-3','lace'),('f95-4','blob'),('f103-4','blob')):
    q=np.array(Image.open(f'craw2/{k}.webp').convert('RGBA')); L=cv2.cvtColor(q[...,:3].astype(np.float32)/255,cv2.COLOR_RGB2LAB); C=np.hypot(L[...,1],L[...,2]); H=q.shape[0]; up=np.arange(H)[:,None]<H*(.82 if k=='f103-4' else .74); a=q[...,3]/255.
    if mode=='lace':
        t=np.clip((L[...,0]-22)/38,0,1); z=up&(C<9); z=z&(L[...,0]<60); a=np.where(z,a*t,a); s=(a>.02)&(a<.95)&z   # 半透明處改成蕾絲的白色，不留灰
        ok=(L[...,0]>72)&(q[...,3]>200); ix=nd.distance_transform_edt(~ok,return_distances=False,return_indices=True); q[...,:3]=np.where(s[...,None],q[ix[0],ix[1],:3],q[...,:3])
    else:
        d=(L[...,0]<13)&(C<7)&up&(a>.5); d=nd.binary_opening(d,iterations=2); d=nd.binary_dilation(d,iterations=3)&(L[...,0]<30); a=np.where(d,0,a); print(k,int(d.sum()))
    q[...,3]=(a*255).astype(np.uint8); Image.fromarray(q).save(f'craw/{k}.webp',lossless=True)
