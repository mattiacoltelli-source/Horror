// Fumo dalla grata, versione "materia viva". Stessa forma iniziale, stessi occhi, stessa dissoluzione finale
// (stessi tempi e stesse distanze), ma una volta formato il fumo si muove: la posizione della presenza e'
// separata dal moto della materia. Una sola mesh istanziata, nessun modello o caricamento.
//
//  - la regia (CPU) decide solo dove va la presenza (avanzamento lungo il tunnel) e quanto la sagoma e' sciolta;
//  - ogni particella segue quell'avanzamento con un proprio ritardo letto da una breve storia (uHist):
//    i piedi guidano, busto e testa restano indietro, la sagoma si allunga e poi si ricompone;
//  - turbolenza: somma di onde a divergenza nulla (campo "curl" analitico, 5 scale, frequenze incommensurabili);
//  - masse lasciate indietro (residui) che si disperdono sul posto, filamenti che scorrono sul pavimento;
//  - il bordo di ogni batuffolo e' eroso da una texture di rumore: niente dischi riconoscibili.
// Con ?fumo=orig (o "riduci movimento") resta la versione precedente, invariata.
import * as THREE from 'three';
import { getMistTexture } from '../world/mist-texture.js';
import { createDrainGrate, DRAIN_SLOTS, DRAIN_ROTATION } from '../world/drain-grate.js';

const BODY = 128, RESIDUES = 32, STREAKS = 24, COUNT = BODY + RESIDUES + STREAKS, X0 = .3, Z0 = -48.2;   // quasi contro il portone: si vede nascere da lontano
// Distanze: la presenza si e' avvicinata da sola, quindi la dissoluzione parte un po' piu' vicino che nella versione ferma (12 / 6 m).
const FORM_TIME = 3.1, FADE_TIME = 3.2, FADE_START = 11, CLEAR_DISTANCE = 5.5, APPROACH_LEAD = 23;
// Quanto puo' avanzare e quanto deve restare lontana dal giocatore: la dissoluzione finale parte a 12 m, mai prima.
const TRAVEL_MAX = 9.5, MIN_GAP = 12.6, FIRST_MOVE_DISTANCE = 29, LUNGE_MIN_DISTANCE = 9, RESIDUE_LIFE = 3.8;
const HN = 20, HSTEP = .12;                      // storia dell'avanzamento: 20 campioni ogni 0,12 s (2,3 s)
export const REGIONS = [
  [368, 104, 31, 35, -.31, 18], [349, 147, 62, 37, .43, 27],
  [373, 187, 55, 49, -.52, 26], [311, 186, 49, 14, -.61, 12],
  [413, 151, 52, 14, .52, 10], [393, 221, 45, 17, -.76, 12],
  [358, 251, 24, 58, .09, 23],
];
const HEAD = { x: .08, y: 1.91, lag: .4 };

// ---- campo di turbolenza: onde a divergenza nulla (spostamento perpendicolare al vettore d'onda) ----
const WAVES = (() => {
  let sd = 90211; const r = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296);
  const mags = [1.25, 2.05, 3.3, 5.4, 8.6], amps = [.26, .17, .105, .06, .034], omegas = [.41, .57, .83, 1.19, 1.73], out = [];
  for (let j = 0; j < 5; j++) {
    const unit = () => { const v = new THREE.Vector3(r() - .5, r() - .5, r() - .5); return v.lengthSq() < 1e-4 ? v.set(1, 0, 0) : v.normalize(); };
    const k = unit(); let a = unit(); if (Math.abs(a.dot(k)) > .9) a = unit();
    const c = new THREE.Vector3().crossVectors(k, a).normalize();
    out.push({ k: k.multiplyScalar(mags[j]), c, a: amps[j], w: omegas[j], f: r() * Math.PI * 2 });
  }
  return out;
})();
const f5 = (v) => v.toFixed(5);
export const TURB_GLSL = `vec3 turb(vec3 p, float t) {
  vec3 d = vec3(0.0);
  ${WAVES.map(w => `d += vec3(${f5(w.c.x)}, ${f5(w.c.y)}, ${f5(w.c.z)}) * (${f5(w.a)} * sin(dot(vec3(${f5(w.k.x)}, ${f5(w.k.y)}, ${f5(w.k.z)}), p) - ${f5(w.w)} * t + ${f5(w.f)}));`).join('\n  ')}
  return d;
}`;
export function turbulence(x, y, z, t, out) {   // stesso campo, per gli occhi
  let dx = 0, dy = 0, dz = 0;
  for (const w of WAVES) { const s = w.a * Math.sin(w.k.x * x + w.k.y * y + w.k.z * z - w.w * t + w.f); dx += w.c.x * s; dy += w.c.y * s; dz += w.c.z * s; }
  out.x = dx; out.y = dy; out.z = dz; return out;
}

