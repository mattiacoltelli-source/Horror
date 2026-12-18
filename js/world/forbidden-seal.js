// SIGILLO PROIBITO: disco di pietra inciso sul muro d'ingresso della cappella. A riposo e' quasi spento (solo qualche vena rosso brace che respira appena).
// Il dito o il mouse trascinati sul disco fanno nascere onde di luce cenere che corrono dentro le incisioni (js/world/magic-surface.js); il rito (seal-ritual.js)
// decide quando il gesto e' quello giusto. A rito compiuto: tutti i simboli si accendono, il nucleo pulsa lento, un'onda attraversa tutto il muro e la pietra
// sembra perdere consistenza. La cinematica NON e' qui: il sigillo emette soltanto l'evento 'ritual:complete' (su S.events e, per chi sta fuori, su window come
// 'forbidden-seal:complete'). Chi vuole la cappella dell'aldila' si abbona a quell'evento.
// Costo: una mesh (1 draw call, shader di onde analitiche, nessun render pass) + un piano sul muro che esiste solo dopo il rito. Nessuna dipendenza.
import * as THREE from 'three';
import { applyMagicSurface, attachMagicPointer } from './magic-surface.js';
import { createSealRitual, SEAL_RINGS, SEAL_CORE } from './seal-ritual.js';
import { createGroundMist } from './ground-mist.js';

const TAU = Math.PI * 2;
export const SEAL_ASSETS = { albedo: 'assets/tex/chapel/seal-albedo.webp', normal: 'assets/tex/chapel/seal-normal.webp', data: 'assets/tex/chapel/seal-data.webp',
  floorAlbedo: 'assets/tex/chapel/seal-floor-albedo.webp', floorNormal: 'assets/tex/chapel/seal-floor-normal.webp', floorGlow: 'assets/tex/chapel/seal-floor-glow.webp' };
export const SEAL_DISC = .965;   // raggio del disco in unita' texture (1 = mezza larghezza)

const EXTRA_DECL = `
uniform float uSlT, uSlCore, uSlDone, uSlRest, uSlAwake; uniform vec4 uSlR[${SEAL_RINGS.length}], uSlH;
float slBand(float r, float a, float b) { return smoothstep(a - .012, a + .012, r) * (1.0 - smoothstep(b - .012, b + .012, r)); }
vec3 slEmit(vec2 uv, vec4 gm) {
  vec2 c = (uv - .5) * 2.0; float r = length(c), a = atan(c.y, c.x);
  float disc = 1.0 - smoothstep(${SEAL_DISC - .02}, ${SEAL_DISC}, r);
  float eng = gm.r, vein = gm.g;
  float lit = 0.0, head = 0.0;
  ${SEAL_RINGS.map((b, i) => `{ vec4 q = uSlR[${i}]; float bm = slBand(r, ${b.r0.toFixed(3)}, ${b.r1.toFixed(3)});
    float d = mod(q.x - a, 6.2831853); float arc = 1.0 - smoothstep(q.y - .5, q.y, d);
    arc *= step(.001, q.y); arc = max(arc, q.z);
    lit += bm * arc; head += bm * exp(-pow((d - q.y) * 2.6, 2.0)) * step(.001, q.y) * (1.0 - q.z); }`).join('\n  ')}
  // nucleo: pulsa mentre lo si tiene premuto, poi lento a rito compiuto
  float core = 1.0 - smoothstep(${SEAL_CORE - .02}, ${SEAL_CORE + .01}, r);
  float coreBeat = .5 + .5 * sin(uSlT * (uSlDone > .5 ? 1.7 : 5.5));
  float coreLit = core * (uSlCore * (.5 + .5 * coreBeat) + uSlDone * (.55 + .45 * coreBeat));
  // a rito compiuto un'onda di accensione parte dal nucleo e raggiunge il bordo: tutti i simboli si accendono in sequenza
  float spread = smoothstep(0.0, 1.0, uSlDone * 1.6 - r * 1.1);
  float allLit = spread;
  float breathe = .55 + .45 * sin(uSlT * .8 + vein * 30.0 + r * 7.0);
  float rest = uSlRest * (1.0 + uSlAwake * 1.2) * (vein * .1 * breathe + eng * .004 * (.5 + .5 * sin(uSlT * .45 + a * 2.0)));
  float ge = smoothstep(.55, 1.0, eng); float glyph = ge * .8 + vein * .7 + .008;
  float L = clamp(lit + allLit, 0.0, 1.0) * glyph + head * (ge * .5 + vein * .6 + .02) * .7;
  vec3 ash = vec3(.78, .74, .67), ember = vec3(1.0, .26, .08);
  vec3 col = ash * L * (1.0 - vein * .55) + ember * (vein * L * 1.25 + vein * rest * 1.6) + ash * rest * .35;
  col += mix(ash, ember, .3) * coreLit * (.06 + 1.0 * ge + .8 * vein) * .42;
  // scintilla-guida: mostra il gesto (giro orario sull'anello da fare, poi pressione sul nucleo)
  if (uSlH.z > .001) {
    float hs = 0.0;
    if (uSlH.w > .5) hs = core * (.5 + .5 * sin(uSlT * 3.2)) * uSlH.z * .7;
    else { float ds = mod(a - uSlH.x + 3.14159265, 6.2831853) - 3.14159265, dr = (r - uSlH.y) / .05;
      hs = (exp(-ds * 3.2) * step(0.0, ds) * step(ds, 2.4) * .8 + exp(-ds * ds * 160.0)) * exp(-dr * dr) * uSlH.z; }
    col += mix(ash, ember, .25) * hs * 1.0 * (.5 + 1.2 * ge + vein * .8);
  }
  return col * disc;
}`;

