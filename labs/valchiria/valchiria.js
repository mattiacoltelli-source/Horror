// La Valchiria: guerriera con l'elmo cornuto e l'ascia runica. Il modello nasce da tools/valchiria/*.py.
// createValchiria() -> { group, ready, play(nome), update(dt), anims, axe(quale) }. Guarda verso +Z, la sua destra e' -X, misure in metri.
import * as THREE from 'three';
import { makeHand, keys } from '../../js/world/boia/boia.js';
import { createBracer } from './scudo.js';
import { createShaper, VALKYRIE_RIG, VALKYRIE_BODY } from '../../js/world/abbess-shape.js';

const V = (a) => new THREE.Vector3(...a), { clamp, smoothstep, lerp } = THREE.MathUtils, PI2 = Math.PI * 2;
const HAND = .8, BELOW = .125;   // misura delle mani; quanto sta sotto la sinistra sull'impugnatura

// ---- pose: rh = pugno destro, blade = verso la testa dell'ascia, edge = dove guarda il filo, two = due mani, rf/lf = piedi [x, z, alzata, punta girata, punta su], turn = giro intero su se' stessa
const STANCE = .62;   // quanto sono larghi i piedi rispetto alle pose scritte qui sotto
const BASE = { hip: [0, -.012, 0], hips: [0, 0, 0], spine: [.02, 0, 0], chest: [-.01, 0, 0], head: [.05, 0, 0],
  rh: [-.29, .86, .09], re: [-.25, 0, -1], blade: [-.23, -.77, .6], edge: [.75, -.5, .4], two: 0, lh: [.25, .84, .05], le: [.2, 0, -1], rf: [-.17, -.02, 0, -.2, 0], lf: [.17, .02, 0, .2, 0], turn: 0, fold: 0 };
const pose = (o = {}) => ({ ...BASE, ...o });
// colpo in piano: a = dove punta l'ascia vista dall'alto (0 davanti, -90 a destra, 90 a sinistra), up = quanto sale; il filo guarda dove sta andando
const flat = (a, up = 0, dip = -.6) => { const r = a * Math.PI / 180; return { blade: [Math.sin(r), up, Math.cos(r)], edge: [Math.cos(r), dip, -Math.sin(r)] }; };
const track = (list) => keys(list.map(([t, o]) => [t, pose(o)]));
const WIDE = { hip: [0, -.07, 0], rf: [-.29, -.1, 0, -.5, 0], lf: [.27, .1, 0, .28, 0], lh: [.46, .98, .24], le: [.8, -.2, -.6] };
const LUNGE = { ...WIDE, rf: [-.34, -.3, 0, -.7, 0], lf: [.27, .3, 0, .2, 0] };

const RAISE = { ...WIDE, rh: [-.47, 1.13, .16], blade: [-.55, .82, .1], edge: [-.82, -.5, .3], re: [-.6, -.6, -.5], chest: [0, -.08, 0] };
const SLASH = [[0, {}],
  [.34, RAISE],
  [.62, { ...WIDE, ...flat(-128, .45), rh: [-.5, 1.24, -.02], re: [-.7, -.5, -.5], hip: [-.05, -.09, -.05], hips: [0, -.32, 0], spine: [0, -.16, 0], chest: [0, -.28, 0], head: [.05, .62, 0], lh: [.3, 1.1, .4] }],
  [.72, { ...WIDE, ...flat(-92, .12), rh: [-.52, 1.2, .2], re: [-.6, -.7, -.4], hip: [-.01, -.1, 0], hips: [0, -.14, 0], spine: [.03, -.06, 0], chest: [.02, -.1, 0], head: [.05, .25, 0], lh: [.42, 1.02, .28] }],
  [.8, { ...LUNGE, ...flat(-20, -.24), rh: [-.2, 1.1, .52], re: [-.8, -.6, 0], hip: [.04, -.12, .04], hips: [.02, .12, 0], spine: [.07, .07, 0], chest: [.04, .1, 0], head: [.04, -.12, 0], lh: [.5, .96, .02] }],
  [.88, { ...LUNGE, ...flat(48, .1), rh: [.1, 1.13, .5], re: [-.9, -.35, .3], hip: [.06, -.13, .06], hips: [.03, .3, 0], spine: [.08, .16, 0], chest: [.05, .22, 0], head: [.04, -.45, 0], lh: [.5, .95, -.06] }],
  [1.02, { ...LUNGE, ...flat(82, .42), rh: [.24, 1.2, .38], re: [-.85, -.3, .45], hip: [.07, -.13, .06], hips: [.03, .4, 0], spine: [.08, .2, 0], chest: [.05, .3, 0], head: [.04, -.62, 0], lh: [.48, .97, -.1] }],
  [1.35, { ...LUNGE, ...flat(86, .5), rh: [.23, 1.21, .36], re: [-.85, -.3, .45], hip: [.06, -.12, .05], hips: [.03, .38, 0], spine: [.07, .19, 0], chest: [.05, .28, 0], head: [.04, -.58, 0], lh: [.48, .97, -.08] }],
  [1.68, { ...WIDE, ...flat(5, -.35), rh: [-.12, 1.02, .46], re: [-.8, -.5, -.1], hips: [.02, .08, 0], spine: [.05, .04, 0], chest: [.02, .05, 0], head: [.05, -.12, 0] }],
  [2.0, { ...WIDE, ...flat(-72, -.3), rh: [-.52, 1.02, .16], re: [-.6, -.5, -.6], hip: [-.02, -.05, 0], chest: [0, -.1, 0], head: [.05, .1, 0] }],
  [2.5, {}]];

