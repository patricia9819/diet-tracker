"""成花的莖底部不要露出土堆下緣：把成花圖在土堆下緣往上 8px 以下的部分去掉（土堆蓋在前面，看起來就是莖插在土裡）。
用法：python3 scripts/trim-bloom-base.py public/flowers"""
import sys, json, numpy as np
from PIL import Image
D = sys.argv[1].rstrip('/') + '/'
m = json.load(open(D + 'manifest.json'))
for f in m['flowers']:
    if not f.get('soil4'): continue
    path = f"{D}{f['id']}.webp"; img = Image.open(path).convert('RGBA'); a = np.array(img)
    x, y, w, h = f['atlas']['r']['4']
    sx, sy, sw, sh = f['atlas']['r']['3s']; sa = a[sy:sy + sh, sx:sx + sw, 3]
    mb = np.where(sa.max(1) > 100)[0].max()
    X, Y, W, H = f['soil4']
    cut = int((Y + H * mb / sh) / 100 * h) - 8
    if cut >= h: continue
    region = a[y:y + h, x:x + w]
    fade = np.ones(h); fade[cut:] = 0; fade[max(0, cut - 4):cut] = np.linspace(1, 0.3, min(4, cut))
    region[..., 3] = (region[..., 3] * fade[:, None]).astype(np.uint8)
    a[y:y + h, x:x + w] = region
    Image.fromarray(a, 'RGBA').save(path, quality=90, method=6)
    print(f['id'], h - cut)
