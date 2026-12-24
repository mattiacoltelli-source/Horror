// COMBATTIMENTO NELLA SALA — la regia. Si aggancia al portale come la sequenza del Pac-Man (A.arm): quando le figure sono arrivate il tempo
// della sala si ferma e partono i sei colpi. Ogni colpo schivato lascia una bruciatura a terra; insieme disegnano il Pac-Man.
// Nel gioco: solo versione Alice (?lotta=0 lo spegne), davanti alla scena dell'eclissi (chainCombat). Prova a colpi singoli in labs/lotta/.
import * as THREE from 'three';
import { handAt, eyeHeight, ARMS } from './hall-figures.js';
import { PORTAL } from './hall-portal.js';
import { LIVES, CHECKPOINT, PATTERN, needed, createDodge, createSwipe } from './hall-combat-rules.js';
import { createHallAttacks } from './hall-attacks.js';

const clamp = (v) => Math.max(0, Math.min(1, v)), ss = (v) => { v = clamp(v); return v * v * (3 - 2 * v); }, lerp = (a, b, k) => a + (b - a) * k;
const FOV = 74, ARROW = { left: 180, right: 0, up: -90, down: 90 };

// suoni di sintesi: carica, passaggio, colpo, bruciatura
// bus(): { ctx, out } oppure null (audio spento o in pausa: nel gioco e' audio.bus)
function createSfx(bus) {
  let ctx = null, out = null, noise = null;
  const C = () => { const b = bus?.(); if (!b?.ctx) return null; ctx = b.ctx; out = b.out; if (!noise) { noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return ctx; };
  const env = (g, t, peak, a, d) => { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
  const tone = (type, f0, f1, peak, a, d) => { const c = C(); if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + a + d); env(g, t, peak, a, d); o.connect(g).connect(out); o.start(t); o.stop(t + a + d + .05); };
  const hiss = (f0, f1, peak, a, d, q = 1.2) => { const c = C(); if (!c) return; const t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + a + d); env(g, t, peak, a, d); s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + a + d + .05); };
  return {
    charge(dur) { tone('sawtooth', 48, 150, .07, dur * .5, dur * .15); hiss(180, 900, .08, dur * .5, dur * .15, 3); },
    pass() { hiss(2400, 260, .35, .06, .4, 1.4); },
    hit() { tone('sine', 110, 28, .7, .005, .5); hiss(900, 90, .5, .005, .45, .6); },
    mark() { tone('triangle', 92, 88, .2, .01, 1.1); tone('sine', 139, 137, .1, .01, 1.1); },
    win() { tone('sawtooth', 30, 62, .28, 1.6, 1.6); hiss(90, 500, .25, 2, 1.2, .8); },
  };
}

