"""把「希臘與西西里」「歐式典雅」兩張奇幻花卉圖鑑（各 10 種，1500x2000）切成花園素材：
- 每格先用 Real-ESRGAN 放大 4 倍，再縮成 3 倍（新圖鑑比舊的大，3 倍時尺寸與舊花一致）
- 希臘圖鑑本身是透明背景，直接用原本的透明度；歐式圖鑑是深藍底，用 BiRefNet AI 去背並剝掉深藍毛邊
- 只留主體（去掉旁邊格子的碎片），以土堆中心對齊到圖片正中央
- 圓形肖像：左邊圓章 → 400x400
輸出各別檔（fXX-0..4、fXX-p）與 manifest.json（只有新花），之後交給 split-soil / garden-sprites / pack-flowers。
用法：python3 scripts/add-flowers-v3.py <希臘圖鑑.webp> <歐式圖鑑.jpg> <esrgan.onnx> <輸出資料夾> <起始編號>"""
import sys, os, json
import numpy as np, cv2
from PIL import Image, ImageDraw
from scipy import ndimage

GREEK, EURO, MODEL, OUT, START = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4].rstrip('/') + '/', int(sys.argv[5])
os.makedirs(OUT, exist_ok=True)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sr'))
import onnxruntime as ort
SR = ort.InferenceSession(MODEL, providers=['CPUExecutionProvider'])

def esrgan(rgb):
    """rgb: HxWx3 uint8 → 4 倍（分塊）"""
    x = rgb.astype(np.float32) / 255; H, W, _ = x.shape; t, p = 160, 10
    out = np.zeros((H * 4, W * 4, 3), np.float32)
    for y0 in range(0, H, t):
        for x0 in range(0, W, t):
            y1, x1 = min(H, y0 + t), min(W, x0 + t)
            ya, xa, yb, xb = max(0, y0 - p), max(0, x0 - p), min(H, y1 + p), min(W, x1 + p)
            r = SR.run(None, {'input': x[ya:yb, xa:xb].transpose(2, 0, 1)[None]})[0][0].transpose(1, 2, 0)
            out[y0 * 4:y1 * 4, x0 * 4:x1 * 4] = r[(y0 - ya) * 4:(y0 - ya + y1 - y0) * 4, (x0 - xa) * 4:(x0 - xa + x1 - x0) * 4]
    lz = np.array(Image.fromarray(rgb).resize((W * 4, H * 4), Image.LANCZOS)).astype(np.float32) / 255
    return (np.clip(out * 0.85 + lz * 0.15, 0, 1) * 255 + 0.5).astype(np.uint8)

_rb = None
def birefnet(img):
    global _rb
    from rembg import new_session, remove
    if _rb is None: _rb = new_session('birefnet-general-lite')
    return np.array(remove(img, session=_rb, post_process_mask=False)).astype(float)[..., 3] / 255

# 版面（原圖像素）：每列的上下範圍、每個階段的左右範圍、圓章圓心
ROWS = [(276, 441), (441, 607), (607, 778), (778, 943), (943, 1112), (1112, 1281), (1281, 1448), (1448, 1617), (1617, 1783), (1783, 1958)]
MED_TOP = [275, 443, 610, 779, 946, 1114, 1282, 1450, 1617, 1785]
COLS = [(500, 636), (640, 830), (832, 1025), (1027, 1232), (1234, 1440)]
SCALE = 3          # 輸出是原圖的 3 倍（= 舊花的「4 倍」解析度）

def soil_mask(rgb, a):
    hsv = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2HSV).astype(float)
    h, s, v = hsv[..., 0] * 2, hsv[..., 1] / 255, hsv[..., 2] / 255
    m = (h >= 10) & (h <= 40) & (s > 0.3) & (v > 0.18) & (v < 0.7) & (a > 0.5)
    m[: int(m.shape[0] * 0.72)] = False
    return ndimage.binary_opening(m, iterations=2)

