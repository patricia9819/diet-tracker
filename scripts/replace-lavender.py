"""用新的薰衣草圖（紫色系圖鑑截圖）換掉 f02 的五個生長階段與肖像。
用法：python3 scripts/replace-lavender.py <4 倍放大圖> <輸出資料夾>"""
import sys, numpy as np, cv2
from PIL import Image, ImageDraw
from scipy import ndimage
from rembg import new_session, remove
BIG = Image.open(sys.argv[1]).convert('RGB'); OUT = sys.argv[2].rstrip('/') + '/'
S = new_session('isnet-general-use')
BOXES = {0: (283, 146, 320, 176), 1: (352, 126, 410, 181), 2: (432, 98, 512, 181), 3: (528, 86, 618, 181), 4: (622, 70, 742, 183)}

def clean(rgb, a):
    H = a.shape[0]
    R, G, B = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx, mn = rgb.max(2), rgb.min(2); sat = (mx - mn) / (mx + 1e-6); lum = rgb.mean(2)
    hsv = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2HSV).astype(float); h = hsv[..., 0] * 2; s = hsv[..., 1] / 255
    cream = (lum > 185) & (sat < 0.3) & (R - G >= 2) & (G - B >= 4)           # 米色紙底、標籤
    shadow = (h >= 14) & (h <= 52) & (s >= 0.05) & (s <= 0.40) & (R >= G) & (G >= B) & (lum > 120)
    shadow |= (lum > 165) & (sat < 0.25) & (G >= B - 3)   # 偏白的紙邊（淡紫花苞是藍 > 綠，不會被剝）
    a = np.where(cream, 0, a)
    for _ in range(60):                                                       # 從邊緣剝掉陰影
        solid = a > 0.15; edge = solid & ~ndimage.binary_erosion(solid)
        kill = edge & shadow
        if kill.sum() < 2: break
        a[kill] = 0
    m = a > 0.3; lab, n = ndimage.label(m, structure=np.ones((3, 3)))
    if n:
        sz = ndimage.sum(m, lab, range(1, n + 1)); a = a * np.isin(lab, [i + 1 for i, x in enumerate(sz) if x >= sz.max() * 0.02])
    a = np.minimum(a, np.clip(ndimage.gaussian_filter((a > 0.3).astype(float), 0.7) * 1.3, 0, 1))
    return a

def finish(rgb, a, center=True):
    o = Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8), 'RGBA'); o = o.crop(o.getbbox())
    if not center: return o
    al = np.array(o)[..., 3].astype(float); base = al[int(al.shape[0] * 0.85):]
    cx = (base.sum(0) * np.arange(al.shape[1])).sum() / max(base.sum(), 1); half = int(max(cx, al.shape[1] - cx)) + 2
    cv = Image.new('RGBA', (half * 2, o.height)); cv.paste(o, (int(half - cx), 0)); return cv

for st, box in BOXES.items():
    c = BIG.crop(tuple(v * 4 for v in box)); rgb = np.array(c).astype(float)
    if st == 0:   # 種子：棕色、有飽和度的像素
        hsv = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2HSV).astype(float)
        m = (hsv[..., 1] > 55) & (hsv[..., 2] < 235) & (rgb[..., 0] > rgb[..., 2] + 20)
        m = ndimage.binary_fill_holes(ndimage.binary_opening(m, iterations=2))
        lab, n = ndimage.label(m); sz = ndimage.sum(m, lab, range(1, n + 1)); m = lab == (np.argmax(sz) + 1)
        a = np.clip(ndimage.gaussian_filter(m.astype(float), 1.2) * 1.4, 0, 1)
        finish(rgb, a, False).save(f'{OUT}f02-0.webp', quality=92, method=4); continue
    a = np.array(remove(c, session=S, post_process_mask=True)).astype(float)[..., 3] / 255
    finish(rgb, clean(rgb, a)).save(f'{OUT}f02-{st}.webp', quality=92, method=4)
    print(st, 'ok', flush=True)

# 圓形肖像
cx, cy, R = 91, 150, 67
p = BIG.crop(((cx - R) * 4, (cy - R) * 4, (cx + R) * 4, (cy + R) * 4)).resize((400, 400), Image.LANCZOS)
mask = Image.new('L', (1600, 1600), 0); ImageDraw.Draw(mask).ellipse((10, 10, 1590, 1590), fill=255)
po = Image.new('RGBA', (400, 400)); po.paste(p, (0, 0), mask.resize((400, 400), Image.LANCZOS)); po.save(f'{OUT}f02-p.webp', quality=90, method=4)
