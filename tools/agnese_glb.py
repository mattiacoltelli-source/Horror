"""Lettura/scrittura minima del GLB di Suor Agnese (solo numpy): usata dallo strumento di cottura delle texture."""
import json, struct
import numpy as np

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def read_glb(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); off = 28 + n
    return j, b[off:off + struct.unpack('<I', b[20 + n:24 + n])[0]]

def accessor(j, binb, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; nc = NC[a['type']]; dt = np.dtype(CT[a['componentType']])
    stride = v.get('byteStride') or nc * dt.itemsize; o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    raw = np.frombuffer(binb, dtype=np.uint8, count=stride * (a['count'] - 1) + nc * dt.itemsize, offset=o)
    out = np.lib.stride_tricks.as_strided(raw, shape=(a['count'], nc * dt.itemsize), strides=(stride, 1)).copy().view(dt)
    return out.reshape(a['count'], nc)

def write_glb(path, j, binb):
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4); binb = binb + b'\0' * ((4 - len(binb) % 4) % 4)
    with open(path, 'wb') as f:
        f.write(b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(binb)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(binb)) + b'BIN\0' + binb)

def replace_images(j, binb, new):
    """new: {image_index: bytes}. Ricostruisce il binario spostando i bufferView delle immagini in coda."""
    views = j['bufferViews']; keep = binb; out = bytearray(binb)
    for i, data in new.items():
        while len(out) % 4: out.append(0)
        views[j['images'][i]['bufferView']].update(byteOffset=len(out), byteLength=len(data)); out += data
    j['buffers'][0]['byteLength'] = len(out); return bytes(out)
