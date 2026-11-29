"""把新的花卉圖鑑（黃色、淺綠色、粉紅色系）加進花園：裁出每種花的 5 個生長階段與圓形肖像（AI 去背），
已經有的花（名稱相同或同一種花）會略過。id 從現有最後一號往後接，manifest 會加上新的花與分組。
用法：python3 scripts/add-flowers.py <圖鑑資料夾> <輸出資料夾（含 manifest.json）> <4 倍放大圖鑑資料夾>"""
import sys, json
import numpy as np
from PIL import Image, ImageDraw

SRC, OUT, X4 = (a.rstrip('/') + '/' for a in sys.argv[1:4])
# 借用 slice-flowers-ai.py 的去背函式 cut()（它會讀全域的 BIG＝目前圖鑑的 4 倍放大版）
ai = open(__file__.replace('add-flowers.py', 'slice-flowers-ai.py')).read().split('man = json.load')[0]
ai = ai.replace("SRC, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'\nX4 = sys.argv[3].rstrip('/') + '/'", '')
ns = {'__file__': __file__.replace('add-flowers.py', 'slice-flowers-ai.py')}
exec(ai, ns)
cut, STAGE_X, UP = ns['cut'], ns['STAGE_X'], ns['UP']

# 版面和舊圖鑑相同：左欄種子 x≈303、右欄 x≈1065，五列的種子 y
ROWS = [232, 396, 557, 718, 878]
COLS = [303, 1065]
# (圖鑑檔, 分組名稱, [左欄 5 種, 右欄 5 種])；名稱為 None 表示和現有的花重複，略過
CHARTS = [
  ('4d64c8b9-image.png', '黃色花', [
    [None, ('金針萱', '優雅舒展・堅韌好養'), ('黃玫瑰', '溫柔高雅・友誼與祝福'), ('金盞花', '陽光溫暖・淨化心靈'), ('桂花', '香氣馥郁・秋日代表')],
    [('跳舞蘭', '輕盈靈動・宛如飛舞'), ('黃波斯菊', '隨風搖曳・清新自由'), ('金芙蓉', '熱情明亮・生機旺盛'), ('金球花', '圓潤可愛・長久耐看'), ('金雞菊', '明亮活潑・耐熱好養')]]),
  ('693c5b0f-image.png', '淺綠色花', [
    [None, ('聖誕玫瑰', '堅韌優雅・冬日綻放'), ('綠百日菊', '活潑亮麗・持久綻放'), ('綠星花', '星形花序・清新脫俗'), ('翠雲草', '清新可愛・幸運象徵')],
    [None, ('蕾絲花', '輕盈細緻・自然空靈'), ('綠松果菊', '自然灑脫・充滿朝氣'), ('綠桔梗', '柔美典雅・清新長花期'), ('青蓮花', '清雅脫俗・寧靜安然')]]),
  ('a3119950-image.png', '粉紅色花', [
    [('櫻花', '春日浪漫・優雅盛放'), None, None, ('杜鵑花', '燦爛熱情・春日代表'), ('康乃馨', '溫馨感謝・細膩動人')],
    [('牡丹', '富貴華麗・雍容大氣'), ('百合', '純潔高雅・美好祝福'), ('粉玫瑰', '溫柔浪漫・真摯情意'), ('香豌豆', '輕盈飄逸・甜美芬芳'), ('桃花', '迎春報喜・幸福美滿')]]),
]
# 略過的：向日葵、綠繡球（＝綠綉球）、鈴蘭花（＝鈴蘭）、波斯菊、繡球花

man = json.load(open(OUT + 'manifest.json'))
have = {f['name'] for f in man['flowers']}
n = len(man['flowers'])
for fname, group, cols in CHARTS:
    if group not in man['groups']: man['groups'].append(group)
    gi = man['groups'].index(group)
    im = Image.open(SRC + fname).convert('RGB')
    ns['BIG'] = Image.open(X4 + fname).convert('RGB')
    for ci, col in enumerate(cols):
        for ri, item in enumerate(col):
            if not item or item[0] in have: continue
            name, words = item
            fid = f'f{n:02d}'; n += 1
            sx, sy = COLS[ci], ROWS[ri]
            sizes = []
            for si, (dx0, dx1) in enumerate(STAGE_X):
                box = (sx + dx0 - 4, sy - 18, sx + dx1 + 4, sy + 16) if si == 0 else (sx + dx0, sy - (91 if si == 4 else 84), sx + dx1, sy + 27)
                spr = cut(im, box)
                spr.save(f'{OUT}{fid}-{si}.webp', quality=90, method=4)
                sizes.append([spr.width // UP, spr.height // UP])
            cx, cy, R = sx - 207, sy - 14, 66
            p = ns['BIG'].crop(((cx - R) * UP, (cy - R) * UP, (cx + R) * UP, (cy + R) * UP)).resize((400, 400), Image.LANCZOS)
            mask = Image.new('L', (1600, 1600), 0); ImageDraw.Draw(mask).ellipse((10, 10, 1590, 1590), fill=255)
            po = Image.new('RGBA', (400, 400)); po.paste(p, (0, 0), mask.resize((400, 400), Image.LANCZOS))
            po.save(f'{OUT}{fid}-p.webp', quality=88, method=4)
            man['flowers'].append({'id': fid, 'name': name, 'words': words, 'group': gi, 'sizes': sizes})
            print(fid, name, flush=True)
json.dump(man, open(OUT + 'manifest.json', 'w'), ensure_ascii=False)
