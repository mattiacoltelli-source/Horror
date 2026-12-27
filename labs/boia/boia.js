// Il boia incappucciato: scheletro, spada e movimenti. Il modello nasce da tools/boia/build.py.
// createBoia() -> { group, ready, play(nome), update(dt), anims }. Guarda verso +Z, la sua destra e' -X, misure in metri.
import * as THREE from 'three';

const V = (a) => new THREE.Vector3(...a);
const ARM = .09;   // dal polso al centro del pugno

// ---- pose: rh = dove sta il pugno destro, blade = dove punta la lama, two = due mani, rf/lf = piedi [x, z, alzata]
const BASE = { hip: [0, 0, 0], hips: [0, 0, 0], spine: [.04, 0, 0], chest: [0, 0, 0], head: [.08, 0, 0],
  rh: [-.48, .96, .13], re: [-.7, -.1, -.7], blade: [.56, -.7, .44], two: 0, lh: [.5, .96, .04], le: [.7, -.1, -.7], rf: [-.23, 0, 0], lf: [.23, 0, 0] };
const pose = (o = {}) => ({ ...BASE, ...o });
const GUARD = { two: 1, hip: [0, -.1, 0], rf: [-.33, -.08, 0], lf: [.33, .14, 0], re: [-1, -.3, -.2], le: [1, -.6, 0] };

const smooth = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => { const o = {}; for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => v + (b[k][i] - v) * t) : a[k] + (b[k] - a[k]) * t; return o; };
const keys = (list) => (t) => {
  let i = 0; while (i < list.length - 2 && t > list[i + 1][0]) i++;
  const [ta, a] = list[i], [tb, b] = list[i + 1];
  return mix(a, b, smooth(Math.min(1, Math.max(0, (t - ta) / (tb - ta)))));
};

// passo: in appoggio il piede scorre indietro, in volo torna avanti sollevato
const gait = (T, stride, height, o) => (t) => {
  const p = (t / T) % 1, foot = (s, x) => { const u = (p + s) % 1; return u < .6 ? [x, stride * (1 - 2 * u / .6), 0] : [x, stride * (-1 + 2 * smooth((u - .6) / .4)), height * Math.sin((u - .6) / .4 * Math.PI)]; };
  const c = Math.cos(p * 2 * Math.PI), bob = Math.abs(Math.sin(p * 2 * Math.PI));
  const P = pose(o);
  return { ...P, rf: foot(0, -.19), lf: foot(.5, .19), hip: [c * .025, P.hip[1] - .05 + bob * .035 * (height / .12), 0], hips: [P.hips[0], c * .09, 0],
    chest: [P.chest[0], -c * .11, 0], lh: [P.lh[0], P.lh[1] + bob * .02, P.lh[2] + c * stride * .45] };
};

const IDLE = (t) => { const b = Math.sin(t * 1.5); return pose({ chest: [b * .018, 0, 0], head: [.1 + b * .02, Math.sin(t * .37) * .12, 0], rh: [-.48, .96 + b * .008, .13] }); };
const UP = { ...GUARD, rh: [-.12, 1.9, .14], blade: [.05, .5, -.86], re: [-1, .2, .2], le: [1, .2, .2], spine: [-.14, 0, 0], head: [.12, 0, 0] };

