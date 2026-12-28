// The Voidblade: cavaliere in armatura nera e rossa con la spada del buco nero. Modello procedurale (nessuna immagine), per giochi futuri.
// createVoidblade() -> { group, bones, clips, sword, tip(), dispose() }. Guarda verso +Z, alto circa 1.9 m, piedi in y=0.
// Le placche sono rigide, ognuna sul suo osso; il mantello e' una pelle su quattro ossa. Le mosse sono pose di mani, piedi e lama:
// gli angoli dei giunti li calcola solve() e finiscono in AnimationClip normali (usabili con AnimationMixer o esportabili in .glb).
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z); const PI = Math.PI;

export function createMaterials() {
  const std = (name, o) => Object.assign(new THREE.MeshStandardMaterial(o), { name });
  return {
    steel: std('acciaio', { color: 0x6c6d78, metalness: .62, roughness: .4, flatShading: true }),
    dark: std('acciaio-scuro', { color: 0x3c3d47, metalness: .55, roughness: .52, flatShading: true }),
    leather: std('cuoio', { color: 0x2c1d17, metalness: .1, roughness: .85, flatShading: true }),
    cloth: std('stoffa', { color: 0x2a2028, metalness: 0, roughness: 1, side: THREE.DoubleSide }),
    glow: std('brace', { color: 0x200004, emissive: 0xff0a20, emissiveIntensity: 1.1, roughness: .6 }),
    eye: std('occhi', { color: 0x100000, emissive: 0xf00000, emissiveIntensity: 1.05 }),
    blade: std('lama', { color: 0xc4c6d0, metalness: .95, roughness: .24, flatShading: true }),
    void: std('vuoto', { color: 0x000000, metalness: 0, roughness: 1 }),
  };
}

// ---------------------------------------------------------------- mattoni
// solido a sezioni poligonali: ring = [y, rx, rz, cz, spinta in avanti del vertice frontale]
export function loft(rings, n = 8, turn = 0) {
  const p = [], at = (r, i) => { const [y, rx, rz, cz = 0, f = 0] = rings[r], a = i / n * PI * 2 + turn, s = Math.sin(a), c = Math.cos(a); return [s * rx, y, c * rz + cz + (c > .99 ? f : 0)]; };
  const tri = (a, b, c) => p.push(...a, ...b, ...c);
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) { const a = at(r, i), b = at(r, i + 1), c = at(r + 1, i + 1), d = at(r + 1, i); tri(a, b, c); tri(a, c, d); }
  for (const [r, up] of [[0, false], [rings.length - 1, true]]) { const [y, , , cz = 0] = rings[r], mid = [0, y, cz]; for (let i = 0; i < n; i++) up ? tri(mid, at(r, i), at(r, i + 1)) : tri(mid, at(r, i + 1), at(r, i)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  if (rings[0][0] > rings[rings.length - 1][0]) { const a = g.attributes.position.array; for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; } }
  g.computeVertexNormals(); return g;
}
// lastra ritagliata (punti x,y), con spessore e smusso, piegata attorno all'asse verticale
export function plate(points, depth = .015, bend = 0) {
  const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: .006, bevelSize: .006, bevelSegments: 1, curveSegments: 3 });
  g.translate(0, 0, -depth / 2); if (bend) { const a = g.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, a.getZ(i) - bend * a.getX(i) ** 2); }
  g.computeVertexNormals(); return g;
}
export function tube(points, r = .006, sides = 4) {
  const path = new THREE.CurvePath(); for (let i = 0; i < points.length - 1; i++) path.add(new THREE.LineCurve3(V(...points[i]), V(...points[i + 1])));
  return new THREE.TubeGeometry(path, (points.length - 1) * 4, r, sides, false);
}
export function add(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, mat); m.position.set(...pos); m.rotation.set(...rot); m.scale.set(...scale); parent.add(m); return m;
}
// unisce le mesh di un nodo che hanno lo stesso materiale: una draw call per osso e materiale
export function bake(node) {
  const by = new Map();
  for (const m of [...node.children]) if (m.isMesh && !m.isSkinnedMesh) {
    m.updateMatrix(); let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); g.deleteAttribute('uv');
    if (m.matrix.determinant() < 0) { g.applyMatrix4(m.matrix); for (const k of Object.keys(g.attributes)) { const a = g.attributes[k].array, s = g.attributes[k].itemSize; for (let i = 0; i < a.length; i += s * 3) for (let j = 0; j < s; j++) { const t = a[i + s + j]; a[i + s + j] = a[i + 2 * s + j]; a[i + 2 * s + j] = t; } } } else g.applyMatrix4(m.matrix);
    g.clearGroups(); (by.get(m.material) ?? by.set(m.material, []).get(m.material)).push(g); node.remove(m);
  }
  for (const [mat, list] of by) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.name = `${node.name}-${mat.name}`; m.castShadow = true; node.add(m); }
}

