// IL CORO: una massa di sole mani e avambracci. Ogni mano e' il modello a 17 ossa delle mani del muro, messa in una posa sua,
// fissata (CPU) e fusa con le altre in un'unica geometria: tante mani, pochissimi disegni. Versione ferma, per giudicare sagoma e pelle.
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';
import { loadWallHand } from '../../js/world/wall-hands.js';

const FINGERS = ['index', 'middle', 'ring', 'pinky'];
// pose: flessione delle tre falangi per dito, ventaglio, pollice, polso
const POSES = {
  aperta: { f: [.02, .10, .08], s: .20, t: [-.1, .1, .1], w: [-.35, 0] },
  artiglio: { f: [-.15, .95, .70], s: .18, t: [0, .5, .6], w: [-.3, 0] },
  stretta: { f: [.55, 1.05, .80], s: .04, t: [.3, .6, .6], w: [.1, 0] },
  pugno: { f: [1.25, 1.45, 1.0], s: 0, t: [.55, .8, .7], w: [.15, 0] },
  molle: { f: [.22, .40, .26], s: .08, t: [.1, .2, .2], w: [.45, .05] },
  cerca: { f: [.05, .35, .2], s: .14, t: [0, .2, .2], w: [-.5, .2] },
};
const TINTS = [[1.00, .96, .92], [.90, .91, .93], [1.04, .92, .84], [.82, .78, .88], [.94, .97, .90], [.74, .70, .68]];   // bianco sporco, grigio, carne spenta, violaceo

