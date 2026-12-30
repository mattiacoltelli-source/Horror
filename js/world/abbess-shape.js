// IL CORPO DI SUOR AGNESE (la Badessa): proporzioni applicate al modello al caricamento, senza toccare il file.
// La forma si cambia sui vertici a riposo, pesando con le ossa: lo scheletro resta uguale e le mosse continuano a funzionare.
// Si regolano dal banco di prova labs/corpo/; qui sotto i valori scelti, in percentuale.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { clamp, smoothstep } = THREE.MathUtils;
export const NEUTRAL = Object.freeze({ seno: 100, vita: 100, fianchi: 100, glutei: 100, spalle: 100, braccia: 100, cosce: 100, polpacci: 100, testa: 100, altezza: 100 });
export const AGNESE_BODY = Object.freeze({ ...NEUTRAL, spalle: 120, cosce: 110 });
export const shapeAbbess = (root) => createShaper(root)(AGNESE_BODY);

// prepara il modello (una volta) e ritorna la funzione che gli applica le proporzioni
export function createShaper(root) {
  const shapes = [];
  root.updateMatrixWorld(true);
  const bone = {}; root.traverse((o) => { if (o.name) bone[o.name] = o; });
  const at = (n) => root.worldToLocal(bone[n].getWorldPosition(V()));
  const P = Object.fromEntries(['bacino', 'ventre', 'petto', 'spallaD', 'gomitoD', 'polsoD', 'spallaS', 'gomitoS', 'polsoS', 'ancaD', 'ginocchioD', 'piedeD', 'ancaS', 'ginocchioS', 'piedeS'].map((n) => [n, at(n)]));
  const head = bone.testa;
  root.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    const g = mesh.geometry, a = g.attributes.position, n = a.count, base = new Float32Array(n * 3), v = V();
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(a, i).applyMatrix4(mesh.bindMatrix); base.set([v.x, v.y, v.z], i * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3));
    const normals = g.attributes.normal ? Float32Array.from({ length: n * 3 }, (_, i) => g.attributes.normal.getComponent(Math.floor(i / 3), i % 3)) : null;
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, names = mesh.skeleton.bones.map((b) => b.name);
    // quanto il vertice segue un gruppo di ossa
    const weight = (re) => { const on = names.map((x) => re.test(x)), w = new Float32Array(n); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) if (on[si.getComponent(i, k)]) w[i] += sw.getComponent(i, k); return w; };
    const W = { busto: weight(/^(bacino|ventre|petto|telo)/), petto: weight(/^(ventre|petto)$/), arm: weight(/^(spalla|gomito|polso)/), spalle: weight(/^(spalla|petto)/),
      upD: weight(/^spallaD$/), foreD: weight(/^(gomitoD|polsoD)$/), upS: weight(/^spallaS$/), foreS: weight(/^(gomitoS|polsoS)$/),
      thighD: weight(/^ancaD$/), calfD: weight(/^(ginocchioD|piedeD)$/), thighS: weight(/^ancaS$/), calfS: weight(/^(ginocchioS|piedeS)$/), hips: weight(/^(bacino|anca|telo|ventre)/) };
    // il punto piu' avanti del petto e piu' indietro del bacino: li' stanno i centri di seno e glutei
    let front = -1, back = 1, bustY = P.petto.y + .07;
    for (let i = 0; i < n; i++) { const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2], ax = Math.abs(x);
      if (ax > .04 && ax < .11 && y > P.petto.y - .02 && y < P.petto.y + .15 && W.petto[i] > .6 && z > front) { front = z; bustY = y; }
      if (ax > .03 && ax < .13 && y > P.bacino.y - .14 && y < P.bacino.y + .02 && W.hips[i] > .5 && z < back) back = z; }
    shapes.push({ g, base, normals, W, P, inverse: mesh.bindMatrixInverse.clone(), front, back, bustY });
  });
  return (val) => {
  const k = Object.fromEntries(Object.entries({ ...NEUTRAL, ...val }).map(([n, x]) => [n, x / 100 - 1]));
  const v = V(), c = V(), ab = V(), q = V();
  for (const { g, base, normals, W, P, inverse, front, back, bustY } of shapes) {
    const out = g.attributes.position, still = [];
    // gonfia o stringe attorno a un punto, con una sfumatura
    const ball = (x, y, z, r, amount, w) => { if (!amount || w <= 0) return; c.set(x, y, z); const t = 1 - smoothstep(v.distanceTo(c), r * .35, r); if (t > 0) v.addScaledVector(q.subVectors(v, c), amount * t * w); };
    // ingrossa attorno a un osso
    const tube = (A, B, amount, w) => { if (!amount || w <= 0) return; ab.subVectors(B, A); const t = clamp(q.subVectors(v, A).dot(ab) / ab.lengthSq(), 0, 1); c.copy(A).addScaledVector(ab, t);
      v.addScaledVector(q.subVectors(v, c), amount * w * (1 - .35 * (smoothstep(.12 - t, 0, .12) + smoothstep(t - .88, 0, .12)))); };
    // cintura: allarga in orizzontale a una certa altezza
    const band = (y, h, amount, w) => { if (!amount || w <= 0) return; const t = Math.exp(-(((v.y - y) / h) ** 2)); v.x += v.x * amount * t * w; v.z += (v.z - P.bacino.z) * amount * t * w; };
    for (let i = 0; i < out.count; i++) {
      v.fromArray(base, i * 3); const x0 = v.x, y0 = v.y, z0 = v.z;
      const torso = clamp(W.busto[i], 0, 1) * (1 - clamp(W.arm[i] * 1.5, 0, 1));
      if (v.z > front - .11) for (const s of [-1, 1]) ball(s * .068, bustY, front - .075, .12, k.seno, torso);
      band(P.ventre.y + .03, .085, k.vita, torso);
      band(P.bacino.y - .06, .11, k.fianchi * .8, clamp(W.hips[i], 0, 1) * (1 - clamp(W.arm[i] * 1.5, 0, 1)));
      if (v.z < back + .12) for (const s of [-1, 1]) ball(s * .075, P.bacino.y - .07, back + .085, .13, k.glutei * .9, clamp(W.hips[i] + W.thighD[i] + W.thighS[i], 0, 1));
      for (const s of ['D', 'S']) {
        const sh = P['spalla' + s]; ball(sh.x, sh.y + .02, sh.z, .15, k.spalle, clamp(W.spalle[i], 0, 1));
        tube(sh, P['gomito' + s], k.braccia, W['up' + s][i]); tube(P['gomito' + s], P['polso' + s], k.braccia * .85, W['fore' + s][i]);
        tube(P['anca' + s], P['ginocchio' + s], k.cosce, W['thigh' + s][i]); tube(P['ginocchio' + s], P['piede' + s], k.polpacci, W['calf' + s][i]);
      }
      if (Math.abs(v.x - x0) + Math.abs(v.y - y0) + Math.abs(v.z - z0) < 1e-5) still.push(i);
      v.applyMatrix4(inverse); out.setXYZ(i, v.x, v.y, v.z);
    }
    out.needsUpdate = true; g.computeVertexNormals();
    if (normals) for (const i of still) g.attributes.normal.setXYZ(i, normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]);   // dove non cambia restano le luci originali
  }
  head.scale.setScalar(1 + k.testa); root.scale.setScalar(1 + k.altezza);
};
}
