"""個別重切「成花」：淡色花瓣（淡粉紅、淡黃綠）和米色底很接近時，混合去背會咬掉花瓣，
改用純 AI 去背（rembg），再去掉底下的標籤邊、土色，並以莖為中心擺正。
用法：python3 scripts/recut-bloom.py <4 倍放大圖鑑> <輸出資料夾> <id> <種子 x> <種子 y>"""
import sys
import numpy as np, cv2
from PIL import Image
from scipy import ndimage
from rembg import new_session, remove

big, out_dir, fid, sx, sy = sys.argv[1], sys.argv[2].rstrip('/') + '/', sys.argv[3], int(sys.argv[4]), int(sys.argv[5])
c = Image.open(big).convert('RGB').crop(tuple(v * 4 for v in (sx + 326, sy - 91, sx + 438, sy + 27)))
r = np.array(remove(c, session=new_session('isnet-general-use'), post_process_mask=True)).astype(float)
rgb, a = r[..., :3], r[..., 3] / 255
H, W = a.shape
R, G, B = rgb[..., 0], rgb[..., 1], rgb[..., 2]
mx, mn = rgb.max(2), rgb.min(2); sat = (mx - mn) / (mx + 1e-6); lum = rgb.mean(2)
pill = (lum > 196) & (sat < 0.26) & (R - G >= 4) & (G - B >= 6); pill[:int(H * 0.8)] = False   # 底下標籤的米色邊
a[pill] = 0
m = a > 0.5; lab, n = ndimage.label(m)
if n:
    sz = ndimage.sum(m, lab, range(1, n + 1))
    a = a * ndimage.binary_dilation(np.isin(lab, [i + 1 for i, v in enumerate(sz) if v >= sz.max() * 0.05]), iterations=4)
hsv = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2HSV).astype(float)
brown = (hsv[..., 0] * 2 >= 8) & (hsv[..., 0] * 2 <= 42) & (hsv[..., 1] / 255 > 0.2) & (hsv[..., 2] / 255 < 0.85) & (R > G) & (G >= B - 6) & (a > 0.2)
brown[:int(H * 0.8)] = False
brown = ndimage.binary_dilation(ndimage.binary_opening(brown), iterations=2)
a = a * (1 - np.clip(ndimage.gaussian_filter(brown.astype(float), 1.0) * 1.5, 0, 1))
o = Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8), 'RGBA'); o = o.crop(o.getbbox())
al = np.array(o)[..., 3].astype(float); base = al[int(al.shape[0] * 0.85):]
cx = (base.sum(0) * np.arange(al.shape[1])).sum() / max(base.sum(), 1); half = int(max(cx, al.shape[1] - cx)) + 2
cv = Image.new('RGBA', (half * 2, o.height)); cv.paste(o, (int(half - cx), 0))
cv.save(f'{out_dir}{fid}-4.webp', quality=90, method=4)
# 花圃版：底部淡出、一半解析度
ga = np.array(cv).astype(float); A = ga[..., 3] / 255; h = A.shape[0]; fade = max(4, int(h * 0.1)); A[h - fade:] *= np.linspace(1, 0.15, fade)[:, None]
g = Image.fromarray(np.dstack([ga[..., :3], A * 255]).astype(np.uint8), 'RGBA')
g.resize((g.width // 2, g.height // 2), Image.LANCZOS).save(f'{out_dir}{fid}-g4.webp', quality=88, method=6)
print(fid, cv.size)