// ---------------------------------------------------------------- pezzi riusati anche dall'avatar
export function helmet(node, M, horns = false) {
  add(node, loft([[-.055, .072, .082, .012, .012], [-.01, .1, .108, .008, .042], [.055, .114, .122, 0, .048], [.12, .112, .12, 0, .03], [.175, .09, .1, -.004, .012], [.21, .045, .055, -.01]], 10), M.steel);
  add(node, loft([[-.085, .035, .03, .08, .02], [-.035, .07, .05, .075, .045], [.035, .085, .04, .085, .05]], 6), M.dark);   // mentoniera a becco
  for (const s of [-1, 1]) {
    add(node, plate([[s * .008, .066], [s * .082, .1], [s * .078, .082], [s * .012, .052]], .008, 3), M.eye, [0, 0, .17]);
    add(node, plate([[s * .002, .088], [s * .095, .132], [s * .103, .108], [s * .004, .07]], .016, 4), M.steel, [0, 0, .167]);
    add(node, new THREE.CylinderGeometry(.042, .048, .03, 8), M.dark, [s * .112, .055, -.01], [0, 0, PI / 2]);
    add(node, new THREE.TorusGeometry(.026, .005, 4, 10), M.glow, [s * .13, .055, -.01], [0, PI / 2, 0]);
    add(node, tube([[s * .03, .02, .158], [s * .06, -.02, .13], [s * .035, -.065, .115]], .0035), M.glow);
    if (horns) { const pts = [[s * .09, .13, 0], [s * .2, .19, -.01], [s * .24, .3, -.02], [s * .19, .41, 0]]; for (let i = 0; i < 3; i++) { const a = V(...pts[i]), b = V(...pts[i + 1]), h = a.distanceTo(b); const g = new THREE.CylinderGeometry(.04 - i * .013 - .012, .044 - i * .013, h * 1.08, 7); const m = add(node, g, M.steel, a.clone().add(b).multiplyScalar(.5).toArray()); m.quaternion.setFromUnitVectors(V(0, 1, 0), b.sub(a).normalize()); } }
  }
  add(node, tube([[0, .075, .17], [0, .17, .12], [0, .222, -.005], [0, .17, -.11], [0, .07, -.128]], .011), M.dark);   // cresta
}
export function pauldron(node, M, s) {
  for (let i = 0; i < 3; i++) add(node, new THREE.SphereGeometry(.135 - i * .014, 8, 4, 0, PI * 2, 0, PI * .48), i ? M.dark : M.steel, [s * (.035 + i * .022), .02 - i * .055, 0], [0, 0, -s * (.35 + i * .2)], [1, .8, 1.08]);
  add(node, loft([[0, .03, .09], [.05, .015, .05], [.09, .004, .01]], 4), M.steel, [s * .07, .1, 0], [0, 0, -s * .6]);
  add(node, plate([[0, .05], [.032, 0], [0, -.05], [-.032, 0]], .008), M.glow, [s * .045, .055, .137], [-.55, s * .25, 0]);
  add(node, tube([[s * -.02, .1, .1], [s * .09, .07, .11], [s * .17, -.01, .075]], .005), M.glow);
}
export function sword(M) {
  const g = new THREE.Group(); g.name = 'spada';   // impugnatura nell'origine, lama lungo +Z, piatto della lama verso +-X
  add(g, new THREE.CylinderGeometry(.022, .022, .24, 8), M.leather, [0, 0, -.02], [PI / 2, 0, 0]);
  for (let i = 0; i < 5; i++) add(g, new THREE.TorusGeometry(.023, .004, 4, 8), M.dark, [0, 0, -.11 + i * .045]);
  add(g, loft([[-.045, .004, .004], [0, .036, .036], [.045, .004, .004]], 6), M.steel, [0, 0, -.175], [PI / 2, 0, 0]);
  add(g, loft([[-.028, .003, .003], [0, .019, .019], [.028, .003, .003]], 4), M.glow, [0, 0, -.175], [PI / 2, 0, 0], [1.5, 1, 1]);
  add(g, new THREE.SphereGeometry(.058, 16, 12), M.void, [0, 0, .17]);
  add(g, new THREE.TorusGeometry(.075, .009, 6, 28), M.glow, [0, 0, .17], [0, PI / 2, 0]);
  add(g, new THREE.TorusGeometry(.12, .0045, 4, 36), M.glow, [0, 0, .17], [PI / 2 - .5, PI / 2, 0], [1, .24, 1]);
  for (const s of [-1, 1]) { add(g, loft([[0, .016, .02], [.07, .012, .014], [.125, .002, .002]], 4), M.steel, [0, s * .066, .165], [s > 0 ? -.35 : PI + .35, 0, 0]); add(g, loft([[0, .014, .012], [.045, .001, .001]], 3), M.dark, [0, s * .15, .11 + s * .02], [s * 1.9, .4, .3]); }
  const blade = loft([[0, .012, .045], [.09, .013, .062], [.16, .012, .05], [.74, .01, .043], [.9, .006, .03], [1.0, .001, .001]], 4);
  add(g, blade, M.blade, [0, 0, .235], [PI / 2, 0, 0]);
  for (const s of [-1, 1]) add(g, tube([[s * .014, .006, .24], [s * .015, -.012, .36], [s * .013, .012, .48], [s * .013, -.004, .66], [s * .012, .006, .84], [s * .008, 0, 1.02]], .0042), M.glow);
  bake(g); return g;
}