// ---- texture di rumore (una volta, al caricamento): tre campi periodici indipendenti nei canali RGB ----
let noiseTexture = null;
export function getNoiseTexture() {
  if (noiseTexture) return noiseTexture;
  const N = 128, data = new Uint8Array(N * N * 4);
  let sd = 5531; const r = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296);
  const lattice = (n) => Float32Array.from({ length: n * n }, r);
  for (let ch = 0; ch < 3; ch++) {
    const octaves = [[8, .5], [16, .3], [32, .2]].map(([n, w]) => [n, w, lattice(n)]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let v = 0;
      for (const [n, w, g] of octaves) {
        const fx = x / N * n, fy = y / N * n, ix = Math.floor(fx), iy = Math.floor(fy);
        const tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const a = g[iy % n * n + ix % n], b = g[iy % n * n + (ix + 1) % n], c = g[(iy + 1) % n * n + ix % n], d = g[(iy + 1) % n * n + (ix + 1) % n];
        v += w * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      }
      data[(y * N + x) * 4 + ch] = Math.round(Math.min(1, Math.max(0, v)) * 255);
    }
  }
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  noiseTexture = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  noiseTexture.wrapS = noiseTexture.wrapT = THREE.RepeatWrapping; noiseTexture.minFilter = THREE.LinearMipmapLinearFilter; noiseTexture.magFilter = THREE.LinearFilter;
  noiseTexture.generateMipmaps = true; noiseTexture.name = 'rumore-fumo'; noiseTexture.needsUpdate = true;
  return noiseTexture;
}

