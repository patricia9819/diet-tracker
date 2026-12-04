"""重新切所有花的生長階段 1–4（花苗～成花）：
- 每個階段用加寬的框（到相鄰箭頭為止），不會切掉旁邊的葉子、花瓣
- BiRefNet AI 去背 → 土堆以下（標籤）全部去掉 → 只留跟植物連在一起的部分（去掉箭頭、鄰居）
- 從邊緣剝掉跟卡片底色相近的毛邊，半透明邊緣改用旁邊實心像素的顏色
- 以土堆中心（沒有土就用莖底）對齊到圖片正中央
用法：python3 scripts/recut-all.py <seedtab.json> <4 倍圖鑑資料夾> <輸出資料夾> [fid ...]"""
import sys, json, os
import numpy as np, cv2
from PIL import Image
from scipy import ndimage
from rembg import new_session, remove

TAB = json.load(open(sys.argv[1])); X4 = sys.argv[2].rstrip('/') + '/'; OUT = sys.argv[3].rstrip('/') + '/'
ONLY = sys.argv[4:]
os.makedirs(OUT, exist_ok=True)
SESSION = new_session('birefnet-general-lite')
# 各階段相對種子 x 的左右範圍（原圖像素），上下範圍
XR = {1: (38, 126), 2: (120, 222), 3: (213, 320), 4: (310, 466)}
YR = (-112, 30)
_big = {}

def big(chart):
    if chart not in _big: _big.clear(); _big[chart] = Image.open(X4 + chart + '-image.png').convert('RGB')
    return _big[chart]

def hsv(rgb):
    h = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2HSV).astype(float)
    return h[..., 0] * 2, h[..., 1] / 255, h[..., 2] / 255

def soil_mask(rgb, a):
    h, s, v = hsv(rgb)
    # 土：偏暗的棕色（紅、橘色花瓣比較亮，向日葵的花心不在最底下）
    m = (h >= 15) & (h <= 40) & (s > 0.35) & (s < 0.85) & (v > 0.25) & (v < 0.74) & (a > 0.5)
    m[: int(m.shape[0] * 0.78)] = False
    return ndimage.binary_opening(m, iterations=2)

