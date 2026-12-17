// FUMO BASSO DA TERRA: una chiazza di foschia alta al massimo ~50 cm che sale lenta dal pavimento in un punto preciso (qui: il punto da cui si vede il sigillo intero).
// Stesso atlante di fumo reale e stessi shader del fumo di suor Agnese (js/world/agnese-smoke.js), con una bioluminescenza fredda appena percettibile.
// Una sola draw call (quad istanziati), nessuna allocazione per frame, particelle nel mondo. Riduci movimento: ferma (statico, poche volute). ?fumoterra=0 lo toglie.
import * as THREE from 'three';
import { getMistTexture } from './mist-texture.js';
import { getNoiseTexture } from '../events/drain-presence-flow.js';
import { loadSmokeLookTextures } from '../events/smoke-look.js';
import { SMOKE_VERT, SMOKE_FRAG_ATLAS, SMOKE_FRAG_MIST } from './agnese-smoke.js';

// bioluminescenza fredda +20% rispetto al fumo di Agnese (stessa forma, appena percettibile)
const BIO_FRAG = SMOKE_FRAG_ATLAS.replace('bio * .55', 'bio * .66').replace('bio * a * .16', 'bio * a * .192');

export function createGroundMist({ parent, x, z, y = 0, radius = 1, height = .6, count = 34, opacity = .55, base = .13, seed: seed0 = 7, reduced = false }) {
  const S = { mesh: null, live: 0, loading: Promise.resolve(), center: [x, z], radius, height };
  if (new URLSearchParams(location.search).get('fumoterra') === '0') { S.update = () => {}; S.dispose = () => {}; return S; }
  const N = count, quad = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
  const iPos = new Float32Array(N * 3), iA = new Float32Array(N * 4), iB = new Float32Array(N * 2);
  const aPos = new THREE.InstancedBufferAttribute(iPos, 3).setUsage(THREE.DynamicDrawUsage), aA = new THREE.InstancedBufferAttribute(iA, 4).setUsage(THREE.DynamicDrawUsage), aB = new THREE.InstancedBufferAttribute(iB, 2);
  g.setAttribute('iPos', aPos); g.setAttribute('iA', aA); g.setAttribute('iB', aB); g.instanceCount = N;
  const age = new Float32Array(N).fill(2), dur = new Float32Array(N).fill(1), vy = new Float32Array(N), sw = new Float32Array(N * 3), grow = new Float32Array(N), size0 = new Float32Array(N);
  const u = { uFwd: { value: new THREE.Vector3(0, 0, -1) }, uLight: { value: new THREE.Vector3(0, 0, base) }, uTex: { value: getMistTexture() }, uAtlas: { value: null }, uNoise: { value: getNoiseTexture() }, uTime: { value: 0 }, uOpacity: { value: opacity } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: SMOKE_VERT.replace('vec3(.13, .135, .16)', 'vec3(.5, .52, .58)'),   // piu' chiaro del fumo di Agnese: sul pavimento nero deve leggersi appena
     fragmentShader: SMOKE_FRAG_MIST, transparent: true, depthWrite: false, depthTest: true, fog: false, side: THREE.DoubleSide });
  const mesh = S.mesh = new THREE.Mesh(g, mat); mesh.name = 'fumo-basso'; mesh.frustumCulled = false; mesh.renderOrder = 5; parent.add(mesh);
  S.loading = loadSmokeLookTextures().then((tex) => { if (tex?.atlas) { u.uAtlas.value = tex.atlas; mat.fragmentShader = BIO_FRAG; mat.needsUpdate = true; S.atlas = true; } }).catch(() => {});
  let seed = seed0, time = 0, acc = 0, cursor = 0;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // la vita e la velocita' sono tarate perche' la particella arrivi a ~height proprio quando si dissolve
  const spawn = (i) => {
    const th = rnd() * 6.2832, rr = Math.sqrt(rnd()) * radius;
    iPos[i * 3] = x + Math.cos(th) * rr; iPos[i * 3 + 1] = y + .02 + rnd() * .08; iPos[i * 3 + 2] = z + Math.sin(th) * rr;
    age[i] = 0; dur[i] = 6 + rnd() * 4; vy[i] = height * (.7 + rnd() * .3) / dur[i] * 1.15; grow[i] = .5 + rnd() * .4; size0[i] = .34 + rnd() * .3;
    sw[i * 3] = rnd() * 6.28; sw[i * 3 + 1] = .35 + rnd() * .6; sw[i * 3 + 2] = .025 + rnd() * .05;
    iA[i * 4 + 2] = (rnd() - .5) * 1.6; iA[i * 4 + 3] = .5 + rnd() * .35; iB[i * 2] = rnd(); aB.needsUpdate = true;   // piu' larga che alta: foschia che striscia
  };
  const step = (i, dt) => {
    const a = age[i] += dt / dur[i], ph = sw[i * 3] + time * sw[i * 3 + 1], amp = sw[i * 3 + 2] * (.5 + a);
    iPos[i * 3] += Math.sin(ph) * amp * dt * 2; iPos[i * 3 + 2] += Math.cos(ph * .83 + 1.3) * amp * dt * 2; iPos[i * 3 + 1] += vy[i] * dt * (1 - a * .4);
    iA[i * 4] = a; iA[i * 4 + 1] = size0[i] * (1 + a * grow[i]);
  };
  // fumo gia' presente alla prima comparsa: particelle a eta' diverse
  for (let k = 0; k < N; k++) { spawn(k); const t = rnd() * .9; for (let s = 0; s < 5 && age[k] < t; s++) step(k, Math.max(.02, (t - age[k]) * dur[k] / (5 - s))); }
  S.update = (dt, active = true) => {
    if (!(dt > 0)) return; dt = Math.min(dt, .1);
    mesh.visible = active;
    if (!active) return;
    time += dt; u.uTime.value = time;
    if (reduced) { aPos.needsUpdate = aA.needsUpdate = true; return; }   // statico: nessun movimento
    acc += dt * (N / 8);
    while (acc >= 1) { acc -= 1; for (let k = 0; k < N; k++) { cursor = (cursor + 1) % N; if (age[cursor] >= 1) { spawn(cursor); break; } } }
    let live = 0;
    for (let i = 0; i < N; i++) { if (age[i] >= 1) { iA[i * 4 + 1] = 0; continue; } live++; step(i, dt); }
    S.live = live; aPos.needsUpdate = aA.needsUpdate = true;
  };
  S.dispose = () => { parent.remove(mesh); g.dispose(); mat.dispose(); };
  return S;
}
