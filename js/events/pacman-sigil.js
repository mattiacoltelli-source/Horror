// SIGILLO DEL PAC-MAN (sala della folla, solo versione Alice): per far uscire il mostro bisogna disegnarlo con il dito, un cerchio con uno spicchio in meno.
// Appena le figure sono arrivate tutte compare subito il tracciato di luce (nessuna attesa, nessun testo): una scintilla percorre la figura nel verso giusto, il dito ricalca la linea.
// Il tratto disegnato si accende e dal dito nascono onde come sasso nell'acqua: la scena dietro si piega e si illumina davvero (js/ui/screen-ripples.js, stesso modello del sigillo della cappella, ma piu' leggero). A disegno finito tutta la figura
// si accende, un'onda parte dal centro e attraversa lo schermo; poi il Pac-Man comincia a formarsi (hall-pacman.js).
// Regola geometrica pura (nessuna intelligenza artificiale): il disegno vale se il dito ripassa abbastanza della linea guida; i tratti fuori linea non contano, e scarabocchiare a tappeto azzera tutto.
// Un solo canvas 2D sovrapposto, attivo solo durante il disegno (nessun costo nel resto del gioco).
import { rippleBus } from '../ui/ripple-bus.js';
const TAU = Math.PI * 2;
export const SIGIL = { mouth: .62, cover: .93, tolMin: 22, tolK: .2, samples: 150, stray: 2.4, assist: 75, rise: 4.5, speed: .36 };   // mouth = mezza apertura (rad); assist = secondi dopo i quali il disegno si completa da solo (nessuno resta bloccato)

// il tracciato: apice -> labbro alto -> arco in senso antiorario (sullo schermo) attorno a tutto il cerchio -> labbro basso -> apice. Coordinate schermo (y verso il basso), bocca a destra.
export function sigilPath(cx, cy, R, n = SIGIL.samples, mouth = SIGIL.mouth, rot = 0) {
  const arc = R * (TAU - 2 * mouth), lip = R, total = 2 * lip + arc, pts = [];
  const at = (d) => {
    if (d <= lip) { const k = d / lip; return { x: cx + Math.cos(-mouth) * R * k, y: cy + Math.sin(-mouth) * R * k }; }
    if (d <= lip + arc) { const a = -mouth - (d - lip) / R; return { x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R }; }
    const k = 1 - (d - lip - arc) / lip; return { x: cx + Math.cos(mouth) * R * k, y: cy + Math.sin(mouth) * R * k };
  };
  const cr = Math.cos(rot), sr = Math.sin(rot);
  for (let i = 0; i < n; i++) { const p = at(total * i / (n - 1)); pts.push(rot ? { x: cx + (p.x - cx) * cr - (p.y - cy) * sr, y: cy + (p.x - cx) * sr + (p.y - cy) * cr } : p); }
  return { pts, length: total };
}

// stato del disegno: quali punti della guida sono stati ripassati. Muovere il dito = serie di segmenti, sottocampionati cosi' un dito veloce non salta nulla.
export function createSigilTracker(opts = {}) {
  const O = { ...SIGIL, ...opts };
  const T = { path: null, length: 1, tol: 24, covered: null, count: 0, stray: 0, last: null, done: false, resets: 0, bright: null };
  T.setPath = (p, tol) => { const keep = T.covered; T.path = p.pts; T.length = p.length; T.tol = tol; if (!keep || keep.length !== p.pts.length) { T.covered = new Uint8Array(p.pts.length); T.bright = new Float32Array(p.pts.length); T.count = 0; } };
  const hit = (x, y) => {
    const P = T.path, tol2 = T.tol * T.tol; let near = 1e12;
    for (let i = 0; i < P.length; i++) { const d = (P[i].x - x) ** 2 + (P[i].y - y) ** 2; if (d < near) near = d; if (d <= tol2 && !T.covered[i]) { T.covered[i] = 1; T.count++; } }
    return near <= (T.tol * 1.9) ** 2;
  };
  T.down = (x, y) => { T.last = { x, y }; hit(x, y); };
  T.move = (x, y) => {
    if (T.done || !T.path) return; const l = T.last; if (!l) { T.down(x, y); return; }
    const dx = x - l.x, dy = y - l.y, d = Math.hypot(dx, dy), steps = Math.max(1, Math.ceil(d / (T.tol * .5)));
    for (let s = 1; s <= steps; s++) { const px = l.x + dx * s / steps, py = l.y + dy * s / steps; if (!hit(px, py)) T.stray += d / steps; }
    T.last = { x, y };
    if (T.stray > O.stray * T.length) { T.covered.fill(0); T.count = 0; T.stray = 0; T.resets++; }   // scarabocchio: si ricomincia
    if (T.count >= O.cover * T.path.length) T.done = true;
  };
  T.up = () => { T.last = null; };
  T.progress = () => (T.path ? Math.min(1, T.count / (O.cover * T.path.length)) : 0);
  T.fill = (n = T.path.length) => { let k = 0; for (let i = 0; i < T.path.length && k < n; i++) if (!T.covered[i]) { T.covered[i] = 1; T.count++; k++; } if (T.count >= O.cover * T.path.length) T.done = true; };
  T.reset = () => { if (T.covered) { T.covered.fill(0); T.bright.fill(0); } T.count = 0; T.stray = 0; T.last = null; T.done = false; };
  return T;
}

