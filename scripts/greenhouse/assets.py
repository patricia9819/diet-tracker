"""花房素材：三個視角的背景、接縫的白柱、盆土。
用法：python3 assets.py <正面.png> <左邊.png> <右邊.png> <輸出資料夾 public/garden>
三張圖都是 1536×1024，由左到右排成 [左邊][正面][右邊] 一整條；接縫用一根白色木柱蓋住，柱子站在底下的花叢後面，柱腳再補一小叢雛菊。"""
import sys, io, base64
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from cluster import parts, place

W, H = 1536, 1024
HALF = 92          # 柱子圖從接縫往左右各延伸幾像素（含陰影和柱腳的花叢）
BODY = 21          # 柱身半寬
MASK_END = 892     # 這條線以上，兩邊原圖的花叢蓋在柱子前面；以下由補上的花叢蓋住

def load(p): return np.array(Image.open(p).convert('RGB')).astype(float)

def grain(src):
    """從左邊牆右側的木柱取紙紋，去掉明暗只留紋理"""
    s = src[110:780, 1526:1535]
    s = s - nd.gaussian_filter(s, (9, 9, 0))
    t = np.concatenate([s, s[:, ::-1]], 1); t = np.concatenate([t, t[::-1]], 0)
    t = np.tile(t, (2, 4, 1))
    return t[:H, :BODY * 2]

def post(tex):
    """柱身：中間凸起的一條，兩側各退一階，左亮右暗"""
    x = np.arange(BODY * 2) + .5
    base = np.array([243, 217, 199.])
    k = np.ones(BODY * 2)
    k[x < 9] = .955; k[x > BODY * 2 - 9] = .93                      # 兩側退後的一階
    k *= 1 + .02 * np.cos((x / (BODY * 2) - .35) * np.pi)            # 微微的圓弧
    for c, w, v in ((.8, .9, 1.09), (9.6, .9, 1.075), (8.4, .8, .86), (BODY * 2 - 9.4, .8, .87), (BODY * 2 - .8, 1.0, .80)):   # 亮邊與陰影線
        k = k * (1 + (v - 1) * np.exp(-((x - c) / w) ** 2))
    return np.clip(base[None, None] * k[None, :, None] + tex * 1.1, 0, 255)

def plants(im, side, y0):
    """柱子前面的花叢（薰衣草、葉子）：回傳 0–1 的遮罩"""
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    purple = (b - g > 16) & (b > r - 22)
    green = (g > b + 22) & (g >= r - 14) & (g > 138)
    dark = (r + g + b) / 3 < 118
    m = {'lav': purple | dark, 'ivy': green | purple, 'none': np.zeros_like(purple)}[side]
    m[:y0] = False
    m = nd.binary_closing(m, np.ones((3, 3)), iterations=2)
    m = nd.binary_opening(m, np.ones((3, 3)))
    lb, n = nd.label(m); sz = nd.sum(m, lb, range(1, n + 1)) if n else []
    m = np.isin(lb, [i + 1 for i in range(n) if sz[i] > 60])
    m = nd.binary_fill_holes(m)
    return np.clip(nd.gaussian_filter(m.astype(float), .8) * 1.15, 0, 1)

# 柱腳的花叢：(零件, 離接縫的距離, y, 大小, 左右翻, 旋轉, 明暗)，由後往前畫
BASE = {
    'l': [('v1', 3, 842, 1.0, True, 0, .97), ('l1', -10, 936, .80, False, 118, .80), ('l2', 20, 934, .80, True, -112, .84), ('l1', -52, 968, .82, True, 24, .90), ('l2', 52, 966, .84, False, -22, .90),
          ('l1', -36, 996, 1.0, True, 0, 1), ('l2', 38, 998, 1.0, False, 0, 1), ('l3', 0, 1010, 1.0, False, 0, .97),
          ('d4', 7, 908, .98, False, 0, 1), ('d2', -24, 936, .96, False, 0, 1), ('d3', 25, 958, .96, True, 0, 1)],
    'r': [('l2', 8, 936, .80, True, -104, .80), ('l1', -22, 938, .78, False, 112, .84), ('l2', -50, 970, .84, True, 20, .90), ('l1', 52, 966, .82, False, -20, .90),
          ('l2', -38, 998, 1.0, True, 0, 1), ('l1', 38, 996, 1.0, False, 0, 1), ('l3', 2, 1010, 1.0, True, 0, .97),
          ('d4', -8, 910, .98, True, 0, 1), ('d1', 23, 934, .98, True, 0, 1), ('d3', -24, 958, .96, False, 0, 1)],
}

def seam(tex, left, right, lk, rk, P, base):
    o = np.zeros((H, HALF * 2, 4)); a = o[..., 3]
    x = np.arange(HALF * 2) + .5 - HALF
    d = np.clip(np.abs(x) - BODY, 0, None)
    sh = np.where(np.abs(x) > BODY, .34 * np.exp(-(d / 6.5)), 0); sh[sh < .01] = 0
    o[..., :3] = np.array([92, 66, 52.]); a[:] = sh[None]
    o[:, HALF - BODY:HALF + BODY, :3] = post(tex); a[:, HALF - BODY:HALF + BODY] = 1
    m = np.concatenate([plants(left.copy(), *lk)[:, W - HALF:], plants(right.copy(), *rk)[:, :HALF]], 1)
    m *= np.clip((MASK_END - np.arange(H)) / 10., 0, 1)[:, None]
    a *= 1 - m
    o[..., 3] = a * 255
    im = Image.fromarray(o.clip(0, 255).astype(np.uint8), 'RGBA')
    cv = Image.new('RGBA', (HALF * 4, H * 2))
    for n, dx, y, k, fl, rot, sd in base: place(cv, P, n, HALF + dx, y, k, fl, rot, 2, sd)
    im.alpha_composite(cv.resize(im.size, Image.LANCZOS))
    return im

def lqip(im):
    b = io.BytesIO(); im.resize((48, 32), Image.LANCZOS).save(b, 'WEBP', quality=30); return base64.b64encode(b.getvalue()).decode()

if __name__ == '__main__':
    front, left, right = map(load, sys.argv[1:4]); out = sys.argv[4].rstrip('/') + '/'
    for n, p in (('gh-front', sys.argv[1]), ('gh-left', sys.argv[2]), ('gh-right', sys.argv[3])):
        im = Image.open(p).convert('RGB'); im.save(f'{out}{n}.webp', quality=82, method=6); print(n, 'data:image/webp;base64,' + lqip(im))
    # 盆土：借花園花圃的土，調成育苗盆那種深褐色
    bed = Image.open(f'{out}backdrop.webp').convert('RGB').crop((545, 662, 695, 702)); b = np.array(bed.resize((300, 80), Image.LANCZOS)).astype(float)
    b = (b - b.mean((0, 1))) * 1.3 + np.array([120, 82, 54.]); Image.fromarray(b.clip(0, 255).astype(np.uint8)).save(out + 'gh-soil.webp', quality=86, method=6)
    tex = grain(left)
    P = parts({'front': front, 'left': left, 'right': right})
    seam(tex, left, front, ('lav', 766), ('ivy', 752), P, BASE['l']).save(out + 'gh-post-l.webp', quality=88, method=6)
    seam(tex, front, right, ('none', 0), ('lav', 766), P, BASE['r']).save(out + 'gh-post-r.webp', quality=88, method=6)
