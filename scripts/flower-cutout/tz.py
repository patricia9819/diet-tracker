"""new/ 的圖放大看，附尺標（座標＝new/ 的像素）"""
import sys
from PIL import Image, ImageDraw
out=sys.argv[1]; ks=sys.argv[2].split(','); C=int(sys.argv[3]) if len(sys.argv)>3 else 900; cols=int(sys.argv[4]) if len(sys.argv)>4 else 2; bg=sys.argv[5] if len(sys.argv)>5 else '#ffffff'; d0=sys.argv[6] if len(sys.argv)>6 else 'new'
s=Image.new('RGB',(C*cols,C*((len(ks)+cols-1)//cols)),bg); d=ImageDraw.Draw(s)
for i,kb in enumerate(ks):
    k,_,b=kb.partition(':'); p=Image.open(f'{d0}/{k}.png').convert('RGBA'); bb=tuple(map(int,b.split('/'))) if b else (0,0)+p.size
    q=p.crop(bb); r=min((C-34)/q.width,(C-34)/q.height); q=q.resize((int(q.width*r),int(q.height*r)),Image.BICUBIC); X=i%cols*C+32; Y=i//cols*C+18; s.paste(q,(X,Y),q); st=50 if bb[2]-bb[0]>260 else 20 if bb[2]-bb[0]>110 else 10
    for v in range((bb[0]+st-1)//st*st,bb[2],st): x=X+(v-bb[0])*r; d.line((x,Y,x,Y+q.height),fill='#d8d8ff'); d.text((x+2,Y-14),str(v),fill='red')
    for v in range((bb[1]+st-1)//st*st,bb[3],st): y=Y+(v-bb[1])*r; d.line((X,y,X+q.width,y),fill='#d8d8ff'); d.text((X-30,y-5),str(v),fill='red')
    s.paste(q,(X,Y),q); d.text((X+2,Y+2),k,fill='blue')
s.save(out)
