"""成花的土堆對準莖：在成花圖下方 20% 找細的直條（莖），取中位數當莖的位置，把 soil4 的土堆中心移過去。
用法：python3 scripts/center-soil4.py public/flowers"""
import sys, json, numpy as np
from PIL import Image
D = sys.argv[1].rstrip('/') + '/'
m = json.load(open(D + 'manifest.json'))
for f in m['flowers']:
    if not f.get('soil4'): continue
    a = np.array(Image.open(f"{D}{f['id']}.webp").convert('RGBA'))
    x, y, w, h = f['atlas']['r']['4']; al = a[y:y + h, x:x + w, 3] > 128
    pts = []
    for yy in range(int(h * 0.80), h - 2, 3):
        e = np.where(np.diff(np.r_[0, al[yy].astype(int), 0]))[0].reshape(-1, 2)
        pts += [(s + t) / 2 for s, t in e if 2 <= t - s <= w * 0.12]
    if not pts: continue
    stem = float(np.median(pts)) / w * 100
    # 土堆在 3s 畫布裡不一定置中：用土堆實際的水平中心
    sx, sy, sw, sh = f['atlas']['r']['3s']; sa = a[sy:sy + sh, sx:sx + sw, 3].astype(float)
    mc = (sa.sum(0) * np.arange(sw)).sum() / max(sa.sum(), 1) / sw     # 0–1
    old = f['soil4'][0] + f['soil4'][2] * mc
    if abs(stem - old) > 1.5:
        f['soil4'][0] = round(stem - f['soil4'][2] * mc, 2)
        print(f['id'], f['name'], round(old, 1), '->', round(stem, 1))
json.dump(m, open(D + 'manifest.json', 'w'), ensure_ascii=False)
