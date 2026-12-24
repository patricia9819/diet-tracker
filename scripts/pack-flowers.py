"""把每種花的圖合成圖集，減少檔案數（Claude 頁面一個版本最多 511 個檔案）：
- fXX.webp   ：生長階段 0–4（植物）與土層 0s–4s 排成一列
- fXX-g.webp ：花圃用的 g2–g4
- fXX-p.webp ：圓形肖像（不合併，圖鑑列表單獨載入）
manifest 每種花加上 atlas / gatlas：{w, h, r: {部位: [x, y, w, h]}}（像素）。
用法：python3 scripts/pack-flowers.py <來源資料夾（各別圖檔＋manifest.json）> <輸出資料夾>"""
import sys, json, os, shutil
from concurrent.futures import ProcessPoolExecutor
from PIL import Image

S, O = (a.rstrip('/') + '/' for a in sys.argv[1:3])
os.makedirs(O, exist_ok=True)
man = json.load(open(S + 'manifest.json'))

def pack(fid, keys, out, quality):
    ims = [(k, Image.open(f'{S}{fid}-{k}.webp').convert('RGBA')) for k in keys if os.path.exists(f'{S}{fid}-{k}.webp')]
    W = sum(im.width for _, im in ims) + 2 * (len(ims) - 1); H = max(im.height for _, im in ims)
    atlas = Image.new('RGBA', (W, H)); r = {}; x = 0
    for k, im in ims:
        atlas.paste(im, (x, 0)); r[k] = [x, 0, im.width, im.height]; x += im.width + 2
    atlas.save(O + out, quality=quality, method=4)
    return {'w': W, 'h': H, 'r': r}

def one(fl):
    fid = fl['id']
    fl['atlas'] = pack(fid, ['0', '0s', '1', '1s', '2', '2s', '3', '3s', '4', '4s'], f'{fid}.webp', 90)
    fl['gatlas'] = pack(fid, ['g2', 'g3', 'g4'], f'{fid}-g.webp', 88)
    shutil.copy(f'{S}{fid}-p.webp', f'{O}{fid}-p.webp')
    return fl

with ProcessPoolExecutor() as ex:
    man['flowers'] = list(ex.map(one, man['flowers']))
json.dump(man, open(O + 'manifest.json', 'w'), ensure_ascii=False)
print(len(man['flowers']), 'flowers,', len(os.listdir(O)), 'files')