// carica: l'ascia si accende, due mani, poi lo spazzo piu' largo e il rovescio infuocato
const CHARGE = [[0, {}],
  [.45, { ...RAISE, rh: [-.5, 1.12, .2] }],
  [1.0, { ...WIDE, rh: [-.42, 1.34, .24], blade: [-.05, .97, -.12], edge: [-.9, 0, .4], re: [-.75, -.65, -.1], hip: [0, -.08, 0], lh: [.44, 1.26, .26], le: [.75, -.65, -.1], chest: [-.05, 0, 0], head: [-.02, 0, 0] }],
  [1.45, { ...WIDE, two: 1, rh: [-.26, 1.3, .34], blade: [-.22, .96, -.06], edge: [-.9, -.2, .4], re: [-.9, -.45, -.1], le: [.7, -.7, .2], hip: [-.02, -.09, 0], hips: [0, -.12, 0], chest: [0, -.2, 0], head: [.03, .25, 0] }],
  [1.95, { ...WIDE, two: 1, rh: [-.29, 1.31, .31], blade: [-.32, .92, -.14], edge: [-.85, -.3, .4], re: [-.9, -.45, -.15], le: [.7, -.7, .2], hip: [-.03, -.11, -.02], hips: [0, -.16, 0], spine: [0, -.05, 0], chest: [0, -.24, 0], head: [.03, .32, 0] }],
  [2.25, { ...WIDE, ...flat(-138, .5), rh: [-.5, 1.3, -.05], re: [-.75, -.45, -.5], hip: [-.06, -.12, -.06], hips: [0, -.4, 0], spine: [0, -.2, 0], chest: [0, -.32, 0], head: [.05, .76, 0], lh: [.24, 1.14, .42] }],
  [2.36, { ...WIDE, ...flat(-94, .1), rh: [-.53, 1.18, .2], re: [-.6, -.7, -.4], hip: [-.01, -.13, 0], hips: [.02, -.16, 0], spine: [.04, -.06, 0], chest: [.03, -.1, 0], head: [.05, .28, 0], lh: [.42, 1.02, .28] }],
  [2.44, { ...LUNGE, ...flat(-18, -.26), rh: [-.18, 1.06, .54], re: [-.8, -.6, 0], hip: [.05, -.16, .07], hips: [.03, .16, 0], spine: [.1, .08, 0], chest: [.06, .1, 0], head: [.02, -.16, 0], lh: [.52, .96, -.04] }],
  [2.52, { ...LUNGE, ...flat(52, .12), rh: [.13, 1.12, .5], re: [-.9, -.35, .3], hip: [.08, -.17, .09], hips: [.04, .36, 0], spine: [.1, .18, 0], chest: [.06, .26, 0], head: [.02, -.55, 0], lh: [.5, .97, -.14] }],
  [2.66, { ...LUNGE, ...flat(86, .5), rh: [.27, 1.24, .36], re: [-.85, -.3, .45], hip: [.09, -.17, .09], hips: [.04, .46, 0], spine: [.1, .22, 0], chest: [.06, .32, 0], head: [.02, -.7, 0], lh: [.46, 1.0, -.18] }],
  [3.0, { ...LUNGE, ...flat(88, .55), rh: [.26, 1.25, .35], re: [-.85, -.3, .45], hip: [.08, -.16, .08], hips: [.04, .44, 0], spine: [.09, .21, 0], chest: [.06, .3, 0], head: [.02, -.66, 0], lh: [.46, 1.0, -.16] }],
  [3.22, { ...WIDE, ...flat(8, .0), edge: [-1, -.2, 0], rh: [-.1, 1.12, .5], re: [-.8, -.5, .1], hips: [.02, .1, 0], spine: [.05, .04, 0], chest: [.02, .06, 0], head: [.05, -.15, 0] }],
  [3.4, { ...WIDE, ...flat(-78, .02), edge: [-.2, -.5, -.85], rh: [-.58, 1.14, .16], re: [-.5, -.6, -.6], hip: [-.05, -.08, 0], hips: [0, -.16, 0], spine: [0, -.08, 0], chest: [0, -.18, 0], head: [.05, .3, 0] }],
  [3.62, { ...WIDE, ...flat(-94, -.12), edge: [0, -.9, -.4], rh: [-.6, 1.1, .08], re: [-.5, -.5, -.7], hip: [-.05, -.08, 0], hips: [0, -.2, 0], spine: [0, -.1, 0], chest: [0, -.2, 0], head: [.05, .34, 0] }],
  [4.3, {}]];

// fendente dall'alto: braccio destro sopra la testa, poi giu' in diagonale fino a terra davanti al piede sinistro
const TOP = { ...WIDE, rh: [-.2, 1.66, .06], blade: [-.25, .55, -.8], edge: [.1, .8, .55], re: [-.85, -.1, .4], hip: [-.04, -.06, -.06], hips: [0, -.22, 0], spine: [-.08, -.12, 0], chest: [-.1, -.2, 0], head: [.1, .5, 0], lh: [.34, 1.06, .36] };
const DOWN = { ...LUNGE, rh: [.13, .46, .5], blade: [.5, -.6, .62], edge: [.1, -1, 0], re: [-.95, .25, .2], hip: [.09, -.3, .1], hips: [.2, .24, 0], spine: [.42, .16, 0], chest: [.26, .16, 0], head: [-.2, -.2, 0], lh: [.7, 1.16, -.16], le: [.3, -.8, -.5] };
const CHOP = [[0, {}],
  [.32, RAISE],
  [.62, { ...WIDE, rh: [-.36, 1.56, .12], blade: [.28, .94, -.1], edge: [-.8, .2, .5], re: [-.95, -.2, .1], hip: [-.02, -.05, -.02], chest: [-.05, -.08, 0], head: [.05, .12, 0] }],
  [.92, TOP],
  [1.08, { ...TOP, rh: [-.19, 1.69, .04], blade: [-.27, .45, -.88], hip: [-.05, -.05, -.07] }],
  [1.17, { ...WIDE, rh: [-.02, 1.57, .38], blade: [.26, .88, .38], edge: [.75, -.4, .5], re: [-.9, -.3, .3], hip: [.02, -.1, .02], hips: [.04, -.04, 0], spine: [.06, -.02, 0], chest: [.04, -.02, 0], head: [.05, .06, 0], lh: [.5, 1.02, .08], le: [.6, -.5, -.6] }],
  [1.23, { ...LUNGE, rh: [.16, 1.22, .54], blade: [.62, .34, .7], edge: [.6, -.8, -.1], re: [-.9, -.3, .3], hip: [.05, -.16, .07], hips: [.1, .1, 0], spine: [.2, .07, 0], chest: [.14, .06, 0], head: [-.05, -.08, 0], lh: [.62, 1.08, -.06], le: [.4, -.7, -.5] }],
  [1.29, { ...LUNGE, rh: [.2, .84, .56], blade: [.6, -.4, .7], edge: [.3, -.95, 0], re: [-.95, .1, .25], hip: [.08, -.22, .09], hips: [.15, .2, 0], spine: [.32, .13, 0], chest: [.22, .13, 0], head: [-.15, -.16, 0], lh: [.68, 1.12, -.13], le: [.35, -.75, -.5] }],
  [1.35, { ...DOWN }],
  [1.5, { ...DOWN, hip: [.09, -.32, .1], spine: [.44, .16, 0] }],
  [1.95, { ...DOWN, hip: [.09, -.29, .1] }],
  [2.35, { ...WIDE, rh: [-.12, .92, .44], blade: [.05, -.72, .7], edge: [.85, -.3, -.4], re: [-.85, .1, -.1], hip: [.02, -.1, .03], hips: [.05, .04, 0], spine: [.12, .04, 0], chest: [.06, .03, 0], head: [0, -.05, 0] }],
  [2.9, {}]];

