// Fumo che si stacca da suor Agnese: poche volute scure e trasparenti, disegnate con lo stesso atlante di fumo reale della sala e del tunnel
// (js/events/smoke-look.js), non con macchie sintetiche. Nascono dal velo, dal busto e dall'orlo dell'abito, salgono ritorcendosi e si dissolvono.
// Appena lei compare ce n'e' gia' un po' attorno (pre-riscaldamento: niente attesa), e nei filamenti passa qualche bagliore freddo, appena percettibile.
// Una sola draw call (quad istanziati), nessuna allocazione per frame. Le particelle vivono nel MONDO (la scia resta dietro quando lei cammina)
// e sono "illuminate" come lei: si vedono nel cono della torcia, nei lampi e dove c'e' luce. ?fumoagnese=0 e "riduci movimento" lo disattivano.
import * as THREE from 'three';
import { getMistTexture } from './mist-texture.js';
import { getNoiseTexture } from '../events/drain-presence-flow.js';
import { loadSmokeLookTextures } from '../events/smoke-look.js';

export const SMOKE_VERT = `
  attribute vec3 iPos; attribute vec4 iA; attribute vec2 iB;
  uniform vec3 uFwd; uniform vec3 uLight;   // sguardo della camera; x = torcia, y = lampo, z = base
  varying vec2 vUv; varying vec4 vC; varying vec3 vS;
  void main() {
    float life = iA.x, size = iA.y, rot = iA.z, asp = iA.w, seed = iB.x;
    vec3 toP = iPos - cameraPosition; float d = max(.05, length(toP));
    float cs = dot(toP / d, uFwd);
    float cone = smoothstep(.84, .985, cs);                              // ~ SpotLight della torcia (angolo .55, penombra piena)
    float lit = uLight.x * cone * (1.7 / (1.0 + .32 * d)) + uLight.y * (1.0 / (1.0 + .12 * d)) + uLight.z;
    lit = clamp(lit, 0.0, 1.35);
    // billboard rivolto alla camera, appena ruotato (le volute non sono mai perfettamente verticali) e piu' alto che largo
    vec3 rgt = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float c = cos(rot), s = sin(rot); vec2 q = vec2(position.x, position.y * asp);
    vec3 wp = iPos + (rgt * (c * q.x - s * q.y) + up * (s * q.x + c * q.y)) * size;
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
    // inviluppo: nasce in fretta, poi si dissolve lenta; sparisce se troppo vicina alla camera (niente muri di fumo sul viso)
    float env = smoothstep(0., .16, life) * pow(max(0., 1. - life), 1.25);
    float near = smoothstep(.45, 1.5, d);
    vC = vec4(vec3(.13, .135, .16) * (.3 + .7 * lit) + vec3(.05, .032, .014) * uLight.x * cone, env * near * (.12 + .88 * clamp(lit * 1.25, 0., 1.)));
    vUv = position.xy + .5;
    float pick = fract(seed * 7.13); vS = vec3(seed, life, pick < .3 ? 2. : pick < .55 ? 4. : pick < .8 ? 5. : 3.);   // ciuffi, velo, filamenti, turbolento
  }`;

