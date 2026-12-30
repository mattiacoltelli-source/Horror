// I quattro personaggi dietro la stessa interfaccia, cosi' l'arena non deve sapere come e' fatto ognuno.
// load(id) -> { id, name, body, moves, play(mossa, secondi), update(dt, camera), move, t, feet(), weapon(k, out), ... }
// body e' il gruppo che l'arena sposta e gira: tutti guardano verso +Z, la loro destra e' -X, metri.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';

import { CREATURE, LOAD_CREATURE } from './creature.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Chi sono. attacks: hits = quando il colpo arriva (secondi), at = dov'e' l'arma in quell'istante (x, z, misurati sul modello), dmg, end = da quando puo' agire di nuovo;
// ring = il colpo numero n e' un'onda a terra che non si para; pull = risucchia (da quando, fino a quando, fino a che distanza); heavy = troppo pesante per pararlo. far = oltre questa distanza corre; dash = la corsa finisce dentro il colpo, da quel secondo.
export const ROSTER = {
  boia: { name: 'Il Boia', hp: 120, walk: 'walk', run: 'run', parry: ['parry', .3], hurt: 'hit', death: 'death', win: 'threat', far: 3.4,
    attacks: { colpo: { hits: [1.86], at: [-.1, 1.71], dmg: 26, end: 3.0, heavy: true }, slashH: { hits: [1.08], at: [-.12, 2.1], dmg: 17, end: 1.9 }, slashV: { hits: [1.17], at: [-.12, 2.1], dmg: 19, end: 2.0 }, thrust: { hits: [.79], at: [0, 1.9], dmg: 15, end: 1.4 } } },
  agnese: { name: 'Suor Agnese', hp: 92, walk: 'passo', run: 'carica', parry: ['parata', .2], hurt: 'colpita', death: 'caduta', win: 'rinfodero', intro: 'estrazione', far: 2.7,
    attacks: { fendente: { hits: [.94], at: [-.1, 1.4], dmg: 15, end: 1.75, dash: .62 }, taglio: { hits: [.87], at: [-.1, 1.4], dmg: 13, end: 1.7 } } },
  voidblade: { name: 'The Voidblade', hp: 112, walk: 'walk', run: 'walk', parry: ['guard', .33], hurt: 'hit', death: 'death', win: 'lightning', far: 99,
    attacks: { slash: { hits: [.8], at: [0, 1.69], dmg: 18, end: 1.6 }, slam: { hits: [.94], at: [0, 1.8], dmg: 24, end: 2.1 }, blackhole: { hits: [1.5, 2.15], at: [.8, 3.1], dmg: 9, end: 2.9, pull: [.9, 2.4, 2.3] } } },
  valchiria: { name: 'La Valchiria', hp: 104, walk: 'walk', run: 'run', parry: ['parry', .3], hurt: 'hit', death: 'death', win: 'idle', far: 3.0,
    attacks: { slash: { hits: [.81], at: [0, .92], dmg: 15, end: 1.7 }, chop: { hits: [1.24], at: [.4, .84], dmg: 20, end: 2.2 }, spin: { hits: [.81], at: [.05, 1.36], dmg: 16, end: 1.9 }, charge: { hits: [2.45, 3.17], at: [0, .92], dmg: 13, end: 3.7 }, slam: { hits: [1.9, 2.9], at: [.25, .85], dmg: 12, end: 4.2, ring: 1 } } },
  ...CREATURE,
};

// ---- interfaccia comune: pezzi uguali per tutti
function wrap(id, o) {
  const body = new THREE.Group(); body.name = id; body.add(o.group);
  const a = V(), b = V();
  const at = (bone, out) => body.worldToLocal(bone.getWorldPosition(out));
  body.traverse((m) => { if (m.isMesh && !m.material?.transparent && m.material?.blending !== THREE.AdditiveBlending) m.castShadow = true; });
  return Object.assign(o, { id, ...ROSTER[id], body, feet() { const r = at(o.bones[0], a), l = at(o.bones[1], b); return [r.z, r.y, l.z, l.y]; }, spot: (out) => o.chest.getWorldPosition(out) });
}
const pick = (root, ...names) => names.map((n) => { const f = root.getObjectByName(n); if (!f) throw new Error('osso mancante: ' + n); return f; });

