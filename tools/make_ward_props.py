#!/usr/bin/env python3
"""Rifodera letto e carrozzina: materasso e cuscino in tela macchiata (senza la coperta), sedile/schienale/fianchi in pelle strappata, metallo e plastica invecchiati.
Uso: python3 tools/make_ward_props.py   (tools/surfaces-src/*-base.glb -> assets/models/)"""
import os, sys, io, json
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
sys.path.insert(0, os.path.dirname(__file__))
from agnese_glb import read_glb, accessor, write_glb
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); SRC = os.path.join(R, 'tools/surfaces-src')
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); G = lambda a, s: ndi.gaussian_filter(a, s, mode='wrap'); unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
_N = [np.random.default_rng(s).random((32, 32, 32)).astype(np.float32) for s in (3, 5, 11)]
def noise3(p, f, k=0): return ndi.map_coordinates(_N[k], (p.reshape(-1, 3) * f % 32).T, order=3, mode='grid-wrap').reshape(p.shape[:-1])
def webp(a, s, q=80): f = io.BytesIO(); I = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)); (I if I.width == s else I.resize((s, s), Image.LANCZOS)).save(f, 'WEBP', quality=q, method=6); return f.getvalue()
def nmap(h, k): dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; return unit(np.dstack([-dx, dy, np.ones_like(h)])) * .5 + .5
img = lambda f: np.asarray(Image.open(os.path.join(SRC, f)).convert('RGB')).astype(np.float32) / 255

