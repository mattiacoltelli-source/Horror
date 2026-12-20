#!/usr/bin/env python3
"""Cuoce le nuove texture di Suor Agnese nel GLB esistente (stessa mesh, stesso scheletro, stesse animazioni, 1 materiale).
Uso: python3 tools/bake_agnese.py <glb_originale> <glb_uscita>
Ruoli delle immagini in tools/agnese-src:
  face-reference.jpg : riferimento del volto, proiettato frontalmente sulla mesh con allineamento di occhi/bocca (NON usata cosi' com'e')
  linen-dress.jpg    : lino scuro senza giunture -> abito (campionato in 3D triplanare: nessuna dipendenza dalle UV a isole)
  linen-veil.jpg     : lino piu' macchiato -> velo/cappuccio, e mappa di rugosita' a micro-rilievo a runtime
  concept-sheet.jpg  : solo riferimento artistico (colori, usura, orlo sporco)
"""
import sys, io, json, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
sys.path.insert(0, os.path.dirname(__file__))
from agnese_glb import read_glb, accessor, write_glb, replace_images

SRC = os.path.join(os.path.dirname(__file__), 'agnese-src'); S = 2048
rng = np.random.default_rng(7)
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 0) ** (1 / 2.4) - .055)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def load(name): return lin(np.asarray(Image.open(os.path.join(SRC, name)).convert('RGB')).astype(np.float32) / 255)

def sample(img, u, v, wrap=True):
    """bilinear su immagine HxWx3 (u,v in pixel)"""
    out = np.empty(u.shape + (img.shape[-1],), np.float32)
    for c in range(img.shape[-1]): out[..., c] = ndi.map_coordinates(img[..., c], [v.ravel(), u.ravel()], order=1, mode='grid-wrap' if wrap else 'nearest').reshape(u.shape)
    return out


_GR = [np.random.default_rng(s).random((32, 32, 32)).astype(np.float32) for s in (3, 5, 11)]
def noise3(p, f, k=0):
    q = (p.reshape(-1, 3) * f) % 32
    return ndi.map_coordinates(_GR[k], q.T, order=1, mode='grid-wrap').reshape(p.shape[:-1])

def hand_skin(p, n, side, fmin, fmax, isfinger):
    """Pelle di mano/polso, invecchiata e pallida, tutta procedurale in 3D: macchie fredde, vene sul dorso, tendini, pieghe delle nocche, unghie sporche.
    side = -1 sinistra / +1 destra (il dorso guarda verso l'esterno); le dita pendono verso -y."""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    base = np.array([.34, .275, .235], np.float32)
    f = noise3(p, 40, 0) * .5 + noise3(p, 110, 1) * .3 + noise3(p, 260, 2) * .2
    col = base * (.78 + .5 * f)[..., None]
    blot = ss(.52, .72, noise3(p, 55, 1) * .6 + noise3(p, 18, 0) * .4)
    col = col * (1 - blot[..., None] * .45) + np.array([.17, .085, .09], np.float32) * blot[..., None] * .5   # lividi freddi
    dors = np.clip((n[..., 0] * side * .9 + n[..., 2] * .35) , -1, 1)   # >0: lato del dorso
    dm = ss(-.1, .5, dors)
    # vene: creste sottili di un rumore, solo sul dorso, azzurro-grigie
    rv = 1 - np.abs(2 * noise3(p * np.array([1, .45, 1], np.float32), 70, 1) - 1)
    vein = ss(.935, .985, rv) * dm * ss(.85, .75, y) * (1 - .7 * isfinger)
    col = col * (1 - vein[..., None] * .6) + np.array([.07, .085, .13], np.float32) * vein[..., None] * .6
    # tendini del dorso della mano: creste lunghe lungo y
    rt = 1 - np.abs(2 * noise3(p * np.array([1, .06, 1], np.float32), 95, 0) - 1)
    tend = ss(.93, .985, rt) * dm * ss(.80, .86, y) * ss(.99, .92, y) * (1 - isfinger)
    col = col * (1 - tend[..., None] * .3)
    # pieghe delle nocche e delle falangi: righe trasversali attorno a due giunture per dito (e alla base del dito)
    L = np.maximum(fmax - fmin, 1e-3); t = (fmax - y) / L   # 0 base, 1 punta
    crease = np.zeros_like(y)
    for tj in (.0, .34, .68):
        crease = np.maximum(crease, np.exp(-(((t - tj) * L) / .0017) ** 2) * (1 + .6 * (noise3(p, 300, 2) - .5)))
    crease = crease * isfinger
    col = col * (1 - crease[..., None] * .8) + np.array([.1, .05, .05], np.float32) * crease[..., None] * .12
    # unghie: ultimo tratto del dito sul lato del dorso, grigio-giallastre con bordo sporco
    nail = isfinger * ss(.8, .86, t) * dm * ss(.1, .35, dors)
    ncol = np.array([.2, .165, .12], np.float32) * (.8 + .4 * noise3(p, 500, 0))[..., None]
    rim = ss(.955, .995, t)[..., None]
    ncol = ncol * (1 - rim) + np.array([.035, .025, .02], np.float32) * rim
    col = col * (1 - nail[..., None]) + ncol * nail[..., None]
    # incarnato piu' scuro e grigio nelle pieghe/ombre naturali ai bordi del polso
    return np.clip(col * .34, 0, 1)   # stessa luminosita' del viso (pelle viso ~ .12 lineare): mani appena piu' pallide


