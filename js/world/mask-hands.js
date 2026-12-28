// DIETRO LA MASCHERA DELLA BADESSA: nessun volto. Un buio piu' profondo della sua testa, due occhi in fondo, e mani che si aggrappano alla maschera dall'interno,
// la strappano, escono e ti tirano dentro. Lo guida eclisse-duello.js (terzo taglio): start() -> update(t). Tutto e' agganciato all'osso della testa, z verso chi guarda.
// Le mani sono quelle del muro (wall_hand.glb); l'avambraccio si allunga quanto serve per restare attaccato al buio da cui esce.
import * as THREE from 'three';
import { loadWallHand } from './wall-hands.js';

export const TIMES = { eyes: .75, first: 1.95, second: 2.4, pull: 3.15, tear: 3.85, reach: 3.95, grab: 4.75, black: 5.5, shut: 6.75, end: 6.95 };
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
  const U = { uT: { value: 0 }, uEyes: { value: 0 }, uLook: { value: new THREE.Vector2() }, uSmoke: { value: 0 }, uLow: { value: new THREE.Vector2() }, uFull: { value: 0 }, uFar: { value: .52 } };
  // il buio: un velo nero teso dentro il cappuccio, subito dietro il bordo, che copre la testa del modello; gli occhi stanno mezzo metro piu' in la'.
  // uFull: quando ci sei dentro riempie lo schermo
  const PROFILE = [[-.03, .02], [0, .046], [.02, .061], [.04, .060], [.08, .056], [.12, .066], [.14, .078], [.16, .087], [.18, .106], [.20, .109], [.216, .106], [.23, .08]];   // y -> z, misurati sul modello
  const depthAt = (y) => { let i = 1; while (i < PROFILE.length - 1 && PROFILE[i][0] < y) i++; const [a, b] = [PROFILE[i - 1], PROFILE[i]]; return lerp(a[1], b[1], clamp((y - a[0]) / (b[0] - a[0]), 0, 1)); };
  const veil = new THREE.PlaneGeometry(.152, .26, 10, 26).translate(0, .10, 0), vp = veil.attributes.position;
  for (let i = 0; i < vp.count; i++) { const y = vp.getY(i), x = vp.getX(i) * lerp(1, .5, ss(y, .165, .225)); vp.setX(i, x); vp.setZ(i, depthAt(y) - .012 * (x / .07) ** 2); }   // in alto si stringe col cappuccio
  const well = new THREE.Mesh(veil, new THREE.ShaderMaterial({ uniforms: U, fog: false, toneMapped: false, side: THREE.DoubleSide, transparent: true, depthWrite: true,
    vertexShader: `uniform float uFull; varying vec3 vP, vE; const vec3 C = vec3(${C0.toArray().join()});
      void main(){ mat4 back = inverse(modelViewMatrix); vE = (back * vec4(0., 0., 0., 1.)).xyz - C; vP = position - C; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        if (uFull > .5) { vec2 s = uv * 2. - 1.; vec4 v = inverse(projectionMatrix) * vec4(s, 0., 1.); vP = (back * vec4(v.xyz / v.w, 1.)).xyz - C; gl_Position = vec4(s, 0., 1.); } }`,
    fragmentShader: `uniform float uT, uEyes, uFar; uniform vec2 uLook, uLow; varying vec3 vP, vE; ${NOISE}
      float eye(vec2 p, float s){ p.x *= s; p = mat2(.95, -.31, .31, .95) * p; float lid = .0068 * uEyes, w = .0165, y = lid * (1. - p.x * p.x / (w * w)) * (p.y > 0. ? .62 : 1.); if (uEyes < .01) return 0.;
        float a = smoothstep(.0045, -.0030, abs(p.y) - max(y, 0.)) * smoothstep(w, w * .45, abs(p.x)); return a * (1. - .8 * smoothstep(.0046, .0008, length((p - vec2(uLook.x * s, uLook.y) * .006) * vec2(1.25, .8)))); }
      void main(){
        vec3 d = normalize(vP - vE); float k = (-uFar - vP.z) / min(d.z, -.05); vec2 q = vP.xy + d.xy * k;
        float n = fbm(q * 9. + vec2(uT * .10, -uT * .17)), haze = fbm(q * 16. - vec2(uT * .13, uT * .3));
        vec2 a = q - uLow + vec2(.033, 0.), b = q - uLow - vec2(.033, 0.);
        float e = (eye(a, 1.) + eye(b, -1.)) * (.25 + .85 * haze), halo = (exp(-dot(a, a) * 1500.) + exp(-dot(b, b) * 1500.)) * uEyes;
        vec3 c = vec3(.0030, .0032, .0036) * smoothstep(.45, .85, n) * exp(-dot(q - uLow, q - uLow) * 60.);
        c += vec3(.42, .022, .008) * e + vec3(.030, .001, .0004) * halo;
        gl_FragColor = vec4(c, 1.);
      }` }));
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

  const roots = [well, smoke], hands = [], q = new THREE.Quaternion(), e = new THREE.Euler(), M = new THREE.Matrix4(), X = new V3(), Y = new V3(), Z = new V3(), W = new V3(), T = new V3(), B = new V3(), E0 = new V3(), eye = new V3(), right = new V3(), up = new V3(), fwd = new V3(), P = new V3();
  const build = async () => {
    const src = await loadWallHand('assets/'); src.scene.updateMatrixWorld(true);
    const bone0 = (n) => src.scene.getObjectByName(n).getWorldPosition(new V3()), wrist0 = bone0('wrist'), axis = wrist0.clone().sub(bone0('arm')).normalize();   // verso le dita
    const back0 = new V3(1, 0, 0).addScaledVector(axis, -axis.x).normalize();
    const O = new THREE.Matrix4().makeBasis(new V3().crossVectors(axis, back0), axis, back0).transpose().multiply(new THREE.Matrix4().makeTranslation(-wrist0.x, -wrist0.y, -wrist0.z));   // polso nell'origine, dita +Y, dorso +Z
    let first = null; src.scene.traverse((o) => { if (o.isSkinnedMesh) first ??= o; });
    HANDS.forEach((def, i) => {
      const model = src.scene.clone(true), bones = {}, drop = [], lod = i < 2 || i === 5 ? 'mano-vicina' : 'mano-lontana'; let mesh = null;
      model.traverse((o) => { if (o.isBone) bones[o.name] = o; if (o.isSkinnedMesh) { if (o.name === lod) mesh = o; else drop.push(o); } }); for (const o of drop) o.removeFromParent();
      mesh.bind(new THREE.Skeleton(first.skeleton.bones.map((b) => bones[b.name]), first.skeleton.boneInverses), mesh.bindMatrix); mesh.frustumCulled = false; mesh.renderOrder = 10 + i * .1; mesh.castShadow = mesh.receiveShadow = false; roots.push(mesh);
      const u = { uLong: { value: 1 }, uWrist: { value: wrist0 }, uAxis: { value: axis }, uHead: { value: new THREE.Matrix4() } };
      const mat = mesh.material = new THREE.MeshStandardMaterial({ name: 'pelle-del-buio', map: src.map, normalMap: src.normalMap, color: 0x6b6966, roughness: .46, transparent: true, fog: false }); mat.normalScale.set(1.25, 1.25);
      mat.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, u);
        s.vertexShader = 'uniform float uLong; uniform vec3 uWrist, uAxis; uniform mat4 uHead; varying vec3 vHead;\n' + s.vertexShader
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n { float back = max(0., dot(uWrist - transformed, uAxis) - .012); transformed -= uAxis * back * (uLong - 1.); }')
          .replace('#include <project_vertex>', '#include <project_vertex>\n vHead = (uHead * modelMatrix * vec4(transformed, 1.)).xyz;');
        // dentro il buio sono nere; fuori si vedono poco alla volta. La torcia da vicino non le brucia
        s.fragmentShader = 'varying vec3 vHead;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `float deep = length((vHead - vec3(${C0.toArray().join()})) / vec3(${R0.toArray().join()}));
          float g = dot(outgoingLight, vec3(.3, .55, .15)); outgoingLight = mix(vec3(g), outgoingLight, .25) * smoothstep(1., 3.4, deep) * mix(.07, 1., smoothstep(.13, .62, vViewPosition.z)); outgoingLight /= 1. + 5. * g;\n#include <opaque_fragment>`);
      };
      mat.customProgramCacheKey = () => 'mano-dalla-maschera';
      const inner = new THREE.Group(); inner.matrixAutoUpdate = false; inner.matrix.copy(O); inner.add(model);
      const hold = new THREE.Group(); hold.matrixAutoUpdate = false; hold.add(inner); G.add(hold);
      const rest = Object.fromEntries(Object.entries(bones).map(([n, b]) => [n, b.quaternion.clone()]));
      hands.push({ def, hold, bones, rest, u, seed: i * 2.37, wrist: new V3(), back: new V3(), root: new V3((i % 3 - 1) * .018, .108 + ((i * 7) % 5 - 2) * .016, -.03) });
    });
  };
  const bend = (h, n, x, y = 0, z = 0) => h.bones[n].quaternion.copy(h.rest[n]).multiply(q.setFromEuler(e.set(-x, y, z)));
  // a e b: pose; k: da una all'altra, un dito dopo l'altro (spread)
  const pose = (h, a, b, k, spread, t) => {
    const A = POSE[a], D = POSE[b], live = (i) => .05 * Math.sin(t * (5.1 + i) + h.seed * 3 + i * 1.7);
    FINGERS.forEach((f, i) => { const u = ss(k * (1 + spread * 3) - i * spread, 0, 1), m = (j) => lerp(A.f[j], D.f[j], u) + live(i + j); bend(h, f + '1', m(0), 0, (1.35 - i) * lerp(A.s, D.s, u)); bend(h, f + '2', m(1)); bend(h, f + '3', m(2)); });
    const u = ss(k, 0, 1); for (let i = 0; i < 3; i++) bend(h, 'thumb' + (i + 1), lerp(A.t[i], D.t[i], u) + live(i + 4)); bend(h, 'wrist', lerp(A.w[0], D.w[0], u) + live(2) * .6, lerp(A.w[1], D.w[1], u));
  };
  // braccio dritto dalla radice (nel buio) al polso; back: dove guarda il dorso
  const place = (h, wrist, back) => {
    Y.copy(wrist).sub(h.root); const len = Y.length(); if (len < 1e-4) Y.set(0, 0, 1); else Y.divideScalar(len); Z.copy(back).addScaledVector(Y, -back.dot(Y)).normalize(); X.crossVectors(Y, Z);
    const s = h.def.size; h.hold.matrix.makeBasis(X.multiplyScalar(-h.def.side), Y, Z).scale(T.set(s, s, s)).setPosition(wrist); h.u.uLong.value = Math.max(.35, len / (.24 * s)); h.wrist.copy(wrist); h.back.copy(back);
  };

  const V = { ready: false, halves: [], roots };   // roots: quello che si vede, uno per uno, da preparare al caricamento
  V.load = () => V.loading ??= build().then(() => { V.ready = true; }).catch((err) => console.warn('mani della maschera non disponibili', err));
  V.attach = (head, halves) => { head.add(G); V.head = head; V.halves = halves; };
  V.start = () => { G.visible = true; U.uEyes.value = 0; U.uSmoke.value = 0; U.uFull.value = 0; for (const h of hands) h.hold.visible = false; };
  V.stop = () => { G.visible = false; };
  // quanto e' aperta la maschera: uno spiraglio, poi due strattoni, poi via
  V.gap = (t) => .10 * ss(t, .10, .8) + .08 * ss(t, 1.2, TIMES.first) + .34 * ss(t, TIMES.pull, TIMES.pull + .2) + .48 * ss(t, TIMES.pull + .42, TIMES.pull + .62);
  const edge = (side, y, out) => { const o = V.halves[side < 0 ? 0 : 1]; o.updateMatrix(); return out.set(0, y, .116).applyMatrix4(o.matrix); };

  V.update = (t) => {
    if (!G.visible) return; U.uT.value = t;
    V.head.updateWorldMatrix(true, false); M.copy(V.head.matrixWorld).invert(); camera.updateMatrixWorld(true);
    eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(M); right.setFromMatrixColumn(camera.matrixWorld, 0).transformDirection(M); up.setFromMatrixColumn(camera.matrixWorld, 1).transformDirection(M); fwd.setFromMatrixColumn(camera.matrixWorld, 2).negate().transformDirection(M);
    const blink = 1 - ss(t, 1.62, 1.68) * (1 - ss(t, 1.72, 1.80)); const inside = t >= TIMES.black; U.uFull.value = inside ? 1 : 0; well.material.depthTest = !inside; well.renderOrder = inside ? 30 : 0; U.uFar.value = .52 - .2 * ss(t, TIMES.black, TIMES.shut);
    U.uEyes.value = ss(t, TIMES.eyes, TIMES.eyes + .5) * (1 - ss(t, TIMES.shut - .1, TIMES.shut)) * blink * (1 + .25 * ss(t, TIMES.pull, TIMES.tear)); U.uLook.value.set(.5 * Math.sin(t * .9), .1); U.uLow.value.set(-eye.x, C0.y - .012 - eye.y).multiplyScalar(U.uFar.value / Math.max(.12, eye.z)); if (inside) U.uLow.value.set(0, 0);
    const wide = ss(t, TIMES.reach, TIMES.black); U.uSmoke.value = .8 * ss(t, .5, 1.6) + .2 * ss(t, TIMES.tear, TIMES.grab); smoke.scale.setScalar(.17 + .07 * ss(t, .5, 3) + .16 * ss(t, TIMES.tear, TIMES.grab) + .3 * wide);
    const tall = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), side = Math.min(tall * camera.aspect, .55);
    hands.forEach((h, i) => {
      const { def } = h, first = i < 2, from = first ? [TIMES.first, TIMES.second][i] : TIMES.reach + def.at;
      h.hold.visible = t > from; h.u.uHead.value.copy(M); if (!h.hold.visible) return;
      const k = clamp((t - TIMES.reach - def.at) / (TIMES.grab - TIMES.reach - def.at + .06), 0, 1), go = k * k * (3 - 2 * k), close = ss(t, TIMES.grab - .1, TIMES.grab + .12);
      // dove finisce: davanti agli occhi di chi guarda; quando stringe si avvicina e va verso i bordi
      const d = def.d * (1 - (i === 5 && !reduced ? .52 : .26) * ss(t, TIMES.grab - .05, TIMES.black)), sway = reduced ? 0 : .012 * Math.sin(t * 7 + h.seed);
      T.copy(eye).addScaledVector(fwd, d).addScaledVector(right, def.x * side * d + sway).addScaledVector(up, def.y * tall * d + sway * .6);
      if (first) {
        const y = [.128, .086][i], out = ss(t, from, from + .5), grip = ss(t, from + .30, from + .75); edge(def.side, y, E0);
        W.set(E0.x - def.side * .010, E0.y, E0.z - PALM * def.size * lerp(1.9, .92, out)); h.root.set(W.x * .4 - def.side * .02, y - .01, W.z - .16); B.set(-def.side, 0, .1);
        if (go > 0) { h.root.lerp(P.set(def.side * .012, .108, -.03), go); W.lerp(T, go); B.lerp(P.copy(right).multiplyScalar(def.side), go); W.addScaledVector(up, .05 * Math.sin(Math.PI * go)); }
        place(h, W, B); if (go > 0) pose(h, 'presa', def.pose, Math.min(1, go * 1.3), .12, t); else pose(h, 'dentro', 'presa', grip, .22, t);
      } else {
        W.copy(h.root).lerp(T, go); W.addScaledVector(up, (i % 2 ? -.06 : .07) * Math.sin(Math.PI * go)); if (i === 5) B.copy(up).multiplyScalar(1).addScaledVector(fwd, .2); else B.copy(right).multiplyScalar(def.x).addScaledVector(up, def.y).normalize(); place(h, W, B); pose(h, 'aperta', def.pose, go, .1, t);
      }
      if (close > 0 && i !== 5) FINGERS.forEach((f, j) => { h.bones[f + '1'].quaternion.multiply(q.setFromEuler(e.set(-.38 * close, 0, 0))); h.bones[f + '2'].quaternion.multiply(q.setFromEuler(e.set(-.34 * close, 0, 0))); });
    });
  };
  return V;
}
