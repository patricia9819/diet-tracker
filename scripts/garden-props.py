"""從花園背景切出可以點擊互動的物件（花房的門、兩盞燈籠、幾叢草叢），合成一張圖集 garden/props.webp，
位置寫進 garden/props.json（座標都是背景圖 1536×1024 的像素）。
用法：python3 scripts/garden-props.py public/garden"""
import sys, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

D = sys.argv[1].rstrip('/') + '/'
bg = Image.open(D + 'backdrop.webp').convert('RGBA')
W, H = bg.size

def poly(pts, feather=0.8):
    m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).polygon(pts, fill=255)
    return m.filter(ImageFilter.GaussianBlur(feather))

# 葉子的顏色（黃綠～綠、有點飽和），用來把草叢以外的柵欄、樹幹、椅子排除
import cv2
from scipy import ndimage
_hsv = cv2.cvtColor(np.array(bg.convert('RGB')), cv2.COLOR_RGB2HSV).astype(float)
_leaf = ((_hsv[..., 0] * 2 >= 38) & (_hsv[..., 0] * 2 <= 120) & (_hsv[..., 1] / 255 > 0.17)).astype(float)
_leaf = ndimage.binary_closing(ndimage.binary_opening(_leaf > 0.5, iterations=1), iterations=2)
_leaf = np.clip(ndimage.gaussian_filter(_leaf.astype(float), 1.2) * 1.3, 0, 1)

def ellipse(cx, cy, rx, ry, feather=5):
    m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=255)
    e = np.array(m.filter(ImageFilter.GaussianBlur(feather))).astype(float) / 255
    return Image.fromarray((e * _leaf * 255).astype(np.uint8), 'L')

PROPS = {
    # 花房的門：鉸鏈在左邊
    'door': poly([(968, 313), (1036, 299), (1044, 299), (1044, 460), (1052, 460), (1052, 483), (1044, 483), (1044, 589), (968, 584)]),
    # 燈籠：從掛鉤垂下來的燈罩
    'lampL': poly([(318, 220), (327, 220), (333, 235), (350, 250), (362, 266), (352, 272), (345, 326), (340, 334), (326, 346), (318, 346), (304, 334), (300, 326), (290, 272), (281, 266), (294, 250), (312, 235)]),
    'lampR': poly([(1424, 333), (1432, 333), (1437, 345), (1450, 355), (1457, 364), (1449, 368), (1444, 409), (1438, 415), (1431, 421), (1425, 421), (1418, 415), (1412, 409), (1405, 368), (1397, 364), (1405, 355), (1419, 345)]),
    # 幾叢草叢（邊緣柔和，搖動時跟背景自然融合）
    'bushA': ellipse(449, 456, 82, 62),
    'bushB': ellipse(682, 542, 82, 50),
    'bushD': ellipse(55, 690, 58, 108),
    'bushE': ellipse(1440, 610, 86, 66),
}
# 燈籠搖晃時會露出背景裡原本的燈籠 → 另做一塊「補好背景」的底圖墊在後面
_bgrgb = np.array(bg.convert('RGB'))
for k in ('lampL', 'lampR'):
    m = np.array(PROPS[k]) > 40
    big = ndimage.binary_dilation(m, iterations=4)
    fill = cv2.inpaint(_bgrgb, (big * 255).astype(np.uint8), 9, cv2.INPAINT_TELEA)
    a = np.clip(ndimage.gaussian_filter(ndimage.binary_dilation(big, iterations=3).astype(float), 2) * 1.4, 0, 1)
    patch = Image.fromarray(np.dstack([fill, a * 255]).astype(np.uint8), 'RGBA')
    PROPS[k + 'bg'] = Image.fromarray((a * 255).astype(np.uint8), 'L')
    PROPS[k + 'bg'].patch = patch

pieces, meta, x = [], {}, 0
for k, m in PROPS.items():
    bb = m.getbbox()
    src = getattr(m, 'patch', None)
    rgba = (src if src is not None else bg).crop(bb); a = m.crop(bb)
    rgba.putalpha(a)
    pieces.append((x, rgba))
    meta[k] = {'x': bb[0], 'y': bb[1], 'w': bb[2] - bb[0], 'h': bb[3] - bb[1], 'ax': x}
    x += rgba.width + 2
atlas = Image.new('RGBA', (x, max(p.height for _, p in pieces)))
for ax, p in pieces: atlas.paste(p, (ax, 0))
atlas.save(D + 'props.webp', quality=90, method=6)
json.dump({'w': atlas.width, 'h': atlas.height, 'props': meta}, open(D + 'props.json', 'w'))
print(atlas.size, meta)
