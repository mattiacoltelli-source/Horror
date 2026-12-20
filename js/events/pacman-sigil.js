// SIGILLO DEL PAC-MAN (sala della folla, solo versione Alice): per far uscire il mostro bisogna disegnarlo con il dito, un cerchio con uno spicchio in meno.
// Appena le figure sono arrivate tutte compare subito il tracciato di luce (nessuna attesa, nessun testo): una scintilla percorre la figura nel verso giusto, il dito ricalca la linea.
// Il tratto disegnato si accende e dal dito nascono onde d'acqua di luce cenere (stesso linguaggio del sigillo della cappella, ma piu' leggere). A disegno finito tutta la figura
// si accende, un'onda parte dal centro e attraversa lo schermo; poi il Pac-Man comincia a formarsi (hall-pacman.js).
// Regola geometrica pura (nessuna intelligenza artificiale): il disegno vale se il dito ripassa abbastanza della linea guida; i tratti fuori linea non contano, e scarabocchiare a tappeto azzera tutto.
// Un solo canvas 2D sovrapposto, attivo solo durante il disegno (nessun costo nel resto del gioco).
const TAU = Math.PI * 2;
export const SIGIL = { mouth: .62, cover: .93, tolMin: 22, tolK: .2, samples: 150, stray: 2.4, assist: 75, rise: 4.5, speed: .36 };   // mouth = mezza apertura (rad); assist = secondi dopo i quali il disegno si completa da solo (nessuno resta bloccato)

