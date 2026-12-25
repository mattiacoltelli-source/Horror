// LA CATTEDRALE VIVENTE — banco di prova: un tunnel di costole che respira, membrane, occhi che si aprono solo dove non guardi
// e in fondo la bocca verticale. All'inizio e' una chiesa di pietra, ferma; poi la carne la sfonda e comincia a respirare.
// Non fa parte del gioco. Parametri: ?q=low · ?dpr=1 · ?z=-20 (parte da li')
import * as THREE from 'three';

// le immagini sono tutte fatte con Gemini
const TEX = { ossa: './tex/ossa.webp', membrana: './tex/membrana.webp', pelle: './tex/pelle.webp', suolo: './tex/suolo.webp', pietra: './tex/pietra.webp', figura: './tex/figura.webp' };

const q = new URLSearchParams(location.search), low = q.get('q') === 'low';
const canvas = document.getElementById('c'), st = document.getElementById('st'), goBtn = document.getElementById('go');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.has('dpr') ? +q.get('dpr') : low ? 1.2 : 1.6)); renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x020101); scene.fog = new THREE.FogExp2(0x050202, .075);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, .05, 60); camera.rotation.order = 'YXZ';

const MOUTH = -30, EYE_Y = 1.62, STOP = MOUTH + 3.6;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const clamp = THREE.MathUtils.clamp, ss = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b), V = (x, y, z) => new THREE.Vector3(x, y, z);

// quanto e' «viva» la cattedrale a una certa profondita': 0 pietra, 1 carne
const alive = (z) => ss(4, 11, -z);

// ---- il respiro: la stessa deformazione per tutto, cosi' ossa, membrane e occhi restano attaccati. Dietro di te stringe di piu'.
const U = { uTime: { value: 0 }, uPlayer: { value: 0 }, uOpen: { value: 0 }, uTorch: { value: V(0, EYE_Y, 0) } };
const BREATHE = `
  uniform float uTime, uPlayer;
  vec3 breathe(vec3 p) {
    float b = sin(uTime * 1.25 + p.z * .42) * smoothstep(4.0, 11.0, -p.z), behind = smoothstep(.6, 5.0, p.z - uPlayer) * smoothstep(4.0, 11.0, -uPlayer);
    p.x *= 1.0 - (.04 * b + behind * (.2 + .06 * b)) * smoothstep(0.0, 1.0, p.y);
    p.y *= 1.0 - (.02 * b + behind * .09);
    return p;
  }`;
const breatheCpu = (p, t, player) => { const b = Math.sin(t * 1.25 + p.z * .42) * alive(p.z), behind = ss(.6, 5, p.z - player) * alive(player); p.x *= 1 - (.04 * b + behind * (.2 + .06 * b)) * ss(0, 1, p.y); p.y *= 1 - (.02 * b + behind * .09); return p; };

// ---- texture
const loader = new THREE.TextureLoader(), waits = [];
const tile = (t, srgb = true) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const file = (url) => { let done; waits.push(new Promise((r) => { done = r; })); return tile(loader.load(url, done, undefined, done)); };
const boneMap = file(TEX.ossa), skinMap = file(TEX.pelle), veinMap = file(TEX.membrana), floorMap = file(TEX.suolo), stoneMap = file(TEX.pietra), figMap = file(TEX.figura);
figMap.colorSpace = THREE.NoColorSpace; figMap.wrapS = figMap.wrapT = THREE.ClampToEdgeWrapping;

// ---- materiali. Con `church` la trama passa dalla pietra (vicino all'ingresso) a quella viva, a chiazze
const bend = (mat, extra = '', head = '', church = false) => {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: U.uTime, uPlayer: U.uPlayer, uOpen: U.uOpen, uStone: { value: stoneMap } });
    sh.vertexShader = BREATHE + '\n' + head + (church ? 'varying float vAlive;\n' : '') + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + extra + (church ? '\nvAlive = smoothstep(4.0, 11.0, -transformed.z);' : '') + '\ntransformed = breathe(transformed);');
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

