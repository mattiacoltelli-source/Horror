// Le mani di suor Agnese: lo stesso modello delle mani del muro (17 ossa, pelle vera), montato dal polsino in giu' al posto di avambracci e dita del vecchio modello.
// Si fa una volta sola sul modello condiviso, prima delle copie. Se il modello delle mani non arriva restano quelle di prima.
import * as THREE from 'three';
import { loadWallHand, handWave } from './wall-hands.js';

const V3 = THREE.Vector3, FINGERS = ['index', 'middle', 'ring', 'pinky'], { lerp } = THREE.MathUtils;
// dal centro del polsino al polso, e verso del dorso, nella posa di riferimento del modello
const SIDES = [
  { id: 'L', cuff: [-.337, 1.070, .072], wrist: [-.364, .903, .143], back: [-.62, 0, .78], mirror: 1, sleeve: [-.40, -.18] },
  { id: 'R', cuff: [.133, 1.092, .083], wrist: [.172, .934, .163], back: [.62, 0, .78], mirror: -1, sleeve: [-.06, .18] },
];
const SCALE = 1.10, JOINT = new V3(.0391, .0558, .0092), UPARM = new V3(.0151, .0887, 0).normalize();   // nel modello della mano: polso e verso dell'avambraccio (il dorso guarda +x)

// toglie dal vecchio modello mani, dita e avambracci (il pezzo di braccio che scende sotto il polsino): restano maniche e polsini
function bare(mesh) {
  const g = mesh.geometry, P = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight, ix = g.index, names = mesh.skeleton.bones.map((b) => b.name.replaceAll('.', ''));
  const kind = new Uint8Array(P.count); for (let v = 0; v < P.count; v++) { let k = 0; for (let i = 1; i < 4; i++) if (W.getComponent(v, i) > W.getComponent(v, k)) k = i; const n = names[J.getComponent(v, k)]; kind[v] = /^(hand|finger)/.test(n) ? 1 : n === 'armL' ? 2 : n === 'armR' ? 3 : 0; }
  // l'avambraccio e' un pezzo a se': si segue da un vertice all'altro partendo dal piu' basso
  const ids = new Map(), at = new Int32Array(P.count).fill(-1), up = [], find = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let v = 0; v < P.count; v++) if (kind[v] > 1) { const k = `${Math.round(P.getX(v) * 1e5)},${Math.round(P.getY(v) * 1e5)},${Math.round(P.getZ(v) * 1e5)}`; if (!ids.has(k)) { ids.set(k, up.length); up.push(up.length); } at[v] = ids.get(k); }
  for (let i = 0; i < ix.count; i += 3) { const a = at[ix.getX(i)], b = at[ix.getX(i + 1)], c = at[ix.getX(i + 2)]; if (a >= 0 && b >= 0) up[find(b)] = find(a); if (a >= 0 && c >= 0) up[find(c)] = find(a); }
  const arm = [2, 3].map((k) => { let low = -1; for (let v = 0; v < P.count; v++) if (kind[v] === k && (low < 0 || P.getY(v) < P.getY(low))) low = v; return low < 0 ? -1 : find(at[low]); });
  const gone = (v) => kind[v] === 1 || (kind[v] > 1 && find(at[v]) === arm[kind[v] - 2]), keep = []; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2); if (!(gone(a) || gone(b) || gone(c))) keep.push(a, b, c); }
  g.setIndex(keep);
}

