// LA CATTEDRALE VIVENTE — banco di prova. Una stanza di pietra; in fondo qualcosa e' cresciuto dentro il muro (vene, sacche, un battito)
// e chiude un orifizio con una membrana che si lacera quando ti avvicini. Dentro, un budello storto
// (pieghe, strozzature, sacche, tendini, ossa rotte, sfinteri, occhi) che respira; in fondo la bocca verticale.
// Non fa parte del gioco. Parametri: ?q=low · ?dpr=1 · ?z=-20 (parte da li')
import * as THREE from 'three';

// le immagini sono tutte fatte con Gemini
const TEX = { ossa: '../../assets/tex/organ/ossa.webp', membrana: '../../assets/tex/organ/membrana.webp', pelle: '../../assets/tex/organ/pelle.webp', suolo: '../../assets/tex/organ/suolo.webp', pietra: './tex/pietra.webp', figura: '../../assets/tex/organ/figura.webp', carne: '../../assets/tex/organ/carne.webp', uova: '../../assets/tex/organ/uova.webp', sacche: '../../assets/tex/organ/sacche.webp', filamenti: '../../assets/tex/organ/filamenti.webp', nido: '../../assets/tex/organ/nido.webp' };

const q = new URLSearchParams(location.search), low = q.get('q') === 'low';
const canvas = document.getElementById('c'), st = document.getElementById('st'), goBtn = document.getElementById('go');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.has('dpr') ? +q.get('dpr') : low ? 1.2 : 1.6)); renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x020101); scene.fog = new THREE.FogExp2(0x050202, .075);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, .05, 60); camera.rotation.order = 'YXZ';

const MOUTH = -30, EYE_Y = 1.62, STOP = MOUTH + 3.6, ENTRY = -3.5, START = 3.2;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const clamp = THREE.MathUtils.clamp, ss = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b), V = (x, y, z) => new THREE.Vector3(x, y, z);

// quanto e' «viva» la cattedrale a una certa profondita': 0 pietra, 1 carne
const alive = (z) => ss(3.4, 4.8, -z);

// il budello non va dritto: il centro serpeggia dopo la chiesa e torna diritto davanti alla bocca
const cx = (z) => ss(4, 11, -z) * (1 - ss(20, 26, -z)) * (1.6 * Math.sin((z + 4) * .42) + .3 * Math.sin(z * 1.1));

// ---- il respiro: la stessa deformazione per tutto (pareti, tendini, sacche, occhi), cosi' resta tutto attaccato. Un'onda corre
// lungo le pareti; dietro di te si stringe di piu'.
const U = { uTime: { value: 0 }, uPlayer: { value: 0 }, uOpen: { value: 0 }, uBeat: { value: 0 }, uTorch: { value: V(0, EYE_Y, 0) } };
const BREATHE = `
  uniform float uTime, uPlayer;
  float centre(float z) { return smoothstep(4.0, 11.0, -z) * (1.0 - smoothstep(20.0, 26.0, -z)) * (1.6 * sin((z + 4.0) * .42) + .3 * sin(z * 1.1)); }
  vec3 breathe(vec3 p) {
    float c = centre(p.z), al = smoothstep(3.4, 4.8, -p.z);
    vec2 d = vec2(p.x - c, p.y - 1.5); float th = atan(d.y, d.x + .0001);
    float wave = al * (1.0 - smoothstep(26.0, 28.5, -p.z)) * smoothstep(.1, .8, p.y) * (.09 * sin(uTime * 1.25 + p.z * 1.1 + th * 2.0) + .035 * sin(uTime * 2.9 + p.z * 3.3 + th * 4.0));
    d += d / (length(d) + .001) * wave;
    float b = sin(uTime * 1.25 + p.z * .42) * al, behind = smoothstep(.6, 5.0, p.z - uPlayer) * smoothstep(3.4, 4.8, -uPlayer);
    float y = 1.5 + d.y;
    return vec3(c + d.x * (1.0 - (.035 * b + behind * (.22 + .06 * b)) * smoothstep(0.0, 1.0, y)), y * (1.0 - (.015 * b + behind * .09)), p.z);
  }`;
const breatheCpu = (p, t, player) => {
  const c = cx(p.z), al = alive(p.z), dx = p.x - c, dy = p.y - 1.5, th = Math.atan2(dy, dx + .0001), len = Math.hypot(dx, dy) + .001;
  const wave = al * (1 - ss(26, 28.5, -p.z)) * ss(.1, .8, p.y) * (.09 * Math.sin(t * 1.25 + p.z * 1.1 + th * 2) + .035 * Math.sin(t * 2.9 + p.z * 3.3 + th * 4));
  const b = Math.sin(t * 1.25 + p.z * .42) * al, behind = ss(.6, 5, p.z - player) * alive(player), y = 1.5 + dy * (1 + wave / len);
  p.x = c + dx * (1 + wave / len) * (1 - (.035 * b + behind * (.22 + .06 * b)) * ss(0, 1, y)); p.y = y * (1 - (.015 * b + behind * .09)); return p;
};

// ---- texture
const loader = new THREE.TextureLoader(), waits = [];
const tile = (t, srgb = true) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const file = (url) => { let done; waits.push(new Promise((r) => { done = r; })); return tile(loader.load(url, done, undefined, done)); };
const boneMap = file(TEX.ossa), skinMap = file(TEX.pelle), veinMap = file(TEX.membrana), floorMap = file(TEX.suolo), stoneMap = file(TEX.pietra), figMap = file(TEX.figura);
const meatMap = file(TEX.carne), eggsMap = file(TEX.uova), sacMap = file(TEX.sacche), veilMap = file(TEX.filamenti), nidoMap = file(TEX.nido);
veilMap.wrapS = veilMap.wrapT = sacMap.wrapS = sacMap.wrapT = THREE.ClampToEdgeWrapping;
figMap.colorSpace = THREE.NoColorSpace; figMap.wrapS = figMap.wrapT = THREE.ClampToEdgeWrapping;