// ---- le costole: due archi per campata, con la spina in chiave di volta
const RIBS = 19, ribs = [], bones = [];
for (let i = 0; i < RIBS; i++) {
  const z = .8 - i * 1.62 + (rnd() - .5) * .25, w = 2.25 + Math.sin(i * 1.7) * .16 + (rnd() - .5) * .18, h = 3.55 + Math.sin(i * .9) * .25;
  const a = alive(z), mix = THREE.MathUtils.lerp;
  const both = [-1, 1].map((s) => {
    const j = () => (rnd() - .5) * .2 * a, pts = [V(s * w, -.15, z + j()), V(s * (w + .18 + j()), 1.05, z - .12 * a + j()), V(s * (w - .2), 2.3 + j(), z + .05 + j()), V(s * w * .55, h - .28, z + .2 * a + j()), V(-s * .04, h, z + .3 * a)];
    bones.push(tube(pts, (t) => mix(.17, .19 - .09 * t + .07 * Math.exp(-t * 9), a), { seg: low ? 28 : 40, side: a < .3 ? 8 : low ? 7 : 9, knob: .015 + .17 * a, rep: 4 }));
    if (a > .4) bones.push(tube([V(s * (w + .1), .1, z - .45), V(s * (w + .28), 1.3, z - .75 + j()), V(s * (w - .1), 2.45, z - .5 + j()), V(s * w * .5, h - .15, z - .2)], (t) => .055 - .03 * t, { seg: 24, side: 6, knob: .3 }));   // costa secondaria
    bones.push(blob(V(s * (w + .05), .06, z), .34 - .08 * (1 - a), .2, .3 - .06 * (1 - a), a > .3 ? 1 : 0));   // base
    if (a > .55 && rnd() < .7) { const q0 = pts[2].clone(); bones.push(tube([q0, q0.clone().add(V(-s * .28, -.08, j())), q0.clone().add(V(-s * .42, -.42 - rnd() * .3, j()))], (t) => .06 * (1 - t) + .004, { seg: 12, side: 5, knob: .1 })); }   // uncino
    return new THREE.CatmullRomCurve3(pts);
  });
  if (a > .3) for (let k = 0; k < 3; k++) bones.push(blob(V((rnd() - .5) * .1, h + .02, z + .3 - k * .52), .17, .11, .24));
  else bones.push(blob(V(0, h - .02, z), .24, .22, .2, 0));   // chiave di volta
  ribs.push(both);
}
scene.add(new THREE.Mesh(merge(bones), bone));

