// SALA DELLA FOLLA — PAC-MAN DISEGNATO CON IL DITO (solo versione Alice, ?per=alice).
// Quando le figure di fumo sono arrivate tutte, il tempo della sala si ferma (hall-portal.js: A.holding). Lo schermo diventa una lavagna: si disegna un Pac-Man
// (cerchio con la bocca aperta) finche' non e' riconosciuto, senza limiti di tempo e senza sconfitta (dopo un po' arrivano suggerimenti, poi un piccolo aiuto).
// Il Pac-Man demoniaco compare dove e' stato disegnato, grande come il disegno, con la bocca rivolta dalla parte dell'apertura disegnata; apre la bocca piano
// e risucchia dalla bocca tutte le figure; poi la chiude, ghigna e sparisce. Il tempo della sala riparte: il portale si chiude e si va alla scelta.
// Nessuna luce in piu' nella scena. Un solo canvas 2D sovrapposto (solo durante il disegno).
import * as THREE from 'three';
import { recognize } from './pacman-shape.js';
import { createPacmanDemon } from '../world/pacman-demon.js';

const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ss = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const sss = (x) => { x = clamp(x, 0, 1); return x * x * x * (x * (6 * x - 15) + 10); };   // partenza e arrivo dolcissimi
export const PACMAN_TIMING = { summon: 2.6, open: 2.0, swallow: 1.5, grin: 1.3, vanish: 1.8, hint1: 6, hint2: 15, ghost: 22, trace: 38, assist: 56 };
const MOUTH = { closed: .045, wide: .82 };

