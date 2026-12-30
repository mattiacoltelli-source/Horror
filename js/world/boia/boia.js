// Il boia incappucciato: scheletro, spada e movimenti. Il modello nasce da tools/boia/build.py.
// createBoia() -> { group, ready, play(nome), update(dt), anims }. Guarda verso +Z, la sua destra e' -X, misure in metri.
import * as THREE from 'three';
import { createVanish } from './svanire.js';

const V = (a) => new THREE.Vector3(...a);
const GRIP = .12;   // dall'origine della spada (sull'impugnatura) alla mano destra, verso la guardia

// la mano (tools/boia/mano.py): una sola forma, le dita si aprono o si chiudono. side = -1 la sinistra, specchiata.
// Spazio della mano: polso nell'origine, +Y verso le dita, +Z il palmo, il pollice a +X (a -X nella sinistra)
const LOOSE = [.42, .78, .5, .5, .85, .55, .58, .92, .58, .66, .95, .58, .3, -.1, -.1, .25, .3];   // mano a riposo, un po' piu' chiusa verso il mignolo
function makeHand(d, material, side) {
  const flip = (a, n) => a.map((v, i) => (side < 0 && i % n === 0 ? -v : v)), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(flip(d.position, 3), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(flip(d.normal, 3), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(d.uv, 2)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(d.skinIndex, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(d.skinWeight, 4));
  g.setIndex(side < 0 ? d.index.map((_, i) => d.index[i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i]) : d.index);
  const bones = {}, at = {}; let root;
  for (const [name, parent, p] of d.bones) {
    const b = bones[name] = new THREE.Bone(); b.name = name; at[name] = V([p[0] * side, p[1], p[2]]); b.position.copy(at[name]);
    if (parent) { b.position.sub(at[parent]); bones[parent].add(b); } else root = b;
  }
  const mesh = new THREE.SkinnedMesh(g, material); mesh.frustumCulled = false; mesh.add(root); mesh.bind(new THREE.Skeleton(d.bones.map(([n]) => bones[n])));
  const group = new THREE.Group(); group.add(mesh); const Y = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), q = new THREE.Quaternion();
  return { group, side, grip: V([0, d.grip[1], d.grip[2]]),
    // hold: 0 aperta, 1 stretta; tau: angolo fra impugnatura e palmo; arm: direzione dell'avambraccio (la fascia del polso la segue)
    set(hold, tau, arm) {
      const n = tau < d.tau[1] ? 0 : 1, u = THREE.MathUtils.clamp((tau - d.tau[n]) / (d.tau[n + 1] - d.tau[n]), 0, 1), k = (i) => LOOSE[i] * (1 - hold) + (d.close[n][i] * (1 - u) + d.close[n + 1][i] * u) * hold;
      for (let f = 0; f < 4; f++) for (let j = 0; j < 3; j++) bones[`f${f}${j}`].rotation.x = k(f * 3 + j) - d.rest;
      bones.t0.rotation.set(k(12), k(13) * side, k(14) * side, 'ZXY'); bones.t1.rotation.x = k(15); bones.t2.rotation.x = k(16);
      bones.cuff.quaternion.setFromUnitVectors(Y, dir.copy(arm).applyQuaternion(q.copy(group.quaternion).invert()));
    } };
}

// ---- pose: rh = dove sta il pugno destro, blade = dove punta la lama, two = due mani, rf/lf = piedi [x, z, alzata, punta girata (+ a sinistra), punta su]
const BASE = { hip: [0, 0, 0], hips: [0, 0, 0], spine: [.04, 0, 0], chest: [0, 0, 0], head: [.08, 0, 0],
  rh: [-.42, .87, .13], re: [-.85, .1, -.45], blade: [-.27, -.8, .6], two: 0, flat: [0, 0, 1], lh: [.4, .88, .08], le: [.55, 0, -.8], rf: [-.24, 0, 0, -.12], lf: [.24, 0, 0, .12] };
const five = (f) => [f[0], f[1], f[2] || 0, f[3] || 0, f[4] || 0];
const pose = (o = {}) => { const p = { ...BASE, ...o }; p.rf = five(p.rf); p.lf = five(p.lf); return p; };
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
  const elbow = (k, s) => { const g = k.g ?? G.g; return [s * (.45 + .5 * g), -(.9 - .75 * g), -.25 + .6 * g]; };
  const at = keys(list.map(([t, k]) => [t, { ...G, re: elbow(k, -1), le: elbow(k, 1), ...k }])), rad = Math.PI / 180, K = 1.2;
  return (t) => {
    const k = at(t), a = k.a * rad, p = k.p * rad, ux = -Math.sin(p), uy = Math.cos(p);
    const blade = [ux * Math.cos(a), uy * Math.cos(a), Math.sin(a)], edge = [-ux * Math.sin(a), -uy * Math.sin(a), Math.cos(a)];
    const hip = [k.h[0] * K, -k.h[1] * K, k.h[2] * K], foot = (f) => [f[0] * 1.75, f[1], f[2] + f[4] * .12];
    return pose({
      hip, hips: k.hr, spine: k.v, chest: k.c, head: [.08, -(k.hr[1] + k.v[1] + k.c[1]) * .75, 0],   // gli occhi restano sull'avversario
      rh: [hip[0] + k.s[0] * K, 1.12 + hip[1] + k.s[1] * K, hip[2] + k.s[2] * K], blade,
      flat: [blade[1] * edge[2] - blade[2] * edge[1], blade[2] * edge[0] - blade[0] * edge[2], blade[0] * edge[1] - blade[1] * edge[0]],
      re: k.re, le: k.le,
      two: 1, rf: foot(k.D), lf: foot(k.S),
    });
  };
};
// il fendente di suor Agnese (js/world/abbess-moves.js): arretra mentre la lama sale, un attimo fermo, poi passo e taglio insieme
const TOP = { re: [-1, .1, -.05], le: [1, .1, -.05], s: [-.035, .9, .1], a: -48, p: 9, h: [-.02, .1, -.17], hr: [-.01, -.24, .01], v: [-.06, -.08, 0], c: [-.1, -.08, .01], D: [-.2, -.36, 0, 0, .12], S: [.14, -.13, 0, 0, 0], g: .9 };
const FENDENTE = [
  [0, {}],
  [.3, { s: [-.06, .36, .3], a: 28, p: 8, h: [0, .06, -.02], hr: [.01, -.26, 0], v: [0, -.04, 0], c: [-.01, -.08, 0], D: [-.16, .06, .05, 0, .15], g: .4 }],
  [.62, { ...TOP, s: [-.04, .82, .15], a: -30 }],
  [.92, TOP],
  [1.03, { s: [-.035, .82, .22], a: -46, p: 10, h: [-.01, .095, -.03], hr: [.05, -.26, .01], v: [-.02, -.14, 0], c: [-.05, -.2, .03], D: [-.17, .08, .09, 0, .25], S: [.14, -.13, 0, 0, .16], g: .75 }],
  [1.1, { s: [-.03, .62, .44], a: 2, p: 14, h: [.005, .115, .08], hr: [.09, -.05, 0], v: [.05, 0, 0], c: [.04, -.02, 0], D: [-.15, .36, .06, 0, .12], S: [.14, -.13, 0, 0, .34], g: .5 }],
  [1.16, { s: [-.015, .27, .53], a: 72, p: 24, h: [.01, .15, .15], hr: [.12, .1, 0], v: [.1, .08, 0], c: [.1, .1, 0], D: [-.14, .52, 0, 0, 0], S: [.14, -.12, 0, 0, .48], g: .2 }],
  [1.23, { s: [.045, .08, .47], a: 110, p: 25, h: [.015, .185, .185], hr: [.15, .18, 0], v: [.13, .12, 0], c: [.13, .15, -.02], D: [-.14, .53, 0, 0, 0], S: [.14, -.11, 0, 0, .58], g: .2 }],
  [1.34, { s: [.08, .02, .42], a: 124, p: 26, h: [.015, .2, .195], hr: [.16, .22, 0], v: [.15, .13, 0], c: [.14, .17, -.03], D: [-.14, .53, 0, 0, 0], S: [.14, -.11, 0, 0, .62], g: .25 }],
  [1.8, { s: [.08, .03, .42], a: 120, p: 26, h: [.015, .185, .185], hr: [.13, .2, 0], v: [.13, .12, 0], c: [.12, .15, -.02], D: [-.14, .53, 0, 0, 0], S: [.14, -.11, 0, 0, .58], g: .25 }],
  [2.2, { s: [.02, .1, .39], a: 88, p: 10, h: [.005, .12, .11], hr: [.07, 0, 0], v: [.08, .08, 0], c: [.08, .09, 0], D: [-.14, .43, .035, 0, .05], S: [.14, -.12, 0, 0, .42], g: .2 }],
  [2.6, {}]];
