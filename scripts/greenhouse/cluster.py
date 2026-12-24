"""柱腳的花叢：從三張花房圖切出完整的雛菊和葉子，重新排成一小叢，蓋住兩張圖接縫的底部。"""
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as nd

K = 4   # 去背時放大的倍率
# 名稱: (哪張圖, 大略輪廓)。座標＝原圖像素；輪廓之後用 GrabCut 貼齊實際邊緣
PARTS = {
    'd1': ('right', [[1428, 940], [1433, 931], [1443, 931], [1437, 921], [1443, 914], [1455, 915], [1460, 921], [1462, 912], [1470, 910], [1479, 914], [1481, 924], [1478, 931], [1489, 926], [1498, 930], [1498, 939], [1490, 945], [1484, 947], [1489, 955], [1484, 960], [1474, 959], [1468, 952], [1466, 961], [1456, 963], [1445, 958], [1446, 947], [1436, 948]]),
    'd2': ('right', [[10, 948], [16, 940], [28, 940], [21, 933], [26, 926], [36, 926], [43, 932], [44, 925], [53, 922], [63, 925], [66, 932], [64, 938], [74, 936], [83, 942], [84, 950], [78, 957], [68, 957], [75, 965], [70, 971], [60, 969], [53, 962], [49, 971], [39, 974], [28, 971], [24, 963], [27, 956], [16, 956]]),
    'd3': ('left', [[16, 947], [22, 940], [32, 939], [24, 934], [28, 927], [38, 926], [43, 929], [45, 922], [53, 920], [63, 923], [67, 932], [67, 936], [77, 934], [84, 939], [85, 947], [78, 953], [70, 953], [77, 961], [74, 969], [65, 970], [57, 963], [54, 969], [44, 973], [33, 970], [30, 962], [34, 955], [22, 956]]),
    'd4': ('front', [[217, 978], [226, 975], [219, 969], [226, 962], [234, 964], [240, 958], [251, 961], [253, 967], [262, 966], [265, 973], [260, 980], [264, 988], [260, 995], [252, 992], [250, 1000], [241, 1001], [236, 995], [229, 995], [221, 991], [225, 985]]),
    'l1': ('left', [[70, 978], [76, 967], [88, 959], [100, 954], [113, 959], [126, 971], [133, 984], [137, 1000], [133, 1012], [125, 1005], [112, 999], [101, 991], [95, 988], [89, 997], [80, 991], [73, 984]]),
    'l2': ('right', [[69, 985], [74, 975], [86, 965], [100, 958], [112, 960], [123, 969], [130, 982], [132, 995], [129, 1010], [127, 1016], [116, 1010], [104, 1004], [96, 997], [91, 1002], [82, 997], [72, 991]]),
    'l3': ('right', [[1440, 1016], [1441, 1005], [1448, 995], [1460, 990], [1470, 993], [1476, 998], [1486, 994], [1495, 997], [1500, 1005], [1499, 1023], [1445, 1023]]),
    'v1': ('left', [[1486, 806], [1492, 805], [1496, 813], [1496, 819], [1502, 817], [1505, 826], [1503, 831], [1510, 830], [1513, 838], [1511, 846], [1517, 846], [1520, 854], [1518, 861], [1523, 862], [1523, 871], [1517, 877], [1508, 880], [1497, 879], [1492, 870], [1493, 862], [1489, 855], [1491, 849], [1486, 843], [1487, 836], [1483, 829], [1484, 822], [1488, 820], [1484, 813]]),
    'l4': ('right', [[1402, 987], [1402, 978], [1407, 970], [1417, 963], [1432, 960], [1448, 960], [1458, 966], [1461, 974], [1455, 978], [1450, 984], [1441, 988], [1433, 981], [1424, 988], [1413, 994], [1406, 998]]),
}