export const SMOKE_FRAG_ATLAS = `
  uniform sampler2D uAtlas, uNoise; uniform float uTime, uOpacity;
  varying vec2 vUv; varying vec4 vC; varying vec3 vS;
  vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
  vec4 tile(float id, vec2 uv) { vec2 o = vec2(mod(id, 3.0), floor(id / 3.0)); return texture2D(uAtlas, (o + clamp(uv, .006, .994)) * vec2(.33333, .5)); }
  void main() {
    if (vC.a < .004) discard;
    float t = uTime, seed = vS.x, life = vS.y;
    vec2 q = vUv - .5;
    q = rot(q, (1.0 - smoothstep(0.0, .6, length(q))) * (1.2 * sin(t * .19 + seed * 40.0) + .5 * sin(t * .43 + seed * 17.0)));   // rotore interno: si avvolge e si svolge
    vec4 n = texture2D(uNoise, q * .8 + vec2(seed * 7.1, seed * 3.3) + vec2(t * .021, -t * .033));
    vec2 w = (n.gb - .5) * .22 + (n.rg - .5) * .08;
    vec2 ua = q + w; ua.x = mix(ua.x, -ua.x, step(.5, fract(seed * 13.7)));
    vec4 A = tile(vS.z, ua + .5);
    float tb = mod(vS.z + 1.0 + floor(fract(seed * 29.3) * 3.0), 6.0);
    vec2 ub = rot(q, 1.3 + seed * 6.0) * 1.35 + w * 1.5 + vec2(sin(t * .07 + seed * 9.0), cos(t * .06 + seed * 5.0)) * .07;
    vec4 B = tile(tb, ub + .5) * (1.0 - smoothstep(.35, .5, max(abs(ub.x), abs(ub.y))));
    float eA = 1.0 - smoothstep(.3, .5, max(abs(ua.x), abs(ua.y)));   // niente bordi rettangolari della tessera
    float m = clamp(A.r * (.45 + .95 * B.r) * 1.25, 0.0, 1.0);
    float fil = max(A.g * .9, B.g * .75 * A.r);
    m = mix(m, clamp(max(m * .5, fil * 1.15 * eA), 0.0, 1.0), .5) * eA;
    float er = .22 + .5 * life;                                              // invecchiando si consuma dai bordi
    float a = m * smoothstep(er - .28, er + .22, n.r * .8 + m * .45);
    a = clamp(a * 1.8, 0.0, 1.0);
    float L = clamp(.85 * fil + (A.b - .45) * 1.5 + .4 * (1.0 - smoothstep(.15, .75, m)), 0.0, 1.0);
    L = smoothstep(.26, 1.05, L);
    vec3 col = mix(vec3(.012, .013, .017), vC.rgb, L);
    // bioluminescenza minima: qualche bagliore freddo nei filamenti sottili, lento e irregolare
    float pulse = .5 + .5 * sin(t * .55 + seed * 31.0 + n.b * 4.0);
    float bio = smoothstep(.5, .9, fil * (.55 + .9 * B.g)) * pulse * pulse * (1.0 - life) * smoothstep(0.0, .2, life);
    col += vec3(.02, .17, .24) * bio * .55;
    float aF = max(a * vC.a, bio * a * .16) * uOpacity;   // uOpacity .65 = 35% piu' trasparente
    if (aF < .006) discard;
    gl_FragColor = vec4(col, aF);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// riserva (offline senza atlante): la vecchia foschia condivisa
export const SMOKE_FRAG_MIST = `
  uniform sampler2D uTex; uniform float uTime, uOpacity;
  varying vec2 vUv; varying vec4 vC; varying vec3 vS;
  void main() {
    if (vC.a < .003) discard;
    float a = texture2D(uTex, vUv).a, b = texture2D(uTex, vec2(vUv.x * 1.6, vUv.y * .7 - uTime * .045 - vS.y * .35) + vec2(vS.x * 7.3, vS.x * 3.1)).a;
    float m = smoothstep(.02, .42, a * (.35 + 1.15 * b));
    gl_FragColor = vec4(vC.rgb * 3.0, vC.a * m * uOpacity);
  }`;

export function createAgneseSmoke({ camera, lights, flash, count = 44, reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false }) {
  const S = { mesh: null, enabled: false, live: 0, loading: Promise.resolve() };
  if (reduced || new URLSearchParams(location.search).get('fumoagnese') === '0') { S.update = S.clear = () => {}; return S; }
  const N = count;
  const quad = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
  const iPos = new Float32Array(N * 3), iA = new Float32Array(N * 4), iB = new Float32Array(N * 2);
  const aPos = new THREE.InstancedBufferAttribute(iPos, 3).setUsage(THREE.DynamicDrawUsage), aA = new THREE.InstancedBufferAttribute(iA, 4).setUsage(THREE.DynamicDrawUsage), aB = new THREE.InstancedBufferAttribute(iB, 2);
  g.setAttribute('iPos', aPos); g.setAttribute('iA', aA); g.setAttribute('iB', aB); g.instanceCount = N;
  // stato per particella (non va alla GPU)
  const age = new Float32Array(N).fill(2), dur = new Float32Array(N).fill(1), vy = new Float32Array(N), sw = new Float32Array(N * 3), ox = new Float32Array(N), oz = new Float32Array(N), grow = new Float32Array(N), base = new Float32Array(N);
  const u = { uFwd: { value: new THREE.Vector3(0, 0, -1) }, uLight: { value: new THREE.Vector3(0, 0, .1) }, uTex: { value: getMistTexture() }, uAtlas: { value: null }, uNoise: { value: getNoiseTexture() }, uTime: { value: 0 }, uOpacity: { value: .65 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: SMOKE_VERT, fragmentShader: SMOKE_FRAG_MIST, transparent: true, depthWrite: false, depthTest: true, fog: false, side: THREE.DoubleSide });
  S.u = u; S.base = .1;
  const mesh = S.mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false;
  // atlante del fumo (condiviso con tunnel e sala, caricato una volta): se manca resta la foschia di riserva
  S.loading = loadSmokeLookTextures().then((tex) => { if (tex?.atlas) { u.uAtlas.value = tex.atlas; mat.fragmentShader = SMOKE_FRAG_ATLAS; mat.needsUpdate = true; S.atlas = true; } }).catch(() => {});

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
    age[i] = 0; dur[i] = 3.4 + rnd() * 2.8; vy[i] = up; grow[i] = gr; base[i] = .26 + rnd() * .2;
    ox[i] = Math.cos(th) * .05; oz[i] = Math.sin(th) * .05;             // deriva verso l'esterno
    sw[i * 3] = rnd() * 6.28; sw[i * 3 + 1] = .5 + rnd() * .9; sw[i * 3 + 2] = .05 + rnd() * .09;   // fase, frequenza, ampiezza dei riccioli
    iA[i * 4 + 2] = (rnd() - .5) * 1.3; iA[i * 4 + 3] = 1.25 + rnd() * .9; iB[i * 2] = rnd(); aB.needsUpdate = true;
  };
  // un passo di vita di una particella (usato dal ciclo e dal pre-riscaldamento)
  const step = (i, dt) => {
    const a = age[i] += dt / dur[i], ph = sw[i * 3] + time * sw[i * 3 + 1], amp = sw[i * 3 + 2] * (.4 + a * 1.4);
    // riccioli: due onde sfasate (come il fumo che si piega salendo), sempre piu' larghe man mano che sale
    iPos[i * 3] += (Math.sin(ph) * amp + ox[i] * a) * dt * 2.2; iPos[i * 3 + 2] += (Math.cos(ph * .83 + 1.3) * amp + oz[i] * a) * dt * 2.2;
    iPos[i * 3 + 1] += vy[i] * dt * (1 - a * .35);
    iA[i * 4] = a; iA[i * 4 + 1] = base[i] * (1 + a * .9 * (1 + grow[i]));
  };
  // pre-riscaldamento: appena lei compare (o si sposta) il fumo e' gia' attorno a lei, con le particelle a eta' diverse
  const prewarm = (mon) => {
    const n = Math.round(N * .72);
    for (let k = 0; k < n; k++) {
      const i = (cursor = (cursor + 1) % N); spawn(i, mon);
      const target = rnd() * .75; for (let s = 0; s < 6 && age[i] < target; s++) step(i, Math.max(.02, (target - age[i]) * dur[i] / (6 - s)));
    }
    acc = 0;
  };
  S.clear = () => { age.fill(2); acc = 0; last.ok = false; mesh.visible = false; S.live = 0; };

  // mon: il gruppo di Agnese · on: e' in scena e visibile · rate: intensita' (0..1.4)
  S.update = (dt, mon, on, rate = 1) => {
    if (!(dt > 0)) return; dt = Math.min(dt, .1);
    if (!on || !mon) { if (S.live) S.clear(); return; }
    // se si e' spostata di colpo (teletrasporto del combattimento) la scia non si stira: via le volute vecchie e nuovo fumo gia' attorno a lei
    const jumped = last.ok && Math.hypot(mon.position.x - last.x, mon.position.z - last.z) > 1.6;
    if (jumped) age.fill(2);
    last.x = mon.position.x; last.z = mon.position.z;
    if (!last.ok || jumped) prewarm(mon);
    last.ok = true;
    time += dt; u.uTime.value = time;
    camera.getWorldDirection(dir); u.uFwd.value.copy(dir);
    const tl = lights?.torch ? Math.min(1.35, Math.max(0, lights.torch.intensity / 32)) : .6, fl = flash ? Math.min(1.4, Math.max(0, flash.intensity / 160)) : 0;
    u.uLight.value.set(tl, fl, S.base);
    acc += dt * (N / 4.6) * rate;                                       // N particelle, vita media ~4.6 s
    let live = 0;
    while (acc >= 1) { acc -= 1; for (let k = 0; k < N; k++) { cursor = (cursor + 1) % N; if (age[cursor] >= 1) { spawn(cursor, mon); break; } } }
    for (let i = 0; i < N; i++) {
      if (age[i] >= 1) { iA[i * 4 + 1] = 0; continue; }
      live++; step(i, dt);
    }
    S.live = live; aPos.needsUpdate = aA.needsUpdate = true; mesh.visible = live > 0;
  };
  return S;
}