def cut(fid, st):
    chart, sx, sy = TAB[fid]
    x0, x1 = XR[st]
    box = (sx + x0, sy + YR[0], sx + x1, sy + YR[1])
    c = big(chart).crop(tuple(v * 4 for v in box))
    rgb = np.array(c).astype(float)
    a = np.array(remove(c, session=SESSION, post_process_mask=False)).astype(float)[..., 3] / 255
    H, W = a.shape
    # 1) 土堆以下（標籤、卡片邊）全部去掉
    soil = soil_mask(rgb, a)
    rows = np.where(soil.sum(1) > 12)[0]
    if len(rows):
        a[rows.max() + 6:] = 0
    # 標籤（淡桃色圓角框）在最底下：找出從底部往上連續、寬度夠的淡桃色列，從那裡以下全部去掉
    hh, ss, vv = hsv(rgb)
    pill = (hh >= 8) & (hh <= 42) & (ss > 0.04) & (ss < 0.38) & (vv > 0.8) & (a > 0.3)
    cnt = pill.sum(1)
    ys = np.where(a.max(1) > 0.3)[0]
    if len(ys):
        y = ys.max(); top = None
        while y > H * 0.6 and (cnt[y] > W * 0.1 or (top is not None and cnt[y] > W * 0.04)):
            top = y; y -= 1
        if top is not None and ys.max() - top > 6: a[max(0, top - 4):] = 0
    # 2) 只留主體與跟它連在一起／在它範圍內的部分
    m = a > 0.45
    lab, n = ndimage.label(m, structure=np.ones((3, 3)))
    if n:
        sz = ndimage.sum(m, lab, range(1, n + 1)); main = int(np.argmax(sz)) + 1
        sl = ndimage.find_objects(lab)[main - 1]
        keep = [main]
        near_main = ndimage.distance_transform_edt(lab != main) < (26 if st == 4 else 7)   # 成花：離主體很近的花瓣也留；其他階段只留碰到主體的（去掉掉落的花瓣、葉片裝飾）
        for i, o in enumerate(ndimage.find_objects(lab)):
            if i + 1 == main or sz[i] < max(60, sz[main - 1] * 0.004): continue
            if (near_main & (lab == i + 1)).any(): keep.append(i + 1)
        a = a * ndimage.binary_dilation(np.isin(lab, keep), iterations=3)
    # 3) 毛邊：從邊緣往內剝掉跟卡片底色相近的像素
    bgpx = rgb[(a < 0.05)]
    bg = np.median(bgpx, 0) if len(bgpx) > 100 else np.array([243, 233, 220.])
    lab_img = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2LAB).astype(float)
    bg_lab = cv2.cvtColor(bg.reshape(1, 1, 3).astype(np.uint8), cv2.COLOR_RGB2LAB).astype(float)[0, 0]
    dist = np.sqrt(((lab_img - bg_lab) ** 2).sum(2))
    R, G, B = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    warm = (R - B >= 8) & (G - B >= 3)
    near = (dist < 16) | ((dist < 30) & warm & (hsv(rgb)[1] < 0.32))
    sure = a > 0.97                                   # AI 很確定是花的地方（白色花瓣）不剝
    for _ in range(14):
        solid = a > 0.2
        edge = solid & ~ndimage.binary_erosion(solid)
        kill = edge & near & (~sure | (dist < 7))
        if kill.sum() < 3: break
        a[kill] = 0
    a = np.where((a < 0.6) & near, 0, a)
    # 花瓣、葉子之間的小破洞補回來
    m = a > 0.4; holes = ndimage.binary_fill_holes(m) & ~m
    hl, hn = ndimage.label(holes)
    if hn:
        hs = ndimage.sum(holes, hl, range(1, hn + 1))
        small = np.isin(hl, [i + 1 for i, x in enumerate(hs) if x < 900])
        a = np.where(small & ~near, 1.0, a)          # 只補不是卡片底色的破洞（葉子間真正的空隙不補）
    # 4) 邊緣柔化、去色邊
    m = a > 0.4
    a = np.minimum(np.maximum(a, ndimage.binary_erosion(m, iterations=2) * 1.0), np.clip(ndimage.gaussian_filter(m.astype(float), 0.8) * 1.25, 0, 1))
    solid = a > 0.9
    if solid.any():
        idx = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True)
        rgb = np.where((a < 0.9)[..., None], rgb[idx[0], idx[1]], rgb)
    out = Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8), 'RGBA')
    bb = out.getbbox(); out = out.crop(bb)
    # 5) 對齊：土堆中心（沒有土就用莖底）放到正中間
    al = np.array(out)[..., 3].astype(float) / 255
    so = soil_mask(np.array(out)[..., :3].astype(float), al)
    if so.sum() > 200:
        cx = np.where(so)[1].mean()
    else:
        base = al[int(al.shape[0] * 0.9):]
        cx = (base.sum(0) * np.arange(al.shape[1])).sum() / max(base.sum(), 1)
    half = int(max(cx, al.shape[1] - cx)) + 2
    cv = Image.new('RGBA', (half * 2, out.height)); cv.paste(out, (int(half - cx), 0))
    return cv

if __name__ == '__main__':
    # 參數可以寫 f05 或 f05:34（只重切第 3、4 階段）
    for arg in (ONLY or sorted(TAB)):
        fid, _, sts = arg.partition(':')
        for st in (map(int, sts) if sts else (1, 2, 3, 4)):
            cut(fid, st).save(f'{OUT}{fid}-{st}.webp', quality=92, method=4)
        print(arg, flush=True)
