// Fumo che si stacca da suor Agnese: sottili volute che nascono dal velo, dal busto e dall'orlo dell'abito, salgono ritorcendosi
// e si dissolvono. Una sola draw call (quad istanziati), nessuna allocazione per frame, nessun asset da caricare (usa la foschia condivisa).
// Le particelle vivono nel MONDO (la scia resta dietro quando lei cammina) e sono "illuminate" come lei: si vedono solo nel cono della
// torcia e nei lampi, mai da sole nel buio. ?fumoagnese=0 e "riduci movimento" lo disattivano.
import * as THREE from 'three';
import { getMistTexture } from './mist-texture.js';

const VERT = `
  attribute vec3 iPos; attribute vec4 iA; attribute vec2 iB;
  uniform vec3 uFwd; uniform vec3 uLight;   // sguardo della camera; x = torcia, y = lampo, z = base
  varying vec2 vUv; varying vec4 vC; varying vec2 vS;
  void main() {
    float life = iA.x, size = iA.y, rot = iA.z, asp = iA.w;
    vec3 toP = iPos - cameraPosition; float d = max(.05, length(toP));
    float cs = dot(toP / d, uFwd);
    float cone = smoothstep(.84, .985, cs);                              // ~ SpotLight della torcia (angolo .55, penombra piena)
    float lit = uLight.x * cone * (1.7 / (1.0 + .32 * d)) + uLight.y * (1.0 / (1.0 + .12 * d)) + uLight.z;
    lit = clamp(lit, 0.0, 1.35);
    // asse del quad: la verticale, inclinata un poco (filamenti, non macchie); orientato verso la camera sul piano orizzontale
    vec3 vd = toP / d, rgt = normalize(cross(vec3(0., 1., 0.), vd) + vec3(1e-4, 0., 0.));
    vec3 axis = normalize(vec3(0., 1., 0.) + rgt * sin(rot) * .32);
    vec3 wp = iPos + rgt * position.x * size + axis * position.y * size * asp;
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
    // inviluppo: nasce in fretta, poi si dissolve lenta; sparisce se troppo vicina alla camera (niente muri di fumo sul viso)
    float env = smoothstep(0., .12, life) * pow(max(0., 1. - life), 1.35);
    float near = smoothstep(.45, 1.5, d);
    vC = vec4(vec3(.47, .49, .56) * (.35 + .65 * lit) + vec3(.1, .07, .03) * uLight.x * cone, env * near * (.1 + .9 * clamp(lit * 1.3, 0., 1.)));
    vUv = position.xy + .5; vS = vec2(iB.x, life);
  }`;
const FRAG = `
  uniform sampler2D uTex; uniform float uTime, uOpacity;
  varying vec2 vUv; varying vec4 vC; varying vec2 vS;
  void main() {
    if (vC.a < .003) discard;
    vec2 u = vUv, w = vec2(vS.x * 7.3, vS.x * 3.1);
    float a = texture2D(uTex, u).a;
    // frastaglio: una seconda lettura scorre verso l'alto e rompe la sagoma in strisce di fumo
    float b = texture2D(uTex, vec2(u.x * 1.6, u.y * .7 - uTime * .045 - vS.y * .35) + w).a;
    float m = a * (.35 + 1.15 * b);
    m = smoothstep(.02, .42, m);
    gl_FragColor = vec4(vC.rgb, vC.a * m * uOpacity);
  }`;