function eyesStamp() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64;
  const g = c.getContext('2d');
  for (const side of [-1, 1]) {
    g.save(); g.translate(64 + side * 22, 32 - side); g.scale(side, 1);
    const glow = g.createRadialGradient(0, 0, 1, 0, 0, 22);
    glow.addColorStop(0, '#9a202c40'); glow.addColorStop(.45, '#78101d18'); glow.addColorStop(1, '#78101d00');
    g.fillStyle = glow; g.fillRect(-22, -22, 44, 44);
    g.beginPath(); g.moveTo(-9, 2); g.quadraticCurveTo(-1, -1, 10, -5);
    g.quadraticCurveTo(10, 3, 1, 4); g.quadraticCurveTo(-5, 5, -9, 2);
    g.shadowColor = '#7e1725'; g.shadowBlur = 3; g.fillStyle = '#a33240'; g.fill();
    g.shadowBlur = 0; g.fillStyle = '#bb5960'; g.beginPath(); g.ellipse(1, 0, 1.8, .8, 0, 0, Math.PI * 2); g.fill(); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const smooth = (x, a, b) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

// 'at' / 'riseAtZ' / 'name': usati solo per un'istanza di prova piu' vicina al giocatore (Alice); senza opzioni resta tutto com'era.
export function createFlowDrain({ scene, tunnel = null, player, lights, audio, glass, isActive = () => true, lowQuality = false, at = null, riseAtZ = -8, name = 'presenza-dal-tombino' }) {
  const X = at?.x ?? X0, Z = at?.z ?? Z0;
  const group = new THREE.Group(); group.name = name; group.position.set(X, 0, Z); group.visible = false; scene.add(group);
  const D = { group, state: 'wait', t: 0, formed: 0, dissolved: 0, ready: false, variant: 'laya-flow-1', engine: 'flow-2',   // 'variant': la raffinatura Laya (che sostituirebbe lo shader) viene saltata
    pos: { x: X, z: Z }, phase: 'hold', advance: 0, loose: 0 };
  const map = getMistTexture(), noise = getNoiseTexture(), eyeMap = eyesStamp();

  // ---------------- istanze: 128 corpo + 24 residui + 24 filamenti sul pavimento ----------------
  const aTarget = [], aOrigin = [], aA = [], aB = [];
  let seed = 7103;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  for (const [cx, cy, rx, ry, angle, count] of REGIONS) for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2, distance = Math.sqrt(rnd()), x = Math.cos(a) * rx * distance, y = Math.sin(a) * ry * distance;
    const tx = (cx + x * Math.cos(angle) - y * Math.sin(angle) - 360) * .01, ty = Math.max(.035, (303 - cy - x * Math.sin(angle) - y * Math.cos(angle)) * .01), tz = (rnd() - .5) * .34;
    aTarget.push(tx, ty, tz);
    const slot = DRAIN_SLOTS[Math.floor(rnd() * DRAIN_SLOTS.length)];
    aOrigin.push(slot * Math.cos(DRAIN_ROTATION), .026, -slot * Math.sin(DRAIN_ROTATION));
    const h = Math.min(1, ty / 2.1), phase = rnd() * Math.PI * 2;
    aA.push(.34 + rnd() * .55, .11 + rnd() * .09, phase, 0);
    // ritardo: i piedi guidano, busto e testa restano indietro; salita dalla grata dal basso verso l'alto; soglia di scioglimento
    aB.push(Math.max(0, h * .38 + (rnd() - .5) * .14), h * .3 + rnd() * .1, rnd() * .5, 0);
  }
  for (let i = 0; i < RESIDUES; i++) {      // masse lasciate indietro: la posizione di nascita arriva da uRes
    aTarget.push(0, 0, 0); aOrigin.push(0, 0, 0); aA.push(.6 + rnd() * .5, .13 + rnd() * .07, rnd() * Math.PI * 2, 1); aB.push(0, 0, 0, i);
  }
  for (let i = 0; i < STREAKS; i++) {       // correnti sul pavimento: x/z casuali nel corridoio, y bassissima
    aTarget.push((rnd() - .5) * 1.5, rnd(), (rnd() - .5) * 1.4); aOrigin.push(0, 0, 0);
    aA.push(.3 + rnd() * .32, .11 + rnd() * .07, rnd() * Math.PI * 2, 2); aB.push(rnd() * .9, 0, 0, i);
  }
  const plane = new THREE.PlaneGeometry(1, 1), geometry = new THREE.InstancedBufferGeometry();
  geometry.index = plane.index; geometry.setAttribute('position', plane.attributes.position); geometry.setAttribute('uv', plane.attributes.uv);
  geometry.setAttribute('aTarget', new THREE.InstancedBufferAttribute(new Float32Array(aTarget), 3));
  geometry.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(new Float32Array(aOrigin), 3));
  geometry.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(aA), 4));
  geometry.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(aB), 4));
  const bodyOnly = BODY + 16;      // qualita' bassa: corpo + 16 residui, niente filamenti
  geometry.instanceCount = lowQuality || globalThis.__lowQ ? bodyOnly : COUNT;

  let slots = geometry.instanceCount === COUNT ? RESIDUES : 16;   // residui realmente disegnati
  const hist = new Float32Array(HN), residues = Array.from({ length: RESIDUES }, () => new THREE.Vector4(0, 0, 0, -1000));
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uMap: { value: map }, uNoise: { value: noise }, uTime: { value: 0 }, uForm: { value: 0 }, uDissolve: { value: 0 },
    uLoose: { value: 0 }, uSpeed: { value: 0 }, uLat: { value: 0 }, uFrac: { value: 0 },
    uHist: { value: hist }, uRes: { value: residues }, uColor: { value: new THREE.Color(0x7d8e96).multiplyScalar(.8) },
  }]);
  const material = new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, depthTest: true, fog: true,
    vertexShader: `attribute vec3 aTarget, aOrigin; attribute vec4 aA, aB;
      uniform float uTime, uForm, uDissolve, uLoose, uSpeed, uLat, uFrac; uniform float uHist[${HN}]; uniform vec4 uRes[${RESIDUES}];
      varying vec2 vUv; varying float vAlpha, vErode, vSeed, vTint;
      #include <fog_pars_vertex>
      ${TURB_GLSL}
      float hist(float age) {
        if (age <= uFrac) return mix(uHist[0], uHist[1], age / max(uFrac, 0.0001));
        float u = min((age - uFrac) / ${f5(HSTEP)} + 1.0, ${HN - 1}.0 - 0.001);
        int i = int(floor(u)); return mix(uHist[i], uHist[i + 1], fract(u));
      }
      void main() {
        float radius = aA.x, alphaK = aA.y, phase = aA.z, kind = aA.w;
        float h = clamp(aTarget.y / 2.1, 0.0, 1.0);
        float flow = clamp(uSpeed * .5, 0.0, 1.0);
        float delay = clamp(.035 + phase * .022 - h * .075 - clamp(abs(aTarget.x) / .6, 0.0, 1.0) * .025, 0.0, .17);
        float spread = smoothstep(0.0, 1.0, clamp((uDissolve - delay) / (1.0 - delay), 0.0, 1.0));
        float fade = pow(1.0 - spread, 1.55);
        vec3 p; float scale, alpha, erode, aspect = 1.0, lead = 0.0, lo = 0.0, wAlign = 1.0;
        if (kind < .5) {
          // ---- corpo ----
          float rise = smoothstep(aB.y, aB.y + .55, uForm);
          float e = rise * rise * (3.0 - 2.0 * rise), climb = smoothstep(.15, 1.0, rise);
          p = vec3(mix(aOrigin.x, aTarget.x, e), mix(aOrigin.y, aTarget.y, climb), mix(aOrigin.z, aTarget.z, e));
          float s = hist(aB.x), lag = max(0.0, uHist[0] - s);
          p.z += s * rise; p.x += uLat * rise;
          // la salita dalla grata si avvolge in vortici (campana: nulla all'inizio e alla fine)
          p += turb(p, uTime) * (1.7 * 4.0 * rise * (1.0 - rise));
          lo = smoothstep(aB.z, aB.z + .45, uLoose) * rise;
          float gust = .5 + .5 * sin(uTime * .31 + phase * 2.0) * sin(uTime * .173 + phase);
          float w = .55 + .45 * smoothstep(.1, .45, h) * (1.0 - .35 * smoothstep(.8, 1.0, h));
          p += turb(p, uTime * 2.4) * ((.22 + .2 * gust) * rise + lo * 1.35 * w);
          // vita da fermo: ogni massa orbita piano su un proprio giro e il corpo respira (sempre in moto, mai fermo)
          float orb = uTime * (.55 + .35 * fract(phase * 2.3)) + phase * 6.1;
          p += vec3(sin(orb) * .13, (.4 + .6 * h) * cos(orb * .83 + phase) * .11 + .06 * sin(uTime * .9 + h * 2.4), cos(orb * 1.17) * .13) * rise * (1.0 - .6 * lo);
          // i piedi si stendono sul pavimento nella direzione del moto e scorrono avanti
          float low = 1.0 - smoothstep(0.0, .55, h);
          p.y = mix(p.y, .05 + .2 * fract(phase * 3.7) + .12 * h, flow * low * .85 * lo);
          wAlign = .25 + .75 * low;
          lead = flow * low * (.5 + .5 * fract(phase * 5.1)) * clamp(uSpeed * .25, 0.0, 1.0) * .9; p.z += lead;
          scale = mix(.035, radius, rise) * (1.0 + lo * .45 + spread * .95);
          float density = .67 + .09 * sin(uTime * .45 + phase * 1.7 + aTarget.y * 2.2);
          alpha = alphaK * 1.2 * smoothstep(aB.y, aB.y + .22, uForm) * density * (1.0 - .4 * lo) * (1.0 - .55 * smoothstep(.5, 2.0, lag)) * fade;
          erode = .12 + spread * .85 + lo * .42;
          aspect = 1.0 + lo * flow * (.25 + .75 * low);
        } else if (kind < 1.5) {
          // ---- residuo: resta dove e' nato, si espande, sale appena e si scioglie ----
          vec4 R = uRes[int(aB.w)]; float age = uTime - R.w, u = clamp(age / ${f5(RESIDUE_LIFE)}, 0.0, 1.0);
          p = R.xyz + turb(R.xyz + vec3(phase), uTime) * (.35 + 1.1 * u); p.y += age * .05;
          scale = radius * (.9 + u * .9);
          alpha = alphaK * 1.3 * smoothstep(0.0, .12, u) * pow(1.0 - u, 1.4) * step(0.0, age) * step(age, ${f5(RESIDUE_LIFE)}) * fade;
          erode = .22 + u * .7;
        } else {
          // ---- filamento: scorre sul pavimento dietro ai piedi, in vortici stretti ----
          float s = hist(aB.x), lag = max(0.0, uHist[0] - s);
          p = vec3(aTarget.x + uLat, .03 + aTarget.y * .16, aTarget.z * .6 + s + .4 * flow);
          p += turb(p * 1.3, uTime) * (.18 + .5 * flow);
          scale = radius * (.8 + .5 * flow); aspect = 3.2 + 3.0 * flow;
          alpha = alphaK * 1.5 * flow * flow * smoothstep(.98, 1.0, uForm) * (1.0 - smoothstep(.2, 1.4, lag)) * fade;
          erode = .35 + (1.0 - flow) * .3;
        }
        // contenimento: dentro il corridoio e sotto il soffitto
        float lx = p.x + ${X}; lx = clamp(lx, -1.25, 1.25); p.x = lx - ${X};
        p.y = clamp(p.y, .03, 2.5);
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        alpha *= smoothstep(.35, 1.5, -mvPosition.z);
        // quad orientato lungo la direzione di avanzamento proiettata (+z in vista) quando scorre
        vec2 fv = (modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xy; float fl = length(fv);
        vec2 dir = fl > .08 ? fv / fl : vec2(0.0, -1.0);
        float spin = (phase - 3.14159) * .16 + uTime * (.09 + .05 * sin(phase));
        float ang = kind < .5 ? mix(spin, atan(dir.y, dir.x), clamp(flow * lo * 1.6, 0.0, 1.0) * wAlign) : atan(dir.y, dir.x) + (phase - 3.14159) * .1;
        float cs = cos(ang), sn = sin(ang);
        vec2 quad = position.xy * vec2(aspect * (1.0 + spread * .85), 1.0 + spread * .4) * scale;
        mvPosition.xy += mat2(cs, -sn, sn, cs) * quad;
        gl_Position = projectionMatrix * mvPosition;
        vUv = uv; vAlpha = alpha; vErode = clamp(erode, 0.0, 1.0); vSeed = fract(phase * .159 + aB.w * .173);
        vTint = .8 + .4 * fract(phase * 7.3) + .1 * h;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D uMap, uNoise; uniform vec3 uColor; uniform float uTime;
      varying vec2 vUv; varying float vAlpha, vErode, vSeed, vTint;
      #include <fog_pars_fragment>
      void main() {
        // il bordo non e' mai un disco: la texture viene piegata dal rumore e poi erosa con una soglia
        vec4 n = texture2D(uNoise, vUv * .7 + vec2(vSeed * 7.1, vSeed * 3.3) + vec2(uTime * .03, -uTime * .045));
        vec2 w = (n.gb - .5) * (.30 + .35 * vErode);
        float m = texture2D(uMap, vUv + w).a, c = n.r;
        float a = m * smoothstep(vErode - .28, vErode + .22, c * .8 + m * .45);
        if (a * vAlpha < .003) discard;
        // densita' interna: le zone rade sono piu' scure, il fumo ha un nucleo e dei vuoti (niente velo uniforme)
        gl_FragColor = vec4(uColor * vTint * mix(.5, 1.18, c), a * vAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const cloud = new THREE.Mesh(geometry, material); cloud.name = 'fumo-istanzato'; cloud.frustumCulled = false; group.add(cloud);

  // ---------------- occhi: nel fumo, non davanti ----------------
  const eyeUniforms = { uNoise: { value: noise }, uLoss: { value: 0 }, uTimeEye: { value: 0 }, uVeil: { value: 0 } };
  const eyeMaterial = new THREE.SpriteMaterial({ map: eyeMap, color: new THREE.Color(.85, .85, .85), transparent: true, opacity: 0, depthWrite: false, depthTest: true, fog: false });
  eyeMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, eyeUniforms);
    shader.fragmentShader = 'uniform sampler2D uNoise; uniform float uLoss, uTimeEye, uVeil;\n' + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      // un velo di fumo che passa davanti: velature irregolari, mai un occhio nitido e fisso
      float veil = texture2D(uNoise, vMapUv * vec2(.9, 1.4) + vec2(uTimeEye * .027, -uTimeEye * .019)).r;
      diffuseColor.a *= mix(1.0, smoothstep(.25, .72, veil + .12), uVeil);
      float leftLoss = smoothstep(.26, .64, uLoss), rightLoss = smoothstep(.33, .72, uLoss);
      diffuseColor.a *= 1.0 - mix(leftLoss, rightLoss, step(.5, vMapUv.x));`);
  };
  eyeMaterial.customProgramCacheKey = () => 'drain-flow-eye-1';
  const eyes = new THREE.Sprite(eyeMaterial); eyes.name = 'occhi-nel-fumo'; eyes.position.set(HEAD.x, HEAD.y, 0); eyes.scale.set(.44, .22, 1);
  eyes.renderOrder = -1;   // prima del fumo: i filamenti che passano davanti li velano
  group.add(eyes);
  const grate = createDrainGrate(); grate.position.set(X, 0, Z); grate.visible = !!tunnel;
  (tunnel || scene).add(grate); D.grate = grate;

  // ---------------- regia del movimento ----------------
  const dirRnd = (() => { let sd = 4417; return () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296); })();
  let elapsed = 0, eyeAge = 0, wind = null, breath = null, advance = 0, frac = 0, lastSample = 0, lat = 0, speed = 0, loose = 0, looseTarget = 0, lastKind = 'start', moves = 0, closing = 0, lastMove = '', prevPz = null, eyeLast = 0, audioClock = 0;
  const act = { kind: 'hold', t: 0, dur: 1.7, wait: 0, dist: 0, from: 0, move: 0 };
  const tmp = { x: 0, y: 0, z: 0 };
  const histAt = (age) => {   // stessa lettura della storia fatta dallo shader
    if (age <= frac) return hist[0] + (hist[1] - hist[0]) * (age / Math.max(frac, 1e-4));
    const u = Math.min((age - frac) / HSTEP + 1, HN - 1.001), i = Math.floor(u), f = u - i;
    return hist[i] + (hist[i + 1] - hist[i]) * f;
  };
  const idleDrift = () => .16 * Math.sin(elapsed * .43 + .7) + .09 * Math.sin(elapsed * .97 + 2.1);   // deriva lenta continua, anche da fermo
  const creatureDistance = (px, pz) => Math.hypot(px - (X + lat), pz - (Z + histAt(.22)));
  const begin = (kind, dur, dist = 0) => { act.kind = kind; act.t = 0; act.dur = dur; act.dist = dist; act.from = advance; act.wait = 0; act.move = 0; lastKind = kind; };
  const next = (playerX, playerZ) => {
    if (D.state === 'dissolving') return begin('hold', 99);   // gia' in dissolvenza: niente nuovi spostamenti
    // pausa dopo ogni spostamento: la sagoma ha il tempo di ricomporsi
    if (lastKind === 'surge' || lastKind === 'creep') return begin('hold', lastKind === 'surge' ? 2.0 + dirRnd() * 1.5 : 1.1 + dirRnd() * 1.1);
    const wantSurge = moves === 0 || lastMove === 'creep';   // scatti e lente avanzate si alternano
    const away = creatureDistance(playerX, playerZ);
    let room = Math.min(TRAVEL_MAX - advance, away - MIN_GAP), lunge = false;
    // Il giocatore cammina senza fermarsi e non c'e' piu' spazio per uno spostamento calmo: l'ultimo scatto verso di lui,
    // mentre la dissoluzione gia' comincia (si scioglie arrivando, mai a meno di 9 m prima di sparire).
    if (room < .8 && closing > .4 && TRAVEL_MAX - advance > .8 && away > LUNGE_MIN_DISTANCE + .8) { lunge = true; room = Math.min(TRAVEL_MAX - advance, away - LUNGE_MIN_DISTANCE); }
    const dist = lunge || wantSurge ? 2.4 + dirRnd() * 1.0 : .9 + dirRnd() * .7;
    if (room < .8) return begin('hold', 1.2 + dirRnd() * 1.2);   // troppo vicino o gia' arrivata: ferma, osserva
    moves++; lastMove = lunge || wantSurge ? 'surge' : 'creep';
    begin(lunge || wantSurge ? 'surge' : 'creep', lunge || wantSurge ? 1.45 + dirRnd() * .55 : 2.8 + dirRnd() * 1.6, Math.min(dist, room));
    if (lunge || wantSurge) act.wait = lunge ? .45 : .6;   // prima perde la forma, ferma, poi scatta
  };
  const stepDirector = (dt, px, pz) => {
    act.t += dt; let v = 0;
    if (act.kind === 'hold') {
      looseTarget = .06 + .05 * Math.sin(elapsed * .7) * Math.sin(elapsed * .31 + 1);
      // il primo spostamento aspetta che il giocatore sia abbastanza vicino da vederlo nel buio
      if (act.t >= act.dur && (moves > 0 || creatureDistance(px, pz) < FIRST_MOVE_DISTANCE || D.state === 'dissolving')) next(px, pz);
    } else if (act.kind === 'creep') {
      const u = Math.min(1, act.t / act.dur);
      // avanza a strappi lenti, mai a velocita' costante
      const e = smooth(u, 0, 1), swell = .035 * Math.sin(u * 6.2 + 1.1) * Math.sin(u * Math.PI);   // la velocita' non cambia mai bruscamente
      const pos = act.dist * Math.max(0, Math.min(1, e + swell));
      v = (act.from + pos - advance) / Math.max(dt, 1e-3); advance = act.from + pos; looseTarget = .3 + .15 * Math.sin(u * 7.1);
      if (u >= 1) next(px, pz);
    } else {   // surge
      looseTarget = 1;
      if (act.t < act.wait) { /* si scioglie da fermo */ } else {
        act.move += dt; const u = Math.min(1, act.move / act.dur);
        const e = u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;   // parte piano, poi uno scatto, poi si spegne
        v = (act.from + act.dist * e - advance) / Math.max(dt, 1e-3); advance = act.from + act.dist * e;
        if (u >= 1) next(px, pz);
      }
    }
    speed += (v - speed) * (1 - Math.exp(-dt / .18));
    loose += (looseTarget - loose) * (1 - Math.exp(-dt / (looseTarget > loose ? .38 : .7)));
    lat = .24 * Math.sin(elapsed * .21 + 1.3) * Math.sin(elapsed * .113) + .1 * Math.sin(elapsed * .47);
  };
  const emit = (dt) => {   // masse lasciate indietro: nascono dove il corpo e' adesso
    // pochi residui, che durano: l'anello di slot si riusa solo dopo la loro vita (RESIDUE_LIFE)
    const rate = (act.kind === 'surge' ? (act.t < act.wait ? 2.2 : 6) : act.kind === 'creep' ? 1.6 : (loose > .25 ? 1 : .55)) * (slots / RESIDUES) * (D.tune?.emit ?? 1);   // D.tune: ritocchi opzionali del laboratorio (creature-tuning.js); senza, vale 1 e nulla cambia
    emit.acc += rate * dt;
    while (emit.acc >= 1) {
      emit.acc -= 1; const slot = emit.slot = (emit.slot + 1) % slots, i = Math.floor(rnd() * BODY) * 3, j = i / 3;
      const lag = aB[j * 4], s = histAt(lag), r = residues[slot];
      turbulence(aTarget[i] + lat, aTarget[i + 1], aTarget[i + 2] + s, elapsed, tmp);
      r.set(aTarget[i] + lat + tmp.x * .5, Math.max(.05, aTarget[i + 1] + tmp.y * .5), aTarget[i + 2] + s + tmp.z * .5, elapsed);
    }
  };
  emit.acc = 0; emit.slot = 0;
  const sampleHistory = (dt) => {
    const pos = advance + idleDrift(); hist[0] = pos; frac += dt;
    if (frac >= HSTEP) {
      const over = frac - HSTEP, back = dt > 0 ? over / dt : 0, atTick = pos - (pos - lastSample) * back;
      for (let k = HN - 1; k >= 2; k--) hist[k] = hist[k - 1];
      hist[1] = atTick; frac = over;
    }
    lastSample = pos;
  };
  const stop = () => { wind?.stop(.25); wind = null; breath?.stop(1.4); breath = null; };
  D.prepare = async (renderer, camera) => {
    if (D.ready) return;
    for (const texture of [map, noise, eyeMap]) renderer.initTexture?.(texture);
    const visible = group.visible, grateVisible = grate.visible; let preparation;
    try {
      group.visible = grate.visible = true;
      const subset = new THREE.Group(); subset.children = [group, grate];
      preparation = renderer.compileAsync?.(subset, camera, scene);
    } finally { group.visible = visible; grate.visible = grateVisible; }
    await preparation; D.ready = true;
  };
  // di nuovo in fondo, come se non si fosse ancora mossa: la richiama chi torna dal budello, cosi' la rivede nascere e avvicinarsi
  D.reset = () => {
    if (D.state === 'wait' || D.state === 'gone') return;   // gia' dissolta resta dissolta
    stop(); if (lights.lamps[3]) lights.lamp(3, 'on');
    D.state = 'wait'; D.t = D.formed = D.dissolved = D.advance = D.loose = 0; D.phase = 'hold'; D.pos.x = X; D.pos.z = Z; group.visible = false; eyeMaterial.opacity = 0;
    eyeAge = advance = frac = lastSample = lat = speed = loose = looseTarget = moves = closing = eyeLast = 0; lastKind = 'start'; lastMove = ''; prevPz = null;
    Object.assign(act, { kind: 'hold', t: 0, dur: 1.7, wait: 0, dist: 0, from: 0, move: 0 }); hist.fill(0); for (const r of residues) r.w = -1000; emit.acc = 0;
  };
  D.update = (dt) => {
    const active = isActive(); grate.visible = !!tunnel || !!active;
    if (!active || D.state === 'gone') { group.visible = false; stop(); return; }
    const px = player.pos.x, pz = player.pos.z, distance = creatureDistance(px, pz);
    if (prevPz !== null && dt > 0) closing += ((prevPz - pz) / dt - closing) * (1 - Math.exp(-dt / .25));
    prevPz = pz;
    if (distance <= CLEAR_DISTANCE || pz < -48.5) {
      if (D.state !== 'wait' && lights.lamps[3]) lights.lamp(3, 'on');
      D.state = 'gone'; D.dissolved = 1; group.visible = false; stop(); return;
    }
    if (!lights.lamps[3]) return;
    if (D.state === 'wait') {
      group.visible = false;
      const glassDone = glass?.done || (glass?.state === 'vanish' && glass.t > .9);
      const passedGlass = pz > Z && distance <= APPROACH_LEAD;
      if (pz < riseAtZ && (glassDone || passedGlass)) {
        D.state = 'rising'; D.t = 0; group.visible = true; wind = audio.wind?.(.09);
        breath = audio.smokeBreath?.([X, 1.2, Z]); breath?.drive(.0, 0, .05);
      } else return;
    }
    elapsed += dt; D.t += dt; group.visible = true;
    lights.lamp(3, 'off');
    const wasRising = D.state === 'rising';
    if (wasRising) {
      D.formed = Math.min(1, D.t / FORM_TIME);
      if (D.formed === 1) { D.state = 'formed'; D.t = 0; begin('hold', 1.4); }
    } else if (D.state === 'formed' && distance < FADE_START) { D.state = 'dissolving'; D.t = 0; }
    if (D.state === 'formed' || D.state === 'dissolving') {
      stepDirector(dt, px, pz);
    }
    if (D.state === 'dissolving') {
      D.dissolved = Math.max(D.dissolved, Math.min(1, D.t / FADE_TIME),
        THREE.MathUtils.clamp((FADE_START - distance) / (FADE_START - CLEAR_DISTANCE), 0, 1));
      if (D.dissolved >= 1) { D.state = 'gone'; group.visible = false; stop(); lights.lamp(3, 'on'); return; }
    }
    sampleHistory(dt); emit(dt);
    uniforms.uTime.value = elapsed; uniforms.uForm.value = D.formed; uniforms.uDissolve.value = D.dissolved;
    uniforms.uLoose.value = loose; uniforms.uSpeed.value = speed; uniforms.uLat.value = lat; uniforms.uFrac.value = frac;
    D.advance = advance; D.loose = loose; D.phase = act.kind; D.pos.x = X + lat; D.pos.z = Z + histAt(.22);
    // gli occhi stanno nella testa: seguono il suo ritardo e il suo vortice locale, e si perdono con la sagoma
    const hs = histAt(HEAD.lag), amp = .22 + .2 * (.5 + .5 * Math.sin(elapsed * .31 + 2) * Math.sin(elapsed * .173 + 1)) + loose * 1.35 * .8;
    turbulence(HEAD.x + lat, HEAD.y, hs, elapsed * 2.4, tmp);
    // gli occhi restano all'altezza della testa: il vortice li sposta di lato e in profondita', poco in verticale
    eyes.position.set(HEAD.x + lat + tmp.x * amp * .55, HEAD.y + Math.max(-.025, Math.min(.08, tmp.y * amp * .55)), hs + tmp.z * amp * .55);
    if (D.formed === 1 && !wasRising) eyeAge += dt;
    const face = smooth(eyeAge, .15, .75), breathe = .56 + .16 * Math.sin(elapsed * .83);
    // a tratti il fumo li copre da solo: sparizioni lunghe e irregolari, senza periodo
    const g = Math.sin(elapsed * .41 + 1.3) + .8 * Math.sin(elapsed * .173 + .4) + .6 * Math.sin(elapsed * .097 + 2.2), gate = smooth(g, -1.15, -.45);
    let eyeOpacity = face * breathe * gate * (1 - smooth(loose, .22, .7)) * (1 - smooth(D.dissolved, .18, .95));
    if (D.state === 'dissolving') eyeOpacity = Math.min(eyeOpacity, eyeLast);   // mentre si scioglie, gli occhi possono solo spegnersi
    eyeLast = eyeOpacity; eyeMaterial.opacity = eyeOpacity;
    eyeUniforms.uLoss.value = Math.max(D.dissolved, smooth(loose, .35, 1) * .85); eyeUniforms.uTimeEye.value = elapsed; eyeUniforms.uVeil.value = .35 + .5 * loose;
    if (globalThis.__lowQ && geometry.instanceCount > bodyOnly) { geometry.instanceCount = bodyOnly; slots = 16; }   // qualita' adattiva: via i filamenti
    audioClock += dt;
    if (breath && audioClock > .1) {
      audioClock = 0;
      const rush = Math.min(1, Math.abs(speed) * .35), presence = smooth(D.formed, .2, 1) * (1 - smooth(D.dissolved, .2, 1));
      breath.set(X + lat, 1.0, Z + hs); breath.drive(.45 * presence * (.5 + .5 * (1 - loose * .4)) + .3 * rush * presence, rush);
    }
  };
  Object.defineProperty(D, 'holdNarration', { get: () => {
    if (!group.visible) return false;
    const x = eyes.position.x + X - player.pos.x, y = 1.3 - player.pos.y, z = eyes.position.z + Z - player.pos.z, f = player.forward;
    return (x * f.x + y * f.y + z * f.z) / Math.hypot(x, y, z) > .5;
  } });
  D.metrics = { instances: COUNT, triangles: COUNT * 2 + 2 + grate.geometry.index.count / 3, maxDrawCalls: 3 };
  D.debug = { hist, residues, act, get loose() { return loose; }, get speed() { return speed; }, uniforms, eyes };
  return D;
}