def rework(name, mat, choose, uv, sculpt, color, normal, rough, age):
    j, b = read_glb(os.path.join(SRC, name + '-base.glb')); q = j['meshes'][0]['primitives'][0]; at = q['attributes']; P, N, U = (accessor(j, b, at[k]).astype(np.float32) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0')); T = accessor(j, b, q['indices']).reshape(-1, 3).astype(int)
    k = np.unique(np.round(P, 4), axis=0, return_inverse=True)[1].ravel(); t = k[T]; m = k.max() + 1; c = connected_components(coo_matrix((np.ones(len(t) * 2), (np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]])), (m, m)), directed=False)[1][t[:, 0]]
    A = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1) / 2; part = np.zeros(len(T), int); done = []
    for u_ in np.unique(c): s = c == u_; v = P[T[s].ravel()]; part[s] = choose(A[s].sum(), int(s.sum()), v.min(0), v.max(0)); done += [part[s][0]] if part[s][0] else []
    print(name, 'pezzi scelti', done)
    # stoffa: faccia per faccia, UV in misura reale secondo l'asse dominante
    nP, nN, nU, nT = [], [], [], []; n0 = 0
    for pid in [d for d in sorted(set(done)) if d > 0]:
        tr = P[T[part == pid]].astype(float); tn = N[T[part == pid]].astype(float)
        for _ in range((3 - pid) if sculpt else 0):   # suddivido solo cio' che si deforma
            a, d, e = tr[:, 0], tr[:, 1], tr[:, 2]; x, y, z = (a + d) / 2, (d + e) / 2, (e + a) / 2; tr = np.concatenate([np.stack(w, 1) for w in ((a, x, z), (d, y, x), (e, z, y), (x, y, z))]); a, d, e = tn[:, 0], tn[:, 1], tn[:, 2]; x, y, z = unit(a + d), unit(d + e), unit(e + a); tn = np.concatenate([np.stack(w, 1) for w in ((a, x, z), (d, y, x), (e, z, y), (x, y, z))])
        f = unit(np.cross(tr[:, 1] - tr[:, 0], tr[:, 2] - tr[:, 0])); dom = np.repeat(np.abs(f).argmax(1), 3); p0 = tr.reshape(-1, 3); uvp = uv(p0, dom, pid); p1 = sculpt(p0, pid) if sculpt else p0
        if sculpt:   # normali rifatte dopo la deformazione, saldate per posizione
            kk = np.unique(np.round(p1, 4), axis=0, return_inverse=True)[1].ravel(); fn = np.cross(p1[1::3] - p1[0::3], p1[2::3] - p1[0::3]); acc_ = np.zeros((kk.max() + 1, 3)); np.add.at(acc_, kk, np.repeat(fn, 3, 0)); tn = unit(acc_[kk])
        key, ix, inv = np.unique(np.round(np.hstack([p1, tn.reshape(-1, 3), uvp]), 4), axis=0, return_index=True, return_inverse=True); nP.append(p1[ix]); nN.append(tn.reshape(-1, 3)[ix]); nU.append(uvp[ix]); nT.append(inv.ravel().reshape(-1, 3) + n0); n0 += len(ix)
    keep = T[part == 0]; us = np.unique(keep); rm = np.zeros(len(P), int); rm[us] = np.arange(len(us))
    # metallo/plastica: la texture originale invecchiata in 3D (ruggine sugli spigoli e in basso, smalto ingiallito, colori spenti)
    ims = [j['bufferViews'][i['bufferView']] for i in j['images']]; raw = [b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in ims]; ci = j['textures'][j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']; I = Image.open(io.BytesIO(raw[ci])).convert('RGB'); S = I.width; tex = np.asarray(I).astype(np.float32) / 255
    pos = np.zeros((S, S, 3), np.float32); cov = np.zeros((S, S), bool)
    for t in keep:
        w = U[t] * S; mn = np.floor(w.min(0)).astype(int) - 1; mx = np.ceil(w.max(0)).astype(int) + 1
        if (mx - mn).max() > S: continue
        X, Y = np.meshgrid(np.arange(mn[0], mx[0] + 1) + .5, np.arange(mn[1], mx[1] + 1) + .5); a, d, e = w; D = (d[1] - e[1]) * (a[0] - e[0]) + (e[0] - d[0]) * (a[1] - e[1])
        if abs(D) < 1e-9: continue
        w0 = ((d[1] - e[1]) * (X - e[0]) + (e[0] - d[0]) * (Y - e[1])) / D; w1 = ((e[1] - a[1]) * (X - e[0]) + (a[0] - e[0]) * (Y - e[1])) / D; w2 = 1 - w0 - w1; M = (w0 > -.1) & (w1 > -.1) & (w2 > -.1)
        if M.any(): r_, c_ = Y[M].astype(int) % S, X[M].astype(int) % S; pos[r_, c_] = np.stack([w0[M], w1[M], w2[M]], 1) @ P[t]; cov[r_, c_] = True
    _, (iy, ix) = ndi.distance_transform_edt(~cov, return_indices=True); raw = [webp(np.asarray(Image.open(io.BytesIO(r)).convert('RGB')).astype(np.float32) / 255, Image.open(io.BytesIO(r)).width, 82) for r in raw]; raw[ci] = webp(age(tex, pos[iy, ix]), S, 86)
    g = {k_: j[k_] for k_ in ('asset', 'scene', 'scenes', 'nodes', 'samplers') if k_ in j}; g.setdefault('samplers', [{}]); buf = bytearray(); g.update(accessors=[], bufferViews=[], images=[], textures=[], materials=json.loads(json.dumps(j['materials'])))
    def view(d):
        while len(buf) % 4: buf.append(0)
        g['bufferViews'].append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': len(d)}); buf.extend(d); return len(g['bufferViews']) - 1
    def acc(a, ct, ty): o = {'bufferView': view(a.tobytes()), 'componentType': ct, 'count': len(a), 'type': ty}; o.update({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if ty == 'VEC3' else {}); g['accessors'].append(o); return len(g['accessors']) - 1
    def prim_(p, n, u, t, mt): return {'attributes': {'POSITION': acc(p.astype(np.float32), 5126, 'VEC3'), 'NORMAL': acc(n.astype(np.float32), 5126, 'VEC3'), 'TEXCOORD_0': acc(u.astype(np.float32), 5126, 'VEC2')}, 'indices': acc(t.reshape(-1).astype(np.uint16), 5123, 'SCALAR'), 'material': mt}
    for i, d in zip(j['images'], raw): g['images'].append({**{k_: v for k_, v in i.items() if k_ != 'bufferView'}, 'mimeType': 'image/webp', 'bufferView': view(d)})
    g['textures'] = json.loads(json.dumps(j['textures'])); nt = len(g['textures']); ni = len(g['images'])
    for d in (webp(color, 1024, 82), webp(normal, 512, 86)): g['images'].append({'bufferView': view(d), 'mimeType': 'image/webp'})
    g['samplers'].append({'wrapS': 10497, 'wrapT': 10497, 'magFilter': 9729, 'minFilter': 9987}); g['textures'] += [{'source': ni, 'sampler': len(g['samplers']) - 1}, {'source': ni + 1, 'sampler': len(g['samplers']) - 1}]
    for x in g['textures']: x['extensions'] = {'EXT_texture_webp': {'source': x.pop('source')}}
    g['extensionsUsed'] = g['extensionsRequired'] = ['EXT_texture_webp']
    g['materials'].append({'name': mat, 'doubleSided': True, 'normalTexture': {'index': nt + 1}, 'pbrMetallicRoughness': {'baseColorTexture': {'index': nt}, 'metallicFactor': 0, 'roughnessFactor': rough}})
    g['meshes'] = [{'name': name, 'primitives': [prim_(P[us], N[us], U[us], rm[keep], 0), prim_(np.vstack(nP), np.vstack(nN), np.vstack(nU), np.vstack(nT), len(g['materials']) - 1)]}]; g['buffers'] = [{'byteLength': len(buf)}]
    out = os.path.join(R, 'assets/models', name + '.glb'); write_glb(out, g, bytes(buf)); print('  triangoli', len(keep) + sum(len(x) for x in nT), 'era', len(T), 'KB', os.path.getsize(out) // 1024)

def aged(enamel, rustk):
    def f(t, p):
        g = t.mean(2, keepdims=True); sat = (t.max(2) - t.min(2))[..., None]; base = g * np.array(enamel) * (1 - .45 * ss(.15, .5, sat)); n = noise3(p, 5) * .34 + noise3(p, 19, 1) * .33 + noise3(p, 67, 2) * .33
        low = ss(.4, -.7, p[..., 1]); r = (ss(.62 - .10 * low, .74 - .08 * low, n) * .9 + .22 * ss(.45, .62, n))[..., None] * rustk; rust = np.array([.20, .095, .05]) * (.55 + .9 * noise3(p, 60, 0))[..., None]; grime = ss(.25, .85, noise3(p * np.array([1.6, .45, 1.6]), 4, 2) * .65 + noise3(p * np.array([1.5, .4, 1.5]), 15) * .35)[..., None]
        return (base * (1 - .5 * grime * np.array([.8, .9, 1]))) * (1 - r) + rust * r
    return f

# letto: 1 materasso, 2 cuscino, -1 = tolto (coperta)
m = img('mattress.jpg'); L = m.mean(2)
def bed_pick(a, n, lo, hi):
    if a > 8 and hi[1] > .3: return 1
    if 3 < a < 5 and lo[1] > .15 and n == 280: return -1
    if hi[2] < -.7 and lo[2] > -1.62 and hi[0] - lo[0] < 1.0 and hi[0] - lo[0] > .4 and lo[1] > .2: return 2
    return 0
def bed_uv(p, d, pid): x, y, z = p.T; k = 1.25; return np.stack([np.where(d == 0, y, x) / k + pid * .31, np.where(d == 1, z, np.where(d == 0, z, y)) / k + pid * .17], 1)
def bed_shape(p, pid):
    p = p.copy(); top = ss(.24, .33, p[:, 1]) if pid == 1 else ss(.33, .40, p[:, 1]); q = p * [1, 0, 1]
    p[:, 1] -= top * ((.055 * np.exp(-((p[:, 0] / .34) ** 2 + ((p[:, 2] + .05) / .85) ** 2)) + .030 * (noise3(q + 3, 3.1) - .5)) if pid == 1 else (.05 * np.exp(-((p[:, 0] / .2) ** 2 + ((p[:, 2] + 1.25) / .13) ** 2)) + .02 * (noise3(q, 6) - .5))); return p
rework('hs_bed', 'materasso', bed_pick, bed_uv, bed_shape, m * np.array([.92, .88, .80]), nmap(G(L, .8) - G(L, 10), 5.), .95, aged([.80, .77, .67], .42))
# carrozzina: 1 sedile, 2 schienale, 3-4 fianchi
l = img('leather.jpg'); Ll = l.mean(2); lo_ = G(Ll, 60); lc = l * np.clip(lo_.mean() / lo_, .7, 1.5)[..., None] * 1.25
def wc_pick(a, n, lo, hi): return 0 if a < .25 or n > 60 else (1 if hi[1] - lo[1] < .1 else 2 if hi[2] - lo[2] < .2 else 3 if lo[0] > 0 else 4)
def wc_uv(p, d, pid): x, y, z = p.T; o = [0, .06, .52, .27, .71][pid]; k = .95; return np.stack([np.where(d == 0, z, x) / k + o, np.where(d == 1, z, -y) / k + o * 1.7], 1)
rework('hw_wheel_chair', 'pelle', wc_pick, wc_uv, None, lc, nmap(G(Ll, .7) - G(Ll, 9), 7.), .6, aged([.80, .76, .70], .85))
