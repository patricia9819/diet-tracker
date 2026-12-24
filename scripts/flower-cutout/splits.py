"""f65–f84 的種子階段（種子／土分層）＋ f78 睡蓮（水缸不動、睡蓮搖）"""
from splitb import *
def lab(p): return cv2.cvtColor(p[...,:3].astype(np.float32)/255,cv2.COLOR_RGB2LAB)
def stack(seed,g,k,sink=.16,cx=None,sc=1):
    seed=crop(seed); g=crop(g); seed=seed.resize((int(seed.width*sc),int(seed.height*sc)),Image.LANCZOS) if sc!=1 else seed
    W=max(seed.width,g.width)+60; a=np.array(g)[...,3]>128; mid=int(g.width*(cx if cx else .5)); col=a[:,max(0,mid-12):mid+12]; top=np.where(col.any(1))[0].min()
    H=seed.height+g.height+80; P=Image.new('RGBA',(W,H)); G=Image.new('RGBA',(W,H)); gy=seed.height+30; G.paste(g,((W-g.width)//2,gy)); px=(W-g.width)//2+mid
    sy=gy+top-int(seed.height*(1-sink)); P.paste(seed,(int(px-seed.width/2),sy)); bot=sy+int(seed.height*(1-sink)); return finish(P,G,W/2,bot)
def poly(p,pts,q):
    t=np.zeros(p.shape[:2],np.uint8); cv2.fillPoly(t,[(np.array(pts)*q).astype(np.int32)],1); return t>0
def take(p,m):
    r=p.copy(); r[...,3]=(r[...,3]*np.clip(nd.gaussian_filter(m.astype(float),1.0)*1.3-.15,0,1)).astype(np.uint8); return r
def fillbase(p,m,d=4):
    h=nd.binary_dilation(m,S8,iterations=d); r=p.copy(); a=p[...,3]; ok=(a>240)&~h; big=cv2.inpaint(r[...,:3],((h|(a<240))).astype(np.uint8),7,cv2.INPAINT_TELEA); r[...,:3]=np.where(h[...,None],cv2.GaussianBlur(big,(0,0),2),r[...,:3]); return r
def tank(k,m,cut=None,pv=.1,cx=None):
    p=ex(k); al=p[...,3]>128; hol=nd.binary_fill_holes(al)&~al
    if hol.any(): p=fillbase(p,hol,3); p[...,3]=np.where(nd.binary_dilation(hol,iterations=3),255,p[...,3])
    base=fillbase(p,m)
    if cut is not None: base[...,3]=np.where(cut,0,base[...,3])
    P=Image.fromarray(take(p,nd.binary_dilation(m,iterations=1))); G=Image.fromarray(base); H=p.shape[0]
    bb=G.getbbox(); u=Image.new('RGBA',P.size); u.alpha_composite(G); u.alpha_composite(P); bb=u.getbbox(); return P.crop(bb),G.crop(bb),round((bb[3]-pv*H)/(bb[3]-bb[1]),3)
FR={}
RND={'f71':()}
def roundoff(im):
    """左半邊用大圓做開運算，把裁切留下的直角磨圓"""
    q=np.array(im); m=(q[...,3]>128).astype(np.uint8); bb=im.getbbox(); w=bb[2]-bb[0]; r=int(w*.27); k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1))
    M=cv2.copyMakeBorder(m,r+4,r+4,r+4,r+4,cv2.BORDER_CONSTANT); o=cv2.morphologyEx(M,cv2.MORPH_OPEN,k)[r+4:-r-4,r+4:-r-4]; x=np.arange(m.shape[1])[None,:]; o=np.where(x<bb[0]+w*.5,o,m)
    q[...,3]=np.minimum(q[...,3],np.clip(nd.gaussian_filter(o.astype(float),.9)*1.2,0,1)*255).astype(np.uint8); return Image.fromarray(q)
def settle(seed,g,sink=.22):
    '''每顆種子各自往下移到土堆表面'''
    q=np.array(seed); gm=np.array(g)[...,3]>128; m=q[...,3]>40; lb,n=nd.label(m,S8); out=Image.new('RGBA',seed.size)
    H,W=m.shape; surf=np.array([np.where(gm[:,x])[0].min() if gm[:,x].any() else H for x in range(W)])
    obs=[(i,sl) for i,sl in enumerate(nd.find_objects(lb)) if (lb[sl]==i+1).sum()>=60]; obs.sort(key=lambda t:t[1][1].start); gx=np.where(gm.any(0))[0]; gc=(gx.min()+gx.max())//2; gap=(gx.max()-gx.min())*.17
    for j,(i,sl) in enumerate(obs):
        w=sl[1].stop-sl[1].start; nx=int(gc+(j-(len(obs)-1)/2)*gap-w/2)
        c=q[sl].copy(); c[...,3]=np.where(lb[sl]==i+1,c[...,3],0); h=c.shape[0]; xm=nx+w//2
        y=int(np.median(surf[max(0,xm-6):xm+7]))-int(h*(1-sink)); out.alpha_composite(Image.fromarray(c),(nx,max(0,y)))
    return out
for n in range(65,85):
    fid=f'f{n}'
    if fid in('f75','f76','f77','f78'): continue
    s,g=seedsoil(fid)
    if fid in RND: s=roundoff(s,*RND[fid])
    if fid in('f67','f72'):
        s=settle(s,g); u=s.copy(); u.alpha_composite(g); bb=u.getbbox(); H=bb[3]-bb[1]; sb=s.getbbox()
        save(f'{fid}-0',s.crop(bb),g.crop(bb),round((bb[3]-sb[3])/H,3)); continue
    save(f'{fid}-0',*stack(s,g,fid,.14))
