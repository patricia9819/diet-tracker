"""把零件疊回牆上（靜止的樣子），存 out/<牆>-n0.png 給 walls.py 做極小預覽"""
import json,numpy as np
from PIL import Image
def full(k,bg):
    """牆＋零件（靜止的樣子）"""
    m=Image.open(bg).convert('RGB'); B=json.load(open(f'cut/{k}.json'))
    for n,b in sorted(B.items(),key=lambda q:q[0]=='bar'): p=Image.open(f'cut/{k}-{n}.png').convert('RGBA'); m.paste(p,(b[0],b[1]),p)
    return m
if __name__=='__main__':
    for k in ('left','front','right'): full(k,f'out/{k}-night.png').save(f'out/{k}-n0.png')
