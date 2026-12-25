"""把做好的牆（out/<牆>-base.png、out/<牆>-night.png）存成網頁用的圖，並更新 greenhouse.ts 裡夜景的極小預覽
用法：python3 walls.py <public/garden> <src/greenhouse.ts>"""
import sys,io,re,base64,os
from PIL import Image
G,TS=sys.argv[1].rstrip('/')+'/',sys.argv[2]; s=open(TS).read()
for k in ('left','front','right'):
    d=Image.open(f'out/{k}-base.png').convert('RGB'); n=Image.open(f'out/{k}-night.png').convert('RGB')
    d.save(f'{G}gh-{k}.webp',quality=82,method=6); n.save(f'{G}gh-{k}-night.webp',quality=80,method=6)
    t=io.BytesIO(); Image.open(f'out/{k}-n0.png').convert('RGB').resize((42,28),Image.LANCZOS).save(t,'WEBP',quality=30,method=6)
    s,c=re.subn(rf"(night: 'garden/gh-{k}-night\.webp', nlqip: ')[^']*'",lambda m:m[1]+'data:image/webp;base64,'+base64.b64encode(t.getvalue()).decode()+"'",s); assert c==1
    print(k,os.path.getsize(f'{G}gh-{k}.webp')//1024,os.path.getsize(f'{G}gh-{k}-night.webp')//1024,'KB')
open(TS,'w').write(s)