// lo schianto del buco nero: carica a due mani sopra la spalla destra, colpo a terra, l'ascia resta piantata mentre l'anello si allarga
const HOLE_DOWN = { ...DOWN, rf: [-.36, -.3, 0, -.7, 0], lf: [.3, .34, 0, .2, 0], rh: [.1, .46, .52], blade: [.5, -.6, .62], edge: [.1, -1, 0] };
const SLAM = [[0, {}],
  [.4, { ...RAISE, rh: [-.5, 1.06, .2] }],
  [.85, { ...WIDE, rh: [-.46, 1.5, .1], blade: [-.15, .98, -.05], edge: [-.9, .1, .4], re: [-.9, -.4, -.2], hip: [0, -.05, 0], chest: [-.05, -.06, 0], head: [-.02, .1, 0] }],
  [1.25, { ...WIDE, two: 1, rh: [-.28, 1.38, .3], blade: [-.2, .97, -.1], edge: [-.6, 0, .8], re: [-.9, -.45, 0], le: [.7, -.7, .2], hip: [-.03, -.08, -.03], hips: [0, -.2, 0], spine: [-.02, -.08, 0], chest: [-.03, -.2, 0], head: [.03, .4, 0] }],
  [1.65, { ...WIDE, two: 1, rh: [-.3, 1.52, .16], blade: [-.25, .75, -.6], edge: [-.3, .5, .8], re: [-.95, -.3, 0], le: [.6, -.7, .4], hip: [-.05, -.07, -.06], hips: [0, -.3, 0], spine: [-.06, -.12, 0], chest: [-.08, -.24, 0], head: [.06, .56, 0] }],
  [1.78, { ...WIDE, two: 1, rh: [-.08, 1.48, .4], blade: [.14, .92, .36], edge: [.7, -.35, .6], re: [-.9, -.4, .1], le: [.6, -.75, .3], hip: [0, -.12, .02], hips: [.05, -.06, 0], spine: [.08, -.03, 0], chest: [.05, -.04, 0], head: [.03, .1, 0] }],
  [1.85, { ...LUNGE, two: 1, rh: [.08, 1.1, .55], blade: [.46, .16, .86], edge: [.7, -.7, -.1], re: [-.9, -.3, .1], le: [.8, -.6, .1], hip: [.05, -.19, .08], hips: [.12, .1, 0], spine: [.24, .06, 0], chest: [.16, .06, 0], head: [-.08, -.05, 0] }],
  [1.92, { ...HOLE_DOWN, two: 1, le: [.9, .1, .1], rh: [.1, .64, .55], blade: [.5, -.4, .74] }],
  [1.97, { ...HOLE_DOWN, two: 1, le: [.9, .1, .1] }],
  [2.3, { ...HOLE_DOWN, two: 1, le: [.85, -.3, 0], hip: [.09, -.32, .1], spine: [.44, .16, 0] }],
  [2.52, { ...HOLE_DOWN, two: .3, lh: [.6, .8, .24], le: [.6, -.6, -.3], hip: [.09, -.32, .1] }],
  [2.8, { ...HOLE_DOWN, two: 0, lh: [.7, 1.04, -.04], hip: [.09, -.3, .1] }],
  [3.6, { ...HOLE_DOWN, two: 0, lh: [.71, 1.05, -.08], hip: [.09, -.29, .1], head: [-.3, -.2, 0] }],
  [4.1, { ...WIDE, rh: [-.14, .92, .44], blade: [.02, -.72, .7], edge: [.85, -.3, -.4], re: [-.85, .1, -.1], hip: [.02, -.1, .03], hips: [.05, .04, 0], spine: [.12, .04, 0], chest: [.06, .03, 0], head: [0, -.05, 0] }],
  [4.7, {}]];

// difesa: l'asta di traverso davanti al petto, tutte e due le mani; il colpo la spinge indietro
const BLOCK = { ...WIDE, two: 1, rh: [-.2, 1.2, .44], blade: [-.5, .86, .1], edge: [-.5, -.2, .85], re: [-.95, -.35, -.1], le: [.75, -.65, .1], hip: [0, -.1, -.02], hips: [0, -.1, 0], chest: [.02, -.12, 0], head: [.08, .2, 0] };
const PARRY = [[0, {}], [.3, BLOCK], [.42, { ...BLOCK, rh: [-.2, 1.19, .36], hip: [0, -.14, -.07], spine: [-.07, 0, 0], rf: [-.32, -.24, 0, -.6, 0] }], [.75, { ...BLOCK, rf: [-.32, -.24, 0, -.6, 0] }], [1.1, { ...BLOCK, rf: [-.3, -.18, 0, -.5, 0] }], [1.6, {}]];
const HURT = [[0, {}],
  [.13, { ...WIDE, hip: [0, -.07, -.13], hips: [-.05, .14, 0], spine: [-.2, .14, .06], chest: [-.16, .14, 0], head: [-.28, .16, .12], lh: [.62, 1.2, .26], rf: [-.28, -.26, 0, -.5, 0], rh: [-.56, 1.02, .06], blade: [-.45, -.8, .3] }],
  [.48, { ...WIDE, hip: [0, -.13, -.09], spine: [.16, 0, 0], chest: [.06, 0, 0], head: [.24, 0, 0], lh: [.46, 1.02, .26], rf: [-.28, -.26, 0, -.5, 0], rh: [-.48, .92, .14], blade: [-.4, -.8, .42] }], [1.2, {}]];
const KNEEL = { hip: [0, -.5, -.05], rf: [-.17, -.38, -.01, -.15, 0], lf: [.18, -.36, -.01, .15, 0] };
const FALL = [[0, {}],
  [.3, { ...WIDE, hip: [0, -.07, -.07], spine: [-.16, 0, .06], chest: [-.1, 0, 0], head: [-.34, 0, .16], lh: [.56, 1.1, .2], rh: [-.52, .98, .1], blade: [-.5, -.75, .42] }],
  [1.2, { ...KNEEL, spine: [.12, 0, 0], head: [.25, 0, .06], lh: [.4, .6, .2], rh: [-.46, .56, .24], blade: [-.72, -.42, .55], edge: [.3, -.9, .1] }],
  [2.3, { ...KNEEL, hip: [0, -.55, -.03], spine: [.4, 0, .05], chest: [.24, 0, 0], head: [.5, 0, .14], lh: [.32, .3, .4], le: [1, 0, -.3], rh: [-.42, .3, .42], blade: [-.8, -.2, .56], edge: [.2, -.95, 0], re: [-1, 0, -.3] }],
  [3.2, { ...KNEEL, hip: [0, -.57, -.03], spine: [.47, 0, .07], chest: [.28, 0, 0], head: [.58, 0, .18], lh: [.32, .24, .42], le: [1, 0, -.3], rh: [-.42, .26, .43], blade: [-.8, -.17, .57], edge: [.2, -.95, 0], re: [-1, 0, -.3] }]];