// ---- materiali. Con `church` la trama passa dalla pietra (vicino all'ingresso) a quella viva, a chiazze
const bend = (mat, extra = '', head = '', church = false) => {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: U.uTime, uPlayer: U.uPlayer, uOpen: U.uOpen, uBeat: U.uBeat, uStone: { value: stoneMap } });
    sh.vertexShader = BREATHE + '\n' + head + (church ? 'varying float vAlive;\n' : '') + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + extra + (church ? '\nvAlive = smoothstep(3.4, 4.8, -transformed.z);' : '') + '\ntransformed = breathe(transformed);');
    if (church) sh.fragmentShader = 'uniform sampler2D uStone; varying float vAlive;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
      float al = smoothstep(.38, .62, vAlive * 1.8 - .4 + (texture2D(map, vMapUv * .37).r - .4) * 1.1);
      diffuseColor *= mix(texture2D(uStone, vMapUv) * vec4(.8, .8, .84, 1.0), texture2D(map, vMapUv), al);`);
  };
  mat.customProgramCacheKey = () => 'cat' + head + extra + church; return mat;
};
const bone = bend(new THREE.MeshStandardMaterial({ map: boneMap, bumpMap: boneMap, bumpScale: 2.2, color: 0xf2ece0, roughness: .58 }), '', '', true);
const ground = bend(new THREE.MeshStandardMaterial({ map: floorMap, bumpMap: floorMap, bumpScale: 2.4, color: 0xd8d0c8, roughness: .46 }), '', '', true);

// ---- geometrie: tubi irregolari uniti in poche maglie
function merge(list) {
  const out = new THREE.BufferGeometry(), names = Object.keys(list[0].attributes), idx = []; let base = 0;
  for (const n of names) { const size = list[0].attributes[n].itemSize, a = new Float32Array(list.reduce((s, g) => s + g.attributes[n].count * size, 0)); let o = 0; for (const g of list) { a.set(g.attributes[n].array, o); o += g.attributes[n].array.length; } out.setAttribute(n, new THREE.BufferAttribute(a, size)); }
  for (const g of list) { const I = g.index ? g.index.array : [...Array(g.attributes.position.count).keys()]; for (const i of I) idx.push(i + base); base += g.attributes.position.count; g.dispose(); }
  out.setIndex(idx); out.computeBoundingSphere(); return out;
}
function tube(points, radius, { seg = 36, side = 9, knob = .18, rep = 3, round = 1 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points), g = new THREE.TubeGeometry(curve, seg, 1, side, false), p = g.attributes.position, uv = g.attributes.uv, c = V(0, 0, 0), v = V(0, 0, 0), ph = rnd() * 6, len = curve.getLength();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg; curve.getPointAt(t, c);
    for (let j = 0; j <= side; j++) {
      const k = i * (side + 1) + j, a = j / side * 6.283, r = radius(t) * (1 + knob * Math.sin(t * len * 9 + ph) * Math.sin(t * len * 3.1 + ph * 2) + knob * .5 * Math.sin(a * 3 + t * 11 + ph));
      v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r); v.z *= round; v.add(c); p.setXYZ(k, v.x, v.y, v.z); uv.setXY(k, j / side, t * rep);
    }
  }
  g.computeVertexNormals(); return g;
}
const blob = (at, sx, sy, sz, detail = 1) => {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .22 * Math.sin(x * 4.3 + at.z) * Math.sin(y * 5.1) + .14 * Math.sin(z * 7 + x * 3); p.setXYZ(i, at.x + x * sx * k, at.y + y * sy * k, at.z + z * sz * k); }
  g.computeVertexNormals(); return g;
};

// ---- la forma del budello: un raggio diverso in ogni punto
const hash = (x, y, z) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
const noise = (x, y, z) => {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (v) => v * v * (3 - 2 * v), u = f(x - i), v = f(y - j), w = f(z - k), L = THREE.MathUtils.lerp;
  const at = (dz) => L(L(hash(i, j, k + dz), hash(i + 1, j, k + dz), u), L(hash(i, j + 1, k + dz), hash(i + 1, j + 1, k + dz), u), v);
  return L(at(0), at(1), w);
};
const angle = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const CHOKE = [[-9.6, .26], [-15.2, .34], [-20.6, .3]];   // strozzature
const POCKETS = [[-10.8, 2.4], [-13.9, .5], [-16.3, 2.9], [-19.2, 1.2], [-21.4, .2], [-24.4, 2.3]];   // sacche nella parete
const FIGURES = [[-12.4, -1, .12, 1], [-17.8, 1, -.2, -1], [-23, -1, .34, 1]];
function swell(z, th) {
  const al = alive(z), c = Math.cos(th), sn = Math.sin(th);
  let m = 1 + al * ((noise(c * 1.5 + 3, sn * 1.5 + 5, z * .55) - .5) * .5 + (noise(c * 3.6 + 9, sn * 3.6 + 7, z * 1.6) - .5) * .24);
  const fold = Math.abs(Math.sin(z * 3.4 + noise(c * 2 + 1, sn * 2 + 2, z * .8) * 7 + th * 1.7));
  m += al * ((1 - fold) ** 3 * .11 - .035);   // pieghe di traverso
  for (const [zk, k] of CHOKE) m -= al * k * Math.exp(-(((z - zk - .45 * Math.sin(th * 2 + zk)) / .34) ** 2)) * (.65 + .35 * Math.sin(th * 3 + zk * 2));
  for (const [zp, tp] of POCKETS) m += al * .34 * Math.exp(-(((z - zp) / .75) ** 2) - (angle(th, tp) / .55) ** 2);
  for (const [zf, sx] of FIGURES) m = THREE.MathUtils.lerp(m, 1.08, Math.exp(-(((z - zf - .2) / 1.0) ** 2) - (angle(th, sx > 0 ? 0 : Math.PI) / .8) ** 2));
  return Math.max(.66, THREE.MathUtils.lerp(m, 1, ss(27, 29, -z))) * (1 - .6 * ss(29.6, 31.3, -z));
}
// il contorno storto del buco d'ingresso
const rimK = (a) => 1 + .11 * Math.sin(a * 3 + 1.7) + .06 * Math.sin(a * 7 + .4) + .035 * Math.sin(a * 13);
const rim = (a, grow = 0) => { const k = rimK(a); return [.04 + Math.cos(a) * (1.2 * k + grow), Math.max(-.12, 1.38 + Math.sin(a) * (1.56 * k + grow))]; };
const surf = (z, th, inset = 0) => {
  const m = swell(z, th), k = 1 - ss(3.5, 6.4, -z), L = THREE.MathUtils.lerp, c = Math.cos(th), sn = Math.sin(th), [ex, ey] = rim(th, .07);
  return V(L(cx(z) + c * (2.3 * m - inset), ex - c * inset, k), Math.max(-.14, L(1.5 + sn * (2.15 * m - inset), ey - sn * inset, k)), z);
};

// ---- pareti: pietra vicino all'ingresso, poi pelle, membrana e carne a chiazze
const wallGeo = (() => {
  const NZ = low ? 200 : 280, NT = low ? 66 : 96, pos = [], uv = [], mixA = [], egg = [], idx = [];
  for (let i = 0; i <= NZ; i++) {
    const z = ENTRY + .02 - i / NZ * 27.8;
    for (let j = 0; j <= NT; j++) {
      const th = -Math.PI / 2 + j / NT * Math.PI * 2, p = surf(z, th), x = p.x - cx(z), y = p.y, c = Math.cos(th), sn = Math.sin(th);
      pos.push(p.x, p.y, p.z);
      // la trama gira 6 volte attorno e viene storta da un rumore, cosi' non si vede la ripetizione
      uv.push(j / NT * 6 + .5 * (noise(c * 2.2, sn * 2.2, z * .7) - .5), z * .46 + .5 * (noise(c * 2.6 + 4, sn * 2.6, z * .9) - .5));
      egg.push(Math.min(1, POCKETS.reduce((a_, [zp, tp]) => a_ + Math.exp(-(((z - zp) / .62) ** 2) - (angle(th, tp) / .5) ** 2), 0)));
      mixA.push(1, ss(.46, .62, noise(x * .75 + 11, y * .75, z * .6)), ss(.48, .64, noise(x * .7, y * .7 + 23, z * .55)), clamp(1 - (swell(z, th) - 1) * 1.9, .28, 1.2));
    }
  }
  for (let i = 0; i < NZ; i++) for (let j = 0; j < NT; j++) { const k = i * (NT + 1) + j; idx.push(k, k + NT + 1, k + 1, k + 1, k + NT + 1, k + NT + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aMix', new THREE.Float32BufferAttribute(mixA, 4)); g.setAttribute('aEgg', new THREE.Float32BufferAttribute(egg, 1)); g.setIndex(idx); g.computeVertexNormals(); return g;
})();
const wallMat = new THREE.ShaderMaterial({
  side: THREE.DoubleSide, fog: false, uniforms: { uTime: U.uTime, uPlayer: U.uPlayer, uTorch: U.uTorch, uVein: { value: veinMap }, uSkin: { value: skinMap }, uStone: { value: stoneMap }, uMeat: { value: meatMap }, uEggs: { value: eggsMap }, uMouth: { value: MOUTH } },
  vertexShader: BREATHE + `
    uniform sampler2D uMeat; attribute vec4 aMix; attribute float aEgg; varying vec4 vMix; varying float vEgg; varying vec2 vUv; varying vec3 vW, vN, vP;
    void main() {
      vUv = uv; vMix = aMix; vEgg = aEgg; vN = normal; vP = position;
      // gli intrecci di carne escono davvero dalla parete
      vec2 d = vec2(position.x - centre(position.z), position.y - 1.5);
      float relief = (textureLod(uMeat, uv, 2.5).r - .22) * .3 * aMix.x * smoothstep(.1, .6, position.y);
      vec3 p = position; p.xy -= d / (length(d) + .001) * relief;
      vW = breathe(p); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D uVein, uSkin, uStone, uMeat, uEggs; uniform float uTime, uMouth; uniform vec3 uTorch; varying vec4 vMix; varying float vEgg; varying vec2 vUv; varying vec3 vW, vN, vP;
    float luma(vec3 c) { return dot(c, vec3(.3, .55, .15)); }
    void main() {
      vec3 membrane = texture2D(uVein, vUv).rgb, skinT = texture2D(uSkin, vUv * vec2(1.0, 1.3) + .37).rgb;
      vec3 meat = texture2D(uMeat, vUv).rgb * vec3(.9, .82, .86), eggs = texture2D(uEggs, vUv * 1.25).rgb;
      float grain = luma(skinT);
      float wSkin = smoothstep(.45, .75, (vMix.y - .34) + (grain - .25) * 1.4), wVein = smoothstep(.35, .65, vMix.z - .12 + (.12 - luma(meat)) * 1.2), wEgg = smoothstep(.3, .6, vEgg + (luma(eggs) - .2) * .8);
      vec3 flesh = mix(mix(mix(meat, membrane * .9, wVein), skinT * vec3(.36, .2, .2), wSkin), eggs * .78, wEgg);
      flesh = mix(flesh, texture2D(uMeat, vP.xy * .46).rgb * vec3(.8, .72, .76), smoothstep(.4, .72, abs(normalize(vN).z)));
      float al = smoothstep(.38, .62, vMix.x * 1.8 - .4 + (luma(texture2D(uVein, vUv * .7).rgb) - .18) * 2.0);
      vec3 stone = texture2D(uStone, vec2(vW.z * .42, vUv.x * .95)).rgb;
      vec3 base = mix(stone * .9, flesh, al); float h = luma(mix(stone, flesh, al)) * (1.0 + .8 * (1.0 - wSkin));
      // rilievo dalla trama
      vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
      vec3 px = normalize(dFdx(vW)), py = normalize(dFdy(vW)), r1 = cross(py, N), r2 = cross(N, px); float det = dot(px, r1);
      N = normalize(abs(det) * N - sign(det) * clamp(dFdx(h) * r1 + dFdy(h) * r2, -.25, .25) * mix(.9, 2.2, vMix.x));
      vec3 L = uTorch - vW; float d = length(L); L /= d; float att = 1.0 / (1.3 + .2 * d * d);
      float diff = max(0.0, dot(N, L)), spec = pow(max(0.0, dot(N, normalize(L + V))), 34.0) * al * (.55 + .45 * wSkin);
      base = mix(vec3(luma(base)), base, .76);
      vec3 c = base * (diff * diff * att * 3.1 + diff * att * .5 + .018) * vec3(1.0, .92, .86) + vec3(1.0, .82, .72) * spec * att * 1.7;
      // un battito di luce dietro le zone sottili, dal fondo verso di te
      float beat = pow(.5 + .5 * sin(vW.z * .55 - uTime * 2.1), 8.0), thin = wVein * (1.0 - wSkin) * (1.0 - wEgg) * al;
      c += membrane * membrane * vec3(1.5, .5, .34) * thin * (.04 + .55 * beat);
      c += vec3(.5, .04, .02) * flesh * smoothstep(7.0, 0.0, vW.z - uMouth) * .7;
      c *= mix(1.0, vMix.w, al) * (1.0 - .6 * al * (1.0 - al) * 4.0);
      c = mix(vec3(.0016, .0004, .0004), c, exp(-d * d * .006));
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
scene.add(new THREE.Mesh(wallGeo, wallMat));

// ---- quello che ci cresce sopra
const sinew = bend(new THREE.MeshStandardMaterial({ map: meatMap, bumpMap: meatMap, bumpScale: 2.5, color: 0xd0a8a4, roughness: .26 }));
const bones = [], cords = [];
// tendini e ossa che strisciano sulle pareti in ogni direzione
for (let i = 0; i < (low ? 55 : 90); i++) {
  let z = -5.5 - rnd() * 22.5, th = rnd() * 6.283, dz = (rnd() - .5) * .8, dt = (rnd() - .5) * .9;
  const thick = rnd() ** 2, pts = [], n = 7 + Math.floor(rnd() * 5);
  for (let k = 0; k < n; k++) { pts.push(surf(z, th, .02 + thick * .06 + Math.max(0, Math.sin(k / n * 3.14)) * rnd() * .14)); z += dz * .7 + (rnd() - .5) * .55; th += dt * .4 + (rnd() - .5) * .55; z = Math.min(-4.5, Math.max(-28.4, z)); }
  (i % 4 === 0 ? bones : cords).push(tube(pts, (t) => (.014 + thick * .12) * (.6 + .4 * Math.sin(3.14 * t)) * (1 + .5 * Math.max(0, Math.sin(t * 17 + thick * 40)) ** 6), { seg: 30, side: 6, knob: .42, rep: 3 }));
}
// ossa rotte che sporgono storte, ognuna diversa
for (let i = 0; i < (low ? 22 : 34); i++) {
  const z = -7.5 - rnd() * 20, th = -.3 + rnd() * (Math.PI + .6), from = surf(z, th, -.05), reach = .3 + rnd() * .75;
  const mid = surf(z + (rnd() - .5) * .7, th + (rnd() - .5) * .5, reach * .55), tip = surf(z + (rnd() - .2) * 1.1, th + (rnd() - .5) * .8, reach);
  if (tip.y < .1 || Math.abs(tip.x - cx(tip.z)) < 1.15 && tip.y < 2.4) continue;   // il passaggio resta libero
  bones.push(tube([from, mid, tip], (t) => .11 * (1 - t * .65), { seg: 14, side: 7, knob: .3, rep: 2 }));
  bones.push(blob(from, .2, .2, .2)); bones.push(blob(tip, .06 + rnd() * .05, .05, .06, 0));
}
// legamenti tesi da una parete all'altra, sopra la testa
for (let i = 0; i < (low ? 5 : 8); i++) {
  const z = -8 - rnd() * 19, a = surf(z, .25 + rnd() * 1.2, 0), b = surf(z + (rnd() - .5) * 2.6, Math.PI - .25 - rnd() * 1.2, 0), mid = a.clone().lerp(b, .5); mid.y = Math.max(2.45, mid.y - .2 - rnd() * .7);
  cords.push(tube([a, a.clone().lerp(mid, .5).add(V(0, -.12, (rnd() - .5) * .4)), mid, mid.clone().lerp(b, .5).add(V(0, -.1, (rnd() - .5) * .4)), b], (t) => .03 + .11 * Math.abs(t - .5) ** 1.6 * 2.2, { seg: 34, side: 7, knob: .65, rep: 5 }));
}
scene.add(new THREE.Mesh(merge(bones), bone), new THREE.Mesh(merge(cords), sinew));
// fili che pendono dal soffitto e oscillano
{
  const strands = [];
  for (let i = 0; i < (low ? 26 : 44); i++) {
    const z = -7 - rnd() * 21, top = surf(z, .55 + rnd() * 2.05, .02), len = .25 + rnd() * rnd() * 1.35, end = Math.max(2.15, top.y - len);
    if (top.y - end < .18) continue;
    const g = tube([top, V(top.x + (rnd() - .5) * .18, (top.y + end) / 2, z + (rnd() - .5) * .18), V(top.x + (rnd() - .5) * .25, end, z + (rnd() - .5) * .25)], (t) => .03 * (1 - t) + .004 + .022 * Math.max(0, t - .86) * 7 * (1 - t) * 7, { seg: 14, side: 5, knob: .5, rep: 4 });
    const n = g.attributes.position.count, ph = new Float32Array(n).fill(rnd() * 6.283), al = new Float32Array(n); for (let k = 0; k < n; k++) al[k] = Math.floor(k / 6) / 14;
    g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1)); g.setAttribute('aLen', new THREE.BufferAttribute(al, 1)); strands.push(g);
  }
  scene.add(new THREE.Mesh(merge(strands), bend(new THREE.MeshStandardMaterial({ map: skinMap, color: 0xa87f76, roughness: .22 }),
    `float w = aLen * aLen; transformed.x += w * (.14 * sin(uTime * 1.1 + aPh) + .03 * sin(uTime * 3.3 + aPh * 2.0)); transformed.z += w * .1 * sin(uTime * .8 + aPh * 1.6);`, 'attribute float aPh, aLen;\n')));
}

