"""（正面掛籃後面的窗柱在橫條下面缺了一小截，也一起補）左牆掛籃後面的窗條：原圖在籃子後面淡掉了，從完整的那一段補回來（在 out/left-base.png 上改；重跑也不會疊加，來源段落沒動）"""
import numpy as np
from PIL import Image
p='out/left-base.png'; a=np.asarray(Image.open(p).convert('RGB')).astype(np.float32); o=a.copy()
mir=lambda i,lo,hi: lo+((hi-lo)-abs((i%(2*(hi-lo)))-(hi-lo)))                                        # 來回鏡射
w=np.ones(15,np.float32); w[0]=w[-1]=.35; w[1]=w[-2]=.8
for x in range(1361,1453):                                                                            # 橫的
    s=mir(1453+(1452-x),1456,1508) if False else 1456+mir(1452-x,0,52); f=min(1,(1453-x)/4); v=np.ones(14,np.float32); v[0]=v[-1]=.4
    o[380:394,x]=o[380:394,x]*(1-(v*f)[:,None])+a[380:394,s]*(v*f)[:,None]
for y in range(280,382):                                                                              # 直的
    s=254+mir(y-280,0,24); f=min(1,(y-279)/10); o[y,1431:1446]=o[y,1431:1446]*(1-(w*f)[:,None])+a[s,1431:1446]*(w*f)[:,None]
Image.fromarray(o.clip(0,255).astype('uint8')).save(p)

p='out/front-base.png'; a=np.asarray(Image.open(p).convert('RGB')).copy(); a[328:334,282:300]=a[336:342,282:300][::-1]; Image.fromarray(a).save(p)

# 正面最右邊那串紫藤後面的葉子：原本被花瓣蓋住的地方有白粉色的髒點，改成葉子的顏色
import cv2; from scipy import ndimage as nd
a=np.asarray(Image.open(p).convert('RGB')).astype(np.float32)/255; l,_,b=cv2.split(cv2.cvtColor(a,cv2.COLOR_RGB2LAB)); H,W=l.shape
z=np.zeros((H,W),np.uint8); cv2.fillPoly(z,[np.array([(305,160),(318,166),(336,184),(341,192),(343,206),(330,206),(322,200),(312,184),(305,172)])],1)
leaf=(b>33)&(l>55)&(l<84); bad=(z>0)&(l>52)&~leaf; bad=nd.binary_dilation(bad,iterations=1)&(z>0); i=nd.distance_transform_edt(~(leaf&~bad),return_distances=False,return_indices=True); f=cv2.GaussianBlur(a[tuple(i)],(0,0),1.6)
f=f*(1-.22*np.clip((cv2.GaussianBlur(z.astype(np.float32),(0,0),3)<.75),0,1))[...,None]; w=cv2.GaussianBlur(nd.binary_opening(bad,iterations=1).astype(np.float32),(0,0),.8)[...,None]
a=a*(1-w)+f*w; Image.fromarray((a.clip(0,1)*255+.5).astype('uint8')).save(p)
