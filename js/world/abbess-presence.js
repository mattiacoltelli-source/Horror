// LA BADESSA: la nuova suor Agnese degli scontri finali (duello, spavento finale, finale dell'onda). Modello nato dalle tavole (tools/badessa), katana in pugno.
// Stessa interfaccia di agnese-presence.js (reset/update/stop/state), cosi' le scene non cambiano. Pose tutte calcolate: le mani raggiungono il punto voluto (due ossa per braccio)
// e la lama ha una direzione vera. ?agnese=vecchia rimette la suora di prima.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';
import { loadAgnese, createAgnesePresence } from './agnese-presence.js';

export const ABBESS = !['vecchia', 'original'].includes(new URLSearchParams(globalThis.location?.search ?? '').get('agnese'));
let source;
async function loadAbbess() {
  source ??= new GLTFLoader().loadAsync('assets/models/badessa/badessa.glb').then((g) => {
    g.scene.traverse((o) => { if (!o.isMesh) return; o.frustumCulled = false; if (o.material.map) o.material.map.anisotropy = 4;
      if (o.name === 'occhi') { o.material = o.material.clone(); o.material.emissiveMap = o.material.map; o.material.emissive = new THREE.Color(1, .93, .86); o.material.emissiveIntensity = .3; } });   // gli occhi restano leggibili anche in ombra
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

const { clamp, smoothstep: smooth, lerp } = THREE.MathUtils, V = (x, y, z) => new THREE.Vector3(x, y, z), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// pose della mano destra nello spazio del petto: polso, direzione della lama, verso del filo
const pose = (w, b, e) => { const B = V(...b).normalize(), E = V(...e); E.addScaledVector(B, -E.dot(B)).normalize(); return { w: V(...w), q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(E, B, V(0, 0, 0).crossVectors(E, B))) }; };
const LOW = pose([-.315, -.245, .03], [-.16, -.8, .58], [0, -.55, -.8]), CHARGE = pose([-.27, .36, .06], [-.42, .86, -.3], [.2, .3, .93]), HIGH = pose([-.27, .45, .04], [-.4, .88, -.2], [.4, .2, .9]);
const HIT = pose([-.03, .2, .36], [-.22, .3, .93], [.62, -.78, .05]), END = pose([.19, -.13, .3], [.72, -.5, .48], [.5, -.86, 0]), SHEATH = pose([.27, -.105, .06], [-.16, .46, .87], [-.2, -.85, .45]);

export function createAbbessPresence({ root, container, view, reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false }) {
  const B = {}, rest = []; root.traverse((o) => { if (o.isBone) { B[o.name] = o; rest.push([o, o.position.clone()]); } });
  // braccio: lunghezze e direzioni a riposo; la mano a riposo ha la lama lungo +z e le dita lungo l'avambraccio
  const limb = (s, sx) => { const up = B['gomito' + s].position.clone(), lo = B['polso' + s].position.clone(), E = V(-.551 * sx, -.834, 0).normalize(), Z = V(0, 0, 1);
    return { sh: B['spalla' + s], el: B['gomito' + s], wr: B['polso' + s], a: up.length(), b: lo.length(), up: up.normalize(), lo: lo.normalize(), hand: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(E, Z, V(0, 0, 0).crossVectors(E, Z))).invert(), pole: V(-.7 * sx, -.5, -.6).normalize() }; };
  const R = limb('D', 1), L = limb('S', -1), t1 = V(), t2 = V(), t3 = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), eu = new THREE.Euler();
  const ik = (A, w, q) => {   // porta il polso in w (spazio del petto) e la mano nell'orientamento q
    const d = t1.copy(w).sub(A.sh.position), D = clamp(d.length(), .06, (A.a + A.b) * .999); d.normalize();
    const c = clamp((A.a * A.a + D * D - A.b * A.b) / (2 * A.a * D), -1, 1), p = t2.copy(A.pole).addScaledVector(d, -A.pole.dot(d)).normalize(), u = t3.copy(d).multiplyScalar(c).addScaledVector(p, Math.sqrt(1 - c * c));
    q1.setFromUnitVectors(A.up, u); A.sh.quaternion.copy(q1); const f = d.multiplyScalar(D).addScaledVector(u, -A.a).normalize();
    q2.setFromUnitVectors(A.lo, f); A.el.quaternion.copy(q1).invert().multiply(q2); A.wr.quaternion.copy(q2).invert().multiply(q3.copy(q).multiply(A.hand));
  };
  const rot = (n, x, y = 0, z = 0) => B[n].quaternion.multiply(q1.setFromEuler(eu.set(x, y, z)));
  const state = { active: false, time: 0, mode: 'watch', updates: 0, headYaw: 0, bodyYaw: 0, walk: 0, distance: 0, raise: 0, high: 0, strike: 0, resets: 0 };
  const pos = V(), prev = V(), eye = V(), w = V(), q = new THREE.Quaternion(), wl = V(), ql = new THREE.Quaternion();
  let speed = 0, lag = 0;
  const restore = () => { for (const [b, p] of rest) { b.position.copy(p); b.quaternion.identity(); } };
  const apply = (dt) => {
    restore(); const mode = state.mode, t = state.time, r = smooth(state.raise, 0, 1), k = state.strike, breath = reduced ? 0 : Math.sin(t * 1.25), ph = state.distance / (mode === 'rush' ? 1.9 : 1.15) * Math.PI * 2, wk = state.walk;
    // busto: a riposo dritto e fermo; in carica si butta avanti; nel taglio si avvita da destra a sinistra
    const coil = r * (1 - k), rush = mode === 'rush' ? r : 0;
    rot('ventre', .16 * rush + .02 * breath * .4 - .05 * coil + .2 * k, -.16 * coil + .28 * k); rot('petto', .1 * rush + .012 * breath - .06 * coil + .16 * k, -.14 * coil + .3 * k);
    if (wk > .01) { const s = Math.sin(ph), run = mode === 'rush' ? 1.5 : 1, a = .3 * run * wk; let fwd = 0;
      for (const [n, g] of [['D', 1], ['S', -1]]) { const h = -a * s * g, kn = Math.max(0, Math.sin(ph * 1 + (g > 0 ? 0 : Math.PI) - 1.9)) * .62 * run * wk; rot('anca' + n, h); rot('ginocchio' + n, kn); rot('piede' + n, -h * .6 - kn * .35); fwd = Math.max(fwd, -h); rot('telo' + n + '1', h * .3 + lag * .5); }
      B.bacino.position.y -= .02 * run * wk * (1 - Math.cos(ph * 2)) * .5; rot('bacino', 0, .07 * s * wk, 0); rot('petto', 0, -.1 * s * wk, 0); rot('teloF1', -fwd * .95 + lag * .2); }
    // stoffa: si muove solo se si muove lei (da ferma non svolazza)
    rot('teloF2', lag * .25); rot('teloB1', lag * .45); rot('teloB2', lag * .5); rot('teloD2', lag * .4); rot('teloS2', lag * .4); rot('velo1', lag * .3); rot('velo2', lag * .55);
    // mano destra e lama
    const up = q.copy(CHARGE.q).slerp(HIGH.q, state.high); w.copy(CHARGE.w).lerp(HIGH.w, state.high);
    if (k > 0) { const a = clamp(k / .5, 0, 1), b = clamp((k - .5) / .5, 0, 1); up.slerp(HIT.q, a).slerp(END.q, b); w.lerp(HIT.w, a).lerp(END.w, b); }
    ql.copy(LOW.q).slerp(q, r); q.copy(ql); wl.copy(LOW.w); wl.y += .004 * breath; wl.z += .035 * Math.sin(ph) * wk * (1 - r); w.lerpVectors(wl, w, r); if (r > 0 && r < 1) { w.x -= .13 * Math.sin(Math.PI * r); w.z += .16 * Math.sin(Math.PI * r); }
    if (mode === 'scare' && !reduced && k <= 0) { w.x += Math.sin(t * 71) * .004; w.y += Math.sin(t * 57) * .004; }
    ik(R, w, q);
    // mano sinistra: sempre sul fodero (davanti al viso coprirebbe la maschera)
    ik(L, SHEATH.w, SHEATH.q);
    rot('collo', .1 * coil, state.headYaw * .3); rot('testa', state.pitch * .8 - .1 * rush + .06 * k, state.headYaw * .7, state.tilt || 0);
  };
  return {
    state, mixer: null,
    reset(mode = 'watch') { Object.assign(state, { active: true, time: 0, mode, updates: 0, headYaw: 0, pitch: 0, tilt: 0, walk: 0, distance: 0, strike: 0, raise: mode === 'scare' ? 1 : mode === 'rush' ? .4 : 0, high: mode === 'scare' ? 1 : 0 }); state.resets++; container.getWorldPosition(prev); speed = lag = 0; state.bodyYaw = container.rotation.y; apply(0); },
    stop() { state.active = false; restore(); },
    update(dt, mode = 'watch') {
      if (!state.active || !(dt > 0) || !Number.isFinite(dt)) return;
      dt = Math.min(dt, .1); state.time += dt; state.mode = mode; state.updates++;
      container.getWorldPosition(pos); view.getWorldPosition(eye); const dx = eye.x - pos.x, dz = eye.z - pos.z, dist = Math.hypot(dx, dz), want = Math.atan2(dx, dz), expressive = mode === 'watch' || mode === 'approach';
      let go = pos.distanceTo(prev); prev.copy(pos); if (go > 1 || mode === 'dissolve') go = 0;
      if (expressive) { container.rotation.y += wrap(want - container.rotation.y) * (1 - Math.exp(-dt * 1.35)); state.bodyYaw = container.rotation.y; }
      const rel = wrap(want - container.rotation.y), ease = (r) => 1 - Math.exp(-dt * r);
      state.headYaw += (clamp(rel, -.6, .6) - state.headYaw) * ease(3); state.pitch = (state.pitch || 0) + (clamp(-Math.atan2(eye.y - (pos.y + 1.68), Math.max(.4, dist)), -.3, .3) - (state.pitch || 0)) * ease(4);
      state.tilt = reduced || !expressive ? 0 : -.11 * smooth(state.time, 1.1, 3.6);   // piega appena la testa, una volta sola
      state.raise = clamp(state.raise + (mode === 'rush' || mode === 'scare' ? dt / .24 : -dt / .7), 0, 1); state.high = clamp(state.high + (mode === 'scare' ? dt / .1 : -dt / .3), 0, 1); if (mode !== 'scare') state.strike = 0;
      state.distance += go; const v = go / dt; speed += (Math.min(v, 6) - speed) * ease(9); lag += (clamp(speed * .16, 0, .55) - lag) * ease(6);
      state.walk += ((mode === 'approach' || mode === 'rush' ? clamp(v / .55, 0, 1) : 0) - state.walk) * ease(10);
      apply(dt);
    },
  };
}