// ---- grappoli di sacche che pulsano, con qualcosa di scuro che si muove dentro
{
  const list = [], D = new THREE.Object3D(), clusters = [...POCKETS.map(([z, th]) => [z, th, 14, .19]), [-9.2, 1.9, 7, .1], [-14.8, 2.2, 8, .12], [-18.6, 2.5, 6, .1], [-22.2, 1.9, 9, .13], [-25.6, .8, 8, .12], [-11.9, .9, 6, .09]];
  for (const [z, th, n, size] of clusters) for (let i = 0; i < (low ? Math.ceil(n * .6) : n); i++) {
    const r = size * (.45 + rnd() * rnd() * 1.35), at_ = surf(z + (rnd() - .5) * 1.1, th + (rnd() - .5) * .7, r * .55);
    D.position.copy(at_); D.scale.set(r * (.75 + rnd() * .4), r * (.9 + rnd() * .9), r * (.75 + rnd() * .4)); D.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); D.updateMatrix(); list.push([D.matrix.clone(), rnd() * 20]);
  }
  for (const [x, y, z, n, size] of [[-1.75, 2.75, .1, 8, .12], [1.85, 1.05, .12, 9, .13], [-2.05, .12, .5, 10, .14], [1.25, 3.35, .1, 6, .09], [2.7, .1, .9, 7, .1], [-1.6, 1.2, .1, 5, .08]]) for (let i = 0; i < (low ? Math.ceil(n * .6) : n); i++) {
    const r = size * (.4 + rnd() * rnd() * 1.3);
    D.position.set(x + (rnd() - .5) * .6, Math.max(r * .7, y + (rnd() - .5) * .5), ENTRY + z + (rnd() - .5) * .12); D.scale.set(r * (.75 + rnd() * .4), r * (.9 + rnd() * .7), r * (.75 + rnd() * .3)); D.rotation.set(rnd(), rnd() * 3, rnd()); D.updateMatrix(); list.push([D.matrix.clone(), rnd() * 20]);
  }
  const geo = new THREE.IcosahedronGeometry(1, low ? 2 : 3); { const q_ = geo.attributes.position; for (let i = 0; i < q_.count; i++) { const x = q_.getX(i), y = q_.getY(i), z = q_.getZ(i), k = 1 + .13 * Math.sin(x * 3.1 + y * 2.3) * Math.sin(z * 3.7 + x) + (y < 0 ? .08 * -y : 0); q_.setXYZ(i, x * k, y * k, z * k); } geo.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: q_.count }, (_, i) => V(q_.getX(i), q_.getY(i), q_.getZ(i)).normalize().toArray()).flat(), 3)); }
  const ph = new Float32Array(list.length);
  const mat = new THREE.ShaderMaterial({
    fog: false, uniforms: { uTime: U.uTime, uPlayer: U.uPlayer, uTorch: U.uTorch, uSac: { value: sacMap } },
    vertexShader: BREATHE + `
      attribute float aPh; varying vec3 vW, vN, vL; varying float vPh;
      void main() {
        vPh = aPh; vL = position; float s = 1.0 + .08 * sin(uTime * 1.9 + aPh) + .05 * sin(uTime * 4.3 + aPh * 2.0);
        vec4 w = modelMatrix * instanceMatrix * vec4(position * s, 1.0); vW = breathe(w.xyz); vN = normalize(mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D uSac; uniform float uTime; uniform vec3 uTorch; varying vec3 vW, vN, vL; varying float vPh;
      void main() {
        vec3 V = normalize(cameraPosition - vW), N = normalize(vN), L = uTorch - vW; float d = length(L); L /= d; float att = 1.0 / (1.0 + .22 * d * d), nv = max(0.0, dot(N, V));
        // la foto dell'uovo guarda sempre te; ogni tanto l'embrione ha un sussulto
        vec2 q = normalize((viewMatrix * vec4(N, 0.0)).xyz).xy;
        float a = sin(vPh * 7.0) * .9 + .05 * sin(uTime * 1.3 + vPh) + .25 * pow(max(0.0, sin(uTime * .8 + vPh * 2.0)), 24.0);
        q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
        float cell = floor(mod(vPh, 4.0));
        vec3 tex = texture2D(uSac, (clamp(q * .47 + .5, .02, .98) + vec2(mod(cell, 2.0), floor(cell / 2.0))) * .5).rgb;
        float pulse = .5 + .5 * sin(uTime * 1.9 + vPh);
        vec3 c = tex * (max(0.0, dot(N, L)) * att * 2.3 + .05) + tex * tex * vec3(1.0, .6, .25) * pulse * .16 * nv;
        c += vec3(1.0, .88, .78) * pow(max(0.0, dot(N, normalize(L + V))), 50.0) * att * .6;
        c = mix(vec3(.0016, .0004, .0004), c, exp(-d * d * .006));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const inst = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach(([m, p_], i) => { inst.setMatrixAt(i, m); ph[i] = p_; });
  geo.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1)); inst.frustumCulled = false; scene.add(inst);
}

// ---- veli di filamenti che pendono: ci passi attraverso
function veil(x, top, z, w, h, turn) {
  const g = new THREE.PlaneGeometry(w, h, 6, 10); g.translate(0, -h / 2, 0);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    uniforms: { uTime: U.uTime, uPlayer: U.uPlayer, uTorch: U.uTorch, uMap: { value: veilMap }, uPh: { value: rnd() * 6.283 }, uFlip: { value: rnd() < .5 ? 1 : 0 } },
    vertexShader: BREATHE + `
      uniform float uPh, uFlip; varying vec2 vUv; varying vec3 vW;
      void main() {
        vUv = vec2(mix(uv.x, 1.0 - uv.x, uFlip), uv.y); float w = (1.0 - uv.y) * (1.0 - uv.y);
        vec3 world = (modelMatrix * vec4(position, 1.0)).xyz;
        world.x += w * (.1 * sin(uTime * 1.2 + uPh) + .03 * sin(uTime * 3.1 + uv.x * 6.0)); world.z += w * .12 * sin(uTime * .9 + uPh * 2.0 + uv.x * 3.0);
        vW = breathe(world); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D uMap; uniform vec3 uTorch; varying vec2 vUv; varying vec3 vW;
      void main() {
        vec3 tex = texture2D(uMap, vUv).rgb; float d = length(uTorch - vW), att = 1.0 / (1.0 + .2 * d * d);
        float a = smoothstep(.004, .09, tex.g) * smoothstep(.2, .9, distance(cameraPosition, vW)) * exp(-d * d * .008);
        if (a < .02) discard;
        gl_FragColor = vec4(tex * vec3(.95, .72, .68) * (.2 + 2.2 * att), a * .8);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.position.set(x, top, z); m.rotation.y = turn; scene.add(m); return m;
}
for (let i = 0; i < (low ? 11 : 17); i++) {
  const side = i % 3, z = -6.6 - i * (21 / (low ? 11 : 17)) - rnd() * .6, w = .6 + rnd() * .9, h = w * 1.25 * (.75 + rnd() * .6);
  const x = cx(z) + (side === 0 ? (rnd() < .5 ? -1 : 1) * (.25 + rnd() * .5) : (side === 1 ? -1 : 1) * (.9 + rnd() * .7)), top = surf(z, Math.PI / 2 - (x - cx(z)) * .42, .12).y + .08;
  veil(x, top, z, w, h, Math.atan2(-(cx(z - 1) - cx(z)), 1) + (rnd() - .5) * 1.3);
}

// ---- l'ingresso: la stanza di pietra e quello che e' cresciuto nel muro
const tunnel = new THREE.Group();
const beatAt = (t) => { const c = ((t % 1.15) + 1.15) % 1.15; return Math.exp(-(((c - .12) / .07) ** 2)) + .65 * Math.exp(-(((c - .37) / .08) ** 2)); };
const room = new THREE.MeshStandardMaterial({ map: stoneMap, bumpMap: stoneMap, bumpScale: 2.6, color: 0x9a9aa2, roughness: .84 });
const slab = (w, h, x, y, z, rx, ry) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * .42, uv.getY(i) * h * .42); const m = new THREE.Mesh(g, room); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); scene.add(m); };
slab(7.6, 4.5, 0, 2.15, 4.4, 0, Math.PI); slab(8, 4.5, -3.75, 2.15, .4, 0, Math.PI / 2); slab(8, 4.5, 3.75, 2.15, .4, 0, -Math.PI / 2); slab(7.6, 8, 0, 4.35, .4, Math.PI / 2, 0);
{
  const wall = new THREE.Shape([[-3.8, -.15], [3.8, -.15], [3.8, 4.45], [-3.8, 4.45]].map(([x, y]) => new THREE.Vector2(x, y)));
  wall.holes.push(new THREE.Path(Array.from({ length: 90 }, (_, i) => new THREE.Vector2(...rim(-i / 90 * 6.283)))));
  const g = new THREE.ShapeGeometry(wall), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * .42, uv.getY(i) * .42);
  const m = new THREE.Mesh(g, room); m.position.z = ENTRY; scene.add(m);
}
// una coordinata «srotolata»: cio' che scende oltre il muro continua sul pavimento, sul soffitto e sulle pareti di lato
const onRoom = (u, v, lift) => {
  let x = u, y = v, z = ENTRY + lift;
  if (v < 0) { y = lift * .5; z = ENTRY - v; } else if (v > 4.3) { y = 4.3 - lift * .5; z = ENTRY + (v - 4.3); }
  if (Math.abs(u) > 3.7) { x = Math.sign(u) * (3.7 - lift * .5); z += Math.abs(u) - 3.7; }
  return V(x, y, z);
};
// il nido di radici: la foto avvolta attorno al buco (il bordo interno coincide), gonfiata dove le radici sono grosse
nidoMap.wrapS = nidoMap.wrapT = THREE.ClampToEdgeWrapping;
const nestMat = new THREE.MeshStandardMaterial({ map: nidoMap, bumpMap: nidoMap, bumpScale: 5, alphaTest: .35, side: THREE.DoubleSide, color: 0xd8c4c0, roughness: .3, emissive: 0x6a0c06, emissiveMap: nidoMap });
{
  // raggio (in pixel) del buco nella foto, ogni 3,75 gradi
  const HOLE = [92, 91, 91, 92, 95, 98, 99, 101, 102, 103, 105, 107, 108, 112, 117, 120, 121, 122, 122, 123, 126, 130, 132, 132, 132, 131, 129, 128, 127, 126, 125, 122, 119, 117, 115, 112, 107, 103, 101, 101, 100, 100, 100, 99, 98, 96, 96, 96, 95, 94, 93, 93, 93, 94, 97, 100, 102, 104, 106, 108, 109, 111, 114, 117, 120, 121, 122, 124, 128, 130, 131, 132, 132, 132, 131, 129, 126, 124, 124, 123, 122, 119, 116, 112, 109, 104, 102, 101, 101, 100, 99, 98, 97, 96, 95, 94];
  const NA = low ? 170 : 260, NR = low ? 44 : 64, pos = [], uv = [], lift = [], idx = [];
  for (let i = 0; i <= NR; i++) for (let j = 0; j <= NA; j++) {
    const t = i / NR, a = j / NA * 6.283185, h = a / 6.283185 * 96, h0 = Math.floor(h), rh = THREE.MathUtils.lerp(HOLE[h0 % 96], HOLE[(h0 + 1) % 96], h - h0) * .93, rp = rh + t * (505 - rh);
    const k = rimK(a), g = -.09 + 2.5 * t ** 1.12, u = .04 + Math.cos(a) * (1.2 * k + g), v = 1.38 + Math.sin(a) * (1.56 * k + g), at = onRoom(u, v, .03), amp = .3 * (1 - t) ** 1.6 + .045;
    pos.push(at.x, v < 0 ? .008 : at.y, at.z); uv.push((512 + Math.cos(a) * rp) / 1024, 1 - (514 - Math.sin(a) * rp) / 1024);
    if (v < 0) lift.push(0, amp * .7, 0); else if (v > 4.3) lift.push(0, -amp * .7, 0); else if (Math.abs(u) > 3.7) lift.push(-Math.sign(u) * amp * .7, 0, 0); else lift.push(0, 0, amp);
  }
  for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + NA + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aLift', new THREE.Float32BufferAttribute(lift, 3)); g.setIndex(idx); g.computeVertexNormals();
  nestMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uBeat: U.uBeat, uNido: { value: nidoMap } });
    sh.vertexShader = 'uniform sampler2D uNido; uniform float uBeat; attribute vec3 aLift;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 root_ = textureLod(uNido, uv, 3.0); transformed += aLift * root_.a * (.25 + 1.6 * root_.r) * (1.0 + .12 * uBeat);`);
  };
  const m = new THREE.Mesh(g, nestMat); m.frustumCulled = false; scene.add(m);
}
// labbra di carne, grosse e asimmetriche, che pulsano col battito
const PULSE = `{ vec2 d_ = transformed.xy - vec2(.04, 1.38); transformed.xy += normalize(d_) * uBeat * .045; transformed.z += uBeat * .02 * sin(d_.x * 7.0 + d_.y * 5.0); }`;
const lipMat = bend(new THREE.MeshStandardMaterial({ map: meatMap, bumpMap: meatMap, bumpScale: 3.2, color: 0xe0b4b0, roughness: .24 }), PULSE, 'uniform float uBeat;\n');
const growMat = bend(new THREE.MeshStandardMaterial({ map: skinMap, bumpMap: skinMap, bumpScale: 3, color: 0x8c5652, roughness: .28 }), PULSE, 'uniform float uBeat;\n');
{
  const thickLips = [], growth = [], pale = [];
  for (const [grow, depth, r, a0, a1] of [[.02, .08, .1, 0, 6.6], [.2, .2, .065, 1.2, 5.4], [-.05, -.05, .085, 3.3, 8.2]]) {
    const pts = []; for (let k = 0; k <= 22; k++) { const a = a0 + (a1 - a0) * k / 22, [x, y] = rim(a, grow + (rnd() - .5) * .14); pts.push(V(x, y, ENTRY + depth + (rnd() - .5) * .14)); }
    thickLips.push(tube(pts, (t) => r * (.45 + .55 * Math.sin(3.14 * (.06 + t * .88))) * (1 + .45 * Math.max(0, Math.sin(t * 23 + grow * 9)) ** 3), { seg: low ? 60 : 90, side: 10, knob: .22, rep: 9 }));
  }
  for (let i = 0; i < (low ? 16 : 24); i++) {
    const a = rnd() * 6.283, thick = rnd() ** 2.2, [x0, y0] = rim(a, .12); let u = x0, v = y0, dir = a + (rnd() - .5) * .7;
    const reach = .8 + rnd() * 2.2 + thick * 1.6, n = 9, pts = [];
    for (let k = 0; k <= n; k++) {
      pts.push(onRoom(u, v, .02 + (.05 + thick * .1) * (1 - k / n)));
      dir += (rnd() - .5) * .9; u += Math.cos(dir) * reach / n; v += Math.sin(dir) * reach / n;
      if (k === 4 && i % 2 === 0) { let bu = u, bv = v, bd = dir + (rnd() < .5 ? -1 : 1) * (.6 + rnd() * .7); const br = []; for (let j = 0; j < 7; j++) { br.push(onRoom(bu, bv, .015)); bd += (rnd() - .5) * 1.1; bu += Math.cos(bd) * .17; bv += Math.sin(bd) * .17; } growth.push(tube(br, (t) => .022 * (1 - t) + .003, { seg: 18, side: 4, knob: .4, rep: 3 })); }
    }
    (i % 5 === 0 ? pale : growth).push(tube(pts, (t) => (.022 + thick * .15) * (1 - t) ** .9 + .004, { seg: 34, side: 7, knob: .34, rep: 6 }));
  }
  scene.add(new THREE.Mesh(merge(thickLips), lipMat), new THREE.Mesh(merge(growth), growMat), new THREE.Mesh(merge(pale), bend(new THREE.MeshStandardMaterial({ map: boneMap, bumpMap: boneMap, bumpScale: 2, color: 0xb8a292, roughness: .45 }))));
}
// filamenti che colano dall'arco
veil(-.55, 3.05, ENTRY + .3, .85, 1.15, .15); veil(.7, 2.85, ENTRY + .22, .7, .95, -.25); veil(-1.3, 2.3, ENTRY + .34, .5, .9, .4); veil(1.55, 1.9, ENTRY + .3, .45, .8, -.45); veil(.15, 3.25, ENTRY + .4, .55, .6, .05);
// la membrana che chiude il buco: controluce rosso, qualcosa che passa dietro, poi si lacera dal centro
const doorU = { uTime: U.uTime, uBeat: U.uBeat, uTorch: U.uTorch, uMap: { value: veinMap }, uTear: { value: 0 } };
{
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.9, 40, 48), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: false, uniforms: doorU,
    vertexShader: `
      uniform float uBeat, uTear, uTime; varying vec2 vP; varying vec3 vW;
      void main() {
        vec3 p = position; vP = vec2(p.x / 1.3, p.y / 1.66); float r = min(1.0, length(vP));
        p.z += (1.0 - r * r) * (.2 + .09 * uBeat) - uTear * (1.0 - r) * .55 + .025 * sin(uTime * 1.7 + p.x * 5.0 + p.y * 4.0) * (1.0 - r);
        vW = (modelMatrix * vec4(p, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D uMap; uniform float uTime, uBeat, uTear; uniform vec3 uTorch; varying vec2 vP; varying vec3 vW;
      void main() {
        vec3 vein = texture2D(uMap, vP * .55 + .5).rgb; float g = dot(vein, vec3(.3, .55, .15));
        float r = length(vP - vec2(.08, -.05)) + (texture2D(uMap, vP * 1.4).r - .3) * .42 + .05 * sin(atan(vP.y, vP.x) * 9.0);
        float edge = r - (uTear * 1.85 - .35); if (edge < 0.0) discard;
        float d = length(uTorch - vW), att = 1.0 / (1.0 + .24 * d * d);
        vec2 who = vec2(sin(uTime * .37) * .45, sin(uTime * .53) * .35 - .1);   // una sagoma che si muove dall'altra parte
        float shade = smoothstep(.55, .1, length((vP - who) * vec2(1.5, 1.0)));
        vec3 glow = vein * vein * vec3(2.6, .8, .45) * (.16 + .5 * uBeat) * (1.15 - .65 * min(1.0, length(vP))) * (1.0 - .78 * shade);
        vec3 c = glow + vein * att * .9;
        c *= .2 + .8 * smoothstep(0.0, .16, edge); c += vec3(.5, .06, .03) * smoothstep(.05, .0, edge);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.position.set(.04, 1.38, ENTRY - .12); m.userData.door = true; scene.add(m);
}
const leak = new THREE.PointLight(0xc0180a, 2, 6.5, 1.5); leak.position.set(.1, 1.5, ENTRY + .55); scene.add(leak);

// ---- sfinteri nelle pareti: si aprono e si chiudono per conto loro
const vents = [[-10.2, .35], [-13.2, 2.75], [-16.9, 1.95], [-19.9, -.05], [-21.9, 3.0], [-24.9, 1.5]].map(([z, th], n) => {
  const g = new THREE.Group(), R = .17 + rnd() * .16, ring = new THREE.TorusGeometry(R, R * .55, 14, 48), p = ring.attributes.position, tall = 1.15 + rnd() * .6, roll = rnd() * 3;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z_ = p.getZ(i), a = Math.atan2(y, x), k = 1 + .5 * (noise(Math.cos(a) * 2.2 + n * 7, Math.sin(a) * 2.2, z_ * 9) - .5) + .1 * (noise(x * 22, y * 22, n) - .5); const xx = x * k, yy = y * k * tall; p.setXYZ(i, xx * Math.cos(roll) - yy * Math.sin(roll), xx * Math.sin(roll) + yy * Math.cos(roll), z_ * (.7 + .9 * noise(a * 3, n, 1))); }
  ring.computeVertexNormals();
  const lip = new THREE.Mesh(ring, new THREE.MeshStandardMaterial({ map: skinMap, bumpMap: skinMap, bumpScale: 3, color: 0x8a6260, roughness: .26 }));
  const hole = new THREE.Mesh(new THREE.CircleGeometry(R * .9, 24), new THREE.MeshBasicMaterial({ color: 0x050000 }));
  g.add(lip, hole); scene.add(g);
  return { g, lip, hole, home: surf(z, th, .12), n };
});

// ---- suolo
const floor = new THREE.PlaneGeometry(9, 38, 30, 130); floor.rotateX(-Math.PI / 2); floor.translate(0, 0, -14);
{ const p = floor.attributes.position, uv = floor.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setXYZ(i, x + cx(z), .07 * Math.sin(x * 2.3 + z * 1.7) * Math.sin(z * .8) * alive(z) - .02, z); uv.setXY(i, x / 3.1, z / 3.1); } floor.computeVertexNormals(); }
scene.add(new THREE.Mesh(floor, ground));
const roots = [];
for (let i = 0; i < 44; i++) { const z = -4.2 - rnd() * 24, s_ = rnd() < .5 ? -1 : 1, x = s_ * (.6 + rnd() * 1.4), c = cx(z); roots.push(tube([V(c + s_ * 2.3, .1, z), V(c + x + s_ * .4, .04 + rnd() * .08, z + (rnd() - .5)), V(cx(z + .6) + x * .3, .012, z + (rnd() - .5) * 2.6)], (t) => .11 * (1 - t) + .008, { seg: 18, side: 5, knob: .45 })); }
scene.add(new THREE.Mesh(merge(roots), sinew));

// ---- la cavita' in fondo: un groviglio d'ossa intorno a un'apertura ovale
const nest = [], at = (a, rx, ry, dz) => V(Math.cos(a) * rx, 1.75 + Math.sin(a) * ry, MOUTH + dz);
for (let i = 0; i < (low ? 40 : 64); i++) {
  const a = rnd() * 6.283, sweep = (rnd() < .5 ? -1 : 1) * (.7 + rnd() * 1.6), r = 1.18 + rnd() * rnd() * 1.6;
  const pts = []; for (let k = 0; k <= 4; k++) { const t = k / 4, out = r + Math.sin(t * 3.14) * (rnd() - .3) * .5; pts.push(at(a + sweep * t, out, out * 1.42, .25 + (rnd() - .5) * .7 - (out - 1) * .25)); }
  nest.push(tube(pts, (t) => (.045 + .09 * (i % 7 === 0)) * (.35 + Math.sin(t * 3.14)), { seg: 30, side: 6, knob: .3 }));
}
scene.add(new THREE.Mesh(merge(nest), bone));
const back = new THREE.Mesh(new THREE.PlaneGeometry(12, 9), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false })); back.position.set(0, 3, MOUTH - 1.6); scene.add(back);

// ---- la bocca: due labbra con tre file di denti; il vertex shader le divide tenendole unite in alto e in basso
const OPEN = `float gap = sin(3.14159 * clamp((transformed.y - .25) / 3.0, 0.0, 1.0)); transformed.x += aSide * uOpen * pow(gap, .8) * (.62 + .05 * sin(uTime * 2.2 + transformed.y * 3.0)); transformed.z += sin(uTime * 1.7 + transformed.y * 4.0) * .02;`;
const sided = (g, s) => { g.setAttribute('aSide', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(s), 1)); return g; };
const lips = [], teeth = [];
for (const s of [-1, 1]) {
  const spine = (off, dz, bulge) => { const pts = []; for (let k = 0; k <= 8; k++) { const t = k / 8, y = .2 + t * 3.1; pts.push(V(s * (off + Math.sin(t * 3.14) * bulge + (rnd() - .5) * .04), y, MOUTH + dz + Math.sin(t * 3.14) * .18)); } return pts; };
  lips.push(sided(tube(spine(.04, -.05, .05), (t) => .09 + .15 * Math.sin(t * 3.14), { seg: 44, side: 11, knob: .14, rep: 4 }), s));
  lips.push(sided(tube(spine(.2, -.28, .14), (t) => .1 + .2 * Math.sin(t * 3.14), { seg: 40, side: 9, knob: .3, rep: 4 }), s));
  lips.push(sided(tube(spine(.45, -.5, .3), (t) => .1 + .24 * Math.sin(t * 3.14), { seg: 34, side: 8, knob: .4, rep: 4 }), s));
  [[.03, .13, 30, .36], [.09, -.08, 30, .26], [.17, -.3, 26, .2]].forEach(([off, dz, n, len], row) => {
    for (let i = 0; i < n; i++) {
      const t = (i + .5 + (rnd() - .5) * .7) / n, y = .42 + t * 2.66, L = len * (.45 + rnd() * rnd() * 1.2), g = new THREE.ConeGeometry(.022 + L * .15, L, low ? 5 : 7, 4), p = g.attributes.position;
      const hook = (rnd() - .5) * .12; for (let k = 0; k < p.count; k++) { const h = p.getY(k) / L + .5; p.setZ(k, p.getZ(k) + h * h * hook); }
      g.translate(0, L / 2, 0); g.rotateZ(s * (Math.PI / 2 + (rnd() - .5) * .5)); g.rotateY(s * (rnd() * .5 - .1)); g.translate(s * (off + .05 + Math.sin(t * 3.14) * (.05 + row * .04)), y, MOUTH + dz + Math.sin(t * 3.14) * .2);
      const col = new Float32Array(p.count * 3), uvT = g.attributes.uv; for (let k = 0; k < p.count; k++) { const h = uvT.getY(k), c = .16 + .84 * ss(0, .75, h); col.set([c, c * (.55 + .4 * h), c * (.34 + .5 * h)], k * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); teeth.push(sided(g, s));
    }
  });
}
{
  const g = new THREE.SphereGeometry(1, low ? 36 : 56, low ? 28 : 44), p = g.attributes.position, uv = g.attributes.uv, I = g.index.array, keep = [], side = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 1 + .09 * Math.sin(x * 5.1 + y * 2) * Math.sin(y * 6.3) + .06 * Math.sin(z * 9 + x * 7) + .035 * Math.sin(y * 17 + x * 13);
    x *= 1.3 * k; y = 1.75 + y * 1.78 * k; z = MOUTH - .72 + z * .72 * k; p.setXYZ(i, x, y, z); uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 3); side[i] = Math.sign(x) * Math.max(0, 1 - Math.abs(x) / 1.2);
  }
  for (let t = 0; t < I.length; t += 3) { let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { x += p.getX(I[t + k]) / 3; y += p.getY(I[t + k]) / 3; z += p.getZ(I[t + k]) / 3; } if (!(z > MOUTH - .72 && (x / .5) ** 2 + ((y - 1.72) / 1.42) ** 2 < 1)) keep.push(I[t], I[t + 1], I[t + 2]); }
  g.setIndex(keep); g.computeVertexNormals(); g.setAttribute('aSide', new THREE.BufferAttribute(side, 1)); lips.push(g);
}
for (let i = 0; i < 34; i++) {
  const a = i / 34 * 6.283 + rnd() * .1, deep = i % 2, L = .1 + rnd() * rnd() * .26, g = new THREE.ConeGeometry(.012 + L * .12, L, 5, 3), p = g.attributes.position, uvT = g.attributes.uv, col = new Float32Array(p.count * 3);
  for (let k = 0; k < p.count; k++) { const c = .08 + .5 * ss(0, .8, uvT.getY(k)); col.set([c, c * .75, c * .55], k * 3); }
  g.translate(0, L / 2, 0); g.rotateZ(a + Math.PI / 2); g.translate(Math.cos(a) * (deep ? .46 : .62), 1.75 + Math.sin(a) * (deep ? .95 : 1.25), MOUTH - (deep ? .95 : .66));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); teeth.push(sided(g, 0));
}
const mouthMat = (opts, key) => bend(new THREE.MeshStandardMaterial(opts), OPEN + '//' + key, 'attribute float aSide; uniform float uOpen;\n');
scene.add(new THREE.Mesh(merge(lips), mouthMat({ map: skinMap, bumpMap: skinMap, bumpScale: 3, color: 0xc29a92, roughness: .3, metalness: .05 }, 'lip')));
scene.add(new THREE.Mesh(merge(teeth), mouthMat({ color: 0xe6d8ae, vertexColors: true, bumpMap: skinMap, bumpScale: .6, roughness: .24 }, 'tooth')));
// la gola: un imbuto che sfuma nel nero
const throat = new THREE.CylinderGeometry(.95, .15, 1.6, 24, 6, true); throat.rotateX(Math.PI / 2); throat.scale(.8, 1.6, 1); throat.translate(0, 1.75, MOUTH - .85);
{ const p = throat.attributes.position, col = []; for (let i = 0; i < p.count; i++) { const k = ss(MOUTH - 1.5, MOUTH - .1, p.getZ(i)); col.push(k * k, k * k * .5, k * k * .5); } throat.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); }
scene.add(new THREE.Mesh(throat, new THREE.MeshStandardMaterial({ map: skinMap, color: 0x3a0f0d, vertexColors: true, side: THREE.BackSide, roughness: .85 })));

// ---- tentacoli intorno alla bocca: oscillano piano, ogni tanto uno scatto
const arms = [];
for (let i = 0; i < 9; i++) {
  const a = i / 9 * 6.283 + .35 + (rnd() - .5) * .4, reach = 1.6 + rnd() * 2.2, base = at(a, 1.25, 1.75, -.1), pts = [base];
  for (let k = 1; k <= 4; k++) { const t = k / 4; pts.push(V(base.x * (1 + Math.sin(t * 3.14) * .45) + (rnd() - .5) * .35, Math.max(.1, base.y + (i % 2 ? -.5 : .15) * t * reach * .5 + (rnd() - .5) * .35), MOUTH + t * reach)); }
  const g = tube(pts, (t) => .13 * (1 - t) ** 1.2 + .008, { seg: 40, side: 8, knob: .12, rep: 6 }), ph = new Float32Array(g.attributes.position.count).fill(rnd() * 6.283), len = new Float32Array(ph.length);
  for (let k = 0; k < len.length; k++) len[k] = Math.floor(k / 9) / 40;
  g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1)); g.setAttribute('aLen', new THREE.BufferAttribute(len, 1)); arms.push(g);
}
const armMat = bend(new THREE.MeshStandardMaterial({ map: skinMap, bumpMap: skinMap, bumpScale: 2, color: 0xc0aaa4, roughness: .32 }),
  `float w = aLen * aLen; transformed.x += w * (.34 * sin(uTime * .8 + aPh + aLen * 4.0) + .06 * sin(uTime * 7.0 + aPh * 3.0) * pow(max(0.0, sin(uTime * .53 + aPh * 2.0)), 18.0)); transformed.y += w * .26 * sin(uTime * .63 + aPh * 1.7 + aLen * 5.0);`, 'attribute float aPh, aLen;\n');
scene.add(new THREE.Mesh(merge(arms), armMat));

// ---- occhi: si aprono solo ai margini della vista, si richiudono appena li guardi
const eyeVert = `varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const eyeFrag = `
  uniform float uOpen, uSeed, uDim; uniform vec2 uLook; varying vec2 vUv;
  void main() {
    vec2 p = vUv; float lid = max(0.0, 1.0 - p.x * p.x / .81), h = uOpen * .52 * lid, edge = abs(p.y - .04 * p.x) - h;
    float ball = smoothstep(.03, -.03, edge) * step(abs(p.x), .9);
    float r = length((p - uLook * .22) * vec2(1.0, 1.02)), a = atan(p.y - uLook.y * .22, p.x - uLook.x * .22);
    vec3 white = mix(vec3(.34, .26, .2), vec3(.09, .03, .02), smoothstep(.2, .9, abs(p.x)));
    white = mix(white, vec3(.2, .01, .01), smoothstep(.75, 1.0, sin(a * 11.0 + sin(r * 17.0 + uSeed) * 2.0)) * smoothstep(.35, .7, r));
    vec3 iris = mix(vec3(.95, .55, .06), vec3(.22, .05, .0), smoothstep(.08, .33, r)) * (.8 + .2 * sin(a * 37.0 + uSeed));
    vec3 c = mix(white, iris, smoothstep(.34, .3, r)) * smoothstep(.04, .07, length((p - uLook * .22) * vec2(3.0, 1.0)) - .06);
    c *= .45 + .55 * smoothstep(0.0, -.22, edge); c += vec3(.8, .75, .65) * smoothstep(.07, .02, length(p - uLook * .22 - vec2(-.11, .12)));
    float rim = smoothstep(.17, 0.0, abs(edge)) * lid * smoothstep(.02, .2, uOpen);
    vec3 col = mix(vec3(.055, .022, .016) * rim, c, ball);
    gl_FragColor = vec4(col * uDim, max(ball, rim * .95));
    #include <colorspace_fragment>
  }`;
