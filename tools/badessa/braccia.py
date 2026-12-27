# Badessa, ultimo passo: braccia piu' sottili. Stringe attorno all'asse del braccio spallina, bicipite, gomito e bracciale (e un poco i pugni), senza toccare ossa, pelle e trama.
# python3 tools/badessa/braccia.py entrata.glb uscita.glb     (l'entrata e' il modello con le braccia di prima: git show b1af857:assets/models/badessa/badessa.glb)
import json, struct, sys
import numpy as np
SPALLA = [(-.35, 1), (-.1, .89), (.15, .81), (.45, .75), (.8, .75), (1, .74)]      # lungo l'omero (0 spalla, 1 gomito): quanto resta della larghezza
AVAMBRACCIO = [(0, .74), (.4, .72), (.75, .79), (1.05, .86)]                        # dal gomito al polso
PUGNO = .89
raw = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; doc = json.loads(raw[20:20 + n]); buf = bytearray(raw[28 + n:])
assert 'braccia' not in doc['asset'].get('extras', {}), 'braccia gia\' assottigliate'
TYPE = {5126: '<f4', 5123: '<u2', 5121: 'u1'}; SIZE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def view(i):
    a = doc['accessors'][i]; v = doc['bufferViews'][a['bufferView']]; c = SIZE[a['type']]; t = np.dtype(TYPE[a['componentType']])
    return np.ndarray((a['count'], c), t, buf, v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', c * t.itemsize), t.itemsize))
def fit(i): a = doc['accessors'][i]; p = view(i); a['min'], a['max'] = [float(x) for x in p.min(0)], [float(x) for x in p.max(0)]
nodes = doc['nodes']; parent = {c: i for i, x in enumerate(nodes) for c in x.get('children', [])}; index = {x.get('name'): i for i, x in enumerate(nodes)}
def world(name):
    i = index[name]; p = np.zeros(3)
    while i is not None: p += np.array(nodes[i].get('translation', [0, 0, 0])); i = parent.get(i)
    return p
attr = doc['meshes'][0]['primitives'][0]['attributes']; P = view(attr['POSITION']); W = view(attr['WEIGHTS_0']) / 255; J = view(attr['JOINTS_0']); joints = doc['skins'][0]['joints']; old = P.astype(float).copy()
smooth = lambda x: (lambda t: t * t * (3 - 2 * t))(np.clip(x, 0, 1))
for s in 'DS':
    own = sum(W[:, q] * np.isin(J[:, q], [joints.index(index[b + s]) for b in ('spalla', 'gomito', 'polso')]) for q in range(4)); A, B, C = (world(b + s) for b in ('spalla', 'gomito', 'polso')); moved = []
    for a, b, law in ((A, B, SPALLA), (B, C, AVAMBRACCIO)):
        L = np.linalg.norm(b - a); u = (b - a) / L; t = (old - a) @ u / L; mids = []; near = own > .5
        for c in np.arange(-.3, 1.21, .1):                      # il centro vero della sezione, non l'osso
            m = near & (abs(t - c) < .09); r = old[m] - a - np.outer(t[m] * L, u); mids.append((r.max(0) + r.min(0)) / 2 if m.sum() > 8 else mids[-1])
        mids = np.array(mids); mids = np.vstack([mids[:1], (mids[:-2] + 2 * mids[1:-1] + mids[2:]) / 4, mids[-1:]]); axis = np.stack([np.interp(t, np.arange(-.3, 1.21, .1), mids[:, k]) for k in range(3)], 1)
        k = np.interp(t, *zip(*law)); radial = old - a - np.outer(t * L, u) - axis; moved.append(old - radial * (1 - k)[:, None] * smooth(own)[:, None]); last = t
    w = smooth((last + .18) / .36)[:, None]; P[:] = np.where(own[:, None] > .001, moved[0] * (1 - w) + moved[1] * w, P)
fit(attr['POSITION'])
for i, x in enumerate(nodes):
    if x.get('name') in ('pugnoD', 'pugnoS'):                   # il pugno si stringe attorno al manico, che resta al suo posto
        acc = doc['meshes'][x['mesh']]['primitives'][0]['attributes']['POSITION']; p = view(acc); g = np.array([-.055472 if x['name'][-1] == 'D' else .055472, -.083963, 0]) - np.array(x.get('translation', [0, 0, 0])); p[:] = g + (p - g) * PUGNO; fit(acc)
doc['asset'].setdefault('extras', {})['braccia'] = 'medie'
out = json.dumps(doc, separators=(',', ':')).encode(); out += b' ' * (-len(out) % 4)
open(sys.argv[2], 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(out) + len(buf)) + struct.pack('<I4s', len(out), b'JSON') + out + struct.pack('<I4s', len(buf), b'BIN\0') + bytes(buf))
