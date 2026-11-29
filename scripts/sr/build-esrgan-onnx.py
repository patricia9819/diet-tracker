import zipfile, pickle, numpy as np, onnx
from onnx import helper as h, TensorProto as T, numpy_helper as nh
z = zipfile.ZipFile('RealESRGAN_x4plus_anime_6B.pth')
root = z.namelist()[0].split('/')[0]
class Storage:
    def __init__(s, key, dtype): s.key, s.dtype = key, dtype
def rebuild(storage, offset, size, stride, *a):
    buf = np.frombuffer(z.read(f'{root}/data/{storage.key}'), dtype=storage.dtype)
    n = int(np.prod(size)) if size else 1
    arr = np.lib.stride_tricks.as_strided(buf[offset:], shape=tuple(size), strides=tuple(x * buf.itemsize for x in stride)) if size else buf[offset:offset+1]
    return np.array(arr)
class U(pickle.Unpickler):
    def find_class(s, mod, name):
        if name == '_rebuild_tensor_v2': return rebuild
        if name == 'FloatStorage': return np.float32
        if name == 'HalfStorage': return np.float16
        if mod == 'collections' and name == 'OrderedDict':
            import collections; return collections.OrderedDict
        return super().find_class(mod, name)
    def persistent_load(s, pid):
        _, cls, key, loc, n = pid
        return Storage(key, cls)
sd = U(z.open(f'{root}/data.pkl')).load()
sd = sd.get('params_ema', sd.get('params', sd))
print(len(sd), list(sd)[:3])
nodes, inits = [], []
cnt = [0]
def nm(p): cnt[0] += 1; return f'{p}{cnt[0]}'
def conv(x, key):
    w, b = sd[key + '.weight'].astype(np.float32), sd[key + '.bias'].astype(np.float32)
    inits.append(nh.from_array(w, key + '.w')); inits.append(nh.from_array(b, key + '.b'))
    o = nm('c'); nodes.append(h.make_node('Conv', [x, key + '.w', key + '.b'], [o], pads=[1, 1, 1, 1], kernel_shape=[3, 3])); return o
def lrelu(x): o = nm('l'); nodes.append(h.make_node('LeakyRelu', [x], [o], alpha=0.2)); return o
def cat(xs): o = nm('k'); nodes.append(h.make_node('Concat', xs, [o], axis=1)); return o
inits.append(nh.from_array(np.array(0.2, np.float32), 'p2'))
def addscaled(a, x):
    m = nm('m'); nodes.append(h.make_node('Mul', [a, 'p2'], [m])); o = nm('a'); nodes.append(h.make_node('Add', [m, x], [o])); return o
def add(a, b): o = nm('a'); nodes.append(h.make_node('Add', [a, b], [o])); return o
def rdb(x, k):
    x1 = lrelu(conv(x, k + '.conv1')); x2 = lrelu(conv(cat([x, x1]), k + '.conv2'))
    x3 = lrelu(conv(cat([x, x1, x2]), k + '.conv3')); x4 = lrelu(conv(cat([x, x1, x2, x3]), k + '.conv4'))
    x5 = conv(cat([x, x1, x2, x3, x4]), k + '.conv5'); return addscaled(x5, x)
inits.append(nh.from_array(np.array([1, 1, 2, 2], np.float32), 'sc'))
def up(x): o = nm('u'); nodes.append(h.make_node('Resize', [x, '', 'sc'], [o], mode='nearest')); return o
f = conv('input', 'conv_first'); b = f
nb = len({k.split('.')[1] for k in sd if k.startswith('body.')})
for i in range(nb):
    o = b
    for r in ('rdb1', 'rdb2', 'rdb3'): o = rdb(o, f'body.{i}.{r}')
    b = addscaled(o, b)
f = add(f, conv(b, 'conv_body'))
f = lrelu(conv(up(f), 'conv_up1')); f = lrelu(conv(up(f), 'conv_up2'))
out = conv(lrelu(conv(f, 'conv_hr')), 'conv_last')
nodes.append(h.make_node('Identity', [out], ['output']))
g = h.make_graph(nodes, 'rrdb', [h.make_tensor_value_info('input', T.FLOAT, [1, 3, None, None])], [h.make_tensor_value_info('output', T.FLOAT, [1, 3, None, None])], inits)
m = h.make_model(g, opset_imports=[h.make_opsetid('', 13)]); m.ir_version = 8; onnx.save(m, 'esrgan_anime.onnx'); print('blocks', nb, 'ok')
