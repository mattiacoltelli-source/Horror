#!/usr/bin/env python3
"""Atlante del fumo v2 (prova nel Creature Lab): js/events/smoke-atlas-v2.webp, stesso formato dell'atlante attuale.
6 tessere 512x512 (3 x 2): massa densa, vortice, ciuffi, turbolento, velo, filamenti.
Canali: R = densita', G = filamenti sottili, B = ombreggiatura (0.45 = neutro).
Rumore: somma periodica di coseni/seni su griglia deformata (idea generale dei campi "a griglia deformata", scritta qui da zero),
filamenti = creste sottili di un secondo campo, luce = gradiente della densita' (luce dall'alto a sinistra) e oscuramento nelle zone dense.
Solo numpy + Pillow, deterministico."""
import numpy as np
from PIL import Image
S = 512
M3 = np.array([[0.33338, 0.56034, -0.71817], [-0.87887, 0.32651, -0.15323], [0.15162, 0.69596, 0.61339]]) * 1.93

def prot(p, octaves=5, disp=.1):
    """campo ridge-like: valori <= 0, le creste sono le linee sottili"""
    d = np.zeros(p.shape[:-1]); z = 1.0; trk = 1.0
    for _ in range(octaves):
        p = p + np.sin(p[..., [2, 0, 1]] * .75 * trk) * disp
        d -= np.abs((np.cos(p) * np.sin(p[..., [1, 2, 0]])).sum(-1)) * z
        z *= .57; trk *= 1.4; p = p @ M3.T
    return d

def sgn(p, octaves=4, disp=.12):
    """campo con segno: il suo insieme di zeri sono curve sottili e continue (i filamenti)"""
    d = np.zeros(p.shape[:-1]); z = 1.0; trk = 1.0
    for _ in range(octaves):
        p = p + np.sin(p[..., [2, 0, 1]] * .75 * trk) * disp
        d += (np.cos(p) * np.sin(p[..., [1, 2, 0]])).sum(-1) * z
        z *= .6; trk *= 1.5; p = p @ M3.T
    return d

def blur(a, s):
    f = np.fft.fftfreq(a.shape[0])[:, None] ** 2 + np.fft.fftfreq(a.shape[1])[None, :] ** 2
    return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * np.pi ** 2 * s * s * f)))

def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def tile(kind, seed):
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:S, 0:S].astype(float); u = (x + .5) / S * 2 - 1; v = (y + .5) / S * 2 - 1
    off = rng.uniform(0, 40, 3)
    freq, dispamp = 1.6, .10
    uu, vv = u.copy(), v.copy()
    if kind == 1:            # vortice: l'angolo cresce verso il centro
        r = np.hypot(u, v) + 1e-6; a = np.arctan2(v, u) + 2.6 / (r + .35)
        uu, vv = r * np.cos(a), r * np.sin(a); freq = 1.9
    if kind == 3:            # turbolento: spostamenti ampi
        dispamp, freq = .22, 2.2
    if kind == 5:            # filamenti: stirati lungo un asse
        ang = rng.uniform(0, np.pi); c, s = np.cos(ang), np.sin(ang); uu, vv = c * u + s * v, (-s * u + c * v) * 3.2; freq = 1.3
    P = np.stack([uu * freq + off[0], vv * freq + off[1], np.full_like(u, off[2])], -1)
    def norm(n):                                           # 0..1 per tessera (percentili): ogni tessera ha sempre la stessa quantita' di materia
        lo, hi = np.percentile(n, [4, 96]); return np.clip((n - lo) / (hi - lo), 0, 1)
    n1 = norm(prot(P, 5, dispamp))
    n3 = norm(prot(P * 3.7 + 5.1, 4, dispamp * 1.4))        # dettaglio fine
    s2 = sgn(P * 2.3 + 11.3); s2 = s2 / (np.percentile(np.abs(s2), 60) + 1e-6)
    # inviluppo (forma complessiva), deformato dal rumore cosi' i bordi non sono mai ovali puliti
    warp = (n1 - .5) * .45
    if kind == 2:            # ciuffi: piu' macchie piccole
        env = np.zeros_like(u)
        for _ in range(6):
            cx, cy, rr = rng.uniform(-.5, .5), rng.uniform(-.55, .45), rng.uniform(.16, .3)
            env = np.maximum(env, np.exp(-((u - cx + warp) ** 2 + (v - cy - warp) ** 2) / (rr * rr)))
    elif kind == 4:          # velo: largo e basso
        env = np.exp(-(((u + warp) / .8) ** 2 + ((v - warp) / .38) ** 2))
    elif kind == 5:
        env = np.exp(-(((uu + warp) / .85) ** 2 + ((vv / 3.2 - warp) / .5) ** 2) * .9)
    else:
        rr = {0: .62, 1: .66, 3: .7}[kind]
        env = np.exp(-(((u + warp) ** 2 + (v - warp * .7) ** 2) / (rr * rr)) ** 1.35)
    edge = 1 - sstep(.84, .98, np.maximum(np.abs(u), np.abs(v)))      # mai fumo sul bordo della tessera
    body = sstep(.12, .7, n1)                                       # zone cave / piene
    D = np.clip(env * (.18 + 1.1 * (.62 * body + .38 * sstep(.2, .8, n3))) * edge, 0, 1)
    D = sstep(.02, .72, D) * (1.0 if kind != 4 else .62)
    # filamenti: creste sottili del secondo campo, soprattutto dove la densita' si assottiglia
    ridge = np.exp(-(s2 / .16) ** 2)
    G = np.clip(ridge * (.45 + 1.6 * D * (1 - D) * 2.0) * sstep(.04, .25, D), 0, 1)
    G = G * (.62 if kind != 5 else .8)
    # luce: gradiente della densita' sfocata, luce da alto-sinistra; zone dense piu' scure al centro
    Db = blur(D, 2.2); gy, gx = np.gradient(Db)
    lit = -(gx * -.62 + gy * -.78) * 38.0
    B = .45 + np.clip(lit, -.45, .45) * sstep(.02, .3, D) - .22 * sstep(.45, 1.0, blur(D, 6.0)) + .22 * (n1 - .5) * sstep(.05, .4, D)
    B = np.where(D > .008, B, .45); B = np.clip(B, 0, 1)
    return np.stack([D, G, B], -1)

def main():
    atlas = np.zeros((S * 2, S * 3, 3))
    for k in range(6):
        atlas[(k // 3) * S:(k // 3 + 1) * S, (k % 3) * S:(k % 3 + 1) * S] = tile(k, 7000 + k * 31)
    img = Image.fromarray((np.clip(atlas, 0, 1) * 255 + .5).astype(np.uint8), 'RGB')
    img.save('js/events/smoke-atlas-v2.webp', quality=88, method=6)
    print('ok', img.size)

if __name__ == '__main__': main()