// le maniche sono pezzi a se', ma nel modello seguono il busto: qui passano all'osso del braccio, cosi' quando lo alza la stoffa va con lui
function sleeves(mesh) {
  const g = mesh.geometry, P = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight, ix = g.index, names = mesh.skeleton.bones.map((b) => b.name.replaceAll('.', '')), body = names.indexOf('body');
  const ids = new Map(), at = new Int32Array(P.count), up = [], find = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let v = 0; v < P.count; v++) { const k = `${Math.round(P.getX(v) * 1e5)},${Math.round(P.getY(v) * 1e5)},${Math.round(P.getZ(v) * 1e5)}`; if (!ids.has(k)) { ids.set(k, up.length); up.push(up.length); } at[v] = ids.get(k); }
  for (let i = 0; i < ix.count; i += 3) { const a = find(at[ix.getX(i)]); up[find(at[ix.getX(i + 1)])] = a; up[find(at[ix.getX(i + 2)])] = a; }
  const box = new Map(); for (let v = 0; v < P.count; v++) { const k = find(at[v]); if (!box.has(k)) box.set(k, new THREE.Box3()); box.get(k).expandByPoint(new V3().fromBufferAttribute(P, v)); }
  let moved = 0;
  for (const s of SIDES) { const arm = names.indexOf('arm' + s.id), own = new Set(); for (const [k, b] of box) if (b.min.y > 1.02 && b.max.y < 1.42 && b.min.x > s.sleeve[0] && b.max.x < s.sleeve[1] && b.max.y - b.min.y > .2) own.add(k);
    for (let v = 0; v < P.count; v++) if (own.has(find(at[v])) && J.getX(v) === body) { J.setXYZW(v, arm, 0, 0, 0); W.setXYZW(v, 1, 0, 0, 0); moved++; } }
  J.needsUpdate = W.needsUpdate = true; return moved;
}

export async function mountHands(scene) {
  let body = null; scene.traverse((o) => { if (o.isSkinnedMesh) body ??= o; }); if (!body) return;
  const src = await loadWallHand(), low = globalThis.__quality === 'low';
  const material = new THREE.MeshStandardMaterial({ name: 'Agnese_mani', map: src.map, normalMap: src.normalMap, roughness: .72, color: new THREE.Color(.285, .315, .295) }); material.normalScale.set(1.15, 1.15);
  const bones = body.skeleton.bones, M = new THREE.Matrix4(), S = new THREE.Matrix4(), O = new THREE.Matrix4(), shapes = new Map();
  // l'avambraccio finisce dentro il polsino: quello che andrebbe oltre il gomito non serve
  const cut = (g, reach) => { if (shapes.has(g)) return shapes.get(g); const o = new THREE.BufferGeometry(), P = g.attributes.position, ix = g.index, keep = []; for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (t.every((v) => (P.getX(v) - JOINT.x) * UPARM.x + (P.getY(v) - JOINT.y) * UPARM.y < reach)) keep.push(...t); } o.setIndex(keep); shapes.set(g, o); return o; };
  const ready = SIDES.map((s) => {
    const i = bones.findIndex((b) => b.name.replaceAll('.', '') === 'hand' + s.id); if (i < 0) throw new Error('hand bone ' + s.id);
    const wrist = new V3(...s.wrist), down = wrist.clone().sub(new V3(...s.cuff)), reach = down.length(), y = down.normalize(), z = new V3(...s.back); z.addScaledVector(y, -z.dot(y)).normalize(); const x = new V3().crossVectors(y, z).multiplyScalar(s.mirror);
    const f = UPARM.clone().negate(), b = new V3(1, 0, 0).addScaledVector(f, -f.x).normalize(); O.makeBasis(new V3().crossVectors(f, b), f, b).transpose().multiply(S.makeTranslation(-JOINT.x, -JOINT.y, -JOINT.z));
    M.makeBasis(x, y, z).setPosition(wrist).multiply(S.makeScale(SCALE, SCALE, SCALE)).premultiply(body.skeleton.boneInverses[i]);
    const hand = new THREE.Group(), model = src.scene.clone(true), skins = [], named = new Map(); hand.name = 'mano' + s.id; M.decompose(hand.position, hand.quaternion, hand.scale); O.decompose(model.position, model.quaternion, model.scale); hand.add(model); hand.userData.elbow = reach / SCALE;   // distanza polso-gomito (centro del polsino), nelle misure della mano
    model.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); if (o.isBone) named.set(o.name, o); });
    let first = null; src.scene.traverse((o) => { if (o.isSkinnedMesh) first ??= o; }); const skeleton = new THREE.Skeleton(first.skeleton.bones.map((b) => named.get(b.name)), first.skeleton.boneInverses);
    for (const m of skins) {
      if (m.name === 'mano-folla' || (low && m.name === 'mano-vicina')) { m.removeFromParent(); continue; }
      m.geometry = cut(m.geometry, reach / SCALE); m.material = material; m.bind(skeleton, m.bindMatrix); m.visible = m.name === 'mano-lontana'; m.frustumCulled = false;
    }
    return [bones[i], hand];
  });
  for (const [bone, hand] of ready) bone.add(hand); bare(body); sleeves(body);
}

