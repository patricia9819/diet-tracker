"""蝴蝶圖集（gh-flyers.webp）、熱氣（gh-steam.webp）。用法：python3 flyers.py 圖集.png <public/garden>"""
import sys,numpy as np,cv2
from PIL import Image
a=Image.open(sys.argv[1]).convert('RGBA'); p=np.asarray(a).astype(np.float32)/255; q=np.dstack([p[...,:3]*p[...,3:],p[...,3]]); s=cv2.resize(q,(330,92),interpolation=cv2.INTER_AREA); al=s[...,3:]; s=np.dstack([s[...,:3]/np.maximum(al,1e-4),al])
Image.fromarray((s.clip(0,1)*255+.5).astype('uint8')).save(sys.argv[2]+'/gh-flyers.webp',quality=90,alpha_quality=96,method=6)
W,H=48,144; yy,xx=np.mgrid[0:H*4,0:W*4]/4.; u=1-yy/H                                       # u：0 在杯口、1 在最上面
c=W/2+np.sin(u*7.2+.4)*(1.2+6.4*u**.8); w=2.1+6.2*u**1.15
m=np.exp(-((xx-c)/w)**2)*np.clip(u/.16,0,1)**1.2*np.clip((1-u)/.55,0,1)**1.3; c2=W/2-3+np.sin(u*6.1+2.6)*(1+5*u); m=np.maximum(m,.55*np.exp(-((xx-c2)/(w*.75))**2)*np.clip((u-.1)/.2,0,1)*np.clip((.86-u)/.5,0,1))
m=cv2.GaussianBlur(m.astype(np.float32),(0,0),5); m=cv2.resize(m,(W,H),interpolation=cv2.INTER_AREA); m/=m.max()
sh=np.roll(cv2.GaussianBlur(m,(0,0),2.2),(1,1),(0,1))*.26; al=m*.94+sh*(1-m*.94); col=(np.array([255,255,255.])*(m*.94)[...,None]+np.array([128,108,100.])*(sh*(1-m*.94))[...,None])/np.maximum(al,1e-3)[...,None]      # 白色熱氣後面墊一層很淡的影子，白天在淺色牆前面才看得到
Image.fromarray(np.dstack([col,al*255]).clip(0,255).astype('uint8')).save(sys.argv[2]+'/gh-steam.webp',quality=86,alpha_quality=92,method=6,exact=True)
