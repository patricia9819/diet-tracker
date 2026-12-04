"""把 recut-all.py 重切的生長階段組回花園素材：
1. 換上新的 1–4 階段（種子、肖像沿用；薰衣草 f02 另外處理過，不動）
2. split-soil：土與植物分層、算搖曳支點；成花用成長 75% 的土堆
3. garden-sprites：花圃用的 g2–g4
4. 倒掛金鐘 f14：紫色花瓣調成圖鑑肖像的淡紫
5. pack-flowers：打包成每種花 3 張圖
用法：python3 scripts/assemble-flowers.py <舊素材資料夾（各別圖檔）> <重切資料夾> <工作資料夾> <輸出資料夾> <manifest.json>"""
import sys, os, json, shutil, glob, subprocess
import numpy as np, cv2
from PIL import Image
from scipy import ndimage

OLD, NEW, WORK, OUT, MAN = sys.argv[1:6]
HERE = os.path.dirname(os.path.abspath(__file__))
KEEP = {'f02'}
shutil.rmtree(WORK, ignore_errors=True); os.makedirs(WORK)
man = json.load(open(MAN))
redo = [f for f in man['flowers'] if f['id'] not in KEEP]
for f in redo:
    fid = f['id']
    shutil.copy(f'{OLD}/{fid}-0.webp', f'{WORK}/{fid}-0.webp')
    shutil.copy(f'{OLD}/{fid}-p.webp', f'{WORK}/{fid}-p.webp')
    for st in (1, 2, 3, 4):
        shutil.copy(f'{NEW}/{fid}-{st}.webp', f'{WORK}/{fid}-{st}.webp')
        im = Image.open(f'{WORK}/{fid}-{st}.webp'); f['sizes'][st] = [im.width // 4, im.height // 4]
    for k in ('pivot', 'soil4', 'gsizes', 'atlas', 'gatlas'): f.pop(k, None)
json.dump({'groups': man['groups'], 'flowers': redo}, open(f'{WORK}/manifest.json', 'w'), ensure_ascii=False)
subprocess.run(['python3', f'{HERE}/split-soil.py', WORK], check=True, stdout=subprocess.DEVNULL)
subprocess.run(['python3', f'{HERE}/garden-sprites.py', WORK], check=True)

def lilac(path):
    a = np.array(Image.open(path).convert('RGBA')).astype(float); rgb = a[..., :3]
    hsv = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2HSV).astype(float); h, s, v = hsv[..., 0] * 2, hsv[..., 1] / 255, hsv[..., 2] / 255
    w = np.clip(ndimage.gaussian_filter(((h >= 235) & (h <= 320) & (s > 0.15)).astype(float), 0.7), 0, 1)
    hsv2 = np.dstack([hsv[..., 0], (s * (1 - w) + s * 0.33 * w) * 255, (v * (1 - w) + np.minimum(1, v * 0.36 + 0.64) * w) * 255])
    a[..., :3] = cv2.cvtColor(hsv2.astype(np.uint8), cv2.COLOR_HSV2RGB)
    Image.fromarray(a.astype(np.uint8), 'RGBA').save(path, quality=92, method=4)
for k in ('2', '3', '4', 'g2', 'g3', 'g4'): lilac(f'{WORK}/f14-{k}.webp')

# 合回完整清單（薰衣草沿用），所有檔案放進 WORK 後打包
work = {f['id']: f for f in json.load(open(f'{WORK}/manifest.json'))['flowers']}
for fid in KEEP:
    for p in glob.glob(f'{OLD}/{fid}-*.webp'): shutil.copy(p, WORK)
man['flowers'] = [work.get(f['id'], f) for f in man['flowers']]
json.dump(man, open(f'{WORK}/manifest.json', 'w'), ensure_ascii=False)
shutil.rmtree(OUT, ignore_errors=True)
subprocess.run(['python3', f'{HERE}/pack-flowers.py', WORK, OUT], check=True)
