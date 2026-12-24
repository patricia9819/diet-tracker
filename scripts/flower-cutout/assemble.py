"""new/（植物層 N、土層 Ns、支點）→ stage/（各別 webp＋manifest），再交給 repo 的 pack-flowers.py 打包。
f.front＝土堆畫在莖前面的階段；c4＝月曆用的裁切框；g2–g4＝花圃用（沒有土、莖底淡出、一半解析度）。"""
import sys,os,json,shutil
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
A=os.path.dirname(os.path.abspath(__file__))+'/'; R=os.path.normpath(A+'../../public/flowers')+'/'; O=A+'stage/'; os.makedirs(O,exist_ok=True)
man=json.load(open(A+'manifest.old.json')) if os.path.exists(A+'manifest.old.json') else json.load(open(R+'manifest.json'))
if not os.path.exists(A+'manifest.old.json'): json.dump(man,open(A+'manifest.old.json','w'),ensure_ascii=False)
FR=json.load(open(A+'fr65.json'))   # 土畫在後面的特例
only=set(sys.argv[1].split(',')) if len(sys.argv)>1 else None
CAP=[(74,74),(99,84),(102,104),(118,111),(128,118)]   # 各階段的顯示上限（跟舊素材一樣大），才不會壓到旁邊的字
def size(w,h,st):
    w/=4;h/=4;k=min(1,CAP[st][0]/w,CAP[st][1]/h); return [int(w),int(h)] if k==1 else [round(w*k,1),round(h*k,1)]
def pad4(ims):
    """寬高補成 4 的倍數（sizes 是像素÷4 的整數，比例才不會變形）；上方與兩側補透明"""
    w,h=ims[0].size; W=(w+3)//4*4; H=(h+3)//4*4; r=[]
    for im in ims: c=Image.new('RGBA',(W,H)); c.paste(im,((W-w)//2,H-h)); r.append(c)
    return r
def one(fl):
    fid=fl['id']; n=int(fid[1:]); sizes=[];piv=[];front=[];gs=[]
    for st in range(5):
        k=f'{fid}-{st}'; g=None
        if os.path.exists(f'{A}new/{k}.png'):
            p=Image.open(f'{A}new/{k}.png').convert('RGBA'); pv=json.load(open(f'{A}new/{k}.piv')); s=f'{A}new/{k}s.png'; g=Image.open(s).convert('RGBA') if os.path.exists(s) else None
        else:
            assert st==0,k
            p=Image.open(f'{A}cut/{k}.png' if n<65 else f'{A}craw/{k}.webp').convert('RGBA'); p=p.crop(p.getbbox()); pv=0
        h0=p.height; q=pad4([p]+([g] if g else [])); p=q[0]; H=p.height; pv=round(pv*h0/H,3)
        p.save(f'{O}{k}.webp',lossless=True,quality=0,method=0)
        if g: q[1].save(f'{O}{k}s.webp',lossless=True,quality=0,method=0)
        elif os.path.exists(f'{O}{k}s.webp'): os.remove(f'{O}{k}s.webp')
        sizes.append(size(p.width,H,st)); piv.append(pv)
        if g and n<85 and not(fid=='f78' or (fid=='f75' and st==0)): front.append(st)
        a=np.array(p)[...,3]
        if st==4:
            y1=max(1,int(H*(1-pv))); v=a[:y1]>40; xs=np.where(v.any(0))[0]; ys=np.where(v.any(1))[0]; fl['c4']=[int(xs.min()),int(ys.min()),int(xs.max()-xs.min()+1),int(ys.max()-ys.min()+1)]
            if fid=='f78': fl['c4']=[0,0,p.width,p.height]; fl['pond']=True
        if st>=2:
            im=p
            if fid=='f78': im=p.copy(); im=Image.alpha_composite(q[1],p) if st<4 else im
            b=np.array(im); vis=b[...,3]>20; ys=np.where(vis.any(1))[0]; xs=np.where(vis.any(0))[0]; b=b[ys.min():ys.max()+1,xs.min():xs.max()+1].astype(float); h=b.shape[0]; fade=max(4,int(h*.1)); b[h-fade:,:,3]*=np.linspace(1,.15,fade)[:,None]
            im=Image.fromarray(b.astype(np.uint8)); gs.append(size(im.width,im.height,st)); im.resize((max(1,im.width//2),max(1,im.height//2)),Image.LANCZOS).save(f'{O}{fid}-g{st}.webp',lossless=True,quality=0,method=0)
    fl.pop('soil4',None); fl.update(sizes=sizes,pivot=piv,front=front,gsizes=gs); shutil.copy(f'{R}{fid}-p.webp',f'{O}{fid}-p.webp'); return fl
todo=[f for f in man['flowers'] if not only or f['id'] in only]
with ProcessPoolExecutor(4) as ex: done={f['id']:f for f in ex.map(one,todo)}
print(len(done)); man['flowers']=[done[f['id']] for f in man['flowers'] if f['id'] in done]
json.dump(man,open(O+'manifest.json','w'),ensure_ascii=False)
