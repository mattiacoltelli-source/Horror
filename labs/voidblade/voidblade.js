// The Voidblade: cavaliere in armatura nera e rossa con la spada del buco nero, per giochi futuri.
// Il modello nasce dalle viste fotografiche (tools/voidblade/build.py): placche a sezioni con la foto come pelle.
// await createVoidblade() -> { group, bones, clips, sword, tip(), dispose() }. Guarda verso +Z, la sua destra e' -X, alto circa 1.9 m.
// Le placche sono rigide, ognuna sul suo osso; il mantello e' una pelle su quattro ossa. Le mosse sono pose di mani, piedi e lama:
// gli angoli dei giunti li calcola solve() e finiscono in AnimationClip normali (usabili con AnimationMixer o esportabili in .glb).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from '../../vendor/three/utils/BufferGeometryUtils.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z); const PI = Math.PI;
const url = (f) => new URL(f, import.meta.url).href;
export const json = async (f) => { const r = await fetch(url(f)); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); };
export async function texture(f, { data = false, repeat = 0, alpha = false } = {}) {
  const t = await new THREE.TextureLoader().loadAsync(url(f));
  t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.mimeType = alpha ? 'image/png' : 'image/jpeg';
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
}
export const std = (name, o) => Object.assign(new THREE.MeshStandardMaterial(o), { name });
export function partGeometry(p) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.position, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2));
  g.setIndex(p.index); g.computeVertexNormals(); return g;
}
export function add(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, mat); m.position.set(...pos); m.rotation.set(...rot); m.scale.set(...scale); parent.add(m); return m;
}
// unisce le mesh di un nodo che hanno lo stesso materiale: una draw call per osso e materiale
export function bake(node) {
  const by = new Map();
  for (const m of [...node.children]) if (m.isMesh && !m.isSkinnedMesh) {
    m.updateMatrix(); const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); g.applyMatrix4(m.matrix);
    if (m.matrix.determinant() < 0) for (const k of Object.keys(g.attributes)) { const a = g.attributes[k].array, s = g.attributes[k].itemSize; for (let i = 0; i < a.length; i += s * 3) for (let j = 0; j < s; j++) { const t = a[i + s + j]; a[i + s + j] = a[i + 2 * s + j]; a[i + 2 * s + j] = t; } }
    g.clearGroups(); (by.get(m.material) ?? by.set(m.material, []).get(m.material)).push(g); node.remove(m);
  }
  for (const [mat, list] of by) { const m = new THREE.Mesh(mergeVertices(mergeGeometries(list)), mat); m.name = `${node.name}-${mat.name}`; m.castShadow = true; node.add(m); }
}

// un pezzo di dito (o di arto) da a a b
export function segment(parent, mat, a, b, r) {
  const d = b.clone().sub(a), m = add(parent, new THREE.CapsuleGeometry(r, d.length(), 3, 8), mat, a.clone().add(b).multiplyScalar(.5).toArray());
  m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return m;
}
// pugno chiuso attorno a Z (l'asse dell'impugnatura), s = +1 sinistra, -1 destra; k = scala
export function gauntlet(node, glove, plate, s, k = 1) {
  const at = (deg, r, z) => V(s * Math.cos(deg * PI / 180) * r, Math.sin(deg * PI / 180) * r, z).multiplyScalar(k);
  add(node, new THREE.SphereGeometry(.043 * k, 12, 8), glove, [s * .024 * k, .004 * k, 0], [0, 0, 0], [.62, 1.05, 1.08]);
  add(node, new THREE.CylinderGeometry(.03 * k, .036 * k, .066 * k, 6, 1), plate, [s * .038 * k, .006 * k, 0], [PI / 2, 0, 0], [.45, 1, 1.05]);
  for (let i = 0; i < 4; i++) {
    const z = -.031 + i * .0208, pts = [at(5, .038, z), at(-55, .04, z), at(-118, .037, z), at(-180, .032, z)];
    for (let j = 0; j < 3; j++) { segment(node, glove, pts[j], pts[j + 1], (.0105 - j * .0012) * k); if (j < 2) segment(node, plate, pts[j].clone().lerp(pts[j + 1], .14).multiplyScalar(1.17).setZ(z * k), pts[j].clone().lerp(pts[j + 1], .8).multiplyScalar(1.17).setZ(z * k), (.0088 - j * .001) * k); }
  }
  const t = [V(s * .02, .026, .022), V(s * -.006, .036, .044), V(s * -.028, .02, .046)].map((v) => v.multiplyScalar(k));
  segment(node, glove, t[0], t[1], .0125 * k); segment(node, plate, t[1], t[2], .0105 * k);
  add(node, new THREE.CylinderGeometry(.031 * k, .036 * k, .05 * k, 10), plate, [s * .008 * k, .034 * k, -.004 * k]);
}