def cell(chart, src_rgba, r, c, dark):
    y0, y1 = ROWS[r]; x0, x1 = COLS[c]
    crop = src_rgba[y0:y1, x0:x1].copy()
    rgb, a0 = crop[..., :3], crop[..., 3].astype(float) / 255
    if not dark:
        # 透明處的顏色用最近的實心像素補，放大時邊緣才不會混進黑色
        solid = a0 > 0.6
        if solid.any():
            idx = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True)
            rgb = rgb[idx[0], idx[1]]
    big = esrgan(np.ascontiguousarray(rgb))
    H, W = big.shape[:2]
    if dark:
        a = birefnet(Image.fromarray(big))
    else:
        a = np.array(Image.fromarray((a0 * 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)).astype(float) / 255
        a = np.clip((a - 0.5) * 1.6 + 0.5, 0, 1)              # 放大後的邊緣收緊一點
    rgbf = big.astype(float)
    # 只留主體與碰到它的部分（去掉隔壁格子的碎片）
    m = a > 0.45
    lab, n = ndimage.label(m, structure=np.ones((3, 3)))
    if n:
        sz = ndimage.sum(m, lab, range(1, n + 1)); main = int(np.argmax(sz)) + 1
        near = ndimage.distance_transform_edt(lab != main) < (40 if c == 4 else 14)
        keep = [main] + [i + 1 for i in range(n) if i + 1 != main and sz[i] > max(80, sz[main - 1] * 0.003) and (near & (lab == i + 1)).any() and ndimage.find_objects(lab)[i][0].start < H * 0.9]   # 土堆下方掉出來的碎土不要
        a = a * ndimage.binary_dilation(np.isin(lab, keep), iterations=3)
    if dark:
        # 深藍毛邊：從邊緣往內剝掉接近底色的暗像素
        bgc = np.median(rgbf[a < 0.05], 0) if (a < 0.05).sum() > 100 else np.array([2., 4, 20])
        dist = np.sqrt(((rgbf - bgc) ** 2).sum(2))
        near_bg = dist < 60
        for _ in range(10):
            solid = a > 0.2; edge = solid & ~ndimage.binary_erosion(solid)
            kill = edge & near_bg & (a < 0.98)
            if kill.sum() < 3: break
            a[kill] = 0
        a = np.where((a < 0.7) & (dist < 90), a * 0.4, a)
        # 半透明邊緣：顏色改用旁邊實心像素（避免深藍色暈）
        mm = a > 0.4
        a = np.minimum(np.maximum(a, ndimage.binary_erosion(mm, iterations=2) * 1.0), np.clip(ndimage.gaussian_filter(mm.astype(float), 1.0) * 1.25, 0, 1))
    solid = a > 0.9
    if solid.any():
        idx = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True)
        rgbf = np.where((a < 0.9)[..., None], rgbf[idx[0], idx[1]], rgbf)
    out = Image.fromarray(np.dstack([rgbf, a * 255]).astype(np.uint8), 'RGBA')
    out = out.resize((W * SCALE // 4, H * SCALE // 4), Image.LANCZOS)
    bb = out.getbbox(); out = out.crop(bb)
    if c == 0: return out
    # 以土堆中心（沒有土就用莖底）對齊到正中間
    arr = np.array(out).astype(float); al = arr[..., 3] / 255
    so = soil_mask(arr[..., :3], al)
    if so.sum() > 150: cx = np.where(so)[1].mean()
    else:
        base = al[int(al.shape[0] * 0.9):]; cx = (base.sum(0) * np.arange(al.shape[1])).sum() / max(base.sum(), 1)
    half = int(max(cx, al.shape[1] - cx)) + 2
    cv = Image.new('RGBA', (half * 2, out.height)); cv.paste(out, (int(half - cx), 0))
    return cv

def portrait(src_rgb, r):
    cx, cy, R = 150, MED_TOP[r] + 76, 72
    c = src_rgb[cy - R:cy + R, cx - R:cx + R]
    big = Image.fromarray(esrgan(np.ascontiguousarray(c))).resize((400, 400), Image.LANCZOS)
    mask = Image.new('L', (1600, 1600), 0); ImageDraw.Draw(mask).ellipse((12, 12, 1588, 1588), fill=255)
    po = Image.new('RGBA', (400, 400)); po.paste(big, (0, 0), mask.resize((400, 400), Image.LANCZOS))
    return po

# (名稱, 花語, 花色)  花色：0 紅 1 粉紅 2 橘 3 黃 4 白 5 綠 6 藍 7 紫
CHARTS = [
    (GREEK, False, '希臘與西西里', [
        ('衛城愛琴海藍花', '湛藍愛琴・神殿守護', 6),
        ('帕德嫩神廟柱冠花', '古典莊嚴・永恆堅定', 4),
        ('西西里陶罐橙陽花', '陽光熱情・豐收喜悅', 2),
        ('德爾菲神諭光環花', '智慧指引・光明預言', 4),
        ('巴勒摩馬賽克星花', '繽紛拼貼・璀璨星光', 6),
        ('埃特納火山熔岩菊', '熾熱奔放・浴火重生', 0),
        ('奧林匹斯桂冠聖花', '榮耀勝利・眾神祝福', 3),
        ('敘拉古海風貝殼蘭', '海風輕拂・溫柔守候', 6),
        ('西西里檸檬海風花', '清新酸甜・夏日微風', 3),
        ('陶爾米納九重葛鐘花', '熱情綻放・南國浪漫', 1)]),
    (EURO, True, '歐式典雅', [
        ('凡爾賽水晶玫瑰', '璀璨優雅・宮廷浪漫', 1),
        ('洛可可宮廷蕾絲鈴', '細緻甜美・輕盈華麗', 1),
        ('帝國天鵝絨冠花', '尊貴華美・王者風範', 0),
        ('哥德聖殿彩窗百合', '聖潔光輝・虔誠祝福', 7),
        ('威尼斯假面蘭', '神秘魅惑・優雅面具', 7),
        ('巴洛克琴弦風鈴', '悠揚樂章・華麗迴響', 3),
        ('維多利亞浮雕牡丹', '典雅溫婉・永恆珍藏', 1),
        ('凡爾賽噴泉流泉花', '清泉湧動・生生不息', 6),
        ('文藝復興織錦花', '藝術織夢・繁花錦繡', 1),
        ('歐式暖房琉璃燈花', '溫暖光芒・照亮歸途', 3)]),
]

man = {'groups': [], 'flowers': []}
colors = {}
n = START
only = set(os.environ.get('ONLY', '').split(',')) - {''}
for path, dark, group, items in CHARTS:
    im = Image.open(path).convert('RGBA')
    src = np.array(im)
    if dark: src[..., 3] = 255
    src_rgb = np.array(Image.alpha_composite(Image.new('RGBA', im.size, (255, 255, 255, 255)), im).convert('RGB')) if not dark else src[..., :3]
    man['groups'].append(group); gi = len(man['groups']) - 1
    for r, (name, words, col) in enumerate(items):
        fid = f'f{n}'; n += 1
        colors[fid] = col
        if only and fid not in only:
            man['flowers'].append({'id': fid, 'name': name, 'words': words, 'group': gi, 'sizes': []}); continue
        sizes = []
        for c in range(5):
            spr = cell(path, src, r, c, dark)
            spr.save(f'{OUT}{fid}-{c}.webp', quality=92, method=4)
            sizes.append([spr.width // 4, spr.height // 4])
        portrait(src_rgb, r).save(f'{OUT}{fid}-p.webp', quality=88, method=4)
        man['flowers'].append({'id': fid, 'name': name, 'words': words, 'group': gi, 'sizes': sizes})
        print(fid, name, sizes, flush=True)
json.dump(man, open(OUT + 'manifest.json', 'w'), ensure_ascii=False)
json.dump(colors, open(OUT + 'colors.json', 'w'))