export const ANIMS = {
  idle: { name: 'Riposo', loop: true, at: IDLE },
  walkSlow: { name: 'Camminata lenta', loop: true, at: gait(2.3, .24, .08, { rh: [-.5, .97, .02], blade: [-.45, -.7, -.55], spine: [.1, 0, 0], head: [.18, 0, 0] }) },
  walk: { name: 'Camminata', loop: true, at: gait(1.35, .34, .12, { rh: [-.5, .98, .14], blade: [-.45, -.71, .35], spine: [.08, 0, 0] }) },
  run: { name: 'Corsa', loop: true, at: gait(.78, .5, .3, { hip: [0, -.04, 0], spine: [.3, 0, 0], head: [-.1, 0, 0], rh: [-.34, 1.08, .3], blade: [.7, -.55, .25], lh: [.42, 1.2, .1] }) },
  ready: { name: 'Carica', len: 1.8, at: keys([[0, pose()], [.6, pose({ ...GUARD, rh: [-.3, 1.55, .26], blade: [.78, .6, -.15], chest: [0, -.35, 0], hips: [0, -.2, 0] })], [1.8, pose({ ...GUARD, rh: [-.34, 1.58, .2], blade: [.74, .64, -.22], chest: [0, -.45, 0], hips: [0, -.25, 0] })]]) },
  slashH: { name: 'Fendente orizzontale', len: 1.7, at: keys([[0, pose()],
    [.55, pose({ ...GUARD, rh: [-.42, 1.32, .12], blade: [-.82, .15, -.55], chest: [0, -.6, 0], hips: [0, -.3, 0] })],
    [.72, pose({ ...GUARD, rh: [-.2, 1.24, .5], blade: [-.2, -.02, 1], chest: [.1, 0, 0] })],
    [.9, pose({ ...GUARD, rh: [.14, 1.18, .38], blade: [.98, -.1, .2], chest: [.1, .55, 0], hips: [0, .3, 0] })],
    [1.2, pose({ ...GUARD, rh: [.16, 1.1, .32], blade: [.9, -.3, -.25], chest: [.12, .65, 0], hips: [0, .32, 0] })], [1.7, pose()]]) },
  slashV: { name: 'Fendente verticale', len: 2, at: keys([[0, pose()], [.7, pose(UP)], [.95, pose(UP)],
    [1.08, pose({ ...GUARD, rh: [-.08, 1.55, .52], blade: [0, .35, .94], spine: [.15, 0, 0] })],
    [1.2, pose({ ...GUARD, rh: [-.08, .86, .48], blade: [0, -.5, .87], hip: [0, -.22, .05], spine: [.5, 0, 0], head: [-.2, 0, 0] })],
    [1.5, pose({ ...GUARD, rh: [-.08, .84, .46], blade: [0, -.54, .84], hip: [0, -.22, .05], spine: [.52, 0, 0], head: [-.2, 0, 0] })], [2, pose()]]) },
  thrust: { name: 'Affondo', len: 1.7, at: keys([[0, pose()],
    [.6, pose({ ...GUARD, rh: [-.3, 1.18, .02], blade: [.12, .05, 1], chest: [0, -.45, 0], hip: [0, -.14, -.1] })],
    [.8, pose({ ...GUARD, rh: [-.12, 1.22, .62], blade: [0, .06, 1], chest: [.08, .2, 0], spine: [.25, 0, 0], hip: [0, -.2, .2], lf: [.3, .55, 0], rf: [-.33, -.3, 0] })],
    [1.15, pose({ ...GUARD, rh: [-.12, 1.2, .6], blade: [0, .03, 1], chest: [.08, .2, 0], spine: [.25, 0, 0], hip: [0, -.2, .2], lf: [.3, .55, 0], rf: [-.33, -.3, 0] })], [1.7, pose()]]) },
  parry: { name: 'Parata', len: 1.8, at: keys([[0, pose()], [.28, pose({ ...GUARD, rh: [-.14, 1.22, .46], blade: [-.45, .89, .08] })], [.36, pose({ ...GUARD, rh: [-.14, 1.2, .38], blade: [-.45, .89, -.02], spine: [-.08, 0, 0], hip: [0, -.14, -.06] })], [1.2, pose({ ...GUARD, rh: [-.14, 1.22, .46], blade: [-.45, .89, .08] })], [1.8, pose()]]) },
  hit: { name: 'Colpo subito', len: 1.3, at: keys([[0, pose()],
    [.14, pose({ hip: [0, -.08, -.16], spine: [-.3, .2, .08], chest: [-.18, .2, 0], head: [-.35, .2, .15], rh: [-.66, 1.08, .06], blade: [-.3, -.8, .5], lh: [.72, 1.3, .3], rf: [-.3, -.28, 0] })],
    [.5, pose({ hip: [0, -.14, -.12], spine: [.18, 0, 0], head: [.3, 0, 0], rh: [-.55, .9, .2], lh: [.55, 1.05, .28], rf: [-.3, -.28, 0] })], [1.3, pose()]]) },
  death: { name: 'Morte', len: 3.4, hold: true, at: keys([[0, pose()],
    [.3, pose({ spine: [-.22, 0, .08], head: [-.4, 0, .2], rh: [-.6, 1, .1], lh: [.66, 1.2, .2], hip: [0, -.06, -.08] })],
    [1.3, pose({ hip: [0, -.55, -.04], spine: [.12, 0, 0], head: [.25, 0, 0], rf: [-.24, -.4, -.02], lf: [.24, -.4, -.02], rh: [-.48, .48, .28], blade: [.9, -.35, .26], lh: [.46, .5, .22] })],
    [2.4, pose({ hip: [0, -.6, -.02], spine: [.45, 0, .06], chest: [.25, 0, 0], head: [.55, 0, .18], rf: [-.24, -.42, -.02], lf: [.24, -.42, -.02], rh: [-.42, .14, .5], blade: [.98, -.02, .18], lh: [.4, .2, .4], le: [1, 0, -.3], re: [-1, 0, -.3] })],
    [3.4, pose({ hip: [0, -.62, -.02], spine: [.52, 0, .08], chest: [.3, 0, 0], head: [.65, 0, .22], rf: [-.24, -.42, -.02], lf: [.24, -.42, -.02], rh: [-.42, .12, .5], blade: [.98, -.02, .18], lh: [.4, .14, .42], le: [1, 0, -.3], re: [-1, 0, -.3] })]]) },
  threat: { name: 'Minaccia', loop: true, at: (t) => { const b = Math.sin(t * 1.1); return pose({ rf: [-.31, 0, 0], lf: [.31, 0, 0], hip: [0, -.05, 0], spine: [-.06 + b * .015, 0, 0], chest: [b * .025, 0, 0], head: [.3, 0, Math.sin(t * .55) * .16], rh: [-.56, 1, .16], blade: [-.55, -.62, .56], lh: [.56, .94, .06] }); } },
};