let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (a) => a[Math.floor(rnd() * a.length)];
// sagoma: raggio (x, z) lungo l'altezza. Base che si trascina, vita stretta, sopra piu' largo, cima irregolare.
const PROFILE = [[0, .82, .66], [.18, .60, .50], [.55, .40, .34], [1.0, .44, .36], [1.45, .68, .46], [1.85, .74, .48], [2.15, .52, .38], [2.42, .22, .2]];
const at = (y) => { let i = 0; while (i < PROFILE.length - 2 && PROFILE[i + 1][0] < y) i++; const a = PROFILE[i], b = PROFILE[i + 1], k = THREE.MathUtils.clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
  return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
const sway = (y) => new THREE.Vector3(Math.sin(y * 2.1 + .4) * .13 * Math.min(1, y), y, Math.sin(y * 1.6 + 2) * .07 + (y > 1.2 ? (y - 1.2) * .10 : 0));
const lump = (a, y) => 1 + .20 * Math.sin(a * 3 + y * 4.3) + .14 * Math.sin(a * 5 - y * 7.1 + 1) + (y > 1.5 && Math.cos(a - .3) > .6 ? .16 : 0);   // asimmetria: una spalla in piu'

export async function createCoro({ base = '../../assets/', low = false } = {}) {
  const src = await loadWallHand(base);
  const model = src.scene.clone(true), bones = new Map(), meshes = {}; let first = null;
  src.scene.traverse((o) => { if (o.isSkinnedMesh) first ??= o; });
  model.traverse((o) => { if (o.isBone) bones.set(o.name, o); if (o.isSkinnedMesh) meshes[o.name] = o; });
  const skeleton = new THREE.Skeleton(first.skeleton.bones.map((b) => bones.get(b.name)), first.skeleton.boneInverses);
  for (const m of Object.values(meshes)) m.bind(skeleton, m.bindMatrix);
  const rest = new Map([...bones].map(([n, b]) => [n, b.quaternion.clone()]));
  const e = new THREE.Euler(), q = new THREE.Quaternion();
  const bend = (n, x, y = 0, z = 0) => { e.set(-x, y, z); bones.get(n).quaternion.copy(rest.get(n)).multiply(q.setFromEuler(e)); };
  const pose = (p) => {
    const j = () => (rnd() - .5) * .28;
    bend('wrist', p.w[0] + j(), p.w[1] + j() * .5);
    FINGERS.forEach((f, i) => { bend(f + '1', p.f[0] + j(), 0, (1.35 - i) * p.s); bend(f + '2', p.f[1] + j()); bend(f + '3', p.f[2] + j() * .6); });
    for (let i = 0; i < 3; i++) bend('thumb' + (i + 1), p.t[i] + j() * .6, 0, i ? 0 : -.1);
    model.updateMatrixWorld(true); skeleton.update();
  };
  // l'avambraccio viene tagliato poco sotto il polso: la punta aperta finisce dentro la massa, non sporge mai
  model.updateMatrixWorld(true);
  const wrist = bones.get('wrist').getWorldPosition(new THREE.Vector3()), axis = wrist.clone().sub(bones.get('arm').getWorldPosition(new THREE.Vector3())).normalize();
  const cuts = new Map(), tmpP = new THREE.Vector3();
  for (const m of Object.values(meshes)) {
    const P = m.geometry.attributes.position, ix = m.geometry.index.array, t = new Float32Array(P.count), used = new Int32Array(P.count).fill(-1), list = [], out = [];
    for (let i = 0; i < P.count; i++) t[i] = tmpP.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).sub(wrist).dot(axis);
    for (let i = 0; i < ix.length; i += 3) if (Math.min(t[ix[i]], t[ix[i + 1]], t[ix[i + 2]]) > -.055) for (let k = 0; k < 3; k++) { const v = ix[i + k]; if (used[v] < 0) { used[v] = list.length; list.push(v); } out.push(used[v]); }
    cuts.set(m.name, { list, out, t });
  }
  // fissa la posa: vertici gia' piegati, portati al loro posto nella creatura, con la tinta della loro "persona"
  const v = new THREE.Vector3();
  const bake = (lod, matrix, tint, shade) => {
    const mesh = meshes[lod], { list, out, t } = cuts.get(lod), uv = mesh.geometry.attributes.uv, n = list.length;
    const P = new Float32Array(n * 3), C = new Float32Array(n * 3), U = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const j = list[i];
      mesh.getVertexPosition(j, v).applyMatrix4(mesh.matrixWorld).applyMatrix4(matrix);
      P.set([v.x, v.y, v.z], i * 3); U.set([uv.getX(j), uv.getY(j)], i * 2);
      const k = shade(v) * (.10 + .90 * THREE.MathUtils.smoothstep(t[j], -.055, .012));   // il taglio sparisce nel buio
      C.set([tint[0] * k, tint[1] * k, tint[2] * k], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    const ix = out.slice();
    if (matrix.determinant() < 0) for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];   // mano sinistra: specchiata
    g.setIndex(ix); g.computeVertexNormals(); return g;
  };
  // ombra "cotta": buio tra le mani, in fondo alla massa
  const shade = (p) => { const y = THREE.MathUtils.clamp(p.y, 0, 2.42), c = sway(y), [rx, rz] = at(y), a = Math.atan2((p.z - c.z) / rz, (p.x - c.x) / rx);
    const d = Math.hypot((p.x - c.x) / rx, (p.z - c.z) / rz) / lump(a, y);
    return (.10 + .90 * THREE.MathUtils.smoothstep(d, .52, 1.22)) * (.62 + .38 * THREE.MathUtils.smoothstep(p.y, .0, .7)); };

  const parts = [];
  // mette una mano: polso in `pos`, dita verso `dir`, dorso verso `back`
  const M = new THREE.Matrix4(), W = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  const place = (lod, pos, dir, back, size, mirror, poseName) => {
    pose(POSES[poseName]);
    Y.copy(dir).normalize(); Z.copy(back).addScaledVector(Y, -back.dot(Y)); if (Z.lengthSq() < 1e-4) Z.set(Y.z, Y.x, Y.y).addScaledVector(Y, -Z.dot(Y)); Z.normalize(); X.crossVectors(Y, Z);
    const width = size * (.9 + rnd() * .2);
    M.makeBasis(X, Y, Z).scale(new THREE.Vector3(width * (mirror ? -1 : 1), size, width)).setPosition(pos).multiply(W.makeTranslation(-wrist.x, -wrist.y, -wrist.z));   // `pos` e' il polso
    parts.push(bake(lod, M, pick(TINTS), shade));
  };
  const surface = (y, a, depth) => { const c = sway(y), [rx, rz] = at(y), l = lump(a, y) * depth; return new THREE.Vector3(c.x + Math.cos(a) * rx * l, y, c.z + Math.sin(a) * rz * l); };
  const jitter = (k) => new THREE.Vector3(rnd() - .5, rnd() - .5, rnd() - .5).multiplyScalar(k);
  const wrap = (lod, count, depth, sizes, outShare) => {
    for (let i = 0; i < count; i++) {
      const y = .08 + Math.pow((i + rnd()) / count, .92) * 2.3, a = i * 2.39996 + rnd() * .5;
      const out = surface(y, a, 1).sub(sway(y)).setY(0).normalize(), around = new THREE.Vector3(-out.z, 0, out.x), size = sizes[0] + rnd() * (sizes[1] - sizes[0]);
      const r = rnd(); let dir, back, name;
      if (r < outShare) { dir = out.clone().add(jitter(1.1)).normalize(); back = new THREE.Vector3(0, 1, 0).add(jitter(1.6)); name = pick(['cerca', 'aperta', 'artiglio', 'molle']); }   // emergono
      else { dir = around.clone().multiplyScalar(rnd() < .5 ? 1 : -1).add(new THREE.Vector3(0, (rnd() - .5) * 2.4, 0)).addScaledVector(out, .22).normalize(); back = out.clone().add(jitter(.4)); name = pick(['stretta', 'stretta', 'artiglio', 'molle', 'pugno']); }   // si aggrappano alla massa
      const p = surface(y, a, depth + (rnd() - .5) * .12);
      const front = out.z > .25, mesh_ = typeof lod === 'string' ? lod : front ? lod[0] : lod[1];
      p.y = Math.max(.04, p.y); place(mesh_, p, dir, back, size, rnd() < .5, name);
    }
  };
  wrap('mano-folla', low ? 100 : 150, .52, [1.35, 1.8], 0);        // cuore: riempie, non si vede il vuoto
  wrap(low ? 'mano-folla' : ['mano-lontana', 'mano-folla'], low ? 80 : 110, .80, [1.05, 1.55], .08);     // corpo
  wrap(low ? ['mano-lontana', 'mano-folla'] : ['mano-vicina', 'mano-folla'], low ? 16 : 24, .92, [1.0, 1.45], .5);   // quelle che escono, in dettaglio
  // le mani di sotto: appoggiate a terra, tirano la massa in avanti
  for (let i = 0; i < 15; i++) {
    const a = i / 15 * Math.PI * 2 + rnd() * .3, front = Math.max(0, Math.sin(a)), reach = .78 + front * .42 + rnd() * .14;
    const dir = new THREE.Vector3(Math.cos(a), -.34, Math.sin(a)).normalize(), pos = new THREE.Vector3(Math.cos(a) * reach * .66, .13 + rnd() * .04, Math.sin(a) * reach * .66);
    place(low || Math.sin(a) < .2 ? 'mano-folla' : 'mano-lontana', pos, dir, new THREE.Vector3(0, 1, 0), 1.15 + rnd() * .35, i % 2 === 0, pick(['artiglio', 'artiglio', 'aperta', 'stretta']));
  }

  const geometry = mergeGeometries(parts); parts.forEach((g) => g.dispose());
  const material = new THREE.MeshStandardMaterial({ name: 'coro-pelle', map: src.map, normalMap: src.normalMap, vertexColors: true, roughness: .72, metalness: 0, color: 0xd2ccc6 });
  // pelle fredda e spenta: meno colore, chiazze violacee e scure che non si ripetono da una mano all'altra
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW;
float ch(vec3 p){p=fract(p*.3183+.1)*17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float cn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(ch(i),ch(i+vec3(1,0,0)),f.x),mix(ch(i+vec3(0,1,0)),ch(i+vec3(1,1,0)),f.x),f.y),mix(mix(ch(i+vec3(0,0,1)),ch(i+vec3(1,0,1)),f.x),mix(ch(i+vec3(0,1,1)),ch(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  float g_ = dot(diffuseColor.rgb, vec3(.3, .59, .11)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(g_) * vec3(1.03, 1., .98), .48);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.72, .60, .82), smoothstep(.52, .78, cn(vW * 7.)));
  diffuseColor.rgb *= 1. - .5 * smoothstep(.68, .86, cn(vW * 23. + 4.));`);
  };
  const mesh = new THREE.Mesh(geometry, material); mesh.name = 'il-coro'; mesh.castShadow = mesh.receiveShadow = true;
  const group = new THREE.Group(); group.add(mesh);
  return { group, stats: { triangles: geometry.index.count / 3, draws: 1 } };
}
