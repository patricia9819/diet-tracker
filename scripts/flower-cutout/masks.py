import sys,json,os
import numpy as np
from PIL import Image
import onnxruntime as ort
SP=os.path.dirname(os.path.abspath(__file__))+'/work/'   # 原圖與模型放這裡（不進專案）
TAB=json.load(open(SP+'seedtab.json')); X4=SP+'sr/x4/'
XR={0:(-30,34),1:(38,126),2:(120,222),3:(213,320),4:(310,466)}; YR=(-112,30)
MODE=sys.argv[1]; ids=sys.argv[2].split(',') if len(sys.argv)>2 else sorted(TAB)
so=ort.SessionOptions(); so.intra_op_num_threads=int(sys.argv[3]); so.enable_cpu_mem_arena=False
M='/root/.rembg/models/'
P={'b':'birefnet-general-lite/birefnet-general-lite.onnx','i':'isnet-general-use/isnet-general-use.onnx'}
sess={MODE:ort.InferenceSession(M+P[MODE],so,providers=['CPUExecutionProvider'])}
_x={'b':0 and ort.InferenceSession(M+'birefnet-general-lite/birefnet-general-lite.onnx',so,providers=['CPUExecutionProvider']),
      'i':0}
def run(m,im):
    mean,std=((.485,.456,.406),(.229,.224,.225)) if m=='b' else ((.5,.5,.5),(1,1,1))
    x=np.array(im.resize((1024,1024),Image.LANCZOS)).astype(np.float32); x/=max(x.max(),1e-6)
    x=((x-np.array(mean))/np.array(std)).astype(np.float32).transpose(2,0,1)[None]
    s=sess[m]; o=s.run(None,{s.get_inputs()[0].name:x})[0][0,0]
    if m=='b': o=1/(1+np.exp(-o))
    o=(o-o.min())/(o.max()-o.min())
    return Image.fromarray((o*255).astype(np.uint8)).resize(im.size,Image.LANCZOS)
big={}
# 葉尖超出格子的：把右邊界加寬
X1={**{f'f{n}-3':334 for n in(15,16,17,18,19,20,22,23,39,44,45,46,49,50,54,55,56,60,61,62,63)},**{f'f{n}-2':236 for n in(46,56)}}
KEYS=set(sys.argv[4].split(',')) if len(sys.argv)>4 else None
import time
for j,fid in enumerate(ids):
    ch,sx,sy=TAB[fid]
    if ch not in big: big.clear(); big[ch]=Image.open(X4+ch+'-image.png').convert('RGB')
    for st in (2,3,4):
        k=f'{fid}-{st}'; x0,x1=XR[st]; x1=X1.get(k,x1); q=f'{SP}audit/raw/{k}-{MODE}.png'
        if KEYS and k not in KEYS: continue
        if os.path.exists(q) and Image.open(q).width==(x1-x0)*4: continue
        yr=(-34,34) if st==0 else YR
        c=big[ch].crop(tuple(v*4 for v in(sx+x0,sy+yr[0],sx+x1,sy+yr[1])))
        c.save(f'{SP}audit/raw/{fid}-{st}.png')
        for m in MODE: run(m,c).save(f'{SP}audit/raw/{fid}-{st}-{m}.png')
    print(fid,time.time(),flush=True)
