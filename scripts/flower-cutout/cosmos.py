"""f09 波斯菊：花頭用原圖，莖和葉子重畫（原圖的莖葉間有一片卡其色紙影、左邊那朵沒有完整的莖）"""
import numpy as np, sys
from PIL import Image
from heads import heads
from paper import *
G=dict(base=(160,176,102),hi=(203,214,140),lo=(112,132,62),line=(60,76,34))
BK=dict(base=(138,156,90),hi=(170,186,114),lo=(100,119,62),line=(62,78,38))
ST=dict(base=(142,164,86),hi=(188,205,122),lo=(94,116,52),line=(56,74,30))
def head(k,ymax,poly=None):
    c,s,m=heads(k,ymax,poly); return np.dstack([c.astype(float),s])
def f4():
    W,H=624,568; E=np.zeros((H,W,4))
    # 後面的葉子
    L=Layer(W,H); feather(L,[(286,502),(256,440),(196,398),(128,376)],4,66,6.4,rib=(4.2,2.8),start=.36,spread=37,curl=10); feather(L,[(296,502),(330,440),(392,404),(458,392)],4,64,6.4,rib=(4.2,2.8),start=.36,spread=37,curl=10); E=over(E,L.render(seed=1,**BK))
    # 四朵花的莖
    L=Layer(W,H); L.stroke(bez([(150,268),(178,352),(254,408),(284,508)]),[3.2,3.6,4.2,4.8]); L.stroke(bez([(438,246),(424,330),(338,396),(299,508)]),[3.2,3.6,4.2,4.8]); L.stroke(bez([(440,345),(396,384),(330,424),(301,508)]),[3.2,3.6,4.0,4.6]); E=over(E,L.render(seed=2,edge=2.2,**ST),.35)
    L=Layer(W,H); L.stroke(bez([(294,300),(296,400),(291,508)]),[6.2,6.2,7.4]); E=over(E,L.render(seed=3,**ST),.4)
    # 前面的葉子
    L=Layer(W,H); feather(L,[(285,507),(242,466),(190,452),(134,458)],3,52,6.8,rib=(4.4,3.0),start=.38,end=.78,spread=40,curl=9); feather(L,[(297,507),(342,466),(394,452),(450,457)],3,52,6.8,rib=(4.4,3.0),start=.38,end=.78,spread=40,curl=9); E=over(E,L.render(seed=4,**G),.45)
    return over(E,head('f09-4',402),.35)
def f3():
    W,H=428,568; E=np.zeros((H,W,4))
    L=Layer(W,H); feather(L,[(234,478),(208,416),(152,366),(92,328)],4,60,6.0,rib=(3.8,2.5),start=.38,spread=36,curl=9); feather(L,[(241,478),(268,416),(322,366),(382,326)],4,60,6.0,rib=(3.8,2.5),start=.38,spread=36,curl=9); E=over(E,L.render(seed=1,**BK))
    L=Layer(W,H); L.stroke(bez([(237,240),(239,360),(237,484)]),[5.2,5.2,6.2]); E=over(E,L.render(seed=3,**ST),.4)
    L=Layer(W,H); feather(L,[(234,484),(200,440),(152,424),(102,426)],3,46,6.2,rib=(3.9,2.6),start=.40,end=.78,spread=40,curl=8); feather(L,[(241,484),(276,440),(324,424),(374,425)],3,46,6.2,rib=(3.9,2.6),start=.40,end=.78,spread=40,curl=8); E=over(E,L.render(seed=4,**G),.45)
    return over(E,head('f09-3',346,[[(130,140),(338,140),(338,262),(322,300),(290,346),(180,346),(130,300)]]),.35)
def f2():
    W,H=408,568; E=np.zeros((H,W,4))
    L=Layer(W,H); feather(L,[(203,470),(184,418),(140,372),(92,340)],4,50,5.6,rib=(3.6,2.4),start=.38,spread=36,curl=8); feather(L,[(209,470),(230,418),(274,372),(322,338)],4,50,5.6,rib=(3.6,2.4),start=.38,spread=36,curl=8); E=over(E,L.render(seed=1,**BK))
    L=Layer(W,H); L.stroke(bez([(208,300),(203,390),(206,478)]),[3.8,4.4,5.4]); E=over(E,L.render(seed=3,**ST),.4)
    # 花苞：粉色花瓣尖＋綠色萼片
    L=Layer(W,H); L.stroke(bez([(209,300),(209,268)]),[9,12.5,11,5.5]); E=over(E,L.render((243,150,172),(252,196,206),(214,104,132),(150,60,80),seed=5))
    L=Layer(W,H); L.stroke(bez([(209,306),(209,292)]),[7.5,9.6]); L.stroke(bez([(204,302),(197,290),(198,276)]),[5,4.6,1.4]); L.stroke(bez([(214,302),(221,290),(220,276)]),[5,4.6,1.4]); L.stroke(bez([(209,302),(209,290),(209,280)]),[5.5,4.6,1.4]); E=over(E,L.render(seed=6,**G),.35)
    L=Layer(W,H); feather(L,[(203,478),(172,440),(126,424),(80,428)],3,42,6.0,rib=(3.7,2.5),start=.40,end=.78,spread=40,curl=8); feather(L,[(210,478),(242,440),(286,424),(332,427)],3,42,6.0,rib=(3.7,2.5),start=.40,end=.78,spread=40,curl=8); E=over(E,L.render(seed=4,**G),.45)
    return E
def one(k):
    r={'f09-4':f4,'f09-3':f3,'f09-2':f2}[k](); im=Image.fromarray(np.clip(np.dstack([r[...,:3],r[...,3]*255]),0,255).astype(np.uint8),'RGBA'); im.save(f'heads/{k}full.png'); return k,im
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    o=Image.new('RGB',(1900,860),'#ffffff')
    with ProcessPoolExecutor(3) as ex:
        for i,(k,im) in enumerate(ex.map(one,('f09-4','f09-3','f09-2'))): im=im.resize((im.width*3//2,im.height*3//2),Image.LANCZOS); o.paste(im,([0,820,1380][i],0),im)
    o.save('q7.png')
    if len(sys.argv)>1:
        for k in ('f09-2','f09-3','f09-4'): Image.open(f'heads/{k}full.png').save(f'cut/{k}.png')
