// L'ABISSO (versione Alice; altrove solo con ?abisso=1, spento con ?abisso=0). In fondo al budello la bocca si apre, tutto diventa bianco e per pochi secondi si e'
// nello spazio davanti a un buco nero: ne escono tentacoli enormi, uno avvolge un pianeta, lo spacca e lo trascina dentro, poi sotto i
// tentacoli si aprono gli occhi, tutti insieme, e si richiudono su di te. Di nuovo bianco: si torna nel corridoio come sempre.
// Scena a parte (nessuna luce, solo shader), disegnata al posto del gioco finche' dura. Non ci si muove ma ci si guarda intorno.
import * as THREE from 'three';
import { sharedSpaceSky, spaceSkyMaterial } from '../world/shared-space-sky.js';

const TEX = (n) => `assets/tex/abisso/${n}.webp`;
const DUR = 12.5, N = 20, HOLE = new THREE.Vector3(0, 16, -120), RS = 14, PLANET = new THREE.Vector3(5, -6, -52), PR = 4.2;
const ss = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b), lerp = THREE.MathUtils.lerp;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const NOISE = `
  float h3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

// --- i tentacoli: punti di passaggio (dal buco nero verso di te), raggio alla base, quando escono ---
const WRAP = Array.from({ length: 9 }, (_, i) => { const a = -.5 + i * .95, r = PR + 1.05 - i * .02; return V(PLANET.x + Math.cos(a) * r, PLANET.y - 2.6 + i * .66, PLANET.z + Math.sin(a) * r); });
const ARMS = [
  { r: 4.6, at: -1.6, eyes: true, pts: [V(-6, 14, -132), V(-24, 18, -106), V(-25, 5, -78), V(-15, -7, -56), V(-9.5, -4, -40), V(-8, 4, -31), V(-10, 10, -28)] },
  { r: 4.8, at: -1.1, eyes: true, pts: [V(8, 15, -132), V(26, 11, -104), V(23, -9, -80), V(13, -4, -60), V(9, 9, -46), V(10, 1, -35), V(6.5, -8, -31)] },
  { r: 5.0, at: -.5, eyes: true, pts: [V(2, 8, -134), V(-12, -15, -112), V(-16, -29, -72), V(-8, -23, -46), V(-1, -18, -35), V(5, -13, -31), V(3.5, -8, -32)] },
  { r: 3.8, at: .3, eyes: true, pts: [V(0, 22, -132), V(12, 38, -102), V(10, 33, -68), V(-2, 24, -50), V(-7, 15, -43), V(-2, 11.5, -41), V(1, 14, -44)] },
  { r: 2.7, at: .2, wrap: true, pts: [V(4, 12, -132), V(21, 6, -98), V(19, -8, -70), ...WRAP] },
  { r: 3.4, at: -2.5, pts: [V(-4, 18, -134), V(-30, 30, -118), V(-40, 10, -112), V(-26, -8, -118), V(-12, -4, -122)] },
  { r: 3.0, at: -2.2, pts: [V(5, 17, -134), V(28, 34, -120), V(40, 18, -110), V(32, -4, -116), V(20, 2, -120)] },
];

// la stessa curva (Catmull-Rom su N punti) sta nello shader e qui, per posare gli occhi sul tentacolo
function curve(P, t, out) {
  const f = THREE.MathUtils.clamp(t, 0, 1) * (N - 1), i = Math.min(Math.floor(f), N - 2), w = f - i, p1 = P[i], p2 = P[i + 1];
  for (const k of ['x', 'y', 'z']) {
    const a = p1[k], b = p2[k], z = i > 0 ? P[i - 1][k] : 2 * a - b, d = i < N - 2 ? P[i + 2][k] : 2 * b - a;
    out[k] = .5 * (2 * a + (b - z) * w + (2 * z - 5 * a + 4 * b - d) * w * w + (-z + 3 * a - 3 * b + d) * w * w * w);
  }
  return out;
}
const radius = (r, u) => r * (.05 + .95 * Math.pow(1 - u, .7));

const TUBE_VS = `
  uniform vec3 uP[${N}], uB[${N}]; uniform float uR, uGrow, uTime, uPh;
  varying vec3 vN, vW, vAlong, vRound; varying vec2 vUv; varying float vBelly;
  vec3 cr(vec3 a0, vec3 p1, vec3 p2, vec3 a3, float w) { return .5 * (2.0 * p1 + (p2 - a0) * w + (2.0 * a0 - 5.0 * p1 + 4.0 * p2 - a3) * w * w + (-a0 + 3.0 * p1 - 3.0 * p2 + a3) * w * w * w); }
  vec3 curveP(float t) { float f = clamp(t, 0.0, 1.0) * ${N - 1}.0; int i = int(min(floor(f), ${N - 2}.0)); float w = f - float(i); vec3 p1 = uP[i], p2 = uP[i + 1];
    return cr(i > 0 ? uP[max(i - 1, 0)] : 2.0 * p1 - p2, p1, p2, i < ${N - 2} ? uP[min(i + 2, ${N - 1})] : 2.0 * p2 - p1, w); }
  vec3 curveB(float t) { float f = clamp(t, 0.0, 1.0) * ${N - 1}.0; int i = int(min(floor(f), ${N - 2}.0)); return mix(uB[i], uB[i + 1], f - float(i)); }
  void main() {
    float u = uv.x, s = u * uGrow, th = uv.y * 6.2831853;
    vec3 C = curveP(s), T = normalize(curveP(s + .006) - curveP(s - .006)), B = curveB(s), n = normalize(B - T * dot(B, T)), m = cross(T, n);
    float r = uR * (.05 + .95 * pow(1.0 - u, .7)) * (1.0 + .06 * sin(u * 55.0 - uTime * 2.4 + uPh)) * (1.0 - .1 * max(cos(th), 0.0)) * smoothstep(1.0, .975, u);
    vec3 dir = n * cos(th) + m * sin(th);
    vec4 w = modelMatrix * vec4(C + dir * r, 1.0); vW = w.xyz; vN = dir; vAlong = T; vRound = m * cos(th) - n * sin(th); vUv = uv; vBelly = cos(th);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const TUBE_FS = `
  uniform sampler2D uSkin, uUnder; uniform float uTime, uRep, uPh; uniform vec3 uHole;
  varying vec3 vN, vW, vAlong, vRound; varying vec2 vUv; varying float vBelly;
  void main() {
    float u = vUv.x, v = uRep * (u + .55 * u * u), belly = smoothstep(.1, .55, vBelly);
    vec2 a = vec2(vUv.y * 2.0, v), b = vec2(vUv.y + .5, v * .5); const vec2 ex = vec2(.005, 0.0), ey = vec2(0.0, .005); const vec3 third = vec3(.333);
    vec3 col = mix(texture2D(uSkin, a).rgb, texture2D(uUnder, b).rgb, belly);
    float h = dot(col, third), hx = dot(mix(texture2D(uSkin, a + ex).rgb, texture2D(uUnder, b + ex).rgb, belly), third), hy = dot(mix(texture2D(uSkin, a + ey).rgb, texture2D(uUnder, b + ey).rgb, belly), third);
    vec3 V = normalize(cameraPosition - vW), N = normalize(normalize(vN) - 3.2 * ((hx - h) * normalize(vRound) + (hy - h) * normalize(vAlong)));   // rilievo dalle pieghe della foto
    vec3 Lh = normalize(uHole - vW), Lf = normalize(vec3(-.45, .5, .75));
    float warm = max(dot(N, Lh), 0.0), fill = max(dot(N, Lf), 0.0), rim = pow(1.0 - max(dot(normalize(vN), V), 0.0), 2.8);
    vec3 c = col * (.2 + warm * vec3(1.0, .7, .5) + fill * vec3(.55, .65, 1.0));
    c += rim * mix(vec3(.16, .1, .42), vec3(.7, .38, .18), smoothstep(0.0, .6, warm)) * .65;
    c += pow(max(dot(reflect(-Lf, N), V), 0.0), 28.0) * vec3(.22, .27, .45);
    float vein = smoothstep(.45, .8, max(col.r, col.b));
    c += vein * mix(vec3(.7, .4, 1.0), vec3(1.0, .7, .3), step(col.b, col.r)) * (.2 + .65 * pow(.5 + .5 * sin(uTime * 3.0 + u * 34.0 + uPh), 4.0));
    gl_FragColor = vec4(c, 1.0);
  }`;

const EYE_FS = `
  uniform sampler2D uEye, uUnder; uniform float uOpen, uTime;
  varying vec2 vP;
  void main() {
    float r = length(vP); if (r > 1.0) discard;
    // chiuso: una ventosa a palpebra presa dalla foto
    float c = cos(-.45), s = sin(-.45); vec2 q = mat2(c, s, -s, c) * vP;
    vec3 col = texture2D(uUnder, vec2(.1924, .8223) + q * .089).rgb * 1.15;
    float ap = uOpen * .5 * max(0.0, 1.0 - vP.x * vP.x / .52), d = abs(vP.y - .015) - ap;
    if (ap > .004) {
      vec3 eye = texture2D(uEye, vec2(.5, .4902) + vP * .252).rgb * (1.05 + .12 * sin(uTime * 2.6));
      eye *= .45 + .55 * smoothstep(0.0, .13, -d);   // l'ombra delle palpebre
      col = mix(col, eye, smoothstep(.02, -.02, d));
      col += vec3(.95, .7, .35) * exp(-abs(d) * 45.0) * .22 * uOpen;
    }
    col += vec3(.1, .07, .22) * smoothstep(.6, 1.0, r);
    gl_FragColor = vec4(col, 1.0);
  }`;

const HOLE_FS = `
  uniform sampler2D uSky; uniform float uT, uRs, uSkyOn; uniform vec3 uC;
  varying vec2 vP; varying vec3 vW;
  ${NOISE}
  float flow(float dr, float a) { a += uT * 3.2 / (dr * sqrt(dr)); vec2 c = vec2(cos(a), sin(a));
    return .6 * n3(vec3(c * dr * 1.7, dr * 3.1)) + .4 * n3(vec3(c * dr * 4.5, dr * 11.0)); }
  vec3 heat(float dr) { return mix(mix(vec3(1.0, .93, .8), vec3(1.0, .46, .1), smoothstep(1.4, 2.4, dr)), vec3(.36, .13, .75), smoothstep(2.3, 3.7, dr)); }
  void main() {
    float r = length(vP), cs = cos(.24), sn = sin(.24); vec2 q = mat2(cs, -sn, sn, cs) * vP;
    float shadow = smoothstep(1.03, .97, r);
    // le stelle dietro si piegano intorno
    vec3 bg = vec3(0.0); float lens = smoothstep(3.6, 1.9, r);
    if (uSkyOn > .5 && lens > .001) {
      vec3 d = normalize(vW - cameraPosition), ax = normalize(uC - cameraPosition), side = normalize(d - ax * dot(d, ax) + 1e-5);
      float th = uRs / length(uC - cameraPosition); vec3 dd = normalize(ax + side * (r - 2.2 / max(r, .6)) * th);
      vec3 k = texture2D(uSky, vec2(fract(atan(dd.z, -dd.x) / 6.2831853), 1.0 - acos(clamp(dd.y, -1.0, 1.0)) / 3.1415927)).rgb;
      bg = mix(vec3(dot(k, vec3(.3, .5, .2))), k, .82) * .86 * lens * (1.0 - shadow);
    }
    vec3 e = vec3(0.0);
    // il disco: la meta' davanti passa sopra l'ombra, quella dietro e' coperta
    float dr = length(vec2(q.x, q.y / .17));
    if (q.y < 0.0 || r > 1.0) { float m = smoothstep(1.3, 1.6, dr) * smoothstep(3.9, 2.1, dr); if (m > 0.0) { float f = flow(dr, atan(q.y / .17, q.x));
      e += heat(dr) * m * pow(.35 + f * 1.25, 2.4) * (1.0 - .5 * q.x / dr); } }
    // la luce del disco dietro, piegata sopra (e poco sotto) l'ombra
    float m2 = smoothstep(1.01, 1.1, r) * smoothstep(1.95, 1.3, r);
    if (m2 > 0.0) { float up = q.y / r, w = smoothstep(-.25, .75, up) + .34 * smoothstep(-.3, -.9, up), a = atan(q.y, q.x), d2 = 1.45 + (r - 1.04) * 2.6;
      e += heat(d2) * m2 * w * pow(.35 + flow(d2, a) * 1.2, 2.2) * .85; }
    e += vec3(1.0, .82, .6) * exp(-pow((r - 1.04) / .022, 2.0)) * .95;
    e += vec3(.3, .12, .5) * exp(-max(r - 1.0, 0.0) * 1.9) * .2 * (1.0 - shadow);
    e *= smoothstep(4.0, 3.2, max(abs(vP.x), abs(vP.y)));
    gl_FragColor = vec4(bg + 1.0 - exp(-e * 1.25), max(shadow, lens * uSkyOn));
  }`;

const PLANET_FS = `
  uniform float uCrack, uTime; uniform vec3 uHole; varying vec3 vP, vN, vW;
  ${NOISE}
  float fbm(vec3 p) { return .55 * n3(p) + .3 * n3(p * 2.3) + .15 * n3(p * 5.1); }
  void main() {
    vec3 N = normalize(vN), V = normalize(cameraPosition - vW), L = normalize(vec3(-.6, .45, .55)), Lh = normalize(uHole - vW);
    float land = smoothstep(.46, .56, fbm(vP * 2.1));
    vec3 col = mix(vec3(.05, .14, .28), mix(vec3(.2, .16, .1), vec3(.36, .3, .24), fbm(vP * 7.0)), land);
    col = mix(col, vec3(.75, .78, .85), smoothstep(.56, .7, fbm(vP * 3.4 + vec3(uTime * .05))) * .7);
    vec3 c = col * (.07 + max(dot(N, L), 0.0) * 1.15 + max(dot(N, Lh), 0.0) * vec3(.9, .5, .25));
    c += vec3(.25, .45, .9) * pow(1.0 - max(dot(N, V), 0.0), 2.5) * .7;
    if (uCrack > .001) { float f = fbm(vP * 2.6 + 11.0), g = fbm(vP * 5.3 + 3.0);
      float lines = max(smoothstep(.055 * uCrack, 0.0, abs(f - .5)), smoothstep(.035 * uCrack, 0.0, abs(g - .52)) * smoothstep(.3, .9, uCrack));
      c = mix(c, c * (1.0 - .5 * uCrack), 1.0 - lines) + mix(vec3(1.0, .3, .04), vec3(1.0, .85, .5), lines) * lines * (1.0 + 1.4 * uCrack);
      c += vec3(1.0, .4, .08) * uCrack * uCrack * .22; }
    gl_FragColor = vec4(c, 1.0);
  }`;

export function createAbisso({ renderer, camera, player, audio, say, low = false }) {
  const A = { active: false, t: 0, ready: false };
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x000004);
  const sc = new THREE.PerspectiveCamera(68, 1, .2, 2500); A.scene = scene; A.camera = sc;
  const loader = new THREE.TextureLoader();
  const load = (n, repeat) => new Promise((res, rej) => { const t = loader.load(TEX(n), () => res(t), undefined, rej); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = low ? 2 : 4; });
  const clock = { value: 0 }, hole = { value: HOLE };
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const arms = [], eyes = [];
  let sky = null, disc = null, planet = null, debris = null, motes = null, debrisDir = [], uSkyOn = { value: 0 }, snd = null, veil = null, keep = null, pr = 0, said = 0;

  const build = (skin, under, eyeTex, panorama, skyOk) => {
    sky = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 24), spaceSkyMaterial(panorama)); sky.renderOrder = -10; sky.frustumCulled = false; sky.visible = skyOk; scene.add(sky);
    uSkyOn.value = skyOk ? 1 : 0;
    const HS = RS * 4;
    disc = new THREE.Mesh(new THREE.PlaneGeometry(HS * 2, HS * 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, premultipliedAlpha: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uSky: { value: panorama }, uT: clock, uRs: { value: RS }, uSkyOn, uC: hole },
      vertexShader: `varying vec2 vP; varying vec3 vW; void main() { vP = position.xy / ${RS.toFixed(1)}; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: HOLE_FS }));
    disc.position.copy(HOLE); disc.frustumCulled = false; disc.renderOrder = 2; scene.add(disc);

    const tube = new THREE.PlaneGeometry(1, 1, low ? 90 : 140, low ? 14 : 22);
    for (const [i, a] of ARMS.entries()) {
      const c = new THREE.CatmullRomCurve3(a.pts, false, 'centripetal'), base = c.getSpacedPoints(N - 1), len = c.getLength();
      // nel tratto avvolto il ventre guarda il pianeta
      const wrapFrom = a.wrap ? base.findIndex((p) => p.distanceTo(PLANET) < PR + 3) : N;
      const U = { uP: { value: base.map((p) => p.clone()) }, uB: { value: base.map(() => V(0, 0, 1)) }, uR: { value: a.r }, uGrow: { value: .4 }, uTime: clock, uPh: { value: i * 2.1 },
        uRep: { value: Math.max(2, Math.round(len / (a.r * 5))) }, uSkin: { value: skin }, uUnder: { value: under }, uHole: hole };
      const m = new THREE.Mesh(tube, new THREE.ShaderMaterial({ uniforms: U, vertexShader: TUBE_VS, fragmentShader: TUBE_FS, fog: false, side: THREE.DoubleSide }));
      m.frustumCulled = false; scene.add(m);
      arms.push({ ...a, i, base, wrapFrom, U });
    }
    const dome = new THREE.PlaneGeometry(2, 2, 14, 14), pos = dome.attributes.position;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); pos.setZ(i, .42 * Math.sqrt(Math.max(0, 1 - x * x - y * y))); }
    for (const a of arms) if (a.eyes) for (const [k, u] of [.36, .48, .59, .69, .775, .85].entries()) {
      const U = { uEye: { value: eyeTex }, uUnder: { value: under }, uOpen: { value: 0 }, uTime: clock };
      const m = new THREE.Mesh(dome, new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: EYE_FS, fog: false }));
      m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m);
      eyes.push({ m, U, a, u: u + (rnd() - .5) * .03, at: 6.5 + rnd() * .9 + k * .06, blink: 1.5 + rnd() * 3, side: (rnd() - .5) * .5 });
    }

    planet = new THREE.Mesh(new THREE.SphereGeometry(PR, 48, 32), new THREE.ShaderMaterial({ uniforms: { uCrack: { value: 0 }, uTime: clock, uHole: hole }, fog: false,
      vertexShader: `varying vec3 vP, vN, vW; void main() { vP = position / ${PR.toFixed(1)}; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: PLANET_FS }));
    planet.position.copy(PLANET); planet.frustumCulled = false; scene.add(planet);
    const rock = new THREE.IcosahedronGeometry(1, 0).toNonIndexed(), rp = rock.attributes.position, shade = [];
    for (let i = 0; i < rp.count; i += 3) { const n = V(0, 0, 0); for (let j = 0; j < 3; j++) n.add(tmp.fromBufferAttribute(rp, i + j)); const l = .12 + 1.1 * Math.max(0, n.normalize().dot(V(-.5, .5, .7).normalize())); for (let j = 0; j < 3; j++) shade.push(l, l, l); }
    for (let i = 0; i < rp.count; i++) { const k = .6 + .8 * Math.abs(Math.sin(rp.getX(i) * 7 + rp.getY(i) * 3)); rp.setXYZ(i, rp.getX(i) * k, rp.getY(i) * k * .7, rp.getZ(i) * k); }   // schegge, non dadi
    rock.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
    debris = new THREE.InstancedMesh(rock, new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, fog: false }), 70); debris.frustumCulled = false; debris.visible = false; scene.add(debris);
    const col = new THREE.Color();
    for (let i = 0; i < 70; i++) { debrisDir.push({ d: V(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize(), v: .4 + rnd(), s: .07 + rnd() ** 3 * .55, lag: rnd() * .5 });
      debris.setColorAt(i, col.setRGB(.5 + rnd() * .5, .2 + rnd() * .2, .06).multiplyScalar(rnd() < .4 ? 1 : .35)); }

    // polvere che viene risucchiata
    const NM = low ? 160 : 300, p = new Float32Array(NM * 3), from = Array.from({ length: NM }, () => V((rnd() - .5) * 90, (rnd() - .5) * 110, -rnd() * 110));
    const dot = document.createElement('canvas'); dot.width = dot.height = 32; const g = dot.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    motes = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3)), new THREE.PointsMaterial({ map: new THREE.CanvasTexture(dot), color: 0xffd9b0, size: .35, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    motes.frustumCulled = false; motes.userData.from = from; motes.userData.ph = from.map(() => rnd()); scene.add(motes);
  };

  const tmp = V(0, 0, 0), C = V(0, 0, 0), T = V(0, 0, 0), Nv = V(0, 0, 0), X = V(0, 0, 0), Y = V(0, 0, 0), Z = V(0, 0, 0), up = V(0, 1, 0), pc = V(0, 0, 0), pull = V(0, 0, 0), mx = new THREE.Matrix4(), one = V(1, 1, 1), qz = new THREE.Quaternion();
  const pose = (t) => {
    clock.value = t;
    // la visuale: ferma, trascinata piano verso il buco, poi sempre piu' forte
    const late = Math.max(0, t - 8.5), shake = .12 * ss(5.2, 5.8, t) * (1 - ss(7.4, 8.4, t));
    sc.position.set(Math.sin(t * .5) * .6 + Math.sin(t * 41) * shake, Math.sin(t * .37) * .4 + Math.sin(t * 33) * shake, -t * .9 - late * late * .9);
    sc.quaternion.copy(camera.quaternion); sc.aspect = camera.aspect; sc.fov = (camera.userData.baseFov || camera.fov) * (1 + .12 * ss(9.5, DUR, t)); sc.updateProjectionMatrix();
    sky.position.copy(sc.position); disc.lookAt(sc.position);
    // il pianeta: stretto, spaccato, trascinato dentro
    const squeeze = ss(4.8, 6.4, t), drag = ss(7, 10.8, t) ** 1.6;
    pc.copy(PLANET).lerp(HOLE, drag * .93); pull.subVectors(pc, PLANET);
    planet.position.copy(pc); planet.scale.set(1 - .13 * squeeze, 1 + .14 * squeeze, 1 - .13 * squeeze).multiplyScalar(1 - .55 * drag); planet.rotation.y = t * .25;
    planet.material.uniforms.uCrack.value = ss(5.2, 7.2, t);
    const burst = ss(6.6, 9.5, t); debris.visible = burst > 0 && t < 11;
    if (debris.visible) {
      for (const [i, d] of debrisDir.entries()) { const k = Math.max(0, burst - d.lag * .4), suck = ss(.45 + d.lag, 1.3 + d.lag * .4, k + drag * .6);
        tmp.copy(PLANET).addScaledVector(d.d, PR + k * d.v * 9).lerp(HOLE, suck * .9);
        mx.compose(tmp, qz.setFromAxisAngle(d.d, t * d.v * 3), X.copy(one).multiplyScalar(d.s * Math.min(1, k * 5) * (1 - suck * .7))); debris.setMatrixAt(i, mx); }
      debris.instanceMatrix.needsUpdate = true;
    }
    // i tentacoli: escono, ondeggiano, si voltano per mostrare il ventre e alla fine si stringono su di te
    const close = ss(8.8, 12, t), turn = 1 - ss(5.6, 7, t);
    for (const a of arms) {
      const U = a.U, out = ss(a.at, a.at + 6, t);
      U.uGrow.value = lerp(a.eyes || a.wrap ? .34 : .6, 1, a.wrap ? ss(.2, 4.9, t) : out);
      for (let j = 0; j < N; j++) {
        const s = j / (N - 1), p = U.uP.value[j].copy(a.base[j]), inWrap = j >= a.wrapFrom;
        const amp = (inWrap ? .12 : 2.3 * s) * (a.wrap && !inWrap ? .6 : 1), w = t * 1.15 - s * 7 + a.i * 1.9;
        p.x += Math.sin(w) * amp; p.y += Math.cos(w * .83 + a.i) * amp; p.z += Math.sin(w * .6 + 2) * amp * .5;
        if (inWrap) {   // le spire si serrano, poi portano via il pianeta
          p.sub(PLANET); p.x *= 1 - .14 * squeeze; p.z *= 1 - .14 * squeeze; p.multiplyScalar(1 - .5 * drag); p.add(pc);
        } else if (a.wrap) p.addScaledVector(pull, ss(.1, a.wrapFrom / (N - 1), s));
        else if (a.eyes) { const k = close * ss(.4, .85, s);   // verso il centro dello sguardo e un po' piu' vicino
          p.x = lerp(p.x, sc.position.x + (p.x - sc.position.x) * .34, k); p.y = lerp(p.y, sc.position.y + (p.y - sc.position.y) * .34, k); p.z = lerp(p.z, sc.position.z - 17 - (j % 3), k); }
        const b = U.uB.value[j];
        if (inWrap) b.subVectors(pc, p).normalize();
        else { b.subVectors(sc.position, p).normalize(); T.subVectors(a.base[Math.min(N - 1, j + 1)], a.base[Math.max(0, j - 1)]).normalize();
          b.applyAxisAngle(T, turn * 2.2 * Math.sin(s * 8 + t * .7 + a.i) * (a.eyes ? 1 : .6)); }
      }
    }
    // gli occhi sul ventre
    for (const e of eyes) {
      const a = e.a, s = e.u * a.U.uGrow.value, P = a.U.uP.value, f = s * (N - 1), i = Math.min(Math.floor(f), N - 2), r = radius(a.r, e.u);
      curve(P, s, C); T.subVectors(curve(P, s + .006, tmp), curve(P, s - .006, X)).normalize();
      Nv.copy(a.U.uB.value[i]).lerp(a.U.uB.value[i + 1], f - i); Nv.addScaledVector(T, -Nv.dot(T)).normalize();
      Nv.applyAxisAngle(T, e.side);
      C.addScaledVector(Nv, r * .84);
      Z.subVectors(sc.position, C).normalize().multiplyScalar(.75).add(Nv).normalize(); X.crossVectors(up, Z).normalize(); Y.crossVectors(Z, X);
      const size = r * 1.02; mx.makeBasis(X.multiplyScalar(size), Y.multiplyScalar(size), Z.multiplyScalar(size)).setPosition(C); e.m.matrix.copy(mx); e.m.matrixWorldNeedsUpdate = true;
      const phase = (t - e.at) % e.blink, shut = t > e.at + .8 && phase < .16 ? Math.sin(phase / .16 * Math.PI) : 0;
      e.U.uOpen.value = ss(e.at, e.at + .55, t) * (1 - shut);
    }
    const P = motes.geometry.attributes.position, speed = .09 + .3 * ss(8, DUR, t);
    for (const [i, from] of motes.userData.from.entries()) { const k = (motes.userData.ph[i] + t * speed) % 1; tmp.copy(from).lerp(HOLE, k * k); P.setXYZ(i, tmp.x, tmp.y, tmp.z); }
    P.needsUpdate = true;
  };

  let failed = false;
  A.prepare = async () => {
    try {
      const shared = sharedSpaceSky(), [skyOk, skin, under, eyeTex] = await Promise.all([shared.ready, load('pelle', true), load('ventose', true), load('occhio')]);
      build(skin, under, eyeTex, shared.target.texture, skyOk !== false);
      for (const t of [skin, under, eyeTex]) renderer.initTexture?.(t);
      sc.aspect = camera.aspect; pose(8); debris.visible = true; renderer.compile(scene, sc); A.ready = true;
    } catch (e) { failed = true; console.warn('abisso', e); }
  };
  // flash: il velo bianco del budello (0..1)
  A.start = (flash) => {
    if (!A.ready || A.active || failed) return false;
    A.active = true; A.t = 0; veil = flash; said = 0; veil(1);
    keep = { speed: player.speedMul }; player.speedMul = 0; player.yaw = 0; player.pitch = 0;
    pr = renderer.getPixelRatio(); renderer.setPixelRatio(Math.min(pr, low ? .85 : 1.1));
    snd = audio.space?.(DUR, 1);
    return true;
  };
  A.update = (dt) => {
    if (!A.active) return;
    const t = A.t += dt;
    pose(Math.min(t, DUR));
    veil(Math.max(1 - ss(.15, 1.5, t), ss(DUR - .9, DUR - .1, t)));
    if (said === 0 && t > 1.7) { said = 1; say('Non è un buco.', 2400, 'urgent'); }
    if (said === 1 && t > 5.6) { said = 2; navigator.vibrate?.([60, 40, 90]); audio.heartbeat?.(.8); }
    if (said === 2 && t > 7.6) { said = 3; say('Ti guardano.', 2400, 'urgent'); navigator.vibrate?.(40); audio.heartbeat?.(1); }
    if (t >= DUR) { A.active = false; player.speedMul = keep.speed; player.yaw = 0; player.pitch = 0; renderer.setPixelRatio(pr); snd?.stop?.(.4); snd = null; veil(1); }
  };
  A.render = () => renderer.render(scene, sc);
  return A;
}