// ---------------------------------------------------------------- corpo
const REST = {   // [genitore, x, y, z] in coordinate del personaggio, a braccia giu'
  hips: [null, 0, 1.0, 0], spine: ['hips', 0, 1.12, 0], chest: ['spine', 0, 1.3, 0], neck: ['chest', 0, 1.57, 0], head: ['neck', 0, 1.64, 0],
  shoulderL: ['chest', .26, 1.47, 0], elbowL: ['shoulderL', .26, 1.17, 0], handL: ['elbowL', .26, .85, 0],
  shoulderR: ['chest', -.26, 1.47, 0], elbowR: ['shoulderR', -.26, 1.17, 0], handR: ['elbowR', -.26, .85, 0],
  thighL: ['hips', .12, .97, 0], kneeL: ['thighL', .12, .53, 0], footL: ['kneeL', .12, .1, 0],
  thighR: ['hips', -.12, .97, 0], kneeR: ['thighR', -.12, .53, 0], footR: ['kneeR', -.12, .1, 0],
  cape0: ['chest', 0, 1.5, -.17], cape1: ['cape0', 0, 1.14, -.21], cape2: ['cape1', 0, .78, -.23], cape3: ['cape2', 0, .45, -.25],
};

function armor(B, M) {
  // bacino, cintura, falde
  add(B.hips, loft([[-.11, .13, .11], [0, .165, .125], [.12, .15, .115]], 8, PI / 8), M.dark);
  add(B.hips, loft([[.04, .18, .14, 0], [.11, .178, .138, 0]], 12), M.leather);
  add(B.hips, plate([[0, .06], [.055, 0], [0, -.06], [-.055, 0]], .025), M.steel, [0, .075, .142]); add(B.hips, plate([[0, .028], [.024, 0], [0, -.028], [-.024, 0]], .008), M.glow, [0, .075, .162]);
  const rag = [[-.1, .04], [.1, .04], [.115, -.4], [.07, -.36], [.045, -.5], [0, -.41], [-.035, -.52], [-.07, -.39], [-.12, -.44]];
  add(B.hips, plate(rag, .004, 2), M.cloth, [0, 0, .15], [-.04, 0, 0]);
  for (const s of [-1, 1]) {
    const thigh = B[s > 0 ? 'thighL' : 'thighR'];
    add(thigh, plate([[-.085, .08], [.085, .08], [.095, -.13], [0, -.2], [-.095, -.13]], .014, 3), M.steel, [s * .045, -.02, .13], [-.1, s * .5, s * .08]);
    add(thigh, plate([[-.08, 0], [.08, 0], [.07, -.12], [0, -.17], [-.07, -.12]], .014, 3), M.dark, [s * .06, -.14, .12], [-.08, s * .65, s * .1]);
    add(thigh, tube([[s * -.02, .02, .148], [s * .08, -.07, .14], [s * .06, -.13, .148]], .005), M.glow);
    add(thigh, loft([[0, .092, .1], [-.2, .082, .09], [-.43, .058, .064]], 8, PI / 8), M.dark);
    add(thigh, loft([[-.05, .09, .06, .045, .025], [-.3, .065, .05, .04, .02]], 6), M.steel);
    const knee = B[s > 0 ? 'kneeL' : 'kneeR'];
    add(knee, loft([[.09, .02, .02, .06], [.02, .07, .055, .05, .045], [-.07, .03, .025, .06]], 6), M.steel);
    add(knee, loft([[0, .062, .07], [-.14, .074, .083, -.006, .018], [-.36, .048, .052], [-.43, .056, .062]], 8, PI / 8), M.dark);
    add(knee, loft([[-.06, .05, .03, .06, .03], [-.2, .062, .03, .066, .032], [-.38, .035, .02, .045, .01]], 6), M.steel);
    add(knee, tube([[s * .03, -.09, .09], [0, -.17, .124], [0, -.33, .078]], .004), M.glow);
    const foot = B[s > 0 ? 'footL' : 'footR'];
    add(foot, loft([[.07, .06, .068, 0], [0, .064, .085, .01], [-.1, .068, .1, .02]], 8, PI / 8), M.dark);
    add(foot, loft([[-.02, .066, .06], [.08, .07, .05], [.17, .048, .03], [.215, .008, .008]], 6), M.steel, [0, -.062, .01], [PI / 2, 0, 0]);
    add(foot, plate([[-.06, .03], [.06, .03], [.04, -.02], [0, -.05], [-.04, -.02]], .012, 5), M.steel, [0, .015, .1], [-.45, 0, 0]);
  }
  // addome a lamelle e petto
  add(B.spine, loft([[-.02, .13, .1], [.1, .14, .11], [.2, .165, .12]], 8, PI / 8), M.dark);
  for (let i = 0; i < 3; i++) add(B.spine, plate([[-.125 - i * .006, .055], [0, .02], [.125 + i * .006, .055], [.12, .005], [0, -.045], [-.12, .005]], .022, 4), M.steel, [0, .005 + i * .058, .134 + i * .006]);
  add(B.chest, loft([[-.11, .165, .12, 0, .02], [.02, .215, .14, 0, .045], [.14, .225, .14, -.005, .035], [.23, .17, .11, -.01, .01], [.27, .085, .08, -.01]], 10), M.steel);
  for (const s of [-1, 1]) {
    add(B.chest, plate([[s * .008, .15], [s * .15, .2], [s * .185, .07], [s * .07, .0], [s * .008, .04]], .02, 2.6), M.dark, [0, -.005, .185]);
    add(B.chest, tube([[s * .03, .12, .205], [s * .09, .165, .19], [s * .165, .14, .135]], .0055), M.glow);
    add(B.chest, tube([[s * .012, -.03, .19], [s * .08, .015, .185], [s * .14, .05, .14]], .0045), M.glow);
    add(B.chest, tube([[s * .19, .19, .05], [0, .03, -.158], [s * -.15, -.1, -.09]], .016), M.leather);
  }
  add(B.chest, plate([[0, .07], [.042, .008], [0, -.06], [-.042, .008]], .02), M.steel, [0, .1, .2]); add(B.chest, plate([[0, .044], [.025, .006], [0, -.036], [-.025, .006]], .008), M.glow, [0, .1, .217]);
  add(B.neck, loft([[-.04, .11, .1], [.03, .075, .072], [.09, .065, .065]], 8, PI / 8), M.dark);
  add(B.chest, loft([[.22, .12, .11, -.01, .02], [.29, .095, .09, -.012, .01]], 10), M.steel);
  helmet(B.head, M);
  for (const s of [-1, 1]) {
    const n = s > 0 ? 'L' : 'R', sh = B['shoulder' + n], el = B['elbow' + n], hand = B['hand' + n];
    pauldron(sh, M, s);
    add(sh, loft([[0, .068, .07], [-.14, .066, .068], [-.3, .048, .05]], 8, PI / 8), M.dark);
    add(sh, loft([[-.09, .078, .08], [-.2, .07, .072]], 8), M.steel);
    add(el, loft([[.05, .02, .02, -.04], [0, .062, .062, -.02], [-.05, .045, .045]], 6), M.steel);
    add(el, loft([[-.03, .055, .055], [-.08, .074, .076], [-.2, .06, .062], [-.27, .046, .048]], 8, PI / 8), M.steel);
    add(el, loft([[0, .04, .01], [-.1, .006, .004]], 4), M.dark, [s * .07, -.02, -.02], [0, 0, s * 2.4]);
    add(el, tube([[s * .06, -.07, .05], [s * .073, -.13, 0], [s * .048, -.24, .025]], .005), M.glow);
    add(el, tube([[0, -.06, .08], [0, -.15, .07], [s * .018, -.23, .056]], .004), M.glow);
    // pugno: palmo, quattro dita piegate attorno a Z (l'asse dell'impugnatura), pollice
    add(hand, new THREE.BoxGeometry(.035, .085, .09), M.dark, [s * .036, 0, 0]);
    for (let i = 0; i < 4; i++) { const z = -.032 + i * .022; add(hand, new THREE.BoxGeometry(.052, .026, .019), i % 2 ? M.dark : M.steel, [s * .006, -.04, z]); add(hand, new THREE.BoxGeometry(.022, .06, .019), M.steel, [-s * .028, -.014, z]); }
    add(hand, new THREE.BoxGeometry(.055, .024, .026), M.steel, [s * .004, .038, .032], [0, -s * .4, 0]);
    add(hand, loft([[-.03, .048, .052], [.05, .04, .044]], 8), M.steel, [0, .03, -.005]);
  }
}