def cut(src, poly, purple=False):
    p = np.array(poly, float); x0, y0 = (p.min(0) - 12).astype(int); x1, y1 = (p.max(0) + 13).astype(int)
    h, w = src.shape[:2]; x0, y0, x1, y1 = max(0, x0), max(0, y0), min(w, x1), min(h, y1)
    c = cv2.resize(src[y0:y1, x0:x1].astype(np.uint8), None, fx=K, fy=K, interpolation=cv2.INTER_CUBIC)
    m = np.zeros(c.shape[:2], np.uint8); cv2.fillPoly(m, [((p - [x0, y0]) * K).astype(np.int32)], 1)
    d_in, d_out = nd.distance_transform_edt(m), nd.distance_transform_edt(1 - m)
    t = np.where(d_in > 3.2 * K, cv2.GC_FGD, np.where(d_in > 0, cv2.GC_PR_FGD, np.where(d_out < 2.2 * K, cv2.GC_PR_BGD, cv2.GC_BGD))).astype(np.uint8)
    cv2.grabCut(c, t, None, np.zeros((1, 65)), np.zeros((1, 65)), 5, cv2.GC_INIT_WITH_MASK)
    f = ((t == 1) | (t == 3)); f = nd.binary_opening(f, np.ones((5, 5)), iterations=1); f = nd.binary_fill_holes(f)
    if purple:                                                           # 薰衣草：只留紫色的小花和深色的莖
        v = c.astype(float); r, g, b = v[..., 0], v[..., 1], v[..., 2]
        f &= nd.binary_closing(((b - g > 20) & (b > r - 14)) | (v.mean(2) < 112), np.ones((5, 5)), iterations=1); f = nd.binary_opening(f, np.ones((5, 5)))
    lb, n = nd.label(f); sz = nd.sum(f, lb, range(1, n + 1)); f = lb == 1 + int(np.argmax(sz))
    f = nd.gaussian_filter(f.astype(float), 3.4) > .5                    # 邊緣順一順
    a = np.clip((nd.gaussian_filter(nd.binary_erosion(f, iterations=1).astype(float), 1.5)), 0, 1)
    # 邊緣一圈的顏色往外延伸，避免帶到旁邊的底色
    core = nd.binary_erosion(f, iterations=4); idx = nd.distance_transform_edt(~core, return_indices=True)[1]
    rgb = c.astype(float); rgb = np.where(core[..., None], rgb, rgb[idx[0], idx[1]])
    o = np.dstack([rgb, a * 255]).clip(0, 255).astype(np.uint8)
    im = Image.fromarray(o, 'RGBA').resize(((x1 - x0) * 2, (y1 - y0) * 2), Image.LANCZOS)
    return im, ((p[:, 0].min() + p[:, 0].max()) / 2 - x0, (p[:, 1].min() + p[:, 1].max()) / 2 - y0)

def parts(imgs): return {k: cut(imgs[s], p, k[0] == 'v') for k, (s, p) in PARTS.items()}

def place(cv, P, name, x, y, scale=1.0, flip=False, rot=0, S=2, shade=1.0):
    """把零件的中心放在 (x, y)，底下加一點影子。cv 是放大 S 倍的畫布"""
    im, (cx, cy) = P[name]
    if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT); cx = im.width / 2 - cx
    # 以中心旋轉縮放
    big = Image.new('RGBA', (im.width * 2, im.height * 2)); big.alpha_composite(im, (im.width - int(cx * 2), im.height - int(cy * 2)))
    if rot: big = big.rotate(rot, Image.BICUBIC)
    k = scale * S / 2; big = big.resize((max(1, int(big.width * k)), max(1, int(big.height * k))), Image.LANCZOS)
    if shade != 1: a = np.array(big).astype(float); a[..., :3] *= shade; big = Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGBA')
    X, Y = int(round(x * S - big.width / 2)), int(round(y * S - big.height / 2))
    layer = Image.new('RGBA', cv.size); layer.paste(big, (X, Y), big)
    al = np.array(layer)[..., 3].astype(float) / 255
    sh = np.zeros(al.shape + (4,)); sh[..., :3] = (52, 50, 30); sh[..., 3] = np.clip(nd.shift(nd.gaussian_filter(al, 3.2 * S / 2), (2.4 * S / 2, 1.2 * S / 2)), 0, 1) * 120
    cv.alpha_composite(Image.fromarray(sh.astype(np.uint8), 'RGBA')); cv.alpha_composite(layer)

if __name__ == '__main__':
    import sys
    f, l, r = [np.array(Image.open(p).convert('RGB')) for p in sys.argv[1:4]]
    P = parts({'front': f, 'left': l, 'right': r}); s = Image.new('RGB', (1500, 760), '#c77'); x = y = 10
    for k, (im, c) in P.items():
        im = im.resize((im.width * 2, im.height * 2), Image.LANCZOS)
        if x + im.width > 1490: x, y = 10, y + 370
        s.paste(im, (x, y), im); x += im.width + 6
    s.save(sys.argv[4])