// giro completo: il braccio resta teso a destra e a girare e' lei, sul piede sinistro
const ARM_OUT = { rh: [-.66, 1.17, .12], re: [-.3, -.8, -.5], lh: [.5, 1.0, -.12] };
const SPIN_KEYS = [[0, {}],
  [.45, { ...WIDE, ...flat(-122, .16), ...ARM_OUT, rh: [-.56, 1.12, -.02], hip: [-.05, -.1, -.03], hips: [0, -.3, 0], spine: [0, -.14, 0], chest: [0, -.25, 0], head: [.05, .6, 0], lh: [.36, 1.08, .36] }],
  [.6, { ...WIDE, ...flat(-126, .06), ...ARM_OUT, rh: [-.56, 1.14, -.05], hip: [-.05, -.12, -.03], hips: [0, -.36, 0], spine: [0, -.16, 0], chest: [0, -.28, 0], head: [.05, .7, 0], lh: [.34, 1.08, .36], turn: -.1 }],
  [.85, { ...WIDE, ...flat(-100, -.1), ...ARM_OUT, hip: [.04, -.08, 0], hips: [.02, -.05, 0], spine: [.04, 0, 0], chest: [.02, .02, 0], head: [.05, .3, 0], rf: [-.24, -.08, .09, -.3, -.2], turn: 1.7 }],
  [1.05, { ...WIDE, ...flat(-92, -.12), ...ARM_OUT, hip: [.05, -.07, 0], hips: [.02, .05, 0], spine: [.04, .05, 0], chest: [.02, .08, 0], head: [.05, .25, 0], rf: [-.24, .02, .1, -.3, -.2], turn: 3.9 }],
  [1.3, { ...LUNGE, ...flat(-84, .08), ...ARM_OUT, hip: [.02, -.13, .03], hips: [.02, .08, 0], spine: [.05, .06, 0], chest: [.03, .1, 0], head: [.05, -.1, 0], turn: 6.05 }],
  [1.5, { ...LUNGE, ...flat(-66, .1), ...ARM_OUT, rh: [-.56, 1.15, .36], hip: [.02, -.14, .04], hips: [.02, .12, 0], spine: [.05, .08, 0], chest: [.03, .12, 0], head: [.05, -.25, 0], turn: PI2 }],
  [1.85, { ...WIDE, ...flat(-70, -.05), ...ARM_OUT, rh: [-.56, 1.1, .3], hips: [.02, .06, 0], head: [.05, -.08, 0], turn: PI2 }],
  [2.4, { turn: PI2 }]];

const IDLE = (t) => { const b = Math.sin(t * 1.6); return pose({ hip: [Math.sin(t * .5) * .008, -.014 - b * .002, 0], spine: [.02, 0, Math.sin(t * .5) * .008], chest: [-.01 + b * .016, 0, 0], head: [.05 - b * .012, Math.sin(t * .41) * .1, 0], rh: [-.29, .86 + b * .005, .09], lh: [.25, .84 + b * .006, .05 + b * .004] }); };
// passo: il piede in appoggio scorre indietro alla velocita' del corpo; tacco, pianta, punta
const step = (u, stance, stride, height, kick) => {
  if (u < stance) { const k = u / stance, e = Math.max(0, (k - .62) / .38); return [stride * (1 - 2 * k), .085 * e * e * kick, .32 * Math.max(0, 1 - k / .16) * (1.4 - kick) - .0]; }
  const k = (u - stance) / (1 - stance), s = k * k * (3 - 2 * k); return [stride * (-1 + 2 * s), .085 * kick * (1 - k) ** 2 + height * Math.sin(Math.min(1, k * 1.12) * Math.PI) * (1 - .45 * k), .3 * k * k];
};
const walk = (T, stride, o = {}) => (t) => {
  const p = (t / T) % 1, c = Math.cos(p * PI2), s = Math.sin(p * PI2), [rz, ry, rt] = step(p, .62, stride, .075, 1), [lz, ly, lt] = step((p + .5) % 1, .62, stride, .075, 1), dip = Math.cos((p - .06) * 2 * PI2);
  return pose({ rf: [-.095, rz, ry, -.12, rt], lf: [.095, lz, ly, .12, lt], hip: [-Math.sin((p - .05) * PI2) * .024, -.032 - dip * .014, 0], hips: [.02, -c * .1, Math.sin((p - .05) * PI2) * .04], spine: [.04, c * .06, -Math.sin((p - .05) * PI2) * .03], chest: [0, c * .1, 0], head: [.04, -c * .06, 0],
    rh: [-.3, .86 - dip * .006, .09 - c * .07], blade: [-.24, -.66, .71 - c * .03], lh: [.27, .85 + Math.abs(c) * .02, .06 + c * stride * .8], le: [.25, -.1, -1], ...o });
};
const run = (T, stride) => (t) => {
  const p = (t / T) % 1, c = Math.cos((p + .04) * PI2), foot = (u, side) => {      // appoggio breve, poi il tallone sale dietro e il ginocchio passa avanti
    const st = .36; if (u < st) { const k = u / st; return [side * .085, stride * (.62 - 1.62 * k), .1 * Math.max(0, (k - .6) / .4) ** 2, side * .06, .12 * (1 - k)]; }
    const k = (u - st) / (1 - st), e = k * k * (3 - 2 * k); return [side * .085, stride * (-1 + 1.62 * e), .1 * (1 - k) ** 2 + .34 * Math.sin(Math.PI * Math.min(1, k ** .8)) * (1 - .35 * k), side * .06, lerp(-.5, .16, Math.min(1, k * 1.5))]; };
  const hop = Math.cos((p - .18) * 2 * PI2);
  return pose({ rf: foot(p, -1), lf: foot((p + .5) % 1, 1), hip: [0, -.07 - hop * .032, 0], hips: [.12, -c * .2, 0], spine: [.13, c * .14, 0], chest: [.08, c * .2, 0], head: [-.16, -c * .1, 0],
    rh: [-.34, .98 - hop * .012, .02 - c * .15], blade: [-.35, -.5, .8], edge: [.35, -.8, -.4], re: [-.7, .1, -.8], lh: [.28 - Math.max(0, c) * .1, 1.03 + Math.max(0, c) * .14, .13 + c * .27], le: [.25, -.35, -1] });
};

export const ANIMS = {
  idle: { name: 'Riposo', loop: true, at: IDLE },
  walk: { name: 'Camminata lenta', loop: true, at: walk(1.5, .25) },
  run: { name: 'Corsa', loop: true, at: run(.72, .42) },
  slash: { name: 'Fendente', len: 2.5, at: track(SLASH) },
  chop: { name: 'Colpo dall’alto', len: 2.9, at: track(CHOP) },
  spin: { name: 'Giro completo', len: 2.4, at: track(SPIN_KEYS) },
  charge: { name: 'Colpo caricato', len: 4.3, at: track(CHARGE) },
  slam: { name: 'Buco nero', len: 4.7, at: track(SLAM) },
  parry: { name: 'Parata', len: 1.6, at: track(PARRY) },
  hit: { name: 'Colpo subito', len: 1.2, at: track(HURT) },
  death: { name: 'Caduta', len: 3.2, hold: true, at: track(FALL) },
};