// mantello: un telo dalle spalle, sfrangiato in fondo, con i pesi sulle quattro ossa
function cape(B, M, bones) {
  const W = 12, H = 18, p = [], si = [], sw = [], ix = [], ys = ['cape0', 'cape1', 'cape2', 'cape3'].map((n) => REST[n][2]), at = bones.indexOf(B.cape0);
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
    const u = i / W - .5, v = j / H, rag = j === H ? [.0, .13, .02, .17, .05, .1, .0, .15, .04, .19, .01, .12, .06][i] : 0;
    const y = 1.52 - v * 1.27 + rag, w = .38 + v * .3, x = u * w, z = -.15 - v * .13 + u * u * .22 * (1 - v * .5) + Math.sin(u * 19) * .022 * v;
    p.push(x, y, z);
    let k = 0; while (k < 3 && y < ys[k + 1]) k++; const f = k < 3 ? THREE.MathUtils.clamp((ys[k] - y) / (ys[k] - ys[k + 1]), 0, 1) : 0;
    si.push(at + k, at + Math.min(3, k + 1), 0, 0); sw.push(1 - f, f, 0, 0);
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { if (j > H - 4 && (i * 7 + j * 3) % 23 === 0) continue; const a = j * (W + 1) + i, b = a + 1, c = a + W + 1; ix.push(a, c, b, b, c, c + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.SkinnedMesh(g, M.cloth); m.name = 'mantello'; m.frustumCulled = false; return m;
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
  handR: [-.4, .93, .1], elbowR: [-.5, .1, -1], handL: [.38, .88, .05], elbowL: [.5, .1, -1],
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
    footL: [.14, yl, zl], footR: [-.14, yr, zr], yawL: .05, yawR: -.05, handR: [-.44, .91, .06 + Math.cos(p) * .08], handL: [.37, .9, .02 - Math.cos(p) * .2], blade: [-.3, -.72, .62],
    capeB: .34 + Math.sin(p * 2) * .06, capeS: Math.sin(p) * .06 });
}
export const MOVES = {
  idle: { label: 'Fermo', dur: 4, pose: (t) => { const b = Math.sin(t / 4 * PI * 2); return { ...IDLE, hips: [0, .99 + b * .005, 0], ch: [b * .02, 0, 0], handR: [-.4, .93 + b * .008, .1], handL: [.38, .88 + b * .006, .05], capeB: .07 + b * .02 }; } },
  walk: { label: 'Cammina', dur: 1.2, pose: walk },
  slash: { label: 'Fendente', dur: 2.2, pose: track([[0, IDLE], [.6, WIND], [.82, CUT, 'in'], [1.02, THROUGH, 'out'], [1.5, THROUGH], [2.2, IDLE]]) },
  lightning: { label: 'Fulmine', dur: 3, pose: track([[0, IDLE], [.35, P({ hips: [0, .9, 0], sp: [.14, 0, 0], handR: [-.44, .8, .1], blade: [-.2, -.9, .35] })], [.9, SKY, 'out'], [2.3, SKY], [3, IDLE]]) },
  blackhole: { label: 'Buco nero', dur: 3.2, pose: track([[0, IDLE], [.4, P({ ...STANCE, hips: [0, .9, -.05], ch: [0, -.35, 0], handR: [-.38, 1.2, .02], elbowR: [-1, -.5, -.6], blade: [-.1, .5, .85] })], [.8, AIM, 'out'], [2.5, AIM], [3.2, IDLE]]) },
  slam: { label: 'Schianto', dur: 2.8, pose: track([[0, IDLE], [.7, RAISE], [.92, SLAM, 'in'], [2.1, SLAM], [2.8, IDLE]]) },
  guard: { label: 'Parata', dur: 2.2, pose: track([[0, IDLE], [.35, GUARD, 'out'], [1.6, GUARD], [2.2, IDLE]]) },
  summon: { label: 'Evocazione', dur: 4, pose: track([[0, IDLE], [.5, P({ ...SKY, handR: [-.5, 1.5, 0], blade: [-.4, .9, 0], two: 0 })], [.95, KNEEL, 'in'], [2.8, KNEEL], [4, IDLE]]) },
};