export function createHallCombat({ group, camera, player = null, controls = null, bus = null, stand = null, lowQuality = false, reduced = false, onReady = null, onWin = null, onState = null } = {}) {
  const G = { state: 'idle', t: 0, step: 0, lives: LIVES, immortal: false, single: false, hits: 0, last: '' };
  const root = new THREE.Group(); root.name = 'combattimento'; root.visible = false; group.add(root);
  const attacks = createHallAttacks({ parent: root, lowQuality }), dodge = createDodge(), sfx = createSfx(bus);
  const E0 = new THREE.Vector3(), Es = new THREE.Vector3(), AIM = new THREE.Vector3(), Q0 = new THREE.Quaternion(), QA = new THREE.Quaternion(), Q = new THREE.Quaternion(), EU = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), R = new THREE.Vector3(), M4 = new THREE.Matrix4();
  let glide = 1.2, kept = false, A = null, items = [], wait = 0, intro = 0, slow = 0, shake = 0, flash = 0, saved = null, fov0 = 68, ui = null, swipe = null, seen = new Set(), failed = false, owner = null;

  // ---- bruciature: sei punti di un cerchio con lo spicchio della bocca a destra
  const marks = []; let heart = null;
  const decal = (x, z, size) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: attacks.textures.cracks, color: 0x9c2416, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, .025, z); m.scale.setScalar(size); m.renderOrder = 6; root.add(m); return m;
  };
  const markAt = (i) => { const a = (40 + i * 280 / (PATTERN.length - 1)) * Math.PI / 180; return decal(Math.cos(a) * 1.7, -7.4 - Math.sin(a) * 1.7, 1.35); };
  const clearMarks = (from = 0) => { for (const m of marks.splice(from)) { root.remove(m); m.geometry.dispose(); m.material.dispose(); } if (!from && heart) { root.remove(heart); heart.geometry.dispose(); heart.material.dispose(); heart = null; } };

  // ---- quasi niente interfaccia: tre braci per le vite, un bordo rosso quando colpito, una freccia tenue la prima volta
  const makeUi = () => {
    if (ui) return ui;
    const box = document.createElement('div'); box.id = 'combat-fx'; box.setAttribute('aria-hidden', 'true'); box.style.cssText = 'position:fixed;inset:0;z-index:3;pointer-events:none;overflow:hidden';
    const red = document.createElement('div'); red.style.cssText = 'position:absolute;inset:0;opacity:0;background:radial-gradient(ellipse at center,transparent 30%,rgba(120,0,0,.55) 70%,rgba(30,0,0,.95))';
    const lives = document.createElement('div'); lives.style.cssText = 'position:absolute;top:calc(env(safe-area-inset-top,0px) + 46px);left:0;right:0;display:flex;gap:12px;justify-content:center';
    for (let i = 0; i < LIVES; i++) { const d = document.createElement('i'); d.style.cssText = 'width:7px;height:7px;border-radius:50%;background:#c7361c;box-shadow:0 0 9px 2px #a01c08;transition:opacity .4s'; lives.appendChild(d); }
    const arrow = document.createElement('div'); arrow.style.cssText = 'position:absolute;left:50%;top:64%;width:120px;height:120px;margin:-60px;opacity:0;transition:opacity .25s;filter:blur(1.5px) drop-shadow(0 0 8px #7a1208)';
    arrow.innerHTML = '<svg viewBox="0 0 100 100" width="120" height="120" fill="none" stroke="#e8d8d0" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 50H80M58 26L82 50L58 74"/></svg>';
    box.append(red, lives, arrow); document.body.appendChild(box); return (ui = { box, red, lives, arrow });
  };
  const showLives = () => { [...makeUi().lives.children].forEach((d, i) => { d.style.opacity = i < G.lives ? 1 : .12; }); };
  const setState = (s) => { G.state = s; G.t = 0; onState?.(G); };

  // ---- chi attacca: un mostro in piedi, dalla parte opposta a quella in cui ci si salva
  const toLocal = (x, y, z) => root.worldToLocal(new THREE.Vector3(x, y, z));
  const attacker = (safe = 0, busy = []) => {
    const list = (A?.debug?.C || []).filter((c) => c.tier > 0 && !c.dead && !busy.includes(c));
    let best = null, score = 1e9;
    for (const c of list) {
      const p = toLocal(c.pos[0], c.pos[1], c.pos[2]); if (p.z > -5) continue;
      const T = A.tileOf?.(c), off = Math.max(0, Math.abs(p.x) + p.z * .27);   // fuori dall'inquadratura o senza braccia: solo se non c'e' altro
      const s = Math.abs(p.x - (-safe * 1.6)) + Math.random() * 1.2 - p.z * .55 - (c.tier === 2 ? 1 : 0) + off * 6 + (T && ARMS[T.tile] ? ([5, 6, 3, 1].includes(T.tile) ? 0 : 6) : 20);   // meglio se davanti e con le braccia ben staccate
      if (s < score) { score = s; best = c; }
    }
    if (!best) return { from: new THREE.Vector3(-safe * 2, 1.4, -14), eyes: null };
    const from = toLocal(best.pos[0], best.pos[1] + .3 * best.sy, best.pos[2] + .3), eyes = toLocal(best.pos[0], best.pos[1] + .88 * best.sy, best.pos[2] + .25), T = A.tileOf?.(best);
    if (!T || !ARMS[T.tile]) return { c: best, from, eyes };
    // dove sono le sue mani: le stesse regole del disegno (hall-figures.js), nella cornice di chi guarda
    const feet = toLocal(best.pos[0], best.pos[1] - 1.05 * best.sy, best.pos[2] + .2), now = () => toLocal(best.pos[0], best.pos[1] - 1.05 * best.sy, best.pos[2] + .2);
    const H = (1 + feet.length() * .01) * 1.91 * best.sy / eyeHeight(T.tile), W = H * .6667;
    const armed = { c: best, eyes, tile: T.tile, raise: 0, hands: null };
    const at = [new THREE.Vector3(), new THREE.Vector3()];
    armed.hands = () => { const f = now(); eyes.set(f.x, f.y + 1.93 * best.sy, f.z + .05); return at.map((v, side) => { const [u, y] = handAt(T.tile, side, armed.raise); return v.set(f.x + ((T.mirror ? 1 - u : u) - .5) * W, f.y + y * H, f.z); }); };
    armed.from = (() => { armed.raise = 1; const [a, b] = armed.hands(); const m = a.clone().lerp(b, .5); armed.raise = 0; return m.lerp(new THREE.Vector3(0, 1.5, 0), .08); })();   // il colpo nasce tra le mani alzate
    return armed;
  };
  // braccia: si alzano mentre carica, poi le scaglia in avanti e tornano giu'
  const raise = (t, warn) => {
    if (t <= 0) return 0;
    const go = warn * .5;
    if (t < go) return ss(t / (warn * .42)) * (1 + .03 * Math.sin(t * 34));
    if (t < go + .16) return lerp(1, -.28, ss((t - go) / .16));
    return -.28 * (1 - ss((t - go - .16) / .55));
  };

  const launch = () => {
    const P = PATTERN[G.step]; failed = false; G.hits = 0;
    const busy = [];
    items = P.items.map((it, slot) => {
      const who = attacker(it.safe || 0, busy), delay = it.at || 0; if (who.c) busy.push(who.c);
      return { it, who, slot, c: who.c, need: needed(it), warn: P.warn, window: P.window, delay, t: -delay, done: false, sfx: false, pass: false, fx: attacks.spawn(it.type, { from: who.from, eyes: who.eyes, hands: who.hands, warn: P.warn, safe: it.safe || 0, delay, lead: () => dodge.x }) };
    });
    onState?.(G);
  };

  const swiped = (dir) => {
    if (G.state !== 'fight') return;
    const next = items.find((i) => !i.done);
    if (!dodge.start(dir, next?.window ?? .8)) return;
    if (next) next.swipeAt = next.t;
    try { navigator.vibrate?.(8); } catch (_) {}
  };

  function impact(i) {
    i.done = true;
    if (dodge.evades(i.need)) {
      G.last = 'schivato'; sfx.pass();
      if (!reduced && i.swipeAt !== undefined && i.warn - i.swipeAt < .3) slow = .5;   // all'ultimo istante: un attimo al rallentatore
      return;
    }
    G.last = 'colpito'; G.hits++; failed = true; flash = 1; shake = reduced ? 0 : 1; sfx.hit(); i.fx.remove();
    try { navigator.vibrate?.(90); } catch (_) {}
    if (!G.immortal) G.lives = Math.max(0, G.lives - 1);
    showLives();
  }

  const still = () => { for (const c of A?.debug?.C || []) c.lean = 0; for (let i = 0; i < 3; i++) A?.cast?.(i, null, 0); };

  function endStep() {
    still();
    if (failed && !G.mercy) {
      if (G.lives <= 0) { G.lives = LIVES; G.step = G.step >= CHECKPOINT ? CHECKPOINT : 0; clearMarks(G.step); G.last = 'ricomincia'; showLives(); G.mercy = ++G.falls >= 3; }   // nessuno resta bloccato: dopo tre cadute i colpi presi contano lo stesso
      wait = 1.5; return;
    }
    if (!marks[G.step]) marks[G.step] = markAt(G.step);
    sfx.mark();
    if (G.single) { wait = 1.6; return; }   // prova di un colpo solo: si ripete
    G.step++; wait = 1.25;
    if (G.step >= PATTERN.length) { items = []; setState('win'); heart = decal(0, -7.4, .4); sfx.win(); shake = reduced ? 0 : .5; }
  }

  function pose(dt) {
    if (!camera) return;
    shake = Math.max(0, shake - dt * 2.2);
    const over = G.state === 'done' ? 1 : G.state === 'win' ? ss((G.t - 3.4) / 1.2) : 0, k = ss(intro / glide), win = G.state === 'win' ? ss(G.t / 1.2) * (1 - over) : 0;   // vinto: si guarda a terra, poi si rialza lo sguardo
    Q.slerpQuaternions(Q0, QA, k); R.set(1, 0, 0).applyQuaternion(QA);
    const x = dodge.x, y = dodge.y;
    camera.position.lerpVectors(Es, E0, k); camera.position.x = lerp(Es.x, E0.x, ss((intro / glide - .4) / .6)); camera.position.addScaledVector(R, x);   // prima avanti (oltre il portone), poi di lato camera.position.y += y - .06 * (dodge.dir === 'up' ? clamp((dodge.t - dodge.hold) / .3) * (y > 0 ? 1 : 0) : 0);
    if (shake > .001) { camera.position.x += Math.sin(G.t * 97) * .06 * shake; camera.position.y += Math.cos(G.t * 83) * .05 * shake; }
    EU.set(-y * .07 - .3 * win, 0, -x * .04 + Math.sin(G.t * 71) * .03 * shake);
    camera.quaternion.copy(Q).multiply(QA.clone().setFromEuler(EU));
    const f = lerp(fov0, FOV, k * (1 - over)); if (Math.abs(camera.fov - f) > .02) { camera.fov = f; camera.updateProjectionMatrix(); }
    player?.forward?.set(0, 0, -1).applyQuaternion(camera.quaternion);
  }

  G.onHold = (portal) => {
    A = portal; Es.copy(camera.position); Q0.copy(camera.quaternion); fov0 = camera.fov; kept = false;
    const hole = group.getObjectByName('portale-della-sala'); AIM.set(hole?.position.x ?? PORTAL.x, 1.5, hole?.position.z ?? PORTAL.z);
    E0.copy(stand?.(AIM.x) ?? Es); glide = Math.max(1.2, Math.min(2.8, Es.distanceTo(E0) * .4));   // nel gioco si viene portati al centro, poco dentro la sala: intorno serve spazio per schivare
    M4.lookAt(E0, AIM, THREE.Object3D.DEFAULT_UP); QA.setFromRotationMatrix(M4);
    // cornice locale: ai piedi di chi guarda, -z verso il portale
    root.position.set(E0.x, E0.y - 1.62, E0.z); root.rotation.set(0, Math.atan2(E0.x - AIM.x, E0.z - AIM.z), 0); root.visible = true; root.updateMatrixWorld(true);
    if (player) { saved = { frozen: player.frozen, owner: player.motionOwner ?? null, lookOnly: controls?.lookOnly ?? false }; player.frozen = true; player.speedNow = 0; controls?.reset?.(); if (controls) controls.lookOnly = true; owner = { updatePlayer() {} }; player.motionOwner = owner; player.pos?.set(E0.x, player.pos.y, E0.z); }
    swipe ||= createSwipe(swiped, { enabled: () => G.state === 'fight' });
    intro = 0; setState('ready'); onReady?.(G);
  };

  // avvia (o riavvia) dal colpo indicato; single: ripete sempre quello
  G.start = ({ step = 0, single = false, immortal = false } = {}) => {
    if (!A) return false;
    attacks.clear(); clearMarks(0); dodge.reset(); swipe?.reset(); seen = new Set();
    for (let i = 0; i < step; i++) marks[i] = markAt(i);
    Object.assign(G, { step, single, immortal, lives: LIVES, last: '', falls: 0, mercy: false }); items = []; still(); wait = Math.max(1.3, glide + .6 - intro); slow = 0; flash = 0; failed = false;
    showLives(); setState('fight'); return true;
  };
  G.stop = () => { if (!A) return; still(); attacks.clear(); clearMarks(0); dodge.reset(); items = []; if (ui) { ui.box.style.display = 'none'; } setState('ready'); };
  G.swipe = swiped;
  G.info = () => ({ state: G.state, step: G.step, lives: G.lives, hits: G.hits, last: G.last, items: items.map((i) => ({ type: i.it.type, need: i.need, left: i.warn - i.t, done: i.done })), x: dodge.x, y: dodge.y, marks: marks.filter(Boolean).length });

  G.update = (real, cameraRef) => {
    if (G.state === 'idle') return;
    camera = cameraRef || camera;
    if (kept) { for (const m of marks) if (m) m.material.opacity = Math.max(0, m.material.opacity - real * .12); if (heart) heart.material.opacity = Math.max(0, heart.material.opacity - real * .12); return; }   // passata la mano: le bruciature si spengono piano
    controls?.consumeLook?.();
    slow = Math.max(0, slow - real); const dt = real * (slow > 0 ? .35 : 1);
    G.t += dt; intro += real; flash = Math.max(0, flash - real * 1.6);
    dodge.step(dt); attacks.update(dt);
    if (ui) { ui.box.style.display = G.state === 'ready' ? 'none' : ''; ui.red.style.opacity = Math.max(flash, G.state === 'fight' ? (LIVES - G.lives) * .14 : 0).toFixed(3); }
    marks.forEach((m, i) => { if (m) m.material.opacity += ((G.state === 'win' ? 1 : .55 + .1 * Math.sin(G.t * 3 + i)) - m.material.opacity) * Math.min(1, real * 2.5); });
    if (G.state === 'fight') {
      if (!items.length) { wait -= dt; if (wait <= 0) launch(); }
      let arrow = null;
      for (const i of items) {
        i.t += dt;
        if (i.t >= 0 && !i.sfx) { i.sfx = true; sfx.charge(i.warn); }
        if (!i.done && i.t >= 0 && !seen.has(i.need) && !arrow) arrow = i.need;
        if (i.c) i.c.lean = 1.6 * ss((i.t - .05) / (i.warn * .45)) * (1 - ss((i.t - i.warn + .15) / .6));
        if (i.who.hands) { i.who.raise = raise(i.t, i.warn); A.cast(i.slot, i.c, i.who.raise); }
        if (!i.done && i.t >= i.warn) { impact(i); seen.add(i.need); }
      }
      if (ui) { ui.arrow.style.opacity = arrow ? .55 : 0; if (arrow) ui.arrow.style.transform = `rotate(${ARROW[arrow]}deg)`; }
      if (items.length && items.every((i) => i.done && i.t > i.warn + .6)) { items = []; endStep(); }
    } else if (G.state === 'win') {
      // le bruciature si accendono e dal centro si apre la frattura: qui, nel gioco, si aprira' il soffitto
      if (ui) { ui.arrow.style.opacity = 0; ui.lives.style.opacity = Math.max(0, 1 - G.t); }
      if (heart) { const u = ss((G.t - .6) / 2.6); heart.scale.setScalar(.4 + 6.5 * u); heart.material.opacity = u; heart.rotation.z = u * .25; }
      shake = Math.max(shake, reduced ? 0 : .35 * ss((G.t - 1) / 2) * (1 - ss((G.t - 3.6) / .8)));
      if (G.t > 4.6) { setState('done'); onWin?.(G); G.onWin?.(G); }
    }
    if (ui && G.state !== 'win') ui.lives.style.opacity = 1;
    if (!kept) pose(real);
  };

  G.prepare = async (renderer, cam, scene) => {
    await attacks.ready;
    const probe = ['core', 'blade', 'fracture', 'hand'].map((t) => attacks.spawn(t, { from: new THREE.Vector3(0, 1, -10), warn: 1, safe: 1, eyes: null }));
    const was = root.visible; root.visible = true; root.position.set(0, -60, 0); for (const p of probe) p.update(.5);
    try { await (renderer.compileAsync ? renderer.compileAsync(scene, cam) : renderer.compile(scene, cam)); } finally { for (const p of probe) p.remove(); root.visible = was; }
  };
  const free = () => { if (saved && player) { player.frozen = saved.frozen; player.motionOwner = saved.owner; if (controls) controls.lookOnly = saved.lookOnly; saved = null; } };
  // vinto: si restituisce la vista a chi viene dopo (l'eclissi), dallo sguardo attuale; le bruciature restano e si spengono
  G.handoff = () => {
    kept = true; still(); attacks.clear(); dodge.reset(); items = []; if (ui) ui.box.style.display = 'none';
    if (player) { EU.setFromQuaternion(camera.quaternion, 'YXZ'); player.yaw = EU.y; player.pitch = EU.x; }
    free();
  };
  G.release = () => {
    still(); attacks.clear(); clearMarks(0); dodge.reset(); items = []; root.visible = false; if (ui) ui.box.style.display = 'none';
    free();
    if (G.state !== 'idle' && !kept && camera) { camera.fov = fov0; camera.updateProjectionMatrix(); }
    G.state = 'idle'; kept = false; intro = 0;
  };
  G.reset = G.release;
  G.dispose = () => { G.release(); swipe?.dispose(); ui?.box.remove(); attacks.dispose(); group.remove(root); };
  return G;
}

// prima il combattimento, poi la scena che c'era (l'eclissi): stessa interfaccia del gate, cosi' il portale non cambia
export function chainCombat(combat, next) {
  let phase = 'idle', portal = null;
  combat.onWin = () => { phase = 'next'; combat.handoff(); next.onHold(portal); };
  return {
    combat,
    get state() { return phase === 'combat' ? 'combat' : next.state; },
    get sigil() { return next.sigil; }, get stats() { return next.stats; }, get tune() { return next.tune; },
    openRoof: next.openRoof ? (ceiling) => next.openRoof(ceiling) : undefined,
    onHold(A) { portal = A; phase = 'combat'; combat.onHold(A); combat.start(); },
    begin() { next.begin?.(); },
    update(dt, camera, A) { combat.update(dt, camera); if (phase !== 'combat') next.update(dt, camera, A); },
    async prepare(renderer, camera, scene) { await next.prepare?.(renderer, camera, scene); await combat.prepare(renderer, camera, scene); },
    reset() { phase = 'idle'; combat.reset(); next.reset?.(); },
    release() { combat.release(); if (phase === 'combat') phase = 'idle'; next.release?.(); },
    dispose() { combat.dispose(); next.dispose?.(); },
  };
}