export function createAgneseSmoke({ camera, lights, flash, count = 56, reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false }) {
  const S = { mesh: null, enabled: false, live: 0 };
  if (reduced || new URLSearchParams(location.search).get('fumoagnese') === '0') { S.update = S.clear = () => {}; return S; }
  const N = count;
  const quad = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
  const iPos = new Float32Array(N * 3), iA = new Float32Array(N * 4), iB = new Float32Array(N * 2);
  const aPos = new THREE.InstancedBufferAttribute(iPos, 3).setUsage(THREE.DynamicDrawUsage), aA = new THREE.InstancedBufferAttribute(iA, 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iPos', aPos); g.setAttribute('iA', aA); g.setAttribute('iB', new THREE.InstancedBufferAttribute(iB, 2)); g.instanceCount = N;
  // stato per particella (non va alla GPU)
  const age = new Float32Array(N).fill(2), dur = new Float32Array(N).fill(1), vy = new Float32Array(N), sw = new Float32Array(N * 3), ox = new Float32Array(N), oz = new Float32Array(N), grow = new Float32Array(N), base = new Float32Array(N);
  const u = { uFwd: { value: new THREE.Vector3(0, 0, -1) }, uLight: { value: new THREE.Vector3(0, 0, .05) }, uTex: { value: getMistTexture() }, uTime: { value: 0 }, uOpacity: { value: 1 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: true, fog: false, side: THREE.DoubleSide });
  S.u = u; S.base = .1;
  const mesh = S.mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false;

  let cursor = 0, acc = 0, time = 0, seed = 1, last = { x: 0, z: 0, ok: false };
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const dir = new THREE.Vector3();
  // punti di emissione lungo la figura (alta ~1.95 m): orlo dell'abito, busto, velo/capo
  const spawn = (i, mon) => {
    const r = rnd(), yaw = mon.rotation.y, th = rnd() * 6.2832;
    let y, rad, up, gr;
    if (r < .34) { y = .05 + rnd() * .3; rad = .32 + rnd() * .2; up = .05 + rnd() * .1; gr = .55; }        // orlo: striscia bassa che si allarga
    else if (r < .7) { y = .4 + rnd() * 1.0; rad = .16 + rnd() * .2; up = .1 + rnd() * .16; gr = .4; }      // busto
    else { y = 1.45 + rnd() * .38; rad = .08 + rnd() * .15; up = .16 + rnd() * .2; gr = .3; }            // velo e capo
    const lx = Math.cos(th) * rad, lz = Math.sin(th) * rad, c = Math.cos(yaw), s = Math.sin(yaw);
    iPos[i * 3] = mon.position.x + lx * c + lz * s; iPos[i * 3 + 1] = y; iPos[i * 3 + 2] = mon.position.z - lx * s + lz * c;
    age[i] = 0; dur[i] = 3.2 + rnd() * 2.6; vy[i] = up; grow[i] = gr; base[i] = .17 + rnd() * .13;
    ox[i] = Math.cos(th) * .05; oz[i] = Math.sin(th) * .05;             // deriva verso l'esterno
    sw[i * 3] = rnd() * 6.28; sw[i * 3 + 1] = .5 + rnd() * .9; sw[i * 3 + 2] = .05 + rnd() * .09;   // fase, frequenza, ampiezza dei riccioli
    iA[i * 4 + 2] = rnd() * 6.28; iA[i * 4 + 3] = 2.2 + rnd() * 1.8; iB[i * 2] = rnd(); g.attributes.iB.needsUpdate = true;
  };
  S.clear = () => { age.fill(2); acc = 0; last.ok = false; mesh.visible = false; S.live = 0; };

  // mon: il gruppo di Agnese · on: e' in scena e visibile · rate: intensita' (0..1.4)
  S.update = (dt, mon, on, rate = 1) => {
    if (!(dt > 0)) return; dt = Math.min(dt, .1);
    if (!on || !mon) { if (S.live) S.clear(); return; }
    // se si e' spostata di colpo (teletrasporto del combattimento) la scia non si stira: via le volute vecchie
    if (last.ok && Math.hypot(mon.position.x - last.x, mon.position.z - last.z) > 1.6) { age.fill(2); acc = 0; }
    last.x = mon.position.x; last.z = mon.position.z; last.ok = true;
    time += dt; u.uTime.value = time;
    camera.getWorldDirection(dir); u.uFwd.value.copy(dir);
    const tl = lights?.torch ? Math.min(1.35, Math.max(0, lights.torch.intensity / 32)) : .6, fl = flash ? Math.min(1.4, Math.max(0, flash.intensity / 160)) : 0;
    u.uLight.value.set(tl, fl, S.base);
    acc += dt * (N / 4.2) * rate;                                       // N particelle, vita media ~3.1 s
    let live = 0;
    while (acc >= 1) { acc -= 1; for (let k = 0; k < N; k++) { cursor = (cursor + 1) % N; if (age[cursor] >= 1) { spawn(cursor, mon); break; } } }
    for (let i = 0; i < N; i++) {
      if (age[i] >= 1) { iA[i * 4 + 1] = 0; continue; }
      live++; const a = age[i] += dt / dur[i], ph = sw[i * 3] + time * sw[i * 3 + 1], amp = sw[i * 3 + 2] * (.4 + a * 1.4);
      // riccioli: due onde sfasate (come il fumo di sigaretta che si piega salendo), sempre piu' larghe man mano che sale
      iPos[i * 3] += (Math.sin(ph) * amp + ox[i] * a) * dt * 2.2; iPos[i * 3 + 2] += (Math.cos(ph * .83 + 1.3) * amp + oz[i] * a) * dt * 2.2;
      iPos[i * 3 + 1] += vy[i] * dt * (1 - a * .35);
      iA[i * 4] = a; iA[i * 4 + 1] = base[i] * (1 + a * 1.1 * (1 + grow[i]));
    }
    S.live = live; aPos.needsUpdate = aA.needsUpdate = true; mesh.visible = live > 0;
  };
  return S;
}