// posa e vita: a riposo pendono morbide, piu' chiuse verso il mignolo; quando lei viene verso di te le dita si tendono ad artiglio
const REST = { wrist: [.10, .04], index: [.10, .26, .16], middle: [.16, .34, .20], ring: [.22, .42, .24], pinky: [.26, .46, .26], thumb: [.10, .20, .24], fan: .05, close: .30 };
const CLAW = { wrist: [-.38, .02], index: [-.22, 1.02, .70], middle: [-.16, 1.10, .74], ring: [-.12, 1.10, .74], pinky: [-.12, 1.02, .70], thumb: [-.04, .50, .66], fan: .19, close: .05 };
// mani che vanno alla gola: prima aperte e tese, poi si stringono
const GRAB = { wrist: [-.30, 0], index: [-.10, .46, .34], middle: [-.04, .52, .38], ring: [.0, .54, .38], pinky: [.0, .50, .36], thumb: [.0, .22, .26], fan: .15, close: -.10 };
const GRIP = { wrist: [-.16, 0], index: [.34, .80, .52], middle: [.40, .86, .56], ring: [.44, .88, .56], pinky: [.46, .84, .54], thumb: [.24, .46, .44], fan: .09, close: .12 };
const mixPose = (out, a, b, k) => { for (const n in a) { if (typeof a[n] === 'number') out[n] = lerp(a[n], b[n], k); else for (let i = 0; i < a[n].length; i++) out[n][i] = lerp(a[n][i], b[n][i], k); } return out; };
export function createHandLife(root) {
  const hands = []; root.traverse((o) => { if (o.name !== 'manoL' && o.name !== 'manoR') return; const B = {}, near = [], far = []; o.traverse((c) => { if (c.isBone) B[c.name] = c; else if (c.isSkinnedMesh) (c.name === 'mano-vicina' ? near : far).push(c); }); const rest = {}; for (const k in B) rest[k] = B[k].quaternion.clone(); hands.push({ B, rest, near, far, ph: hands.length * 2.7 + .4 }); });
  const e = new THREE.Euler(), q = new THREE.Quaternion(), state = { tension: 0, hands: hands.length }, pose = JSON.parse(JSON.stringify(REST));
  const bend = (h, name, x, y, z) => { e.set(-x, y, z); h.B[name].quaternion.copy(h.rest[name]).multiply(q.setFromEuler(e)); };
  return { state, reset() { state.tension = 0; },
    update(dt, t, mode, distance, reduced, reach = 0, grip = 0) {
      const goal = mode === 'scare' || mode === 'rush' ? 1 : mode === 'approach' ? .7 : THREE.MathUtils.clamp((3.4 - distance) / 2.2, 0, 1) * .45; state.tension += (goal - state.tension) * (1 - Math.exp(-dt * (mode === 'scare' ? 5 : 1.6)));
      const k = state.tension, m = reduced ? .25 : 1, close = distance < 3.2;
      mixPose(pose, REST, CLAW, k); if (reach > 0) { mixPose(pose, pose, GRAB, reach); mixPose(pose, pose, GRIP, grip * reach); }
      for (const h of hands) {
        if (h.near.length) for (const [list, on] of [[h.near, close], [h.far, !close]]) for (const o of list) o.visible = on;
        const w = (n) => handWave(t, h.ph + n * 1.9, 1.05, n * .62) * m, tr = k * Math.sin(t * 21 + h.ph) * .008 * m;
        bend(h, 'wrist', pose.wrist[0] + w(5) * .05 + tr, pose.wrist[1] + w(7) * .03, 0);
        FINGERS.forEach((f, i) => { const a = pose[f], s = w(4 - i) * (.10 + .06 * k), open = (1.35 - i) * pose.fan; bend(h, f + '1', a[0] + s * .5 + tr * i, 0, open); bend(h, f + '2', a[1] + s, 0, 0); bend(h, f + '3', a[2] + s * .6, 0, 0); });
        for (let j = 0; j < 3; j++) bend(h, 'thumb' + (j + 1), pose.thumb[j] + w(8) * .05, 0, j ? 0 : -pose.close);
      }
    } };
}