// smoke: si disegna con il fumo (eclissi, versione Alice) invece che con la luce; S.place() puo' dire dove sta la figura sullo schermo { cx, cy, R, rot }
export function createPacmanSigil({ audio, onChange, smoke = false } = {}) {
  const S = { active: false, done: false, t: 0, tr: createSigilTracker(), cv: null, ctx: null, w: 0, h: 0, dpr: 1, cx: 0, cy: 0, R: 100, ripples: [], flare: -1, finishCb: null, pid: null, pos: null, assisted: false, fillRate: 0, idle: 0, sparks: [], motes: [], touched: false };
  const ASH = [214, 202, 182], EMB = [255, 104, 52], WARM = [255, 214, 168], rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`, ss = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function layout() {
    const w = innerWidth, h = innerHeight; S.w = w; S.h = h; S.dpr = Math.min(devicePixelRatio || 1, 2);
    const cv = S.cv; cv.width = Math.round(w * S.dpr); cv.height = Math.round(h * S.dpr);
    S.R = Math.max(70, Math.min(w * .33, h * .3)); S.cx = w * .5 - S.R * .12; S.cy = h * .46;   // il baricentro e' spostato: la bocca a destra occupa meno spazio
    const at = S.place?.(w, h); if (at) { S.R = Math.max(70, Math.min(at.R, w * .42, h * .3)); S.cx = at.cx; S.cy = at.cy; }
    const p = sigilPath(S.cx, S.cy, S.R, SIGIL.samples, SIGIL.mouth, at?.rot || 0); S.tr.setPath(p, Math.max(SIGIL.tolMin, S.R * SIGIL.tolK)); S.len = p.length;
    const q = p.pts; S.nx = new Float32Array(q.length); S.ny = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) { const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; S.nx[i] = -(b.y - a.y) / l; S.ny[i] = (b.x - a.x) / l; }
  }
  function make() {
    if (S.cv) return;
    const cv = document.createElement('canvas'); cv.id = 'pacman-sigil'; cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:6;touch-action:none;pointer-events:none;opacity:0;-webkit-tap-highlight-color:transparent;user-select:none';
    document.body.appendChild(cv); S.cv = cv; S.ctx = cv.getContext('2d');
    const stop = (e) => { e.stopPropagation(); e.preventDefault(); };
    const xy = (e) => ({ x: e.clientX, y: e.clientY });
    cv.addEventListener('pointerdown', (e) => { stop(e); if (!S.active || S.done || S.pid !== null) return; S.pid = e.pointerId; try { cv.setPointerCapture(e.pointerId); } catch (_) { /* ok */ } const p = xy(e); S.tr.down(p.x, p.y); S.pos = p; S.last = { ...p, t: S.t }; S.touched = true; S.idle = 0; ripple(p.x, p.y, 1); spark(p.x, p.y, 5); }, { passive: false });
    cv.addEventListener('pointermove', (e) => {
      stop(e); if (!S.active || S.done || e.pointerId !== S.pid) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null; S.idle = 0;
      for (const ev of (evs && evs.length ? evs : [e])) {
        const p = xy(ev); S.tr.move(p.x, p.y); S.pos = p; const l = S.last;
        if (!l || Math.hypot(p.x - l.x, p.y - l.y) > 30 || S.t - l.t > .16) { ripple(p.x, p.y, .62); S.last = { ...p, t: S.t }; }
        if (Math.random() < .35) spark(p.x, p.y, 1);
        if (smoke && (!S.lastPuff || Math.hypot(p.x - S.lastPuff.x, p.y - S.lastPuff.y) > 13)) { puff(p.x, p.y, .8); S.lastPuff = p; if (S.tr.count - buzzed >= 7) { buzzed = S.tr.count; buzz(9); } }
      }
      if (S.tr.done) complete(false); onChange?.(S);
    }, { passive: false });
    const up = (e) => { stop(e); if (e.pointerId !== S.pid) return; S.pid = null; S.pos = null; S.tr.up(); };
    cv.addEventListener('pointerup', up, { passive: false }); cv.addEventListener('pointercancel', up, { passive: false });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'click']) cv.addEventListener(ev, (e) => { e.stopPropagation(); }, { passive: true });
    addEventListener('resize', () => { if (S.active) layout(); });
  }
  // un sasso nell'acqua: se la scheda puo' si deforma davvero la scena (passaggio a schermo intero), altrimenti anelli 2D
  function ripple(x, y, k = 1, big = false) {
    if (smoke) return;
    if (rippleBus.available) { rippleBus.add(x / S.w, 1 - y / S.h, { amp: k, big, t0: rippleBus.now }); return; }
    const R = S.ripples; if (R.length > 26) R.shift(); R.push({ x, y, t: S.t, k, big });
  }
  // faville: puntini di luce che salgono e si spengono
  function spark(x, y, n = 1, big = false) {
    if (smoke) return;
    for (let i = 0; i < n; i++) { if (S.sparks.length > 90) S.sparks.shift(); const a = Math.random() * TAU, v = (big ? 60 : 22) * (.4 + Math.random()); S.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 14, t: 0, life: .7 + Math.random() * (big ? 1.1 : .6), r: .8 + Math.random() * (big ? 2.2 : 1.4), warm: Math.random() < .4 }); }
  }
  function complete(assisted) {
    if (S.done) return; S.done = true; S.assisted = assisted; S.flare = 0; S.pid = null; S.pos = null; S.cv.style.pointerEvents = 'none';
    if (smoke) { const P = S.tr.path; for (let i = 0; i < P.length; i += 3) puff(P[i].x, P[i].y, 1.5); buzz([30, 50, 70]); }
    for (let i = 0; i < 3 && !smoke; i++) { if (rippleBus.available) rippleBus.add(S.cx / S.w, 1 - S.cy / S.h, { amp: 1.5, big: true, t0: rippleBus.now + i * .23 }); else S.ripples.push({ x: S.cx, y: S.cy, t: S.t + i * .23, k: 1.5, big: true }); }
    const P = S.tr.path; for (let i = 0; i < P.length; i += 2) spark(P[i].x, P[i].y, 1, true);
    audio?.swell?.(1.8, .5); audio?.heartbeat?.(.7);
  }

  // ---- il fumo: batuffoli disegnati una volta sola e poi ristampati (costo basso anche sul telefono)
  let inks = null, puffs = [], buzzed = 0;
  const buzz = (v) => { try { navigator.vibrate?.(v); } catch (_) { /* non tutti i telefoni */ } };
  const sprite = (rgb, a) => { const cv = document.createElement('canvas'); cv.width = cv.height = 96; const g = cv.getContext('2d'); let sd = 977; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 22; i++) { const an = r() * TAU, d = Math.sqrt(r()) * 26, x = 48 + Math.cos(an) * d, y = 48 + Math.sin(an) * d * .85, s = 9 + r() * 14, gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, `rgba(${rgb},${a * (.5 + r() * .5)})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(x - s, y - s, s * 2, s * 2); }
    return cv; };
  const stamp = (img, x, y, s, rot, a) => { if (a <= .01) return; const c = S.ctx; c.save(); c.translate(x, y); c.rotate(rot); c.globalAlpha = Math.min(1, a); c.drawImage(img, -s / 2, -s / 2, s, s); c.restore(); };
  function puff(x, y, k = 1) { if (puffs.length > 110) puffs.shift(); puffs.push({ x: x + (Math.random() - .5) * 8, y: y + (Math.random() - .5) * 8, vx: (Math.random() - .5) * 16, vy: -8 - Math.random() * 22 * k, t: 0, life: 1 + Math.random() * .9 * k, s: (26 + Math.random() * 22) * k, rot: Math.random() * TAU, w: (Math.random() - .5) * 1.4 }); }
  function drawSmoke(dt) {
    const c = S.ctx, T = S.tr, P = T.path; if (!c || !P) return;
    inks ??= { dark: sprite('3,3,7', .75), pale: sprite('150,152,182', .42) };
    c.setTransform(S.dpr, 0, 0, S.dpr, 0, 0); c.clearRect(0, 0, S.w, S.h); c.globalCompositeOperation = 'source-over';
    const t = S.t, fade = ss(t / 1.2), out = S.flare >= 0 ? 1 - ss(S.flare / .7) : 1, k = S.R / 115;
    const wob = (i, amp) => [Math.sin(t * 1.3 + i * .37) * amp + Math.sin(t * .7 + i * .11) * amp, Math.cos(t * 1.1 + i * .29) * amp - Math.max(0, Math.sin(t * .9 + i * .53)) * amp];
    // la traccia da seguire: volute chiare e rade
    for (let i = 0; i < P.length; i += 4) { const [dx, dy] = wob(i, 3), b = T.bright[i]; stamp(inks.pale, P[i].x + dx, P[i].y + dy, (20 + 7 * Math.sin(t * 1.7 + i)) * k, i + t * .3, .34 * fade * (1 - b) * out); }
    // il tratto disegnato: fumo nero e denso, con un alone chiaro che lo stacca dal cielo
    for (const [img, size, a] of [[inks.pale, 52, .34], [inks.dark, 38, .95]])
      for (let i = 0; i < P.length; i += 2) { const b = T.bright[i]; if (b < .02) continue; const [dx, dy] = wob(i, 4); stamp(img, P[i].x + dx, P[i].y + dy, size * k * (.85 + .25 * Math.sin(i * .21 - t * 2)), i * .7 + t * (i % 4 ? .5 : -.4), a * b * out); }
    // la scia viva del dito e gli sbuffi
    for (let i = puffs.length - 1; i >= 0; i--) { const q = puffs[i]; q.t += dt; if (q.t > q.life) { puffs.splice(i, 1); continue; } const u = q.t / q.life; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.w * dt;
      const s = q.s * k * (.8 + u * 1.3), a = (1 - u) * (1 - u); stamp(inks.pale, q.x, q.y, s * 1.3, q.rot, a * .28); stamp(inks.dark, q.x, q.y, s, -q.rot, a * .8); }
    // finche' il dito non tocca: un filo di fumo mostra da dove partire e in che verso
    if (!S.done && !S.touched) { const f = (t * SIGIL.speed) % 1.25; for (let n = 0; n < 9; n++) { const i = Math.floor((f - n * .016) * (P.length - 1)); if (i < 0 || i >= P.length) continue; stamp(inks.pale, P[i].x, P[i].y, (38 - n * 2.6) * k, n + t, (.75 - n * .07) * fade); } }
    if (S.pos && !S.done) { stamp(inks.pale, S.pos.x, S.pos.y, 70 * k, t * 1.4, .5); stamp(inks.dark, S.pos.x, S.pos.y, 44 * k, -t * 1.8, .9); }
    c.globalAlpha = 1;
  }

  // ---- API
  S.start = (cb) => {
  const start = S.start; S.start = (cb) => { puffs = []; buzzed = 0; S.lastPuff = null; start(cb); };
    make(); layout(); S.tr.reset(); rippleBus.clear(); S.active = true; S.done = false; S.t = 0; S.flare = -1; S.finishCb = cb || null; S.ripples.length = 0; S.sparks.length = 0; S.assisted = false; S.pid = null; S.pos = null; S.idle = 0; S.touched = false; S.fillRate = 0;
    S.motes = Array.from({ length: 26 }, () => { const a = Math.random() * TAU, r = S.R * (.2 + 1.15 * Math.random()); return { x: S.cx + Math.cos(a) * r, y: S.cy + Math.sin(a) * r, ph: Math.random() * TAU, s: .4 + Math.random(), z: .5 + Math.random() }; });
    S.cv.style.pointerEvents = 'auto'; S.cv.style.opacity = 1; draw(0);
  };
  S.stop = () => { S.active = false; S.done = false; S.finishCb = null; S.pid = null; rippleBus.clear(); if (S.cv) { S.cv.style.pointerEvents = 'none'; S.cv.style.opacity = 0; S.ctx.setTransform(1, 0, 0, 1, 0, 0); S.ctx.clearRect(0, 0, S.cv.width, S.cv.height); } };
  S.assist = () => { if (S.active && !S.done) S.fillRate = S.tr.path.length / 1.5; };   // il disegno si completa da solo (nessuno resta bloccato)
  S.dispose = () => { S.stop(); S.cv?.remove(); S.cv = null; };

  S.update = (dt) => {
    if (rippleBus.waves.length) rippleBus.now += dt;   // l'orologio delle onde corre anche dopo la fine del disegno: le ultime onde si spengono da sole
    if (!S.active) return;
    S.t += dt; S.idle += dt; const T = S.tr;
    if (!S.done && S.t >= SIGIL.assist && S.fillRate === 0) S.assist();
    if (S.fillRate > 0 && !S.done) { T.fill(Math.max(1, Math.round(S.fillRate * dt))); if (T.done) complete(true); }
    for (let i = 0; i < T.path.length; i++) { const b = T.bright[i], tg = T.covered[i] || S.done ? 1 : 0; T.bright[i] = b + (tg - b) * Math.min(1, dt * (tg ? 9 : 2)); }
    if (S.flare >= 0) {
      S.flare += dt;
      if (S.flare >= .5 && S.finishCb) { const f = S.finishCb; S.finishCb = null; f(S); }
      S.cv.style.opacity = (1 - ss((S.flare - .8) / 1.0)).toFixed(3);
      if (S.flare > 1.9) { S.cv.style.pointerEvents = 'none'; S.active = false; S.ctx.setTransform(1, 0, 0, 1, 0, 0); S.ctx.clearRect(0, 0, S.cv.width, S.cv.height); return; }
    }
    // il tratto gia' acceso lascia faville ogni tanto, e onde piccolissime che "ricordano" il passaggio del dito
    if (!S.done && T.count > 6) { if (Math.random() < dt * 5) { const i = Math.floor(Math.random() * T.path.length); if (T.covered[i]) spark(T.path[i].x, T.path[i].y, 1); } if (Math.random() < dt * 1.1) { const i = Math.floor(Math.random() * T.path.length); if (T.covered[i]) ripple(T.path[i].x, T.path[i].y, .3); } }
    for (let i = S.sparks.length - 1; i >= 0; i--) { const s = S.sparks[i]; s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 1 - dt * 1.6; s.vy = s.vy * (1 - dt * 1.6) - 10 * dt; if (s.t > s.life) S.sparks.splice(i, 1); }
    draw(dt);
  };

  function draw(dt) {
    if (smoke) return drawSmoke(dt);
    const c = S.ctx, T = S.tr, P = T.path; if (!c || !P) return;
    c.setTransform(S.dpr, 0, 0, S.dpr, 0, 0); c.clearRect(0, 0, S.w, S.h); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; c.lineJoin = 'round';
    const t = S.t, fadeIn = ss(t / .4), reduce = reduceMotion(), flare = S.flare >= 0 ? ss(S.flare / .3) : 0, fl2 = S.flare >= 0 ? Math.max(0, 1 - S.flare / 1.3) : 0;
    const hint = S.touched ? 0 : ss((S.idle - 3.5) / 3);   // se il dito non arriva, la guida si fa piu' insistente
    const poly = (a, b) => { c.beginPath(); c.moveTo(P[a].x, P[a].y); for (let i = a + 1; i <= b; i++) c.lineTo(P[i].x, P[i].y); c.stroke(); };
    // 1) un velo di luce dentro la figura: respira piano (come il disco del sigillo)
    { const g = c.createRadialGradient(S.cx, S.cy, 0, S.cx, S.cy, S.R * 1.15), a = (.05 + .02 * Math.sin(t * 1.6)) * fadeIn + T.progress() * .04 + fl2 * .12; g.addColorStop(0, rgba(ASH, a)); g.addColorStop(.7, rgba(ASH, a * .35)); g.addColorStop(1, rgba(ASH, 0)); c.fillStyle = g; c.beginPath(); c.arc(S.cx, S.cy, S.R * 1.15, 0, TAU); c.fill(); }
    // 2) la linea guida: incisa nella luce, con un'onda di luminosita' che la percorre lentamente; alone largo + corpo + filo sottile
    const stepG = 3;
    for (let i = 0; i + stepG < P.length; i += stepG) {
      const fl = .6 + .4 * Math.sin(i * .11 - t * 1.7), a = fadeIn * (.7 + .3 * fl) * (1 - .55 * Math.max(T.bright[i], T.bright[i + stepG]));
      c.strokeStyle = rgba(ASH, .05 * a * (1 + hint)); c.lineWidth = 15; poly(i, i + stepG);
      c.strokeStyle = rgba(ASH, .1 * a * (1 + hint)); c.lineWidth = 5.5; poly(i, i + stepG);
      c.strokeStyle = rgba(WARM, .42 * a * (1 + .5 * hint)); c.lineWidth = 1.5; poly(i, i + stepG);
    }
    // 3) il tratto ripassato: una striscia d'acqua di luce piu' densa, calda al centro; ondeggia e scorre
    for (let i = 0; i + stepG < P.length; i += stepG) {
      let b = 0; for (let k = 0; k <= stepG; k++) b = Math.max(b, T.bright[i + k]); if (b < .02) continue;
      const w = .78 + .22 * Math.sin(i * .3 - t * 3.4), a = b * w;
      c.strokeStyle = rgba(EMB, a * .06); c.lineWidth = 22; poly(i, i + stepG);
      c.strokeStyle = rgba(ASH, a * .16); c.lineWidth = 9; poly(i, i + stepG);
      c.strokeStyle = rgba(WARM, a * .8 + flare * .2); c.lineWidth = 2.6; poly(i, i + stepG);
      const o1 = Math.sin(i * .42 - t * 3.0) * 3, o2 = Math.sin((i + stepG) * .42 - t * 3.0) * 3;
      c.strokeStyle = rgba(ASH, a * .3); c.lineWidth = 1.2; c.beginPath(); c.moveTo(P[i].x + S.nx[i] * o1, P[i].y + S.ny[i] * o1); c.lineTo(P[i + stepG].x + S.nx[i + stepG] * o2, P[i + stepG].y + S.ny[i + stepG] * o2); c.stroke();
    }
    // 4) il consiglio: un anello che pulsa sull'apice (da dove si parte) finche' il dito non tocca, e la cometa che mostra il verso: corre piu' piano e luminosa sul tratto ancora da fare
    if (!S.done) {
      if (!S.touched) { const u = (t * .8) % 1, r0 = 8 + u * 30, a0 = (1 - u) * (.35 + .35 * hint) * fadeIn; c.strokeStyle = rgba(WARM, a0); c.lineWidth = 1.6; c.beginPath(); c.arc(P[0].x, P[0].y, r0, 0, TAU); c.stroke(); c.fillStyle = rgba(WARM, (.35 + .25 * Math.sin(t * 4)) * fadeIn); c.beginPath(); c.arc(P[0].x, P[0].y, 3.2, 0, TAU); c.fill(); }
      const loop = (1 / SIGIL.speed) * (1 - .25 * hint), ph = (t % (loop + .9)) / loop;
      if (ph <= 1 || reduce) {
        const f = reduce ? .15 : ph, hd = f * (P.length - 1), tail = 30, out = 1 - Math.max(0, f - .94) / .06;
        for (let k = 0; k < tail; k++) {
          const i = Math.max(1, Math.floor(hd - k)), j = i - 1, u = 1 - k / tail, todo = 1 - .7 * T.bright[Math.min(P.length - 1, i)], a = u * u * fadeIn * out * todo;
          c.strokeStyle = rgba(k < 5 ? EMB : WARM, a * (k < 5 ? .45 : .5)); c.lineWidth = 1.6 + u * 4.4; c.beginPath(); c.moveTo(P[j].x, P[j].y); c.lineTo(P[i].x, P[i].y); c.stroke();
        }
        const hi = Math.floor(hd), h = P[hi], g = c.createRadialGradient(h.x, h.y, 0, h.x, h.y, 30); g.addColorStop(0, rgba(WARM, .9 * fadeIn * out)); g.addColorStop(.3, rgba(EMB, .26 * fadeIn * out)); g.addColorStop(1, rgba(EMB, 0)); c.fillStyle = g; c.beginPath(); c.arc(h.x, h.y, 30, 0, TAU); c.fill();
        if (!reduce && Math.random() < .5 && S.active) spark(h.x, h.y, 1);
      }
    }
    // 5) polvere di luce nell'aria attorno alla figura
    if (!reduce) for (const m of S.motes) { const x = m.x + Math.sin(t * .3 * m.s + m.ph) * 9, y = m.y + Math.cos(t * .23 * m.s + m.ph * 1.7) * 9 - ((t * 3 * m.z) % 8), a = (.1 + .18 * (.5 + .5 * Math.sin(t * 1.3 * m.s + m.ph))) * fadeIn * m.z; c.fillStyle = rgba(ASH, a); c.beginPath(); c.arc(x, y, .9 + m.z * .8, 0, TAU); c.fill(); }
    // 6) faville
    for (const s of S.sparks) { const u = s.t / s.life, a = (1 - u) * (1 - u) * (s.warm ? .9 : .7); c.fillStyle = rgba(s.warm ? WARM : ASH, a); c.beginPath(); c.arc(s.x, s.y, s.r * (1 - .4 * u), 0, TAU); c.fill(); }
    // 7) ripiego senza distorsione (se la scheda non puo'): anelli sottili
    const rp = S.ripples; for (let i = rp.length - 1; i >= 0; i--) {
      const r = rp[i], age = t - r.t, life = r.big ? 1.3 : 1.0; if (age > life) { rp.splice(i, 1); continue; } if (age < 0) continue;
      const u = age / life, base = r.big ? 7 + u * Math.max(S.w, S.h) * .2 : 2 + u * 21 * r.k, a = (1 - u) ** 1.8 * (r.big ? .3 : .22);
      c.lineWidth = 1.6; c.strokeStyle = rgba(ASH, a); c.beginPath(); c.ellipse(r.x, r.y, base, base * .62, 0, 0, TAU); c.stroke();
      c.lineWidth = 1; c.strokeStyle = rgba(ASH, a * .5); c.beginPath(); c.ellipse(r.x, r.y, base * .64, base * .4, 0, 0, TAU); c.stroke();
    }
    // 8) il dito: una luce morbida con un piccolo anello
    if (S.pos && !S.done) { const p = S.pos, g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, 34); g.addColorStop(0, rgba(WARM, .6)); g.addColorStop(.4, rgba(ASH, .16)); g.addColorStop(1, rgba(ASH, 0)); c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, 34, 0, TAU); c.fill(); c.strokeStyle = rgba(WARM, .35 + .15 * Math.sin(t * 6)); c.lineWidth = 1.2; c.beginPath(); c.arc(p.x, p.y, 13 + 2 * Math.sin(t * 5), 0, TAU); c.stroke(); }
    // 9) disegno compiuto: bagliore dal centro che si spegne
    if (S.flare >= 0) { const a = fl2 * .55, g = c.createRadialGradient(S.cx, S.cy, 0, S.cx, S.cy, S.R * 1.5); g.addColorStop(0, rgba(WARM, a * .5)); g.addColorStop(.5, rgba(EMB, a * .14)); g.addColorStop(1, rgba(EMB, 0)); c.fillStyle = g; c.fillRect(0, 0, S.w, S.h); }
    c.globalCompositeOperation = 'source-over';
  }
  return S;
}
