// L'avatar gravitazionale del Voidblade: un colosso spettrale con corna, costole, un buco nero nel petto e la sua lama.
// Modello dalle viste fotografiche (tools/voidblade/build.py).
// await createTitan() -> { group, core, update(t, rise) }. In origine il terreno; e' alto circa 4.4 m e va messo dietro il cavaliere.
import * as THREE from 'three';
import { json, texture, std, partGeometry, add, bake, gauntlet, segment, sword, swordAssets, MOVES, ik, limbQ, basisQ, euler, track, curve, V as v3 } from './voidblade.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;

// Le pose dell'avatar, una per mossa del cavaliere (stessi nomi e stesse durate). Coordinate dell'avatar: spalle a (+-.73, 2.66, 0).
// R, L = polsi; blade = direzione della lama; two = sinistra sull'impugnatura; armed = lama in pugno; lean = inclinazione del busto.
const BASE = { pos: [0, 0, 0], lean: [0, 0, 0], head: [.08, 0, 0], R: [-1.3, 1.25, .6], eR: [-1, -.2, -.6], L: [1.3, 1.15, .5], eL: [1, -.1, -.6], blade: [.12, -.99, .1], up: [0, 0, 1], two: 0, armed: 1 };
const P = (o) => ({ ...BASE, ...o });
const REST_POSE = P({});
const EMERGE = P({ lean: [.3, 0, 0], head: [.12, 0, 0], R: [-1.55, 1.3, .9], L: [1.55, 1.3, .9], armed: 0 });
const HIGH = P({ lean: [-.06, .15, 0], R: [-1.6, 3.55, .2], eR: [-1, -.3, -.3], L: [1.5, 1.5, .7], blade: [.6, .8, 0], up: [0, 0, 1] });
const BACK = P({ lean: [-.08, -.5, 0], head: [.1, .4, 0], R: [-.95, 3.25, .1], eR: [-1, -.4, -.2], two: 1, blade: [.75, .55, -.36], up: [0, 0, 1] });
const SWEEP = P({ lean: [.24, .42, 0], head: [.1, -.3, 0], R: [.05, 2.0, 1.2], eR: [-1, -.3, 0], two: 1, blade: [.93, -.2, .3], up: [0, 1, 0] });
const OVER = P({ lean: [-.18, 0, 0], head: [.05, 0, 0], R: [-.56, 3.7, .15], eR: [-1, .1, .4], L: [.2, 3.55, .15], two: 1, blade: [-.15, .62, -.76], up: [0, 1, .6] });
const PLUNGE = P({ lean: [.42, -.12, 0], head: [-.22, 0, 0], R: [-1.1, 2.2, 1.4], eR: [-1, .2, -.3], two: 1, blade: [-.1, -.96, .26], up: [0, .26, .97] });
const VORTEX = P({ lean: [.08, -.3, 0], head: [.1, .25, 0], R: [-1.55, 1.35, .35], L: [1.15, 2.15, 1.3], eL: [1, -.6, -.2], blade: [-.35, -.93, .1] });
const WARD = P({ lean: [.1, 0, 0], head: [.16, 0, 0], R: [-.7, 2.05, 1.05], eR: [-1, -.7, -.1], two: 1, blade: [.72, .66, .2], up: [-.66, .72, 0] });
const READY = P({ lean: [.05, -.08, 0], R: [-.45, 2.05, 1.15], eR: [-1, -.7, -.1], two: 1, blade: [0, .57, .82], up: [0, -.82, .57] });
const still = (dur) => (t) => { const b = Math.sin(t / dur * PI * 2); return { ...REST_POSE, R: [-1.3, 1.25 + b * .05, .6], L: [1.3, 1.15 - b * .06, .5] }; };
const POSES = {
  idle: still(4),
  walk: (t) => { const b = Math.sin(t / 1.2 * PI * 2); return P({ lean: [.1, b * .08, 0], R: [-1.3, 1.25, .6 + b * .12], L: [1.3, 1.15, .5 - b * .3] }); },
  slash: track([[0, REST_POSE], [.6, BACK], [.82, P({ lean: [.12, 0, 0], R: [-.8, 2.45, 1.25], eR: [-1, -.3, 0], two: 1, blade: [.1, .15, .98], up: [0, 1, 0] }), 'in'], [1.05, SWEEP, 'out'], [1.55, SWEEP], [2.2, REST_POSE]]),
  lightning: track([[0, REST_POSE], [.35, P({ lean: [.12, 0, 0] })], [.95, HIGH, 'out'], [2.3, HIGH], [3, REST_POSE]]),
  blackhole: track([[0, REST_POSE], [.4, P({ lean: [0, .3, 0], L: [1.1, 1.8, -.2] })], [.85, VORTEX, 'out'], [2.5, VORTEX], [3.2, REST_POSE]]),
  slam: curve([[0, REST_POSE], [.24, READY], [.46, P({ lean: [-.08, -.1, 0], R: [-.5, 3.1, .85], eR: [-1, -.3, 0], two: 1, blade: [0, 1, 0], up: [0, 0, 1] })], [.66, OVER], [.8, P({ ...OVER, lean: [-.22, 0, 0], R: [-.56, 3.72, .08], blade: [-.12, .37, -.92], up: [0, .92, .37] })],
    [.88, P({ lean: [.08, 0, 0], R: [-.7, 3.2, 1.0], eR: [-1, -.2, .2], two: 1, blade: [-.1, .99, -.1], up: [0, .1, .99] })], [.93, P({ lean: [.24, -.06, 0], R: [-1.0, 2.7, 1.38], eR: [-1, .1, -.1], two: 1, blade: [-.1, .4, .91], up: [0, -.91, .4] })],
    [.975, PLUNGE], [1.12, P({ ...PLUNGE, lean: [.47, -.12, 0], R: [-1.25, 2.08, 1.45] })], [2.0, PLUNGE], [2.4, READY], [2.8, REST_POSE]]),
  guard: track([[0, REST_POSE], [.35, WARD, 'out'], [1.6, WARD], [2.2, REST_POSE]]),
  summon: track([[0, EMERGE], [1.4, EMERGE], [2.3, P({ lean: [-.08, 0, 0], R: [-1.65, 2.5, .6], L: [1.65, 2.5, .6], armed: 0 }), 'out'], [2.9, P({ R: [-1.65, 2.5, .6], L: [1.65, 2.5, .6], armed: 0 })], [4, REST_POSE]]),
};