export function createVoidblade() {
  const M = createMaterials(), group = new THREE.Group(); group.name = 'voidblade';
  const B = {}, bones = [], world = (n) => V(REST[n][1], REST[n][2], REST[n][3]);
  for (const [n, [par, x, y, z]] of Object.entries(REST)) { const b = new THREE.Bone(); b.name = n; B[n] = b; bones.push(b); b.position.set(x, y, z); if (par) { b.position.sub(world(par)); B[par].add(b); } else group.add(b); }
  armor(B, M);
  const blade = sword(M); B.handR.add(blade);
  for (const b of bones) bake(b);
  const cloak = cape(B, M, bones); group.add(cloak); group.updateMatrixWorld(true); cloak.bind(new THREE.Skeleton(bones));

  const local = (n) => world(n).sub(world(REST[n][0]));
  function solve(s) {
    const W = {};   // orientamento e posizione di ogni osso nello spazio del personaggio
    const put = (n, q) => { const par = REST[n][0], pw = W[par]; W[n] = { q, p: local(n).applyQuaternion(pw.q).add(pw.p) }; B[n].quaternion.copy(pw.q).invert().multiply(q); };
    const fk = (n, e) => put(n, W[REST[n][0]].q.clone().multiply(euler(e)));
    W.hips = { q: euler(s.hr), p: V(...s.hips) }; B.hips.position.copy(W.hips.p); B.hips.quaternion.copy(W.hips.q);
    fk('spine', s.sp); fk('chest', s.ch); fk('neck', [s.head[0] * .4, s.head[1] * .4, 0]); fk('head', [s.head[0] * .6, s.head[1] * .6, s.head[2]]);
    for (const k of ['L', 'R']) {
      const hipAt = local('thigh' + k).applyQuaternion(W.hips.q).add(W.hips.p);
      const [knee, ankle, side] = ik(hipAt, V(...s['foot' + k]), V(...s['knee' + k]), .44, .43);
      put('thigh' + k, limbQ(knee.clone().sub(hipAt), side)); put('knee' + k, limbQ(ankle.clone().sub(knee), side)); put('foot' + k, euler([0, s['yaw' + k], 0]));
    }
    const dir = V(...s.blade).normalize(), hint = V(...s.up), up = hint.addScaledVector(dir, -hint.dot(dir)).normalize(), grip = basisQ(V().crossVectors(up, dir), up, dir);
    for (const k of ['R', 'L']) {
      const sh = local('shoulder' + k).applyQuaternion(W.chest.q).add(W.chest.p);
      let target = V(...s['hand' + k]);
      if (k === 'L' && s.two > 0) target.lerp(W.handR.p.clone().addScaledVector(dir, -.13), s.two);
      const [elbow, wrist, side] = ik(sh, target, V(...s['elbow' + k]), .3, .32), hintZ = side.clone().negate();
      put('shoulder' + k, limbQ(elbow.clone().sub(sh), hintZ)); const fore = limbQ(wrist.clone().sub(elbow), hintZ); put('elbow' + k, fore);
      put('hand' + k, k === 'R' ? grip.clone() : fore.clone().slerp(grip, s.two));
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
  return {
    group, bones: B, clips, sword: blade, materials: M,
    tip: (out = V(), at = 1.22) => blade.localToWorld(out.set(0, 0, at)),
    dispose() { group.traverse((o) => o.geometry?.dispose()); Object.values(M).forEach((m) => m.dispose()); group.removeFromParent(); },
  };
}
