// L'ABISSO (tutte le versioni; ?abisso=0 lo spegne). In fondo al budello la bocca si apre, tutto diventa bianco e per pochi secondi si e'
// nello spazio davanti a un essere cosmico: una cattedrale di carne con un buco nero al posto del cuore. Lo vedi lontano, a occhi chiusi;
// i tentacoli si srotolano, gli occhi si aprono uno alla volta (quello in cima per ultimo), si avvicina e il buco nero ti riporta indietro.
// Scena a parte (nessuna luce, solo immagini e shader), disegnata al posto del gioco finche' dura. Non ci si muove ma ci si guarda intorno.
// Immagini in assets/tex/abisso: corpo (con il buco e i monconi), occhio (palpebre finte nello shader). I tentacoli sono 3D e hanno la pelle del corpo.
import * as THREE from 'three';
import { sharedSpaceSky, spaceSkyMaterial } from '../world/shared-space-sky.js';
import { createTentacles } from '../world/abisso-tentacoli.js';

const TEX = (n) => `assets/tex/abisso/${n}.webp`;
const DIM = .6;   // quanto e' cupo l'essere (tutto insieme: corpo, occhi, tentacoli); 1 = colori pieni
const DUR = 13.5, W = 40, PXU = W / 1024, HOLE_PX = [510, 525], HOLE_R = 82;
const ss = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b), lerp = THREE.MathUtils.lerp;
const at = (x, y) => [(x - 512) * PXU, (512 - y) * PXU];                                    // pixel del corpo -> unita' della scena
const HX = at(...HOLE_PX)[0], HY = at(...HOLE_PX)[1];
const bulge = (x, y) => 4.5 * Math.sqrt(Math.max(0, 1 - ((x - HX) ** 2 + (y + 1) ** 2) / 330));   // il corpo non e' un cartone: il centro viene avanti

// occhi dipinti sul corpo: centro (pixel), mezzo asse lungo, angolo, quando si aprono
const EYES = [[405, 663, 13, 100, 3.3], [626, 349, 18, 110, 3.9], [737, 493, 19, -25, 4.5], [387, 371, 19, 65, 5.1], [284, 504, 30, -45, 5.8], [512, 296, 33, 90, 7.0]];
const BODY_FS = `
  uniform sampler2D uMap; uniform float uTime, uDim; varying vec2 vUv;
  void main() {
    vec4 t = texture2D(uMap, vUv); if (t.a < .35) discard;
    vec2 px = vec2(vUv.x, 1.0 - vUv.y) * 1024.0, d = px - vec2(${HOLE_PX[0]}.0, ${HOLE_PX[1]}.0); float r = length(d) / ${HOLE_R}.0;
    vec3 col = t.rgb;
    // il vortice gira: due copie ruotate che si danno il cambio, solo sul gas chiaro intorno al buco
    float lum = dot(col, vec3(.3, .5, .2)), m = smoothstep(2.9, 1.5, r) * smoothstep(.22, .5, lum) * step(1.0, r);
    if (m > .001) {
      float k = 1.7 / pow(max(r, 1.0), 1.5), p0 = fract(uTime * .22), p1 = fract(p0 + .5), w = abs(p0 * 2.0 - 1.0);
      float a0 = (p0 - .5) * k, a1 = (p1 - .5) * k;
      vec2 q0 = mat2(cos(a0), sin(a0), -sin(a0), cos(a0)) * d, q1 = mat2(cos(a1), sin(a1), -sin(a1), cos(a1)) * d;
      vec3 c0 = texture2D(uMap, vec2(.0, 1.0) + vec2(1.0, -1.0) * (q0 + vec2(${HOLE_PX[0]}.0, ${HOLE_PX[1]}.0)) / 1024.0).rgb;
      vec3 c1 = texture2D(uMap, vec2(.0, 1.0) + vec2(1.0, -1.0) * (q1 + vec2(${HOLE_PX[0]}.0, ${HOLE_PX[1]}.0)) / 1024.0).rgb;
      col = mix(col, mix(c0, c1, w) * 1.08, m);
    }
    float vein = smoothstep(.06, .2, col.r - col.g) * (1.0 - smoothstep(.55, .8, lum));
    col += vein * vec3(.22, .04, .2) * pow(.5 + .5 * sin(uTime * 2.2 - length(d) * .03), 3.0);
    col *= .9 + .1 * smoothstep(1.0, 3.0, r);
    col += vec3(.75, .62, 1.0) * exp(-pow((r - 1.1) / .07, 2.0)) * (.35 + .2 * sin(uTime * 3.0 + atan(d.y, d.x) * 3.0));
    col = mix(col, vec3(0.0), smoothstep(1.04, .97, r));
    gl_FragColor = vec4(col * uDim, 1.0);
  }`;

