// ECLISSE: il duello a tempo fermo del finale tradizionale (per ora solo nella versione di Alice; il finale dell'onda non c'entra).
// Il suo ultimo fendente rallenta: TIENI premuto e il tempo si ferma, le strappi la katana, tracci tre tagli col dito, il terzo le apre la maschera.
// Poi il tempo riparte e lei ti prende comunque. Se non premi o non tagli in tempo, il fendente continua come sempre.
// Lo guida scare.js: begin() -> update(dt) che torna 'fallito' o 'riuscito' -> snap() / end().
import * as THREE from 'three';
import { eclisse as FILTRO } from '../ui/eclisse-pass.js';
import { ORB, shader } from './eclipse-fx.js';
import { createHands } from '../world/hands.js';

const WINDOW = 2.8, HOLD = .45, FERMO = 2.1, CUT_TIME = [6, 4.5, 4.5], GAP = .55, MASK = 1.9, SNAP = .5;
const ROLL = 1.7;   // quanto la lama mostra il piatto
const DISC = .336;   // raggio del disco nero dentro l'immagine della sfera
const { clamp, lerp, smoothstep: ss } = THREE.MathUtils;
const NS = 'http://www.w3.org/2000/svg';

export function createEclisseDuello({ scene, camera, player, audio, lights, say, reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false }) {
  const E = { active: false, ready: false, phase: 'idle', step: 0, roots: [] };
  const world = new THREE.Group(); world.visible = false; scene.add(world);
  const fpv = new THREE.Group(); fpv.visible = false; camera.add(fpv);
  const hands = createHands(camera, ['spinta']);
  const orbMap = new THREE.TextureLoader().load('./assets/tex/eclisse/sfera.jpg'); orbMap.anisotropy = 4;
  const orb = (radius, order) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shader({ uMap: { value: orbMap }, uT: { value: 0 }, uPow: { value: 1.15 }, uA: { value: 1 } }, ORB,
      { depthTest: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    m.userData.size = radius / DISC; m.visible = false; m.frustumCulled = false; m.renderOrder = order; world.add(m); return m;
  };
  const sun = orb(.34, 7), face = orb(.05, 14);
  // polvere ferma a mezz'aria: e' quella che dice che il tempo si e' fermato
  const ND = 120, dustPos = new Float32Array(ND * 3);
  const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dustPos, 3)),
    new THREE.PointsMaterial({ color: 0xe8e2da, size: .009, transparent: true, opacity: 0, depthWrite: false, fog: false }));
  dust.frustumCulled = false; world.add(dust);

  // ---- quello che si prende dal suo modello ----
  let model = null, katana = null, mask = null, eyes = null, halves = [], bones = {};
  E.prepare = (root) => {
    if (!root || model === root) return;
    const k = root.getObjectByName('katana'), m = root.getObjectByName('maschera'), head = root.getObjectByName('testa'), chest = root.getObjectByName('petto');
    if (!k?.isMesh || !m?.isMesh || !head || !chest) return;   // con la suora di prima (?agnese=vecchia) il duello non c'e'
    model = root; katana = k; mask = m; eyes = root.getObjectByName('occhi'); bones = { head, chest };
    const mine = new THREE.Mesh(k.geometry, new THREE.MeshBasicMaterial({ map: k.material.map, color: 0x8d8780, fog: false }));
    const glow = new THREE.Mesh(k.geometry, new THREE.MeshBasicMaterial({ color: 0xffd9b0, transparent: true, opacity: .2, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    glow.scale.set(1.22, 1.22, 1.006); mine.frustumCulled = glow.frustumCulled = false; mine.renderOrder = 9; fpv.add(mine, glow);
    halves = [-1, 1].map((side) => {
      const mat = m.material.clone(); mat.side = THREE.DoubleSide;
      const uni = { uSide: { value: side }, uEdge: { value: 0 } };
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, uni);
        sh.vertexShader = 'varying float vLx;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLx = position.x;');
        sh.fragmentShader = 'varying float vLx; uniform float uSide, uEdge;\n' + sh.fragmentShader
          .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (vLx * uSide < 0.0) discard;')
          .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.rgb += vec3(1.0, .9, .75) * uEdge * (1.0 - smoothstep(0.0, .006, abs(vLx)));');
      };
      mat.customProgramCacheKey = () => 'mezza-maschera';
      const half = new THREE.Mesh(m.geometry, mat); half.position.copy(m.position); half.quaternion.copy(m.quaternion); half.scale.copy(m.scale);
      half.visible = false; half.frustumCulled = false; m.parent.add(half); half.userData = { side, uni, at: m.position.clone() }; return half;
    });
    E.roots = [world, fpv, ...halves, ...hands.roots];
    E.ready = true;
  };

  // ---- lo strato per il dito ----
  let ui = null, svg = null, label = null, el = {}, pointer = null, holding = false, stroke = null, trail = [];
  const node = (tag, attrs, parent = svg) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.appendChild(n); return n; };
  const set = (n, attrs) => { for (const k in attrs) n.setAttribute(k, attrs[k]); };
  const release = () => { pointer = null; holding = false; stroke = null; };
  const onDown = (e) => { e.preventDefault(); e.stopPropagation(); if (pointer !== null) return; pointer = e.pointerId; holding = true; try { ui.setPointerCapture(pointer); } catch (_) {} trail = [[e.clientX, e.clientY]]; stroke = { min: 1, max: 0, x: e.clientX, y: e.clientY }; sample(e.clientX, e.clientY); };
  const onMove = (e) => {
    e.stopPropagation(); if (e.pointerId !== pointer || !stroke) return;
    const x = e.clientX, y = e.clientY, n = Math.max(1, Math.ceil(Math.hypot(x - stroke.x, y - stroke.y) / 14)), x0 = stroke.x, y0 = stroke.y;
    for (let i = 1; i <= n && stroke; i++) sample(lerp(x0, x, i / n), lerp(y0, y, i / n));
    if (stroke) { stroke.x = x; stroke.y = y; } trail.push([x, y]); if (trail.length > 24) trail.shift();
  };
  const onUp = (e) => { e.stopPropagation(); if (e.pointerId === pointer) release(); };
  const onKey = (e) => { if (e.code === 'Space') { e.preventDefault(); holding = e.type === 'keydown'; } };
  const open = () => {
    ui = document.createElement('div'); ui.id = 'eclisse-ui';
    svg = document.createElementNS(NS, 'svg'); ui.appendChild(svg); label = document.createElement('p'); ui.appendChild(label);
    el = {
      time: node('circle', { r: 48, fill: 'none', stroke: 'rgba(255,255,255,.28)', 'stroke-width': 1.5 }),
      ring: node('circle', { r: 38, fill: 'rgba(0,0,0,.3)', stroke: 'rgba(255,255,255,.35)', 'stroke-width': 1 }),
      fill: node('circle', { r: 38, fill: 'none', stroke: '#fff', 'stroke-width': 4, 'stroke-linecap': 'round' }),
      guide: node('line', { stroke: 'rgba(255,255,255,.85)', 'stroke-width': 2, 'stroke-dasharray': '2 11', 'stroke-linecap': 'round' }),
      a: node('circle', { r: 13, fill: 'none', stroke: '#fff', 'stroke-width': 1.5 }), b: node('circle', { r: 13, fill: 'none', stroke: '#fff', 'stroke-width': 1.5 }),
      glow: node('polyline', { fill: 'none', stroke: 'rgba(190,20,20,.55)', 'stroke-width': 18, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
      core: node('polyline', { fill: 'none', stroke: '#fff', 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
      bar: node('line', { stroke: 'rgba(255,255,255,.55)', 'stroke-width': 2 }),
    };
    ui.addEventListener('pointerdown', onDown); ui.addEventListener('pointermove', onMove); ui.addEventListener('pointerup', onUp); ui.addEventListener('pointercancel', onUp);
    ui.addEventListener('contextmenu', (e) => e.preventDefault()); addEventListener('keydown', onKey); addEventListener('keyup', onKey); addEventListener('blur', release);
    document.body.appendChild(ui);
  };
  const close = () => { release(); trail = []; ui?.remove(); ui = null; removeEventListener('keydown', onKey); removeEventListener('keyup', onKey); removeEventListener('blur', release); };
  const show = (names) => { for (const k in el) el[k].style.display = names.includes(k) ? '' : 'none'; };

  // ---- i tre tagli: linee nello spazio davanti a lei, poi proiettate sullo schermo ----
  const P = new THREE.Vector3(), H = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3(0, 1, 0), T = new THREE.Vector3(), line = { ax: 0, ay: 0, bx: 0, by: 0, done: false };
  const toScreen = (v) => { T.copy(v).project(camera); return [clamp((T.x + 1) / 2, .1, .9) * innerWidth, clamp((1 - T.y) / 2, .1, .82) * innerHeight]; };
  const aimCut = (i) => {
    camera.updateMatrixWorld(true); model.updateMatrixWorld(true); R.setFromMatrixColumn(camera.matrixWorld, 0);
    bones.chest.getWorldPosition(P); bones.head.getWorldPosition(H); H.y += .1;
    const pt = (base, r, u) => new THREE.Vector3().copy(base).addScaledVector(R, r).addScaledVector(U, u);
    const [from, to] = [[pt(P, -.36, .34), pt(P, .34, -.4)], [pt(P, .36, .32), pt(P, -.34, -.42)], [pt(H, 0, .34), pt(H, 0, -.62)]][i];
    [line.ax, line.ay] = toScreen(from); [line.bx, line.by] = toScreen(to); line.done = false;
    const c = FILTRO.cuts[i], w = innerWidth, h = innerHeight;
    c.x = (line.ax + line.bx) / 2 / w; c.y = 1 - (line.ay + line.by) / 2 / h; c.a = Math.atan2(line.ay - line.by, line.bx - line.ax); c.len = Math.hypot(line.bx - line.ax, line.by - line.ay) / h * .72; c.k = 0;
  };
  // il dito deve percorrere gran parte della linea, in un solo gesto, in un verso o nell'altro
  const sample = (x, y) => {
    if (E.phase !== 'taglio' || line.done || !stroke) return;
    const dx = line.bx - line.ax, dy = line.by - line.ay, u = clamp(((x - line.ax) * dx + (y - line.ay) * dy) / Math.max(1, dx * dx + dy * dy), 0, 1);
    if (Math.hypot(x - line.ax - dx * u, y - line.ay - dy * u) > Math.max(48, innerWidth * .15)) return;
    stroke.min = Math.min(stroke.min, u); stroke.max = Math.max(stroke.max, u);
    if (stroke.max - stroke.min >= .66) line.done = true;
  };

  let ent = null, actor = null, ctx = null, drone = null, t = 0, clock = 0, hold = 0, strike0 = 0, dist = 1.62, fov0 = 68, swing = 9, swingDir = 1;
  const dir = new THREE.Vector3(), seen = new THREE.Vector3(), from = new THREE.Vector3(), restQ = new THREE.Quaternion(), swingQ = new THREE.Quaternion();
  const buzz = (p) => { try { navigator.vibrate?.(p); } catch (_) {} };
  restQ.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-.13, .8, -.58).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), ROLL));
  const placeKatana = (rise) => {
    const sw = swing < .32 ? Math.sin(Math.PI * swing / .32) : 0;
    fpv.position.set(.158 - .24 * sw + Math.sin(clock * 1.3) * .002, -.4 - .3 * (1 - rise) + .09 * sw + Math.cos(clock * 1.1) * .002, -.64 - .05 * sw);
    swingQ.setFromAxisAngle(T.set(0, 0, 1), swingDir * 1.7 * sw); fpv.quaternion.copy(swingQ).multiply(restQ);
  };

  E.warm = () => { if (E.ready) FILTRO.warm(scene, camera); };

  E.begin = (from_) => {
    ent = from_.ent; actor = from_.actor; dir.copy(from_.dir);
    E.active = true; E.phase = 'presa'; E.step = 0; t = 0; clock = 0; hold = 0; swing = 9; strike0 = actor.state.strike;
    dist = Math.hypot(ent.position.x - camera.position.x, ent.position.z - camera.position.z); fov0 = camera.userData.baseFov ?? 68;
    FILTRO.reset(); FILTRO.active = true;
    say?.reset?.(); audio.cut?.(.35); audio.eclisse?.('rallenta'); buzz(30);
    open(); show(['time', 'ring', 'fill']); label.textContent = 'TIENI PREMUTO';
  };

  const freeze = () => {
    E.phase = 'fermo'; t = 0; holding = false; show([]); label.textContent = '';
    audio.eclisse?.('fermo'); drone = audio.eclisse?.('bordone'); buzz([20, 60, 90]);
    world.visible = true; sun.visible = true;
    sun.position.set(ent.position.x + dir.x * .42, 1.68, ent.position.z + dir.z * .42);
    for (let i = 0; i < ND; i++) {
      const d = .55 + Math.random() * 1.7, side = (Math.random() - .5) * 1.1;
      dustPos[i * 3] = camera.position.x + dir.x * d - dir.z * side; dustPos[i * 3 + 1] = .5 + Math.random() * 1.9; dustPos[i * 3 + 2] = camera.position.z + dir.z * d + dir.x * side;
    }
    dust.geometry.attributes.position.needsUpdate = true;
  };
  const startCut = (i) => {
    E.phase = 'taglio'; E.step = i; t = 0; release(); trail = [];
    aimCut(i); show(['guide', 'a', 'b', 'glow', 'core', 'bar']); label.textContent = 'TAGLIA';
    set(el.guide, { x1: line.ax, y1: line.ay, x2: line.bx, y2: line.by }); set(el.a, { cx: line.ax, cy: line.ay }); set(el.b, { cx: line.bx, cy: line.by });
  };
  const struck = () => {
    const i = E.step; FILTRO.cuts[i].k = 2.6; FILTRO.flash = reduced ? .12 : .42;
    swing = 0; swingDir = line.bx > line.ax ? 1 : -1; show([]); label.textContent = ''; release(); trail = [];
    audio.eclisse?.('taglio'); buzz(45); if (!reduced) player.addShake(.35);
    t = 0; E.phase = i < 2 ? 'dopo' : 'maschera';
    if (i === 2) { mask.visible = false; if (eyes) eyes.visible = false; for (const h of halves) h.visible = true; face.visible = true; audio.eclisse?.('maschera'); buzz([60, 40, 140]); }
  };
  const openMask = (k) => {
    for (const h of halves) {
      const { side, uni, at } = h.userData; uni.uEdge.value = 2.4 * (1 - .6 * k);
      h.position.set(at.x + side * .072 * k, at.y - .014 * k, at.z + .03 * k); h.rotation.set(0, side * .38 * k, -side * .46 * k);
    }
  };
  // il sole nel volto segue la testa, anche mentre il fendente riprende
  const followFace = (k) => {
    if (!face.visible) return;
    bones.head.updateWorldMatrix(true, false); face.position.set(0, .095, .112); bones.head.localToWorld(face.position);
    face.quaternion.copy(camera.quaternion); face.scale.setScalar(face.userData.size * (.25 + .75 * k));
  };

  E.follow = (dt) => { if (!E.ready) return; clock += dt; face.material.uniforms.uT.value = clock; followFace(1); };

  E.update = (dt) => {
    if (!E.active) return null; t += dt; clock += dt; swing += dt;
    player.pitch += ((E.phase === 'presa' ? .08 : .02) - player.pitch) * Math.min(1, dt * 4);
    lights.override = E.phase === 'presa' ? 10 : 8;
    sun.material.uniforms.uT.value = face.material.uniforms.uT.value = clock; sun.quaternion.copy(camera.quaternion);
    if (trail.length && el.core) { const pts = trail.map((p) => p.join(',')).join(' '); el.core.setAttribute('points', pts); el.glow.setAttribute('points', pts); if (pointer === null) trail.shift(); } else if (el.core) { el.core.setAttribute('points', ''); el.glow.setAttribute('points', ''); }
    for (let i = 0; i < 3; i++) { const c = FILTRO.cuts[i]; if (c.k > 1) c.k = Math.max(1, c.k - dt * 5); }
    FILTRO.flash = Math.max(0, FILTRO.flash - dt * 2.6);

    if (E.phase === 'presa') {
      const k = Math.min(1, t / WINDOW);
      actor.state.strike = lerp(strike0, .2, 1 - (1 - k) ** 2); actor.update(dt * .1, 'scare');
      ent.position.set(camera.position.x + dir.x * dist, ent.position.y, camera.position.z + dir.z * dist);
      hold = holding ? hold + dt : Math.max(0, hold - dt * 1.5);
      FILTRO.mono = .3 * k + .4 * hold / HOLD; FILTRO.dark = .5 * k;
      const cx = innerWidth / 2, cy = innerHeight * .74, L = 2 * Math.PI * 38;
      set(el.ring, { cx, cy }); set(el.fill, { cx, cy, 'stroke-dasharray': `${L * Math.min(1, hold / HOLD)} ${L}`, transform: `rotate(-90 ${cx} ${cy})` });
      set(el.time, { cx, cy, 'stroke-dasharray': `${2 * Math.PI * 48 * (1 - k)} ${2 * Math.PI * 48}`, transform: `rotate(-90 ${cx} ${cy})` });
      if (hold >= HOLD) freeze(); else if (t >= WINDOW) return 'fallito';
      return null;
    }
    if (E.phase === 'fermo') {
      FILTRO.mono = lerp(FILTRO.mono, 1, Math.min(1, dt * 14)); FILTRO.dark = .72; if (t < .12) FILTRO.flash = reduced ? .1 : .55;
      sun.scale.setScalar(sun.userData.size * (.12 + .88 * ss(t, .15, 1.1))); dust.material.opacity = .8 * ss(t, .1, .7);
      if (!reduced) { camera.fov = fov0 - 4 * ss(t, 0, 1.6); camera.updateProjectionMatrix(); }
      // la mano entra, raggiunge la lama ferma e la strappa
      if (t > .55 && t < 1.3 && hands.ok()) {
        model.updateMatrixWorld(true); katana.localToWorld(seen.set(0, 0, .08)).project(camera);
        const k = ss(t, .55, 1.2); hands.show('spinta', { x: lerp(1.25, clamp(seen.x, -.6, .7) + .5, k), y: lerp(-1.7, clamp(seen.y, -.8, .2) - .42, k), w: .6, rot: -.05, light: .3 });
      }
      if (t >= 1.3 && katana.visible) { hands.hide(); katana.visible = false; fpv.visible = true; FILTRO.flash = reduced ? .1 : .5; audio.eclisse?.('presa'); buzz(70); }
      if (fpv.visible) placeKatana(ss(t, 1.3, 1.85));
      if (t >= FERMO) startCut(0);
      return null;
    }
    placeKatana(1);
    if (E.phase === 'taglio') {
      const left = Math.max(0, 1 - t / CUT_TIME[E.step]), y = innerHeight * .93, half = innerWidth * .2 * left;
      set(el.bar, { x1: innerWidth / 2 - half, x2: innerWidth / 2 + half, y1: y, y2: y });
      const pulse = 13 + Math.sin(clock * 6) * 2.5; el.a.setAttribute('r', pulse); el.b.setAttribute('r', pulse);
      if (line.done) struck(); else if (t >= CUT_TIME[E.step]) return 'fallito';
      return null;
    }
    if (E.phase === 'dopo') { if (t >= GAP) startCut(E.step + 1); return null; }
    if (E.phase === 'maschera') {
      const k = ss(t, .12, 1.3); openMask(k); followFace(k); FILTRO.dark = .72 + .18 * k; if (FILTRO.cuts[2].k <= 1) FILTRO.cuts[2].k = 1 - .82 * ss(t, .35, 1);
      if (t >= MASK) { E.phase = 'ritorno'; t = 0; audio.eclisse?.('ritorno'); }
      return null;
    }
    if (E.phase === 'ritorno') {
      const k = Math.min(1, t / SNAP); followFace(1);
      for (const c of FILTRO.cuts) c.k = 1 + 2 * k * k;
      FILTRO.flash = (reduced ? .25 : .92) * k ** 3;
      if (t >= SNAP) return 'riuscito';
    }
    return null;
  };

  const leave = () => {
    close(); E.active = false; E.phase = 'idle'; FILTRO.reset(); drone?.stop(); drone = null; hands.hide(); fpv.visible = false; sun.visible = false; dust.material.opacity = 0;
    if (katana) katana.visible = true;   // il tempo riparte: la katana e' di nuovo sua
    camera.fov = fov0; camera.updateProjectionMatrix();
  };
  // duello riuscito: tutto torna com'era tranne la maschera spaccata e il sole al posto del volto
  E.snap = () => { leave(); };
  E.end = () => {
    if (E.active) { leave(); audio.unmute?.(); }
    if (mask) mask.visible = true; if (eyes) eyes.visible = true; for (const h of halves) h.visible = false; face.visible = false; world.visible = false; FILTRO.reset();
  };
  return E;
}
