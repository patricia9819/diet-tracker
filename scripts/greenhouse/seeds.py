"""量每種花的種子看得到多大，寫進 manifest 的 seed，種在花房盆栽裡時才會一樣大。
種子圖的四周留白、插進土裡的部分（pivot 以下）不算；像針一樣細長的算小一點，畫出來才看得見。
和圖檔本身的大小差不多的就不寫。
用法：python3 seeds.py ../../public/flowers（換了種子圖、重新打包圖集之後執行）"""
import json, sys
import numpy as np
from PIL import Image

D = sys.argv[1].rstrip('/') + '/'
man = json.load(open(D + 'manifest.json'))
for f in man['flowers']:
    f.pop('seed', None)
    x, y, w, h = f['atlas']['r']['0']
    seen = np.array(Image.open(f"{D}{f['id']}.webp").convert('RGBA').crop((x, y, x + w, y + h)))[..., 3] > 90
    seen = seen[: round(h * (1 - (f.get('pivot') or [0])[0]))]
    ys, xs = np.where(seen)
    bw, bh, k = np.ptp(xs) + 1, np.ptp(ys) + 1, f['sizes'][0][0] / w
    size = 1.1 * (bw * bh) ** 0.5 * k * min(1, max(0.75, (seen.sum() / (bw * bh) / 0.6) ** 0.5))
    if abs(size / max(f['sizes'][0]) - 1) > 0.12:
        f['seed'] = round(float(size), 1)
        print(f['id'], f['name'], f['sizes'][0], '→', f['seed'])
json.dump(man, open(D + 'manifest.json', 'w'), ensure_ascii=False)
