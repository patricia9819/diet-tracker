"""把 6×4 的徽章圖切成 24 個（彩色＝達成、無色＝未達成），去掉白色外框以外的背景。
用法：python3 scripts/slice-badges.py <彩色圖> <無色圖> public/badges"""
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

def runs(a, th):
    r, s = [], None
    for i, v in enumerate(a > th):
        if v and s is None: s = i
        if not v and s is not None: r.append((s, i)); s = None
    if s is not None: r.append((s, len(a)))
    return [x for x in r if x[1] - x[0] > 40]

def cut(path, prefix, out):
    im = Image.open(path).convert('RGB'); a = np.array(im).astype(int)
    dark = a.min(2) < 225
    cols, rows = runs(dark.sum(0), 5), runs(dark.sum(1), 5)
    assert len(cols) == 6 and len(rows) == 4, (cols, rows)
    n = 0
    for (y0, y1) in rows:
        for (x0, x1) in cols:
            # 用六角形遮罩（尖頂朝上）切出徽章，不會帶到鄰居或吃掉白色圖案
            c = a[y0:y1, x0:x1]; h, w = c.shape[:2]
            m = Image.new('L', (w * 4, h * 4), 0)
            W, H, i = w * 4, h * 4, 6
            ImageDraw.Draw(m).polygon([(W / 2, i), (W - i, H * .25), (W - i, H * .75), (W / 2, H - i), (i, H * .75), (i, H * .25)], fill=255)
            m = m.resize((w, h), Image.LANCZOS)
            img = Image.fromarray(c.astype(np.uint8), 'RGB').convert('RGBA'); img.putalpha(m)
            s = max(img.size); sq = Image.new('RGBA', (s, s)); sq.paste(img, ((s - img.width) // 2, (s - img.height) // 2))
            sq.resize((240, 240), Image.LANCZOS).save(f'{out}/{prefix}{n:02d}.webp', quality=88, method=6)
            n += 1

cut(sys.argv[1], 'b', sys.argv[3]); cut(sys.argv[2], 'g', sys.argv[3])