# ---- mani dal riferimento fotografico (hands-reference.jpg: dorso a sinistra, palmo a destra), proiettate sulla mesh
# Colonne/righe dei punti chiave nel riferimento (pixel): [mignolo, anulare, medio, indice] base e punta; riga delle nocche e del polso.
REF_D = dict(base=[(275, 335), (335, 305), (392, 292), (452, 300)], tip=[(240, 195), (328, 110), (403, 72), (487, 100)], pe=255., ie=470.)
REF_P = dict(base=[(790, 335), (840, 310), (905, 305), (965, 300)], tip=[(748, 220), (815, 122), (888, 72), (985, 88)], pe=772., ie=1005.)
REF_KN, REF_PX = 300., 2700.
_REF = {}
def ref_images():
    if _REF: return _REF
    im = load('hands-reference.jpg'); lum = im @ np.array([.2126, .7152, .0722], np.float32)
    bg = np.median(im[:40, :40].reshape(-1, 3), 0); hand = np.abs(im - bg).sum(-1) > .06
    hand = ndi.binary_opening(hand, iterations=2); hand = ndi.binary_fill_holes(hand)
    # fuori dalla sagoma: ricopio il colore della pelle piu' vicino (niente sfondo grigio tra le dita)
    _, (iy, ix) = ndi.distance_transform_edt(~hand, return_indices=True)
    im = im[iy, ix]
    wl = np.array([.2126, .7152, .0722], np.float32); L = im @ wl
    lo = np.stack([ndi.gaussian_filter(im[..., c], 7) for c in range(3)], -1)   # tono/ombre larghe
    Lb = ndi.gaussian_filter(L, 1.6); Ll = ndi.gaussian_filter(L, 9); hi = np.clip(Lb / np.maximum(Ll, 1e-3), .4, 1.8)   # dettaglio fine: vene, tendini, rughe (la mesh ha ~1.7 mm per texel: niente aliasing)
    im = np.concatenate([lo, np.repeat(hi[..., None], 3, -1)], -1)
    _REF['im'] = im; _REF['mean'] = lo[hand].mean(0); _REF['lum'] = float((lo @ wl)[hand].mean())
    return _REF

def hand_params(P, mainb, side_bones):
    """parametri geometrici di una mano: bone indici [hand, f0..f3]; ritorna dict con bordi e assi delle dita"""
    hb, fb = side_bones[0], side_bones[1:]
    F = [P[mainb == k] for k in fb]; H = P[mainb == hb]
    zp = F[0][:, 2].min(); zi = F[3][:, 2].max(); yb = max(f[:, 1].max() for f in F)
    return dict(zp=zp, zi=zi, yb=yb, ytip=[f[:, 1].min() for f in F], axis=[(f[:, 0].mean(), f[:, 2].mean()) for f in F])