// glow: quanta luce propria ha la texture (0x222222 per studiarlo su fondo chiaro, quasi nulla nel buio del gioco)
export function createBoia({ base = './', glow = 0x222222 } = {}) {
  const group = new THREE.Group(); group.name = 'boia';
  const api = { group, anims: ANIMS, current: 'idle', t: 0 };
  let B = null, rest = null, sword = null, blend = 1, from = null, last = pose();

  const texture = (url) => new Promise((res, rej) => new THREE.TextureLoader().load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; res(t); }, undefined, rej));
  const geometry = (d) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(d.position, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(d.uv, 2));
    g.setIndex(d.index); g.computeVertexNormals(); return g;
  };
  // le texture hanno gia' la loro luce: un filo di emissione le tiene leggibili al buio senza appiattirle
  const material = (map, o) => new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: glow, roughness: .9, metalness: 0, alphaTest: .5, side: THREE.DoubleSide, ...o });

  api.ready = Promise.all([fetch(base + 'boia.json').then((r) => { if (!r.ok) throw new Error('boia.json ' + r.status); return r.json(); }), texture(base + 'boia.webp'), texture(base + 'spada.webp')]).then(([data, map, swordMap]) => {
    const bones = {}, world = {};
    for (const [name, parent, p] of data.bones) {
      const b = bones[name] = new THREE.Bone(); b.name = name; world[name] = V(p);
      b.position.copy(world[name]); if (parent) { b.position.sub(world[parent]); bones[parent].add(b); }
    }
    const g = geometry(data.body);
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(data.body.skinIndex, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(data.body.skinWeight, 4));
    const mesh = new THREE.SkinnedMesh(g, material(map)); mesh.frustumCulled = false;
    mesh.add(bones.hips); group.add(mesh); group.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(data.bones.map(([n]) => bones[n])));
    B = bones; rest = world;
    sword = new THREE.Mesh(geometry(data.sword), material(swordMap, { metalness: .35, roughness: .55 })); sword.name = 'spada'; sword.frustumCulled = false; bones.handR.add(sword);
    apply(pose());
    return api;
  });

  const E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Quaternion(), M = new THREE.Matrix4();
  const inGroup = (bone) => group.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
  // orienta un osso in modo che il suo asse a riposo `a` punti lungo `d` (spazio del personaggio)
  const aim = (bone, a, d) => {
    Q.setFromUnitVectors(a.clone().normalize(), d.clone().normalize());
    bone.parent.getWorldQuaternion(P); P.premultiply(group.getWorldQuaternion(new THREE.Quaternion()).invert());
    bone.quaternion.copy(P.invert().multiply(Q)); bone.updateWorldMatrix(false, true);
  };
  // due ossa (braccio o gamba) verso un bersaglio, col gomito/ginocchio dalla parte di `pole`
  const reach = (upper, lower, end, target, pole) => {
    const l1 = rest[lower].distanceTo(rest[upper]), l2 = rest[end].distanceTo(rest[lower]);
    const A = inGroup(B[upper]), u = target.clone().sub(A), d = THREE.MathUtils.clamp(u.length(), Math.abs(l1 - l2) + .02, l1 + l2 - .002); u.normalize();
    const p = pole.clone().addScaledVector(u, -pole.dot(u)).normalize();
    const c = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const mid = A.clone().addScaledVector(u, l1 * c).addScaledVector(p, l1 * Math.sqrt(1 - c * c));
    aim(B[upper], rest[lower].clone().sub(rest[upper]), mid.clone().sub(A));
    const low = A.clone().addScaledVector(u, d).sub(mid);
    aim(B[lower], rest[end].clone().sub(rest[lower]), low); return low.normalize();
  };
  const arm = (s, target, pole) => {
    let dir = rest['hand' + s].clone().sub(rest['farm' + s]).normalize();
    for (let i = 0; i < 2; i++) dir = reach('uarm' + s, 'farm' + s, 'hand' + s, target.clone().addScaledVector(dir, -ARM), pole);
    B['hand' + s].quaternion.identity(); B['hand' + s].updateWorldMatrix(false, true);
  };
  function apply(p) {
    last = p;
    B.hips.position.copy(rest.hips).add(V(p.hip));
    for (const n of ['hips', 'spine', 'chest', 'head']) B[n].quaternion.setFromEuler(E.set(...p[n]));
    group.updateWorldMatrix(true, true);
    for (const [s, f] of [['R', p.rf], ['L', p.lf]]) {
      reach('thigh' + s, 'shin' + s, 'foot' + s, new THREE.Vector3(f[0], rest['foot' + s].y + f[2], rest['foot' + s].z + f[1]), new THREE.Vector3(0, 0, 1));
      aim(B['foot' + s], new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -f[2] * 1.6, 1));
    }
    const blade = V(p.blade).normalize(), grip = V(p.rh), two = p.two;
    arm('R', grip, V(p.re));
    arm('L', V(p.lh).lerp(grip.clone().addScaledVector(blade, -.17), two), V(p.le));
    // la spada segue la lama voluta, non il polso
    const hand = B.handR, fist = rest.handR.clone().sub(rest.farmR).normalize().multiplyScalar(ARM);
    const y = blade.clone().negate(), z = new THREE.Vector3(0, 0, 1).addScaledVector(y, -y.z);
    if (z.lengthSq() < .08) z.set(1, 0, 0).addScaledVector(y, -y.x);
    z.normalize(); Q.setFromRotationMatrix(M.makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
    hand.getWorldQuaternion(P); P.premultiply(group.getWorldQuaternion(new THREE.Quaternion()).invert()); P.invert();
    sword.quaternion.copy(P).multiply(Q);
    sword.position.copy(blade).multiplyScalar(-.07 * two).applyQuaternion(P).add(fist);
  }

  api.play = (name) => { if (!ANIMS[name]) return; from = last; blend = 0; api.current = name; api.t = 0; };
  api.update = (dt) => {
    if (!B) return;
    api.t += dt; const a = ANIMS[api.current];
    if (a.len && api.t > a.len && !a.hold) api.play('idle');
    let p = ANIMS[api.current].at(api.t);
    if (blend < 1) { blend = Math.min(1, blend + dt / .25); p = mix(from, p, smooth(blend)); }
    apply(p);
  };
  return api;
}