// il tracciato: apice -> labbro alto -> arco in senso antiorario (sullo schermo) attorno a tutto il cerchio -> labbro basso -> apice. Coordinate schermo (y verso il basso), bocca a destra.
export function sigilPath(cx, cy, R, n = SIGIL.samples, mouth = SIGIL.mouth) {
  const arc = R * (TAU - 2 * mouth), lip = R, total = 2 * lip + arc, pts = [];
  const at = (d) => {
    if (d <= lip) { const k = d / lip; return { x: cx + Math.cos(-mouth) * R * k, y: cy + Math.sin(-mouth) * R * k }; }
    if (d <= lip + arc) { const a = -mouth - (d - lip) / R; return { x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R }; }
    const k = 1 - (d - lip - arc) / lip; return { x: cx + Math.cos(mouth) * R * k, y: cy + Math.sin(mouth) * R * k };
  };
  for (let i = 0; i < n; i++) pts.push(at(total * i / (n - 1)));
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

export function createPacmanSigil({ audio, onChange } = {}) {
  const S = { active: false, done: false, t: 0, tr: createSigilTracker(), cv: null, ctx: null, w: 0, h: 0, dpr: 1, cx: 0, cy: 0, R: 100, ripples: [], flare: -1, finishCb: null, pid: null, strokeLen: 0, shimmer: 0, assisted: false, fade: 0, fillRate: 0 };
  const ASH = [208, 196, 176], EMB = [255, 96, 44], rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;

  function layout() {
    const w = innerWidth, h = innerHeight; S.w = w; S.h = h; S.dpr = Math.min(devicePixelRatio || 1, 2);
    const cv = S.cv; cv.width = Math.round(w * S.dpr); cv.height = Math.round(h * S.dpr);
    S.R = Math.max(70, Math.min(w * .33, h * .3)); S.cx = w * .5 - S.R * .12; S.cy = h * .46;   // il baricentro e' spostato: la bocca a destra occupa meno spazio
    const p = sigilPath(S.cx, S.cy, S.R); S.tr.setPath(p, Math.max(SIGIL.tolMin, S.R * SIGIL.tolK)); S.len = p.length;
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
    cv.addEventListener('pointerdown', (e) => { stop(e); if (!S.active || S.done || S.pid !== null) return; S.pid = e.pointerId; try { cv.setPointerCapture(e.pointerId); } catch (_) { /* ok */ } const p = xy(e); S.tr.down(p.x, p.y); S.last = { ...p, t: S.t }; ripple(p.x, p.y, .9); }, { passive: false });
    cv.addEventListener('pointermove', (e) => {
      stop(e); if (!S.active || S.done || e.pointerId !== S.pid) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
      for (const ev of (evs && evs.length ? evs : [e])) { const p = xy(ev); S.tr.move(p.x, p.y); S.pos = p; const l = S.last; if (!l || Math.hypot(p.x - l.x, p.y - l.y) > 26 || S.t - l.t > .14) { ripple(p.x, p.y, .6); S.last = { ...p, t: S.t }; } }
      if (S.tr.done) complete(false); onChange?.(S);
    }, { passive: false });
    const up = (e) => { stop(e); if (e.pointerId !== S.pid) return; S.pid = null; S.pos = null; S.tr.up(); };
    cv.addEventListener('pointerup', up, { passive: false }); cv.addEventListener('pointercancel', up, { passive: false });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'click']) cv.addEventListener(ev, (e) => { e.stopPropagation(); }, { passive: true });
    addEventListener('resize', () => { if (S.active) layout(); });
  }
  // un'onda d'acqua: due anelli che si allargano e si spengono
  function ripple(x, y, k = 1) { const R = S.ripples; if (R.length > 26) R.shift(); R.push({ x, y, t: S.t, k }); }

  function complete(assisted) {
    if (S.done) return; S.done = true; S.assisted = assisted; S.flare = 0; S.pid = null; S.cv.style.pointerEvents = 'none';
    for (let i = 0; i < 3; i++) S.ripples.push({ x: S.cx, y: S.cy, t: S.t + i * .22, k: 2.4, big: true });
    audio?.swell?.(1.8, .5); audio?.heartbeat?.(.7);
  }

  // ---- API
  S.start = (cb) => {
    make(); layout(); S.tr.reset(); S.active = true; S.done = false; S.t = 0; S.flare = -1; S.finishCb = cb || null; S.ripples.length = 0; S.assisted = false; S.pid = null; S.pos = null; S.fade = 0;
    S.cv.style.pointerEvents = 'auto'; S.cv.style.opacity = 1; draw(0);
  };
  S.stop = () => { S.active = false; S.done = false; S.finishCb = null; S.pid = null; if (S.cv) { S.cv.style.pointerEvents = 'none'; S.cv.style.opacity = 0; S.ctx.setTransform(1, 0, 0, 1, 0, 0); S.ctx.clearRect(0, 0, S.cv.width, S.cv.height); } };
  S.assist = () => { if (S.active && !S.done) { S.fillRate = S.tr.path.length / 1.5; } };   // il disegno si completa da solo (nessuno resta bloccato)
  S.dispose = () => { S.stop(); S.cv?.remove(); S.cv = null; };

  S.update = (dt) => {
    if (!S.active) return;
    S.t += dt; const T = S.tr;
    if (!S.done && S.t >= SIGIL.assist && S.fillRate === 0) S.assist();
    if (S.fillRate > 0 && !S.done) { T.fill(Math.max(1, Math.round(S.fillRate * dt))); if (T.done) complete(true); }
    for (let i = 0; i < T.path.length; i++) { const b = T.bright[i], tg = T.covered[i] || S.done ? 1 : 0; T.bright[i] = b + (tg - b) * Math.min(1, dt * (tg ? 9 : 2)); }
    if (S.flare >= 0) {
      S.flare += dt;
      if (S.flare >= .45 && S.finishCb) { const f = S.finishCb; S.finishCb = null; f(S); }
      S.cv.style.opacity = (1 - Math.min(1, Math.max(0, (S.flare - .7) / .9))).toFixed(3);
      if (S.flare > 1.7) { S.stop(); return; }
    }
    // piccole onde sul tratto gia' acceso: l'acqua che "ricorda" il passaggio del dito
    if (!S.done && T.count > 6 && Math.random() < dt * 3.2) { const i = Math.floor(Math.random() * T.path.length); if (T.covered[i]) ripple(T.path[i].x, T.path[i].y, .32); }
    draw(dt);
  };

  function draw(dt) {
    const c = S.ctx, T = S.tr, P = T.path; if (!c || !P) return;
    c.setTransform(S.dpr, 0, 0, S.dpr, 0, 0); c.clearRect(0, 0, S.w, S.h); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; c.lineJoin = 'round';
    const fadeIn = Math.min(1, S.t / .35), reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const flare = S.flare >= 0 ? Math.min(1, S.flare / .35) : 0, breathe = .5 + .5 * Math.sin(S.t * 2.1);
    const poly = (a, b) => { c.beginPath(); c.moveTo(P[a].x, P[a].y); for (let i = a + 1; i <= b; i++) c.lineTo(P[i].x, P[i].y); c.stroke(); };
    // 1) la linea guida, sempre visibile ma discreta (nessuna attesa: e' li' dal primo istante)
    c.strokeStyle = rgba(ASH, (.09 + .05 * breathe) * fadeIn); c.lineWidth = 11; poly(0, P.length - 1);
    c.strokeStyle = rgba(ASH, (.3 + .1 * breathe) * fadeIn); c.lineWidth = 1.8; poly(0, P.length - 1);
    // 2) il tratto gia' ripassato: una linea d'acqua di luce che ondeggia piano e scorre (due passate: la linea e il suo riflesso mosso)
    const step = 3;
    for (let i = 0; i + step < P.length; i += step) {
      let b = 0; for (let k = 0; k <= step; k++) b = Math.max(b, T.bright[i + k]); if (b < .02) continue;
      const w = .75 + .25 * Math.sin(i * .33 - S.t * 3.6), a = b * (.55 + .45 * w);
      c.strokeStyle = rgba(ASH, a * .12); c.lineWidth = 10; poly(i, i + step);
      c.strokeStyle = rgba(ASH, a * .62 + flare * .16); c.lineWidth = 2.4; poly(i, i + step);
      const o1 = Math.sin(i * .45 - S.t * 3.1) * 2.8, o2 = Math.sin((i + step) * .45 - S.t * 3.1) * 2.8;
      c.strokeStyle = rgba(ASH, a * .34); c.lineWidth = 1.3; c.beginPath(); c.moveTo(P[i].x + S.nx[i] * o1, P[i].y + S.ny[i] * o1); c.lineTo(P[i + step].x + S.nx[i + step] * o2, P[i + step].y + S.ny[i + step] * o2); c.stroke();
    }
    // 3) la scintilla che mostra il verso: parte dall'apice e percorre tutta la figura, con una coda
    if (!S.done) {
      const loop = 1 / SIGIL.speed / 1.0, ph = (S.t % (loop + .8)) / loop; if (ph <= 1 || reduce) {
        const f = reduce ? .15 : Math.min(1, ph), hd = f * (P.length - 1), tail = 26;
        for (let k = 0; k < tail; k++) { const i = Math.max(1, Math.floor(hd - k)), j = i - 1, u = 1 - k / tail, a = u * u * fadeIn * (1 - Math.max(0, f - .94) / .06);
          c.strokeStyle = rgba(k < 4 ? EMB : ASH, a * (k < 4 ? .5 : .55)); c.lineWidth = 1.5 + u * 4.2; c.beginPath(); c.moveTo(P[j].x, P[j].y); c.lineTo(P[i].x, P[i].y); c.stroke(); }
        const h = P[Math.floor(hd)], g = c.createRadialGradient(h.x, h.y, 0, h.x, h.y, 26 * 1); g.addColorStop(0, rgba(ASH, .85 * fadeIn)); g.addColorStop(.35, rgba(EMB, .22 * fadeIn)); g.addColorStop(1, rgba(EMB, 0)); c.fillStyle = g; c.beginPath(); c.arc(h.x, h.y, 26, 0, TAU); c.fill();
      }
    }
    // 4) onde d'acqua dal dito e dal tratto: anelli concentrici che si allargano (leggeri: sono un sussurro rispetto al sigillo della cappella)
    const rp = S.ripples; for (let i = rp.length - 1; i >= 0; i--) {
      const r = rp[i], age = S.t - r.t; if (age < 0) continue; const life = r.big ? 1.25 : 1.0;
      if (age > life) { rp.splice(i, 1); continue; }
      const u = age / life, base = r.big ? 20 + u * Math.max(S.w, S.h) * .62 : 4 + u * 62 * r.k, a = (1 - u) ** 1.8 * (r.big ? .3 : .2) * Math.min(1, r.k + .15);
      c.lineWidth = r.big ? 2.4 : 1.6; c.strokeStyle = rgba(ASH, a); c.beginPath(); c.ellipse(r.x, r.y, base, base * .62, 0, 0, TAU); c.stroke();
      c.lineWidth = 1; c.strokeStyle = rgba(ASH, a * .55); c.beginPath(); c.ellipse(r.x, r.y, base * .64, base * .4, 0, 0, TAU); c.stroke();
    }
    // 5) il punto del dito: una piccola luce che respira
    if (S.pos && !S.done) { const p = S.pos, g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, 30); g.addColorStop(0, rgba(ASH, .55)); g.addColorStop(1, rgba(ASH, 0)); c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, 30, 0, TAU); c.fill(); }
    // 6) disegno compiuto: bagliore al centro che si spegne
    if (S.flare >= 0) { const a = Math.max(0, 1 - S.flare / 1.2) * .5, g = c.createRadialGradient(S.cx, S.cy, 0, S.cx, S.cy, S.R * 1.3); g.addColorStop(0, rgba(ASH, a * .45)); g.addColorStop(.6, rgba(EMB, a * .12)); g.addColorStop(1, rgba(EMB, 0)); c.fillStyle = g; c.fillRect(0, 0, S.w, S.h); }
    c.globalCompositeOperation = 'source-over';
  }
  return S;
}
