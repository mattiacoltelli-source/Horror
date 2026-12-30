// LA BADESSA: la nuova suor Agnese degli scontri finali (duello, spavento finale, finale dell'onda). Modello nato dalle tavole (tools/badessa), katana in pugno.
// Stessa interfaccia di agnese-presence.js (reset/update/stop/state) piu' play(mossa) e speed; i movimenti sono in abbess-moves.js. ?agnese=vecchia rimette la suora di prima.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';
import { loadAgnese, createAgnesePresence } from './agnese-presence.js';
import { createSwordsman, shorten, MOVES, WALK } from './abbess-moves.js';
import { shapeAbbess } from './abbess-shape.js';

export const ABBESS = !['vecchia', 'original'].includes(new URLSearchParams(globalThis.location?.search ?? '').get('agnese'));
let source;
async function loadAbbess() {
  source ??= new GLTFLoader().loadAsync('assets/models/badessa/badessa.glb').then((g) => {
    g.scene.traverse((o) => { if (!o.isMesh) return; o.frustumCulled = false; if (o.material.map) o.material.map.anisotropy = 4;
      if (o.name === 'occhi') { o.material = o.material.clone(); o.material.emissiveMap = o.material.map; o.material.emissive = new THREE.Color(1, .93, .86); o.material.emissiveIntensity = .3; } });   // gli occhi restano leggibili anche in ombra
    shorten(g.scene);
    shapeAbbess(g.scene);   // le copie qui sotto condividono la geometria
    return g;
  }).catch((e) => { source = null; throw e; });
  const g = await source, scene = g.scene.clone(true), pairs = new Map();
  const pair = (a, b) => { pairs.set(a, b); for (let i = 0; i < a.children.length; i++) pair(a.children[i], b.children[i]); }; pair(g.scene, scene);
  g.scene.traverse((o) => { if (!o.isSkinnedMesh) return; const s = o.skeleton.clone(); s.bones = o.skeleton.bones.map((b) => pairs.get(b)); pairs.get(o).bind(s, o.bindMatrix); });
  return { scene, animations: [], abbess: true };
}
// chi compare negli scontri: la Badessa; se il suo modello non arriva, la suora di prima
export const loadBoss = () => (ABBESS ? loadAbbess().catch((e) => { console.warn('Badessa non disponibile, resta suor Agnese', e); return loadAgnese(); }) : loadAgnese());
export const createBossPresence = (o) => (o.root.getObjectByName('katana') ? createAbbessPresence(o) : createAgnesePresence(o));

const { clamp, smoothstep: smooth } = THREE.MathUtils, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// il fendente del finale, comandato dalla scena: strike 0 = lama caricata sopra la testa, .5 = il colpo arriva, oltre = secondi dopo il colpo (resta giu', poi si raddrizza)
const LOADED = .72, HIT = MOVES.fendente.hit, swingTime = (k) => (k < .5 ? LOADED + (HIT - LOADED) * k * 2 : HIT + (k - .5));
// suoni delle mosse che fa da sola (nel finale li suona la scena): [mossa, secondo, suono]
const SOUNDS = [['estrazione', .88, 'draw'], ['fendente', .82, 'swing'], ['taglio', .76, 'swing'], ['rinfodero', 1.05, 'sheath']];

export function createAbbessPresence({ root, container, view, audio, reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false }) {
  const F = createSwordsman(root), M = F.state, state = { active: false, time: 0, mode: 'watch', updates: 0, bodyYaw: 0, strike: 0, resets: 0, moves: F };
  const pos = new THREE.Vector3(), eye = new THREE.Vector3(), scale = new THREE.Vector3(); let foot = 0;
  const run = (dt) => {
    const move = M.move, t0 = M.time; F.update(dt);
    if (M.move === move) for (const [m, at, sound] of SOUNDS) if (m === move && t0 < at && M.time >= at) audio?.sword?.(sound);
    if (M.move === 'camminata') { const step = Math.floor(M.time / WALK.cycle * 2); if (step !== foot && M.speed > .3) audio?.heavyStep?.(container.position, .45); foot = step; }
  };
  return {
    state, mixer: null,
    // metri al secondo a cui la scena deve spostarla perche' i piedi non scivolino (0 quando non cammina)
    get speed() { return M.speed * root.scale.z; },
    // armed: compare gia' con la lama fuori
    reset(mode = 'watch', _signature, armed = false) {
      Object.assign(state, { active: true, time: 0, mode, updates: 0, strike: 0 }); state.resets++; state.bodyYaw = container.rotation.y; M.lookX = M.lookY = M.breath = 0; M.armed = armed;
      F.jump(mode === 'rush' || mode === 'scare' ? 'carica' : armed ? 'guardia' : 'quiete');
    },
    stop() { state.active = false; F.jump('quiete'); M.armed = false; },
    // chiede una mossa (estrazione, fendente, rinfodero): parte appena finisce quella in corso
    play(name) { if (state.active) F.play(name); },
    update(dt, mode = 'watch') {
      if (!state.active || !(dt > 0) || !Number.isFinite(dt)) return;
      dt = Math.min(dt, .1); state.time += dt; state.mode = mode; state.updates++;
      container.getWorldPosition(pos); view.getWorldPosition(eye); const dx = eye.x - pos.x, dz = eye.z - pos.z, dist = Math.hypot(dx, dz), want = Math.atan2(dx, dz), ease = (r) => 1 - Math.exp(-dt * r);
      if (mode === 'watch' || mode === 'approach') { container.rotation.y += wrap(want - container.rotation.y) * ease(1.6); state.bodyYaw = container.rotation.y; }
      const near = smooth(dist, .5, 1.4); M.lookY += (clamp(wrap(want - container.rotation.y), -.6, .6) * near - M.lookY) * ease(4); M.lookX += (clamp(-Math.atan2(eye.y - (pos.y + 1.68 * root.scale.y), Math.max(.4, dist)), -.3, .3) * near - M.lookX) * ease(4);
      if (mode === 'scare') { if (state.strike > 0) { if (M.move !== 'fendente') F.jump('fendente', LOADED, .12); F.hold(swingTime(state.strike), dt); } else { if (M.move !== 'carica') F.jump('carica', 0, .12); run(dt); } return; }
      if (mode === 'rush') { if (M.move !== 'carica') F.jump('carica', 0, .12); } else if (M.move === 'carica') F.jump('guardia', 0, .25);
      if (mode === 'approach') F.play('camminata'); else if (M.move === 'camminata' && !M.queue.length) F.stop();
      run(mode === 'dissolve' ? dt * (reduced ? .15 : .35) : dt);
    },
  };
}
