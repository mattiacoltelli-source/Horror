// L'ECLISSI (versione Alice; ?eclissi=0 la spegne; prova in labs/eclissi): disegnato il Pac-Man, il soffitto della sala si smonta e sopra c'e' l'universo.
// Il mostro non e' un modello: e' un buco nero nel cielo, visto di profilo e lontanissimo, che spegne le stelle; i fantasmi salgono fin dentro la sua bocca.
// Stessa interfaccia del gate di hall-pacman.js (onHold / update / reset / prepare), cosi' si innesta sul portale senza toccarlo.
import * as THREE from 'three';
import { createPacmanSigil } from './pacman-sigil.js';
import { createSmokePuffs } from '../world/smoke-puffs.js';

export const ECLIPSE = { elev: .54, radius: .185, lookUp: .36, ceilY: 6, open: 9, arrive: 7, appear: 5, feedAt: 14, seconds: 10, slow: 1.8, vanish: 6, dist: 24, mouthAx: 4.36, smokeDraw: false, drawAt: 5.8 };   // smokeDraw (versione Alice): prima si apre il tetto, poi si disegna il mostro nel cielo con il fumo   // mouthAx: verso della bocca nel piano del cielo (4.71 = dritto in giu')

const SPOTS = 22;   // punti in cui nascono le volute: gli stessi per il fumo e per la sagoma
const SKY_VERT = `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); }`;   // sempre centrato su chi guarda
const SKY_FRAG = `precision highp float;
  uniform float uTime, uOpen, uShow, uMouth, uRad, uSuck, uFlow, uT, uMode, uPull; uniform vec3 uC; uniform vec3 uSpot[SPOTS]; varying vec3 vDir;
  float h3(vec3 p) { p = fract(p * .3183099 + vec3(.1, .2, .3)); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float vn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
  float stars(vec3 d, float scale, float th) { vec3 p = d * scale, i = floor(p); float h = h3(i); if (h < th) return 0.;
    vec3 o = vec3(h3(i + 1.3), h3(i + 4.7), h3(i + 8.9)) * .6 + .2; float m = (h - th) / (1. - th);
    return smoothstep(.22, .0, length(p - i - o)) * (.25 + .75 * m * m) * (.85 + .15 * sin(uTime * (1. + 3. * m) + h * 40.)); }
  void main() {
    vec3 d = normalize(vDir);
    // nebulosa fredda, piu' densa dietro il punto in cui passa il mostro: e' lei che lo fa leggere
    float n = fbm(d * 3.1 + 4.), n2 = fbm(d * 6.5 + vec3(0., uTime * .006, 0.)), back = pow(max(dot(d, uC), 0.), 14.);
    float neb = smoothstep(.38, .78, n) * (.35 + .65 * n2) + back * (.45 + .9 * n2 * n);
    vec3 col = vec3(.004, .005, .010) + mix(vec3(.030, .026, .062), vec3(.045, .070, .095), n2) * neb;
    col += vec3(.75, .8, .95) * (stars(d, 90., .965) + .55 * stars(d, 190., .955)) * (1. + .6 * neb);
    // il Pac-Man: sagoma di profilo nel piano tangente, bocca verso il basso a sinistra (verso la sala)
    float front = dot(d, uC);
    if ((uShow > .001 || uFlow > .001) && front > .5) {
      vec3 R = normalize(cross(uC, vec3(0., 1., 0.))), U = cross(R, uC);
      vec2 q = vec2(dot(d, R), dot(d, U)) / front / uRad;
      float ax = MOUTH_AX; vec2 m = vec2(cos(ax), sin(ax)), k = vec2(-m.y, m.x);
      vec2 p = vec2(dot(q, m), dot(q, k));                       // x lungo la bocca, y verso il labbro
      float len = length(q), ang = atan(q.y, q.x);
      float rock = (vn(vec3(cos(ang), sin(ang), 1.) * 5.) - .5) * .09 + (vn(vec3(cos(ang), sin(ang), 2.) * 17.) - .5) * .045 + (vn(vec3(q * 34., 3.)) - .5) * .016;
      float body = smoothstep(.012, -.012, len - 1. - rock);
      // bocca: cuneo con i denti che fanno parte della sagoma
      float edge = abs(p.y) - max(p.x, 0.) * tan(uMouth) - .004;
      float cell = p.x * 11. + (p.y > 0. ? 0. : .5), tri = 1. - abs(fract(cell) - .5) * 2.;
      float tooth = tri * tri * (.09 + .13 * h3(vec3(floor(cell), sign(p.y), 5.))) * smoothstep(.3, .5, p.x) * smoothstep(.04, .22, uMouth);
      float mouth = p.x > 0. ? smoothstep(.01, -.01, edge + tooth) * smoothstep(.035, .12, uMouth) : 0.;
      float sil = body * (1. - mouth);
      // rilievo appena percettibile e filo di luce solo dal lato della nebulosa
      float surf = fbm(vec3(q * 3.2, 7.)), ridge = 1. - abs(fbm(vec3(q * 2.1, 12.)) - .5) * 2.;
      vec3 rockCol = vec3(.0022, .0024, .0036) + vec3(.010, .011, .017) * smoothstep(.45, .8, surf) * smoothstep(1., .2, len) * .6 + vec3(.012, .004, .002) * pow(ridge, 14.) * smoothstep(.4, .7, surf);
      float rimD = 1. + rock - len, lit = .25 + .75 * max(dot(q / max(len, .001), normalize(vec2(.55, .83))), 0.);
      rockCol += vec3(.14, .17, .27) * exp(-max(rimD, 0.) * 26.) * lit * (.6 + .6 * vn(vec3(q * 9., 1.)));
      float lip = p.x > 0. ? exp(-max(edge + tooth, 0.) * 70.) * smoothstep(.1, .5, p.x) : 0.;
      rockCol += vec3(.09, .018, .012) * lip * (.4 + 1.6 * uSuck) * smoothstep(.03, .2, uMouth);
      // l'occhio: una brace lontana, socchiusa
      vec2 e = p - vec2(.12, -.52);   // sul labbro alto
      rockCol += vec3(.55, .27, .05) * smoothstep(1., .2, length(e / vec2(.06, .022))) * .8 + vec3(.05, .018, .003) * exp(-dot(e, e) * 180.);
      // gola: dentro la bocca le stelle si vedono ancora, con un alone scuro che le inghiotte
      col *= 1. - (p.x > 0. ? mouth * body * uSuck * .85 * smoothstep(1., .1, len) : 0.) * uShow;
      vec3 haze = vec3(.016, .020, .034) * fbm(d * 9. + vec3(uTime * .012, 0., 0.)) * 1.3;   // foschia davanti: lo allontana
      // compare e svanisce insieme al fumo: ogni voluta ha un punto e un istante, e li' la sagoma si forma (o si disfa)
      float field = 1e3, wob = (fbm(vec3(q * 3.1, uTime * .12)) - .45) * 1.5;
      if (len < 1.9) for (int i = 0; i < SPOTS; i++) field = min(field, uSpot[i].z + length(q - uSpot[i].xy) * 1.5);
      field += wob;
      float grown = smoothstep(field + .25, field + 1.5, uT), vis = uMode > 1.5 ? 1. - smoothstep(field + .15, field + 1.3, uT) : grown;
      col = mix(col, rockCol + haze * .55, sil * vis);
      // il fronte: fumo nero proprio dove sta avvenendo il passaggio
      float lag = uT - field, front2 = exp(-pow((lag - .55) / .85, 2.)) * step(0., uT);
      float wisp = smoothstep(.34, .7, fbm(vec3(q * 2.4 + vec2(0., -uTime * .18), uTime * .14))) * front2 * smoothstep(1.7, .7, len);
      col = mix(col, vec3(.0015, .0015, .0025), min(1., wisp * 1.25));
      // la gola: dentro la bocca il buio si fa sempre piu' fondo verso il vertice, con appena le pieghe della carne; il fumo ci finisce dentro e sparisce
      float hr = length(p), th = atan(p.y, p.x);
      float deep = smoothstep(.85, .12, hr) * max(mouth * body, smoothstep(.3, .1, hr)) * uShow * vis * smoothstep(.04, .3, uMouth);
      float fold = smoothstep(.5, .85, fbm(vec3(th * 5., hr * 7. + uTime * 1.6 * uSuck, 4.))) * smoothstep(.1, .3, hr);
      col = mix(col, vec3(.0012, .0008, .0012) + vec3(.022, .004, .005) * fold, deep);
      // il fumo dei fantasmi risucchiato: un imbuto che dalla sala sale e si avvita fin dentro la gola (stesso grigio trasparente)
      float wd = .07 + .27 * max(p.x, 0.), fu = p.y / wd + sin(p.x * 4.2 + uTime * 2.6) * .45 * min(p.x, 1.);
      float fn = fbm(vec3(p.x * 2.3 + uTime * 1.5, fu * 1.3, uTime * .25)), fn2 = fbm(vec3(p.x * 6. + uTime * 3., fu * 3., 3.));
      float fa = smoothstep(.36, .74, fn * .72 + fn2 * .28) * exp(-fu * fu * .9) * smoothstep(2.9, 1.3, p.x) * smoothstep(.1, .46, hr) * step(0., p.x) * uFlow;
      col = mix(col, vec3(.095, .095, .125) * (.7 + .8 * fn2), min(1., fa * .95) * (1. - uPull));
      // versione Alice: risucchio vero. Imbuto a tromba che si avvita nella gola, filamenti tirati per lungo che accelerano avvicinandosi, linee d'aria che convergono
      if (uPull > 0. && uFlow > 0. && hr < 3.4) {
        float x = max(p.x, 0.), s = hr * hr * .7 + hr * .8, run = s + uTime * 1.9;   // s va come hr^2: a velocita' costante in s, il fumo accelera verso la gola
        float wd = .025 + .08 * x + .13 * x * x, tw = sin(sqrt(hr) * 7.5 + uTime * 3.2) * .55 * smoothstep(.1, .7, hr) * smoothstep(2.2, .6, hr);
        float fu = p.y / wd + tw + (vn(vec3(run * .9, p.y * 2., 1.)) - .5) * .7;
        float str = vn(vec3(fu * 3.1, run * 1.7, .5)) * .68 + vn(vec3(fu * 7.5 + 4., run * 3.1, 2.)) * .32;
        float fil = smoothstep(.45, .8, str), gulp = smoothstep(.3, .75, vn(vec3(run * 2.3, 3., 7.)));
        float env = exp(-fu * fu * .75) * smoothstep(3., 1.7, p.x) * smoothstep(.06, .34, hr) * step(0., p.x);
        float far = smoothstep(.7, 1.9, hr), soft = smoothstep(.34, .76, fn * .7 + fn2 * .3);   // lontano e' ancora fumo morbido, vicino alla gola si tira in fili
        float body_ = env * mix(.2 + .95 * fil, .12 + .55 * soft + .16 * fil, far) * (.6 + .65 * gulp) * (1. + .7 * exp(-pow((hr - .48) * 2.6, 2.)));
        col = mix(col, vec3(.095, .095, .125) * (.7 + mix(.95 * fil, .5 * soft, far) + .25 * gulp), min(1., body_ * 1.05) * uFlow);
        float wa = atan(p.y, x + .001), cone = smoothstep(1.15, .25, abs(wa)) * smoothstep(2.3, 1., hr) * smoothstep(.28, .7, hr) * step(0., p.x);
        float ray = smoothstep(.66, .9, vn(vec3(wa * 17. + tw, s * 1.1 + uTime * 3.4, 9.)));
        col += vec3(.055, .060, .085) * ray * cone * uFlow;
      }
    }
    gl_FragColor = vec4(col * uOpen, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function createHallEclipse({ group, camera, player, controls, audio = null, say, lowQuality = false, tune = {} }) {
  const Tn = { ...ECLIPSE, ...tune };
  const G = { state: 'idle', t: 0, pitch: 0, stats: null, tune: Tn };
  const sigil = createPacmanSigil({ smoke: Tn.smokeDraw }); G.sigil = sigil;
  const clamp = (v) => Math.max(0, Math.min(1, v)), ss = (v) => { v = clamp(v); return v * v * (3 - 2 * v); }, lerp = (a, b, k) => a + (b - a) * k;

  const U = { uTime: { value: 0 }, uOpen: { value: 0 }, uShow: { value: 0 }, uMouth: { value: .03 }, uRad: { value: Tn.radius }, uSuck: { value: 0 }, uFlow: { value: 0 }, uT: { value: -1 }, uMode: { value: 1 }, uPull: { value: Tn.smokeDraw ? 1 : 0 }, uSpot: { value: Array.from({ length: SPOTS }, () => new THREE.Vector3()) }, uC: { value: new THREE.Vector3(0, .5, -.87) } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(45, 32, 20), new THREE.ShaderMaterial({ uniforms: U, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG.replaceAll('MOUTH_AX', Tn.mouthAx.toFixed(3)).replaceAll('SPOTS', String(SPOTS)), side: THREE.BackSide, depthWrite: false, fog: false }));
  sky.name = 'universo'; sky.renderOrder = -10; sky.frustumCulled = false; sky.visible = false; group.add(sky);
  sky.onBeforeRender = () => { U.uTime.value = performance.now() * .001 % 1000; };   // il cielo resta vivo anche quando la scena e' finita

  // il soffitto a blocchi: da chiuso e' un tetto, poi i blocchi si staccano (prima al centro) e salgono nel buio
  const NX = 8, NZ = 29, W = 12 / NX, D = 40 / NZ;   // come la sala vera: 12 x 40 m
  const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(W * 1.01, .28, D * 1.01), new THREE.MeshStandardMaterial({ color: 0x151518, roughness: .95 }), NX * NZ);
  tiles.name = 'soffitto-a-blocchi'; tiles.frustumCulled = false; group.add(tiles);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const T = Array.from({ length: NX * NZ }, (_, i) => { const x = -6 + W * (i % NX + .5), z = -50.35 - D * (Math.floor(i / NX) + .5);
    return { x, z, delay: clamp(Math.hypot(x * 1.6, z + 68) / 30) * .55 + rnd() * .15, up: 10 + rnd() * 16, dx: x * (.2 + rnd() * .5), rx: (rnd() - .5) * 2.4, rz: (rnd() - .5) * 2.4 }; });
  const dummy = new THREE.Object3D();
  let lastRoof = -1;
  let lid = null, snd = null, bitten = false;
  const roof = (k) => {
    if (k < .002) k = 0;   // chiuso e' chiuso: il soffitto intero deve tornare
    if (k === lastRoof) return; lastRoof = k;
    if (lid) { lid.visible = k <= 0; tiles.visible = k > 0; }   // nella sala vera il tetto intero lascia il posto ai blocchi
    for (let i = 0; i < T.length; i++) { const t = T[i], u = clamp((k - t.delay) / .3), e = u * u;
      dummy.position.set(t.x + t.dx * e, Tn.ceilY + .14 + e * t.up, t.z); dummy.rotation.set(t.rx * e, 0, t.rz * e); dummy.scale.setScalar(1 - ss((u - .55) / .45)); dummy.updateMatrix(); tiles.setMatrixAt(i, dummy.matrix); }
    tiles.instanceMatrix.needsUpdate = true;
  };
  roof(0);
  // il soffitto vero della sala (hall.js): i blocchi ne prendono la pietra
  G.openRoof = (ceiling) => { if (!ceiling) return; lid = ceiling; const map = ceiling.material?.map; if (map) { tiles.material.map = map; tiles.material.color.set(0x2a2a2e); tiles.material.needsUpdate = true; } lastRoof = -1; roof(0); };

  let puffs = createSmokePuffs({ parent: group, count: lowQuality ? 34 : 56 }), smoked = 0;
  const E0 = new THREE.Vector3(), C = new THREE.Vector3(), M = new THREE.Vector3(), F = new THREE.Vector3(), P = new THREE.Vector3(), R = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  let A = null, saved = null, yaw0 = 0, pitch0 = 0, fed = false, feedEnd = 0, tr = 0;   // tr: da quanto si sta aprendo il tetto
  const dirAt = (azim, elev, out) => out.set(Math.sin(yaw0 + azim) * -Math.cos(elev), Math.sin(elev), -Math.cos(yaw0 + azim) * Math.cos(elev));
  const owner = { updatePlayer() { camera.position.copy(E0); camera.rotation.set(G.pitch, player.yaw, 0); } };

  // il disegno con il fumo sta esattamente dove comparira' il mostro (stesso centro, grandezza e verso della bocca)
  const at = new THREE.Vector3(), rim = new THREE.Vector3();
  if (Tn.smokeDraw) sigil.place = (w, h) => {
    camera.updateMatrixWorld(); dirAt(0, Tn.elev, C); R.crossVectors(C, UP).normalize(); P.crossVectors(R, C);
    at.copy(E0).addScaledVector(C, Tn.dist); rim.copy(at).addScaledVector(P, Tn.radius * Tn.dist).project(camera); at.project(camera);
    return { cx: (at.x + 1) * w / 2, cy: (1 - at.y) * h / 2, R: Math.hypot((rim.x - at.x) * w / 2, (rim.y - at.y) * h / 2), rot: Math.atan2(-Math.sin(Tn.mouthAx), Math.cos(Tn.mouthAx)) };
  };
  const ask = () => say?.('disegna la bocca del muro. è così che lo chiami.', 6500);
  const startDraw = () => { G.state = 'draw'; sigil.start(() => G.begin()); ask(); };
  G.onHold = (portal) => {
    A = portal; G.state = Tn.smokeDraw ? 'open' : 'draw'; G.t = 0; tr = 0; fed = false; bitten = false; smoked = 0;
    E0.copy(camera.position); yaw0 = player.yaw || 0; pitch0 = G.pitch = player.pitch || 0;
    saved = { frozen: player.frozen, owner: player.motionOwner ?? null, lookOnly: controls?.lookOnly ?? false };
    player.frozen = true; player.speedNow = 0; if (controls) controls.lookOnly = true; player.motionOwner = owner;
    if (Tn.smokeDraw) { dirAt(0, Tn.elev, U.uC.value); U.uT.value = -1; U.uMode.value = 1; sky.visible = true; audio?.swell?.(3.6, .5); }
    else startDraw();
  };
  G.begin = () => {
    if (G.state !== 'draw') return; G.state = 'show'; bitten = false; smoked = 0; U.uT.value = -1; U.uMode.value = 1; sky.visible = true;
    G.t = Tn.smokeDraw ? Tn.arrive - .8 : 0; if (!Tn.smokeDraw) { tr = 0; audio?.swell?.(3.6, .5); }   // col disegno di fumo il mostro si forma subito, dove l'hai tracciato
  };
  // fine: il tetto resta aperto (e il cielo resta) finche' si e' nella stanza; torna solo ricominciando (reset)
  const finish = () => {
    G.state = 'done'; G.pitch = pitch0; roof(1); if (A) A.yearn = 0; U.uShow.value = U.uSuck.value = U.uFlow.value = 0; puffs.clear(); snd?.stop?.(1.4); snd = null;
    if (saved) { player.frozen = saved.frozen; player.motionOwner = saved.owner; if (controls) controls.lookOnly = saved.lookOnly; player.pitch = pitch0; camera.rotation.set(pitch0, yaw0, 0); }
    A?.endHold?.();
  };
  // i punti delle volute: sparsi sul disco, con un ordine che avanza da un lato all'altro (un po' irregolare)
  const smokeAt = new THREE.Vector3(); let tMode = 0;
  const burst = (mode, span, from) => {
    dirAt(0, Tn.elev, C); R.crossVectors(C, UP).normalize(); P.crossVectors(R, C);
    const rad = Tn.radius * Tn.dist, sp = U.uSpot.value;
    for (let i = 0; i < SPOTS; i++) {
      const r = Math.sqrt((i + .5) / SPOTS) * .98, a = i * 2.39996 + mode, x = Math.cos(a) * r, y = Math.sin(a) * r;
      const side = (x * Math.cos(from) + y * Math.sin(from) + 1) / 2;   // 1 = dal lato 'from': parte per primo
      sp[i].set(x, y, (1 - side) * span * .8 + ((i * .618) % 1) * span * .2);
    }
    U.uMode.value = mode; tMode = 0;
    puffs.burst((i, rn) => { const s = sp[i % SPOTS]; return smokeAt.copy(E0).addScaledVector(C, Tn.dist - .6).addScaledVector(R, (s.x + (rn() - .5) * .22) * rad).addScaledVector(P, (s.y + (rn() - .5) * .22) * rad); },
      rad * .6, span, 1.7, (i, rn) => sp[i % SPOTS].z + rn() * .45 - .15);
  };

  G.update = (dt, cameraRef, portal) => {
    if (G.state === 'idle' || G.state === 'done') return;
    A = portal; G.t += dt; sigil.update(dt);
    if (G.state === 'open' || G.state === 'draw') {
      if (!Tn.smokeDraw) return;
      // il tetto si apre e lo sguardo sale; poi i fili di fumo della folla seguono il disegno
      tr += dt; roof(clamp((tr - .6) / Tn.open)); U.uOpen.value = ss(tr / 2.5); A.dim = .6 * ss(tr / Tn.open); G.pitch = lerp(pitch0, Tn.lookUp, ss((tr - .3) / 5));
      if (G.state === 'open') { if (tr >= Tn.drawAt) startDraw(); return; }
      const k = sigil.tr.progress(), in_ = ss((tr - Tn.drawAt) / 2.5);
      U.uFlow.value = in_ * (.3 + .7 * k); A.yearn = in_ * (.4 + .6 * k);
      return;
    }
    if (G.state !== 'show') return;
    tr += dt;
    const t = G.t, tClose = fed ? feedEnd : 1e9, tGo = tClose + 1.5, tEnd = tGo + Tn.vanish + .8;
    roof(clamp((tr - .6) / Tn.open)); U.uOpen.value = ss(tr / 2.5);
    const home = ss((t - (tEnd - 4)) / 4);   // alla fine lo sguardo torna giu' e la sala torna come luce
    A.dim = .6 * ss(tr / Tn.open) * (1 - home);
    G.pitch = lerp(lerp(pitch0, Tn.lookUp, ss((tr - .3) / 5)), pitch0, home);
    // compare e se ne va sul posto, nel fumo
    const arr = ss((t - Tn.arrive) / Tn.appear), away = ss((t - tGo) / Tn.vanish);
    dirAt(0, Tn.elev, U.uC.value);
    if (smoked === 0 && t >= Tn.arrive - .8) { smoked = 1; burst(1, 3.2, Tn.mouthAx + Math.PI); }   // si forma partendo dal dorso
    if (smoked === 1 && fed && t >= tGo - .4) { smoked = 2; burst(2, 3.6, Tn.mouthAx); }          // si disfa partendo dalla bocca
    if (smoked) tMode += dt;
    U.uT.value = smoked ? tMode : -1; U.uShow.value = smoked && away < 1 ? 1 : 0;
    puffs.update(dt, camera);
    const gape = ss((t - Tn.feedAt + 1.6) / 2.4) * (1 - ss((t - tClose) / 1.3));
    const drawn = Tn.smokeDraw ? 1 - ss((t - Tn.arrive + .8) / 3) : 0; A.yearn = drawn;
    U.uFlow.value = fed ? ss((t - Tn.feedAt - 1) / 3) * (1 - ss((t - tClose + 2.5) / 2.5)) : drawn;
    // col disegno di fumo nasce gia' con la forma tracciata (bocca aperta), poi la spalanca e morde
    const rest = Tn.smokeDraw ? .6 : .03;
    U.uMouth.value = lerp(lerp(rest, .71 * (1 + .035 * Math.sin(t * 2.3)), gape), .03, ss((t - tClose) / 1.3)); U.uSuck.value = gape;
    // voce del mostro: lontana, cresce con la bocca e finisce con il morso
    if (!snd && t >= Tn.arrive) snd = audio?.pacman?.([E0.x, 8, E0.z - 24]) || null;
    snd?.drive(gape, .2 * gape, (.3 + .7 * arr) * (1 - away));
    if (fed && !bitten && t >= tClose + 1.1) { bitten = true; snd?.close?.(); audio?.heartbeat?.(1); A.kick = 1; }
    if (!fed && t >= Tn.feedAt) {
      // i fantasmi finiscono in fondo alla gola (il centro della sagoma), entrando dal verso della bocca
      dirAt(0, Tn.elev, C); R.crossVectors(C, UP).normalize(); P.crossVectors(R, C);
      M.copy(E0).addScaledVector(C, Tn.dist);
      F.copy(M).addScaledVector(R, Math.cos(Tn.mouthAx) * Tn.radius * Tn.dist * 2).addScaledVector(P, Math.sin(Tn.mouthAx) * Tn.radius * Tn.dist * 2);
      const r = A.absorb({ mouth: M.toArray(), front: F.toArray(), seconds: Tn.seconds, slow: Tn.slow });
      fed = true; feedEnd = t + r.duration + .6; G.stats = { fed: r.count };
    }
    if (fed && t >= tEnd) finish();
  };
  G.reset = () => {
    snd?.stop?.(.6); snd = null; sigil.stop(); puffs.clear(); if (G.state !== 'idle' && G.state !== 'done' && saved) { player.frozen = saved.frozen; player.motionOwner = saved.owner; }
    G.state = 'idle'; G.t = 0; tr = 0; fed = false; if (A) A.yearn = 0; sky.visible = false; roof(0); U.uShow.value = U.uOpen.value = U.uSuck.value = U.uFlow.value = 0;
  };
  G.prepare = async (renderer, camera_, scene) => { await puffs.ready; const v = sky.visible; sky.visible = true; try { renderer.compile(scene, camera_); } finally { sky.visible = v; } };
  G.dispose = () => { G.reset(); sigil.dispose(); puffs.dispose(); puffs = null; for (const o of [sky, tiles]) { o.geometry.dispose(); o.material.dispose(); group.remove(o); } };
  return G;
}