// occhio: la palpebra e' la pelle della foto tirata giu' (o su) sopra la mandorla
const EYE_FS = `
  uniform sampler2D uMap; uniform float uOpen, uTime, uDim; uniform vec2 uLook; varying vec2 vUv;
  void main() {
    vec2 p = vec2(vUv.x, 1.0 - vUv.y) * 1024.0;
    float u = (p.x - 485.0) / 390.0, k = max(0.0, 1.0 - u * u), yc = 575.0;
    float edge = length((p - vec2(490.0, 540.0)) / vec2(500.0, 350.0)); if (edge > 1.0) discard;
    float up = p.y < yc ? 1.0 : 0.0, h = (up > .5 ? 250.0 : 145.0) * k, y = p.y - yc, o = uOpen;
    vec3 col = texture2D(uMap, vUv).rgb;
    if (abs(y) < h) {
      float lim = h * o;
      if (abs(y) > lim) {   // coperto: pelle presa da sopra (o sotto) l'occhio
        float ys = y + sign(y) * (h - lim);
        ys += sign(y) * 14.0;
        col = texture2D(uMap, vec2(p.x, 1024.0 - (yc + ys)) / vec2(1024.0) ).rgb * (.72 + .28 * smoothstep(0.0, 60.0, abs(y) - lim));
      } else {
        vec2 q = p - uLook * smoothstep(230.0, 60.0, length(p - vec2(512.0, 520.0)));
        col = texture2D(uMap, vec2(q.x, 1024.0 - q.y) / 1024.0).rgb * (1.08 + .12 * sin(uTime * 2.4));
        col *= .5 + .5 * smoothstep(0.0, 55.0, lim - abs(y));
      }
      col += vec3(.55, .35, .75) * exp(-abs(abs(y) - lim) / 9.0) * .3 * o;
    }
    gl_FragColor = vec4(col * .92 * uDim, smoothstep(1.0, .72, edge));
  }`;