const eyes = [];
const DOOR_EYES = [[-1.62, 2.2], [1.7, 2.55], [-1.9, .75], [2.2, 1.7]];
for (let i = 0; i < (low ? 22 : 34) + DOOR_EYES.length; i++) {
  const door_ = DOOR_EYES[i - (low ? 22 : 34)];
  const z = -8.5 - rnd() * 18.5, th = i % 2 ? -.1 + rnd() * 1.15 : Math.PI + .1 - rnd() * 1.15, home = door_ ? V(door_[0], door_[1], ENTRY + .27) : surf(z, th, .13), size = .1 + rnd() * rnd() * (door_ ? .07 : .2);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size * 2, size * 1.5), new THREE.ShaderMaterial({ uniforms: { uOpen: { value: 0 }, uSeed: { value: rnd() * 30 }, uDim: { value: 1 }, uLook: { value: new THREE.Vector2() } }, vertexShader: eyeVert, fragmentShader: eyeFrag, transparent: true, depthWrite: false }));
  m.userData = { home, wait: rnd() * 1.5, tilt: (rnd() - .5) * .7, blink: 2 + rnd() * 5 }; m.visible = false; scene.add(m); eyes.push(m);
}

// ---- chi sta dietro: un volto e due mani spingono la membrana in fuori mentre passi
const figures = FIGURES.map(([z, sx, tilt, flip]) => {
  const g = new THREE.PlaneGeometry(1.65 * flip, 1.65, low ? 56 : 88, low ? 56 : 88);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, fog: false, uniforms: { uTime: U.uTime, uPlayer: U.uPlayer, uTorch: U.uTorch, uMap: { value: veinMap }, uFig: { value: figMap }, uPush: { value: 0 } },
    vertexShader: BREATHE + `
      uniform sampler2D uFig; uniform float uPush; varying vec2 vUv; varying vec3 vW;
      void main() {
        vUv = uv; float h = textureLod(uFig, uv, 3.2).r;   // rilievo morbido: i dettagli li da' la foto
        vec3 p = position; p.z += uPush * .34 * h + .012 * sin(uTime * 3.0 + p.y * 9.0) * h;
        vW = breathe((modelMatrix * vec4(p, 1.0)).xyz); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D uMap, uFig; uniform float uPush; uniform vec3 uTorch; varying vec2 vUv; varying vec3 vW;
      void main() {
        float m = texture2D(uFig, vUv).r, round_ = 1.0 - smoothstep(.34, .5, length((vUv - vec2(.5, .52)) * vec2(1.0, 1.08)));
        float a = max(smoothstep(.012, .16, m), round_ * .82) * min(1.0, uPush * 1.6);
        if (a < .02) discard;
        vec3 vein = texture2D(uMap, vUv * 1.15 + .3).rgb, skin = mix(vec3(dot(vein, vec3(.3, .55, .15))), vein, .5);
        float d = length(uTorch - vW), torch = 1.0 / (1.0 + .2 * d * d);
        // la pelle tesa attorno (scura, con le vene) e, dove preme, volto e mani
        vec3 c = skin * (.05 + .35 * torch) + (skin * .9 + .3) * pow(m, 1.7) * vec3(1.15, .8, .66) * (.22 + 1.5 * torch) * mix(vec3(1.0), skin * 3.0, .5);
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const at_ = V(cx(z) + sx * 1.55, 1.62, z); m.position.copy(at_); m.lookAt(cx(z + 2.7), 1.62, z + 2.7); m.rotateZ(tilt); m.visible = false; m.frustumCulled = false; scene.add(m);
  return { m, at: at_, side: sx, t: -1, done: false };
});

// ---- luci: la torcia che hai in mano, un filo dall'alto, il rosso in fondo
scene.add(new THREE.HemisphereLight(0x565a66, 0x1c1512, .55));
const torch = new THREE.PointLight(0xffe6cc, 12, 13, 1.65); scene.add(torch);
const glow = new THREE.PointLight(0x8a2a20, 2.5, 9, 1.6); glow.position.set(0, 3.0, MOUTH + 1.6); scene.add(glow);
const inner = new THREE.PointLight(0xc22008, 0, 3.2, 1.4); inner.position.set(0, 1.7, MOUTH - .55); scene.add(inner);

// ---- suono: un respiro di rumore filtrato e un basso
let au = null;
function sound() {
  if (au) return au.ctx.resume();
  const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
  const ctx = new Ctx(), buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4; const breath = ctx.createGain(); breath.gain.value = 0; src.connect(f).connect(breath).connect(ctx.destination); src.start();
  const osc = ctx.createOscillator(); osc.frequency.value = 43; const low_ = ctx.createGain(); low_.gain.value = 0; osc.connect(low_).connect(ctx.destination); osc.start();
  au = { ctx, f, breath, low: low_ };
}
function thump(vol) {
  if (!au || vol < .004) return;
  const c = au.ctx;
  for (const [at, k] of [[0, 1], [.25, .65]]) { const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(72, t); o.frequency.exponentialRampToValueAtTime(34, t + .16); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol * k, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .24); o.connect(g).connect(c.destination); o.start(t); o.stop(t + .26); }
}
function moan(pan) {
  if (!au) return;
  const c = au.ctx, t = c.currentTime, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), v = c.createOscillator(), vg = c.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(64, t + 2.6); v.frequency.value = 7; vg.gain.value = 9; v.connect(vg).connect(o.frequency);
  f.type = 'lowpass'; f.Q.value = 6; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(220, t + 2.6);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.16, t + .35); g.gain.exponentialRampToValueAtTime(.0001, t + 3);
  let out = o.connect(f).connect(g); if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; out = g.connect(p); }
  out.connect(c.destination); o.start(t); v.start(t); o.stop(t + 3.1); v.stop(t + 3.1);
}

// ---- tu: trascina per guardarti intorno, «Cammina» per andare avanti
const P = { z: +(q.get('z') || START), door: 0, beat: -1, yaw: 0, pitch: .02, walking: false, step: 0, time: 0, open: 0, auto: 0, touched: -9 };
let drag = null;
canvas.addEventListener('pointerdown', (e) => { sound(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return; P.touched = P.time; P.yaw += P.auto + (e.clientX - drag.x) * .0052; P.auto = 0; P.pitch = clamp(P.pitch + (e.clientY - drag.y) * .0042, -1.1, 1.1); drag.x = e.clientX; drag.y = e.clientY; st.style.opacity = 0; });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { drag = null; });
const walk = (v) => { P.walking = v; goBtn.setAttribute('aria-pressed', v); goBtn.textContent = v ? 'Fermati' : 'Cammina'; };
goBtn.onclick = () => { sound(); walk(!P.walking); st.style.opacity = 0; };
document.getElementById('re').onclick = () => { P.z = START; P.door = 0; P.yaw = 0; P.pitch = .02; P.open = 0; P.auto = 0; for (const f of figures) { f.t = -1; f.done = false; f.m.visible = false; } walk(false); };
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

const fwd = V(0, 0, 0), to = V(0, 0, 0);
function update(dt) {
  P.time += dt; const t = P.time;
  // le figure: emergono quando ti avvicini, tremano, riaffondano. Intanto rallenti e la testa si gira da sola (se non la muovi tu)
  let look = 0, lookYaw = 0;
  const path = Math.atan2(-(cx(P.z - 2.2) - cx(P.z)), 2.2);
  for (const f of figures) {
    const ahead = P.z - f.at.z;
    if (!f.done && ahead > 2.2 && ahead < 3.2) { f.done = true; f.t = 0; moan(f.side * .8); }
    if (f.t < 0) continue;
    f.t += dt; const push = ss(0, 1.4, f.t) * (1 - ss(3.8, 4.7, f.t));
    f.m.material.uniforms.uPush.value = push * (1 + .07 * Math.sin(f.t * 17) * Math.sin(f.t * 5.3)); f.m.visible = push > .01;
    if (f.t < 4.7 && P.walking && t - P.touched > 2.5) { const w = ss(.15, 1.3, f.t) * (1 - ss(3.3, 4.5, f.t)); if (w > look) { look = w; const y = Math.atan2(-(f.at.x - camera.position.x), -(f.at.z - P.z)) - P.yaw - path; lookYaw = Math.atan2(Math.sin(y), Math.cos(y)); } }
    if (f.t >= 4.7) f.t = -1;
  }
  P.auto += (look * lookYaw * .92 - P.auto) * Math.min(1, dt * 4);
  // il battito: forte davanti alla membrana, lontano dentro. La membrana si lacera quando arrivi a due passi
  const near = P.z - ENTRY, beat = beatAt(t), cycle = Math.floor(t / 1.15);
  U.uBeat.value = beat; leak.intensity = 1.2 + 3 * beat + 1.5 * P.door;
  if (cycle !== P.beat) { P.beat = cycle; thump(.34 * (near > 0 ? 1 - ss(1, 7.5, near) * .7 : 1 - ss(0, 8, -near) * .85)); }
  if (near < 2.5) P.door = Math.min(1, P.door + dt * .55);
  doorU.uTear.value = ss(0, 1, P.door);
  nestMat.emissiveIntensity = .12 + 1.1 * beat; tunnel.visible = P.door > 0 || P.z < ENTRY;
  if (P.walking) { const v = .95 * (1 - .75 * look) * (near > .4 && near < 2.5 && P.door < .75 ? .25 : 1); P.z = Math.max(STOP, P.z - dt * v); P.step += dt * 5.2 * (1 - .7 * look); if (P.z <= STOP) walk(false); }
  U.uTime.value = t; U.uPlayer.value = P.z;
  camera.position.set(cx(P.z) + Math.sin(P.step * .5) * .035, EYE_Y + Math.abs(Math.sin(P.step)) * .035, P.z); camera.rotation.set(P.pitch, path + P.yaw + P.auto, 0); camera.updateMatrixWorld();
  torch.position.set(cx(P.z - .3) + .15, EYE_Y - .15, P.z - .3); torch.intensity = 12 * (1 + .04 * Math.sin(t * 13) + (Math.sin(t * .7) > .985 ? -.6 : 0)); U.uTorch.value.copy(torch.position);
  // la bocca si apre quando ti avvicini
  const d = P.z - MOUTH, want = .12 * (.5 + .5 * Math.sin(t * 1.25 + MOUTH * .42)) + .55 * (1 - ss(7, 11, d)) + .45 * (1 - ss(4.2, 6.2, d));
  P.open += (want - P.open) * Math.min(1, dt * 1.3); U.uOpen.value = P.open;
  inner.intensity = 1.5 * P.open; glow.intensity = 2 + 2 * P.open + Math.sin(t * 2.5) * P.open;
  camera.getWorldDirection(fwd);
  for (const v of vents) {
    const open = Math.max(0, Math.sin(t * .9 + v.n * 2.1)) ** 1.5; v.g.position.copy(v.home); breatheCpu(v.g.position, t, P.z);
    v.g.lookAt(cx(v.g.position.z + .8), 1.5, v.g.position.z + .8); v.hole.scale.set(.12 + .6 * open, .2 + .95 * open, 1); v.lip.scale.set(.82 + .22 * open, .82 + .22 * open, 1);
  }
  for (const m of eyes) {
    const u = m.userData, U_ = m.material.uniforms; m.position.copy(u.home); breatheCpu(m.position, t, P.z);
    to.copy(m.position).sub(camera.position); const dist = to.length(), front = to.dot(fwd) > 0; to.copy(m.position).project(camera);
    m.lookAt(cx(m.position.z + 1.2), m.position.y, m.position.z + 1.2); m.rotateZ(u.tilt);
    const side = front && dist < 11 && Math.abs(to.x) < 1.35 && Math.abs(to.y) < 1.1 && !(Math.abs(to.x) < .48 && Math.abs(to.y) < .3);
    u.wait = side ? u.wait - dt : .4 + Math.abs(Math.sin(u.tilt * 9)) * 1.4; u.blink -= dt; if (u.blink < -.14) u.blink = 2 + Math.random() * 5;
    const goal = side && u.wait <= 0 && u.blink > 0 ? 1 : 0;
    U_.uOpen.value += (goal - U_.uOpen.value) * Math.min(1, dt * (goal ? 2.2 : u.blink <= 0 ? 30 : 11));
    U_.uLook.value.set(clamp((camera.position.z - m.position.z) * (m.position.x < cx(m.position.z) ? -.4 : .4), -1, 1), clamp((EYE_Y - m.position.y) * .5, -1, 1));
    U_.uDim.value = Math.exp(-dist * dist * .006); m.visible = U_.uOpen.value > .02;
  }
  if (au) { const now = au.ctx.currentTime, b = Math.sin(t * 1.25 + P.z * .42); au.breath.gain.setTargetAtTime((.012 + .05 * b * b) * alive(P.z - 3), now, .08); au.f.frequency.setTargetAtTime(b > 0 ? 520 : 290, now, .25); au.low.gain.setTargetAtTime(.025 + .09 * (1 - ss(4, 14, d)), now, .2); }
}

await Promise.all(waits);
// finche' la membrana e' chiusa il budello non si disegna (lo si compila prima, per non scattare quando si apre)
update(0); scene.updateMatrixWorld(true);
{ const box = new THREE.Box3(); for (const o of [...scene.children]) if ((o.isMesh || o.isGroup) && !o.userData.door && box.setFromObject(o).max.z < ENTRY + .1) tunnel.add(o); }
scene.add(tunnel); tunnel.visible = true;
renderer.compile(scene, camera);
st.textContent = 'Trascina per guardarti intorno · «Cammina» per avanzare';
let last = 0;
const api = window.__c = { P, eyes, paused: false, step: (dt) => update(dt), draw: () => renderer.render(scene, camera), figures, info: () => ({ auto: +P.auto.toFixed(2), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, programs: renderer.info.programs.length, open: +P.open.toFixed(2), eyes: eyes.filter((m) => m.visible).length, z: +P.z.toFixed(2) }) };
renderer.setAnimationLoop((now) => { const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; if (api.paused || document.hidden) return; update(dt); renderer.render(scene, camera); });