// Braccia tese verso la gola di chi guarda: spalla -> gomito -> polso (due ossa), gomiti un po' larghi e bassi, palmi uno verso l'altro.
// L'osso del modello sta al polso: l'avambraccio gira pero' attorno al centro del polsino, quindi l'osso si sposta insieme.
// Si applica sopra la posa del momento (k 0..1), nessuna allocazione per frame. Tutto nel mondo, quindi vale anche se lei e' inclinata o scalata.
export function createArmReach(root, bone) {
  const sides = ['L', 'R'].map((id, i) => ({ arm: bone('arm.' + id), fore: bone('hand.' + id), hand: root.getObjectByName('mano' + id), out: i ? 1 : -1 })).filter((s) => s.arm && s.fore && s.hand);
  const S = new V3(), E = new V3(), W = new V3(), goal = new V3(), dir = new V3(), pole = new V3(), from = new V3(), back = new V3(), want = new V3(), right = new V3(), up = new V3(0, 1, 0), fwd = new V3();
  const swing = new THREE.Quaternion(), twist = new THREE.Quaternion(), world = new THREE.Quaternion(), parent = new THREE.Quaternion(), none = new THREE.Quaternion();
  // ruota un osso di "delta" (nel mondo), pesato
  const turn = (b, delta, k) => { swing.copy(none).slerp(delta, k); b.getWorldQuaternion(world); b.parent.getWorldQuaternion(parent); b.quaternion.copy(parent.invert().multiply(swing.multiply(world))); b.updateWorldMatrix(false, true); };
  const delta = new THREE.Quaternion(), elbow = (s, out) => s.hand.localToWorld(out.set(0, -s.hand.userData.elbow, 0));
  return (eye, container, k, grip, t, reduced) => {
    if (!(k > 0) || !sides.length) return;
    root.updateWorldMatrix(true, true); container.getWorldPosition(W); fwd.set(eye.x - W.x, 0, eye.z - W.z); if (fwd.lengthSq() < 1e-6) return; fwd.normalize(); right.crossVectors(up, fwd);   // +x di lei
    for (const s of sides) {
      s.arm.getWorldPosition(S); s.hand.getWorldPosition(W); elbow(s, E);
      const a = S.distanceTo(E), b = E.distanceTo(W), shake = reduced ? 0 : Math.sin(t * 17 + s.out) * .006;
      goal.copy(eye).addScaledVector(fwd, -.26).addScaledVector(right, s.out * lerp(.15, .095, grip)); goal.y += lerp(-.20, -.02, grip) + shake + s.out * .018;
      dir.subVectors(goal, S); const reach = Math.min(dir.length(), (a + b) * (s.out > 0 ? .985 : .955)); dir.normalize();
      const c = THREE.MathUtils.clamp((a * a + reach * reach - b * b) / (2 * a * reach), -1, 1), h = Math.sqrt(1 - c * c);
      pole.copy(right).multiplyScalar(s.out * .7).addScaledVector(up, -.7); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      from.subVectors(E, S).normalize(); want.copy(dir).multiplyScalar(c).addScaledVector(pole, h).normalize(); turn(s.arm, delta.setFromUnitVectors(from, want), k);
      // avambraccio: prima la direzione, poi il dorso in fuori e in alto
      elbow(s, E); goal.copy(S).addScaledVector(dir, reach); want.subVectors(goal, E).normalize();
      s.hand.getWorldQuaternion(world); from.set(0, 1, 0).applyQuaternion(world); back.set(0, 0, 1).applyQuaternion(world); delta.setFromUnitVectors(from, want); back.applyQuaternion(delta);
      pole.copy(right).multiplyScalar(s.out * .8).addScaledVector(up, .6); pole.addScaledVector(want, -pole.dot(want)).normalize(); back.addScaledVector(want, -back.dot(want)).normalize();
      const angle = Math.atan2(from.crossVectors(back, pole).dot(want), back.dot(pole)); twist.setFromAxisAngle(want, angle); delta.premultiply(twist); 
      s.fore.getWorldPosition(W).sub(E).applyQuaternion(swing.copy(none).slerp(delta, k)).add(E); turn(s.fore, delta, k); s.fore.position.copy(s.fore.parent.worldToLocal(W)); s.fore.updateWorldMatrix(false, true);
    }
  };
}