export function createAbisso({ renderer, camera, player, audio, say, low = false }) {
  const A = { active: false, t: 0, ready: false };
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x000004);
  const sc = new THREE.PerspectiveCamera(68, 1, .2, 2500); A.scene = scene; A.camera = sc;
  const being = new THREE.Group(); being.name = 'essere-cosmico'; scene.add(being);
  const clock = { value: 0 }, hole = { value: new THREE.Vector3() };
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const eyes = [];
  let arms = null;
  let sky = null, glow = null, motes = null, snd = null, veil = null, keep = null, pr = 0, said = 0, opened = 0;

  const radial = (stops) => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [k, v] of stops) gr.addColorStop(k, v); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); };

  const build = (body, eye, panorama, skyOk) => {
    sky = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 24), spaceSkyMaterial(panorama)); sky.renderOrder = -10; sky.frustumCulled = false; sky.visible = skyOk; scene.add(sky);

    // un alone viola dietro: la sagoma scura si legge contro lo spazio
    glow = new THREE.Mesh(new THREE.PlaneGeometry(92, 92), new THREE.MeshBasicMaterial({ map: radial([[0, 'rgba(150,110,255,.55)'], [.35, 'rgba(110,60,170,.3)'], [1, 'rgba(40,10,70,0)']]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    glow.position.set(HX, HY, -7); glow.renderOrder = -5; being.add(glow);

    const plane = new THREE.PlaneGeometry(W, W, 48, 48), p = plane.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, bulge(p.getX(i), p.getY(i)));
    const skin = new THREE.Mesh(plane, new THREE.ShaderMaterial({ uniforms: { uMap: { value: body }, uTime: clock, uDim: { value: DIM } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: BODY_FS, fog: false }));
    skin.name = 'essere-corpo'; skin.frustumCulled = false; being.add(skin);

    for (const [x, y, half, deg, when] of EYES) {
      const [ex, ey] = at(x, y), size = half * PXU * 1024 / 390 * 1.22, a = deg * Math.PI / 180;
      // l'angolo e' quello dell'asse lungo; la foto ha l'asse orizzontale e la palpebra di sopra in alto
      const roll = a > Math.PI / 2 ? a - Math.PI : a < -Math.PI / 2 ? a + Math.PI : a;
      const U = { uMap: { value: eye }, uOpen: { value: 0 }, uTime: clock, uDim: { value: DIM }, uLook: { value: new THREE.Vector2() } };
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: EYE_FS, transparent: true, depthWrite: false, fog: false }));
      m.position.set(ex, ey, bulge(ex, ey) + .5); m.rotation.z = roll; m.renderOrder = 4; m.frustumCulled = false; being.add(m);
      eyes.push({ m, U, when, blink: 2.2 + rnd() * 3, big: half > 31 });
    }

    arms = createTentacles({ bodyMap: body, hole, clock, bulge, at, unit: PXU, dim: DIM, low });
    being.add(arms.group);

    // polvere che viene risucchiata nel buco
    const NM = low ? 180 : 340, pts = new Float32Array(NM * 3), from = Array.from({ length: NM }, () => new THREE.Vector3((rnd() - .5) * 110, (rnd() - .5) * 140, -rnd() * 90 - 10));
    motes = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pts, 3)), new THREE.PointsMaterial({ map: radial([[0, '#fff'], [1, 'rgba(255,255,255,0)']]), color: 0xcbb8ff, size: .45, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    motes.frustumCulled = false; motes.userData.from = from; motes.userData.ph = from.map(() => rnd()); scene.add(motes);
  };

  const ring = new THREE.Vector3(), tmp = new THREE.Vector3(), home = new THREE.Vector3(), dive = new THREE.Vector3();
  const pose = (t) => {
    clock.value = t;
    const shake = .16 * ss(6.9, 7.1, t) * (1 - ss(7.5, 8.4, t)), k = ss(10.6, DUR, t) ** 1.7;
    sc.position.set(Math.sin(t * 47) * shake, Math.sin(t * 39) * shake, 0);
    sc.quaternion.copy(camera.quaternion); sc.aspect = camera.aspect; sc.fov = (camera.userData.baseFov || camera.fov) * (1 + .14 * k); sc.updateProjectionMatrix();
    sky.position.copy(sc.position);
    // lontano, poi sempre piu' vicino; alla fine il buco nero ti viene addosso
    home.set(Math.sin(t * .23) * 1.6, 3 + Math.sin(t * .41) * .9 - ss(8, 11, t) * 1.5, -(lerp(168, 112, ss(0, 7.6, t)) - 44 * ss(7.6, 11.4, t)));
    dive.set(-HX, -HY, -4.6 - bulge(HX, HY));
    being.position.copy(home).lerp(dive, k);
    being.rotation.set(Math.sin(t * .31) * .05 * (1 - k), Math.sin(t * .27 + 1) * .14 * (1 - k), Math.sin(t * .19) * .05);
    being.scale.setScalar(1 + .012 * Math.sin(t * 1.4));
    being.updateMatrixWorld();
    hole.value.set(HX, HY, bulge(HX, HY)).applyMatrix4(being.matrixWorld);
    arms.update(t);
    for (const e of eyes) {
      const since = t - e.when, phase = since % e.blink, shut = since > 1.2 && phase < .18 ? Math.sin(phase / .18 * Math.PI) : 0;
      e.U.uOpen.value = ss(0, e.big ? 1.3 : .55, since) * (1 - shut);
      // le pupille ti cercano
      tmp.copy(sc.position); e.m.worldToLocal(tmp); e.U.uLook.value.set(THREE.MathUtils.clamp(tmp.x * 2.2, -60, 60), THREE.MathUtils.clamp(-tmp.y * 2.2, -30, 30));
    }
    const P = motes.geometry.attributes.position, speed = .07 + .28 * ss(8, DUR, t);
    for (const [i, from] of motes.userData.from.entries()) { const q = (motes.userData.ph[i] + t * speed) % 1; ring.copy(from).sub(hole.value).setZ(0).setLength(3.7).add(hole.value); tmp.copy(from).lerp(ring, q * q); P.setXYZ(i, tmp.x, tmp.y, tmp.z); }
    P.needsUpdate = true;
  };

  let failed = false;
  A.prepare = async () => {
    try {
      const loader = new THREE.TextureLoader();
      const load = (n) => loader.loadAsync(TEX(n)).then((t) => { t.anisotropy = low ? 2 : 4; return t; });
      const shared = sharedSpaceSky(), [skyOk, body, eye] = await Promise.all([shared.ready, load('corpo'), load('occhio')]);
      build(body, eye, shared.target.texture, skyOk !== false);
      for (const t of [body, eye]) renderer.initTexture?.(t);
      sc.aspect = camera.aspect; pose(8); renderer.compile(scene, sc); A.ready = true;
    } catch (e) { failed = true; console.warn('abisso', e); }
  };
  // flash: il velo bianco del budello (0..1)
  A.start = (flash) => {
    if (!A.ready || A.active || failed) return false;
    A.active = true; A.t = 0; veil = flash; said = 0; opened = 0; veil(1);
    keep = { speed: player.speedMul }; player.speedMul = 0; player.yaw = 0; player.pitch = 0;
    pr = renderer.getPixelRatio(); renderer.setPixelRatio(Math.min(pr, low ? 1 : 1.5));
    snd = audio.space?.(DUR, 1);
    return true;
  };
  A.update = (dt) => {
    if (!A.active) return;
    const t = A.t += dt;
    pose(Math.min(t, DUR));
    veil(Math.max(1 - ss(.15, 1.5, t), ss(DUR - .75, DUR - .08, t)));
    if (opened < EYES.length && t > EYES[opened][4]) {   // un colpo per ogni occhio; quello in cima e' il peggiore
      const last = opened === EYES.length - 1; opened++;
      if (last) { audio.swell?.(3, .8); audio.heartbeat?.(1); navigator.vibrate?.([80, 50, 140]); } else audio.heartbeat?.(.35 + opened * .08);
    }
    if (said === 0 && t > 2) { said = 1; say('Non è un buco.', 2600); }
    if (said === 1 && t > 5) { said = 2; say('È una bocca.', 2400); }
    if (said === 2 && t > 8.5) { said = 3; say('Ti sta cercando.', 2400); }
    if (t >= DUR) { A.active = false; player.speedMul = keep.speed; player.yaw = 0; player.pitch = 0; renderer.setPixelRatio(pr); snd?.stop?.(.4); snd = null; veil(1); }
  };
  A.render = () => renderer.render(scene, sc);
  return A;
}
