// DIETRO LA MASCHERA DELLA BADESSA: nessun volto, niente occhi. Solo buio, e mani che si aggrappano alla maschera dall'interno,
// la strappano, escono e ti tirano dentro. Lo guida eclisse-duello.js (terzo taglio): start() -> update(t). Tutto e' agganciato all'osso della testa, z verso chi guarda.
// Le braccia (mask_arm.glb, tools/mask-arms) sono intere: mano, polso, avambraccio con tendini e vene, gomito e braccio. Il gomito si piega da solo (due ossa),
// e quando la mano gira e' l'avambraccio a torcersi, come in un braccio vero.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';
import { loadWallHand } from './wall-hands.js';

export const TIMES = { breath: .6, first: 1.5, second: 1.95, pull: 2.7, tear: 3.4, reach: 3.5, grab: 4.3, black: 5.05, end: 5.5 };
const { clamp, lerp, smoothstep: ss } = THREE.MathUtils, V3 = THREE.Vector3;
const FINGERS = ['index', 'middle', 'ring', 'pinky'], C0 = new V3(0, .112, -.004), R0 = new V3(.086, .128, .112), PALM = .092;
// f: flessione delle tre falangi; s: ventaglio; t: pollice; w: polso [flessione, lato] (negativo = piegato all'indietro, il palmo guarda avanti)
const POSE = {
  dentro:  { f: [.10, .15, .10], s: .02, t: [.5, .5, .4], w: [0, 0] },
  presa:   { f: [1.02, .98, .50], s: .10, t: [.5, .6, .5], w: [.05, 0] },
  aperta:  { f: [-.12, .34, .26], s: .20, t: [-.15, .2, .2], w: [-.35, 0] },
  artiglio:{ f: [.30, .72, .50], s: .17, t: [.1, .4, .4], w: [-.10, 0] },
  copre:   { f: [.42, .62, .45], s: .20, t: [.1, .4, .4], w: [-.62, 0] },
};
// x,y: dove arriva il polso sullo schermo (mezze larghezze / altezze), d: metri davanti agli occhi, at: ritardo; le prime due sono quelle che aprono la maschera
const HANDS = [
  { side: -1, size: .98, x: -.80, y: .10, d: .46, at: 0, pose: 'artiglio' },
  { side: 1, size: .94, x: .82, y: -.06, d: .43, at: .10, pose: 'artiglio' },
  { side: 1, size: .90, x: .30, y: .62, d: .52, at: .18, pose: 'artiglio' },
  { side: -1, size: 1.0, x: -.36, y: -.56, d: .50, at: .24, pose: 'artiglio' },
  { side: 1, size: .88, x: .62, y: -.70, d: .58, at: .34, pose: 'aperta' },
  { side: -1, size: 1.06, x: .04, y: -.34, d: .40, at: .52, pose: 'copre' },
];
const NOISE = `float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n2(p);p=p*2.03+7.1;a*=.5;}return v;}`;

