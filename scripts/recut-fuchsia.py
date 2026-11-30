"""倒掛金鐘成花重切：AI 去背＋顏色補回莖與花蕊、去掉米色與蜜桃色紙底殘影、紫色花瓣調成圖鑑肖像的淡紫。
用法：python3 scripts/recut-fuchsia.py <scratchpad（含 sr/x4 放大圖、f14 輸出資料夾）>"""
import numpy as np, cv2, sys
from PIL import Image
from scipy import ndimage
from rembg import new_session, remove
src=open('scripts/slice-flowers.py').read().split('manifest = []')[0].replace("SRC, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'","")
ns={}; exec(src, ns)
U='/root/.claude/uploads/c2143735-f295-5aa9-9bee-3d7e3b333796/69e3c314-image.png'
SP=sys.argv[1]
im=Image.open(U).convert('RGB'); BIG=Image.open(SP+'/sr/x4/69e3c314-image.png').convert('RGB')
sx,sy=306,883; box=(sx+326, sy-91, sx+438, sy+27)
c=im.crop(box); big=BIG.crop(tuple(v*4 for v in box))
ar=np.array(remove(big, session=new_session('isnet-general-use'), post_process_mask=True)).astype(float)[...,3]/255
om=np.array(Image.fromarray(ns['cutout'](np.array(c))[...,3]).resize(big.size, Image.BILINEAR)).astype(float)/255
rgb=np.array(big).astype(float); R,G,B=rgb[...,0],rgb[...,1],rgb[...,2]
hsv=cv2.cvtColor(rgb.astype(np.uint8),cv2.COLOR_RGB2HSV).astype(float); h=hsv[...,0]*2; s=hsv[...,1]/255; v=hsv[...,2]/255
mx,mn=rgb.max(2),rgb.min(2); lum=rgb.mean(2)
cream=(lum>185)&((mx-mn)/(mx+1e-6)<0.3)&(R-G>=3)&(G-B>=5)
green=(h>=55)&(h<=160)&(s>0.18)
pinkish=((h>=320)|(h<=12))&(s>0.22)   # 花萼、花蕊的粉紅
whiteish=(lum>200)&(B>=G-6)&(~cream)  # 白色花蕊（偏冷白）
near=ndimage.binary_dilation(ar>0.5, iterations=40)
add=(om>0.5)&near&(green|pinkish|whiteish)&~cream
add=ndimage.binary_opening(add, iterations=1)
a=np.maximum(ar, ndimage.gaussian_filter(add.astype(float),1.0)*1.2)
a=np.where(cream & (a<0.98), 0, a)  # 剩下的米色底全部去掉
peach=((h<=40)|(h>=340))&(s<0.36)&(lum>165)&(G-B>=3)  # 紙底的蜜桃、米色殘影（粉紅花瓣是藍>綠，不會被去掉）
peach[int(a.shape[0]*0.62):]=False  # 下方是花蕊（白粉色），不套用
a=np.where(peach, 0, a)
a=np.clip(a,0,1)
m=a>0.5; lab,n=ndimage.label(m); sz=ndimage.sum(m,lab,range(1,n+1))
a=a*ndimage.binary_dilation(np.isin(lab,[i+1 for i,x in enumerate(sz) if x>=sz.max()*0.003 and x>60]),iterations=2)
# 補小破洞（花瓣內被誤刪的小點）
m=a>0.5; holes=ndimage.binary_fill_holes(m)&~m; hl,hn=ndimage.label(holes)
if hn:
    hs=ndimage.sum(holes,hl,range(1,hn+1)); a=np.where(np.isin(hl,[i+1 for i,x in enumerate(hs) if x<400]),1,a)
# 去掉底部土色
brown=(h>=8)&(h<=42)&(s>0.2)&(v<0.85)&(R>G)&(G>=B-6)&(a>0.2); brown[:int(a.shape[0]*0.8)]=False
brown=ndimage.binary_dilation(ndimage.binary_opening(brown),iterations=2)
a=a*(1-np.clip(ndimage.gaussian_filter(brown.astype(float),1.0)*1.5,0,1))
# 紫色花瓣調成肖像的淡紫
w=np.clip(ndimage.gaussian_filter(((h>=235)&(h<=320)&(s>0.15)).astype(float),0.7),0,1)
hsv2=np.dstack([hsv[...,0], (s*(1-w)+s*0.33*w)*255, (v*(1-w)+np.minimum(1,v*0.36+0.64)*w)*255])
rgb2=cv2.cvtColor(hsv2.astype(np.uint8),cv2.COLOR_HSV2RGB).astype(float)
o=Image.fromarray(np.dstack([rgb2,a*255]).astype(np.uint8),'RGBA'); o=o.crop(o.getbbox())
al=np.array(o)[...,3].astype(float); base=al[int(al.shape[0]*0.85):]
cx=(base.sum(0)*np.arange(al.shape[1])).sum()/max(base.sum(),1); half=int(max(cx,al.shape[1]-cx))+2
cv=Image.new('RGBA',(half*2,o.height)); cv.paste(o,(int(half-cx),0)); cv.save(SP+'/f14/f14-4new.webp',quality=92,method=4)
for bgc,name in [((250,246,238,255),'f14new.png'),((60,80,60,255),'f14new-dark.png')]:
    b=Image.new('RGBA',cv.size,bgc); b.alpha_composite(cv); b.save(SP+'/'+name)
print(cv.size)
