// COMBATTIMENTO NELLA SALA — le regole, senza grafica: gli otto colpi, il riconoscimento dello swipe e la schivata.
// Coordinate locali: x a destra di chi guarda, y in su. 'safe' = verso in cui ci si salva (+1 destra, -1 sinistra).

export const LIVES = 3, CHECKPOINT = 4;   // finite le vite si riparte dall'inizio o dal quinto colpo
// warn: secondi dal preavviso all'impatto; window: durata utile della schivata; at: ritardo del colpo successivo nello stesso passo
export const PATTERN = [
  { warn: 1.8, window: .90, items: [{ type: 'core', safe: 1 }] },
  { warn: 1.6, window: .90, items: [{ type: 'core', safe: -1 }] },
  { warn: 1.6, window: .82, items: [{ type: 'blade' }] },
  { warn: 1.6, window: .82, items: [{ type: 'wave' }] },
  { warn: 1.45, window: .72, items: [{ type: 'fracture', safe: 1 }] },
  { warn: 1.35, window: .66, items: [{ type: 'blade' }, { type: 'wave', at: 1.05 }] },
  { warn: 1.35, window: .62, items: [{ type: 'hand', safe: -1 }] },
  { warn: 1.35, window: .60, items: [{ type: 'fracture', safe: -1 }, { type: 'wave', at: 1.1 }, { type: 'hand', safe: 1, at: 2.2 }] },
];
export const needed = (it) => (it.type === 'blade' ? 'up' : it.type === 'wave' ? 'down' : it.safe > 0 ? 'right' : 'left');

export const DODGE = { rise: .15, fall: .28, side: 1.3, up: .85, down: .75 };
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v) => Math.max(0, Math.min(1, v)), ss = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };

export function createDodge() {
  const D = { dir: null, t: 0, hold: .6, x: 0, y: 0, fx: 0, fy: 0 };
  // una nuova schivata puo' correggere la precedente, ma non nello stesso istante e non ripetendo lo stesso verso
  D.start = (dir, window = .75) => {
    if (D.dir && (D.t < .1 || (D.dir === dir && D.t < DODGE.rise + D.hold))) return false;
    D.dir = dir; D.t = 0; D.hold = Math.max(.2, window - DODGE.rise); D.fx = D.x; D.fy = D.y; return true;
  };
  D.step = (dt) => {
    if (!D.dir) return;
    D.t += dt;
    const tx = D.dir === 'left' ? -DODGE.side : D.dir === 'right' ? DODGE.side : 0, ty = D.dir === 'up' ? DODGE.up : D.dir === 'down' ? -DODGE.down : 0;
    if (D.t < DODGE.rise) { const k = 1 - (1 - D.t / DODGE.rise) ** 3; D.x = lerp(D.fx, tx, k); D.y = lerp(D.fy, ty, k); return; }
    const h = clamp((D.t - DODGE.rise) / D.hold), arc = D.dir === 'up' ? 1 - .22 * h * h : 1;   // il salto ricade un poco, non levita
    const k = ss((D.t - DODGE.rise - D.hold) / DODGE.fall);
    D.x = tx * (1 - k); D.y = ty * arc * (1 - k);
    if (k >= 1) { D.dir = null; D.x = D.y = 0; }
  };
  D.evades = (need) => (need === 'left' ? D.x < -DODGE.side * .55 : need === 'right' ? D.x > DODGE.side * .55 : need === 'up' ? D.y > DODGE.up * .5 : D.y < -DODGE.down * .5);
  D.reset = () => { D.dir = null; D.t = D.x = D.y = 0; };
  return D;
}

// verso di uno swipe: null finche' non supera la soglia o se e' in diagonale
export function swipeDir(dx, dy, min) {
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (Math.max(ax, ay) < min) return null;
  if (ax >= ay * 1.2) return dx > 0 ? 'right' : 'left';
  if (ay >= ax * 1.2) return dy < 0 ? 'up' : 'down';
  return null;
}

// un solo dito alla volta, un solo comando per tocco; un tocco fermo non fa nulla. Tastiera per le prove da computer.
export function createSwipe(onSwipe, { enabled = () => true, target = document } = {}) {
  let P = null;
  const min = () => Math.max(30, Math.min(60, Math.min(innerWidth, innerHeight) * .085));
  const down = (e) => { if (P || !enabled() || e.target?.closest?.('button,a,input,summary')) return; P = { id: e.pointerId, x: e.clientX, y: e.clientY, used: false }; };
  const move = (e) => {
    if (!P || e.pointerId !== P.id) return;
    e.preventDefault?.();
    if (P.used || !enabled()) return;
    const dir = swipeDir(e.clientX - P.x, e.clientY - P.y, min());
    if (dir) { P.used = true; onSwipe(dir); }
  };
  const up = (e) => { if (P && e.pointerId === P.id) P = null; };
  const key = (e) => {
    const dir = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' }[e.code];
    if (!dir || e.repeat || !enabled()) return;
    e.preventDefault(); onSwipe(dir);
  };
  target.addEventListener('pointerdown', down, true); target.addEventListener('pointermove', move, { capture: true, passive: false });
  target.addEventListener('pointerup', up, true); target.addEventListener('pointercancel', up, true); addEventListener('keydown', key, true);
  return { reset() { P = null; }, dispose() {
    target.removeEventListener('pointerdown', down, true); target.removeEventListener('pointermove', move, true);
    target.removeEventListener('pointerup', up, true); target.removeEventListener('pointercancel', up, true); removeEventListener('keydown', key, true);
  } };
}