// ---------------------------------------------------------------- spada (impugnatura nell'origine, lama lungo +Z, piatto verso +-X)
export async function swordAssets() {
  const [data, map, emissive] = await Promise.all([json('sword.json'), texture('sword.webp', { alpha: true }), texture('sword_e.webp')]);
  return { data, map, emissive };
}
export function sword({ data, map, emissive }, { tint = 0xffffff, glow = 1.8, ember = 0x000000, opacity = 1 } = {}) {
  const g = new THREE.Group(); g.name = 'spada';
  const steel = std('lama', { color: tint, map, emissiveMap: emissive, emissive: 0xffffff, emissiveIntensity: glow, metalness: .55, roughness: .36, alphaTest: .5, side: THREE.DoubleSide, transparent: opacity < 1, opacity });
  if (ember) { steel.emissiveMap = map; steel.emissive.set(ember); }
  const black = std('vuoto', { color: 0x000000, roughness: 1, metalness: 0, envMapIntensity: 0 }), ring = std('anello', { color: 0x200004, emissive: 0xff2434, emissiveIntensity: 1.6 });
  add(g, partGeometry(data), steel);
  const r = data.holeR;
  add(g, new THREE.SphereGeometry(r * 1.05, 24, 16), black, data.hole);
  add(g, new THREE.TorusGeometry(r * 1.42, r * .1, 8, 40), ring, data.hole, [0, PI / 2, 0]);
  add(g, new THREE.TorusGeometry(r * 2.3, r * .05, 5, 48), ring, data.hole, [PI / 2 - .45, PI / 2, 0], [1, .22, 1]);
  return g;
}

// ---------------------------------------------------------------- pose
const Q = () => new THREE.Quaternion();
export const basisQ = (x, y, z) => Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
export const limbQ = (dir, hint) => { const y = dir.clone().negate().normalize(), z = hint.clone().addScaledVector(y, -hint.dot(y)); if (z.lengthSq() < 1e-6) z.set(1, 0, 0).addScaledVector(y, -y.x); z.normalize(); return basisQ(V().crossVectors(y, z), y, z); };
export const euler = (a) => Q().setFromEuler(new THREE.Euler(a[0], a[1], a[2], 'YXZ'));
export function ik(root, target, pole, a, b) {
  const d = target.clone().sub(root), len = THREE.MathUtils.clamp(d.length(), Math.abs(a - b) + .001, a + b - .001); d.normalize();
  const c = (a * a + len * len - b * b) / (2 * a * len), side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  const mid = root.clone().addScaledVector(d, a * c).addScaledVector(side, a * Math.sqrt(Math.max(0, 1 - c * c)));
  return [mid, root.clone().addScaledVector(d, len), side];
}

