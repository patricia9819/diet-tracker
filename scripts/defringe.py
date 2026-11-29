"""去掉花朵邊緣殘留的米色紙邊（偏暖、很亮、低飽和、而且在邊緣的像素），一圈一圈往內剝。
粉紅（藍 > 綠）、黃（紅藍差大）、淺綠（綠 > 紅）的花瓣不會被當成紙邊。
用法：python3 scripts/defringe.py <資料夾> <從哪個 id 開始，例如 f40>"""
import sys, glob, os
import numpy as np
from PIL import Image
from scipy import ndimage

D, FROM = sys.argv[1].rstrip('/') + '/', sys.argv[2]
for path in sorted(glob.glob(D + 'f??-[1-4].webp') + glob.glob(D + 'f??-g[234].webp')):
    if os.path.basename(path)[:3] < FROM: continue
    im = np.array(Image.open(path).convert('RGBA')).astype(float)
    rgb, a = im[..., :3], im[..., 3] / 255
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx, mn = rgb.max(2), rgb.min(2)
    sat = (mx - mn) / (mx + 1e-6); lum = rgb.mean(2)
    cream = (lum > 196) & (sat < 0.26) & (r - g >= 4) & (g - b >= 6) & (r - b < 48)  # 米色：綠明顯大於藍；淡粉紅花瓣的綠≈藍，不會被剝掉
    removed = 0
    for _ in range(int(max(im.shape[:2]) / 40) + 4):
        solid = a > 0.25
        edge = solid & ~ndimage.binary_erosion(solid, iterations=2)
        kill = edge & cream
        if kill.sum() < 3: break
        a[kill] = 0; removed += int(kill.sum())
    # 邊緣稍微柔化，避免剝完變鋸齒
    m = a > 0.25
    a = np.minimum(a, np.clip(ndimage.gaussian_filter(m.astype(float), 0.8) * 1.25, 0, 1))
    Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8), 'RGBA').save(path, quality=90, method=4)
    if removed: print(os.path.basename(path), removed)