// orizzontale: la lama parte dietro la spalla destra e spazza tutto il davanti fino a sinistra, col busto che si avvita e si srotola
const SPAZZATA = [
  [0, {}],
  [.3, { hr: [.02, -.3, 0], c: [.03, -.12, 0], D: [-.16, .12, .05, 0, .12], g: .5, re: [-.78, -.62, .03], le: [.95, -.1, .29], s: [-.22, .31, .28], a: 29.5, p: 72.7 }],
  [.65, { h: [-.05, .1, -.08], hr: [.02, -.5, .02], v: [0, -.2, 0], c: [0, -.28, 0], D: [-.2, -.2, 0, 0, .1], S: [.15, -.1, 0, 0, 0], g: .8, re: [-.53, -.83, .15], le: [.73, -.23, .64], s: [-.21, .42, .12], a: -25.4, p: 81.8 }],
  [.9, { h: [-.055, .12, -.09], hr: [.02, -.55, .02], v: [0, -.22, 0], c: [0, -.3, 0], D: [-.2, -.2, 0, 0, .14], S: [.15, -.1, 0, 0, 0], g: .85, re: [-.66, -.66, .37], le: [.78, -.47, .43], s: [-.32, .47, .19], a: -34.3, p: 93.1 }],
  [1.02, { h: [-.01, .13, .04], hr: [.07, -.18, 0], v: [.04, -.08, 0], c: [.04, -.1, 0], D: [-.16, .32, .07, 0, .1], S: [.15, -.11, 0, 0, .3], g: .6, re: [-.5, -.81, -.3], le: [.9, -.42, .12], s: [-.22, .38, .38], a: 30.2, p: 88.6 }],
  [1.09, { s: [-.02, .3, .54], a: 92, p: 90, h: [.01, .15, .13], hr: [.09, .1, 0], v: [.07, .06, 0], c: [.07, .1, 0], D: [-.15, .46, 0, 0, 0], g: .3 }],
  [1.17, { re: [-.99, .17, 0], le: [.84, -.4, .35], s: [.187, .303, .395], a: 151, p: 92, h: [.03, .15, .13], hr: [.09, .34, 0], v: [.07, .18, 0], c: [.07, .24, 0], D: [-.15, .46, 0, 0, 0], S: [.15, -.11, 0, 0, .45], g: .5 }],
  [1.34, { re: [-.58, -.35, .8], le: [.72, -.61, -.34], s: [.257, .265, .24], a: 176, p: 101, h: [.04, .14, .12], hr: [.08, .46, 0], v: [.06, .22, 0], c: [.06, .3, 0], D: [-.15, .46, 0, 0, 0], S: [.15, -.11, 0, 0, .55], g: .7 }],
  [1.7, { re: [-.58, -.31, .75], le: [.69, -.69, -.24], s: [.213, .153, .265], a: 171, p: 105, h: [.035, .13, .11], hr: [.07, .42, 0], v: [.06, .2, 0], c: [.06, .26, 0], D: [-.15, .46, 0, 0, 0], g: .65 }],
  [2.1, { D: [-.14, .4, .04, 0, .05], g: .3, re: [-.93, .38, .02], le: [.93, .08, -.37], s: [.06, .15, .37], a: 104.6, p: 39.9 }],
  [2.5, {}]];

// scintille della punta trascinata: uno spruzzo continuo e fitto che salta indietro e rimbalza, con strappi piu' forti a ogni passo.
// Nascono quasi bianche e muoiono rosse; da lontano restano larghe almeno quanto un punto dello schermo. Sotto, il bagliore sulla pietra.
function sparks(group) {
  const N = 170, geo = new THREE.BoxGeometry(1, 1, 1), mat = new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const mesh = new THREE.InstancedMesh(geo, mat, N); mesh.name = 'scintille'; mesh.frustumCulled = false; mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); group.add(mesh);
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), rg = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [k, a] of [[0, 1], [.12, .55], [.35, .17], [.65, .04], [1, 0]]) rg.addColorStop(k, `rgba(255,255,255,${a})`); x.fillStyle = rg; x.fillRect(0, 0, 64, 64);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color: new THREE.Color(2.2, .8, .16), toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0 })); glow.name = 'bagliore'; glow.visible = false; group.add(glow);
  const list = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, w: 1 })), o = new THREE.Object3D(), tint = new THREE.Color(), eye = new THREE.Vector3();
  let wait = .1, owed = 0, next = 0, heat = 0, far = 3;
  mesh.onBeforeRender = (r, sc, cam) => { far = eye.setFromMatrixPosition(cam.matrixWorld).distanceTo(glow.getWorldPosition(o.position)); };
  const one = (at, vx, vy, vz, life) => { const s = list[next = (next + 1) % N]; s.p.copy(at); s.p.y = .015; s.v.set(vx, vy, vz); s.life = s.max = life; s.w = .7 + Math.random() * .6; };
  const R = Math.random;
  return (dt, tip, hit) => {                             // tip: punta a terra, oppure null; hit: punto dello schianto; torna true quando scocca
    let fired = false; if (hit) { heat = 1; glow.position.copy(hit).setY(.05); for (let i = 0; i < 26; i++) one(hit, (R() - .3) * 3, .8 + R() * 2.2, (R() - .4) * 2.6, .3 + R() * .45); }
    if (tip) {
      glow.position.copy(tip).setY(.05);
      for (owed += dt * 95; owed >= 1; owed--) one(tip, (R() - .5) * .8, .15 + R() * R() * 1.5, -.7 - R() * 1.5, .16 + R() * .34);   // il filo continuo
      if ((wait -= dt) <= 0) { wait = .14 + R() * .3; fired = true; heat = Math.min(1, heat + .55 + R() * .4); for (let i = 9 + R() * 12 | 0; i > 0; i--) one(tip, (R() - .5) * 2.4, .6 + R() * 2.1, -.7 - R() * 2.8, .3 + R() * .55); }
      heat = Math.max(heat, .22 + R() * .16);
    }
    heat *= Math.exp(-dt * 7); glow.visible = heat > .02; glow.material.opacity = Math.min(1, heat); glow.scale.setScalar(.3 + heat * .5);
    const thin = Math.max(.005, far * .0013);
    list.forEach((s, i) => {
      if (s.life > 0) { s.life -= dt; s.v.y -= 6 * dt; s.p.addScaledVector(s.v, dt); if (s.p.y < .008) { s.p.y = .008; s.v.y *= -.42; s.v.x *= .7; s.v.z *= .7; } }
      const k = Math.max(0, s.life / s.max), w = k ? thin * s.w * (.55 + .45 * k) : 0;
      o.position.copy(s.p); o.lookAt(s.p.x + s.v.x, s.p.y + s.v.y, s.p.z + s.v.z); o.scale.set(w, w, k ? Math.max(thin * 1.6, (.25 + .75 * k) * (.025 + s.v.length() * .04)) : 0); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, tint.setRGB(1.9 * Math.min(1, k * 2.2), .06 + .85 * k * k, .01 + .22 * k * k * k * k));
    });
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    return fired;
  };
}