const LOAD = {
  async boia() {
    const { createBoia, ANIMS } = await import('../../js/world/boia/boia.js'), b = createBoia({ glow: 0x161616 }); await b.ready;
    const [footR, footL, chest, sword] = pick(b.group, 'footR', 'footL', 'chest', 'spada'); sword.children[0].geometry.computeBoundingBox(); const top = sword.children[0].geometry.boundingBox.min.y;
    return wrap('boia', { group: b.group, bones: [footR, footL], chest, moves: Object.fromEntries(Object.entries(ANIMS).map(([k, m]) => [k, { label: m.name, dur: m.len || 0 }])),
      get move() { return b.current; }, get t() { return b.t; }, play(n) { b.play(n); if (ANIMS[n].loop && !['ready', 'low', 'lean', 'crouch'].includes(n)) b.t = 60; },
      update(dt, _c, back) { if (back) b.t -= 2 * dt; b.update(dt); }, weapon: (k, out) => sword.localToWorld(out.set(0, top * k, 0)) });
  },

  async agnese() {
    const { createSwordsman, MOVES } = await import('../../js/world/abbess-moves.js'), { shapeAbbess } = await import('../../js/world/abbess-shape.js');
    // le mosse che le servono solo qui: passo a lama fuori, parata, colpo subito, caduta. Stesso formato della tavola di abbess-moves.js, che resta com'e'
    const G = MOVES.guardia.keys[0][1], g = (o) => ({ ...G, ...o });
    const passo = (dz, sz, dy, sy, bob) => g({ D: [-.115, dz, dy, -.06, dy * 2], S: [.115, sz, sy, .22, .3 + sy * 2], h: [0, .07 + bob, .05] });
    MOVES.passo ??= { armed: true, loop: true, keys: [[0, passo(.12, -.02, 0, 0, 0)], [.14, passo(.27, -.10, .045, 0, .012)], [.3, passo(.4, -.19, 0, 0, .02)], [.44, passo(.32, -.17, 0, .035, .008)], [.62, passo(.22, .06, 0, 0, 0)], [.8, passo(.12, -.02, 0, 0, 0)]] };
    const P = g({ s: [-.05, .40, .40], a: 6, p: 26, h: [0, .1, .0], hr: [0, -.14, 0], v: [.02, .02, 0], c: [.0, .04, 0], g: .5 });
    MOVES.parata ??= { armed: true, keys: [[0, G], [.2, P], [.3, { ...P, s: [-.045, .39, .33], h: [0, .14, -.05], v: [-.05, .02, 0], c: [-.06, .04, 0], S: [.125, -.24, 0, .3, .4] }], [.62, { ...P, S: [.125, -.24, 0, .3, .4] }], [.95, { ...P, S: [.12, -.2, 0, .26, .36] }], [1.35, G]] };
    MOVES.colpita ??= { armed: true, keys: [[0, G], [.12, g({ s: [-.10, .16, .36], a: 38, h: [0, .10, -.09], hr: [-.10, .12, .03], v: [-.13, .10, .03], c: [-.16, .12, 0], S: [.13, -.27, 0, .3, .4], g: .5 })], [.42, g({ s: [-.05, .12, .40], a: 70, h: [0, .16, -.03], hr: [.10, .02, 0], v: [.14, 0, 0], c: [.14, 0, 0], S: [.13, -.27, 0, .3, .5], n: .2, g: .3 })], [1.15, G]] };
    const K = { D: [-.13, .20, 0, -.05, .0], S: [.13, -.30, 0, .1, 1.05] };
    MOVES.caduta ??= { armed: true, keys: [[0, G], [.25, g({ s: [-.10, .16, .36], a: 40, h: [0, .10, -.08], hr: [-.10, .1, 0], v: [-.12, .06, 0], c: [-.14, .08, 0], S: [.13, -.26, 0, .25, .5], g: .4 })],
      [1.0, g({ ...K, s: [-.04, .14, .44], a: 95, h: [0, .40, -.02], hr: [.06, 0, 0], v: [.10, 0, 0], c: [.10, 0, 0], n: .1, g: .3 })], [2.0, g({ ...K, s: [0, .06, .46], a: 112, h: [0, .47, -.04], hr: [.14, 0, 0], v: [.24, 0, 0], c: [.24, 0, .03], n: .35, g: .25 })], [2.9, g({ ...K, s: [0, .03, .46], a: 114, h: [0, .49, -.04], hr: [.16, 0, 0], v: [.28, 0, 0], c: [.30, 0, .04], n: .45, g: .25 })]] };
    const { scene: nun } = await new GLTFLoader().loadAsync('assets/models/badessa/badessa.glb');
    nun.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.receiveShadow = true; if (o.material.map) o.material.map.anisotropy = 4; } });
    shapeAbbess(nun);
    const F = createSwordsman(nun), S = F.state, [r, l, chest] = pick(nun, 'piedeD', 'piedeS', 'petto'), hilt = V();
    const NAMES = { guardia: 'Guardia', quiete: 'Riposo', camminata: 'Cammina', passo: 'Avanza in guardia', carica: 'Carica', estrazione: 'Estrai', rinfodero: 'Rinfodera', fendente: 'Fendente', taglio: 'Taglio', parata: 'Parata', colpita: 'Colpo subito', caduta: 'Caduta' };
    let held = false; F.jump('quiete'); F.update(1 / 60);
    return wrap('agnese', { group: nun, bones: [r, l], chest, moves: Object.fromEntries(Object.entries(NAMES).map(([k, label]) => [k, { label, dur: ['guardia', 'quiete', 'camminata', 'passo', 'carica'].includes(k) ? 0 : F.duration(k) }])),
      get move() { return S.move; }, get t() { return S.time; }, get armed() { return S.armed; }, idle: () => (S.armed ? 'guardia' : 'quiete'),
      play(n, from = 0) { held = n === 'caduta'; F.jump(n, from, n === 'camminata' ? .4 : from ? .12 : .16); if (n === 'camminata') S.armed = false; if (n === 'carica') S.armed = true; },
      update(dt, _c, back) { if (held && S.time + dt > 2.88) return F.hold(2.88, dt); if (back) { S.time -= 2 * dt; if (S.time < 0) S.time += F.duration(S.move); } F.update(dt); },
      weapon: (k, out) => { hilt.copy(F.tip).addScaledVector(F.blade, -.68 * (1 - k)); return nun.localToWorld(out.copy(hilt)); } });
  },

  async voidblade() {
    const [{ createVoidblade, MOVES, mix, track }, { createVoidFx }] = await Promise.all([import('../voidblade/voidblade.js'), import('../voidblade/fx.js')]);
    // colpo subito e caduta: aggiunti solo per costruire questo cavaliere, poi tolti (l'avatar vuole la tavola originale)
    const I = MOVES.idle.pose(0), p = (o) => ({ ...I, ...o }), ST = { footL: [.24, .1, .14], footR: [-.26, .1, -.26], yawL: .3, yawR: -.6, kneeL: [.4, 0, 1], kneeR: [-.5, 0, 1] };
    const back = p({ ...ST, hips: [0, .91, -.13], hr: [-.05, .12, 0], sp: [-.2, .14, .05], ch: [-.16, .14, 0], head: [-.26, .12, .1], handR: [-.58, 1.02, .08], handL: [.62, 1.18, .24], blade: [.35, -.72, .6], capeB: .3 });
    const kn = { footL: [.2, .16, -.42], footR: [-.2, .16, -.42], yawL: .15, yawR: -.15, kneeL: [.2, -1, .6], kneeR: [-.2, -1, .6] };
    MOVES.hit = { label: 'Colpo subito', dur: 1.2, pose: track([[0, I], [.13, back, 'out'], [.48, p({ ...ST, hips: [0, .86, -.08], sp: [.18, 0, 0], ch: [.08, 0, 0], head: [.22, 0, 0], handR: [-.5, .92, .16], handL: [.48, 1.02, .24], blade: [.45, -.72, .52], capeB: .2 })], [1.2, I]]) };
    const down = p({ ...kn, hips: [0, .5, -.05], sp: [.14, 0, 0], ch: [.08, 0, 0], head: [.28, 0, .06], handR: [-.46, .56, .26], handL: [.42, .56, .2], blade: [.6, -.3, .74], capeB: .3 });
    MOVES.death = { label: 'Caduta', dur: 3.2, pose: track([[0, I], [.3, p({ ...back, hips: [0, .93, -.08] }), 'out'], [1.2, down, 'in'], [2.4, p({ ...down, hips: [0, .47, -.03], sp: [.44, 0, .06], ch: [.26, 0, 0], head: [.52, 0, .16], handR: [-.42, .3, .46], handL: [.34, .26, .42], blade: [.6, -.16, .78] })], [3.2, p({ ...down, hips: [0, .46, -.03], sp: [.5, 0, .07], ch: [.3, 0, 0], head: [.6, 0, .2], handR: [-.42, .27, .47], handL: [.34, .22, .43], blade: [.6, -.13, .79] })]]) };
    const LIST = { ...MOVES }, knight = await createVoidblade(); delete MOVES.hit; delete MOVES.death;
    const mixer = new THREE.AnimationMixer(knight.group), act = Object.fromEntries(Object.entries(knight.clips).map(([k, c]) => [k, mixer.clipAction(c)]));
    knight.sword.traverse((o) => { if (o.isMesh && o.material.name === 'lama') o.castShadow = true; });
    let move = 'idle', cur = act.idle, t = 0, clock = 0, rise = 0, want = 0, titan = null, inner = null; cur.play();
    const o = wrap('voidblade', { group: knight.group, bones: [knight.bones.footR, knight.bones.footL], chest: knight.bones.chest, moves: Object.fromEntries(Object.entries(LIST).map(([k, m]) => [k, { label: m.label, dur: ['idle', 'walk'].includes(k) ? 0 : m.dur }])),
      get move() { return move; }, get t() { return t; },
      play(n) { const next = act[n], loop = n === 'idle' || n === 'walk'; next.reset(); next.timeScale = 1; next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce); next.clampWhenFinished = true; next.play(); if (next !== cur) cur.crossFadeTo(next, .18, false); cur = next; move = n; t = 0; },
      update(dt, _c, back) {
        t += dt; clock += dt; if (LIST[move].dur && move !== 'idle' && move !== 'walk' && move !== 'death' && t > LIST[move].dur) o.play('idle');
        cur.timeScale = back ? -1 : 1; mixer.update(dt); knight.update(clock); rise = THREE.MathUtils.clamp(rise + (want ? dt / 1.4 : -dt / .7), 0, 1);
        o.body.updateMatrixWorld(true); const known = MOVES[move] ? move : 'idle', at = t % LIST[move].dur; titan?.update(clock, rise * rise * (3 - 2 * rise), known, at); fx.update(dt, move, at, inner);
      },
      weapon: (k, out) => knight.tip(out, .16 + 1.12 * k),
      async avatar(on = !want) { want = on ? 1 : 0; if (on && !titan) { titan = await (await import('../voidblade/titan.js')).createTitan(); titan.group.position.z = -1.05; o.body.add(titan.group); inner = near(titan); } return want; }, get tall() { return rise; } });
    // gli effetti ragionano nello spazio in cui il cavaliere sta fermo: qui quello spazio e' body, che si sposta e gira
    const local = (v) => o.body.worldToLocal(v), hand = (h) => ({ getWorldPosition: (v) => local(h.getWorldPosition(v)) });
    const near = (x) => ({ group: x.group, tip: (...a) => local(x.tip(...a)), bones: x.bones && { handL: hand(x.bones.handL) }, hand: x.hand && hand(x.hand) });
    const fx = createVoidFx(o.body, near(knight)); return o;
  },

  async valchiria() {
    const [{ createValchiria }, { createRuneFx }] = await Promise.all([import('../valchiria/valchiria.js'), import('../valchiria/effetti.js')]);
    const v = createValchiria({ base: 'labs/valchiria/' }); await v.ready;
    const [footR, footL, chest] = pick(v.group, 'footR', 'footL', 'chest'), o = wrap('valchiria', { group: v.group, bones: [footR, footL], chest, moves: Object.fromEntries(Object.entries(v.anims).map(([k, m]) => [k, { label: m.name, dur: m.len || 0 }])),
      get move() { return v.current; }, get t() { return v.t; }, play(n) { v.play(n); if (n === 'walk' || n === 'run') v.t = 72; },
      update(dt, camera, back) { if (back) v.t -= 2 * dt; v.update(dt); fx.update(dt, camera); }, weapon: (k, out) => v.group.localToWorld(v.point(.33 * k, .2 * k, out)) });
    const fx = createRuneFx(v); o.body.add(fx.group); return o;
  },
};
const cache = {};
Object.assign(LOAD, LOAD_CREATURE);
export const load = (id) => (cache[id] ??= LOAD[id]().catch((e) => { delete cache[id]; throw e; }));