# f75：最上面那顆晃，其他三顆留在土上
p=ex('f75-0'); m=poly(p,[[228,20],[250,12],[285,28],[308,62],[308,86],[288,88],[250,70],[234,48]],.537); q=fillbase(p,m,2); q[...,3]=np.where(poly(p,[[205,0],[330,0],[318,86],[290,84],[240,64],[208,74]],.537),0,q[...,3])
mk=q[...,3]>100; P=Image.fromarray(take(p,m)); G=Image.fromarray(q); save('f75-0',P,G,round(1-(84*.537)/p.shape[0],3)); FR['f75']=[]
# f76：拿掉飛出去的兩顆碎片，中間放一顆完整的種子
p=ex('f76-0'); q=p.copy(); q[...,3]=np.where(poly(p,[[160,0],[340,0],[340,62],[290,72],[250,50],[214,52],[196,66],[160,66]],.518),0,q[...,3])
m=poly(p,[[244,140],[254,122],[278,110],[298,112],[296,130],[276,148],[254,154]],.518); s=Image.fromarray(take(p,m)); save('f76-0',*stack(s,Image.fromarray(q),'f76',.2,.5,1.7))
# f77：紅色大種子
p=ex('f77-0'); L=lab(p); m=(poly(p,[[160,100],[175,65],[230,25],[290,14],[324,20],[322,44],[312,95],[280,140],[220,162],[180,150],[165,130]],.504)); save('f77-0',*stack(Image.fromarray(take(p,m)),mound('f82').resize((230,int(230*.29))),'f77',.12))
# f78：水缸
p=ex('f78-0'); m=poly(p,[[212,290],[220,278],[245,280],[272,308],[274,330],[258,340],[232,330],[214,308]],.627); save('f78-0',*tank('f78-0',m,None,330*.627/p.shape[0]))
def plants(k,q,soily,extra=[],a0=4,b0=12):
    p=ex(k); L=lab(p); ys=np.arange(p.shape[0])[:,None]; m=(L[...,2]>b0)&(L[...,1]<a0)&(p[...,3]>120)&(ys<soily*q); m=nd.binary_opening(m,iterations=1)
    for e in extra: m|=poly(p,e,q)&(p[...,3]>60)
    lb,n=nd.label(m,S8); sz=nd.sum(m,lb,range(1,n+1)); m=np.isin(lb,[i+1 for i in range(n) if sz[i]>120]); return nd.binary_fill_holes(nd.binary_closing(m,iterations=2)),p
m,p=plants('f78-1',.761,300,[[[212,240],[222,222],[232,222],[250,250],[252,275],[240,292],[222,290],[212,270]]]); save('f78-1',*tank('f78-1',m,None,290*.761/p.shape[0]))
r=.849; bud=[[258,30],[275,25],[300,12],[325,25],[330,60],[322,95],[300,110],[298,150],[288,190],[272,300],[256,345],[240,345],[240,300],[262,220],[276,160],[280,110],[262,90],[256,60]]
m,p=plants('f78-2',.849,330,[bud]); cut=poly(p,[[245,0],[340,0],[332,72],[318,78],[262,82],[258,76]],r); save('f78-2',*tank('f78-2',m,cut,345*r/p.shape[0]))
r=.89; bud=[[188,90],[200,45],[222,12],[250,8],[280,14],[300,50],[306,100],[296,145],[262,170],[256,250],[250,415],[228,420],[230,250],[232,172],[205,155],[190,130]]
m,p=plants('f78-3',r,420,[bud]); cut=poly(p,[[150,0],[340,0],[320,120],[306,156],[284,157],[200,157],[180,120]],r); save('f78-3',*tank('f78-3',m,cut,410*r/p.shape[0]))
p=ex('f78-4'); L=lab(p); r=.978; q=.978
fl=poly(p,[[70,140],[115,135],[108,65],[150,72],[165,28],[205,38],[245,8],[285,38],[325,30],[330,75],[372,66],[372,110],[366,135],[416,145],[395,175],[340,200],[376,250],[345,258],[290,235],[275,250],[245,302],[212,265],[212,240],[180,250],[112,255],[140,215],[158,205],[110,180],[72,150]],r)
cut=poly(p,[[0,0],[480,0],[480,90],[425,100],[385,106],[340,130],[150,130],[125,104],[100,104],[0,110]],r)&fl
m=fl&~((L[...,1]<-9)&(L[...,2]>8)&(L[...,0]<72)); m=nd.binary_closing(nd.binary_opening(m,iterations=2),iterations=2); lb,n=nd.label(m); m=lb==(np.argmax(nd.sum(m,lb,range(1,n+1)))+1); m=nd.binary_fill_holes(m)
P,G,pv=tank('f78-4',m,cut,290*r/p.shape[0]); g=np.array(G); lb,n=nd.label(g[...,3]>20,S8); sz=nd.sum(lb>0,lb,range(1,n+1)); g[...,3]=np.where(nd.binary_dilation(lb==np.argmax(sz)+1,iterations=2),g[...,3],0); save('f78-4',P,Image.fromarray(g),pv); FR['f78']=[]
json.dump(FR,open(A+'fr65.json','w'))
