// L'avatar gravitazionale del Voidblade: un colosso spettrale con corna, costole, un buco nero nel petto e la sua lama.
// createTitan() -> { group, core, update(t, rise) }. In origine il terreno; e' alto circa 5 m e va messo dietro il cavaliere.
import * as THREE from 'three';
import { createMaterials, loft, tube, add, bake, helmet, pauldron, sword, MOVES, ik, limbQ, basisQ, euler, track } from './voidblade.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;

// Le pose dell'avatar, una per mossa del cavaliere (stessi nomi e stesse durate). Coordinate dell'avatar: spalle a (+-.82, 2.66, 0).
// R, L = polsi; blade = direzione della lama; two = sinistra sull'impugnatura; armed = lama in pugno; lean = inclinazione del busto.
const BASE = { pos: [0, 0, 0], lean: [0, 0, 0], head: [.08, 0, 0], R: [-1.45, 1.7, .75], eR: [-1, -.2, -.6], L: [1.55, 1.45, .6], eL: [1, -.1, -.6], blade: [.12, -.99, .1], up: [0, 0, 1], two: 0, armed: 1 };
const P = (o) => ({ ...BASE, ...o });
const REST_POSE = P({});
const EMERGE = P({ lean: [.3, 0, 0], head: [.12, 0, 0], R: [-1.75, 1.45, .95], L: [1.75, 1.45, .95], armed: 0 });
const HIGH = P({ lean: [-.06, .15, 0], R: [-1.75, 3.5, .2], eR: [-1, -.3, -.3], L: [1.7, 1.7, .7], blade: [.6, .8, 0], up: [0, 0, 1] });
const BACK = P({ lean: [-.08, -.5, 0], head: [.1, .4, 0], R: [-1.05, 3.3, .1], eR: [-1, -.4, -.2], two: 1, blade: [.75, .55, -.36], up: [0, 0, 1] });
const SWEEP = P({ lean: [.24, .42, 0], head: [.1, -.3, 0], R: [.05, 2.0, 1.25], eR: [-1, -.3, 0], two: 1, blade: [.93, -.2, .3], up: [0, 1, 0] });
const OVER = P({ lean: [-.18, 0, 0], head: [.05, 0, 0], R: [-.62, 3.75, .15], eR: [-1, .1, .4], L: [.2, 3.6, .15], two: 1, blade: [-.15, .62, -.76], up: [0, 1, .6] });
const PLUNGE = P({ lean: [.42, -.12, 0], head: [-.22, 0, 0], R: [-1.25, 2.2, 1.45], eR: [-1, .2, -.3], two: 1, blade: [-.1, -.96, .26], up: [0, .26, .97] });
const VORTEX = P({ lean: [.08, -.3, 0], head: [.1, .25, 0], R: [-1.7, 1.55, .35], L: [1.3, 2.15, 1.35], eL: [1, -.6, -.2], blade: [-.35, -.93, .1] });
const WARD = P({ lean: [.1, 0, 0], head: [.16, 0, 0], R: [-.75, 2.05, 1.1], eR: [-1, -.7, -.1], two: 1, blade: [.72, .66, .2], up: [-.66, .72, 0] });
const still = (dur) => (t) => { const b = Math.sin(t / dur * PI * 2); return { ...REST_POSE, R: [-1.45, 1.7 + b * .05, .75], L: [1.55, 1.45 - b * .06, .6] }; };
const POSES = {
  idle: still(4),
  walk: (t) => { const b = Math.sin(t / 1.2 * PI * 2); return P({ lean: [.1, b * .08, 0], R: [-1.45, 1.7, .75 + b * .12], L: [1.55, 1.45, .6 - b * .3] }); },
  slash: track([[0, REST_POSE], [.6, BACK], [.82, P({ lean: [.12, 0, 0], R: [-.9, 2.5, 1.3], eR: [-1, -.3, 0], two: 1, blade: [.1, .15, .98], up: [0, 1, 0] }), 'in'], [1.05, SWEEP, 'out'], [1.55, SWEEP], [2.2, REST_POSE]]),
  lightning: track([[0, REST_POSE], [.35, P({ lean: [.12, 0, 0] })], [.95, HIGH, 'out'], [2.3, HIGH], [3, REST_POSE]]),
  blackhole: track([[0, REST_POSE], [.4, P({ lean: [0, .3, 0], L: [1.2, 1.9, -.2] })], [.85, VORTEX, 'out'], [2.5, VORTEX], [3.2, REST_POSE]]),
  slam: track([[0, REST_POSE], [.7, OVER], [.92, PLUNGE, 'in'], [2.1, PLUNGE], [2.8, REST_POSE]]),
  guard: track([[0, REST_POSE], [.35, WARD, 'out'], [1.6, WARD], [2.2, REST_POSE]]),
  summon: track([[0, EMERGE], [1.4, EMERGE], [2.3, P({ lean: [-.08, 0, 0], R: [-1.8, 2.5, .6], L: [1.8, 2.5, .6], armed: 0 }), 'out'], [2.9, P({ R: [-1.8, 2.5, .6], L: [1.8, 2.5, .6], armed: 0 })], [4, REST_POSE]]),
};