def hand_ref(p, n, bone, out, hp, side_bones):
    """colore della mano per una lista di punti 3D (N,3), normali (N,3), osso (N,). out = -1 mano a x<0 (dorso verso -x), +1 mano a x>0"""
    R = ref_images(); im = R['im']; N_ = len(p); x, y, z = p[:, 0], p[:, 1], p[:, 2]
    nn = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6); dors = nn[:, 0] * out
    zn = np.clip((z - hp['zp']) / max(hp['zi'] - hp['zp'], 1e-4), -.4, 1.6)
    v_p = REF_KN + (y - hp['yb']) * REF_PX
    def samp(u, v): return sample(im, u.astype(np.float32), np.clip(v, 0, im.shape[0] - 1).astype(np.float32), wrap=False)
    cD = samp(REF_D['pe'] + zn * (REF_D['ie'] - REF_D['pe']), v_p)
    cP = samp(REF_P['pe'] + zn * (REF_P['ie'] - REF_P['pe']), v_p)
    wDp = ss(-.2, .3, dors)[:, None]
    col = cP * (1 - wDp) + cD * wDp
    hb, fb = side_bones[0], side_bones[1:]; wf = np.zeros(N_, np.float32); vmax = np.zeros(N_, np.float32)
    for f in range(4):
        m = bone == fb[f]
        if not m.any(): continue
        ax, az = hp['axis'][f]; th = np.arctan2(z[m] - az, (x[m] - ax) * out)
        t = np.clip((y[m] - hp['ytip'][f]) / max(hp['yb'] - hp['ytip'][f], 1e-4), 0, 1)
        res = []
        for RF in (REF_D, REF_P):
            bx, by = RF['base'][f]; tx, ty = RF['tip'][f]
            thv = th if RF is REF_D else (th - np.sign(th + 1e-6) * np.pi)
            u = bx + (tx - bx) * (1 - t) + thv / (np.pi / 2) * 33.; v = by + (ty - by) * (1 - t)
            res.append(samp(u, v))
        wdd = ss(2.0, 1.2, np.abs(th))[:, None]; cf = res[1] * (1 - wdd) + res[0] * wdd
        w = ss(.0, .16, t)[:, None]   # alla base del dito sfuma nella proiezione del palmo
        col[m] = col[m] * (1 - w) + cf * w
    lo, hi = col[:, :3], col[:, 3]; lumv = lo @ np.array([.2126, .7152, .0722], np.float32)
    mod = np.clip(lumv / R['lum'], .5, 1.5) ** .3 * np.clip(hi, .5, 1.6) ** .95   # modulazione di luminosita': tono largo + vene/rughe del riferimento sopra la pelle procedurale
    return mod[:, None].astype(np.float32)


def raster(P, N, UV, main, idx):
    pos = np.zeros((S, S, 3), np.float32); nor = np.zeros((S, S, 3), np.float32); bone = np.full((S, S), -1, np.int16); cov = np.zeros((S, S), bool); vid = np.full((S, S), -1, np.int32)
    for t in idx:
        uv = UV[t] * S; x0, y0 = np.floor(uv.min(0)).astype(int) - 1, None
        mn = np.floor(uv.min(0)).astype(int) - 1; mx = np.ceil(uv.max(0)).astype(int) + 1; mn = np.clip(mn, 0, S - 1); mx = np.clip(mx, 0, S - 1)
        xs, ys = np.meshgrid(np.arange(mn[0], mx[0] + 1) + .5, np.arange(mn[1], mx[1] + 1) + .5)
        a, b, c = uv; d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-9: continue
        w0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / d; w1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / d; w2 = 1 - w0 - w1
        m = (w0 >= -.02) & (w1 >= -.02) & (w2 >= -.02)
        if not m.any(): continue
        W = np.stack([w0[m], w1[m], w2[m]], 1); iy, ix = ys[m].astype(int) - 0, xs[m].astype(int)
        iy = (ys[m] - .5).astype(int) + 0; ix = (xs[m] - .5).astype(int)
        pos[iy, ix] = W @ P[t]; nor[iy, ix] = W @ N[t]; vid[iy, ix] = t[W.argmax(1)]; cov[iy, ix] = True
    bone[cov] = main[vid[cov]]
    return pos, nor, bone, cov, vid