// passo: in appoggio il piede scorre indietro, in volo torna avanti sollevato
const gait = (T, stride, height, o) => (t) => {
  const p = (t / T) % 1, foot = (s, x) => { const u = (p + s) % 1; return u < .6 ? [x, stride * (1 - 2 * u / .6), 0] : [x, stride * (-1 + 2 * smooth((u - .6) / .4)), height * Math.sin((u - .6) / .4 * Math.PI)]; };
  const c = Math.cos(p * 2 * Math.PI), bob = Math.abs(Math.sin(p * 2 * Math.PI));
  const P = pose(o);
  return { ...P, rf: five(foot(0, -.19)), lf: five(foot(.5, .19)), hip: [c * .025, P.hip[1] - .05 + bob * .035 * (height / .12), 0], hips: [P.hips[0], c * .09, 0],
    chest: [P.chest[0], -c * .11, 0], lh: [P.lh[0], P.lh[1] + bob * .02, P.lh[2] + c * stride * .45] };
};

// passo pesante: il peso cade da un piede all'altro, la spalla destra e' tirata giu' dalla spada, la punta striscia di lato
// scia della lama: nastro striato fra meta' lama e punta, si vede solo quando il fendente e' veloce
function trail(group) {
  const KEEP = 12, SUB = 4, ROWS = (KEEP - 1) * SUB + 1, pos = new Float32Array(ROWS * 6), uv = new Float32Array(ROWS * 4), col = new Float32Array(ROWS * 8).fill(1), index = [];
  for (let i = 0; i < ROWS; i++) { uv.set([0, i / ROWS, 1, i / ROWS], i * 4); if (i) { const a = i * 2 - 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const c = document.createElement('canvas'); c.width = 64; c.height = 1; const x = c.getContext('2d'), px = x.createImageData(64, 1);
  for (let i = 0; i < 64; i++) { const u = i / 63, a = (.12 + .88 * Math.abs(Math.sin(i * 1.7) * Math.sin(i * .53 + 1))) * Math.min(1, u * 1.6) * Math.min(1, (1 - u) * 14); px.data.set([255, 255, 255, a * 255], i * 4); }
  x.putImageData(px, 0, 0);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 4)); geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0x9a9ca4, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  mesh.name = 'scia'; mesh.frustumCulled = false; mesh.visible = false; group.add(mesh);
  const list = [], mid = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  return (dt, tip, half, on) => {
    if (dt < .004) return;
    const old = list[0], v = on && old && dt > 0 ? tip.distanceTo(old.p[1]) / dt : 0;
    list.unshift({ p: [half, tip], k: THREE.MathUtils.smoothstep(v, 5, 13), age: 0 }); if (list.length > KEEP) list.pop();
    let any = 0;
    for (const s of list) { s.age += dt; any = Math.max(any, s.k * (1 - s.age / .17)); }
    mesh.visible = any > .02 && list.length === KEEP; if (!mesh.visible) return;
    for (let i = 0; i < ROWS; i++) {
      const f = Math.min(KEEP - 2, Math.floor(i / SUB)), t = i / SUB - f, q = [Math.max(0, f - 1), f, f + 1, Math.min(KEEP - 1, f + 2)].map((n) => list[n]);
      const a = THREE.MathUtils.lerp(q[1].k * Math.max(0, 1 - q[1].age / .17), q[2].k * Math.max(0, 1 - q[2].age / .17), t) * .5;
      for (let e = 0; e < 2; e++) { ['x', 'y', 'z'].forEach((n, j) => { pos[i * 6 + e * 3 + j] = mid(q[0].p[e][n], q[1].p[e][n], q[2].p[e][n], q[3].p[e][n], t); }); col[i * 8 + e * 4 + 3] = a; }
    }
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
  };
}
// polvere sollevata dallo schianto
function dust(group) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(255,255,255,.8)'); g.addColorStop(.5, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(c), list = Array.from({ length: 6 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0x9a9184, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; group.add(s); return { s, v: new THREE.Vector3(), t: 9 }; });
  return (dt, hit) => list.forEach((d, i) => {
    if (hit) { const a = i / list.length * 6.283; d.s.position.copy(hit).add(V([Math.cos(a) * .06, .04, Math.sin(a) * .06])); d.v.set(Math.cos(a) * .7, .25 + Math.random() * .25, Math.sin(a) * .7); d.t = 0; d.s.visible = true; }
    if (!d.s.visible) return;
    d.t += dt; const u = d.t / .95; if (u >= 1) { d.s.visible = false; return; }
    d.v.multiplyScalar(Math.exp(-3 * dt)); d.s.position.addScaledVector(d.v, dt); d.s.scale.setScalar(.16 + u * .5); d.s.material.opacity = .5 * (1 - u) * Math.min(1, u * 12);
  });
}
// mantello strappato sulla schiena: stoffa a nodi (verlet) appesa alle spalle, tenuta fuori dal corpo e dal pavimento
function cape(group, B, material, [u0, v0, du, dv]) {
  const W = 8, H = 10, PIN = 2 * W, LONG = 1.16, STEP = 1 / 60, wide = (v) => .5 + v * .42;
  const geo = new THREE.PlaneGeometry(1, 1, W - 1, H - 1), pos = geo.attributes.position, uv = geo.attributes.uv, n = W * H;
  for (let i = 0; i < n; i++) uv.setXY(i, u0 + uv.getX(i) * du, v0 + uv.getY(i) * dv);
  const mesh = new THREE.Mesh(geo, material); mesh.name = 'mantello'; mesh.frustumCulled = false; group.add(mesh);
  const p = Array.from({ length: n }, () => new THREE.Vector3()), q = p.map((v) => v.clone()), links = [], d = new THREE.Vector3();
  const at = (i, j) => j * W + i, home = (i, j) => { const s = i / (W - 1) * 2 - 1, v = j / (H - 1); return new THREE.Vector3(s * wide(v) / 2, 1.735 - .06 * s * s - v * LONG, -.165 + .1 * s * s - v * .16); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) for (const [a, b] of [[1, 0], [0, 1], [1, 1], [-1, 1], [0, 2]]) if (i + a >= 0 && i + a < W && j + b < H) links.push([at(i, j), at(i + a, j + b), home(i, j).distanceTo(home(i + a, j + b)), b === 2 ? .3 : 1]);
  const chest0 = group.worldToLocal(B.chest.getWorldPosition(new THREE.Vector3())), hooks = Array.from({ length: PIN }, (_, i) => { const v = home(i % W, i < W ? 0 : 1); if (i >= W) v.z = -.285 + .1 * (i % W / (W - 1) * 2 - 1) ** 2; return v.sub(chest0); })   // le prime due file stanno sotto la mantella;
  p.forEach((v, i) => { v.copy(home(i % W, Math.floor(i / W))); q[i].copy(v); });
  const top = new THREE.Vector3(), low = new THREE.Vector3(), right = new THREE.Vector3(), Q = new THREE.Quaternion(), G = new THREE.Quaternion(); let left = 0, clock = 0;
  return (dt, wind) => {
    group.worldToLocal(B.chest.getWorldPosition(top)); group.worldToLocal(B.hips.getWorldPosition(low)); B.chest.getWorldQuaternion(Q).premultiply(group.getWorldQuaternion(G).invert());
    right.set(1, 0, 0).applyQuaternion(Q).setY(0).normalize();
    left = Math.min(.05, left + dt);
    for (; left >= STEP; left -= STEP) {
      clock += STEP;
      for (let i = 0; i < n; i++) {
        if (i < PIN) { p[i].copy(hooks[i]).applyQuaternion(Q).add(top); q[i].copy(p[i]); continue; }
        d.copy(p[i]).sub(q[i]).multiplyScalar(.965).clampLength(0, .12); q[i].copy(p[i]); p[i].add(d); p[i].y -= 9 * STEP * STEP;
        p[i].z -= wind * (1 + .5 * Math.sin(clock * 5 + i % W)) * STEP * STEP;
      }
      for (let k = 0; k < 5; k++) {
        for (const [a, b, len, stiff] of links) { d.copy(p[b]).sub(p[a]); const l = d.length() || 1e-6, e = (l - len) / l * stiff; if (a < PIN) { if (b >= PIN) p[b].addScaledVector(d, -e); } else { p[a].addScaledVector(d, e * .5); p[b].addScaledVector(d, -e * .5); } }
        for (let i = PIN; i < n; i++) {
          const v = p[i], t = THREE.MathUtils.clamp((v.y - low.y) / Math.max(.1, top.y - low.y), 0, 1.3), down = Math.max(0, low.y - v.y);
          const cx = low.x + (top.x - low.x) * t, cz = low.z + (top.z - low.z) * t, dx = v.x - cx, dz = v.z - cz, a = dx * right.x + dz * right.z, b = -dx * right.z + dz * right.x;
          const up = Math.min(1, t), ra = .285 + up * .085 + down * .215, rb = .272 + up * .035 + down * .17, r = Math.hypot(a / ra, b / rb);     // corpo e veste: un'ellisse che si allarga verso il basso
          if (r < 1) { const s = 1 / Math.max(.2, r), A = a * s, C = b * s; v.x = cx + A * right.x - C * right.z; v.z = cz + A * right.z + C * right.x; }
          if (v.y < .03) { v.y = .03; q[i].lerp(v, .4); }
        }
      }
    }
    p.forEach((v, i) => pos.setXYZ(i, v.x, v.y, v.z)); pos.needsUpdate = true; geo.computeVertexNormals();
  };
}
const drag = (T, stride, height, o = {}) => (t) => {
  const p = (t / T) % 1, TAU = 2 * Math.PI, c = Math.cos(p * TAU);
  const foot = (s, x, yaw) => {
    const u = (p + s) % 1;
    if (u < .62) { const e = Math.max(0, (u - .44) / .18); return [x, stride * (1 - 2 * u / .62), .075 * e * e, yaw, .3 * Math.max(0, 1 - u / .09)]; }   // appoggia di tallone, poi si stacca
    const v = (u - .62) / .38; return [x, stride * (-1 + 2 * smooth(v)), .075 * (1 - v) ** 2 + height * Math.sin(v * Math.PI), yaw, .3 * v * v];
  };
  const side = Math.sin((p - .06) * TAU), dip = Math.cos((p - .04) * 2 * TAU);          // side > 0: peso sul piede destro
  return pose({ rf: foot(0, -.15, -.22), lf: foot(.5, .15, .22), hip: [-side * .045, -.05 - dip * .022, 0], hips: [.03, -c * .1, side * .035],
    spine: [.13, c * .06, .03 - side * .03], chest: [.08 + dip * .012, c * .08, .02 - side * .02], head: [.3 - dip * .02, -c * .05, -.02],
    rh: [-.47 - side * .015, .91 - dip * .012, .07 - c * .035], blade: [-.27 + c * .03, -.72, -.66], flat: [1, 0, 0], re: [-.8, .1, -.6],
    lh: [.47, .93 + Math.abs(c) * .02, .1 - c * stride * .5], le: [.8, -.1, -.7], ...o });
};
// il colpo largo a due mani: la spada carica sopra la testa, gira dietro la nuca, esce da destra e si schianta a terra a sinistra
const swing = (list) => {
  const raw = keys(list.map(([t, k]) => [t, pose(k)])), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  let before = null;
  return keys(list.map(([t, k]) => {                       // il filo della lama guarda dove sta andando; mai un mezzo giro fra due pose
    const a = raw(t - .02).blade, b = raw(t + .02).blade, flat = V(k.flat || cross(raw(t).blade, b.map((v, i) => v - a[i]))).normalize();
    if (before && flat.dot(before) < 0) flat.negate(); before = flat;
    return [t, pose({ ...k, flat: flat.toArray() })];
  }));
};
const WIDE = { two: 1, rf: [-.38, -.32, 0, -.75], lf: [.36, .42, 0, .3], re: [-.8, -.5, -.3], le: [.6, -.8, .2] };
const LOAD = { ...WIDE, hip: [-.08, -.2, -.13], hips: [.02, -.4, .02], spine: [-.03, -.3, .05], chest: [-.02, -.4, .06], head: [.1, .95, -.06], rh: [-.47, 1.8, .02], blade: [.84, .46, -.28], re: [-1, -.45, -.3], le: [.1, -.9, .6], flat: [.3, -.1, .95] };
const LOW = { ...WIDE, blade: [.8, -.62, .37], flat: [.41, 0, -.91], re: [-.25, .85, .4], le: [.95, -.05, .25] };
const END = { ...WIDE, blade: [.2, -.64, .74], flat: [.96, 0, -.26], re: [-1, -.35, -.15], le: [1, -.45, -.1] };
const COLPO = [
  [0, {}],
  [0.7, { ...WIDE, rf: [-.32, -.12, .05, -.5], lf: [.28, .16, 0, .1], hip: [-.03, -.08, -.03], hips: [.02, -.15, 0], chest: [0, -.15, 0], head: [.1, .25, 0], rh: [-.46, 1.2, .3], blade: [-.45, .75, .5], flat: [.7, 0, .7] }],
  [1.2, { ...LOAD, rh: [-.46, 1.72, .08], blade: [.55, .8, -.15] }],
  [1.6, LOAD],
  [1.72, { ...WIDE, hip: [-.02, -.19, -.05], hips: [.05, -.28, 0], spine: [.02, -.22, .04], chest: [.02, -.28, .04], head: [.12, .65, 0], re: [-.48, -.67, .57], le: [.51, -.86, .01], rh: [-.39, 1.67, .14], blade: [-.33, .43, -.84] }],
  [1.8, { ...WIDE, hip: [.03, -.21, .03], hips: [.08, -.05, 0], spine: [.1, -.05, 0], chest: [.06, -.05, 0], head: [.08, .25, 0], re: [-.68, -.63, -.37], le: [.42, -.86, .28], rh: [-.24, 1.34, .54], blade: [-.91, -.16, .39] }],
  [1.86, { ...WIDE, hip: [.07, -.22, .08], hips: [.09, .1, 0], spine: [.14, .08, -.02], chest: [.08, .1, -.02], head: [.05, 0, 0], re: [-.74, -.54, -.4], le: [.52, -.85, .09], rh: [.07, 1.06, .61], blade: [-.12, -.51, .85] }],
  [1.92, { ...LOW, hip: [.1, -.24, .12], hips: [.1, .2, 0], spine: [.16, .12, -.04], chest: [.1, .13, -.04], head: [.02, -.08, 0], re: [-.94, -.04, .34], le: [.61, .5, -.61], rh: [.27, .97, .45], blade: [.6, -.54, .59] }],
  [2.03, { ...END, hip: [.07, -.32, .15], hips: [.14, .1, 0], spine: [.25, .03, -.03], chest: [.17, .02, -.02], head: [-.02, -.02, 0], rh: [.05, .8, .65] }],
  [2.15, { ...END, hip: [.06, -.34, .15], hips: [.15, .1, 0], spine: [.28, .02, -.02], chest: [.19, .02, -.02], head: [-.02, -.02, 0], rh: [.02, .72, .66] }],
  [2.75, { ...END, hip: [.06, -.32, .14], hips: [.14, .09, 0], spine: [.25, .02, -.02], chest: [.17, .02, -.02], head: [-.12, -.04, 0], rh: [.02, .73, .66] }],
  [3.2, { ...WIDE, rf: [-.3, -.1, .05, -.4], lf: [.28, .15, 0, .15], hip: [.03, -.12, .04], hips: [.05, .05, 0], spine: [.12, .05, 0], chest: [.08, .05, 0], flat: [.9, 0, .1], re: [-.38, -.29, .88], le: [.38, -.11, .92], rh: [-.05, .97, .4], blade: [-.18, -.62, .77] }],
  [3.75, {}]];