// ---- telo a nodi (verlet) appeso a un osso e tenuto fuori dal corpo: capsule = [A, B, raggio A, raggio B] nello spazio del personaggio
function sheet({ W, H, home, pin, drag = .97, stiff = 5 }) {
  const n = W * H, p = [], q = [], links = [], d = new THREE.Vector3(), c = new THREE.Vector3(), at = (i, j) => j * W + i;
  const h = Array.from({ length: n }, (_, i) => home(i % W / Math.max(1, W - 1), Math.floor(i / W) / (H - 1)));
  for (const v of h) { p.push(v.clone()); q.push(v.clone()); }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) for (const [a, b, k] of [[1, 0, 1], [0, 1, 1], [1, 1, .6], [-1, 1, .6], [0, 2, .35]]) if (i + a >= 0 && i + a < W && j + b < H) links.push([at(i, j), at(i + a, j + b), h[at(i, j)].distanceTo(h[at(i + a, j + b)]), k]);
  return { W, H, p, q,
    step(dt, hook, capsules, wind) {                                                  // hook(v) porta un punto dalla posa di riposo a dov'e' adesso l'osso
      for (let i = 0; i < n; i++) {
        if (i < pin * W) { hook(p[i].copy(h[i])); q[i].copy(p[i]); continue; }
        d.copy(p[i]).sub(q[i]).multiplyScalar(drag).clampLength(0, .1); q[i].copy(p[i]); p[i].add(d); p[i].y -= 9.8 * dt * dt; p[i].addScaledVector(wind, dt * dt * (1 + .6 * Math.sin(i * 1.7 + p[i].y * 9)));
      }
      for (let k = 0; k < stiff; k++) {
        for (const [a, b, len, s] of links) { d.copy(p[b]).sub(p[a]); const l = d.length() || 1e-6, e = (l - len) / l * s; if (a < pin * W) { if (b >= pin * W) p[b].addScaledVector(d, -e); } else { p[a].addScaledVector(d, e * .5); p[b].addScaledVector(d, -e * .5); } }
        for (let i = pin * W; i < n; i++) {
          const v = p[i];
          for (const [A, B, ra, rb] of capsules) { d.copy(B).sub(A); const t = clamp(c.copy(v).sub(A).dot(d) / Math.max(1e-6, d.lengthSq()), 0, 1), r = ra + (rb - ra) * t; c.copy(A).addScaledVector(d, t); d.copy(v).sub(c); const l = d.length(); if (l < r) { v.copy(c).addScaledVector(d, r / Math.max(1e-4, l)); q[i].lerp(v, .25); } }
          if (v.y < .015) { v.y = .015; q[i].lerp(v, .4); }
        }
      }
    },
    sample(u, v, out) { const x = clamp(u, 0, 1) * (W - 1), y = clamp(v, 0, 1) * (H - 1), i = Math.min(W - 2, Math.floor(x)), j = Math.min(H - 2, Math.floor(y)), a = x - i, b = y - j; return out.copy(p[at(i, j)]).multiplyScalar((1 - a) * (1 - b)).addScaledVector(p[at(i + 1, j)], a * (1 - b)).addScaledVector(p[at(i, j + 1)], (1 - a) * b).addScaledVector(p[at(i + 1, j + 1)], a * b); } };
}