export function createMaskHands({ camera, reduced = false }) {
  const G = new THREE.Group(); G.name = 'dietro-la-maschera'; G.visible = false;
  const U = { uT: { value: 0 }, uSmoke: { value: 0 }, uFull: { value: 0 } };
  // il buio: un velo nero teso dentro il cappuccio, subito dietro il bordo, che copre la testa del modello. uFull: quando ci sei dentro riempie lo schermo
  const PROFILE = [[-.03, .02], [0, .046], [.02, .061], [.04, .060], [.08, .056], [.12, .066], [.14, .078], [.16, .087], [.18, .106], [.20, .109], [.216, .106], [.23, .08]];   // y -> z, misurati sul modello
  const depthAt = (y) => { let i = 1; while (i < PROFILE.length - 1 && PROFILE[i][0] < y) i++; const [a, b] = [PROFILE[i - 1], PROFILE[i]]; return lerp(a[1], b[1], clamp((y - a[0]) / (b[0] - a[0]), 0, 1)); };
  const veil = new THREE.PlaneGeometry(.152, .26, 10, 26).translate(0, .10, 0), vp = veil.attributes.position;
  for (let i = 0; i < vp.count; i++) { const y = vp.getY(i), x = vp.getX(i) * lerp(1, .5, ss(y, .165, .225)); vp.setX(i, x); vp.setZ(i, depthAt(y) - .012 * (x / .07) ** 2); }   // in alto si stringe col cappuccio
  const well = new THREE.Mesh(veil, new THREE.ShaderMaterial({ uniforms: U, fog: false, toneMapped: false, side: THREE.DoubleSide, transparent: true, depthWrite: true,
    vertexShader: 'uniform float uFull; void main(){ gl_Position = uFull > .5 ? vec4(uv * 2. - 1., 0., 1.) : projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'void main(){ gl_FragColor = vec4(0., 0., 0., 1.); }' }));
  well.frustumCulled = false; G.add(well);
  // il fumo nero che ne esce: si allarga davanti a lei e sotto le mani
  const smoke = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, fog: false, toneMapped: false,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); float s = length(modelMatrix[0].xyz); gl_Position = projectionMatrix * (c + vec4(position.xy * s, .06, 0.)); }',
    fragmentShader: `uniform float uT, uSmoke; varying vec2 vP; ${NOISE}
      void main(){ float r = length(vP), a = atan(vP.y, vP.x); vec2 f = vec2(cos(a), sin(a)) * 1.7;
        float n = fbm(f + vec2(r * 2.6 - uT * .9, uT * .12)), m = fbm(vP * 4.2 + vec2(-uT * .2, -uT * .55));
        float k = smoothstep(1., .12, r + (n - .5) * .75) * smoothstep(.22, .55, n * .55 + m * .5 + (1. - r) * .3);
        gl_FragColor = vec4(vec3(0.), k * uSmoke); }` }));
  smoke.position.set(0, .075, .09); smoke.scale.setScalar(.2); smoke.frustumCulled = false; smoke.renderOrder = 8; G.add(smoke);

  const roots = [well, smoke], hands = [], q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler(), M = new THREE.Matrix4(), B3 = new THREE.Matrix4();
  const X = new V3(), Y = new V3(), Z = new V3(), W = new V3(), T = new V3(), B = new V3(), E0 = new V3(), P = new V3(), Q = new V3(), SH = new V3(), EL = new V3(), PO = new V3(), D = new V3(), eye = new V3(), right = new V3(), up = new V3(), fwd = new V3(), YAX = new V3(0, 1, 0);
  let L1 = .28, L2 = .28, pa = 1, pc = 0;   // braccio, avambraccio, e da che parte sta la punta del gomito (assi X e Z dell'osso)
  const build = async () => {
    const tl = new THREE.TextureLoader(), [src, gltf, map, normalMap] = await Promise.all([loadWallHand('assets/'), new GLTFLoader().loadAsync('assets/models/mask_arm.glb'), tl.loadAsync('assets/tex/mask_arm_c.webp'), tl.loadAsync('assets/tex/mask_arm_n.webp')]);
    map.colorSpace = THREE.SRGBColorSpace; map.flipY = normalMap.flipY = false; map.anisotropy = 4; map.wrapT = normalMap.wrapT = THREE.RepeatWrapping;
    const { fore, upper, post, side } = gltf.scene.userData; L1 = upper; L2 = fore; pa = Math.sin(post) * side; pc = Math.cos(post);
    let first = null; gltf.scene.traverse((o) => { if (o.isSkinnedMesh) first ??= o; });
    HANDS.forEach((def, i) => {
      const model = gltf.scene.clone(true), bones = {}, skins = [], lod = i < 2 || i === 5 ? '-vicina' : '-lontana', u = { uHead: { value: new THREE.Matrix4() } };
      model.traverse((o) => { if (o.isBone) bones[o.name] = o; if (o.isSkinnedMesh) skins.push(o); });
      const skeleton = new THREE.Skeleton(first.skeleton.bones.map((b) => bones[b.name]), first.skeleton.boneInverses);
      for (const m of skins) {
        if (!m.name.endsWith(lod)) { m.removeFromParent(); continue; }
        const hand = m.name.startsWith('mano'), mat = m.material = new THREE.MeshStandardMaterial({ name: 'pelle-del-buio', map: hand ? src.map : map, normalMap: hand ? src.normalMap : normalMap, color: 0x6b6966, roughness: .46, transparent: true, fog: false }); mat.normalScale.set(1.2, 1.2);
        mat.onBeforeCompile = (s) => {
          Object.assign(s.uniforms, u, { uArm: { value: hand ? 0 : 1 } });
          s.vertexShader = 'uniform mat4 uHead; varying vec3 vHead;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vHead = (uHead * modelMatrix * vec4(transformed, 1.)).xyz;');
          // dentro il buio sono nere, e verso la spalla si perdono sempre; fuori si vedono poco alla volta. Da vicinissimo diventano ombra, e la torcia non le brucia
          s.fragmentShader = 'uniform float uArm; varying vec3 vHead;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `float deep = length((vHead - vec3(${C0.toArray().join()})) / vec3(${R0.toArray().join()}));
            float g = dot(outgoingLight, vec3(.3, .55, .15)); outgoingLight = mix(vec3(g), outgoingLight, .25) * smoothstep(1., 2.8, deep) * (1. - uArm * smoothstep(.60, .90, vMapUv.x)) * mix(.07, 1., smoothstep(.13, .62, vViewPosition.z)); outgoingLight /= 1. + 5. * g;\n#include <opaque_fragment>`);
        };
        mat.customProgramCacheKey = () => 'braccio-dalla-maschera';
        m.bind(skeleton, m.bindMatrix); m.frustumCulled = false; m.renderOrder = 10 + i * .1; m.castShadow = m.receiveShadow = false; roots.push(m);
      }
      const hold = new THREE.Group(), flip = -def.side; hold.scale.set(flip * def.size, def.size, def.size); hold.add(model); G.add(hold);   // a sinistra di chi guarda c'e' la sua destra
      for (const b of Object.values(bones)) b.userData.q0 = b.quaternion.clone(); bones.upper.removeFromParent(); model.add(bones.upper);
      hands.push({ def, hold, bones, u, flip, seed: i * 2.37, root: new V3((i % 3 - 1) * .016, .108 + ((i * 7) % 5 - 2) * .012, -.05) });
    });
  };
  const bend = (h, n, x, y = 0, z = 0) => h.bones[n].quaternion.copy(h.bones[n].userData.q0).multiply(q.setFromEuler(e.set(-x, y, z)));
  // a e b: pose; k: da una all'altra, un dito dopo l'altro (spread)
  const pose = (h, a, b, k, spread, t) => {
    const A = POSE[a], D = POSE[b], live = (i) => .05 * Math.sin(t * (5.1 + i) + h.seed * 3 + i * 1.7);
    FINGERS.forEach((f, i) => { const u = ss(k * (1 + spread * 3) - i * spread, 0, 1), m = (j) => lerp(A.f[j], D.f[j], u) + live(i + j); bend(h, f + '1', m(0), 0, (1.35 - i) * lerp(A.s, D.s, u)); bend(h, f + '2', m(1)); bend(h, f + '3', m(2)); });
    const u = ss(k, 0, 1); for (let i = 0; i < 3; i++) bend(h, 'thumb' + (i + 1), lerp(A.t[i], D.t[i], u) + live(i + 4)); h.w = [lerp(A.w[0], D.w[0], u) + live(2) * .5, lerp(A.w[1], D.w[1], u)];
  };
  // un osso col suo Y verso `dir` e la punta del gomito verso `pole`
  const frame = (dir, pole, out) => { P.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize(); Q.crossVectors(dir, P); X.copy(P).multiplyScalar(pa).addScaledVector(Q, pc); Z.copy(P).multiplyScalar(pc).addScaledVector(Q, -pa); return out.setFromRotationMatrix(B3.makeBasis(X, dir, Z)); };
  const qU = new THREE.Quaternion(), qF = new THREE.Quaternion(), qT = new THREE.Quaternion(), qH = new THREE.Quaternion(), Yh = new V3(), Zh = new V3(), XF = new V3(), ZF = new V3();
  // spalla e polso (nello spazio della testa) -> gomito. back: dove guarda il dorso della mano; pole: dove va il gomito; aim: dove puntano le dita; loose: quanto la mano lascia la linea dell'avambraccio
  const place = (h, shoulder, wrist, back, pole, aim, loose) => {
    const k = 1 / h.def.size, loc = (v, out, s) => out.set(v.x * h.flip * s, v.y * s, v.z * s), full = (L1 + L2) * .985; loc(shoulder, SH, k); loc(wrist, EL, k); D.copy(EL).sub(SH); let len = D.length(); D.divideScalar(Math.max(len, 1e-5));
    if (len > full) { SH.copy(EL).addScaledVector(D, -full); len = full; }   // non si allunga: esce un po' di piu' dal buio
    len = Math.max(len, .14); SH.copy(EL).addScaledVector(D, -len);
    loc(pole, PO, 1); PO.addScaledVector(D, -PO.dot(D)).normalize(); const c = clamp((L1 * L1 + len * len - L2 * L2) / (2 * L1 * len), -1, 1), sn = Math.sqrt(1 - c * c);
    W.copy(EL); EL.copy(SH).addScaledVector(D, L1 * c).addScaledVector(PO, L1 * sn); const b = h.bones;
    b.upper.position.copy(SH); Y.copy(EL).sub(SH).normalize(); frame(Y, PO, qU); b.upper.quaternion.copy(qU);
    Y.copy(W).sub(EL).normalize(); frame(Y, PO, qF); XF.copy(X); ZF.copy(Z); b.fore.quaternion.copy(q.copy(qU).invert()).multiply(qF);
    loc(back, Zh, 1); Zh.addScaledVector(Y, -Zh.dot(Y)).normalize(); const phi = Math.atan2(Zh.dot(XF), Zh.dot(ZF));   // quanto gira la mano rispetto al gomito: lo assorbe l'avambraccio
    q2.setFromAxisAngle(YAX, phi * .8); b.twist.quaternion.copy(q2); qT.copy(qF).multiply(q2);
    loc(aim, Yh, 1); Yh.normalize().lerp(Y, 1 - loose).normalize(); Zh.addScaledVector(Yh, -Zh.dot(Yh)).normalize(); X.crossVectors(Yh, Zh); qH.setFromRotationMatrix(B3.makeBasis(X, Yh, Zh));
    b.wrist.quaternion.copy(q.copy(qT).invert()).multiply(qH).multiply(b.wrist.userData.q0).multiply(q.setFromEuler(e.set(-h.w[0], h.w[1], 0)));
  };

  const E1 = new V3(), E2 = new V3(), E3 = new V3(), W0 = new V3(), S0 = new V3(), A0 = new V3(), P0 = new V3(), PO0 = new V3();
  const V = { ready: false, halves: [], roots };   // roots: quello che si vede, uno per uno, da preparare al caricamento
  V.load = () => V.loading ??= build().then(() => { V.ready = true; }).catch((err) => console.warn('mani della maschera non disponibili', err));
  V.attach = (head, halves) => { head.add(G); V.head = head; V.halves = halves; };
  V.start = () => { G.visible = true; U.uSmoke.value = 0; U.uFull.value = 0; for (const h of hands) h.hold.visible = false; };
  V.stop = () => { G.visible = false; };
  // quanto e' aperta la maschera: uno spiraglio, poi due strattoni, poi via
  V.gap = (t) => .10 * ss(t, .10, .8) + .08 * ss(t, 1.2, TIMES.first) + .34 * ss(t, TIMES.pull, TIMES.pull + .2) + .48 * ss(t, TIMES.pull + .42, TIMES.pull + .62);
  const edge = (side, y, out) => { const o = V.halves[side < 0 ? 0 : 1]; o.updateMatrix(); return out.set(0, y, .116).applyMatrix4(o.matrix); };

  V.update = (t) => {
    if (!G.visible) return; U.uT.value = t;
    V.head.updateWorldMatrix(true, false); M.copy(V.head.matrixWorld).invert(); camera.updateMatrixWorld(true);
    eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(M); right.setFromMatrixColumn(camera.matrixWorld, 0).transformDirection(M); up.setFromMatrixColumn(camera.matrixWorld, 1).transformDirection(M); fwd.setFromMatrixColumn(camera.matrixWorld, 2).negate().transformDirection(M);
    const inside = t >= TIMES.black; U.uFull.value = inside ? 1 : 0; well.material.depthTest = !inside; well.renderOrder = inside ? 30 : 0;
    const wide = ss(t, TIMES.reach, TIMES.black); U.uSmoke.value = .8 * ss(t, .5, 1.6) + .2 * ss(t, TIMES.tear, TIMES.grab); smoke.scale.setScalar(.17 + .07 * ss(t, .5, 3) + .16 * ss(t, TIMES.tear, TIMES.grab) + .3 * wide);
    const tall = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), side = Math.min(tall * camera.aspect, .55);
    hands.forEach((h, i) => {
      const { def } = h, first = i < 2, from = first ? [TIMES.first, TIMES.second][i] : TIMES.reach + def.at;
      h.hold.visible = t > from; h.u.uHead.value.copy(M); if (!h.hold.visible) return;
      const k = clamp((t - TIMES.reach - def.at) / (TIMES.grab - TIMES.reach - def.at + .06), 0, 1), go = k * k * (3 - 2 * k), close = ss(t, TIMES.grab - .1, TIMES.grab + .12);
      // dove finisce: davanti agli occhi di chi guarda; quando stringe si avvicina
      const d = def.d * (1 - (i === 5 && !reduced ? .52 : .30) * ss(t, TIMES.grab - .05, TIMES.black)), sway = reduced ? 0 : .010 * Math.sin(t * 7 + h.seed), arc = Math.sin(Math.PI * go);
      T.copy(eye).addScaledVector(fwd, d).addScaledVector(right, def.x * side * d + sway).addScaledVector(up, def.y * tall * d + sway * .6);
      const outB = i === 5 ? E1.copy(up).addScaledVector(fwd, .2) : E1.copy(right).multiplyScalar(def.x).addScaledVector(up, def.y * .7).normalize();   // il palmo guarda verso di te
      const elbow = E2.copy(right).multiplyScalar(def.side * .8).addScaledVector(up, i === 2 ? .35 : -.75), aim = E3.copy(eye).addScaledVector(fwd, -.12);
      if (first) {   // dorsi delle mani uno contro l'altro, dita che escono e si piegano sull'acciaio: come aprire due ante da dentro
        const y = [.128, .086][i], out = ss(t, from, from + .5), grip = ss(t, from + .30, from + .75); edge(def.side, y, E0);
        W0.set(E0.x - def.side * .010, E0.y, E0.z - PALM * def.size * lerp(1.9, .92, out)); S0.set(-def.side * .03, y - .03, W0.z - .44);
        B.set(-def.side, 0, .1); PO0.set(-def.side * .8, -.55, 0); A0.set(-def.side * .1, 0, 1).multiplyScalar(1);
        if (go > 0) { S0.lerp(h.root, go); W0.lerp(T, go).addScaledVector(up, .05 * arc); if (go < .5) B.lerp(up, go * 2); else B.copy(up).lerp(outB, go * 2 - 1); PO0.lerp(elbow, go); PO0.y -= .5 * arc; A0.lerp(P0.copy(aim).sub(W0).normalize(), go); }
        if (go > 0) pose(h, 'presa', def.pose, Math.min(1, go * 1.3), .12, t); else pose(h, 'dentro', 'presa', grip, .22, t);
        place(h, S0, W0, B, PO0, A0, .55);
      } else {
        S0.copy(h.root); W0.copy(S0); W0.z -= .02; W0.lerp(T, go).addScaledVector(up, (i % 2 ? -.06 : .07) * arc); S0.z -= .52 * (1 - go); pose(h, 'aperta', def.pose, go, .1, t); place(h, S0, W0, outB, elbow, A0.copy(aim).sub(W0).normalize(), .6);
      }
      if (close > 0 && i !== 5) FINGERS.forEach((f, j) => { h.bones[f + '1'].quaternion.multiply(q.setFromEuler(e.set(-.38 * close, 0, 0))); h.bones[f + '2'].quaternion.multiply(q.setFromEuler(e.set(-.34 * close, 0, 0))); });
    });
  };
  return V;
}