const IDLE = (t) => { const b = Math.sin(t * 1.5); return pose({ chest: [b * .018, 0, 0], head: [.1 + b * .02, Math.sin(t * .37) * .12, 0], rh: [-.42, .87 + b * .006, .13], lh: [.4, .88 + b * .006, .08] }); };

// pose di riferimento (immagini dell'autore): ci arriva con calma e resta li' a respirare
const held = (o, time = .9, via) => { const target = pose(o), path = via ? keys([[0, pose()], [time / 2, pose(via)], [time, target]]) : (t) => mix(pose(), target, smooth(t / time)); return (t) => { const p = path(Math.min(time, t)), b = Math.sin(t * 1.4); return { ...p, chest: [p.chest[0] + b * .02, p.chest[1], p.chest[2]], rh: [p.rh[0], p.rh[1] + b * .007, p.rh[2]] }; }; };
const HIGH = { two: 1, hip: [0, -.14, .02], spine: [.1, -.1, 0], chest: [.04, -.1, 0], head: [.3, .15, 0], rf: [-.3, -.3, 0, -.35], lf: [.28, .28, 0, .15], rh: [-.2, 1.76, .3], blade: [-.34, .7, -.63], flat: [1, 0, 0], re: [-.7, -.4, .6], le: [.56, -.4, .75] };
const LOWGUARD = { two: 1, hip: [0, -.3, 0], spine: [.36, -.1, 0], chest: [.14, -.12, 0], head: [.22, .15, 0], rf: [-.48, .02, 0, -.55], lf: [.46, .14, 0, .45], rh: [-.2, .98, .5], blade: [-.99, .03, .12], re: [-1, -.4, -.3], le: [.7, -.7, .1] };
const LEAN = { two: 1, hip: [0, -.06, 0], spine: [.1, 0, 0], chest: [.06, 0, 0], head: [.3, 0, 0], rf: [-.34, 0, 0, -.25], lf: [.34, .06, 0, .25], rh: [0, 1.27, .46], blade: [0, -1, .06], re: [-1, -.25, -.1], le: [1, -.1, -.1], flat: [0, 0, 1] };
const CROUCH = { two: 1, hip: [0, -.45, -.08], spine: [.28, 0, 0], chest: [.08, 0, 0], head: [.06, 0, 0], rf: [-.48, .04, 0, -.55], lf: [.48, .16, 0, .5], rh: [0, .9, .54], blade: [-.12, -.7, .7], re: [-1, -.3, -.1], le: [1, -.3, -.1] };

