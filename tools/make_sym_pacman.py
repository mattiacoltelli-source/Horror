# Genera assets/tex/sym_pacman.png: il Pac-Man (cerchio con la bocca aperta verso sinistra, cioe' verso la sala) dipinto a pennello con sangue secco,
# seguito da tre gocce. Stile e colori come sym_house.png / wr_sigil.png. Usato solo nel tunnel della versione Alice.
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 1000, 640
rnd = random.Random(7)
np.random.seed(7)
mask = Image.new('L', (W, H), 0)
d = ImageDraw.Draw(mask)

def blob(x, y, r, a=255):
    d.ellipse((x - r, y - r * (0.85 + rnd.random() * .3), x + r, y + r * (0.85 + rnd.random() * .3)), fill=a)

def stroke(pts, w0, w1):
    # pennellata: una serie fitta di macchie lungo il tracciato, larghezza che cala (pennello che si scarica)
    n = len(pts)
    for i, (x, y) in enumerate(pts):
        t = i / max(1, n - 1)
        w = w0 + (w1 - w0) * t
        blob(x + rnd.uniform(-1.5, 1.5), y + rnd.uniform(-1.5, 1.5), w * (0.8 + 0.35 * rnd.random()))

cx, cy, R = 640, 330, 215
half = math.radians(40)   # mezza apertura della bocca
# arco superiore: dalla bocca (angolo 180-40) in senso orario fino alla bocca inferiore; il cerchio e' aperto verso sinistra (angolo 180 gradi)
def arc(a0, a1, steps=260, jit=5):
    out = []
    for i in range(steps + 1):
        a = a0 + (a1 - a0) * i / steps
        r = R + math.sin(a * 3.1 + 1.2) * 4 + rnd.uniform(-jit, jit) * .35
        out.append((cx + r * math.cos(a), cy - r * math.sin(a)))
    return out
a_up, a_dn = math.pi - half, math.pi + half
# due pennellate: la prima parte dalla bocca di sopra e gira in senso orario fino a meta', la seconda dalla bocca di sotto e arriva in senso antiorario (si sovrappongono un po')
stroke(arc(a_up, -1.25, 230), 18, 12)
stroke(arc(a_dn, 2 * math.pi - 1.25, 120), 17, 12)
# le due labbra: dalla bocca al centro
mx, my = cx - 8, cy
for sgn in (1, -1):
    ex, ey = cx + R * math.cos(math.pi - sgn * half), cy - R * math.sin(math.pi - sgn * half) * 1
    ey = cy - sgn * R * math.sin(half)
    ex = cx - R * math.cos(half)
    pts = [(ex + (mx - ex) * t + math.sin(t * 9) * 2, ey + (my - ey) * t + math.sin(t * 7 + sgn) * 2) for t in np.linspace(0, 1, 120)]
    stroke(pts, 15, 9)
# tre gocce davanti alla bocca, sempre piu' piccole e sbilenche
for i, (x, y, r) in enumerate([(300, 330, 30), (190, 338, 21), (100, 326, 13)]):
    for _ in range(16):
        blob(x + rnd.uniform(-r * .45, r * .45), y + rnd.uniform(-r * .45, r * .45), r * rnd.uniform(.5, 1))
# colature: dal bordo inferiore e dalle gocce
for _ in range(7):
    a = rnd.uniform(math.pi * 1.15, math.pi * 1.95)
    x0, y0 = cx + R * math.cos(a), cy - R * math.sin(a)
    L = rnd.uniform(30, 120); w = rnd.uniform(3, 6)
    for t in np.linspace(0, 1, 40):
        blob(x0 + math.sin(t * 5 + a) * 1.5, y0 + L * t, w * (1 - .5 * t))
    blob(x0, y0 + L, w * 1.5)
for _ in range(70):
    a0 = rnd.uniform(0, 6.283); r0 = rnd.choice([R + 15, R + 28, 60]) + rnd.uniform(0, 40); bx = rnd.choice([cx, 190]); by = cy
    blob(bx + r0 * math.cos(a0) * (1 if bx == cx else 1.6), by - r0 * math.sin(a0) * .8, rnd.uniform(1.2, 3.4))
m = mask.filter(ImageFilter.GaussianBlur(1.6))
a = np.asarray(m, dtype=np.float32) / 255.0
# usura: pennello asciutto (venature orizzontali e puntinatura), alone di sbavatura
noise = np.asarray(Image.fromarray((np.random.rand(H, W) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.2)), dtype=np.float32) / 255.0
noise = (noise - noise.min()) / (noise.max() - noise.min())
fib = np.asarray(Image.fromarray((np.random.rand(H, W // 14) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.0)), dtype=np.float32) / 255.0
dry = np.clip((noise * .45 + fib * .55 - .3) * 3.6, 0, 1)
edge = np.clip(1 - a, 0, 1)
alpha = np.clip(a * (.25 + .75 * dry) * 1.25, 0, 1)
alpha = np.where(a > .97, np.maximum(alpha, .6 + .35 * dry), alpha)
col = np.zeros((H, W, 4), dtype=np.float32)
tone = .78 + .45 * noise
col[..., 0] = np.clip(104 * tone, 0, 255); col[..., 1] = np.clip(11 * tone, 0, 255); col[..., 2] = np.clip(15 * tone, 0, 255)
col[..., 3] = alpha * 255
Image.fromarray(col.astype(np.uint8), 'RGBA').save('assets/tex/sym_pacman.png', optimize=True)
print('ok', W / H)