// solo a schermo (nel .glb resta un materiale trasparente semplice): bordi accesi, fumo che sale, dissolto verso terra
function spectral(mat, smoke) {
  mat.onBeforeCompile = (sh) => { sh.uniforms.uSmoke = smoke;
    sh.vertexShader = 'varying vec3 vSpec;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n vSpec=(modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = 'uniform float uSmoke;varying vec3 vSpec;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.6);
      float n=sin(vSpec.x*7.+sin(vSpec.y*5.-uSmoke*2.))*sin(vSpec.y*6.-uSmoke*3.1+vSpec.z*4.)*.5+.5;
      gl_FragColor.rgb+=vec3(.9,.02,.09)*(rim*.75+n*n*n*n*.09);
      gl_FragColor.a*=smoothstep(.05,1.05,vSpec.y+n*.4-.1);`); };
  return mat;
}
function puffTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(.45, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export async function createTitan() {
  const [A, blades, map, normalMap, emissiveMap, flesh, rags, ragsBack, clawMap] = await Promise.all([json('avatar.json'), swordAssets(), texture('avatar.webp'), texture('avatar_n.webp', { data: true }),
    texture('avatar_e.webp'), texture('carne.webp', { repeat: 2 }), texture('avatar_frange.webp', { alpha: true }), texture('avatar_frange_r.webp', { alpha: true }), texture('avatar_artiglio.webp', { alpha: true })]);
  const smoke = { value: 0 };
  const ghost = (name, o) => spectral(std(name, { transparent: true, opacity: .93, metalness: .3, roughness: .55, emissive: 0x2a0308, ...o }), smoke);
  const M = {
    body: ghost('spettro', { map, normalMap, emissiveMap, emissive: 0xffffff, emissiveIntensity: 2 }),
    flesh: ghost('carne', { map: flesh, color: 0x9a8a8c }),
    claw: ghost('artiglio', { map: clawMap, alphaTest: .4, side: THREE.DoubleSide }),
    rags: ghost('frange', { map: rags, alphaTest: .35, side: THREE.DoubleSide }),
    back: ghost('frange-dietro', { map: ragsBack, alphaTest: .35, side: THREE.DoubleSide }),
    nail: std('unghie', { color: 0x14090b, metalness: .5, roughness: .35, emissive: 0x200206 }),
    void: std('vuoto', { color: 0x000000, roughness: 1, metalness: 0, envMapIntensity: 0 }),
    glow: std('brace', { color: 0x200004, emissive: 0xff0a20, emissiveIntensity: 1.4 }),
  };
  const group = new THREE.Group(); group.name = 'avatar';
  const part = (name, parent, pos) => { const g = new THREE.Group(); g.name = name; g.position.set(...pos); parent.add(g); return g; };
  // il busto ruota attorno alla vita: 'perno' porta la rotazione, 'torso' rimette l'origine a terra
  const pivot = part('perno', group, [0, 1.4, 0]), torso = part('torso', pivot, [0, -1.4, 0]);
  const head = part('testa', torso, A.head), [sx, sy, sz] = A.shoulder, [L1, L2] = A.lens;
  const nodes = { torso, head }, arms = {};
  for (const [k, s] of [['L', 1], ['R', -1]]) {
    const side = s > 0 ? 'sinistro' : 'destro';
    const pad = nodes['pauldron' + k] = part('spallaccio-' + side, torso, [s * sx, sy, sz]);
    const shoulder = nodes['shoulder' + k] = part('braccio-' + side, torso, [s * sx, sy, sz]), elbow = nodes['elbow' + k] = part('avambraccio-' + side, shoulder, [0, -L1, 0]), hand = part('mano-' + side, elbow, [0, -L2, 0]);
    const limb = (node, len, r0, r1) => { add(node, new THREE.CylinderGeometry(r0, r1, len, 14, 1, true), M.flesh, [0, -len / 2, 0]); add(node, new THREE.SphereGeometry(r0 * 1.04, 14, 10), M.flesh); };
    limb(shoulder, L1, .13, .095); limb(elbow, L2, .095, .062);
    const fist = part('pugno-' + side, hand, [0, 0, 0]), claw = part('artiglio-' + side, hand, [0, 0, 0]);
    gauntlet(fist, M.flesh, M.body.clone(), s, 2.7);
    fist.children.forEach((m) => { if (m.material !== M.flesh) m.material = M.nail; });
    for (let i = 0; i < 4; i++) segment(fist, M.nail, v3(-s * .085, -.005, (-.031 + i * .0208) * 2.7), v3(-s * .11, .075, (-.031 + i * .0208) * 2.7), .014);
    // mano aperta: la foto della mano ritagliata su tre lamine, raddrizzata lungo l'avambraccio
    const [x0, y0, x1, y1] = A.claw, fix = new THREE.Quaternion(...A.fix['elbowR']);
    for (const [z, k2] of [[-.045, .93], [0, 1], [.045, .93]]) {
      const g = new THREE.PlaneGeometry((x1 - x0) * k2, (y1 - y0) * k2, 6, 1), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, z - (p.getX(i) / (x1 - x0)) ** 2 * .16);
      g.translate((x0 + x1) / 2, (y0 + y1) / 2, 0); g.applyQuaternion(fix); if (s > 0) { g.scale(-1, 1, 1); }
      g.computeVertexNormals(); add(claw, g, M.claw);
    }
    arms[k] = { s, shoulder, elbow, hand, fist, claw };
  }
  for (const p of A.parts) add(nodes[p.bone], partGeometry(p), M.body);
  // corpo sotto le costole, frange della vita davanti e dietro, buco nero nel petto
  add(torso, new THREE.SphereGeometry(.3, 16, 12), M.flesh, [0, 2.3, -.03], [0, 0, 0], [1.25, 1.35, .7]);
  add(torso, new THREE.CylinderGeometry(.24, .2, .8, 16, 1, true), M.flesh, [0, 1.7, 0], [0, 0, 0], [1, 1, .65]);
  const skirt = part('gonna', torso, [0, 0, 0]);
  { const [x0, y0, x1, y1] = A.rags;
    for (const [mat, z, turn, k] of [[M.rags, .17, 0, 1], [M.back, -.15, PI, 1], [M.rags, .03, 0, .8]]) {
      const g = new THREE.PlaneGeometry((x1 - x0) * k, y1 - y0, 12, 4), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, -((p.getX(i) / (x1 - x0)) ** 2) * .62);
      if (turn) g.rotateY(turn); g.translate(0, (y0 + y1) / 2, z); g.computeVertexNormals(); add(skirt, g, mat);
    } }
  const core = part('nucleo', torso, A.core);
  add(core, new THREE.SphereGeometry(A.coreR, 28, 18), M.void);
  add(core, new THREE.TorusGeometry(A.coreR * 1.12, .016, 8, 48), M.glow);
  add(core, new THREE.TorusGeometry(A.coreR * 1.75, .007, 5, 56), M.glow, [.3, 0, 0]);
  for (const n of [head, skirt, core, ...Object.values(arms).flatMap((a) => [a.shoulder, a.elbow, a.fist, a.claw]), nodes.pauldronL, nodes.pauldronR]) bake(n);
  // la lama spettrale
  const spear = sword(blades, { tint: 0x8a2030, ember: 0xc01830, glow: 1, opacity: .88 }); spear.name = 'lama-spettrale'; bake(spear); spear.scale.setScalar(2.3); torso.add(spear);
  // fumo rosso che sale dalle spalle e dalle frange (solo a schermo)
  const puffs = new THREE.Group(); puffs.name = 'fumo'; group.add(puffs);
  const puff = puffTexture(), wisps = Array.from({ length: 30 }, (_, i) => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: i % 3 ? 0x5a0512 : 0x14040a, transparent: true, depthWrite: false, blending: i % 3 ? THREE.AdditiveBlending : THREE.NormalBlending }));
    puffs.add(m); return m;
  });

  const V3 = (a) => V(...a), down = V(0, -1, 0), restArm = {};
  for (const k of ['L', 'R']) restArm[k] = down.clone().applyQuaternion(new THREE.Quaternion(...A.fix['shoulder' + k]).invert());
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
      nodes['pauldron' + k].quaternion.identity().slerp(new THREE.Quaternion().setFromUnitVectors(restArm[k], mid.clone().sub(sh).normalize()), .3);
      if (k === 'R') right = wrist;
    }
    spear.position.copy(right); spear.quaternion.copy(grip); spear.scale.setScalar(p.armed > .001 ? 2.3 * p.armed : .001);
  }
  // le mosse come AnimationClip, per il .glb
  const moving = [pivot, head, spear, nodes.pauldronL, nodes.pauldronR, ...Object.values(arms).flatMap((a) => [a.shoulder, a.elbow, a.hand, a.fist, a.claw])];
  const clips = Object.entries(MOVES).map(([name, m]) => {
    const n = Math.round(m.dur * 30), times = [], data = moving.map(() => ({ p: [], q: [], s: [], last: null }));
    for (let i = 0; i <= n; i++) { const t = i / n * m.dur; times.push(t); solve(POSES[name](t));
      moving.forEach((o, j) => { const d = data[j], q = o.quaternion.clone(); if (d.last && d.last.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); d.last = q; d.p.push(...o.position.toArray()); d.q.push(...q.toArray()); d.s.push(...o.scale.toArray()); }); }
    return new THREE.AnimationClip(name, m.dur, moving.flatMap((o, j) => [new THREE.VectorKeyframeTrack(o.name + '.position', times, data[j].p), new THREE.QuaternionKeyframeTrack(o.name + '.quaternion', times, data[j].q), new THREE.VectorKeyframeTrack(o.name + '.scale', times, data[j].s)]));
  });
  solve(REST_POSE);
  let last = null, lastMove = 'idle', blend = 1, from = null;
  return {
    group, core, effects: puffs, blade: spear, clips, hand: arms.L.hand, materials: M,
    tip: (out = V(0, 0, 0), at = blades.data.tip) => spear.localToWorld(out.set(0, 0, at)),
    update(t, rise = 1, move = 'idle', at = 0) {
      group.visible = rise > .001; group.scale.set(1, .2 + .8 * rise, 1); group.position.y = -(1 - rise) * .6;
      if (move !== lastMove) { from = last; blend = 0; lastMove = move; }
      let pose = POSES[move](at);
      if (from && blend < 1) { blend = Math.min(1, blend + .07); const o = {}; for (const k in pose) o[k] = Array.isArray(pose[k]) ? pose[k].map((v, i) => from[k][i] + (v - from[k][i]) * blend) : from[k] + (pose[k] - from[k]) * blend; pose = o; }
      last = pose; solve(pose);
      torso.position.y = -1.4 + Math.sin(t * 1.3) * .03 * rise; core.rotation.z = -t * 1.6; smoke.value = t;
      spear.userData.tick(t);
      skirt.rotation.set(Math.sin(t * 1.7) * .02, 0, Math.sin(t * 1.1) * .018);
      wisps.forEach((m, i) => {
        const k = (t * (.22 + (i % 5) * .03) + i * .137) % 1, s = i % 2 ? 1 : -1, low = i % 5 < 2;
        m.position.set(s * (low ? .1 + (i % 7) * .06 : .45 + (i % 7) * .09) + Math.sin(t + i) * .08, (low ? .15 : 2.55) + k * (low ? 1.1 : 1.3), (low ? .05 : -.3) - (i % 3) * .08);
        m.scale.set(.35 + k * .45, .6 + k * .8, 1); m.material.opacity = Math.sin(k * PI) * (low ? .55 : .38);
      });
    },
  };
}
