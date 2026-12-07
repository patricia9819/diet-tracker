"""把四張圓角方形插圖去背：從圖片外圍往內找陰影最深的那一圈（就是圖塊的邊），再用圓角方形遮罩切齊，去掉白底和陰影。
用法：python3 scripts/cut-meal-tiles.py <輸出資料夾> 早餐圖 午餐圖 晚餐圖 點心圖"""
import sys
import numpy as np
from PIL import Image, ImageDraw
out = sys.argv[1]

def lead(line):
    """左、上邊（迎光面沒有陰影）：第一個連續 8px 都不是純白背景的位置"""
    for i in range(len(line) - 8):
        if (line[i:i + 8] < 250).all(): return i
    return 0

def side(line):
    """從外往內：先遇到陰影（< 238），在接下來 40px 內找最暗的位置＝邊界"""
    for i, v in enumerate(line):
        if v < 238:
            seg = line[i:i + 40]; return i + int(np.argmin(seg))
    return 0

for name, path in zip(['breakfast', 'lunch', 'dinner', 'snack'], sys.argv[2:6]):
    im = Image.open(path).convert('RGB'); g = np.array(im.convert('L')).astype(int); H, W = g.shape
    ls, rs, ts, bs = [], [], [], []
    for f in (.35, .5, .65):
        y, x = int(H * f), int(W * f)
        ls.append(lead(g[y])); rs.append(W - 1 - side(g[y][::-1]))
        ts.append(lead(g[:, x])); bs.append(H - 1 - side(g[:, x][::-1]))
    l, r, t, b = int(np.median(ls)) + 1, int(np.median(rs)) - 2, int(np.median(ts)) + 1, int(np.median(bs)) - 2
    tile = im.crop((l, t, r, b)); w, h = tile.size
    k = 4; m = Image.new('L', (w * k, h * k), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, w * k - 1, h * k - 1), radius=int(min(w, h) * 0.17 * k), fill=255)
    tile = tile.convert('RGBA'); tile.putalpha(m.resize((w, h), Image.LANCZOS))
    tile.resize((240, round(240 * h / w)), Image.LANCZOS).save(f'{out}/{name}.webp', quality=90, method=6)
    print(name, (l, t, r, b), (W, H))