export function createHallPacman({ group, camera, player, controls, audio, say, lowQuality = false, timing = {} }) {
  const T = { ...PACMAN_TIMING, ...timing };
  const G = { state: 'idle', t: 0, attempts: 0, stats: { attempts: 0, assisted: false, result: null }, T };
  const demon = createPacmanDemon({ lowQuality }); group.add(demon.group); G.demon = demon;
  let A = null, snd = null, overlay = null, frozenBefore = false, hintAt = new Set();
  const cam = new THREE.Vector3(), fh = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), toCam = new THREE.Vector3(), xA = new THREE.Vector3(), yA = new THREE.Vector3(), zA = new THREE.Vector3(), mb = new THREE.Matrix4();
  const PM = new THREE.Vector3(), M = new THREE.Vector3(), F = new THREE.Vector3(); let R = 2.4, base = 1, fedFor = 0, feedDur = 0;

  // ----------------------------------------------------------------- lavagna
  function makeOverlay() {
    if (overlay) return overlay;
    const cv = document.createElement('canvas'); cv.id = 'pacman-draw'; cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:6;touch-action:none;pointer-events:none;opacity:0;transition:opacity 1.4s;-webkit-tap-highlight-color:transparent';
    document.body.appendChild(cv);
    const o = { cv, ctx: cv.getContext('2d'), w: 0, h: 0, dpr: 1, strokes: [], cur: null, fading: [], active: false, lastUp: 0, flare: 0 };
    const size = () => { o.dpr = Math.min(2, window.devicePixelRatio || 1); o.w = innerWidth; o.h = innerHeight; cv.width = Math.round(o.w * o.dpr); cv.height = Math.round(o.h * o.dpr); };
    size(); o.size = size; addEventListener('resize', size);
    const pt = (e) => ({ x: e.clientX, y: e.clientY, t: performance.now() });
    const stop = (e) => { e.stopPropagation(); e.preventDefault(); };
    cv.addEventListener('pointerdown', (e) => { stop(e); if (!o.active || o.cur) return; o.cur = { pts: [pt(e)], id: e.pointerId }; try { cv.setPointerCapture(e.pointerId); } catch (_) {} }, { passive: false });
    cv.addEventListener('pointermove', (e) => { stop(e); if (!o.cur || e.pointerId !== o.cur.id) return; const p = pt(e), l = o.cur.pts[o.cur.pts.length - 1]; if (Math.hypot(p.x - l.x, p.y - l.y) > 2) o.cur.pts.push(p); }, { passive: false });
    const up_ = (e) => { stop(e); if (!o.cur || e.pointerId !== o.cur.id) return; const s = o.cur; o.cur = null; o.lastUp = performance.now(); G.onStroke(s.pts); };
    cv.addEventListener('pointerup', up_, { passive: false }); cv.addEventListener('pointercancel', up_, { passive: false });
    for (const ev of ['touchstart', 'touchmove', 'mousedown']) cv.addEventListener(ev, (e) => { e.stopPropagation(); }, { passive: true });
    overlay = o; return o;
  }
  const norm = (pts, o) => { const m = Math.min(o.w, o.h); return pts.map((p) => ({ x: p.x / m, y: p.y / m })); };

  // ---- spiegazione luminosa: un dito di luce disegna il cerchio, si accende la fetta aperta, le figure vengono risucchiate; sotto una riga dice cosa succede e perche'.
  // Si ripete finche' non si tocca lo schermo; sparisce mentre si disegna o appare un suggerimento, e torna dopo qualche secondo fermi.
  const DEMO = { a0: .62, a1: Math.PI * 2 - .62, intro: 3.4, p1: 4.2, p2: 7.6, p3: 11.4, loop: 13 };
  const caption = (c, o, txt, a) => {
    if (a <= .01) return;
    if (!o.font) { try { o.font = getComputedStyle(document.getElementById('subtitle')).font || ''; } catch (_) { o.font = ''; } }
    c.font = o.font || '15px monospace'; c.textAlign = 'center';
    const words = txt.split(' '), lines = [''], maxW = o.w * .86;
    for (const w of words) { const t = (lines[lines.length - 1] + ' ' + w).trim(); if (c.measureText(t).width > maxW && lines[lines.length - 1]) lines.push(w); else lines[lines.length - 1] = t; }
    c.shadowColor = '#000'; c.shadowBlur = 10; c.fillStyle = `rgba(214,206,190,${.95 * a})`;
    lines.forEach((l, i) => c.fillText(l, o.w / 2, o.h * .76 + i * 22)); c.shadowBlur = 0;
  };
  function drawDemo(c, o, dt, m) {
    const idle = G.state === 'draw' && G.t > .8 && !o.cur && !o.strokes.length && !o.fading.length && !(o.hint && o.hint.life > 0) && performance.now() - o.lastUp > 3500;
    o.demoA = clamp((o.demoA ?? 0) + (idle ? dt : -dt * 3) * 1.6, 0, 1);
    if (o.demoA <= .001) { o.demoT = 0; return; }
    if (idle) o.demoT = (o.demoT ?? 0) + dt;
    const intro = o.seen ? 0 : DEMO.intro; let tt = o.demoT - intro;
    if (tt >= DEMO.loop) { o.seen = true; o.demoT = 0; tt = 0; }
    const A = ss(o.demoA), D = DEMO, cx = o.w / 2, cy = o.h * .45, r = m * .24, P = (a) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    const win = (t0, t1, f = .45) => clamp(Math.min((tt - t0) / f, (t1 - tt) / f), 0, 1);
    if (tt < 0) { caption(c, o, 'le figure ti hanno circondato. una sola cosa può divorarle.', A * clamp(Math.min(o.demoT / .7, (-tt) / .5), 0, 1)); return; }
    const master = A * (1 - ss((tt - D.p3) / (D.loop - D.p3 - .6)));
    // cerchio quasi chiuso, disegnato da un dito di luce
    const u = ss(clamp(tt / 3.6, 0, 1)), aEnd = D.a0 + (D.a1 - D.a0) * u;
    c.save(); c.lineCap = 'round';
    c.strokeStyle = `rgba(255,170,70,${.22 * master})`; c.lineWidth = 11; c.shadowColor = `rgba(255,150,40,${.9 * master})`; c.shadowBlur = 22; c.beginPath(); c.arc(cx, cy, r, D.a0, aEnd); c.stroke();
    c.strokeStyle = `rgba(255,240,215,${.9 * master})`; c.lineWidth = 3; c.shadowBlur = 12; c.beginPath(); c.arc(cx, cy, r, D.a0, aEnd); c.stroke();
    if (tt < D.p1) { const [fx, fy] = P(aEnd), k = master * (1 - ss((tt - 3.7) / .5)), ring = (tt * 1.4) % 1; c.shadowBlur = 16; c.fillStyle = `rgba(255,248,235,${.95 * k})`; c.beginPath(); c.arc(fx, fy, 6, 0, 7); c.fill(); c.shadowBlur = 0; c.strokeStyle = `rgba(255,220,170,${.5 * k * (1 - ring)})`; c.lineWidth = 1.6; c.beginPath(); c.arc(fx, fy, 6 + 16 * ring, 0, 7); c.stroke(); }
    // la fetta tolta: due punti che pulsano agli estremi e linee a puntini verso il centro (e' la bocca)
    const w2 = ss((tt - D.p1) / .8) * master;
    if (w2 > .01) {
      const [x0, y0] = P(D.a0), [x1, y1] = P(D.a1), pul = .6 + .4 * Math.sin(tt * 5);
      c.setLineDash([2, 9]); c.lineWidth = 2; c.strokeStyle = `rgba(255,215,150,${.55 * w2})`; c.shadowBlur = 8; c.beginPath(); c.moveTo(x0, y0); c.lineTo(cx, cy); c.lineTo(x1, y1); c.stroke(); c.setLineDash([]);
      c.fillStyle = `rgba(255,245,225,${w2 * pul})`; c.shadowBlur = 16; for (const [x, y] of [[x0, y0], [x1, y1]]) { c.beginPath(); c.arc(x, y, 4.5, 0, 7); c.fill(); }
    }
    // l'ombra del Pac-Man si accende dentro il disegno e le figure vengono risucchiate dalla bocca
    const w3 = ss((tt - D.p2) / .9) * master;
    if (w3 > .01) {
      const g = c.createRadialGradient(cx - r * .2, cy - r * .2, r * .1, cx, cy, r); g.addColorStop(0, `rgba(255,120,50,${.16 * w3})`); g.addColorStop(1, `rgba(90,10,5,${.06 * w3})`);
      c.shadowBlur = 0; c.fillStyle = g; c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, r, D.a0, D.a1); c.closePath(); c.fill();
      for (let i = 0; i < 6; i++) {
        const s = ((tt - D.p2) * .42 + i / 6) % 1, e = ss(s), sy = cy + (i - 2.5) * r * .36, sx = cx + r * 1.7, mx = cx + r * .98, my = cy + (i - 2.5) * r * .04;
        const x = lerp(sx, mx, e) - (s > .7 ? (s - .7) / .3 * r * .9 : 0), y = lerp(sy, my, e), k = w3 * Math.min(1, s * 5) * (1 - ss((s - .85) / .15)), rad = 5 * (1 - .6 * ss((s - .7) / .3));
        c.fillStyle = `rgba(190,196,210,${.6 * k})`; c.shadowColor = `rgba(160,170,200,${.7 * k})`; c.shadowBlur = 12; c.beginPath(); c.arc(x, y, rad, 0, 7); c.fill();
      }
    }
    c.restore();
    caption(c, o, '1 · col dito, disegna un cerchio quasi chiuso', master * win(0, D.p1));
    caption(c, o, '2 · lascia aperta una fetta: sarà la sua bocca', master * win(D.p1, D.p2));
    caption(c, o, '3 · da lì risucchierà tutte le figure. disegnalo dove vuoi', master * win(D.p2, D.p3, .5));
    // passi
    const step = tt < D.p1 ? 0 : tt < D.p2 ? 1 : 2;
    for (let i = 0; i < 3; i++) { c.fillStyle = `rgba(255,${i === step ? 225 : 170},${i === step ? 180 : 120},${master * (i === step ? .95 : .35)})`; c.shadowColor = 'rgba(255,150,50,.8)'; c.shadowBlur = i === step ? 10 : 0; c.beginPath(); c.arc(o.w / 2 + (i - 1) * 16, o.h * .76 + 54, i === step ? 3.2 : 2.4, 0, 7); c.fill(); }
    c.shadowBlur = 0;
  }

  function drawOverlay(dt) {
    const o = overlay; if (!o) return; const c = o.ctx; c.setTransform(o.dpr, 0, 0, o.dpr, 0, 0); c.clearRect(0, 0, o.w, o.h);
    const now = performance.now(), m = Math.min(o.w, o.h);
    drawDemo(c, o, dt, m);
    const line = (pts, alpha, w = 1) => {
      if (pts.length < 2) return; c.lineCap = c.lineJoin = 'round';
      c.strokeStyle = `rgba(255,50,18,${.5 * alpha})`; c.lineWidth = 9 * w; c.shadowColor = `rgba(255,40,10,${alpha})`; c.shadowBlur = 18; c.beginPath(); c.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y); c.stroke();
      c.shadowBlur = 0; c.strokeStyle = `rgba(255,232,205,${.92 * alpha})`; c.lineWidth = 3 * w; c.stroke();
    };
    for (const f of o.fading) { f.a -= dt / f.life; line(f.pts, Math.max(0, f.a), 1); } o.fading = o.fading.filter((f) => f.a > 0);
    for (const s of o.strokes) line(s, 1, 1 + o.flare * .6);
    if (o.cur) line(o.cur.pts, 1, 1);
    o.flare = Math.max(0, o.flare - dt * 1.5);
    if (o.hint && o.hint.life > 0) {
      const h = o.hint; h.life -= dt; const a = Math.min(1, h.life / .9, (h.max - h.life) / .9);
      if (!o.font) { try { o.font = getComputedStyle(document.getElementById('subtitle')).font || ''; } catch (_) { o.font = ''; } }
      c.font = o.font || '15px monospace'; c.textAlign = 'center'; c.fillStyle = `rgba(190,194,190,${.9 * Math.max(0, a)})`; c.shadowColor = '#000'; c.shadowBlur = 8; c.fillText(h.txt, o.w / 2, o.h * .78); c.shadowBlur = 0;
    }
  }

  // ----------------------------------------------------------------- disegno -> riconoscimento
  // le scritte di aiuto stanno sulla lavagna stessa (il sistema delle didascalie e' in silenzio durante la sala)
  const hint = (txt) => { if (overlay) overlay.hint = { txt, life: 4.6, max: 4.6 }; };
  G.onStroke = (pts) => {
    if (G.state !== 'draw' || !overlay) return;
    const o = overlay; o.pending ??= []; o.pending.push(pts);
    const r = recognize(o.pending.map((p) => norm(p, o)));
    if (r.ok) { G.success(r, o.pending); return; }
    // non riconosciuto: il tratto si spegne piano; l'ultimo non si perde subito se e' l'inizio di un disegno a piu' mosse
    G.attempts++; G.stats.attempts = G.attempts;
    o.fading.push({ pts, a: 1, life: 1.1 }); o.strokes = [];
    if (o.pending.length >= 3) o.pending = o.pending.slice(-2);
    setTimeout(() => { if (overlay && G.state === 'draw' && performance.now() - o.lastUp >= 2300) o.pending = []; }, 2400);
    audio?.heartbeat?.(.28);
    if (r.reason === 'closed' && G.attempts % 2 === 1) hint('si chiude troppo. lascia aperta la bocca.');
    else if (G.attempts === 3) hint('un cerchio. con una fetta tolta.');
    else if (G.attempts === 7) hint('piu\' grande. e piu\' tondo.');
  };

  G.success = (r, strokes, assisted = false) => {
    const o = overlay; G.stats.result = { radius: +r.radius.toFixed(3), sweep: +(r.sweep * 180 / Math.PI).toFixed(0), mouth: r.mouth }; G.stats.assisted = assisted;
    o.strokes = strokes.map((s) => s); o.pending = []; o.flare = 1; o.active = false; o.cv.style.pointerEvents = 'none';
    G.result = r; G.state = 'summon'; G.t = 0; place(r); audio?.heartbeat?.(.9); audio?.swell?.(2.4, .6); player.addShake?.(.5);
    demon.group.visible = true; demon.setFade(0); demon.setMouth(MOUTH.closed); snd = audio?.pacman?.([PM.x, PM.y, PM.z]) || null;
  };

  // posizione, grandezza e verso della bocca: dove e come e' stato disegnato
  function place(r) {
    camera.getWorldDirection(fh); fh.y = 0; if (fh.lengthSq() < 1e-6) fh.set(0, 0, -1); fh.normalize(); right.crossVectors(fh, up).normalize(); cam.copy(camera.position);
    const o = overlay, dist = 15, fov = camera.fov * Math.PI / 180, cx = r.center.x * Math.min(o.w, o.h), cy = r.center.y * Math.min(o.w, o.h);
    const nx = (cx / o.w) * 2 - 1, ny = 1 - (cy / o.h) * 2, th = Math.tan(fov / 2);
    const dirV = new THREE.Vector3(nx * th * camera.aspect, ny * th, -1).applyQuaternion(camera.quaternion).normalize();
    PM.copy(cam).addScaledVector(dirV, dist); PM.x = clamp(PM.x, -2.6, 2.6); PM.y = clamp(PM.y, 2.0, 3.4);
    const ang = Math.atan(r.radius * Math.min(o.w, o.h) / (o.h / 2) * th); R = clamp(dist * Math.tan(ang), 1.9, 3.3); base = R;
    toCam.copy(cam).sub(PM); toCam.y = 0; toCam.normalize();
    let sgn = r.mouth.x >= 0 ? 1 : -1;
    if (Math.abs(r.mouth.x) < .3 && A) { let sx = 0, n = 0; for (const c of A.debug.C) if (!c.dead && c.vis > .02) { sx += (c.pos[0] - PM.x) * right.x + (c.pos[2] - PM.z) * right.z; n++; } if (n) sgn = sx >= 0 ? 1 : -1; }
    const el = clamp(-r.mouth.y, -.5, .5) * .7, phi = .52;
    xA.copy(right).multiplyScalar(sgn * Math.cos(phi)).addScaledVector(toCam, Math.sin(phi)).normalize().multiplyScalar(Math.cos(el)).addScaledVector(up, Math.sin(el)).normalize();
    zA.crossVectors(xA, up).normalize(); yA.crossVectors(zA, xA).normalize();
    mb.makeBasis(xA, yA, zA); demon.group.quaternion.setFromRotationMatrix(mb); demon.group.position.copy(PM); demon.group.scale.setScalar(.01);
    M.copy(PM).addScaledVector(xA, R * .3); F.copy(PM).addScaledVector(xA, R * 2.0); F.y = clamp(F.y, 1.2, 4.6);
  }

  // ----------------------------------------------------------------- regia
  G.onHold = (portalApi) => {
    A = portalApi; G.state = 'draw'; G.t = 0; G.attempts = 0; hintAt = new Set(); G.result = null; G.stats = { attempts: 0, assisted: false, result: null };
    const o = makeOverlay(); o.size(); o.strokes = []; o.fading = []; o.pending = []; o.cur = null; o.active = true; o.flare = 0;
    o.cv.style.pointerEvents = 'auto'; o.cv.style.opacity = 1;
    frozenBefore = player.frozen; player.frozen = true; player.speedNow = 0; controls?.reset?.();
    audio?.swell?.(3, .55);
  };

  G.update = (dt, cameraRef, portalApi) => {
    if (G.state === 'idle' || G.state === 'done') { if (overlay && overlay.fading.length) drawOverlay(dt); return; }
    A = portalApi; G.t += dt; demon.update(dt); const t = G.t;
    if (G.state === 'draw') {
      if (!hintAt.has(3) && t > T.assist - 8) { hintAt.add(3); hint('ti aiuto.'); }
      if (t > T.assist && overlay && !overlay.cur) {   // aiuto: il disegno si completa da solo
        const m = Math.min(overlay.w, overlay.h), n = 48, pts = []; for (let i = 0; i < n; i++) { const a = .62 + (Math.PI * 2 - 1.24) * i / (n - 1); pts.push({ x: overlay.w / 2 + Math.cos(a) * m * .24, y: overlay.h * .47 + Math.sin(a) * m * .24, t: i }); }
        const r = recognize([norm(pts, overlay)]); if (r.ok) G.success(r, [pts], true);
      }
    } else if (G.state === 'summon') {
      const u = t / T.summon, e = sss(u), over = 1 + .06 * Math.sin(Math.PI * clamp(u * 1.15, 0, 1));
      demon.setFade(clamp(u * 1.35, 0, 1)); demon.group.scale.setScalar(base * lerp(.55, 1, e) * over);
      demon.setMouth(MOUTH.closed + .012 * Math.sin(t * 2.3)); demon.uniforms.uPulse.value = .5 + .5 * Math.sin(t * 3.1);
      if (overlay) overlay.cv.style.opacity = 1 - ss(u * 1.8);
      snd?.drive(.05, 0, .35 + .65 * ss(u));
      if (t >= T.summon) { G.state = 'open'; G.t = 0; }
    } else if (G.state === 'open') {
      const u = t / T.open; demon.setMouth(lerp(MOUTH.closed, MOUTH.wide, sss(u)));
      demon.uniforms.uSuck.value = .25 * ss(u); demon.uniforms.uPulse.value = .5 + .5 * Math.sin(t * 3.4); snd?.drive(sss(u), .1 * u, 1);
      if (overlay && u > .5) { overlay.strokes = []; overlay.cv.style.opacity = 0; }
      if (t >= T.open) {
        const r = A.absorb({ mouth: [M.x, M.y, M.z], front: [F.x, F.y, F.z], seconds: 4.8 }); feedDur = r.duration; G.state = 'feed'; G.t = 0; G.stats.fed = r.count;
        player.addShake?.(.6); audio?.heartbeat?.(1);
      }
    } else if (G.state === 'feed') {
      const u = clamp(t / Math.max(.5, feedDur), 0, 1), chew = .5 + .5 * Math.sin(t * 2.2);
      demon.setMouth(MOUTH.wide * (.9 + .08 * chew) + .03 * Math.sin(t * .9)); demon.uniforms.uSuck.value = lerp(.25, 1, ss(u * 2.4)) * (1 - ss((u - .86) / .14) * .8);
      demon.uniforms.uPulse.value = .5 + .5 * Math.sin(t * 5.3); demon.group.scale.setScalar(base * (1 + .025 * Math.sin(t * 4.4) * demon.uniforms.uSuck.value));
      snd?.drive(1, demon.uniforms.uSuck.value, 1);
      if (t >= feedDur + .25) { G.state = 'swallow'; G.t = 0; G.mouth0 = demon.mouth; }
    } else if (G.state === 'swallow') {
      const u = t / T.swallow; demon.setMouth(lerp(G.mouth0, MOUTH.closed, sss(u))); demon.uniforms.uSuck.value = 1 - ss(u * 1.5); snd?.drive(1 - u, 0, 1 - .4 * u);
      if (!G.closed && u >= .93) { G.closed = true; snd?.close?.(); player.addShake?.(.35); }
      if (t >= T.swallow) { G.state = 'grin'; G.t = 0; G.closed = false; }
    } else if (G.state === 'grin') {
      demon.setMouth(MOUTH.closed + .012 * Math.sin(t * 2)); demon.uniforms.uPulse.value = .5 + .5 * Math.sin(t * 2.4); snd?.drive(0, 0, .5);
      if (t >= T.grin) { G.state = 'vanish'; G.t = 0; }
    } else if (G.state === 'vanish') {
      const u = t / T.vanish; demon.setFade(1 - ss(u)); demon.group.scale.setScalar(base * lerp(1, .9, ss(u))); demon.group.position.y = PM.y - .5 * ss(u); snd?.drive(0, 0, 1 - u);
      if (t >= T.vanish) G.finish();
    }
    drawOverlay(dt);
  };

  G.finish = () => {
    demon.group.visible = false; demon.setFade(0); snd?.stop?.(1.4); snd = null;
    if (overlay) { overlay.active = false; overlay.cv.style.pointerEvents = 'none'; overlay.cv.style.opacity = 0; overlay.strokes = []; }
    if (player.frozen) player.frozen = frozenBefore; G.state = 'done';
    A?.endHold?.();
  };
  G.reset = () => { demon.group.visible = false; demon.setFade(0); G.state = 'idle'; G.t = 0; G.closed = false; if (overlay) { overlay.active = false; overlay.cv.style.pointerEvents = 'none'; overlay.cv.style.opacity = 0; overlay.strokes = []; overlay.fading = []; overlay.cur = null; } };
  G.release = () => { if (G.state !== 'idle' && G.state !== 'done') { snd?.stop?.(.6); snd = null; if (player.frozen) player.frozen = frozenBefore; } demon.group.visible = false; if (overlay) { overlay.cv.style.pointerEvents = 'none'; overlay.cv.style.opacity = 0; } G.state = G.state === 'done' ? 'done' : 'idle'; };
  G.prepare = async (renderer, camera, scene) => {
    const was = demon.group.visible; demon.group.visible = true; demon.setFade(1); demon.group.scale.setScalar(.01); demon.group.position.set(0, -50, 0);
    try { await demon.ready; if (demon.texture.image) renderer.initTexture?.(demon.texture); await (renderer.compileAsync ? renderer.compileAsync(group, camera, scene) : renderer.compile(group, camera, scene)); } finally { demon.group.visible = was; demon.setFade(0); }
  };
  G.dispose = () => { G.release(); demon.dispose(); group.remove(demon.group); overlay?.cv.remove(); overlay = null; };
  return G;
}