// posa di partenza: tutte le mosse dicono solo cio' che cambia
const BASE = {
  hips: [0, .99, 0], hr: [0, 0, 0], sp: [.02, 0, 0], ch: [0, 0, 0], head: [.04, 0, 0],
  footL: [.17, .1, .03], footR: [-.17, .1, -.03], yawL: .18, yawR: -.18, kneeL: [.15, 0, 1], kneeR: [-.15, 0, 1],
  handR: [-.42, .93, .1], elbowR: [-.5, .1, -1], handL: [.4, .9, .05], elbowL: [.5, .1, -1],
  blade: [.66, -.55, .5], up: [0, 1, 0], two: 0, capeB: .06, capeS: 0,
};
const P = (o) => ({ ...BASE, ...o });
export const mix = (a, b, f) => { const o = {}; for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => v + (b[k][i] - v) * f) : a[k] + (b[k] - a[k]) * f; return o; };
export const track = (keys) => (t) => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; const [t0, a] = keys[i], [t1, b, ease = 'io'] = keys[i + 1]; let f = THREE.MathUtils.clamp((t - t0) / (t1 - t0), 0, 1);
  f = ease === 'in' ? f * f * f : ease === 'out' ? 1 - (1 - f) ** 3 : f * f * (3 - 2 * f); return mix(a, b, f); };

const IDLE = P({});
const STANCE = { footL: [.3, .1, .12], footR: [-.3, .1, -.16], yawL: .35, yawR: -.6, kneeL: [.5, 0, 1], kneeR: [-.6, 0, 1] };
const WIND = P({ ...STANCE, hips: [-.05, .9, -.04], hr: [0, -.35, 0], sp: [.06, -.25, 0], ch: [-.04, -.3, 0], head: [.06, .7, 0], handR: [-.42, 1.55, -.06], elbowR: [-1, -.5, -.3], handL: [-.25, 1.45, .1], elbowL: [.3, -1, .2], blade: [-.55, .6, -.6], up: [.3, .7, .6], two: 1, capeB: .2, capeS: .12 });
const CUT = P({ ...STANCE, hips: [0, .84, .08], hr: [0, .05, 0], sp: [.2, .05, 0], ch: [.08, .1, 0], head: [.02, -.1, 0], handR: [-.12, 1.14, .46], elbowR: [-1, -.3, -.3], handL: [.1, 1.1, .34], elbowL: [1, -.6, -.2], blade: [-.15, -.1, .98], up: [0, 1, .1], two: 1, capeB: .45 });
const THROUGH = P({ ...STANCE, hips: [.06, .84, .08], hr: [0, .4, 0], sp: [.2, .3, 0], ch: [.06, .35, 0], head: [.04, -.7, 0], handR: [.26, .96, .34], elbowR: [-.3, -1, .1], handL: [.4, .92, .18], elbowL: [1, -.3, -.6], blade: [.85, -.45, -.25], up: [0, 1, .3], two: 1, capeB: .35, capeS: -.18 });
const SKY = P({ footL: [.24, .1, .06], footR: [-.24, .1, -.04], hips: [0, .97, 0], sp: [-.04, 0, 0], ch: [-.1, -.12, 0], head: [-.22, 0, 0], handR: [-.34, 2.04, .08], elbowR: [-1, 0, -.4], handL: [.52, .96, .12], elbowL: [1, 0, -.6], blade: [.12, 1, .06], up: [0, 0, -1], capeB: .3 });
const AIM = P({ footL: [.26, .1, .2], footR: [-.25, .1, -.2], yawL: .1, yawR: -.7, kneeL: [.2, 0, 1], kneeR: [-.7, 0, 1], hips: [0, .93, .03], hr: [0, .12, 0], sp: [.06, .1, 0], ch: [.02, .2, 0], head: [.05, -.35, 0], handR: [-.16, 1.4, .52], elbowR: [-1, -.7, 0], handL: [.46, .95, -.04], elbowL: [1, 0, -.5], blade: [.42, .2, .89], up: [0, 1, 0], capeB: .25 });
const GUARD = P({ footL: [.32, .1, .06], footR: [-.32, .1, -.1], yawL: .45, yawR: -.45, kneeL: [.7, 0, 1], kneeR: [-.7, 0, 1], hips: [0, .84, -.03], sp: [.14, 0, 0], ch: [.06, -.1, 0], head: [.08, .08, 0], handR: [-.2, 1.1, .36], elbowR: [-1, -.6, -.1], handL: [0, .96, .34], elbowL: [1, -.7, -.1], blade: [.62, .74, .22], up: [-.7, .7, 0], two: 1, capeB: .12 });
const RAISE = P({ ...STANCE, hips: [0, .96, -.06], sp: [-.1, 0, 0], ch: [-.16, 0, 0], head: [-.05, 0, 0], handR: [-.1, 1.98, .04], elbowR: [-1, 0, .2], handL: [.1, 1.9, .04], elbowL: [1, 0, .2], blade: [0, .55, -.83], up: [0, 1, .6], two: 1, capeB: .25 });
const SLAM = P({ footL: [.28, .1, .3], footR: [-.28, .14, -.3], yawL: .2, yawR: -.5, kneeL: [.2, 0, 1], kneeR: [-.4, -.6, 1], hips: [0, .7, .08], sp: [.36, 0, 0], ch: [.24, 0, 0], head: [-.4, 0, 0], handR: [-.08, .98, .56], elbowR: [-1, .3, -.2], handL: [.08, .9, .52], elbowL: [1, .3, -.2], blade: [0, -.77, .64], up: [0, .6, .77], two: 1, capeB: .75 });
const KNEEL = P({ footL: [.2, .1, .28], footR: [-.2, .14, -.48], yawL: .15, yawR: -.2, kneeL: [.2, 0, 1], kneeR: [-.2, -1, .5], hips: [0, .56, -.06], sp: [.3, -.05, 0], ch: [.22, -.05, 0], head: [-.2, .05, 0], handR: [-.66, .9, -.08], elbowR: [-.4, .2, -1], handL: [.2, .12, .46], elbowL: [1, .4, -.3], blade: [-.82, .42, .2], up: [0, 1, 0], capeB: .7 });