const HIT = [[0, pose()],
  [.14, pose({ hip: [0, -.08, -.16], spine: [-.3, .2, .08], chest: [-.18, .2, 0], head: [-.35, .2, .15], lh: [.72, 1.3, .3], rf: [-.3, -.28, 0], re: [-.32, .75, .58], rh: [-.66, 1.08, .05], blade: [-.32, -.81, .49] })],
  [.5, pose({ hip: [0, -.14, -.12], spine: [.18, 0, 0], head: [.3, 0, 0], lh: [.55, 1.05, .28], rf: [-.3, -.28, 0], re: [-.01, -.34, .94], rh: [-.55, .9, .19], blade: [-.26, -.77, .58] })], [1.3, pose()]];
const DEATH = [[0, pose()],
  [.3, pose({ spine: [-.22, 0, .08], head: [-.4, 0, .2], lh: [.66, 1.2, .2], hip: [0, -.06, -.08], re: [.09, .7, .7], rh: [-.59, 1.02, .09], blade: [-.28, -.78, .57] })],
  [1.3, pose({ hip: [0, -.55, -.04], spine: [.12, 0, 0], head: [.25, 0, 0], rf: [-.24, -.4, -.02], lf: [.24, -.4, -.02], lh: [.46, .5, .22], re: [-.89, -.14, -.44], rh: [-.47, .48, .28], blade: [.89, -.37, .26] })],
  [2.4, pose({ hip: [0, -.6, -.02], spine: [.45, 0, .06], chest: [.25, 0, 0], head: [.55, 0, .18], rf: [-.24, -.42, -.02], lf: [.24, -.42, -.02], rh: [-.42, .14, .5], blade: [.98, -.02, .18], lh: [.4, .2, .4], le: [1, 0, -.3], re: [-1, 0, -.3] })],
  [3.4, pose({ hip: [0, -.62, -.02], spine: [.52, 0, .08], chest: [.3, 0, 0], head: [.65, 0, .22], rf: [-.24, -.42, -.02], lf: [.24, -.42, -.02], rh: [-.42, .12, .5], blade: [.98, -.02, .18], lh: [.4, .14, .42], le: [1, 0, -.3], re: [-1, 0, -.3] })]];

// svanire nel fumo: la camminata con la spada dietro, partendo da fermo. PACE: tempo del passo (parte a mezzo appoggio, quindi senza scatti); PACE * GROUND = metri fatti, col piede fermo a terra
const WALK = drag(1.5, .34, .075), GROUND = 2 * .34 / (.62 * 1.5), PACE = (t) => { const u = (t - .2) / .7; return u <= 0 ? 0 : u < 1 ? .7 * (u ** 3 - u ** 4 / 2) : .35 + t - .9; };
const DOOR = 1.5, lost = (door) => (door + 1.2) / GROUND + .55;   // metri fino alla soglia; quando non resta piu' niente di lui