export function createValchiria({ base = './', shape = true, hands: handBase = new URL('../../js/world/boia/', import.meta.url).href } = {}) {
  const group = new THREE.Group(), rig = new THREE.Group(); group.name = 'valchiria'; group.add(rig);   // rig gira nel colpo a 360 gradi; stoffe e capelli restano fuori e gli corrono dietro
  const api = { group, anims: ANIMS, current: 'idle', t: 0, wind: 0 };
  let B = null, rest = null, bracer = null, axe = null, hands = null, cloth = null, blend = 1, from = null, last = pose(), data = null, axeMat = null;
  const texture = (url, srgb = true, flip = false) => new Promise((res, rej) => new THREE.TextureLoader().load(url, (t) => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.flipY = flip; t.anisotropy = 4; res(t); }, undefined, rej));
  const get = (n, how, b = base) => fetch(b + n).then((r) => { if (!r.ok) throw new Error(n + ' ' + r.status); return r[how](); });

  api.ready = Promise.all([get('corpo.json', 'json'), get('corpo.bin', 'arrayBuffer'), texture(base + 'corpo.webp'), texture(base + 'corpo_n.webp', false), texture(base + 'corpo_m.webp', false), texture(base + 'corpo_e.webp'),
    get('ascia.json', 'json'), texture(base + 'ascia.webp', true, true), texture(base + 'ascia_e.webp', true, true), get('mano.json', 'json', handBase), texture(base + 'mano.webp', true, true), texture(base + 'stoffe.webp'), texture(base + 'scudo.webp', true, true), texture(base + 'scudo_e.webp', true, true)]).then(([meta, bin, map, normalMap, orm, emissiveMap, axeData, axeMap, axeGlow, handData, handMap, clothMap, bracerMap, bracerGlow]) => {
    const bones = {}, world = {}; data = { axe: axeData };
    for (const [name, parent, p] of meta.bones) { const b = bones[name] = new THREE.Bone(); b.name = name; world[name] = V(p); b.position.copy(world[name]); if (parent) { b.position.sub(world[parent]); bones[parent].add(b); } }
    const read = (k, T) => new T(bin, meta.chunks[k][0], meta.chunks[k][1]), g = new THREE.BufferGeometry(), raw = read('position', Int16Array), P = new Float32Array(raw.length); for (let i = 0; i < raw.length; i++) P[i] = raw[i] / 10000;
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(read('normal', Int8Array), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(read('uv', Uint16Array), 2, true));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(read('skinIndex', Uint8Array), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(read('skinWeight', Uint8Array), 4, true)); g.setIndex(new THREE.BufferAttribute(read('index', Uint16Array), 1));
    const ao = read('ao', Uint8Array), col = new Uint8Array(ao.length * 3); for (let i = 0; i < ao.length; i++) col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = ao[i]; g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
    const skin = new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(.8, .8), roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, emissiveMap, emissive: 0xffffff, emissiveIntensity: 2.2, vertexColors: true, side: THREE.DoubleSide });
    const body = new THREE.SkinnedMesh(g, skin); body.name = 'corpo'; body.frustumCulled = false; body.castShadow = true; body.add(bones.hips); rig.add(body); group.updateMatrixWorld(true); body.bind(new THREE.Skeleton(meta.bones.map(([n]) => bones[n])));
    B = bones; rest = world;
    if (shape) createShaper(body, VALKYRIE_RIG)(VALKYRIE_BODY);   // proporzioni scelte dal banco labs/corpo
    axe = new THREE.Group(); axe.name = 'ascia'; axeMat = new THREE.MeshStandardMaterial({ map: axeMap, emissiveMap: axeGlow, emissive: 0xffffff, emissiveIntensity: 1.4, metalness: .5, roughness: .42 });
    for (const [k, metal] of [['head', .55], ['haft', 0]]) { const a = new THREE.BufferGeometry(), d = axeData[k]; a.setAttribute('position', new THREE.Float32BufferAttribute(d.position, 3)); a.setAttribute('uv', new THREE.Float32BufferAttribute(d.uv, 2)); a.setIndex(d.index); a.computeVertexNormals(); const m = new THREE.Mesh(a, metal ? axeMat : new THREE.MeshStandardMaterial({ map: axeMap, roughness: .85, metalness: 0 })); m.name = k; m.castShadow = true; axe.add(m); }
    rig.add(axe);
    const glove = new THREE.MeshStandardMaterial({ map: handMap, roughness: .62, metalness: 0 });
    hands = [['R', 1], ['L', -1]].map(([s, side]) => { const h = { s, ...makeHand(handData, glove, side) }; h.group.scale.setScalar(HAND); h.grip.multiplyScalar(HAND); rig.add(h.group); return h; });
    bracer = createBracer(bracerMap, bracerGlow); rig.add(bracer);
    cloth = dress(clothMap); apply(pose()); for (let i = 0; i < 40; i++) cloth(1 / 60); return api;
  });

  // ---- stoffa rossa davanti e dietro, chioma e due ciocche davanti alle spalle
  function dress(map) {
    const S = 1.8 / 666, px = (x, y, z) => new THREE.Vector3(x * S, (722 - y) * S, z * S), wide = (u) => u * 2 - 1;
    const parts = {
      front: { bone: 'hips', s: sheet({ W: 5, H: 9, pin: 1, drag: .955, home: (u, v) => px(wide(u) * (27 + 5 * v), 352 + v * 172, 40 - 5 * wide(u) ** 2 + v * 3) }) },
      back: { bone: 'hips', s: sheet({ W: 6, H: 9, pin: 1, drag: .955, home: (u, v) => px(wide(u) * (37 + 5 * v), 341 + v * 178, -49 + 9 * wide(u) ** 2 - v * 6) }) },
      hair: { bone: 'head', s: sheet({ W: 6, H: 10, pin: 2, drag: .97, home: (u, v) => { const a = wide(u); return px(a * lerp(32, 44, v), 112 + v * 178, -34 + 14 * a * a - 12 * smoothstep(v, 0, .25)); } }) },
      lockR: { bone: 'head', s: sheet({ W: 2, H: 8, pin: 1, drag: .96, stiff: 4, home: (u, v) => px(-22 - wide(u) * 5 - v * 15, 104 + v * 116, 2 + 34 * smoothstep(v, 0, .75)) }) },
      lockL: { bone: 'head', s: sheet({ W: 2, H: 8, pin: 1, drag: .96, stiff: 4, home: (u, v) => px(22 - wide(u) * 5 + v * 15, 104 + v * 116, 2 + 34 * smoothstep(v, 0, .75)) }) },
    };
    const material = (o) => { const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, metalness: 0, vertexColors: true, ...o }); return m; };
    const fabric = material({ alphaTest: .5, roughness: .95 }), strands = material({ alphaTest: .38, roughness: .62, envMapIntensity: .45 });
    const inv = {}; for (const { bone } of Object.values(parts)) inv[bone] = new THREE.Matrix4().makeTranslation(...rest[bone].clone().negate().toArray());
    // telo: griglia fitta campionata dal foglio di nodi
    const surface = (s, [u0, u1], nu, nv) => { const geo = new THREE.PlaneGeometry(1, 1, nu - 1, nv - 1), uv = geo.attributes.uv, c = []; for (let i = 0; i < uv.count; i++) { const v = 1 - uv.getY(i), k = .5 + .5 * smoothstep(v, 0, .3); uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v); c.push(k, k, k); } geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      const m = new THREE.Mesh(geo, fabric); m.frustumCulled = false; m.castShadow = true; group.add(m); const pos = geo.attributes.position, o = new THREE.Vector3(); return () => { for (let j = 0, i = 0; j < nv; j++) for (let k = 0; k < nu; k++, i++) { s.sample(k / (nu - 1), j / (nv - 1), o); pos.setXYZ(i, o.x, o.y, o.z); } pos.needsUpdate = true; geo.computeVertexNormals(); }; };
    // ciocche: nastri sovrapposti che seguono il foglio, ognuno col suo strato, la sua larghezza e un filo di disordine
    const locks = (list) => {
      const R = 11, n = list.length, geo = new THREE.BufferGeometry(), pos = new Float32Array(n * R * 9), nor = new Float32Array(n * R * 9), uv = [], c = [], ix = [];
      list.forEach((l, k) => { for (let j = 0; j < R; j++) { const v = j / (R - 1); for (let e = 0; e < 3; e++) { uv.push(.625 + (l.tile + .02 + e / 2 * .96) / 4 * .375, v * .995); const w = l.tone * (.3 + .7 * smoothstep(v, .02, .3)); c.push(w * (l.red ? 5.5 : 1), w * (l.red ? .55 : 1), w * (l.red ? .6 : 1)); if (j && e) { const a = (k * R + j) * 3 + e; ix.push(a - 4, a - 3, a - 1, a - 3, a, a - 1); } } } });
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); geo.setIndex(ix);
      const m = new THREE.Mesh(geo, strands); m.name = 'capelli'; m.frustumCulled = false; m.castShadow = true; group.add(m); const o = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3(), S_ = new THREE.Vector3();
      return () => { let i = 0; for (const l of list) for (let j = 0; j < R; j++) {
        const v = j / (R - 1) * l.len, u = l.u + Math.sin(v * 5 + l.seed) * .035 * v; l.s.sample(u, v, o); l.s.sample(u + .06, v, a); l.s.sample(u - .06, v, b); S_.copy(a).sub(b).normalize(); l.s.sample(u, Math.min(1, v + .06), a); l.s.sample(u, Math.max(0, v - .06), b); T.copy(a).sub(b); N.crossVectors(S_, T).normalize().multiplyScalar(l.side);
        const w = l.w * (1 - .35 * v), h = l.layer * (.35 + .65 * Math.min(1, v * 4)); for (let e = -1; e <= 1; e++) { a.copy(o).addScaledVector(S_, e * w).addScaledVector(N, h + (e ? -w * .22 : w * .12)); pos.set([a.x, a.y, a.z], i); b.copy(N).addScaledVector(S_, e * .55 * l.side ** 2).normalize(); nor.set([b.x, b.y, b.z], i); i += 3; } }
      geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true; };
    };
    const list = []; let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let layer = 0; layer < 4; layer++) for (let i = 0; i < 9; i++) list.push({ s: parts.hair.s, u: (i + .5 + (layer % 2 ? .25 : -.25)) / 9, layer: layer * .011, w: .026 + rnd() * .008, len: .86 + rnd() * .16 - layer * .03, tile: Math.floor(rnd() * 4), tone: .55 + layer * .13 + rnd() * .12, seed: rnd() * 9, side: 1, red: layer > 1 && (i === 5 || (i === 2 && layer === 3)) });
    for (const [s, side] of [[parts.lockR.s, 1], [parts.lockL.s, 1]]) for (let i = 0; i < 4; i++) list.push({ s, u: .5 + (i - 1.5) * .32, layer: i % 2 * .008 - .004, w: .019 + rnd() * .006, len: .85 + rnd() * .15, tile: i, tone: .7 + rnd() * .25, seed: rnd() * 9, side, red: i === 2 });
    const draw = [surface(parts.front.s, [.004, .246], 9, 17), surface(parts.back.s, [.254, .621], 11, 17), locks(list)], STEP = 1 / 60, wind = new THREE.Vector3(); let left = 0, clock = 0;
    const M = {}, was = {}, P0 = {}, tmp = new THREE.Matrix4(), g0 = new THREE.Matrix4(), J = {}; for (const n of ['hips', 'head']) M[n] = new THREE.Matrix4();
    const joint = (n) => (J[n] ??= new THREE.Vector3()).setFromMatrixPosition(tmp.multiplyMatrices(g0, B[n].matrixWorld)), off = (n, x, y, z) => (J[n + x + y + z] ??= new THREE.Vector3()).set(x, y, z).applyMatrix4(tmp.multiplyMatrices(g0, B[n].matrixWorld));
    let turned = 0; const up = new THREE.Vector3(0, 1, 0);
    return (dt, turn = 0) => {
      turned += turn; left = Math.min(.05, left + dt); if (left < STEP) return; group.updateWorldMatrix(true, true); g0.copy(group.matrixWorld).invert();
      if (Math.abs(turned) > 1e-4) { const k = turned * .74; for (const { s } of Object.values(parts)) for (const a of [s.p, s.q]) for (const v of a) v.sub(joint('hips')).applyAxisAngle(up, k).add(J.hips); } turned = 0;
      for (const n of ['hips', 'head']) { M[n].multiplyMatrices(g0, B[n].matrixWorld).multiply(inv[n]); }
      const legs = []; for (const s of ['R', 'L']) legs.push([joint('thigh' + s), joint('shin' + s), .112, .068], [J['shin' + s], joint('foot' + s), .074, .06]);
      const low = [...legs, [J.thighR, J.thighL, .118, .118]], torso = [[off('chest', -.06, -.2, .005), off('chest', -.075, .14, -.01), .097, .098], [off('chest', .06, -.2, .005), off('chest', .075, .14, -.01), .097, .098], [off('chest', 0, .2, -.01), off('head', 0, .1, .0), .062, .1], [off('pauldronR', -.02, .0, 0), off('uarmR', -.05, -.1, 0), .078, .07], [off('pauldronL', .02, .0, 0), off('uarmL', .05, -.1, 0), .078, .07]];
      const waist = [...torso, [off('hips', -.06, .06, 0), off('hips', -.06, -.06, 0), .12, .12], [off('hips', .06, .06, 0), off('hips', .06, -.06, 0), .12, .12]];
      for (; left >= STEP; left -= STEP) { clock += STEP; wind.set(Math.sin(clock * .9) * .25, 0, -api.wind * (1 + .3 * Math.sin(clock * 6)) + .15 * Math.sin(clock * 1.3)); for (const [k, { s, bone }] of Object.entries(parts)) s.step(STEP, (v) => v.applyMatrix4(M[bone]), bone === 'hips' ? low : waist, wind); }
      for (const f of draw) f();
    };
  }

  // ---- ossa: due segmenti verso un bersaglio e presa della mano, come nel Boia
  const E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Quaternion(), R = new THREE.Quaternion(), M = new THREE.Matrix4();
  const inRig = (bone) => rig.worldToLocal(bone.getWorldPosition(new THREE.Vector3())), rigQ = () => rig.getWorldQuaternion(R).invert();
  const aim = (bone, a, d, k = 1) => { Q.setFromUnitVectors(a.clone().normalize(), d.clone().normalize()); bone.parent.getWorldQuaternion(P); P.premultiply(rigQ()); Q.premultiply(P.invert()); if (k < 1) bone.quaternion.identity().slerp(Q, k); else bone.quaternion.copy(Q); bone.updateWorldMatrix(false, true); };
  // come aim, ma il ginocchio (o il gomito) guarda verso `pole`: niente gambe avvitate
  const aimTo = (bone, a, d, hint, pole) => { const mk = (y, z) => { y = y.clone().normalize(); z = z.clone().addScaledVector(y, -z.dot(y)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(M.makeBasis(new THREE.Vector3().crossVectors(y, z), y, z)); }; Q.copy(mk(d, pole)).multiply(mk(a, hint).invert()); bone.parent.getWorldQuaternion(P); P.premultiply(rigQ()); bone.quaternion.copy(P.invert().multiply(Q)); bone.updateWorldMatrix(false, true); };
  const reach = (upper, lower, end, target, pole) => {
    const l1 = rest[lower].distanceTo(rest[upper]), l2 = rest[end].distanceTo(rest[lower]), armed = upper.startsWith('uarm'); B[upper].position.copy(rest[upper]).sub(rest[B[upper].parent.name]); B[upper].updateWorldMatrix(false, true);
    if (armed) { const to = target.clone().sub(inRig(B[upper])), far = clamp(to.length() - (l1 + l2) * .95, 0, .09); if (far > 0) { B[upper].parent.getWorldQuaternion(P); P.premultiply(rigQ()).invert(); B[upper].position.add(to.setLength(far).applyQuaternion(P)); B[upper].updateWorldMatrix(false, true); } }
    const A = inRig(B[upper]), u = target.clone().sub(A), d = clamp(u.length(), Math.abs(l1 - l2) + .02, l1 + l2 - .001); u.normalize(); const p = pole.clone().addScaledVector(u, -pole.dot(u)).normalize(), c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), mid = A.clone().addScaledVector(u, l1 * c).addScaledVector(p, l1 * Math.sqrt(1 - c * c)), low = A.clone().addScaledVector(u, d).sub(mid);
    if (armed) { aim(B[upper], rest[lower].clone().sub(rest[upper]), mid.clone().sub(A)); aim(B[lower], rest[end].clone().sub(rest[lower]), low); }
    else { const Z = new THREE.Vector3(0, 0, 1); aimTo(B[upper], rest[lower].clone().sub(rest[upper]), mid.clone().sub(A), Z, pole); aimTo(B[lower], rest[end].clone().sub(rest[lower]), low, Z, pole); }
    return low.normalize();
  };
  const across = (v, axis) => v.clone().addScaledVector(axis, -v.dot(axis)), wristDir = (s) => inRig(B['hand' + s]).sub(inRig(B['farm' + s])).normalize();
  const TAU = [44, 100].map(THREE.MathUtils.degToRad), EASY = THREE.MathUtils.degToRad(15), HR = new THREE.Quaternion(), HL = new THREE.Quaternion(); let roll = Infinity;
  const facing = (side, dir, thumb, q) => { const x = across(thumb, dir).normalize().multiplyScalar(side); return q.setFromRotationMatrix(M.makeBasis(x, dir, new THREE.Vector3().crossVectors(x, dir))); };
  const orient = (hand, f, axis, hold) => {
    const e = across(f, axis); if (e.lengthSq() < 1e-3) e.copy(across(new THREE.Vector3(0, 0, 1), axis)); e.normalize();
    if (hand.e && roll < 3) { const was = across(hand.e.clone().applyQuaternion(Q.setFromUnitVectors(hand.axis, axis)), axis).normalize(), a = Math.atan2(new THREE.Vector3().crossVectors(was, e).dot(axis), was.dot(e)); if (Math.abs(a) > roll) e.copy(was).applyAxisAngle(axis, Math.sign(a) * roll); }
    hand.next = e; const tau = clamp(Math.acos(clamp(f.dot(axis), -1, 1)), ...TAU), h = axis.clone().multiplyScalar(Math.cos(tau)).addScaledVector(e, Math.sin(tau)); facing(hand.side, h, axis, HR);
    if (hold < 1) HR.copy(facing(hand.side, f, new THREE.Vector3(hand.side * .8, 0, .6), HL).slerp(HR, hold)); return { q: HR, tau };
  };
  const arm = (hand, target, pole, axis, hold) => {
    const s = hand.s, f = rest['hand' + s].clone().sub(rest['farm' + s]).normalize();
    for (let i = 0; i < 5; i++) { const { q } = orient(hand, f, axis, hold); reach('uarm' + s, 'farm' + s, 'hand' + s, target.clone().sub(hand.grip.clone().applyQuaternion(q)), pole); f.lerp(wristDir(s), i ? .7 : 1).normalize(); }
    B['hand' + s].quaternion.identity(); B['hand' + s].updateWorldMatrix(false, true);
  };
  const place = (hand, axis, hold) => {
    const f = wristDir(hand.s), { q, tau } = orient(hand, f, axis, hold); hand.group.position.copy(inRig(B['hand' + hand.s])); hand.group.quaternion.copy(q); hand.set(hold, THREE.MathUtils.radToDeg(tau), f); hand.axis = axis.clone(); hand.e = hand.next;
    hand.bend = THREE.MathUtils.radToDeg(f.angleTo(new THREE.Vector3(0, 1, 0).applyQuaternion(q))); return hand.grip.clone().applyQuaternion(q).add(hand.group.position);
  };
  let spun = 0;
  function apply(p, dt = 1) {
    spun = p.turn - last.turn; if (Math.abs(spun) > 1) spun -= Math.sign(spun) * PI2 * Math.round(Math.abs(spun) / PI2); last = p; roll = dt * 13;
    // giro: perno sul piede sinistro
    const c = Math.cos(p.turn), s = Math.sin(p.turn), px = p.lf[0] * STANCE, pz = p.lf[1]; rig.rotation.y = p.turn; rig.position.set(px - (px * c + pz * s), 0, pz - (-px * s + pz * c));
    B.hips.position.copy(rest.hips).add(V(p.hip)); for (const n of ['hips', 'spine', 'chest', 'head']) B[n].quaternion.setFromEuler(E.set(...p[n], 'YXZ')); group.updateWorldMatrix(true, true);
    let lift = 0;
    for (const [k, f, sd] of [['R', p.rf, -1], ['L', p.lf, 1]]) {
      const pole = new THREE.Vector3(Math.sin(f[3] * .8) + sd * .05, .12, Math.cos(f[3] * .8)); reach('thigh' + k, 'shin' + k, 'foot' + k, new THREE.Vector3(f[0] * STANCE, rest['foot' + k].y + f[2], rest['foot' + k].z + f[1]), pole);
      const y = f[3] - sd * .22, toe = -f[2] * 2.2 * (f[1] < 0 ? 1 : .25) + f[4]; aim(B['foot' + k], new THREE.Vector3(0, 0, 1), new THREE.Vector3(Math.sin(y), clamp(toe, -1.1, .5), Math.cos(y)));
      const dir = inRig(B['shin' + k]).sub(inRig(B['thigh' + k])).normalize(); lift = Math.max(lift, Math.atan2(dir.z, -dir.y)); aim(B['tasset' + k], rest['shin' + k].clone().sub(rest['thigh' + k]), dir, .5);
    }
    B.falda.rotation.x = -clamp(lift * .8 - p.hips[0], 0, 1.2);
    const blade = V(p.blade).normalize(), fore = new THREE.Vector3();
    for (let i = 0; i < 8; i++) {                                                     // il polso non si piega oltre EASY: se serve di piu' e' l'ascia a inclinarsi
      arm(hands[0], V(p.rh), V(p.re), blade, 1); fore.copy(wristDir('R')); const a = fore.angleTo(blade), want = clamp(a, TAU[0] - EASY, TAU[1] + EASY); if (Math.abs(want - a) < .004) break;
      blade.applyAxisAngle(new THREE.Vector3().crossVectors(fore, blade).normalize(), want - a).normalize();
    }
    let grip = place(hands[0], blade, 1);
    axe.position.copy(grip); const z = across(V(p.edge), blade); if (z.lengthSq() < 1e-4) z.copy(across(new THREE.Vector3(0, 0, 1), blade)); z.normalize(); axe.quaternion.setFromRotationMatrix(M.makeBasis(new THREE.Vector3().crossVectors(blade, z), blade, z));
    const free = V(p.lh), below = grip.clone().addScaledVector(blade, -BELOW), hold = smoothstep(p.two, .5, 1); arm(hands[1], free.lerp(below, p.two), V(p.le), blade, hold); place(hands[1], blade, hold);
    // lo scudo sta sull'avambraccio sinistro e gira col dorso della mano
    const wrist = inRig(B.handL), up = inRig(B.farmL).sub(wrist).normalize(), out = across(new THREE.Vector3(0, 0, -1).applyQuaternion(hands[1].group.quaternion), up).normalize();
    bracer.position.copy(wrist); bracer.quaternion.setFromRotationMatrix(M.makeBasis(new THREE.Vector3().crossVectors(up, out), up, out));
    for (const k of ['R', 'L']) { const d = inRig(B['farm' + k]).sub(inRig(B['uarm' + k])).normalize(), up = smoothstep(d.y, -.4, .7); aim(B['pauldron' + k], rest['farm' + k].clone().sub(rest['uarm' + k]), d, .5 + .2 * up); }
  }
  const mix = (a, b, t) => { const o = {}; for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => v + (b[k][i] - v) * t) : a[k] + (b[k] - a[k]) * t; return o; };
  api.play = (name) => { if (!ANIMS[name]) return; from = { ...last, turn: last.turn % PI2 }; if (from.turn > Math.PI) from.turn -= PI2; blend = 0; api.current = name; api.t = 0; };
  api.update = (dt) => {
    if (!B) return; const a = ANIMS[api.current]; api.t += dt; let next = null; if (a.len && api.t >= a.len && !a.hold) { api.t -= a.len; next = 'idle'; }
    if (next) { api.current = next; blend = 1; } const cur = ANIMS[api.current]; let p = cur.at(api.t); if (blend < 1) { blend = Math.min(1, blend + dt / .22); const k = blend * blend * (3 - 2 * blend); p = mix(from, p, k); }
    api.wind += ((api.current === 'run' ? 7 : api.current === 'walk' ? 1.2 : 0) - api.wind) * Math.min(1, dt * 4); apply(p, dt); if (dt > 0) cloth(dt, spun);
  };
  // punti dell'ascia nello spazio del personaggio (serve agli effetti) e quanto brilla
  api.point = (y, z, out = new THREE.Vector3()) => group.worldToLocal(axe.localToWorld(out.set(0, y, z)));
  api.bone = (n, out = new THREE.Vector3()) => group.worldToLocal(B[n].getWorldPosition(out));
  api.glow = (color, k) => { axeMat.emissive.copy(color); axeMat.emissiveIntensity = k; };
  api.axeSize = () => data.axe; api.bend = () => hands.map((h) => h.bend); api.rig = rig;
  return api;
}