def main_(src, dst):
    j, binb = read_glb(src); at = j['meshes'][0]['primitives'][0]['attributes']
    P = accessor(j, binb, at['POSITION']); N = accessor(j, binb, at['NORMAL']); UV = accessor(j, binb, at['TEXCOORD_0']); JT = accessor(j, binb, at['JOINTS_0']); W = accessor(j, binb, at['WEIGHTS_0']); C = accessor(j, binb, at['COLOR_0']).copy()
    idx = accessor(j, binb, j['meshes'][0]['primitives'][0]['indices']).reshape(-1, 3).astype(int)
    mainb = JT[np.arange(len(JT)), W.argmax(1)].astype(int)
    iv = j['images'][1]; v = j['bufferViews'][iv['bufferView']]; base = Image.open(io.BytesIO(binb[v['byteOffset']:v['byteOffset'] + v['byteLength']])).convert('RGB')
    old = lin(np.asarray(base).astype(np.float32) / 255)
    pos, nor, bone, cov, vidmap = raster(P, N, UV, mainb, idx); print('texel coperti', cov.mean().round(3))
    lum = old @ np.array([.2126, .7152, .0722], np.float32)
    x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]
    new = old.copy()
    # --- velluto del vertex color: la palette scuriva tutto (~0.19-0.29). La porto a 1 e fisso la luminosita' nell'atlante, conservando le ombre relative della testa
    hv = mainb == 3; scale = np.where(hv, 255 / 91., 255 / np.maximum(C[:, :3].max(1), 1)).astype(np.float32)
    C2 = C.copy(); C2[:, :3] = np.clip(C[:, :3] * scale[:, None], 0, 255)
    vcmean = np.where(hv, 74 / 255., C[:, :3].mean(1) / 255).astype(np.float32)   # luminosita' vecchia del vertex color (per mantenere il livello di luce delle parti che non cambio)
    # texel -> vc vecchio medio per regione
    vid_old = None
    oldvc = np.zeros((S, S), np.float32)
    # approssimo: un valore per osso principale (le regioni sono quasi uniformi)
    for k in np.unique(bone[cov]):
        oldvc[bone == k] = (C[mainb == k, :3].mean() / 255) if k >= 0 else .2
    newvc = np.where(bone == 3, 1., 1.).astype(np.float32)
    keep = old * lin(oldvc)[..., None] / np.maximum(lin(np.where(bone == 3, 91 / 255., oldvc)), 1e-4)[..., None]
    # keep = colore finale vecchio (lineare) per i texel che non tocco, riespresso con vc=1 (testa: relativo al massimo)
    new = np.clip(keep, 0, 1)
    # --- pelle/cornetta pallide (lum alta): piu' pallide e invecchiate; stoffa scura: lino
    palelike = lum > .2; dark = lum <= .2
    big = ndi.gaussian_filter(rng.standard_normal((S, S)).astype(np.float32), 38); big /= big.std() + 1e-6
    mid = ndi.gaussian_filter(rng.standard_normal((S, S)).astype(np.float32), 9); mid /= mid.std() + 1e-6
    # pelle e cornetta: grigio-avorio sporco, macchie e ombreggiature
    skin_gain = np.clip(.62 + .12 * big + .06 * mid, .35, .9)
    tone = np.array([1.0, .93, .86], np.float32)   # leggermente calda, pallida (non arancio)
    skin = lin(srgb(np.clip(old, 0, 1)) * 0 + 0) + 0
    # colore finale desiderato per la pelle non facciale: parte dal vecchio atlante, desaturato verso il grigio-avorio
    g = (old @ np.array([.3, .59, .11], np.float32))[..., None]; ivory = (.55 * old + .45 * g) * tone
    # --- viso: proiezione frontale del riferimento, allineata su occhi (assi x/y) e bocca
    face = load('face-reference.jpg'); FH, FW = face.shape[:2]
    exm, ey = -.1305, 1.5277; sx, sy = .00038, .000355; px0, py0 = 432.5, 405.
    u = px0 + (x - exm) / sx; v = py0 + (ey - y) / sy
    fs = sample(face, np.clip(u, 0, FW - 1), np.clip(v, 0, FH - 1), wrap=False)
    dx = (x - exm) / .082; dy = (y - 1.488) / .1; r = np.hypot(dx, dy)
    wface = (1 - ss(.68, 1.0, r)) * ss(.02, .14, z) * ((bone == 3) | (bone == 13) | (bone == 15) | (bone == 2))
    wface *= ss(-.05, .35, nor[..., 2])
    # palpebre: niente occhio dipinto sulla palpebra, uso la pelle sotto l'occhio (occhiaia)
    lidm = ((bone == 13) | (bone == 15)).astype(np.float32); sl = sample(face, np.clip(u, 0, FW - 1), np.clip(v + 62, 0, FH - 1), wrap=False)
    fs = fs * (1 - lidm[..., None]) + sl * lidm[..., None]
    eyeband = np.exp(-(((y - ey) / .0075) ** 2)) * ss(.02, .09, np.abs(x - exm))   # fascia degli occhi dipinti: sostituita col tono dell'occhiaia
    fs = fs * (1 - .0 * eyeband[..., None])
    FACE_GAIN = .5
    facecol = fs * FACE_GAIN
    # rimozione delle linee scure vicino al bordo della cornetta: se il campione e' molto scuro in alto (ombra del cappuccio) lo schiarisco leggermente
    # --- composizione pelle/cornetta
    non_cloth = palelike & (bone != 12) & (bone != 14)
    stain = ss(.8, 1.7, big * .8 + mid * .5)[..., None]
    ivory = ivory * (1 - .6 * stain) * (1 - stain * np.array([0, .06, .18], np.float32))
    new[non_cloth] = (ivory * skin_gain[..., None])[non_cloth] * .5
    new = np.where((wface[..., None] > 0), new * (1 - wface[..., None]) + facecol * wface[..., None], new)
    # --- mani e polsi: pelle procedurale (vedi hand_skin)
    vside = np.where(np.isin(mainb, [4, 5] + list(range(16, 20))), -1., 1.).astype(np.float32); visf = np.isin(mainb, range(16, 24)).astype(np.float32)
    vfmin = np.zeros(len(P), np.float32); vfmax = np.ones(len(P), np.float32)
    for k in range(16, 24):
        mk = mainb == k
        if mk.any(): vfmin[mk] = P[mk, 1].min(); vfmax[mk] = P[mk, 1].max()
    skin_b = np.isin(mainb, [5, 7] + list(range(16, 24)))
    arm_skin = np.isin(mainb, [4, 6]) & (P[:, 1] < 1.05)
    hmask = skin_b[vidmap.clip(0)] & cov
    amask = arm_skin[vidmap.clip(0)] & cov & (lum > .2)
    hm = hmask | amask
    vv = vidmap[hm]
    new[hm] = hand_skin(pos[hm], nor[hm], vside[vv], vfmin[vv], vfmax[vv], visf[vv])
    fm = new[(bone == 3) & non_cloth & (wface > .5)].mean(0); print('pelle viso (lin)', fm.round(3))
    HANDS = ((-1, [5, 16, 17, 18, 19], 4), (1, [7, 20, 21, 22, 23], 6))
    HP = {o: hand_params(P, mainb, sb) for o, sb, _ in HANDS}
    for o, sb, arm in HANDS:
        sel = hm & np.isin(bone, sb + [arm])
        if sel.any():
            new[sel] = np.clip(new[sel] * hand_ref(pos[sel], nor[sel], bone[sel], o, HP[o], sb), 0, 1)
    # --- stoffa scura: lino triplanare (abito = linen-dress, velo/cappuccio = linen-veil)
    lA = load('linen-dress.jpg'); lB = load('linen-veil.jpg'); T = 1024
    TILE = .34
    ax = np.abs(nor); dom = ax.argmax(-1)
    def tri(img, off):
        uu = np.where(dom == 0, z, np.where(dom == 1, x, x)) / TILE * T + off; vv = np.where(dom == 0, y, np.where(dom == 1, z, y)) / TILE * T + off
        return sample(img, uu % T, vv % T)
    veil = (bone == 3) | (bone == 2)
    linen = np.where(veil[..., None], tri(lB, 211.), tri(lA, 0.))
    lmean = linen.mean((0, 1)); linen_n = linen / np.maximum(linen.mean(-1, keepdims=True).mean(), 1e-4)   # normalizzato attorno a 1 (conserva la varianza)
    red = (old[..., 0] - old[..., 1]) > .05   # sangue
    cloth = dark & (bone != 12) & (bone != 14) & ~red & cov
    dirt = ss(.0, 1., (.55 - y) / .55) * np.clip(.7 + .3 * big, 0, 1) * (~veil)   # orlo e piedi piu' sporchi
    wear = np.clip(1 + .22 * big + .1 * mid, .6, 1.5)
    base_dress = np.array([.0215, .0220, .0220], np.float32)   # grigio caldo molto scuro (lineare ~ sRGB 40,38,35)
    base_veil = np.array([.031, .031, .030], np.float32)       # velo piu' chiaro e grigio
    basec = np.where(veil[..., None], base_veil, base_dress)
    cloth_col = basec * linen_n * wear[..., None]
    cloth_col = cloth_col * (1 - dirt[..., None]) + np.array([.07, .047, .028], np.float32) * (.6 + .6 * (mid[..., None] * .5 + .5)) * dirt[..., None] * linen_n
    new[cloth] = cloth_col[cloth]
    # --- occhi: sclera spenta e iride scura (la mesh ha i globi; la dipintura segue la posizione 3D)
    for k, cx in ((12, -.16), (14, -.101)):
        m = (bone == k); rr = np.hypot(x - cx, (y - ey) * 1.0)
        sclera = np.array([.36, .33, .31], np.float32) * (1 - .45 * ss(.004, .0085, rr))[..., None]
        iris = np.array([.018, .011, .011], np.float32) * (.6 + .8 * ss(.0034, .0016, rr))[..., None]
        col = np.where((rr < .0064)[..., None], iris, sclera); col = np.where(((rr > .0052) & (rr < .0066))[..., None], col + np.array([.045, .003, .002], np.float32), col)
        new[m] = col[m]
    # --- isole di un solo texel (palette di vertice, occhi, dettagli): non vengono rasterizzate; le tratto per vertice, compensando il nuovo vertex color
    vr = np.clip((UV[:, 1] * S).astype(int), 0, S - 1); vc_ = np.clip((UV[:, 0] * S).astype(int), 0, S - 1)
    free = ~cov[vr, vc_]
    comp = lin(C[:, :3] / 255.) / np.maximum(lin(C2[:, :3] / 255.), 1e-4)
    vcol = np.clip(old[vr, vc_] * comp, 0, 1)
    hv_ = skin_b | (arm_skin & (lum[vr, vc_] > .2))
    mh = free & hv_
    if mh.any(): vcol[mh] = hand_skin(P[mh], N[mh], vside[mh], vfmin[mh], vfmax[mh], visf[mh])
    for o, sb, arm in HANDS:
        sel = mh & np.isin(mainb, sb + [arm])
        if sel.any():
            vcol[sel] = np.clip(vcol[sel] * hand_ref(P[sel], N[sel], mainb[sel], o, HP[o], sb), 0, 1)
    for k, cx in ((12, -.16), (14, -.101)):
        mk = free & (mainb == k)
        rr = np.hypot(P[:, 0] - cx, P[:, 1] - ey)
        scl = np.array([.36, .33, .31], np.float32) * (1 - .45 * ss(.004, .0085, rr))[:, None]
        ir = np.array([.018, .011, .011], np.float32) * (.6 + .8 * ss(.0034, .0016, rr))[:, None]
        cc = np.where((rr < .0064)[:, None], ir, scl); cc = np.where(((rr > .0052) & (rr < .0066))[:, None], cc + np.array([.045, .003, .002], np.float32), cc)
        vcol[mk] = cc[mk]
    # --- riempimento dei bordi delle isole (dilatazione) per evitare aloni con i mipmap
    out = new.copy(); filled = cov.copy()
    for _ in range(6):
        grown = ndi.binary_dilation(filled); ring = grown & ~filled
        if not ring.any(): break
        for c in range(3):
            num = ndi.uniform_filter(np.where(filled, out[..., c], 0), 3) * 9; den = ndi.uniform_filter(filled.astype(np.float32), 3) * 9
            out[..., c] = np.where(ring, num / np.maximum(den, 1e-6), out[..., c])
        filled = grown
    out = np.where(cov[..., None] | filled[..., None], out, old)
    out[vr[free], vc_[free]] = vcol[free]   # palette di vertice e occhi (isole da un texel)
    img = Image.fromarray((np.clip(srgb(np.clip(out, 0, 1)), 0, 1) * 255 + .5).astype(np.uint8))
    buf = io.BytesIO(); img.save(buf, 'JPEG', quality=88, optimize=True); atlas = buf.getvalue()
    # --- vertex color: neutro (la luminosita' ora e' nell'atlante); l'ombreggiatura relativa della testa resta
    cview = j['bufferViews'][j['accessors'][at['COLOR_0']]['bufferView']]
    a = j['accessors'][at['COLOR_0']]; o = cview.get('byteOffset', 0) + a.get('byteOffset', 0); stride = cview.get('byteStride') or 4
    ba = bytearray(binb)
    for i in range(len(C2)):
        ba[o + i * stride:o + i * stride + 4] = bytes(int(round(c)) for c in C2[i])
    binb = replace_images(j, bytes(ba), {1: atlas}); j['images'][1]['mimeType'] = 'image/jpeg'
    mat = j['materials'][0]; mat.setdefault('extras', {})['agneseRevision'] = 4
    j['extras']['agneseCharacter']['revision'] = 4; j['extras']['agneseCharacter']['notes'] = 'Rev 4: atlante ricotto (viso dal riferimento, lino 3D per abito/velo); mesh, rig, clip e 1 materiale invariati.'
    write_glb(dst, j, binb); print('scritto', dst, len(atlas) // 1024, 'KB atlante')

if __name__ == '__main__': main_(sys.argv[1], sys.argv[2])