function walk(t) {   // un passo doppio al secondo e due decimi; si cammina sul posto (chi usa il modello lo fa avanzare)
  const p = t / 1.2 * PI * 2, leg = (ph) => { const c = Math.cos(p + ph), s = Math.sin(p + ph); return [c * .26, .1 + Math.max(0, -s) * .12]; };
  const [zl, yl] = leg(0), [zr, yr] = leg(PI);
  return P({ hips: [Math.sin(p) * .02, .955 + Math.abs(Math.sin(p)) * .025, 0], hr: [0, -Math.cos(p) * .08, 0], sp: [.07, 0, 0], ch: [.02, Math.cos(p) * .12, 0], head: [.04, -Math.cos(p) * .05, 0],
    footL: [.14, yl, zl], footR: [-.14, yr, zr], yawL: .05, yawR: -.05, handR: [-.46, .91, .06 + Math.cos(p) * .08], handL: [.39, .9, .02 - Math.cos(p) * .2], blade: [-.3, -.72, .62],
    capeB: .34 + Math.sin(p * 2) * .06, capeS: Math.sin(p) * .06 });
}
export const MOVES = {
  idle: { label: 'Fermo', dur: 4, pose: (t) => { const b = Math.sin(t / 4 * PI * 2); return { ...IDLE, hips: [0, .99 + b * .005, 0], ch: [b * .02, 0, 0], handR: [-.42, .93 + b * .008, .1], handL: [.4, .9 + b * .006, .05], capeB: .07 + b * .02 }; } },
  walk: { label: 'Cammina', dur: 1.2, pose: walk },
  slash: { label: 'Fendente', dur: 2.2, pose: track([[0, IDLE], [.6, WIND], [.82, CUT, 'in'], [1.02, THROUGH, 'out'], [1.5, THROUGH], [2.2, IDLE]]) },
  lightning: { label: 'Fulmine', dur: 3, pose: track([[0, IDLE], [.35, P({ hips: [0, .9, 0], sp: [.14, 0, 0], handR: [-.44, .8, .1], blade: [-.2, -.9, .35] })], [.9, SKY, 'out'], [2.3, SKY], [3, IDLE]]) },
  blackhole: { label: 'Buco nero', dur: 3.2, pose: track([[0, IDLE], [.4, P({ ...STANCE, hips: [0, .9, -.05], ch: [0, -.35, 0], handR: [-.38, 1.2, .02], elbowR: [-1, -.5, -.6], blade: [-.1, .5, .85] })], [.8, AIM, 'out'], [2.5, AIM], [3.2, IDLE]]) },
  slam: { label: 'Schianto', dur: 2.8, pose: track([[0, IDLE], [.7, RAISE], [.92, SLAM, 'in'], [2.1, SLAM], [2.8, IDLE]]) },
  guard: { label: 'Parata', dur: 2.2, pose: track([[0, IDLE], [.35, GUARD, 'out'], [1.6, GUARD], [2.2, IDLE]]) },
  summon: { label: 'Evocazione', dur: 4, pose: track([[0, IDLE], [.5, P({ ...SKY, handR: [-.5, 1.5, 0], blade: [-.4, .9, 0], two: 0 })], [.95, KNEEL, 'in'], [2.8, KNEEL], [4, IDLE]]) },
};