const WALL_VERT = 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const WALL_FRAG = `
precision mediump float;
uniform float uT, uFade; uniform vec2 uC; uniform vec3 uAsh, uEmber; varying vec2 vP;
float hh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float nn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  float d = length(vP - uC), R = uT * 8.0;
  float front = exp(-pow(d - R, 2.0) / .5) * smoothstep(0.0, .8, uT) * exp(-d * .018);
  float behind = smoothstep(R, R - 3.0, d);
  vec2 q = vP * .85; vec2 w = vec2(nn(q + uT * .15), nn(q * 1.7 - 3.0)) - .5;
  float cr = pow(1.0 - abs(2.0 * nn(q * 1.25 + w * 2.4) - 1.0), 20.0);
  float cr2 = pow(1.0 - abs(2.0 * nn(q * 2.7 - w * 1.6 + 5.0) - 1.0), 26.0);
  float since = max(0.0, uT - d / 8.0);
  float pz = smoothstep(.42, .62, nn(vP * .16 + 3.0));
  float crack = (cr * pz + cr2 * .5 * pz) * behind * (.12 + .88 * exp(-since * .6));
  float shimmer = max(0.0, nn(vP * 2.4 + uT * .5) - .5) * behind * exp(-since * .7) * .55;
  float breathe = (nn(vP * .5 + uT * .3) - .5) * behind * .1;
  vec3 col = uAsh * (front * .9 + shimmer * .8 + max(breathe, 0.0)) + uEmber * crack * .62;
  gl_FragColor = vec4(col * uFade, 1.0);
}`;

