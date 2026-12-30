// IL CORPO DI SUOR AGNESE (la Badessa): proporzioni applicate al modello al caricamento, senza toccare il file.
// La forma si cambia sui vertici a riposo, pesando con le ossa: lo scheletro resta uguale e le mosse continuano a funzionare.
// Si regolano dal banco di prova labs/corpo/; qui sotto i valori scelti, in percentuale.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { clamp, smoothstep } = THREE.MathUtils;
export const NEUTRAL = Object.freeze({ seno: 100, vita: 100, fianchi: 100, glutei: 100, spalle: 100, braccia: 100, cosce: 100, polpacci: 100, testa: 100, altezza: 100 });
export const AGNESE_BODY = Object.freeze({ ...NEUTRAL, spalle: 120, cosce: 110 });
export const VALKYRIE_BODY = Object.freeze({ ...NEUTRAL, seno: 110, cosce: 91 });
export const shapeAbbess = (root) => createShaper(root)(AGNESE_BODY);

// i nomi delle ossa: la Badessa, e la Valchiria (labs/valchiria) che ha spallacci e scarselle con ossa loro
export const ABBESS_RIG = { hips: 'bacino', waist: 'ventre', chest: 'petto', head: 'testa', sh: 'spalla', el: 'gomito', wr: 'polso', hip: 'anca', knee: 'ginocchio', foot: 'piede', sides: ['D', 'S'], cloth: 'telo', pad: null, only: null };
// il Boia (js/world/boia): stesse ossa della Valchiria, corpo e stoffe, stazza piu' grossa (size allarga le zone toccate)
export const BOIA_RIG = { hips: 'hips', waist: 'spine', chest: 'chest', head: 'head', sh: 'uarm', el: 'farm', wr: 'hand', hip: 'thigh', knee: 'shin', foot: 'foot', sides: ['R', 'L'], cloth: 'nessuna', pad: null, only: ['corpo', 'stoffe'], size: 1.4 };
export const VALKYRIE_RIG = { hips: 'hips', waist: 'spine', chest: 'chest', head: 'head', sh: 'uarm', el: 'farm', wr: 'hand', hip: 'thigh', knee: 'shin', foot: 'foot', sides: ['R', 'L'], cloth: 'tasset|falda', pad: 'pauldron', only: ['corpo'] };   // le mani hanno uno scheletro loro: non si toccano

// prepara il modello (una volta) e ritorna la funzione che gli applica le proporzioni
export function createShaper(root, rig = ABBESS_RIG) {
  const shapes = [];
  root.updateMatrixWorld(true);
  const { hips, waist, chest, sides: [R, L], size: S = 1 } = rig, head = root.getObjectByName(rig.head), P = {};
  // le ossa a riposo, nello stesso spazio dei vertici (anche se il personaggio e' gia' in posa)
  const skin = (m) => m.isSkinnedMesh && (!rig.only || rig.only.includes(m.name));
  root.traverse((mesh) => { if (skin(mesh)) mesh.skeleton.bones.forEach((b, i) => { P[b.name] ??= V().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert()); }); });
  const both = (...n) => n.flatMap((x) => [rig[x] + R, rig[x] + L]).join('|'), re = (s) => new RegExp('^(' + s + ')');
  root.traverse((mesh) => {
    if (!skin(mesh)) return;
    const g = mesh.geometry, a = g.attributes.position, n = a.count, base = new Float32Array(n * 3), v = V();
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(a, i).applyMatrix4(mesh.bindMatrix); base.set([v.x, v.y, v.z], i * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3));
    const normals = g.attributes.normal ? Float32Array.from({ length: n * 3 }, (_, i) => g.attributes.normal.getComponent(Math.floor(i / 3), i % 3)) : null;
    if (normals) g.setAttribute('normal', new THREE.BufferAttribute(normals.slice(), 3));   // in virgola mobile: se sono compresse (Valchiria) ricalcolarle le rovina
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, names = mesh.skeleton.bones.map((b) => b.name);
    // quanto il vertice segue un gruppo di ossa
    const weight = (re) => { const on = names.map((x) => re.test(x)), w = new Float32Array(n); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) if (on[si.getComponent(i, k)]) w[i] += sw.getComponent(i, k); return w; };
    const only = (...n) => weight(new RegExp('^(' + n.join('|') + ')$')), pads = rig.pad ? '|' + rig.pad : '';
    const W = { busto: weight(re([hips, waist, chest, rig.cloth].join('|'))), petto: only(waist, chest), arm: weight(re(both('sh', 'el', 'wr'))), spalle: weight(re(both('sh') + '|' + chest + pads)),
      upD: only(rig.sh + R), foreD: only(rig.el + R, rig.wr + R), upS: only(rig.sh + L), foreS: only(rig.el + L, rig.wr + L),
      thighD: only(rig.hip + R), calfD: only(rig.knee + R, rig.foot + R), thighS: only(rig.hip + L), calfS: only(rig.knee + L, rig.foot + L), hips: weight(re([hips, rig.hip, rig.cloth, waist].join('|'))) };
    // il punto piu' avanti del petto e piu' indietro del bacino: li' stanno i centri di seno e glutei
    let front = -1, back = 1, bustY = P[chest].y + .07;
    for (let i = 0; i < n; i++) { const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2], ax = Math.abs(x);
      if (ax > .04 * S && ax < .11 * S && y > P[chest].y - .02 && y < P[chest].y + .15 * S && W.petto[i] > .6 && z > front) { front = z; bustY = y; }
      if (ax > .03 * S && ax < .13 * S && y > P[hips].y - .14 * S && y < P[hips].y + .02 && W.hips[i] > .5 && z < back) back = z; }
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
    const band = (y, h, amount, w) => { if (!amount || w <= 0) return; const t = Math.exp(-(((v.y - y) / h) ** 2)); v.x += v.x * amount * t * w; v.z += (v.z - P[hips].z) * amount * t * w; };
    for (let i = 0; i < out.count; i++) {
      v.fromArray(base, i * 3); const x0 = v.x, y0 = v.y, z0 = v.z;
      const torso = clamp(W.busto[i], 0, 1) * (1 - clamp(W.arm[i] * 1.5, 0, 1));
      if (v.z > front - .11 * S) for (const s of [-1, 1]) ball(s * .068 * S, bustY, front - .075 * S, .12 * S, k.seno, torso);
      band(P[waist].y + .03 * S, .085 * S, k.vita, torso);
      band(P[hips].y - .06 * S, .11 * S, k.fianchi * .8, clamp(W.hips[i], 0, 1) * (1 - clamp(W.arm[i] * 1.5, 0, 1)));
      if (v.z < back + .12 * S) for (const s of [-1, 1]) ball(s * .075 * S, P[hips].y - .07 * S, back + .085 * S, .13 * S, k.glutei * .9, clamp(W.hips[i] + W.thighD[i] + W.thighS[i], 0, 1));
      for (const [side, s] of [[R, 'D'], [L, 'S']]) {
        const sh = P[rig.sh + side]; ball(sh.x, sh.y + .02 * S, sh.z, .15 * S, k.spalle, clamp(W.spalle[i], 0, 1));
        tube(sh, P[rig.el + side], k.braccia, W['up' + s][i]); tube(P[rig.el + side], P[rig.wr + side], k.braccia * .85, W['fore' + s][i]);
        tube(P[rig.hip + side], P[rig.knee + side], k.cosce, W['thigh' + s][i]); tube(P[rig.knee + side], P[rig.foot + side], k.polpacci, W['calf' + s][i]);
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