export const ANIMS = {
  idle: { name: 'Riposo', loop: true, at: IDLE },
  walkSlow: { name: 'Camminata lenta', loop: true, at: drag(2.3, .24, .05) },
  walk: { name: 'Camminata', loop: true, at: drag(1.5, .34, .075) },
  stalk: { name: 'Passo curvo', loop: true, at: (t) => { const p = drag(2, .3, .06)(t); return { ...p, spine: [.34, p.spine[1], p.spine[2]], chest: [.2, p.chest[1], p.chest[2]], head: [.2, p.head[1], 0], rh: [-.52, .78, -.16 + Math.sin(t * Math.PI) * .025], blade: [-.22, -.75, -.62], flat: [1, 0, 0], re: [-.8, .3, -.5] }; } },
  run: { name: 'Corsa', loop: true, at: gait(.78, .5, .3, { hip: [0, -.04, 0], spine: [.3, 0, 0], head: [-.1, 0, 0], rh: [-.54, 1.1, .08], blade: [-.42, -.42, -.8], re: [-1, -.2, -.6], lh: [.46, 1.2, .1] }) },
  ready: { name: 'Carica', loop: true, at: held(HIGH, 1.1, { ...HIGH, hip: [0, -.08, 0], head: [.2, .06, 0], rh: [-.26, 1.3, .46], blade: [-.34, .9, .2], re: [-1, -.5, .1], le: [.8, -.6, .1] }) },
  colpo: { name: 'Colpo a due mani', len: 3.75, at: swing(COLPO) },
  slashH: { name: 'Fendente orizzontale', len: 2.5, at: cut(SPAZZATA) },
  slashV: { name: 'Fendente verticale', len: 2.6, at: cut(FENDENTE) },
  thrust: { name: 'Affondo', len: 1.7, at: keys([[0, pose()],
    [.6, pose({ ...GUARD, rh: [-.3, 1.18, .02], blade: [.12, .05, 1], chest: [0, -.45, 0], hip: [0, -.14, -.1] })],
    [.8, pose({ ...GUARD, rh: [-.12, 1.22, .62], blade: [0, .06, 1], chest: [.08, .2, 0], spine: [.25, 0, 0], hip: [0, -.2, .2], lf: [.3, .55, 0], rf: [-.33, -.3, 0] })],
    [1.15, pose({ ...GUARD, rh: [-.12, 1.2, .6], blade: [0, .03, 1], chest: [.08, .2, 0], spine: [.25, 0, 0], hip: [0, -.2, .2], lf: [.3, .55, 0], rf: [-.33, -.3, 0] })], [1.7, pose()]]) },
  parry: { name: 'Parata', len: 1.8, at: keys([[0, pose()], [.28, pose({ ...GUARD, rh: [-.14, 1.22, .46], blade: [-.45, .89, .08] })], [.36, pose({ ...GUARD, rh: [-.14, 1.2, .38], blade: [-.45, .89, -.02], spine: [-.08, 0, 0], hip: [0, -.14, -.06] })], [1.2, pose({ ...GUARD, rh: [-.14, 1.22, .46], blade: [-.45, .89, .08] })], [1.8, pose()]]) },
  vanish: { name: 'Svanisce nel fumo', len: lost(DOOR) + 2, at: (t) => WALK(PACE(t) + .31 * 1.5) },
  low: { name: 'Guardia bassa', loop: true, at: held(LOWGUARD) },
  lean: { name: 'Appoggiato alla spada', loop: true, at: held(LEAN, 1.2) },
  crouch: { name: 'Accovacciato', loop: true, at: held(CROUCH, 1.2) },
  hit: { name: 'Colpo subito', len: 1.3, at: keys(HIT) },
  death: { name: 'Morte', len: 3.4, hold: true, at: keys(DEATH) },
  threat: { name: 'Minaccia', loop: true, at: (t) => { const b = Math.sin(t * 1.1); return pose({ rf: [-.31, 0, 0], lf: [.31, 0, 0], hip: [0, -.05, 0], spine: [-.06 + b * .015, 0, 0], chest: [b * .025, 0, 0], head: [.3, 0, Math.sin(t * .55) * .16], rh: [-.56, 1, .16], blade: [-.55, -.62, .56], lh: [.56, .94, .06] }); } },
};

