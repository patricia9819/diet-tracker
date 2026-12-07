# 從背景切出「天空前景」：天空透明，花房、樹叢保留。太陽畫在這層後面，看起來就在花房後方的天空。
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
H = 440
im = Image.open('public/garden/backdrop.webp').convert('RGB').crop((0, 0, 1536, H))
a = np.asarray(im).astype(int)
mn = a.min(axis=2)
b = a[..., 2]
sky = (mn > 165) & (b > 170)                     # 天空與紙雲：亮、偏藍粉；樹葉偏黃綠（藍色值低）
yy, xx = np.mgrid[0:H, 0:1536]
cloud = (xx > 1110) & (xx < 1510) & (yy < 135) & (a[..., 1] - b < 80) & (mn > 80)   # 紙雲的陰影也算天空，太陽經過雲前面
sky |= cloud
# 花房屋頂的白框與玻璃跟天空一樣亮，用手描的外框強制當成前景
house = Image.new('L', (1536, H), 0)
ImageDraw.Draw(house).polygon([(846, 0), (884, 0), (890, 44), (1000, 76), (1100, 104), (1150, 100), (1156, 140), (1250, 216), (1372, 286), (1372, H), (560, H), (560, 260), (830, 56)], fill=255)
sky &= np.asarray(house) == 0
# 去掉零碎的小點，並只留下跟右上方天空連在一起的區域（燈罩、圍籬等亮處不算）
from scipy import ndimage
sky = np.asarray(Image.fromarray((sky * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5))) > 127
lab, _ = ndimage.label(sky)
keep = {lab[100, 1350], lab[20, 1000], lab[20, 760]} - {0}
sky = np.isin(lab, list(keep)) & (yy < 340)
m = Image.fromarray((sky * 255).astype(np.uint8))
alpha = Image.eval(m, lambda v: 255 - v).filter(ImageFilter.GaussianBlur(0.8))
out = im.convert('RGBA'); out.putalpha(alpha)
out.save('public/garden/sky-front.webp', quality=88, method=6)
# 太陽改成正圓：原圖是 420x344 的橢圓
s = Image.open(sys.argv[1] if len(sys.argv) > 1 else 'public/garden/sun.webp').convert('RGBA')
s.resize((400, 400), Image.LANCZOS).save('public/garden/sun.webp', quality=92, method=6)
