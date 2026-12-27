// Il boia incappucciato: scheletro, spada e movimenti. Il modello nasce da tools/boia/build.py.
// createBoia() -> { group, ready, play(nome), update(dt), anims }. Guarda verso +Z, la sua destra e' -X, misure in metri.
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';

const V = (a) => new THREE.Vector3(...a);
const ARM = .085;   // dal polso all'asse dell'impugnatura
const GRIP = .12;   // dall'origine della spada (sull'impugnatura) alla mano destra, verso la guardia

// pugno chiuso attorno a un'asta lungo Y: pollice verso +Y, palmo e polso verso -Z. side = -1 la mano sinistra
function fist(skin, leather, side) {
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), part = (g, p, r = [0, 0, 0], k = [1, 1, 1]) => g.applyMatrix4(M.compose(V(p), Q.setFromEuler(new THREE.Euler(...r)), V(k)));
  const flesh = [], wrap = [];
  for (let i = 0; i < 4; i++) {                       // quattro dita che girano attorno all'impugnatura
    const y = .041 - i * .027, R = .041 - Math.abs(i - 1) * .0015, tube = .0145 - i * .0006;
    const arc = new THREE.TorusGeometry(R, tube, 8, 18, Math.PI * 1.5); arc.rotateX(Math.PI / 2);   // da +X a +Z a -X a -Z
    flesh.push(part(arc, [0, y, 0], [0, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0]));
    flesh.push(part(new THREE.SphereGeometry(tube, 8, 6), [side * R, y, 0]));   // punta del dito
  }
  flesh.push(part(new THREE.CapsuleGeometry(.0175, .05, 3, 8), [-side * .028, .045, .03], [0, 0, side * 1.15]));   // pollice
  wrap.push(part(new THREE.SphereGeometry(1, 14, 10), [-side * .008, .002, -.042], [0, 0, 0], [.047, .062, .032]));   // palmo e dorso fasciati
  wrap.push(part(new THREE.CylinderGeometry(.044, .048, .03, 14, 1, true), [0, 0, -.06], [Math.PI / 2, 0, 0]));
  const g = new THREE.Group();
  for (const [list, m] of [[flesh, skin], [wrap, leather]]) { const mesh = new THREE.Mesh(mergeGeometries(list), m); mesh.frustumCulled = false; g.add(mesh); }
  return g;
}
// grana per pelle e cuoio, per non avere colori piatti
function grain(base, spot) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, 128, 128);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) { x.fillStyle = rnd() < .5 ? spot : 'rgba(0,0,0,.22)'; x.beginPath(); x.ellipse(rnd() * 128, rnd() * 128, 1 + rnd() * 6, 1 + rnd() * 3, rnd() * 3, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// ---- pose: rh = dove sta il pugno destro, blade = dove punta la lama, two = due mani, rf/lf = piedi [x, z, alzata]
const BASE = { hip: [0, 0, 0], hips: [0, 0, 0], spine: [.04, 0, 0], chest: [0, 0, 0], head: [.08, 0, 0],
  rh: [-.5, .98, .14], re: [-.7, -.1, -.7], blade: [-.45, -.68, .58], two: 0, flat: [0, 0, 1], lh: [.5, .96, .04], le: [.7, -.1, -.7], rf: [-.23, 0, 0], lf: [.23, 0, 0] };
const pose = (o = {}) => ({ ...BASE, ...o });
const GUARD = { two: 1, hip: [0, -.1, 0], rf: [-.33, -.08, 0], lf: [.33, .14, 0], re: [-1, -.3, -.2], le: [1, -.6, 0] };

const smooth = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => { const o = {}; for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => v + (b[k][i] - v) * t) : a[k] + (b[k] - a[k]) * t; return o; };
// curva continua che non supera mai le pose scritte (PCHIP, come le mosse di suor Agnese): niente arresti a ogni posa
const flatten = (o) => Object.values(o).flat();
const keys = (list) => {
  const T = list.map((k) => k[0]), Y = list.map((k) => flatten(k[1])), shape = list[0][1], n = T.length;
  const D = Y.map((r) => r.map(() => 0));
  for (let c = 0; c < Y[0].length; c++) for (let i = 1; i < n - 1; i++) {
    const h0 = T[i] - T[i - 1], h1 = T[i + 1] - T[i], d0 = (Y[i][c] - Y[i - 1][c]) / h0, d1 = (Y[i + 1][c] - Y[i][c]) / h1;
    if (d0 * d1 > 0) { const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0; D[i][c] = (w1 + w2) / (w1 / d0 + w2 / d1); }
  }
  return (t) => {
    t = Math.min(T[n - 1], Math.max(T[0], t)); let i = 0; while (i < n - 2 && t > T[i + 1]) i++;
    const h = T[i + 1] - T[i], u = (t - T[i]) / h, a = u * u * (3 - 2 * u), b = u * (1 - u) * (1 - u) * h, c = -u * u * (1 - u) * h;
    let j = 0; const next = () => { const v = Y[i][j] * (1 - a) + Y[i + 1][j] * a + D[i][j] * b + D[i + 1][j] * c; j++; return v; };
    const out = {}; for (const k in shape) out[k] = Array.isArray(shape[k]) ? shape[k].map(next) : next(); return out;
  };
};

// ---- fendenti: la lama gira in un piano di taglio (a = 0 in alto, 90 avanti, negativo dietro; p = inclinazione del piano, 90 = orizzontale)
// s = impugnatura rispetto al bacino, h = bacino (x, abbassamento, z), hr/v/c = bacino, ventre, petto; D/S = piede destro e sinistro (x, z, alzata, -, tallone)
const G = { s: [-.005, .13, .34], a: 62, p: 0, h: [0, .07, .05], hr: [.03, -.16, 0], v: [.05, .06, 0], c: [.05, .06, 0], D: [-.13, .3, 0, 0, 0], S: [.13, -.13, 0, 0, .3], g: .15 };
const cut = (list) => {
  const at = keys(list.map(([t, k]) => [t, { ...G, ...k }])), rad = Math.PI / 180, K = 1.2;
  return (t) => {
    const k = at(t), a = k.a * rad, p = k.p * rad, ux = -Math.sin(p), uy = Math.cos(p);
    const blade = [ux * Math.cos(a), uy * Math.cos(a), Math.sin(a)], edge = [-ux * Math.sin(a), -uy * Math.sin(a), Math.cos(a)];
    const hip = [k.h[0] * K, -k.h[1] * K, k.h[2] * K], foot = (f) => [f[0] * 1.75, f[1], f[2] + f[4] * .12];
    return pose({
      hip, hips: k.hr, spine: k.v, chest: k.c, head: [.08, -(k.hr[1] + k.v[1] + k.c[1]) * .75, 0],   // gli occhi restano sull'avversario
      rh: [hip[0] + k.s[0] * K, 1.12 + hip[1] + k.s[1] * K, hip[2] + k.s[2] * K], blade,
      flat: [blade[1] * edge[2] - blade[2] * edge[1], blade[2] * edge[0] - blade[0] * edge[2], blade[0] * edge[1] - blade[1] * edge[0]],
      re: [-(.45 + .5 * k.g), -(.9 - .75 * k.g), -.25 + .6 * k.g], le: [.45 + .5 * k.g, -(.9 - .75 * k.g), -.25 + .6 * k.g],
      two: 1, rf: foot(k.D), lf: foot(k.S),
    });
  };
};
// il fendente di suor Agnese (js/world/abbess-moves.js): arretra mentre la lama sale, un attimo fermo, poi passo e taglio insieme
const TOP = { s: [-.15, .72, .09], a: -44, p: 20, h: [-.035, .1, -.17], hr: [-.01, -.5, .02], v: [-.06, -.2, 0], c: [-.1, -.22, .04], D: [-.2, -.36, 0, 0, .12], S: [.14, -.13, 0, 0, 0], g: .9 };
const FENDENTE = [
  [0, {}],
  [.3, { s: [-.06, .36, .3], a: 28, p: 8, h: [0, .06, -.02], hr: [.01, -.26, 0], v: [0, -.04, 0], c: [-.01, -.08, 0], D: [-.16, .06, .05, 0, .15], g: .4 }],
  [.62, { ...TOP, s: [-.14, .7, .12], a: -30 }],
  [.92, TOP],
  [1.03, { s: [-.12, .71, .19], a: -46, p: 22, h: [-.01, .095, -.03], hr: [.05, -.26, .01], v: [-.02, -.14, 0], c: [-.05, -.2, .03], D: [-.17, .08, .09, 0, .25], S: [.14, -.13, 0, 0, .16], g: .75 }],
  [1.1, { s: [-.07, .6, .42], a: 2, p: 24, h: [.005, .115, .08], hr: [.09, -.05, 0], v: [.05, 0, 0], c: [.04, -.02, 0], D: [-.15, .36, .06, 0, .12], S: [.14, -.13, 0, 0, .34], g: .5 }],
  [1.16, { s: [-.015, .27, .53], a: 72, p: 24, h: [.01, .15, .15], hr: [.12, .1, 0], v: [.1, .08, 0], c: [.1, .1, 0], D: [-.14, .52, 0, 0, 0], S: [.14, -.12, 0, 0, .48], g: .2 }],
  [1.23, { s: [.045, .08, .47], a: 110, p: 25, h: [.015, .185, .185], hr: [.15, .18, 0], v: [.13, .12, 0], c: [.13, .15, -.02], D: [-.14, .53, 0, 0, 0], S: [.14, -.11, 0, 0, .58], g: .2 }],
  [1.34, { s: [.08, .02, .42], a: 124, p: 26, h: [.015, .2, .195], hr: [.16, .22, 0], v: [.15, .13, 0], c: [.14, .17, -.03], D: [-.14, .53, 0, 0, 0], S: [.14, -.11, 0, 0, .62], g: .25 }],
  [1.8, { s: [.08, .03, .42], a: 120, p: 26, h: [.015, .185, .185], hr: [.13, .2, 0], v: [.13, .12, 0], c: [.12, .15, -.02], D: [-.14, .53, 0, 0, 0], S: [.14, -.11, 0, 0, .58], g: .25 }],
  [2.2, { s: [.02, .1, .39], a: 88, p: 10, h: [.005, .12, .11], hr: [.07, 0, 0], v: [.08, .08, 0], c: [.08, .09, 0], D: [-.14, .43, .035, 0, .05], S: [.14, -.12, 0, 0, .42], g: .2 }],
  [2.6, {}]];
// orizzontale: la lama parte dietro la spalla destra e spazza tutto il davanti fino a sinistra, col busto che si avvita e si srotola
const SPAZZATA = [
  [0, {}],
  [.3, { s: [-.17, .3, .3], a: 30, p: 70, hr: [.02, -.3, 0], c: [.03, -.12, 0], D: [-.16, .12, .05, 0, .12], g: .5 }],
  [.65, { s: [-.27, .42, .12], a: -30, p: 84, h: [-.05, .1, -.08], hr: [.02, -.5, .02], v: [0, -.2, 0], c: [0, -.28, 0], D: [-.2, -.2, 0, 0, .1], S: [.15, -.1, 0, 0, 0], g: .8 }],
  [.9, { s: [-.28, .43, .1], a: -42, p: 86, h: [-.055, .12, -.09], hr: [.02, -.55, .02], v: [0, -.22, 0], c: [0, -.3, 0], D: [-.2, -.2, 0, 0, .14], S: [.15, -.1, 0, 0, 0], g: .85 }],
  [1.02, { s: [-.2, .36, .4], a: 30, p: 88, h: [-.01, .13, .04], hr: [.07, -.18, 0], v: [.04, -.08, 0], c: [.04, -.1, 0], D: [-.16, .32, .07, 0, .1], S: [.15, -.11, 0, 0, .3], g: .6 }],
  [1.09, { s: [-.02, .3, .54], a: 92, p: 90, h: [.01, .15, .13], hr: [.09, .1, 0], v: [.07, .06, 0], c: [.07, .1, 0], D: [-.15, .46, 0, 0, 0], g: .3 }],
  [1.17, { s: [.17, .27, .42], a: 150, p: 92, h: [.03, .15, .13], hr: [.09, .34, 0], v: [.07, .18, 0], c: [.07, .24, 0], D: [-.15, .46, 0, 0, 0], S: [.15, -.11, 0, 0, .45], g: .5 }],
  [1.34, { s: [.24, .24, .24], a: 192, p: 98, h: [.04, .14, .12], hr: [.08, .46, 0], v: [.06, .22, 0], c: [.06, .3, 0], D: [-.15, .46, 0, 0, 0], S: [.15, -.11, 0, 0, .55], g: .7 }],
  [1.7, { s: [.23, .22, .24], a: 188, p: 100, h: [.035, .13, .11], hr: [.07, .42, 0], v: [.06, .2, 0], c: [.06, .26, 0], D: [-.15, .46, 0, 0, 0], g: .65 }],
  [2.1, { s: [.06, .14, .38], a: 110, p: 40, D: [-.14, .4, .04, 0, .05], g: .3 }],
  [2.5, {}]];

// scintille della punta trascinata: poche schegge accese che saltano indietro e ricadono
function sparks(group) {
  const N = 10, geo = new THREE.BoxGeometry(.012, .012, 1), mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, .3, .02), toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geo, mat, N); mesh.name = 'scintille'; mesh.frustumCulled = false; group.add(mesh);
  const list = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1 }));
  const o = new THREE.Object3D(); let wait = .2, next = 0;
  return (dt, tip) => {                                  // tip: punta a terra, oppure null; torna true quando scocca
    let fired = false;
    if (tip && (wait -= dt) <= 0) {
      wait = .28 + Math.random() * .4; fired = true;
      for (let i = 0; i < 2; i++) { const s = list[next = (next + 1) % N]; s.p.copy(tip); s.p.y = .02; s.v.set((Math.random() - .5) * .9, .5 + Math.random() * .9, -.5 - Math.random() * .9); s.life = s.max = .22 + Math.random() * .22; }
    }
    list.forEach((s, i) => {
      if (s.life > 0) { s.life -= dt; s.v.y -= 6 * dt; s.p.addScaledVector(s.v, dt); if (s.p.y < .008) { s.p.y = .008; s.v.y *= -.35; } }
      o.position.copy(s.p); o.lookAt(o.position.x + s.v.x, o.position.y + s.v.y, o.position.z + s.v.z);
      const k = Math.max(0, s.life / s.max); o.scale.set(k ? 1 : 0, k ? 1 : 0, k * (.035 + s.v.length() * .05)); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    return fired;
  };
}

// passo: in appoggio il piede scorre indietro, in volo torna avanti sollevato
const gait = (T, stride, height, o) => (t) => {
  const p = (t / T) % 1, foot = (s, x) => { const u = (p + s) % 1; return u < .6 ? [x, stride * (1 - 2 * u / .6), 0] : [x, stride * (-1 + 2 * smooth((u - .6) / .4)), height * Math.sin((u - .6) / .4 * Math.PI)]; };
  const c = Math.cos(p * 2 * Math.PI), bob = Math.abs(Math.sin(p * 2 * Math.PI));
  const P = pose(o);
  return { ...P, rf: foot(0, -.19), lf: foot(.5, .19), hip: [c * .025, P.hip[1] - .05 + bob * .035 * (height / .12), 0], hips: [P.hips[0], c * .09, 0],
    chest: [P.chest[0], -c * .11, 0], lh: [P.lh[0], P.lh[1] + bob * .02, P.lh[2] + c * stride * .45] };
};

const IDLE = (t) => { const b = Math.sin(t * 1.5); return pose({ chest: [b * .018, 0, 0], head: [.1 + b * .02, Math.sin(t * .37) * .12, 0], rh: [-.5, .98 + b * .008, .14] }); };

export const ANIMS = {
  idle: { name: 'Riposo', loop: true, at: IDLE },
  walkSlow: { name: 'Camminata lenta', loop: true, at: gait(2.3, .24, .08, { rh: [-.5, .97, .02], blade: [-.36, -.85, -.5], spine: [.1, 0, 0], head: [.18, 0, 0] }) },
  walk: { name: 'Camminata', loop: true, at: gait(1.35, .34, .12, { rh: [-.52, .98, 0], blade: [-.36, -.85, -.5], spine: [.08, 0, 0] }) },
  run: { name: 'Corsa', loop: true, at: gait(.78, .5, .3, { hip: [0, -.04, 0], spine: [.3, 0, 0], head: [-.1, 0, 0], rh: [-.54, 1.1, .08], blade: [-.42, -.42, -.8], re: [-1, -.2, -.6], lh: [.46, 1.2, .1] }) },
  ready: { name: 'Carica', len: 2.4, at: cut([[0, {}], [.3, FENDENTE[1][1]], [.7, FENDENTE[2][1]], [1, TOP], [1.8, { ...TOP, s: [-.155, .735, .075], a: -50 }], [2.4, {}]]) },
  slashH: { name: 'Fendente orizzontale', len: 2.5, at: cut(SPAZZATA) },
  slashV: { name: 'Fendente verticale', len: 2.6, at: cut(FENDENTE) },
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
  let B = null, rest = null, sword = null, hands = null, spark = null, tipY = 0, blend = 1, from = null, last = pose();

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
    sword = new THREE.Group(); sword.name = 'spada';
    const plate = new THREE.Mesh(geometry(data.sword), material(swordMap, { metalness: .35, roughness: .55 })); plate.frustumCulled = false;
    const solid = (map) => new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: glow, roughness: .75, metalness: 0 });
    const skin = solid(grain('#8d6252', 'rgba(120,60,50,.25)')), leather = solid(grain('#4b3527', 'rgba(125,95,65,.3)'));
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(.027, .027, .31, 12), leather); handle.position.y = .045; handle.frustumCulled = false;   // l'impugnatura ha volume
    sword.add(plate, handle); group.add(sword);
    tipY = data.sword.tip; spark = sparks(group);
    hands = [['R', 1], ['L', -1]].map(([s, side]) => {
      const wrist = new THREE.Mesh(new THREE.CylinderGeometry(.042, .056, 1, 14), leather); wrist.frustumCulled = false;
      const h = { s, hand: fist(skin, leather, side), wrist }; group.add(h.hand, wrist); return h;
    });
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
    B[upper].position.copy(rest[upper]).sub(rest[B[upper].parent.name]); B[upper].updateWorldMatrix(false, true);
    if (upper.startsWith('uarm')) {                                  // la spalla si sporge verso un bersaglio lontano
      const to = target.clone().sub(inGroup(B[upper])), far = THREE.MathUtils.clamp(to.length() - (l1 + l2) * .94, 0, .11);
      if (far > 0) { B[upper].parent.getWorldQuaternion(P); P.premultiply(group.getWorldQuaternion(new THREE.Quaternion()).invert()).invert(); B[upper].position.add(to.setLength(far).applyQuaternion(P)); B[upper].updateWorldMatrix(false, true); }
    }
    const A = inGroup(B[upper]), u = target.clone().sub(A), d = THREE.MathUtils.clamp(u.length(), Math.abs(l1 - l2) + .02, l1 + l2 - .002); u.normalize();
    const p = pole.clone().addScaledVector(u, -pole.dot(u)).normalize();
    const c = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const mid = A.clone().addScaledVector(u, l1 * c).addScaledVector(p, l1 * Math.sqrt(1 - c * c));
    aim(B[upper], rest[lower].clone().sub(rest[upper]), mid.clone().sub(A));
    const low = A.clone().addScaledVector(u, d).sub(mid);
    aim(B[lower], rest[end].clone().sub(rest[lower]), low); return low.normalize();
  };
  const across = (v, axis) => v.clone().addScaledVector(axis, -v.dot(axis));
  const wristDir = (s) => inGroup(B['hand' + s]).sub(inGroup(B['farm' + s])).normalize();
  // porta il polso dove serve perche' il pugno si chiuda su `target` attorno all'asse `axis`
  const arm = (s, target, pole, axis) => {
    let n = across(rest['hand' + s].clone().sub(rest['farm' + s]).normalize(), axis).normalize();
    for (let i = 0; i < 3; i++) {
      reach('uarm' + s, 'farm' + s, 'hand' + s, target.clone().addScaledVector(n, -ARM), pole);
      const dir = across(wristDir(s), axis); if (dir.lengthSq() > .02) n.lerp(dir.normalize(), .8).normalize();
    }
    B['hand' + s].quaternion.identity(); B['hand' + s].updateWorldMatrix(false, true);
  };
  const basis = (axis, toward, q) => {   // Y = asse, Z = `toward` raddrizzato
    const z = across(toward, axis); if (z.lengthSq() < .01) z.set(1, 0, 0).addScaledVector(axis, -axis.x);
    z.normalize(); return q.setFromRotationMatrix(M.makeBasis(new THREE.Vector3().crossVectors(axis, z), axis, z));
  };
  const UPV = new THREE.Vector3(0, 1, 0);
  // il pugno sta davanti al polso vero (anche se il bersaglio era fuori portata) e il polso fasciato lo unisce al braccio
  const place = ({ s, hand, wrist }, axis) => {
    const w = inGroup(B['hand' + s]), dir = wristDir(s);
    let n = across(dir, axis); if (n.lengthSq() < .02) n = across(new THREE.Vector3(0, 0, 1), axis); n.normalize();
    hand.position.copy(w).addScaledVector(n, ARM); basis(axis, n, hand.quaternion);
    const from = w.clone().addScaledVector(dir, -.035), to = hand.position.clone().addScaledVector(n, -.055), span = to.clone().sub(from);
    wrist.position.copy(from).addScaledVector(span, .5); wrist.scale.y = Math.max(.02, span.length()); wrist.quaternion.setFromUnitVectors(UPV, span.normalize());
    return hand.position;
  };
  function apply(p) {
    last = p;
    B.hips.position.copy(rest.hips).add(V(p.hip));
    for (const n of ['hips', 'spine', 'chest', 'head']) B[n].quaternion.setFromEuler(E.set(...p[n], 'YXZ'));
    group.updateWorldMatrix(true, true);
    for (const [s, f] of [['R', p.rf], ['L', p.lf]]) {
      reach('thigh' + s, 'shin' + s, 'foot' + s, new THREE.Vector3(f[0], rest['foot' + s].y + f[2], rest['foot' + s].z + f[1]), new THREE.Vector3(0, 0, 1));
      aim(B['foot' + s], new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -f[2] * 1.6, 1));
    }
    const blade = V(p.blade).normalize(), two = p.two;
    arm('R', V(p.rh), V(p.re), blade);
    const grip = place(hands[0], blade).clone();
    // la spada sta nel pugno destro, di taglio verso il davanti
    // la punta striscia a terra invece di bucare il pavimento
    const low = (.02 - grip.y) / 1.33;
    if (blade.y < low) { const y = Math.max(-1, low), flat = Math.sqrt(1 - y * y) / Math.max(1e-6, Math.hypot(blade.x, blade.z)); blade.set(blade.x * flat, y, blade.z * flat); place(hands[0], blade); }
    sword.position.copy(grip).addScaledVector(blade, -GRIP);
    basis(blade.clone().negate(), V(p.flat), sword.quaternion);
    // sinistra: sull'impugnatura sotto la destra, oppure pugno chiuso lungo il fianco
    const loose = new THREE.Vector3(0, .15, 1).normalize(), axis = loose.clone().lerp(blade, two).normalize();
    arm('L', V(p.lh).lerp(grip.clone().addScaledVector(blade, -.14), two), V(p.le), axis);
    place(hands[1], axis);
  }

  api.play = (name) => { if (!ANIMS[name]) return; from = last; blend = 0; api.current = name; api.t = 0; };
  api.update = (dt) => {
    if (!B) return;
    api.t += dt; const a = ANIMS[api.current];
    if (a.len && api.t > a.len && !a.hold) api.play('idle');
    let p = ANIMS[api.current].at(api.t);
    if (blend < 1) { blend = Math.min(1, blend + dt / .25); p = mix(from, p, smooth(blend)); }
    apply(p);
    // la punta striscia solo quando cammina trascinando la spada
    const tip = V([0, tipY, 0]).applyQuaternion(sword.quaternion).add(sword.position);
    api.drag = (api.current === 'walk' || api.current === 'walkSlow') && blend >= 1 && tip.y < .06 ? tip : null;   // punta che striscia (spazio del personaggio)
    api.spark = spark(dt, api.drag);
  };
  return api;
}