// mantello: un telo dalle spalle con la foto del mantello strappato (il ritaglio fa l'orlo), pesi sulle quattro ossa
function cape(B, mat, bones, ys) {
  const W = 14, H = 20, p = [], uv = [], si = [], sw = [], ix = [], at = bones.indexOf(B.cape0);
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
    const u = i / W - .5, v = j / H, y = 1.6 - v * 1.42, w = .64 + v * .2;
    p.push(u * w, y, -.215 - v * .13 + u * u * (.3 - .16 * v) + Math.sin(u * 21) * .028 * v);
    uv.push(i / W, 1 - v);
    let k = 0; while (k < 3 && y < ys[k + 1]) k++; const f = k < 3 ? THREE.MathUtils.clamp((ys[k] - y) / (ys[k] - ys[k + 1]), 0, 1) : 0;
    si.push(at + k, at + Math.min(3, k + 1), 0, 0); sw.push(1 - f, f, 0, 0);
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = j * (W + 1) + i, b = a + 1, c = a + W + 1; ix.push(a, c, b, b, c, c + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.SkinnedMesh(g, mat); m.name = 'mantello'; m.frustumCulled = false; return m;
}

export async function createVoidblade() {
  const [K, blades, map, normalMap, emissiveMap, mail, cloth] = await Promise.all([json('knight.json'), swordAssets(), texture('knight.webp'), texture('knight_n.webp', { data: true }),
    texture('knight_e.webp'), texture('maglia.webp', { repeat: 3 }), texture('mantello.webp', { alpha: true })]);
  const M = {
    armor: std('armatura', { map, normalMap, normalScale: new THREE.Vector2(.9, .9), emissiveMap, emissive: 0xffffff, emissiveIntensity: 1.7, metalness: .42, roughness: .46 }),
    mail: std('maglia', { map: mail, color: 0x77777c, metalness: .45, roughness: .66 }),
    glove: std('guanto', { color: 0x171312, metalness: .15, roughness: .8 }),
    plate: std('piastre', { color: 0x4a4b52, metalness: .72, roughness: .42 }),
    cloth: std('stoffa', { map: cloth, color: 0xd8d4d8, metalness: 0, roughness: 1, alphaTest: .5, side: THREE.DoubleSide }),
  };

  // scheletro: le ossa dalla misura delle foto, piu' spallacci, fiancali e mantello
  const REST = {}, parent = { hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck' };
  for (const k of ['L', 'R']) Object.assign(parent, { ['shoulder' + k]: 'chest', ['elbow' + k]: 'shoulder' + k, ['hand' + k]: 'elbow' + k, ['thigh' + k]: 'hips', ['knee' + k]: 'thigh' + k, ['foot' + k]: 'knee' + k });
  for (const [n, par] of Object.entries(parent)) REST[n] = [par, ...K.rest[n]];
  for (const k of ['L', 'R']) { REST['pauldron' + k] = ['chest', ...K.rest['shoulder' + k]]; REST['tasset' + k] = ['hips', ...K.rest['thigh' + k]]; }
  Object.assign(REST, { cape0: ['chest', 0, 1.55, -.2], cape1: ['cape0', 0, 1.18, -.24], cape2: ['cape1', 0, .8, -.27], cape3: ['cape2', 0, .45, -.3] });
  const group = new THREE.Group(); group.name = 'voidblade';
  const B = {}, bones = [], world = (n) => V(REST[n][1], REST[n][2], REST[n][3]), local = (n) => world(n).sub(world(REST[n][0]));
  for (const [n, [par, x, y, z]] of Object.entries(REST)) { const b = new THREE.Bone(); b.name = n; B[n] = b; bones.push(b); b.position.set(x, y, z); if (par) { b.position.sub(world(par)); B[par].add(b); } else group.add(b); }

  for (const p of K.parts) add(B[p.bone], partGeometry(p), M.armor);
  // sotto le placche: maglia di ferro, perche' piegandosi non si aprano buchi
  const len = (a, b) => world(a).distanceTo(world(b));
  const tube = (bone, l, r0, r1) => add(B[bone], new THREE.CylinderGeometry(r0, r1, l, 12, 1, true), M.mail, [0, -l / 2, 0]);
  const ball = (bone, r, pos = [0, 0, 0], scale = [1, 1, 1]) => add(B[bone], new THREE.SphereGeometry(r, 12, 8), M.mail, pos, [0, 0, 0], scale);
  for (const k of ['L', 'R']) {
    tube('shoulder' + k, len('shoulder' + k, 'elbow' + k), .058, .046); ball('shoulder' + k, .066);
    tube('elbow' + k, len('elbow' + k, 'hand' + k), .046, .034); ball('elbow' + k, .048);
    tube('thigh' + k, len('thigh' + k, 'knee' + k), .078, .056); ball('thigh' + k, .08);
    tube('knee' + k, len('knee' + k, 'foot' + k), .054, .042); ball('knee' + k, .058); ball('foot' + k, .046);
    gauntlet(B['hand' + k], M.glove, M.plate, k === 'L' ? 1 : -1, 1.08);
  }
  ball('hips', .12, [0, 0, 0], [1.15, .9, .85]); ball('spine', .11, [0, .07, 0], [1.05, 1.3, .8]); ball('chest', .12, [0, .1, 0], [1.3, 1.1, .75]);
  add(B.neck, new THREE.CylinderGeometry(.05, .065, .13, 12, 1, true), M.mail, [0, .04, 0]);
  const blade = sword(blades); B.handR.add(blade);
  for (const b of bones) bake(b); bake(blade);
  const capeY = ['cape0', 'cape1', 'cape2', 'cape3'].map((n) => REST[n][2]);
  const cloak = cape(B, M.cloth, bones, capeY); group.add(cloak); group.updateMatrixWorld(true); cloak.bind(new THREE.Skeleton(bones));

  const L = { thigh: len('thighL', 'kneeL'), knee: len('kneeL', 'footL'), arm: len('shoulderL', 'elbowL'), fore: len('elbowL', 'handL') };
  const lift = K.ankle - .1;                              // le pose mettono il piede a .1: la caviglia vera sta un po' piu' su
  const quatFix = (n) => new THREE.Quaternion(...K.fix[n]);
  const down = V(0, -1, 0), rest = {};
  for (const k of ['L', 'R']) rest[k] = { arm: down.clone().applyQuaternion(quatFix('shoulder' + k).invert()), leg: down.clone().applyQuaternion(quatFix('thigh' + k).invert()) };
  function solve(s) {
    const W = {};   // orientamento e posizione di ogni osso nello spazio del personaggio
    const put = (n, q) => { const par = REST[n][0], pw = W[par]; W[n] = { q, p: local(n).applyQuaternion(pw.q).add(pw.p) }; B[n].quaternion.copy(pw.q).invert().multiply(q); };
    const fk = (n, e) => put(n, W[REST[n][0]].q.clone().multiply(euler(e)));
    // spallacci e fiancali: seguono l'arto solo in parte, dalla posa in cui sono stati fotografati
    const follow = (n, from, dir, k) => { const local_ = dir.clone().applyQuaternion(W[REST[n][0]].q.clone().invert()).normalize(); B[n].quaternion.identity().slerp(Q().setFromUnitVectors(from, local_), k); };
    W.hips = { q: euler(s.hr), p: V(s.hips[0], s.hips[1], s.hips[2]) }; B.hips.position.copy(W.hips.p); B.hips.quaternion.copy(W.hips.q);
    fk('spine', s.sp); fk('chest', s.ch); fk('neck', [s.head[0] * .4, s.head[1] * .4, 0]); fk('head', [s.head[0] * .6, s.head[1] * .6, s.head[2]]);
    for (const k of ['L', 'R']) {
      const hipAt = local('thigh' + k).applyQuaternion(W.hips.q).add(W.hips.p), f = s['foot' + k];
      const [knee, ankle, side] = ik(hipAt, V(f[0], f[1] + lift, f[2]), V(...s['knee' + k]), L.thigh, L.knee);
      put('thigh' + k, limbQ(knee.clone().sub(hipAt), side)); put('knee' + k, limbQ(ankle.clone().sub(knee), side)); put('foot' + k, euler([0, s['yaw' + k], 0]));
      follow('tasset' + k, rest[k].leg, knee.clone().sub(hipAt), .55);
    }
    const dir = V(...s.blade).normalize(), hint = V(...s.up), up = hint.addScaledVector(dir, -hint.dot(dir)).normalize(), grip = basisQ(V().crossVectors(up, dir), up, dir);
    for (const k of ['R', 'L']) {
      const sh = local('shoulder' + k).applyQuaternion(W.chest.q).add(W.chest.p);
      let target = V(...s['hand' + k]);
      if (k === 'L' && s.two > 0) target.lerp(W.handR.p.clone().addScaledVector(dir, -.13), s.two);
      const [elbow, wrist, side] = ik(sh, target, V(...s['elbow' + k]), L.arm, L.fore), hintZ = side.clone().negate();
      put('shoulder' + k, limbQ(elbow.clone().sub(sh), hintZ)); const fore = limbQ(wrist.clone().sub(elbow), hintZ); put('elbow' + k, fore);
      put('hand' + k, k === 'R' ? grip.clone() : fore.clone().slerp(grip, s.two));
      follow('pauldron' + k, rest[k].arm, elbow.clone().sub(sh), .34);
    }
    const lean = s.hr[0] + s.sp[0] + s.ch[0];
    B.cape0.quaternion.copy(euler([s.capeB * .55 - lean * .7, 0, s.capeS])); B.cape1.quaternion.copy(euler([s.capeB * .35, 0, s.capeS * .7]));
    B.cape2.quaternion.copy(euler([s.capeB * .25, 0, s.capeS * .5])); B.cape3.quaternion.copy(euler([s.capeB * .2, 0, s.capeS * .4]));
  }

  const FPS = 30, clips = {};
  for (const [name, move] of Object.entries(MOVES)) {
    const n = Math.round(move.dur * FPS), times = [], pos = [], rot = bones.map(() => []), last = bones.map(() => null);
    for (let i = 0; i <= n; i++) {
      const t = i / n * move.dur; times.push(t); solve(move.pose(t)); pos.push(...B.hips.position.toArray());
      bones.forEach((b, j) => { const q = b.quaternion.clone(); if (last[j] && last[j].dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); last[j] = q; rot[j].push(q.x, q.y, q.z, q.w); });
    }
    clips[name] = new THREE.AnimationClip(name, move.dur, [new THREE.VectorKeyframeTrack('hips.position', times, pos), ...bones.map((b, j) => new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, rot[j]))]);
  }
  solve(IDLE);
  const reach = blades.data.tip;
  return {
    group, bones: B, clips, sword: blade, materials: M,
    tip: (out = V(), at = reach) => blade.localToWorld(out.set(0, 0, at)),
    dispose() { group.traverse((o) => o.geometry?.dispose()); Object.values(M).forEach((m) => { m.map?.dispose(); m.dispose(); }); group.removeFromParent(); },
  };
}
