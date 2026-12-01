"""用法：python3 scripts/deshadow.py <圖檔...>（直接覆寫）
去掉花朵邊緣殘留的紙雕陰影（米色、淺褐色），從透明邊緣一圈一圈往內剝，只剝符合陰影顏色的像素。"""
import sys, numpy as np, cv2
from PIL import Image
from scipy import ndimage
def clean(path, out=None):
    im=np.array(Image.open(path).convert('RGBA')).astype(float)
    rgb,a=im[...,:3],im[...,3]/255
    hsv=cv2.cvtColor(rgb.astype(np.uint8),cv2.COLOR_RGB2HSV).astype(float)
    h,s,v=hsv[...,0]*2,hsv[...,1]/255,hsv[...,2]/255
    R,G,B=rgb[...,0],rgb[...,1],rgb[...,2]
    shadow=(h>=14)&(h<=52)&(s>=0.06)&(s<=0.40)&(R>=G)&(G>=B)          # 米色～淺褐色陰影
    shadow|=(s<0.10)&(v>0.55)&(R>=G-3)&(G>=B-3)                         # 偏灰白的紙色
    n=0
    for _ in range(60):
        solid=a>0.15
        edge=solid&~ndimage.binary_erosion(solid,iterations=1)
        kill=edge&shadow
        if kill.sum()<2: break
        a[kill]=0; n+=int(kill.sum())
    # 被葉子圍住、碰不到邊緣的米色紙底塊（較大塊的才拿掉，花瓣上的小亮點保留）
    inner=shadow&(s<0.28)&(a>0.15)
    lab2,k2=ndimage.label(inner)
    if k2:
        sz2=ndimage.sum(inner,lab2,range(1,k2+1))
        big=np.isin(lab2,[i+1 for i,x in enumerate(sz2) if x>=150])
        a[ndimage.binary_dilation(big,iterations=1)]=0; n+=int(big.sum())
    # 剩下孤立的小碎片拿掉、邊緣柔化
    m=a>0.3; lab,k=ndimage.label(m)
    if k:
        sz=ndimage.sum(m,lab,range(1,k+1)); a=a*np.isin(lab,[i+1 for i,x in enumerate(sz) if x>=max(40,sz.max()*0.004)])
    a=np.minimum(a,np.clip(ndimage.gaussian_filter((a>0.3).astype(float),0.7)*1.3,0,1))
    Image.fromarray(np.dstack([rgb,a*255]).astype(np.uint8),'RGBA').save(out or path,quality=90,method=4)
    return n
if __name__=='__main__':
    for p in sys.argv[1:]: print(p.split('/')[-1], clean(p))