// ---- membrane tese tra una costola e l'altra, con la luce che passa da dietro
const skins = [];
for (let i = 0; i + 1 < RIBS; i++) for (let s = 0; s < 2; s++) {
  const A = ribs[i][s], B = ribs[i + 1][s], sx = s ? 1 : -1, nu = low ? 14 : 22, nv = 8, sag = .2 + rnd() * .32, ou = rnd(), ov = rnd(), torn = rnd() < .24 ? [.2 + rnd() * .55, .25 + rnd() * .5, .2 + rnd() * .18] : [0, 0, -1];
  const pos = [], uv = [], out = [], idx = [];
  for (let a = 0; a <= nu; a++) for (let b = 0; b <= nv; b++) {
    const t = a / nu, v = b / nv, pa = A.getPointAt(t), pb = B.getPointAt(t), p = pa.lerp(pb, v), dir = V(sx, (p.y - 1.5) * .7, 0).normalize(), belly = Math.sin(Math.PI * v) * Math.sin(Math.PI * Math.min(1, t * 1.05));
    p.addScaledVector(dir, belly * sag + Math.sin(t * 23 + v * 7 + i) * .025);
    pos.push(p.x, p.y, p.z); uv.push(t * 1.6 + ou, v * .8 + ov); out.push(dir.x * belly, dir.y * belly, 0, v, t);
  }
  for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) {
    const k = a * (nv + 1) + b; idx.push(k, k + 1, k + nv + 1, k + 1, k + nv + 2, k + nv + 1);
  }
  const g = new THREE.BufferGeometry(), o = new Float32Array(out), n = o.length / 5, aHole = new Float32Array(n * 3), aOut = new Float32Array(n * 3), aEdge = new Float32Array(n * 2);
  for (let k = 0; k < n; k++) { aOut.set([o[k * 5], o[k * 5 + 1], o[k * 5 + 2]], k * 3); aEdge.set([o[k * 5 + 3], o[k * 5 + 4]], k * 2); aHole.set(torn, k * 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aOut', new THREE.BufferAttribute(aOut, 3)); g.setAttribute('aEdge', new THREE.BufferAttribute(aEdge, 2)); g.setAttribute('aHole', new THREE.BufferAttribute(aHole, 3)); g.setIndex(idx); g.computeVertexNormals(); skins.push(g);
}
const membraneMat = new THREE.ShaderMaterial({
  side: THREE.DoubleSide, fog: false, uniforms: { uTime: U.uTime, uPlayer: U.uPlayer, uTorch: U.uTorch, uMap: { value: veinMap }, uStone: { value: stoneMap } },
  vertexShader: BREATHE + `
    attribute vec3 aOut, aHole; attribute vec2 aEdge; varying vec3 vHole; varying vec2 vUv, vEdge; varying vec3 vW, vN; varying float vAlive;
    void main() {
      vUv = uv; vEdge = aEdge; vHole = aHole; vec3 p = position; vAlive = smoothstep(4.0, 11.0, -p.z);
      p += aOut * vAlive * (.13 * sin(uTime * 1.25 + p.z * .42 + 1.3) + .035 * sin(uTime * 3.7 + p.z * 2.0 + p.y * 3.0));   // si gonfiano col respiro
      vW = breathe(p); vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D uMap, uStone; uniform float uTime; uniform vec3 uTorch; varying vec3 vHole; varying vec2 vUv, vEdge; varying vec3 vW, vN; varying float vAlive;
    void main() {
      vec3 raw = texture2D(uMap, vUv).rgb, tex = mix(vec3(dot(raw, vec3(.3, .55, .15))), raw, .72), L = uTorch - vW; float d = length(L);
      // lo strappo: bordo sfrangiato dalla trama stessa
      float torn = length(vec2((vEdge.y - vHole.x) * 2.4, vEdge.x - vHole.y)) - vHole.z + (texture2D(uMap, vUv * 3.1).r - .35) * .34 + .05 * sin(vEdge.x * 41.0 + vEdge.y * 67.0);
      float al = smoothstep(.38, .62, vAlive * 1.8 - .4 + (texture2D(uMap, vUv * .7).r - .3) * 1.4);
      if (vHole.z > 0.0 && torn < 0.0 && al > .5) discard;
      float torch = abs(dot(normalize(vN), L / d)) / (1.0 + .28 * d * d);
      // un battito di luce che viaggia dietro la pelle, dal fondo verso di te
      float beat = pow(.5 + .5 * sin(vW.z * .55 - uTime * 2.1), 8.0), thin = sin(3.14159 * vEdge.x) * sin(3.14159 * min(1.0, vEdge.y * 1.05));
      vec3 c = tex * torch * 1.7 + tex * tex * vec3(1.5, .62, .42) * thin * (.05 + .7 * beat);
      c *= .35 + .65 * smoothstep(0.0, .22, min(vEdge.x, 1.0 - vEdge.x)); if (vHole.z > 0.0) c *= .25 + .75 * smoothstep(0.0, .09, torn);
      // verso l'ingresso e' ancora muro: la carne lo sfonda a chiazze, con un bordo scuro
      vec3 wall = texture2D(uStone, vec2(vW.z * .42, vEdge.y * 1.9)).rgb * torch * 1.9;
      c = mix(wall, c, al) * (1.0 - .75 * al * (1.0 - al) * 4.0);
      c = mix(vec3(.0016, .0004, .0004), c, exp(-d * d * .006));
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
scene.add(new THREE.Mesh(merge(skins), membraneMat));

// ---- suolo, e il buio oltre le membrane
const floor = new THREE.PlaneGeometry(9, 36, 30, 120); floor.rotateX(-Math.PI / 2); floor.translate(0, 0, -15);
{ const p = floor.attributes.position, uv = floor.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, .05 * Math.sin(x * 2.3 + z * 1.7) * Math.sin(z * .8) - .02); uv.setXY(i, x / 3.1, z / 3.1); } floor.computeVertexNormals(); }
scene.add(new THREE.Mesh(floor, ground));
// dietro di te all'ingresso: muro, nessuna porta
{ const g = new THREE.PlaneGeometry(7, 6, 1, 1), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 2.6); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: stoneMap, bumpMap: stoneMap, bumpScale: 2, color: 0x8c8c94, roughness: .85 })); m.rotation.y = Math.PI; m.position.set(0, 2.9, 2.1); scene.add(m); }
const roots = [];
for (let i = 0; i < 34; i++) { const z = -6 - rnd() * 22, s = rnd() < .5 ? -1 : 1, x = s * (.6 + rnd() * 1.6); roots.push(tube([V(s * 2.5, .05, z), V(x + s * .5, .04 + rnd() * .06, z + (rnd() - .5)), V(x * .5, .015, z + (rnd() - .5) * 2.4)], (t) => .09 * (1 - t) + .008, { seg: 16, side: 5, knob: .35 })); }
scene.add(new THREE.Mesh(merge(roots), bone));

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
for (let i = 0; i < (low ? 22 : 34); i++) {
  const r = 7 + Math.floor(rnd() * (RIBS - 8)), s = i % 2, t = .18 + rnd() * .5, pa = ribs[r][s].getPointAt(t), pb = ribs[r + 1][s].getPointAt(t), home = pa.lerp(pb, .25 + rnd() * .5);
  home.x += (s ? 1 : -1) * -.02; const size = .12 + rnd() * rnd() * .2;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size * 2, size * 1.5), new THREE.ShaderMaterial({ uniforms: { uOpen: { value: 0 }, uSeed: { value: rnd() * 30 }, uDim: { value: 1 }, uLook: { value: new THREE.Vector2() } }, vertexShader: eyeVert, fragmentShader: eyeFrag, transparent: true, depthWrite: false }));
  m.userData = { home, wait: rnd() * 1.5, tilt: (rnd() - .5) * .7, blink: 2 + rnd() * 5 }; m.visible = false; scene.add(m); eyes.push(m);
}

// ---- chi sta dietro: un volto e due mani spingono la membrana in fuori mentre passi
const figures = [[-12.6, -1, .12, 1], [-17.6, 1, -.2, -1], [-22.4, -1, .34, 1]].map(([z, sx, tilt, flip]) => {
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
  m.position.set(sx * 1.6, 1.62, z); m.lookAt(0, 1.62, z + 2.7); m.rotateZ(tilt); m.visible = false; m.frustumCulled = false; scene.add(m);
  return { m, at: V(sx * 1.6, 1.62, z), side: sx, t: -1, done: false };
});

// ---- luci: la torcia che hai in mano, un filo dall'alto, il rosso in fondo
scene.add(new THREE.HemisphereLight(0x565a66, 0x1c1512, .75));
const torch = new THREE.PointLight(0xffe6cc, 17, 13, 1.65); scene.add(torch);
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
const P = { z: +(q.get('z') || .2), yaw: 0, pitch: .02, walking: false, step: 0, time: 0, open: 0, auto: 0, touched: -9 };
let drag = null;
canvas.addEventListener('pointerdown', (e) => { sound(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return; P.touched = P.time; P.yaw += P.auto + (e.clientX - drag.x) * .0052; P.auto = 0; P.pitch = clamp(P.pitch + (e.clientY - drag.y) * .0042, -1.1, 1.1); drag.x = e.clientX; drag.y = e.clientY; st.style.opacity = 0; });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { drag = null; });
const walk = (v) => { P.walking = v; goBtn.setAttribute('aria-pressed', v); goBtn.textContent = v ? 'Fermati' : 'Cammina'; };
goBtn.onclick = () => { sound(); walk(!P.walking); st.style.opacity = 0; };
document.getElementById('re').onclick = () => { P.z = .2; P.yaw = 0; P.pitch = .02; P.open = 0; P.auto = 0; for (const f of figures) { f.t = -1; f.done = false; f.m.visible = false; } walk(false); };
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

const fwd = V(0, 0, 0), to = V(0, 0, 0);
function update(dt) {
  P.time += dt; const t = P.time;
  // le figure: emergono quando ti avvicini, tremano, riaffondano. Intanto rallenti e la testa si gira da sola (se non la muovi tu)
  let look = 0, lookYaw = 0;
  for (const f of figures) {
    const ahead = P.z - f.at.z;
    if (!f.done && ahead > 2.2 && ahead < 3.2) { f.done = true; f.t = 0; moan(f.side * .8); }
    if (f.t < 0) continue;
    f.t += dt; const push = ss(0, 1.4, f.t) * (1 - ss(3.8, 4.7, f.t));
    f.m.material.uniforms.uPush.value = push * (1 + .07 * Math.sin(f.t * 17) * Math.sin(f.t * 5.3)); f.m.visible = push > .01;
    if (f.t < 4.7 && P.walking && t - P.touched > 2.5) { const w = ss(.15, 1.3, f.t) * (1 - ss(3.3, 4.5, f.t)); if (w > look) { look = w; const y = Math.atan2(-(f.at.x - camera.position.x), -(f.at.z - P.z)) - P.yaw; lookYaw = Math.atan2(Math.sin(y), Math.cos(y)); } }
    if (f.t >= 4.7) f.t = -1;
  }
  P.auto += (look * lookYaw * .92 - P.auto) * Math.min(1, dt * 4);
  if (P.walking) { const v = .95 * (1 - .75 * look); P.z = Math.max(STOP, P.z - dt * v); P.step += dt * 5.2 * (1 - .7 * look); if (P.z <= STOP) walk(false); }
  U.uTime.value = t; U.uPlayer.value = P.z;
  camera.position.set(Math.sin(P.step * .5) * .035, EYE_Y + Math.abs(Math.sin(P.step)) * .035, P.z); camera.rotation.set(P.pitch, P.yaw + P.auto, 0); camera.updateMatrixWorld();
  torch.position.set(camera.position.x + .15, EYE_Y - .15, P.z - .3); torch.intensity = 17 * (1 + .04 * Math.sin(t * 13) + (Math.sin(t * .7) > .985 ? -.6 : 0)); U.uTorch.value.copy(torch.position);
  // la bocca si apre quando ti avvicini
  const d = P.z - MOUTH, want = .12 * (.5 + .5 * Math.sin(t * 1.25 + MOUTH * .42)) + .55 * (1 - ss(7, 11, d)) + .45 * (1 - ss(4.2, 6.2, d));
  P.open += (want - P.open) * Math.min(1, dt * 1.3); U.uOpen.value = P.open;
  inner.intensity = 1.5 * P.open; glow.intensity = 2 + 2 * P.open + Math.sin(t * 2.5) * P.open;
  camera.getWorldDirection(fwd);
  for (const m of eyes) {
    const u = m.userData, U_ = m.material.uniforms; m.position.copy(u.home); breatheCpu(m.position, t, P.z);
    to.copy(m.position).sub(camera.position); const dist = to.length(), front = to.dot(fwd) > 0; to.copy(m.position).project(camera);
    // due centimetri verso il centro, cosi' non affondano nella membrana che si gonfia
    m.position.x -= Math.sign(m.position.x) * (.13 * Math.max(0, Math.sin(t * 1.25 + m.position.z * .42 + 1.3)) * .5 + .02);
    m.lookAt(camera.position.x * .5, m.position.y, m.position.z + 1.2); m.rotateZ(u.tilt);
    const side = front && dist < 11 && Math.abs(to.x) < 1.35 && Math.abs(to.y) < 1.1 && !(Math.abs(to.x) < .48 && Math.abs(to.y) < .3);
    u.wait = side ? u.wait - dt : .4 + Math.abs(Math.sin(u.tilt * 9)) * 1.4; u.blink -= dt; if (u.blink < -.14) u.blink = 2 + Math.random() * 5;
    const goal = side && u.wait <= 0 && u.blink > 0 ? 1 : 0;
    U_.uOpen.value += (goal - U_.uOpen.value) * Math.min(1, dt * (goal ? 2.2 : u.blink <= 0 ? 30 : 11));
    U_.uLook.value.set(clamp((camera.position.z - m.position.z) * (m.position.x < 0 ? -.4 : .4), -1, 1), clamp((EYE_Y - m.position.y) * .5, -1, 1));
    U_.uDim.value = Math.exp(-dist * dist * .006); m.visible = U_.uOpen.value > .02;
  }
  if (au) { const now = au.ctx.currentTime, b = Math.sin(t * 1.25 + P.z * .42); au.breath.gain.setTargetAtTime((.012 + .05 * b * b) * alive(P.z - 3), now, .08); au.f.frequency.setTargetAtTime(b > 0 ? 520 : 290, now, .25); au.low.gain.setTargetAtTime(.025 + .09 * (1 - ss(4, 14, d)), now, .2); }
}

await Promise.all(waits);
renderer.compile(scene, camera);
st.textContent = 'Trascina per guardarti intorno · «Cammina» per avanzare';
let last = 0;
const api = window.__c = { P, eyes, paused: false, step: (dt) => update(dt), draw: () => renderer.render(scene, camera), figures, info: () => ({ auto: +P.auto.toFixed(2), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, programs: renderer.info.programs.length, open: +P.open.toFixed(2), eyes: eyes.filter((m) => m.visible).length, z: +P.z.toFixed(2) }) };
renderer.setAnimationLoop((now) => { const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; if (api.paused || document.hidden) return; update(dt); renderer.render(scene, camera); });