export function createForbiddenSeal({ hintAfter = 6, viewDistance = 4.8, spotRadius = 1.1, floorY = 0, mist = true, parent, position = [0, 2.2, -800.012], rotationY = Math.PI, diameter = 2.6, low = false, reduced = false, wall = { width: 44, height: 40, center: [0, 20], offset: .028 }, assets: assetsIn = SEAL_ASSETS } = {}) {
  const assets = { ...SEAL_ASSETS, ...assetsIn };
  const S = { group: new THREE.Group(), events: new EventTarget(), state: 'dormant', failed: false, time: 0, doneT: -1, diameter };
  S.group.name = 'sigillo-proibito'; S.group.position.set(...position); S.group.rotation.y = rotationY; parent.add(S.group);
  const loader = new THREE.TextureLoader(), jobs = [], load = (url, srgb) => {
    let done; jobs.push(new Promise((res) => { done = res; setTimeout(res, 15000); }));
    const t = loader.load(url, () => done(), undefined, () => { S.failed = true; done(); });
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = low ? 1 : 4; return t;
  };
  const albedo = load(assets.albedo, true), normal = load(assets.normal, false), data = load(assets.data, false);
  const material = new THREE.MeshStandardMaterial({ map: albedo, normalMap: normal, normalScale: new THREE.Vector2(1.7, 1.7), color: 0xf2eee8, roughness: .93, metalness: .04, alphaTest: .5, envMapIntensity: .2,
    emissive: 0xffffff, emissiveMap: albedo, emissiveIntensity: .05 });   // un pallore minimo: nel buio della cappella il disco inciso resta appena leggibile
  material.polygonOffset = true; material.polygonOffsetFactor = -2; material.polygonOffsetUnits = -2;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(diameter, diameter), material); mesh.name = 'sigillo-disco'; S.group.add(mesh); S.mesh = mesh;

  // rito + parametri della grafica
  const ritual = S.ritual = createSealRitual();
  const U = { uSlT: { value: 0 }, uSlCore: { value: 0 }, uSlDone: { value: 0 }, uSlRest: { value: 1 }, uSlAwake: { value: 0 }, uSlR: { value: SEAL_RINGS.map(() => new THREE.Vector4(0, 0, 0, 0)) }, uSlH: { value: new THREE.Vector4(0, .8, 0, 0) } };
  const surf = S.surface = applyMagicSurface(mesh, {
    glowMap: data, size: [diameter, diameter], extraUniforms: U, extraDecl: EXTRA_DECL, extraCall: 'slEmit(vMsUv, gm)', extraKey: 'seal1',
    intensity: 1, speed: .7, wavelength: .24, width: .38, life: 3.1, distortion: .55, veins: 1, pulse: .8, ash: '#d8d0c2', ember: '#ff3a14', maxWaves: low ? 5 : 8,
  });

  // piano d'onda sul muro (solo dopo il rito)
  const wallMat = new THREE.ShaderMaterial({ vertexShader: WALL_VERT, fragmentShader: WALL_FRAG, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    uniforms: { uT: { value: 0 }, uFade: { value: 1 }, uC: { value: new THREE.Vector2() }, uAsh: { value: new THREE.Color(.62, .58, .5) }, uEmber: { value: new THREE.Color(.8, .14, .05) } } });
  const wallMesh = new THREE.Mesh(new THREE.PlaneGeometry(wall.width, wall.height), wallMat); wallMesh.name = 'sigillo-onda-muro'; wallMesh.visible = false; wallMesh.frustumCulled = false; wallMesh.renderOrder = 3;
  wallMesh.position.set(wall.center[0], wall.center[1], position[2] - wall.offset); wallMesh.rotation.y = rotationY; parent.add(wallMesh); S.wallWave = wallMesh;
  wallMesh.updateMatrixWorld(true); S.group.updateMatrixWorld(true);
  { const c = wallMesh.worldToLocal(S.group.getWorldPosition(new THREE.Vector3())); wallMat.uniforms.uC.value.set(c.x, c.y); }

  // punto di osservazione: a viewDistance dal muro, dove il disco sta intero nello schermo anche in verticale. Una foschia bassa lo segna sul pavimento.
  const spot = S.spot = { x: position[0] + Math.sin(rotationY) * viewDistance, z: position[2] + Math.cos(rotationY) * viewDistance, r: spotRadius };
  S.viewing = false; S.inSpot = false; S.viewTime = 0;
  if (mist) S.mist = createGroundMist({ parent, x: spot.x, z: spot.z, y: floorY, radius: spotRadius, height: .6, count: low ? 22 : 34, base: .3, opacity: .7, reduced });
  // SIGILLO A TERRA sotto il fumo: disco di pietra inciso sul pavimento, con linee e simboli dipinti di sangue secco (pigmento opaco, nessun lampeggio; solo un pallore minimo fisso per leggerlo nel buio).
  // E' il segnale "fermati qui": niente colonne ne' aloni, nessuna luce in scena: nessun costo extra.
  const FLOOR_D = 2.5;   // diametro del disco in metri; la texture lascia il 4% di margine
  const fAlbedo = load(assets.floorAlbedo, true), fNormal = load(assets.floorNormal, false), fGlow = load(assets.floorGlow, true);
  const floorMat = new THREE.MeshStandardMaterial({ map: fAlbedo, normalMap: fNormal, normalScale: new THREE.Vector2(1.1, 1.1), roughness: .94, metalness: .05, color: 0xdad6d0, alphaTest: .5,
    emissive: new THREE.Color(.8, .16, .1), emissiveMap: fGlow, emissiveIntensity: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const floorSeal = S.floorSeal = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR_D * 1.04, FLOOR_D * 1.04), floorMat);
  floorSeal.name = 'sigillo-a-terra'; floorSeal.rotation.set(-Math.PI / 2, 0, rotationY + Math.PI); floorSeal.position.set(spot.x, floorY + .012, spot.z); floorSeal.renderOrder = 1; parent.add(floorSeal);
  S.floorGlow = { base: .03, inside: .045, k: .03 };
  // INVITO: il sigillo a terra respira piano e un'onda di brace scorre lungo le sue vene verso il centro. E' l'unico indizio che li' si deve entrare:
  // niente colonne ne' luci in scena, solo emissione sul disco (uniform in piu', nessun materiale ne' costo nuovo). Si spegne a rito compiuto e durante la cinematica.
  const INV = { uInv: { value: 0 }, uInvWave: { value: 0 }, uInvR: { value: 1.2 }, uInvHalo: { value: 0 } };
  floorMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, INV);
    shader.fragmentShader = 'uniform float uInv, uInvWave, uInvR, uInvHalo;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float ir = length(vEmissiveMapUv - .5) * 2.;
        vec3 veins = texture2D(emissiveMap, vEmissiveMapUv).rgb;
        float wave = exp(-pow((ir - uInvR) / .17, 2.)) * uInvWave;
        totalEmissiveRadiance += veins * (uInv * vec3(1., .56, .42) + wave * vec3(1., .8, .58));
        totalEmissiveRadiance += uInvHalo * diffuseColor.rgb * vec3(1., .26, .14) * (1. - smoothstep(.5, 1., ir)); }`);
  };
  floorMat.customProgramCacheKey = () => 'seal-floor-invite-1';
  S.invite = { k: 0, t: 0, dist: 30, enabled: true };
  const emit = (type, detail = {}) => { S.events.dispatchEvent(new CustomEvent(type, { detail: { seal: S, ...detail } })); };
  const burst = (r, n = 5, k = 1.25) => { for (let i = 0; i < n; i++) { const a = i / n * TAU + Math.random() * .6; surf.touch(.5 + Math.cos(a) * r / 2, .5 + Math.sin(a) * r / 2, k); } };
  ritual.on((type, d) => {
    if (type === 'ring') { burst((SEAL_RINGS[d.index].r0 + SEAL_RINGS[d.index].r1) / 2, 6); emit('ritual:ring', d); }
    else if (type === 'core') surf.touch(.5, .5, 1.1);
    else if (type === 'complete') S.complete(false);
  });
  S.complete = (force = true) => {
    if (S.state === 'complete') return;
    if (force) ritual.forceComplete();
    S.state = 'complete'; S.doneT = 0; wallMesh.visible = true; surf.touch(.5, .5, 1.5); burst(.6, 7, 1.4);
    const detail = { time: performance.now(), reduced };
    emit('ritual:complete', detail);
    try { globalThis.dispatchEvent?.(new CustomEvent('forbidden-seal:complete', { detail: { ...detail, seal: S } })); } catch (_) { /* ambienti senza CustomEvent globale */ }
  };
  S.reset = () => { S.viewTime = 0; hint.idle = 0; hint.last = 0; hint.strength = 0; hint.touched = false; U.uSlH.value.z = 0; ritual.reset(); S.state = 'dormant'; S.doneT = -1; wallMesh.visible = false; wallMat.uniforms.uT.value = 0; surf.clear(); for (const v of U.uSlR.value) v.set(0, 0, 0, 0); U.uSlCore.value = U.uSlDone.value = U.uSlAwake.value = 0; shown.fill(0); doneShown.fill(0); };
  const hint = S.hint = { idle: 0, last: 0, strength: 0, touched: false, after: hintAfter, ring: 0 };
  const shown = new Float32Array(SEAL_RINGS.length), doneShown = new Float32Array(SEAL_RINGS.length);

  // puntatore: tocco e mouse, UV dal raycast; il tocco che parte sul disco non muove la camera
  S.attach = ({ domElement, camera, listenOn = globalThis, enabled = () => true, consume = true } = {}) => {
    const ptr = attachMagicPointer({
      domElement, camera, listenOn, consume, surfaces: [surf], spacing: .2, enabled: () => S.group.visible && enabled(),
      filter: (h) => Math.hypot(h.u - .5, h.v - .5) * 2 < SEAL_DISC,
      onTrack: (h) => { if (!hint.touched) hint.idle = 0; hint.touched = true; if (S.state === 'dormant') S.state = 'awake'; if (S.state !== 'complete') ritual.feed((h.u - .5) * 2, (h.v - .5) * 2); },
      onRelease: () => ritual.release(),
    });
    S.pointer = ptr; return ptr;
  };
  // chi guarda: sul punto di osservazione e con lo sguardo sul disco (la cappella lo chiama ogni frame con la posizione e la direzione del giocatore)
  const vTo = new THREE.Vector3(), vSeal = new THREE.Vector3();
  S.setViewer = (pos, forward) => {
    S.group.getWorldPosition(vSeal); vTo.copy(vSeal).sub(pos); const d = vTo.length() || 1;
    const inside = Math.hypot(pos.x - spot.x, pos.z - spot.z) < spot.r + (S.inSpot ? .2 : 0), near = inside;
    S.invite.dist = Math.hypot(pos.x - spot.x, pos.z - spot.z);
    S.inSpot = inside;   // dentro il fumo (anche senza guardare il disco): la cappella ferma il conto alla rovescia
    S.viewing = near && vTo.multiplyScalar(1 / d).dot(forward) > (S.viewing ? .78 : .86);
  };
  S.update = (dt) => {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    S.mist?.update(dt, S.group.visible);
    floorSeal.visible = S.group.visible;
    { const F = S.floorGlow; F.k += ((S.inSpot ? F.inside : F.base) - F.k) * Math.min(1, dt * 1.2); floorMat.emissiveIntensity = F.k + (S.floorBoost || 0); }
    { const I = S.invite, on = I.enabled && S.group.visible && S.state !== 'complete' && !(S.floorBoost > .01);
      I.k += ((on ? (S.inSpot ? .5 : 1) : 0) - I.k) * Math.min(1, dt * .9); I.t += dt;
      const near = .6 + .4 * (1 - Math.min(1, Math.max(0, (I.dist - 4) / 26))), breath = reduced ? .5 : .5 + .5 * Math.sin(I.t * TAU / 4.4), ph = (I.t / 6.5) % 1;
      INV.uInv.value = I.k * near * (.04 + .12 * breath);
      INV.uInvHalo.value = I.k * near * (.02 + .05 * breath);
      INV.uInvR.value = 1.15 - 1.2 * ph;
      INV.uInvWave.value = reduced || S.inSpot ? 0 : I.k * near * .5 * Math.sin(Math.PI * ph); }
    S.time += dt; U.uSlT.value = S.time;
    S.pointer?.update(dt);
    if (S.state !== 'complete') ritual.update(dt);
    surf.update(dt);
    for (let i = 0; i < SEAL_RINGS.length; i++) {
      const r = ritual.rings[i], target = r.done ? 1 : 0;
      doneShown[i] += (target - doneShown[i]) * Math.min(1, dt * (r.done ? 1.6 : 3));
      shown[i] += (r.swept - shown[i]) * Math.min(1, dt * 9);
      U.uSlR.value[i].set(r.a0, shown[i], doneShown[i], 0);
    }
    U.uSlCore.value = ritual.core;
    // scintilla-guida: dopo qualche secondo di tocchi senza progressi mostra il gesto, e tace appena il rito avanza
    const prog = ritual.progress();
    if (S.viewing) S.viewTime += dt; else S.viewTime = 0;
    if (prog > hint.last + .002) hint.idle = 0; else if ((hint.touched || S.viewing) && S.state !== 'complete' && S.group.visible) hint.idle += dt;
    hint.last = prog;
    // sul punto la guida e' subito li' e segue il rito: finito un giro mostra al volo il successivo (anello esterno, interno, occhio)
    const want = S.state === 'complete' ? 0 : S.viewing ? (S.viewTime > .3 ? .7 : 0) : hint.touched ? (hint.idle > hint.after ? 1 : 0) : 0;
    hint.strength += (want - hint.strength) * Math.min(1, dt * (want ? 3 : 4));
    if (hint.strength > want + .01 && want > 0) hint.strength = Math.max(want, hint.strength - dt * .3);
    const k = ritual.current(), core = k >= SEAL_RINGS.length, ringK = SEAL_RINGS[Math.min(k, SEAL_RINGS.length - 1)], head = U.uSlH.value;
    hint.ring = k;
    const phase = (S.time * 1.45) % (TAU + 1.8);   // un giro, poi una pausa
    if (!core) { const r = ritual.rings[k]; head.x = (r.swept > .05 ? r.a0 - r.swept : Math.PI / 2) - Math.min(phase, TAU); head.y = (ringK.r0 + ringK.r1) / 2; }
    head.z = hint.strength * (core || phase < TAU ? 1 : Math.max(0, 1 - (phase - TAU) / .5));
    head.w = core ? 1 : 0;
    if (S.state === 'awake' || S.state === 'dormant') U.uSlAwake.value += ((ritual.progress() > 0 ? 1 : 0) - U.uSlAwake.value) * Math.min(1, dt);
    if (S.doneT >= 0) {
      S.doneT += dt; U.uSlDone.value = Math.min(1, S.doneT / 2.4);
      wallMat.uniforms.uT.value = Math.max(0, S.doneT - .5);
      wallMat.uniforms.uFade.value = .35 + .65 * Math.exp(-Math.max(0, S.doneT - 9) * .25);
    }
  };
  // fuori dalla cappella (o mentre la cappella si disgrega) il sigillo e l'onda sul muro spariscono senza lasciare nulla di acceso
  S.suppress = (b) => { S.group.visible = !b; wallMesh.visible = !b && S.doneT >= 0; };
  S.progress = () => (S.state === 'complete' ? 1 : ritual.progress());
  S.ready = Promise.all(jobs);
  S.dispose = () => { S.mist?.dispose(); floorSeal.geometry.dispose(); floorMat.dispose(); parent.remove(floorSeal); for (const t of [fAlbedo, fNormal, fGlow]) t.dispose(); S.pointer?.dispose(); surf.dispose(); wallMat.dispose(); wallMesh.geometry.dispose(); mesh.geometry.dispose(); for (const t of [albedo, normal, data]) t.dispose(); parent.remove(S.group, wallMesh); };
  return S;
}
