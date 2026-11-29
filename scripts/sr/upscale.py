"""Real-ESRGAN（anime 6B）4 倍放大，分塊執行；模型先用 build-esrgan-onnx.py 轉成 ONNX。
用法：python3 scripts/sr/upscale.py <模型.onnx> <輸入圖> <輸出圖>"""
import sys
import numpy as np, onnxruntime as ort
from PIL import Image

def upscale(im, model, tile=192, pad=12, keep_texture=0.2):
    s = ort.InferenceSession(model, providers=['CPUExecutionProvider'])
    x = np.array(im.convert('RGB')).astype(np.float32) / 255
    H, W, _ = x.shape
    out = np.zeros((H * 4, W * 4, 3), np.float32)
    for y0 in range(0, H, tile):
        for x0 in range(0, W, tile):
            y1, x1 = min(H, y0 + tile), min(W, x0 + tile)
            ya, xa, yb, xb = max(0, y0 - pad), max(0, x0 - pad), min(H, y1 + pad), min(W, x1 + pad)
            r = s.run(None, {'input': x[ya:yb, xa:xb].transpose(2, 0, 1)[None]})[0][0].transpose(1, 2, 0)
            out[y0 * 4:y1 * 4, x0 * 4:x1 * 4] = r[(y0 - ya) * 4:(y0 - ya + y1 - y0) * 4, (x0 - xa) * 4:(x0 - xa + x1 - x0) * 4]
            print(f'\r{y0}/{H}', end='', flush=True)
    print()
    sr = np.clip(out, 0, 1)
    # 混一點傳統放大，留住紙張的細紋理
    lz = np.array(im.convert('RGB').resize((W * 4, H * 4), Image.LANCZOS)).astype(np.float32) / 255
    return Image.fromarray(((sr * (1 - keep_texture) + lz * keep_texture) * 255 + 0.5).astype(np.uint8))

if __name__ == '__main__':
    upscale(Image.open(sys.argv[2]), sys.argv[1]).save(sys.argv[3])
