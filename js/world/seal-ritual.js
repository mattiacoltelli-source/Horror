// RITO DEL SIGILLO: logica pura (nessun three.js), separata da grafica e cinematica. Coordinate locali del sigillo: x destra, y alto, 0 al centro, 1 = mezza larghezza della texture.
// Il gesto da scoprire: la spirale al centro "avvita" verso l'interno. Si traccia con il dito un giro (quasi) completo in senso ORARIO sui due anelli del sigillo (i medaglioni, poi le rune attorno al pentagramma),
// partendo dall'esterno; ogni anello si accende mentre lo si percorre. Quando i due anelli sono accesi, si tiene il dito sull'occhio al centro finche' pulsa. Nel senso sbagliato
// l'anello si spegne, e se si lascia a meta' l'arco si ritira lentamente: muovere il dito a caso non completa mai il rito.
export const SEAL_RINGS = [{ r0: .52, r1: .74 }, { r0: .295, r1: .45 }];   // anello dei medaglioni, anello di rune attorno al pentagramma
export const SEAL_CORE = .27;                                              // l'occhio al centro del pentagramma
export const SEAL_OPTS = { need: 4.9, tolerance: .025, coreHold: 1.4, maxStep: .5, maxRadial: .14, decayDelay: 1.2, decay: .14, coreDecay: .5 };

const TAU = Math.PI * 2;
const wrap = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };

export function createSealRitual(options = {}) {
  const O = { ...SEAL_OPTS, ...options };
  const R = {
    rings: SEAL_RINGS.map(() => ({ swept: 0, done: false, a0: 0 })), core: 0, done: false,
    last: null, idle: 0, touching: false, inCore: false, listeners: [],
  };
  const emit = (type, detail) => { for (const f of R.listeners) f(type, detail); };
  R.on = (f) => { R.listeners.push(f); return () => { R.listeners = R.listeners.filter((g) => g !== f); }; };
  R.current = () => { const i = R.rings.findIndex((r) => !r.done); return i < 0 ? SEAL_RINGS.length : i; };   // 3 = fase del nucleo
  const band = (r) => SEAL_RINGS.findIndex((b) => r >= b.r0 - O.tolerance && r < b.r1 + O.tolerance);
  R.polar = (x, y) => ({ r: Math.hypot(x, y), a: Math.atan2(y, x) });
  // un punto del tracciato (anche piu' volte per frame: eventi coalesced)
  R.feed = (x, y) => {
    if (R.done) return;
    const p = R.polar(x, y), k = R.current();
    R.touching = true; R.idle = 0; R.inCore = p.r < SEAL_CORE + O.tolerance;
    const b = band(p.r), prev = R.last;
    R.last = { ...p, b };
    if (k >= SEAL_RINGS.length || b !== k) return;
    if (!prev || prev.b !== k) { if (R.rings[k].swept <= .0001) R.rings[k].a0 = p.a; return; }
    const d = wrap(p.a - prev.a);
    if (Math.abs(d) > O.maxStep || Math.abs(p.r - prev.r) > O.maxRadial) return;   // un tratto continuo: i salti non contano
    const ring = R.rings[k], cw = -d;   // orario = angolo decrescente (y verso l'alto)
    if (ring.swept <= .0001 && cw > 0) ring.a0 = prev.a;
    ring.swept = Math.max(0, Math.min(O.need + .4, ring.swept + (cw > 0 ? cw : cw * 1.5)));
    if (ring.swept >= O.need && !ring.done) { ring.done = true; R.last = null; emit('ring', { index: k, rings: R.rings.filter((r) => r.done).length }); }
  };
  R.release = () => { R.touching = false; R.last = null; R.inCore = false; };
  R.update = (dt) => {
    if (R.done) return;
    const k = R.current();
    if (k >= SEAL_RINGS.length) {
      const before = R.core;
      R.core = Math.max(0, Math.min(1, R.core + (R.touching && R.inCore ? dt / O.coreHold : -dt * O.coreDecay)));
      if (R.core > before && before === 0) emit('core', { start: true });
      if (R.core >= 1) { R.done = true; emit('complete', { time: Date.now() }); }
      return;
    }
    if (!R.touching) R.idle += dt; else R.idle = 0;
    if (R.idle > O.decayDelay) { const ring = R.rings[k]; ring.swept = Math.max(0, ring.swept - O.decay * dt * (1 + ring.swept)); }
  };
  // progresso complessivo 0..1 (anelli + nucleo), per luce e suoni
  R.progress = () => {
    let p = 0; for (const r of R.rings) p += Math.min(1, r.swept / O.need) / (SEAL_RINGS.length + 1);
    return Math.min(1, p + R.core / (SEAL_RINGS.length + 1));
  };
  R.reset = () => { for (const r of R.rings) { r.swept = 0; r.done = false; r.a0 = 0; } R.core = 0; R.done = false; R.last = null; R.idle = 0; R.touching = false; };
  R.forceComplete = () => { for (const r of R.rings) { r.swept = O.need; r.done = true; } R.core = 1; R.done = true; };
  R.options = O;
  return R;
}
