"""把每株花（花苗～成花）拆成「土」與「植物」兩層，讓隨風搖曳時只有植物動、土不動。
- fXX-N.webp  → 只剩植物（土色像素拿掉）
- fXX-Ns.webp → 只有土堆（被莖擋住的地方用周圍的土補起來）
manifest 每種花加上 pivot：植物搖擺的支點，離圖片底部的比例。
用法：python3 scripts/split-soil.py <flowers 資料夾>（在 garden-sprites.py 之後執行）"""
import sys, json
import numpy as np, cv2
from PIL import Image
from scipy import ndimage

D = sys.argv[1].rstrip('/') + '/'
man = json.load(open(D + 'manifest.json'))
# 第二個參數（例如 f40）：只處理這個 id 以後的花，舊的花不會被重複處理
ONLY_FROM = sys.argv[2] if len(sys.argv) > 2 else ''
for fl in man['flowers']:
    if fl['id'] < ONLY_FROM: continue
    piv = [0.0]
    for st in (1, 2, 3):
        path = f"{D}{fl['id']}-{st}.webp"
        im = np.array(Image.open(path).convert('RGBA')).astype(float)
        rgb, a = im[..., :3], im[..., 3] / 255
        r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
        H, W = a.shape
        hsv = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2HSV).astype(float)
        hue, sat, val = hsv[..., 0] * 2, hsv[..., 1] / 255, hsv[..., 2] / 255
        # 土：棕色（偏紅黃、中低亮度、有一點飽和），只在圖片下方
        brown = (hue >= 8) & (hue <= 42) & (sat > 0.22) & (val < 0.82) & (val > 0.18) & (r > g) & (g >= b - 6) & (a > 0.3)
        brown[: int(H * 0.55)] = False
        brown = ndimage.binary_opening(brown, iterations=2)
        lab, n = ndimage.label(brown)
        if not n:
            piv.append(0.0); print(fl['id'], st, 'no soil'); continue
        sizes = ndimage.sum(brown, lab, range(1, n + 1))
        objs = ndimage.find_objects(lab)
        # 只留碰到圖片最底部的棕色塊（土堆），避免把橘色、棕色的花心當成土
        soil = np.isin(lab, [i + 1 for i, v in enumerate(sizes) if v >= sizes.max() * 0.08 and v > 40 and objs[i][0].stop >= H * 0.9])
        if not soil.any():
            piv.append(0.0); print(fl['id'], st, 'no soil'); continue
        ys = np.where(soil.any(1))[0]
        # 土堆的外形：橫向閉合、補洞（被莖擋住的部分），限制在原本不透明的範圍內再略為擴張
        hull = ndimage.binary_closing(soil, structure=np.ones((5, 25)), iterations=2)
        hull = ndimage.binary_fill_holes(hull)
        hull &= ndimage.binary_dilation(a > 0.3, iterations=3)
        hull[: ys.min()] = False
        # 土層：莖擋住的地方用周圍的土色補
        hole = (hull & ~soil).astype(np.uint8) * 255
        soil_rgb = cv2.inpaint(np.ascontiguousarray(rgb.astype(np.uint8)), hole, 7, cv2.INPAINT_TELEA)
        soft = ndimage.gaussian_filter(hull.astype(float), 1.2)
        sa = np.clip(np.minimum(soft * 1.4, np.maximum(a, soft)), 0, 1)
        Image.fromarray(np.dstack([soil_rgb, sa * 255]).astype(np.uint8), 'RGBA').save(f"{D}{fl['id']}-{st}s.webp", quality=90, method=4)
        # 植物層：拿掉土色像素（莖、葉子即使疊在土上也保留）
        cut = ndimage.binary_dilation(soil, iterations=2) & hull
        pa = a * (1 - np.clip(ndimage.gaussian_filter(cut.astype(float), 1.0) * 1.5, 0, 1))
        Image.fromarray(np.dstack([rgb, pa * 255]).astype(np.uint8), 'RGBA').save(path, quality=90, method=4)
        # 支點：土堆頂端再往下一點（莖插進土裡的位置）
        top = ys.min() + (ys.max() - ys.min()) * 0.3
        piv.append(float(round((H - top) / H, 3)))
    # 成花：土幾乎被葉子蓋住，切出來會破碎 → 拿掉底部的土色，改用「成長 75%」的完整土堆墊在後面（前端依 soil4 擺放）
    path = f"{D}{fl['id']}-4.webp"
    im = np.array(Image.open(path).convert('RGBA')).astype(float)
    rgb, a = im[..., :3], im[..., 3] / 255
    H, W = a.shape
    hsv = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2HSV).astype(float)
    hue, sat, val = hsv[..., 0] * 2, hsv[..., 1] / 255, hsv[..., 2] / 255
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    brown = (hue >= 8) & (hue <= 42) & (sat > 0.2) & (val < 0.85) & (r > g) & (g >= b - 6) & (a > 0.2)
    brown[: int(H * 0.8)] = False
    brown = ndimage.binary_dilation(ndimage.binary_opening(brown), iterations=2)
    pa = a * (1 - np.clip(ndimage.gaussian_filter(brown.astype(float), 1.0) * 1.5, 0, 1))
    Image.fromarray(np.dstack([rgb, pa * 255]).astype(np.uint8), 'RGBA').save(path, quality=90, method=4)
    try:
        s3 = Image.open(f"{D}{fl['id']}-3s.webp")
        bb = s3.getbbox(); mound = s3.crop(bb)
        k = min(1.25, W * 0.62 / mound.width)
        mound = mound.resize((max(1, int(mound.width * k)), max(1, int(mound.height * k))), Image.LANCZOS)
        # 不另存檔（檔案數有上限）：記下「成長 75%」土堆圖要畫在成花圖裡的位置與大小（百分比）
        px, py = (W - mound.width) // 2, H - mound.height
        fl['soil4'] = [round((px - bb[0] * k) / W * 100, 2), round((py - bb[1] * k) / H * 100, 2), round(s3.width * k / W * 100, 2), round(s3.height * k / H * 100, 2)]
        piv.append(float(round(mound.height * 0.6 / H, 3)))
    except FileNotFoundError:
        piv.append(0.0)
    fl['pivot'] = piv
    print(fl['id'], piv, flush=True)
json.dump(man, open(D + 'manifest.json', 'w'), ensure_ascii=False)