export function createTitan() {
  const M = createMaterials(), group = new THREE.Group(); group.name = 'avatar';
  M.steel.color.set(0x55404a); M.steel.emissive.set(0x3a0610); M.dark.color.set(0x2a1a22); M.dark.emissive.set(0x22030a);
  const ghost = Object.assign(new THREE.MeshStandardMaterial({ color: 0x1c0208, emissive: 0x6e0a18, transparent: true, opacity: .7, depthWrite: false, roughness: 1 }), { name: 'spettro' });
  // solo a schermo (nel .glb resta un materiale trasparente semplice): bordi accesi, fumo che sale, dissolto verso terra
  const smoke = { value: 0 };
  ghost.onBeforeCompile = (sh) => { sh.uniforms.uSmoke = smoke;
    sh.vertexShader = 'varying vec3 vSpec;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n vSpec=(modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = 'uniform float uSmoke;varying vec3 vSpec;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),1.6);
      float n=sin(vSpec.x*7.+sin(vSpec.y*5.-uSmoke*2.))*sin(vSpec.y*6.-uSmoke*3.1+vSpec.z*4.)*.5+.5;
      gl_FragColor.rgb=vec3(.075,.008,.03)+vec3(.95,.03,.1)*(rim*.8+n*n*n*.28);
      gl_FragColor.a=clamp(.55+rim*.4+n*.15,0.,.95)*smoothstep(.15,1.7,vSpec.y+n*.45);`); };
  const part = (name, parent, pos) => { const g = new THREE.Group(); g.name = name; g.position.set(...pos); parent.add(g); return g; };
  // il busto ruota attorno alla vita: 'perno' porta la rotazione, 'torso' rimette l'origine a terra
  const pivot = part('perno', group, [0, 1.4, 0]), torso = part('torso', pivot, [0, -1.4, 0]);
  add(torso, loft([[.1, .06, .05], [.8, .22, .17], [1.4, .3, .22], [2.1, .55, .3], [2.55, .78, .34], [2.85, .5, .28], [3.02, .2, .18]], 12), ghost);
  for (let i = 0; i < 5; i++) {   // costole
    const y = 2.62 - i * .19, w = .56 - i * .065;
    for (const s of [-1, 1]) add(torso, tube([[s * .05, y - .1, .4 - i * .012], [s * w * .5, y - .02, .4 - i * .02], [s * w, y + .07, .24], [s * w * 1.04, y + .12, .02]], .036 - i * .003, 5), M.steel);
  }
  add(torso, tube([[0, 2.72, .36], [0, 1.6, .32], [0, 1.25, .2]], .05, 6), M.dark);
  const core = part('nucleo', torso, [0, 2.28, .46]);
  add(core, new THREE.SphereGeometry(.17, 24, 16), M.void);
  add(core, new THREE.TorusGeometry(.215, .026, 8, 40), M.glow);
  add(core, new THREE.TorusGeometry(.3, .01, 5, 48), M.glow, [.25, 0, 0]);
  const head = part('testa', torso, [0, 3.0, .12]); helmet(head, M, true); head.scale.setScalar(2.3);
  // braccia articolate: spalla -> gomito -> mano; gli angoli arrivano da ik() a ogni posa
  const L1 = .82, L2 = .98, arms = {};
  for (const [k, s] of [['L', 1], ['R', -1]]) {
    const side = s > 0 ? 'sinistro' : 'destro';
    const pad = part('spallaccio-' + side, torso, [s * .82, 2.68, 0]); pauldron(pad, M, s); for (const m of pad.children) { m.position.multiplyScalar(2.5); m.scale.multiplyScalar(2.5); } bake(pad);
    const shoulder = part('braccio-' + side, torso, [s * .82, 2.66, 0]), elbow = part('avambraccio-' + side, shoulder, [0, -L1, 0]), hand = part('mano-' + side, elbow, [0, -L2, 0]);
    const limb = (node, len, r0, r1) => { add(node, loft([[0, r0, r0], [-len * .35, r0 * 1.12, r0 * 1.12], [-len, r1, r1]], 9), ghost); add(node, loft([[-len * .3, r0 * .95, r0 * .7, r0 * .5], [-len * .82, r1 * 1.35, r1 * .9, r1 * .6]], 6), M.dark); add(node, tube([[s * r0 * .9, -len * .25, r0 * .5], [s * r0 * .7, -len * .5, r0], [s * r1, -len * .8, r1 * .8]], .014), M.glow); };
    limb(shoulder, L1, .22, .14); limb(elbow, L2, .18, .12);
    const fist = part('pugno-' + side, hand, [0, 0, 0]), claw = part('artiglio-' + side, hand, [0, 0, 0]);
    add(fist, loft([[-.15, .13, .14], [0, .17, .17], [.15, .12, .12]], 7), M.dark);
    for (let i = 0; i < 4; i++) add(fist, new THREE.TorusGeometry(.14, .034, 5, 9, PI * 1.35), M.steel, [0, 0, -.11 + i * .075], [0, 0, s > 0 ? PI * .35 : -PI * .7]);
    add(claw, loft([[.08, .1, .09], [-.07, .16, .1], [-.18, .12, .07]], 7), M.dark);
    for (let i = 0; i < 4; i++) { const x = -.11 + i * .075; add(claw, tube([[x, -.12, .02], [x * 1.7, -.34, .05], [x * 2, -.48, .16]], .03, 5), M.steel); add(claw, loft([[0, .032, .032], [.14, .002, .002]], 4), M.glow, [x * 2, -.48, .16], [2.3, 0, 0]); }
    add(claw, tube([[-s * .12, -.02, .04], [-s * .25, -.17, .12], [-s * .24, -.3, .22]], .034, 5), M.steel);
    for (const n of [shoulder, elbow, fist, claw]) bake(n);
    arms[k] = { s, shoulder, elbow, hand, fist, claw };
  }
  // la lama spettrale
  const SM = createMaterials(); Object.assign(SM.blade, { opacity: .85, transparent: true }); SM.blade.color.set(0x60101c); SM.blade.emissive.set(0xd01830); SM.steel.emissive.set(0x6a0c18); SM.leather.emissive.set(0x3a0810);
  const spear = sword(SM); spear.name = 'lama-spettrale'; spear.scale.setScalar(2.3); torso.add(spear);
  // fiamme dello spettro sulle spalle
  const flames = [];
  for (let i = 0; i < 22; i++) { const s = i % 2 ? 1 : -1, k = (i >> 1) / 11; const f = add(torso, loft([[0, .09, .05], [.18, .065, .04], [.5 + (i % 3) * .14, .003, .003]], 5), ghost, [s * (.2 + k * 1.0), 3.0 - k * k * .9, -.12 - (i % 3) * .05], [-.25, 0, -s * (.15 + k * .8)]); f.name = 'fiamma'; flames.push(f); }
  bake(head); bake(core);
  const V3 = (a) => V(...a);
  function solve(p) {
    pivot.position.set(p.pos[0], 1.4 + p.pos[1], p.pos[2]); pivot.quaternion.copy(euler(p.lean)); head.quaternion.copy(euler(p.head));
    const dir = V3(p.blade).normalize(), hint = V3(p.up), up = hint.addScaledVector(dir, -hint.dot(dir)).normalize(), grip = basisQ(V(0, 0, 0).crossVectors(up, dir), up, dir);
    let right = null;
    for (const k of ['R', 'L']) {
      const a = arms[k], sh = a.shoulder.position, target = V3(p[k]);
      if (k === 'L' && p.two > 0) target.lerp(right.clone().addScaledVector(dir, -.3), p.two);
      const [mid, wrist, side] = ik(sh, target, V3(p['e' + k]), L1, L2), hz = side.clone().negate();
      const q1 = limbQ(mid.clone().sub(sh), hz), q2 = limbQ(wrist.clone().sub(mid), hz), holds = (k === 'R' && p.armed > .5) || (k === 'L' && p.two > .5);
      a.shoulder.quaternion.copy(q1); a.elbow.quaternion.copy(q1).invert().multiply(q2); a.hand.quaternion.copy(q2).invert().multiply(holds ? grip : q2);
      a.fist.scale.setScalar(holds ? 1 : .001); a.claw.scale.setScalar(holds ? .001 : 1);
      if (k === 'R') right = wrist;
    }
    spear.position.copy(right); spear.quaternion.copy(grip); spear.scale.setScalar(p.armed > .001 ? 2.3 * p.armed : .001);
  }
  // le mosse come AnimationClip, per il .glb
  const moving = [pivot, head, spear, ...Object.values(arms).flatMap((a) => [a.shoulder, a.elbow, a.hand, a.fist, a.claw])];
  const clips = Object.entries(MOVES).map(([name, m]) => {
    const n = Math.round(m.dur * 30), times = [], data = moving.map(() => ({ p: [], q: [], s: [], last: null }));
    for (let i = 0; i <= n; i++) { const t = i / n * m.dur; times.push(t); solve(POSES[name](t));
      moving.forEach((o, j) => { const d = data[j], q = o.quaternion.clone(); if (d.last && d.last.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); d.last = q; d.p.push(...o.position.toArray()); d.q.push(...q.toArray()); d.s.push(...o.scale.toArray()); }); }
    return new THREE.AnimationClip(name, m.dur, moving.flatMap((o, j) => [new THREE.VectorKeyframeTrack(o.name + '.position', times, data[j].p), new THREE.QuaternionKeyframeTrack(o.name + '.quaternion', times, data[j].q), new THREE.VectorKeyframeTrack(o.name + '.scale', times, data[j].s)]));
  });
  solve(REST_POSE);
  let last = null, lastMove = 'idle', blend = 1, from = null;
  return {
    group, core, ghost, blade: spear, clips, hand: arms.L.hand, materials: [M, SM],
    tip: (out = V(0, 0, 0), at = 1.22) => spear.localToWorld(out.set(0, 0, at)),
    update(t, rise = 1, move = 'idle', at = 0) {
      group.visible = rise > .001; group.scale.set(1, .2 + .8 * rise, 1); group.position.y = -(1 - rise) * .6;
      if (move !== lastMove) { from = last; blend = 0; lastMove = move; }
      let pose = POSES[move](at);
      if (from && blend < 1) { blend = Math.min(1, blend + .07); const o = {}; for (const k in pose) o[k] = Array.isArray(pose[k]) ? pose[k].map((v, i) => from[k][i] + (v - from[k][i]) * blend) : from[k] + (pose[k] - from[k]) * blend; pose = o; }
      last = pose; solve(pose);
      torso.position.y = -1.4 + Math.sin(t * 1.3) * .03 * rise; core.rotation.z = -t * 1.6; smoke.value = t;
      flames.forEach((f, i) => f.scale.set(1, 1 + Math.sin(t * 5 + i * 1.7) * .3, 1));
    },
  };
}