// glow: quanta luce propria ha la texture (0x222222 per studiarlo su fondo chiaro, quasi nulla nel buio del gioco)
export function createBoia({ base = new URL('.', import.meta.url).href, glow = 0x222222 } = {}) {
  const group = new THREE.Group(); group.name = 'boia';
  const api = { group, anims: ANIMS, current: 'idle', t: 0 };
  let B = null, rest = null, sword = null, hands = null, spark = null, streak = null, puff = null, cloth = null, tipWas = null, tipY = 0, blend = 1, from = null, last = pose(), fade = .25, fume = null, moved = new THREE.Vector3(), rest0 = 'idle', back = 0, door = DOOR, stay = false, melt = -1;

  const texture = (url) => new Promise((res, rej) => new THREE.TextureLoader().load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; res(t); }, undefined, rej));
  const geometry = (d) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(d.position, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(d.uv, 2));
    g.setIndex(d.index); g.computeVertexNormals(); return g;
  };
  // le texture hanno gia' la loro luce: un filo di emissione le tiene leggibili al buio senza appiattirle
  const material = (map, o) => new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: glow, roughness: .9, metalness: 0, alphaTest: .5, side: THREE.DoubleSide, ...o });

  const json = (n) => fetch(base + n).then((r) => { if (!r.ok) throw new Error(n + ' ' + r.status); return r.json(); });
  api.ready = Promise.all([json('boia.json'), texture(base + 'boia.webp'), texture(base + 'spada.webp'), json('mano.json'), texture(base + 'mano.webp'), json('stoffe.json'), texture(base + 'stoffe.webp')]).then(([data, map, swordMap, handData, handMap, clothData, clothMap]) => {
    const bones = {}, world = {};
    for (const [name, parent, p] of data.bones) {
      const b = bones[name] = new THREE.Bone(); b.name = name; world[name] = V(p);
      b.position.copy(world[name]); if (parent) { b.position.sub(world[parent]); bones[parent].add(b); }
    }
    const skinned = (d, m) => {
      const g = geometry(d), mesh = new THREE.SkinnedMesh(g, m); mesh.frustumCulled = false;
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(d.skinIndex, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(d.skinWeight, 4)); return mesh;
    };
    // le stoffe: il rovescio e' in ombra, e la cucitura dietro non si deve vedere
    const fabric = material(clothMap, { roughness: .95 });
    fabric.onBeforeCompile = (p) => { p.fragmentShader = p.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n  if (!gl_FrontFacing) gl_FragColor.rgb *= .35;'); };
    const mesh = skinned(data.body, material(map)), robes = skinned(clothData, fabric), rn = robes.geometry.attributes.normal; robes.name = 'stoffe'; mesh.name = 'corpo';
    for (let i = 0; i < clothData.seam.length; i += 2) { const [a, b] = [clothData.seam[i], clothData.seam[i + 1]], v = new THREE.Vector3(rn.getX(a) + rn.getX(b), rn.getY(a) + rn.getY(b), rn.getZ(a) + rn.getZ(b)).normalize(); rn.setXYZ(a, v.x, v.y, v.z); rn.setXYZ(b, v.x, v.y, v.z); }
    mesh.add(bones.hips); group.add(mesh, robes); group.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(data.bones.map(([n]) => bones[n])); mesh.bind(skeleton); robes.bind(skeleton);
    B = bones; rest = world;
    sword = new THREE.Group(); sword.name = 'spada';
    const plate = new THREE.Mesh(geometry(data.sword), material(swordMap, { metalness: .35, roughness: .55 })); plate.frustumCulled = false;
    const turn = (rows, seg) => {                              // impugnatura e pomo torniti, con la loro foto avvolta intorno: [y, raggio, colonna, mezza altezza]
      const g = new THREE.CylinderGeometry(1, 1, 1, seg, rows.length - 1, true), p = g.attributes.position, t = g.attributes.uv;
      for (let i = 0; i < p.count; i++) { const [y, r, col, half] = rows[Math.floor(i / (seg + 1))], a = i % (seg + 1) / seg * 4 % 2; p.setXYZ(i, p.getX(i) * r, y, p.getZ(i) * r); t.setXY(i, col / 1239, 1 - (126 + half * ((a > 1 ? 2 - a : a) * 2 - 1)) / 257); }
      g.computeVertexNormals(); return new THREE.Mesh(g, plate.material);
    };
    const handle = turn([[.12, .031, 1184, 14], [.02, .0295, 1110, 14], [-.09, .03, 1020, 14], [-.2, .032, 945, 14]], 16), knob = turn([[.186, .012, 1226, 10], [.18, .036, 1224, 20], [.155, .05, 1212, 30], [.13, .046, 1194, 26], [.112, .03, 1186, 14]], 8);
    for (const m of [handle, knob]) m.frustumCulled = false;
    sword.add(plate, handle, knob); group.add(sword);
    tipY = data.sword.tip; spark = sparks(group); streak = trail(group); puff = dust(group); cloth = cape(group, bones, fabric, clothData.cape);
    const flesh = new THREE.MeshStandardMaterial({ map: handMap, emissiveMap: handMap, emissive: glow, roughness: .8, metalness: 0 });
    hands = [['R', 1], ['L', -1]].map(([s, side]) => { const h = { s, ...makeHand(handData, flesh, side) }; group.add(h.group); return h; });
    apply(pose()); group.updateMatrixWorld(true); fume = createVanish(group);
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
  // orientamento della mano: segue l'avambraccio `f` e stringe l'asse `axis` in diagonale nel palmo; il polso si piega solo di quel che manca
  const TAU = [44, 100].map(THREE.MathUtils.degToRad), HR = new THREE.Quaternion(), HL = new THREE.Quaternion();
  const facing = (side, dir, thumb, q) => { const x = across(thumb, dir).normalize().multiplyScalar(side); return q.setFromRotationMatrix(M.makeBasis(x, dir, new THREE.Vector3().crossVectors(x, dir))); };
  // la mano non puo' girare di scatto attorno all'impugnatura: `roll` e' quanto puo' ruotare in questo fotogramma
  let roll = Infinity;
  const holdDir = (hand, f, axis) => {
    const e = across(f, axis); if (e.lengthSq() < 1e-3) e.copy(across(new THREE.Vector3(0, 0, 1), axis)); e.normalize();
    if (hand.e && roll < 3) {
      const was = across(hand.e.clone().applyQuaternion(Q.setFromUnitVectors(hand.axis, axis)), axis).normalize(), a = Math.atan2(new THREE.Vector3().crossVectors(was, e).dot(axis), was.dot(e));
      if (Math.abs(a) > roll) e.copy(was).applyAxisAngle(axis, Math.sign(a) * roll);
    }
    hand.next = e;
    const tau = THREE.MathUtils.clamp(Math.acos(THREE.MathUtils.clamp(f.dot(axis), -1, 1)), ...TAU); return { h: axis.clone().multiplyScalar(Math.cos(tau)).addScaledVector(e, Math.sin(tau)), tau };
  };
  const orient = (hand, f, axis, hold) => {
    const { h, tau } = holdDir(hand, f, axis); facing(hand.side, h, axis, HR);
    if (hold < 1) HR.copy(facing(hand.side, f, new THREE.Vector3(hand.side * .8, 0, .6), HL).slerp(HR, hold));
    return { q: HR, tau };
  };
  // porta il polso dove serve perche' la mano si chiuda su `target` attorno all'asse `axis`
  const arm = (hand, target, pole, axis, hold) => {
    const s = hand.s, f = rest['hand' + s].clone().sub(rest['farm' + s]).normalize();
    for (let i = 0; i < 5; i++) {
      const { q } = orient(hand, f, axis, hold); reach('uarm' + s, 'farm' + s, 'hand' + s, target.clone().sub(hand.grip.clone().applyQuaternion(q)), pole);
      f.lerp(wristDir(s), i ? .7 : 1).normalize();
    }
    B['hand' + s].quaternion.identity(); B['hand' + s].updateWorldMatrix(false, true);
  };
  const basis = (axis, toward, q) => {   // Y = asse, Z = `toward` raddrizzato
    const z = across(toward, axis); if (z.lengthSq() < .01) z.set(1, 0, 0).addScaledVector(axis, -axis.x);
    z.normalize(); return q.setFromRotationMatrix(M.makeBasis(new THREE.Vector3().crossVectors(axis, z), axis, z));
  };
  // la mano parte dal polso vero (anche se il bersaglio era fuori portata); torna il centro della presa
  const place = (hand, axis, hold) => {
    const f = wristDir(hand.s), { q, tau } = orient(hand, f, axis, hold);
    hand.group.position.copy(inGroup(B['hand' + hand.s])); hand.group.quaternion.copy(q); hand.set(hold, THREE.MathUtils.radToDeg(tau), f);
    hand.bend = THREE.MathUtils.radToDeg(f.angleTo(new THREE.Vector3(0, 1, 0).applyQuaternion(q)));
    return hand.grip.clone().applyQuaternion(q).add(hand.group.position);
  };
  function apply(p, dt = 1) {
    last = p; roll = dt * 9;
    B.hips.position.copy(rest.hips).add(V(p.hip));
    for (const n of ['hips', 'spine', 'chest', 'head']) B[n].quaternion.setFromEuler(E.set(...p[n], 'YXZ'));
    group.updateWorldMatrix(true, true);
    for (const [s, f] of [['R', p.rf], ['L', p.lf]]) {
      reach('thigh' + s, 'shin' + s, 'foot' + s, new THREE.Vector3(f[0], rest['foot' + s].y + f[2], rest['foot' + s].z + f[1]), new THREE.Vector3(Math.sin(f[3]), 0, Math.cos(f[3])));
      aim(B['foot' + s], new THREE.Vector3(0, 0, 1), new THREE.Vector3(Math.sin(f[3]), -f[2] * 1.6 + f[4], Math.cos(f[3])));
    }
    const blade = V(p.blade).normalize(), two = p.two;
    arm(hands[0], V(p.rh), V(p.re), blade, 1);
    let grip = place(hands[0], blade, 1);
    // la spada sta nel pugno destro, di taglio verso il davanti
    // la punta striscia a terra invece di bucare il pavimento
    const low = (.02 - grip.y) / 1.33;
    if (blade.y < low) { const y = Math.max(-1, low), flat = Math.sqrt(1 - y * y) / Math.max(1e-6, Math.hypot(blade.x, blade.z)); blade.set(blade.x * flat, y, blade.z * flat); grip = place(hands[0], blade, 1); }
    sword.position.copy(grip).addScaledVector(blade, -GRIP);
    basis(blade.clone().negate(), V(p.flat), sword.quaternion);
    // sinistra: sull'impugnatura sotto la destra, oppure aperta lungo il fianco
    arm(hands[1], V(p.lh).lerp(grip.clone().addScaledVector(blade, -.135), two), V(p.le), blade, two);
    place(hands[1], blade, two);
    for (const h of hands) { h.e = h.next.clone(); h.axis = blade.clone(); }
  }

  // il cammino sposta `group` dentro il suo contenitore: chi lo usa non deve fare niente, e alla fine lui torna dov'era
  const home = () => { group.position.sub(moved); moved.set(0, 0, 0); };
  api.play = (name) => {
    if (!ANIMS[name]) return; const was = api.current; from = last; blend = 0; fade = .25; api.current = name; api.t = 0;
    if (was === 'vanish') { home(); fume?.end(); } back = 0;
    if (name !== 'vanish') { door = DOOR; stay = false; }
    if (name === 'vanish' && fume) { api.gone = false; rest0 = was === 'lean' ? 'lean' : 'idle'; if (was !== 'walk') { fade = 1; api.t = -.5; }   // si prende il tempo di portare la spada dietro
      group.updateWorldMatrix(true, false); fume.begin(group.localToWorld(new THREE.Vector3(0, 0, door)), new THREE.Vector3(0, 0, 1).transformDirection(group.matrixWorld)); }
  };
  // vanish: `metres` = quanto cammina prima di entrare nel fumo; for_good = non ricompare (api.gone diventa vero quando anche il fumo e' sparito)
  api.vanish = (metres = DOOR, for_good = false) => { door = metres; stay = for_good; api.play('vanish'); };
  // svanire da fermo, nella posa in cui e': lui non si muove, e' la soglia del fumo che lo attraversa. Non torna (api.gone)
  const threshold = (near) => group.localToWorld(new THREE.Vector3(0, 0, near + .25));
  api.dissolve = () => { if (!fume || melt >= 0) return; melt = 0; group.updateWorldMatrix(true, false); fume.begin(threshold(1.1), new THREE.Vector3(0, 0, 1).transformDirection(group.matrixWorld)); };
  api.nearer = (metres) => { if (api.current !== 'vanish' || metres >= door || moved.length() + .3 > door) return; door = Math.max(metres, moved.length() + .3); group.position.sub(moved); group.updateWorldMatrix(true, false); fume.move(group.localToWorld(new THREE.Vector3(0, 0, door))); group.position.add(moved); };
  Object.defineProperty(api, 'fading', { get: () => api.current === 'vanish' && api.t > lost(door) });
  Object.defineProperty(api, 'fog', { set(k) { if (fume) fume.fog = k; } });
  Object.defineProperty(api, 'lit', { set(c) { if (fume) fume.lit = c; } });
  Object.defineProperty(api, 'dim', { set(k) { if (fume) fume.dim = k; } });
  Object.defineProperty(api, 'light', { set(k) { if (fume) fume.light = k; } });
  Object.defineProperty(api, 'order', { set(n) { if (fume) fume.order = n; } });
  // la spada passa da davanti a dietro: la punta fa un arco sul pavimento dal lato destro, a velocita' continua, invece di tagliare dritto
  const sweep = (p, a, b, k) => { const turn = (v) => Math.atan2(Math.min(-.02, v[0]), v[2]), flat = (v) => Math.hypot(v[0], v[2]), q = turn(a) + (turn(b) - turn(a)) * k, h = Math.max(.25 * Math.sin(Math.PI * k), flat(a) + (flat(b) - flat(a)) * k); p.blade = [Math.sin(q) * h, a[1] + (b[1] - a[1]) * k, Math.cos(q) * h]; };
  api.bend = () => hands.map((h) => h.bend);   // quanto e' piegato ogni polso, in gradi
  api.update = (dt) => {
    if (!B) return;
    api.t += dt; const a = ANIMS[api.current];
    if (api.current === 'vanish' && stay && api.t > lost(door) + 3.6) { api.gone = true; group.visible = false; return; }
    if (a.len && api.t > (api.current === 'vanish' ? lost(door) + (stay ? 9 : 2) : a.len) && !a.hold) { const gone = api.current === 'vanish'; api.play(gone ? rest0 : 'idle'); if (gone) { blend = 1; api.t = 3; back = 1; group.updateWorldMatrix(true, false); fume.begin(group.localToWorld(new THREE.Vector3(0, 0, 90)), new THREE.Vector3(0, 0, 1)); } }
    const leaving = api.current === 'vanish'; if (leaving) { group.position.sub(moved); moved.set(0, 0, GROUND * PACE(api.t)).applyQuaternion(group.quaternion); group.position.add(moved); }
    let p = ANIMS[api.current].at(api.t);
    if (blend < 1) { blend = Math.min(1, blend + dt / fade); p = mix(from, p, smooth(blend)); if (leaving) sweep(p, from.blade, WALK(PACE(api.t) + .31 * 1.5).blade, smooth(blend)); }
    apply(p, dt);
    // la punta striscia solo quando cammina trascinando la spada
    const tip = V([0, tipY, 0]).applyQuaternion(sword.quaternion).add(sword.position);
    api.drag = ['walk', 'walkSlow', 'stalk', 'vanish'].includes(api.current) && blend >= 1 && tip.y < .06 && !(leaving && moved.length() > door + .3) ? tip : null;   // punta che striscia (spazio del personaggio)
    // colpo a due mani: scia veloce e schianto della punta sul pavimento
    const fast = tipWas && dt > 0 ? (tip.y - tipWas.y) / dt : 0, hit = api.current === 'colpo' && api.t > 1.75 && api.t < 2.4 && tipWas && tip.y < .07 && tipWas.y >= .07 && fast < -.5 ? tip : null;
    tipWas = tip; api.impact = !!hit;
    streak(dt, tip, V([0, tipY * .5, 0]).applyQuaternion(sword.quaternion).add(sword.position), !['idle', 'walk', 'walkSlow', 'stalk', 'vanish', 'run', 'threat'].includes(api.current));
    puff(dt, hit); cloth(dt, { walk: 5, vanish: 5, walkSlow: 2.5, stalk: 2.5, run: 14 }[api.current] || (api.current === 'colpo' && api.t > 1.75 && api.t < 2.05 ? 15 : 0));   // nel fendente il mantello si gonfia all'indietro
    api.spark = spark(dt, api.drag, hit);
    if (back > 0) { back = Math.max(0, back - dt / 1.6); if (!back) fume.end(); }
    group.updateMatrixWorld(true);
    if (melt >= 0) {
      melt += dt; const near = 1.1 - .62 * melt; fume.move(threshold(near)); fume.update(dt, { near, gone: near < -.95 ? 1 : 0, whole: true });
      if (melt > 6.5) { api.gone = true; group.visible = false; } return;
    }
    fume.update(dt, { walk: leaving && api.t > .9 && api.t < lost(door) ? GROUND : 0, gone: leaving && api.t > lost(door) ? 1 : back, near: leaving && api.t < lost(door) ? door - moved.length() - .25 : 9 });
  };
  return api;
}

// pezzi riusati da altri personaggi (labs/valchiria)
export { makeHand, keys };
