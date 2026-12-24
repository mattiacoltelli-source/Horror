// Le mani del gioco, pronte da mettere in posa e fissare in un'unica geometria (con una seconda posa per muovere le dita)
import * as THREE from 'three';
import { loadWallHand, handWave } from '../../js/world/wall-hands.js';

const FINGERS = ['index', 'middle', 'ring', 'pinky'];
export const POSES = {
  aperta: { f: [.02, .10, .08], s: .20, t: [-.1, .1, .1], w: [-.35, 0] },
  artiglio: { f: [-.15, .95, .70], s: .18, t: [0, .5, .6], w: [-.3, 0] },
  stretta: { f: [.55, 1.05, .80], s: .04, t: [.3, .6, .6], w: [.1, 0] },
  pugno: { f: [1.25, 1.45, 1.0], s: 0, t: [.55, .8, .7], w: [.15, 0] },
  molle: { f: [.22, .40, .26], s: .08, t: [.1, .2, .2], w: [.45, .05] },
  cerca: { f: [.05, .35, .2], s: .14, t: [0, .2, .2], w: [-.5, .2] },
};
const CUT = -.055;

export async function createHandKit(base = '../../assets/') {
  const src = await loadWallHand(base);
  const model = src.scene.clone(true), bones = new Map(), meshes = {}; let first = null;
  src.scene.traverse((o) => { if (o.isSkinnedMesh) first ??= o; });
  model.traverse((o) => { if (o.isBone) bones.set(o.name, o); if (o.isSkinnedMesh) meshes[o.name] = o; });
  const skeleton = new THREE.Skeleton(first.skeleton.bones.map((b) => bones.get(b.name)), first.skeleton.boneInverses);
  for (const m of Object.values(meshes)) m.bind(skeleton, m.bindMatrix);
  const rest = new Map([...bones].map(([n, b]) => [n, b.quaternion.clone()]));
  const e = new THREE.Euler(), q = new THREE.Quaternion();
  const bend = (n, x, y = 0, z = 0) => { e.set(-x, y, z); bones.get(n).quaternion.copy(rest.get(n)).multiply(q.setFromEuler(e)); };
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const pose = (p, jit, clench) => {
    let i_ = 0; const j = () => jit[i_++ % jit.length];
    bend('wrist', p.w[0] + j() - clench * .12, p.w[1] + j() * .5);
    FINGERS.forEach((f, i) => { const c = clench * (.5 + Math.abs(j()) * 4); bend(f + '1', p.f[0] + j() + c * .35, 0, (1.35 - i) * p.s); bend(f + '2', p.f[1] + j() + c * .55); bend(f + '3', p.f[2] + j() * .6 + c * .4); });
    for (let i = 0; i < 3; i++) bend('thumb' + (i + 1), p.t[i] + j() * .6 + clench * .2, 0, i ? 0 : -.1);
    model.updateMatrixWorld(true); skeleton.update();
  };
  model.updateMatrixWorld(true);
  const wrist = bones.get('wrist').getWorldPosition(new THREE.Vector3()), axis = wrist.clone().sub(bones.get('arm').getWorldPosition(new THREE.Vector3())).normalize();
  const cuts = new Map(), tmpP = new THREE.Vector3();
  for (const m of Object.values(meshes)) {
    const P = m.geometry.attributes.position, ix = m.geometry.index.array, t = new Float32Array(P.count), used = new Int32Array(P.count).fill(-1), list = [], out = [];
    for (let i = 0; i < P.count; i++) t[i] = tmpP.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).sub(wrist).dot(axis);
    for (let i = 0; i < ix.length; i += 3) if (Math.min(t[ix[i]], t[ix[i + 1]], t[ix[i + 2]]) > CUT) for (let k = 0; k < 3; k++) { const v = ix[i + k]; if (used[v] < 0) { used[v] = list.length; list.push(v); } out.push(used[v]); }
    cuts.set(m.name, { list, out, t });
  }
  // nel modello le dita vanno verso -Y e il dorso verso +X: si portano su +Y (dita) e +Z (dorso), col polso nell'origine
  const back0 = new THREE.Vector3(1, 0, 0).addScaledVector(axis, -axis.x).normalize();
  const O = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(axis, back0), axis, back0).transpose().multiply(new THREE.Matrix4().makeTranslation(-wrist.x, -wrist.y, -wrist.z));
  // luminanza media della pelle del modello (lineare): serve a usarne solo il dettaglio
  const handMean = (() => { try { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src.map.image, 0, 0, 64, 64); const d = g.getImageData(0, 0, 64, 64).data; let s = 0, n = 0; for (let i = 0; i < d.length; i += 4) { s += .3 * (d[i] / 255) ** 2.2 + .59 * (d[i + 1] / 255) ** 2.2 + .11 * (d[i + 2] / 255) ** 2.2; n++; } return s / n; } catch { return .25; } })();

  const v = new THREE.Vector3(), M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  const sample = (mesh, list, matrix) => { const P = new Float32Array(list.length * 3); for (let i = 0; i < list.length; i++) { mesh.getVertexPosition(list[i], v).applyMatrix4(mesh.matrixWorld).applyMatrix4(matrix); v.toArray(P, i * 3); } return P; };

  // polso in `pos`, dita verso `dir`, dorso verso `back`; soft: quanto il taglio dell'avambraccio finisce al buio
  const hand = (lod, pos, dir, back, size, mirror, name, shade, soft = 1) => {
    const jit = Array.from({ length: 17 }, () => (rnd() - .5) * .28), P0 = POSES[name];
    Y.copy(dir).normalize(); Z.copy(back).addScaledVector(Y, -back.dot(Y)); if (Z.lengthSq() < 1e-4) Z.set(Y.z, Y.x, Y.y).addScaledVector(Y, -Z.dot(Y)); Z.normalize(); X.crossVectors(Y, Z);
    const width = size * (.9 + rnd() * .2);
    M.makeBasis(X, Y, Z).scale(v.set(width * (mirror ? -1 : 1), size, width)).setPosition(pos).multiply(O);
    const mesh = meshes[lod], { list, out, t } = cuts.get(lod), uv = mesh.geometry.attributes.uv, n = list.length;
    pose(P0, jit, 0); const P = sample(mesh, list, M);
    pose(P0, jit, name === 'pugno' ? -.4 : .55); const P1 = sample(mesh, list, M);
    const C = new Float32Array(n * 3), U = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const j = list[i]; U.set([uv.getX(j), uv.getY(j)], i * 2);
      const k = shade(v.fromArray(P, i * 3)) * (1 - soft * .9 * (1 - THREE.MathUtils.smoothstep(t[j], CUT, .012)));
      C.set([k, k, k], i * 3);
      for (let c = 0; c < 3; c++) P1[i * 3 + c] -= P[i * 3 + c];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    const ix = out.slice(); if (M.determinant() < 0) for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
    g.setIndex(ix); g.computeVertexNormals();
    g.setAttribute('aP', g.attributes.position.clone());
    g.morphTargetsRelative = true; g.morphAttributes.position = [new THREE.BufferAttribute(P1, 3), new THREE.BufferAttribute(P1.slice(), 3)];
    return g;
  };
  return { hand, rnd, pick, map: src.map, normalMap: src.normalMap, handMean, wave: handWave };
}
