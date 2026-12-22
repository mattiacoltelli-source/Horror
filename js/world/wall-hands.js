// LE MANI DEL MURO: braccia vere (modello con 17 ossa) che escono da buchi veri nella parete. La breccia si taglia nella geometria del muro che c'e' gia' (pietre della torre o
// parete piana), con lo spessore rotto, schegge incastrate, crepe che seguono le pietre e calcinacci a terra. Nessuna luce in piu': ombra della mano sul muro calcolata dalle ossa.
// Pose a contatto: le dita si chiudono finche' toccano la pietra. Tre comportamenti: 'ferma', 'viva' (dita lente), 'vigile' (si accorge di chi si avvicina).
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';
import { Soup, runSliced, H, noise, sm, nrm, faceN } from './ruined-pillars.js';

const FINGERS = ['index', 'middle', 'ring', 'pinky'], ALL = ['thumb', ...FINGERS], CURL = [.55, .3, .15], V3 = THREE.Vector3, UP = new V3(0, 1, 0), PI = Math.PI;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k;

// phi: verso sul muro in cui si piega il braccio (0 = a destra per chi guarda, PI/2 = su); tilt: inclinazione rispetto alla perpendicolare; out: metri dal muro al polso; wrist: [flessione, lato, torsione]
// f: flessione delle tre falangi; s: apertura a ventaglio; t: pollice; hole: mezzi assi della breccia; touch: le dita cercano la pietra
export const HAND_POSES = {
  tesa:       { phi: -1.57, tilt: .22, out: .150, wrist: [-.72, 0, 0], f: [.02, .24, .14], s: .20, t: [-.10, .06, .10], hole: [.104, .092] },
  artiglio:   { phi: 1.57, tilt: .34, out: .140, wrist: [-.55, 0, 0], f: [.02, .98, .66], s: .20, t: [.0, .40, .60], hole: [.104, .094] },
  implorante: { phi: 1.57, tilt: .16, out: .165, wrist: [-.16, .08, 0], f: [.26, .42, .26], s: .10, t: [.02, .16, .20], hole: [.100, .092] },
  pendente:   { phi: -1.57, tilt: .42, out: .125, wrist: [.62, .06, 0], f: [.24, .38, .24], s: .06, t: [.06, .14, .18], hole: [.100, .094] },
  aggrappata: { phi: 0, tilt: .84, out: .090, wrist: [.86, 0, 0], f: [-.05, .30, .20], s: .20, t: [-.05, .10, .14], hole: [.120, .100], touch: true },
  dita:       { phi: -1.57, tilt: .02, out: -.080, wrist: [.05, 0, 0], f: [1.22, .26, .18], s: .15, t: [.55, .6, .5], hole: [.112, .044], touch: true, rise: .026, slit: true },
};

let source = null;
export const loadWallHand = (base = 'assets/') => source ??= (async () => {
  const tl = new THREE.TextureLoader(), [gltf, map, normalMap] = await Promise.all([new GLTFLoader().loadAsync(base + 'models/wall_hand.glb'), tl.loadAsync(base + 'tex/wall_hand_c.webp'), tl.loadAsync(base + 'tex/wall_hand_n.webp')]);
  map.colorSpace = THREE.SRGBColorSpace; map.flipY = normalMap.flipY = false; map.anisotropy = 4;
  return { scene: gltf.scene, map, normalMap };
})().catch((e) => { source = null; throw e; });

// pelle: nel buco si spegne, vicino alla pietra e' impolverata; una lieve luce rossa passa ai bordi in ombra (dita sottili)
function skin(src, tint) {
  const m = new THREE.MeshStandardMaterial({ name: 'pelle-del-muro', map: src.map, normalMap: src.normalMap, roughness: .66, color: tint }), plane = { value: new THREE.Vector4(0, 0, 1, 0) };
  m.normalScale.set(.95, .95); m.userData.plane = plane;
  m.onBeforeCompile = (s) => {
    s.uniforms.uWall = plane;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uWall;varying float vOut;').replace('#include <project_vertex>', 'vOut=dot(uWall.xyz,transformed)+uWall.w;\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOut;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat wDust=1.-smoothstep(-.02,.06,vOut),wGrey=dot(diffuseColor.rgb,vec3(.3,.59,.11));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(wGrey)*vec3(.80,.76,.70),wDust*.45);')
      .replace('#include <opaque_fragment>', 'float wDeep=smoothstep(-.085,.035,vOut);outgoingLight*=wDeep*wDeep;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'mano-del-muro'; return m;
}

// la pietra del muro, ma dove il colore dei vertici e' nero (fondo del buco, crepe) non resta nemmeno il riflesso della torcia
function broken(src) {
  const m = src.clone(), previous = src.onBeforeCompile, key = src.customProgramCacheKey();
  m.onBeforeCompile = function (s, renderer) { previous.call(this, s, renderer); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight*=smoothstep(.004,.11,vColor.r);\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => key + '|breccia'; return m;
}

// ombra morbida sul muro: 12 segmenti (braccio, palmo, due per dito) proiettati dalla luce; il bordo si allarga con la distanza dalla pietra. In piu' il buio attorno alla breccia
const SEG = 12;
function shadowMaterial() {
  return new THREE.ShaderMaterial({ name: 'ombra-mano', transparent: true, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uA: { value: Array.from({ length: SEG }, () => new THREE.Vector4()) }, uB: { value: Array.from({ length: SEG }, () => new THREE.Vector4()) }, uK: { value: .7 }, uHole: { value: new THREE.Vector4(0, 0, .1, .1) } },
    vertexShader: 'varying vec2 vP;\n#include <fog_pars_vertex>\nvoid main(){vP=position.xy;vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: `uniform vec4 uA[${SEG}],uB[${SEG}],uHole;uniform float uK;varying vec2 vP;
#include <common>
#include <fog_pars_fragment>
void main(){float free=1.;for(int i=0;i<${SEG};i++){vec2 a=uA[i].xy,d=uA[i].zw-a;float t=clamp(dot(vP-a,d)/max(dot(d,d),1e-6),0.,1.),l=length(vP-a-d*t),r=mix(uB[i].x,uB[i].y,t),s=mix(uB[i].z,uB[i].w,t);free*=1.-(1.-smoothstep(r-s*.55,r+s,l))*r/(r+s*.45);}
float h=length((vP-uHole.xy)/uHole.zw),ao=.62*exp(-max(h-.9,0.)*2.1),e=length(vP-uHole.xy)*2.1277;
float a=(1.-free)*uK;a=1.-(1.-a)*(1.-ao);a*=1.-smoothstep(.72,1.,e);
#ifdef USE_FOG
a*=exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
#endif
if(a<.004)discard;gl_FragColor=vec4(0.,0.,0.,a);}` });
}

// --- breccia
// sottrae dal muro i poligoni a stella (nel piano della parete) tagliando i triangoli; ritorna anche la quota della superficie, per appoggiarci crepe e bordo
function* carve(mesh, parent, wallOf, cuts, done) {
  const local2 = new THREE.Matrix4(); for (let o = mesh; o && o !== parent; o = o.parent) { o.updateMatrix(); local2.premultiply(o.matrix); } const toWall = (v) => wallOf(v.applyMatrix4(local2));
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry, names = Object.keys(g.attributes), size = names.map((k) => g.attributes[k].itemSize), P = g.attributes.position, n = P.count / 3, keep = [], add = names.map(() => []), local = cuts.map(() => []);
  const v = new V3(), box = cuts.map((c) => { const b = [1e9, -1e9, 1e9, -1e9]; for (const [a, y] of c.poly) { b[0] = Math.min(b[0], a); b[1] = Math.max(b[1], a); b[2] = Math.min(b[2], y); b[3] = Math.max(b[3], y); } return b; });
  const side = (p, A, B) => (B[0] - A[0]) * (p.w[1] - A[1]) - (B[1] - A[1]) * (p.w[0] - A[0]);
  const mix = (p, q, t) => ({ w: p.w.map((x, i) => lerp(x, q.w[i], t)), v: p.v.map((a, k) => a.map((x, i) => lerp(x, q.v[k][i], t))) });
  const clip = (poly, A, B, s) => { const o = []; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length], a = side(p, A, B) * s, b = side(q, A, B) * s; if (a >= 0) o.push(p); if ((a > 0 && b < 0) || (a < 0 && b > 0)) o.push(mix(p, q, a / (a - b))); } return o.length > 2 ? o : null; };
  const thinPiece = (p) => { let A = 0, L = 0; for (let i = 0; i < p.length; i++) { const a = p[i].w, b = p[(i + 1) % p.length].w; A += a[0] * b[1] - b[0] * a[1]; L = Math.max(L, Math.hypot(a[0] - b[0], a[1] - b[1])); } return Math.abs(A) < L * 2e-5 && Math.abs(p[0].w[2] - p[1].w[2]) < .002; };   // fili senza larghezza rimasti lungo i tagli, anche dentro il buco
  // ogni vertice nuovo ha una sola posizione, condivisa da tutti i triangoli che lo toccano: senza, tra un pezzo e l'altro restano puntini neri
  const pi = names.indexOf('position'), cells = new Map(), Q = 1e-4, verts = [], touched = [], cellOf = (w) => w.map((x) => Math.round(x / Q));
  const weld = (p) => { const c = cellOf(p.w); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const o of cells.get(`${c[0] + i},${c[1] + j},${c[2] + k}`) || []) if (Math.hypot(o.w[0] - p.w[0], o.w[1] - p.w[1], o.w[2] - p.w[2]) < 3e-5) return o; const o = { w: p.w, p: p.v[pi] }, key = c.join(); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(o); verts.push(o); return o; };
  const corner = (w, t) => w.map((q, k) => ({ w: q, v: names.map((nm, i) => Array.from({ length: size[i] }, (_, j) => g.attributes[nm].array[(t * 3 + k) * size[i] + j])) }));
  for (let t = 0; t < n; t++) {
    const w = [0, 1, 2].map((k) => { toWall(v.fromBufferAttribute(P, t * 3 + k)); return [v.x, v.y, v.z]; }), a0 = Math.min(w[0][0], w[1][0], w[2][0]), a1 = Math.max(w[0][0], w[1][0], w[2][0]), y0 = Math.min(w[0][1], w[1][1], w[2][1]), y1 = Math.max(w[0][1], w[1][1], w[2][1]);
    let polys = null, close = false;
    cuts.forEach((c, ci) => {
      const b = box[ci]; if (a1 < b[0] - .5 || a0 > b[1] + .5 || y1 < b[2] - .5 || y0 > b[3] + .5) return; local[ci].push(w); close = true;
      if (a1 < b[0] || a0 > b[1] || y1 < b[2] || y0 > b[3] || Math.abs(w[0][2]) > .3) return;
      polys ??= [corner(w, t)];
      for (let i = 0; i < c.poly.length; i++) {
        const S = [c.at, c.poly[i], c.poly[(i + 1) % c.poly.length]], out = [];
        for (let p of polys) { for (let e = 0; e < 3 && p; e++) { const A = S[e], B = S[(e + 1) % 3], o = clip(p, A, B, -1); if (o && !thinPiece(o)) out.push(o); p = clip(p, A, B, 1); } }
        polys = out;
      }
    });
    if (close) yield;
    if (!close) keep.push(t); else { const own = corner(w, t); own.forEach(weld); touched.push({ t, polys, own }); }
  }
  for (const { polys } of touched) if (polys) for (const p of polys) p.forEach(weld);
  const xs = verts.sort((a, b) => a.w[0] - b.w[0]).map((o) => o.w[0]), from = (x) => { let a = 0, b = xs.length; while (a < b) { const m = (a + b) >> 1; if (xs[m] < x) a = m + 1; else b = m; } return a; };
  const onEdge = (A, B) => { const d = B.w.map((x, i) => x - A.w[i]), l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, l = Math.sqrt(l2), hit = []; if (l < 1e-4) return hit; const xa = Math.min(A.w[0], B.w[0]) - 4e-5, xb = Math.max(A.w[0], B.w[0]) + 4e-5, ya = Math.min(A.w[1], B.w[1]) - 4e-5, yb = Math.max(A.w[1], B.w[1]) + 4e-5; for (let i = from(xa); i < verts.length && xs[i] <= xb; i++) { const o = verts[i]; if (o.w[1] < ya || o.w[1] > yb) continue; const e = [o.w[0] - A.w[0], o.w[1] - A.w[1], o.w[2] - A.w[2]], k = (e[0] * d[0] + e[1] * d[1] + e[2] * d[2]) / l2; if (k * l < 4e-5 || (1 - k) * l < 4e-5) continue; if (Math.hypot(e[0] - d[0] * k, e[1] - d[1] * k, e[2] - d[2] * k) < 3e-5) hit.push([k, o]); } return hit.sort((a, b) => a[0] - b[0]).map(([k]) => mix(A, B, k)); };
  for (const { t, polys, own } of touched) {
    yield;
    let split = false; const full = (polys || [own]).map((p) => p.flatMap((A, i) => { const m = onEdge(A, p[(i + 1) % p.length]); if (m.length) split = true; return [A, ...m]; }));
    if (!polys && !split) { keep.push(t); continue; }
    for (const p of full) {   // a ventaglio dal centro: nessun lato lungo passa sopra un vertice
      const c = { w: null, v: names.map((_, k) => p[0].v[k].map((_, j) => p.reduce((s, q) => s + q.v[k][j], 0) / p.length)) }, tri = p.length === 3 ? [[p[0], p[1], p[2]]] : p.map((q, i) => [c, q, p[(i + 1) % p.length]]);
      for (const T of tri) for (const q of T) { const o = q.w && weld(q); q.v.forEach((x, k) => { for (const y of o && k === pi ? o.p : x) add[k].push(y); }); }
    }
  }
  const out = new THREE.BufferGeometry();
  names.forEach((nm, i) => { const s = size[i], src = g.attributes[nm].array, a = new Float32Array(keep.length * 3 * s + add[i].length); keep.forEach((t, k) => a.set(src.subarray(t * 3 * s, t * 3 * s + 3 * s), k * 3 * s)); a.set(add[i], keep.length * 3 * s); out.setAttribute(nm, new THREE.BufferAttribute(a, s, g.attributes[nm].normalized)); });
  const old = mesh.geometry; mesh.geometry = out; old.dispose();   // la mesh cambia tutta insieme, a lavoro finito
  done.push((ci, a, y) => {   // quota (<= 0 dentro il muro) della superficie nel punto
    let z = null; for (const [A, B, C] of local[ci]) { const d = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); if (Math.abs(d) < 1e-9) continue; const u = ((a - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (y - A[1])) / d, w = ((B[0] - A[0]) * (y - A[1]) - (a - A[0]) * (B[1] - A[1])) / d; if (u < -1e-4 || w < -1e-4 || u + w > 1.0002) continue; const q = A[2] + u * (B[2] - A[2]) + w * (C[2] - A[2]); if (Math.abs(q) < .3 && (z === null || q > z)) z = q; }
    return z;
  });
}
const ICO = [0, 1].map((k) => { const g = new THREE.IcosahedronGeometry(1, k), p = g.attributes.position, o = []; for (let i = 0; i < p.count; i += 3) o.push([0, 1, 2].map((q) => [p.getX(i + q), p.getY(i + q), p.getZ(i + q)])); return o; });
function rock(S, at, dirs, c, r, key, tone, uvk, flat) {   // scheggia di blocco: spaccata da piani storti (facce larghe e spigoli mangiati), schiacciata verso il muro
  const h = (k) => H(key, k * 7 + 3, k + 21), planes = Array.from({ length: 7 }, (_, i) => { const a = i * 2.4 + h(i) * 1.6, z = h(i + 10) * 1.7 - .85, q = Math.sqrt(1 - z * z); return [Math.cos(a) * q, Math.sin(a) * q, z, .50 + .26 * h(i + 20)]; }), sx = r * (.85 + .6 * h(4)), sy = r * (.7 + .5 * h(5)), sz = r * flat, rot = h(6) * 6.28, cs = Math.cos(rot), sn = Math.sin(rot);
  const pt = ([x, y, z]) => { const k0 = 1 + (noise(x * 3 + key, y * 3, z * 3) - .5) * .22; let k = 1; for (const [a, b, d, m] of planes) { const q = x * a + y * b + z * d; if (q > m) k = Math.min(k, m / q); } k *= k0; const X = x * k * sx, Y = y * k * sy; return [c[0] + X * cs - Y * sn, c[1] + X * sn + Y * cs, c[2] + z * k * sz]; };
  for (const f of ICO[r > .02 ? 1 : 0]) {
    const L = f.map(pt), W = L.map(at), n = faceN(W[0], W[1], W[2], dirs([(L[0][0] + L[1][0] + L[2][0]) / 3 - c[0], (L[0][1] + L[1][1] + L[2][1]) / 3 - c[1], (L[0][2] + L[1][2] + L[2][2]) / 3 - c[2]]));
    const col = L.map((p) => { const d = tone * (.72 + .5 * noise(p[0] * 40, p[1] * 40, key)) * (.12 + .88 * sm(-.05, .012, p[2])); return [d, d * .97, d * .93]; }), uv = L.map((p) => [(p[0] + p[2] * .7) * uvk + h(8), (p[1] + p[2] * .7) * uvk + h(9)]);
    S.tri(W[0], W[1], W[2], n, uv[0], uv[1], uv[2], col[0], col[1], col[2]);
  }
}

// disposizione varia: mai due pose uguali vicine, distanze minime, destre e sinistre, taglie, angoli. area: [a0, a1, y0, y1]
export function scatterHands({ area: [a0, a1, y0, y1], count = 6, seed = 1, minGap = .62, poses = Object.keys(HAND_POSES), avoid = [] }) {
  const out = []; let last = '';
  for (let tries = 0; out.length < count && tries < count * 60; tries++) {
    const h = (k) => H(tries + seed * 131, k * 5 + 1, seed + k), a = lerp(a0, a1, h(1)), y = lerp(y0, y1, h(2));
    if (out.some((o) => Math.hypot(o.a - a, (o.y - y) * 1.15) < minGap) || avoid.some(([p, q, w, v]) => Math.abs(a - p) < w / 2 + .25 && Math.abs(y - q) < v / 2 + .25)) continue;
    const near = [...out].sort((p, q) => Math.hypot(p.a - a, p.y - y) - Math.hypot(q.a - a, q.y - y)).slice(0, 2).map((o) => o.pose), free = poses.filter((p) => p !== last && !near.includes(p)), pose = free.length ? free[Math.floor(h(3) * free.length) % free.length] : poses[0]; last = pose;
    out.push({ a, y, pose, seed: tries * 17 + seed, left: h(4) > .5, scale: .94 + .24 * h(5), life: h(6) > .45 ? 'viva' : 'ferma' });
  }
  return out;
}

// wall: { mesh (o elenco: pietre + fondo delle fughe), o:[x,y,z] (punto a=0,y=0), r:[..] (verso di a), n:[..] (verso la stanza) } nelle coordinate di parent; hands: [{ a, y, pose, left, scale, life, phi?, seed? }]
// key(v): scrive in v la posizione mondo della luce principale e ritorna la sua forza 0..1 (di solito la torcia)
export async function createWallHands({ parent, wall, hands, material, base = 'assets/', floor = null, tone = .42, uvScale = 1.1, low = globalThis.__quality === 'low', key = null }) {
  const src = await loadWallHand(base), group = new THREE.Group(); group.name = 'mani-del-muro'; parent.add(group);
  const o = new V3(...wall.o), r = new V3(...wall.r), n = new V3(...wall.n), ex = new V3().crossVectors(UP, n), flip = Math.sign(ex.dot(r)) || 1, tmp = new V3();
  const at = ([a, y, z]) => [o.x + r.x * a + n.x * z, o.y + y, o.z + r.z * a + n.z * z], dirs = ([a, y, z]) => nrm(r.x * a + n.x * z, y, r.z * a + n.z * z), toWall = (v) => { v.sub(o); return v.set(v.dot(r), v.y, v.dot(n)); };
  const specs = hands.map((h, i) => { const P = HAND_POSES[h.pose], seed = h.seed ?? i * 37 + 5, S = h.scale ?? 1, w = (k) => H(seed, k, 77) - .5;
    return { ...h, P, seed, S, i, phi: (h.phi ?? P.phi) + w(4) * (P.touch ? .30 : .7), tilt: P.tilt + w(5) * (P.touch ? .06 : .22) }; });
  // contorno della breccia: spezzato, piu' largo dove spinge il braccio
  const cuts = specs.map((h) => { const N = low ? 18 : 28, rx = h.P.hole[0] * h.S, ry = h.P.hole[1] * h.S, c = [h.a, h.y + (h.P.rise || 0) * h.S]; return { at: c, rx, ry, poly: Array.from({ length: N }, (_, i) => { const t = (i + (H(h.seed, i, 3) - .5) * .6) / N * 2 * PI, k = .72 + .84 * noise(Math.cos(t) * 1.7 + h.seed, Math.sin(t) * 1.7, 4.5) + .16 * (H(h.seed, i, 5) - .5); return [c[0] + Math.cos(t) * rx * k, c[1] + Math.sin(t) * ry * k]; }) }; });
  const depths = []; for (const m of [].concat(wall.mesh)) await runSliced(carve(m, parent, toWall, cuts, depths)); const depth = (ci, a, y) => { let z = null; for (const f of depths) { const q = f(ci, a, y); if (q !== null && (z === null || q > z)) z = q; } return z; }, S = new Soup();
  specs.forEach((h, ci) => {
    const c = cuts[ci], N = c.poly.length, z0 = c.poly.map(([a, y]) => Math.max(-.075, depth(ci, c.at[0] + (a - c.at[0]) * 1.03, c.at[1] + (y - c.at[1]) * 1.03) ?? -.02)), rh = (i, k) => H(h.seed + i, k, 31);
    // spessore del muro spezzato: anelli che rientrano storti, inclinati come il braccio, e finiscono nel buio
    const rings = [[1, null, .95], [.90, -.014, .80], [.84, -.042, .46], [.90, -.10, .15], [1.0, -.19, .014], [.95, -.36, 0]].map(([k, z, l], ri) => c.poly.map(([a, y], i) => { const go = z === null ? 0 : z * Math.tan(h.tilt) * .95, w = k + (ri ? (rh(i, ri) - .5) * .20 + (noise(i * .45, ri, h.seed) - .5) * .12 : 0); return { p: [c.at[0] + (a - c.at[0]) * w + go * Math.cos(h.phi) * flip, c.at[1] + (y - c.at[1]) * w + go * Math.sin(h.phi), z === null ? z0[i] : z * (.6 + .8 * rh(i, ri + 9)) + Math.min(0, z0[i])], l: l * tone * (.72 + .56 * rh(i, ri + 4)) }; }));
    for (let ri = 0; ri < rings.length - 1; ri++) for (let i = 0; i < N; i++) {
      const j = (i + 1) % N, Q = [rings[ri][i], rings[ri][j], rings[ri + 1][j], rings[ri + 1][i]], W = Q.map((q) => at(q.p)), m = [c.at[0] - (Q[0].p[0] + Q[1].p[0]) / 2, c.at[1] - (Q[0].p[1] + Q[1].p[1]) / 2, .02], C = Q.map((q) => [q.l, q.l * .97, q.l * .92]), u0 = i / N * 1.1, U = Q.map((q, k) => [(k === 0 || k === 3 ? u0 : u0 + 1.1 / N) + h.seed * .13, q.p[2] * 1.4]);
      S.tri(W[0], W[1], W[2], faceN(W[0], W[1], W[2], dirs(m)), U[0], U[1], U[2], C[0], C[1], C[2]); S.tri(W[0], W[2], W[3], faceN(W[0], W[2], W[3], dirs(m)), U[0], U[2], U[3], C[0], C[2], C[3]);
    }
    const back = rings[5]; for (let i = 1; i < N - 1; i++) S.tri(at(back[0].p), at(back[i].p), at(back[i + 1].p), n.toArray(), [0, 0], [0, 0], [0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]);
    // schegge incastrate sul bordo: quasi tutte dentro la parete, qualcuna spinta fuori
    const K = low ? 5 : 8; for (let k = 0; k < K; k++) {
      const i = Math.floor((k + rh(k, 40) * .9) / K * N) % N, [a, y] = c.poly[i], big = k % 3 === 0, R = (big ? .034 + .022 * rh(k, 42) : .012 + .014 * rh(k, 42)) * h.S, w = big ? 1.04 + .16 * rh(k, 41) : .86 + .20 * rh(k, 41); if (y < c.at[1] && (h.P.slit || Math.abs(a - c.at[0]) < c.rx * .7)) continue;   // sotto passa il braccio
      rock(S, at, dirs, [c.at[0] + (a - c.at[0]) * w, c.at[1] + (y - c.at[1]) * w, z0[i] - R * (big ? .42 : .25)], R, h.seed * 13 + k * 29, tone, uvScale, .62);
    }
    // crepe: strisce sottili appoggiate alla quota vera delle pietre
    for (let k = 0; k < (low ? 3 : 7); k++) {
      const i = Math.floor((k + rh(k, 50)) / 7 * N) % N; let [a, y] = c.poly[i], pz = null; const dir = Math.atan2(y - c.at[1], a - c.at[0]) + (rh(k, 51) - .5) * .8, steps = 6 + Math.floor(12 * rh(k, 53)), w0 = .0022 + .0024 * rh(k, 52); let w = w0;
      for (let s = 0; s < steps; s++) {
        const t = dir + (rh(k * 23 + s, 55) - .5) * 2.1, l = .007 + .016 * rh(k * 23 + s, 54), a2 = a + Math.cos(t) * l, y2 = y + Math.sin(t) * l, w2 = w0 * (1 - (s + 1) / steps) * (.6 + .8 * rh(k * 23 + s, 56)) + .0003, z1 = pz ?? depth(ci, a, y), z2 = depth(ci, a2, y2), nx = -Math.sin(t), ny = Math.cos(t);
        if (z1 !== null && z2 !== null && Math.abs(z1 - z2) < .03) { const e = .0014, Q = [[a + nx * w, y + ny * w, z1 + e], [a - nx * w, y - ny * w, z1 + e], [a2 - nx * w2, y2 - ny * w2, z2 + e], [a2 + nx * w2, y2 + ny * w2, z2 + e]].map(at), d = [.006, .005, .004]; S.quad(Q, n.toArray(), [[0, 0], [.01, 0], [.01, .01], [0, .01]], [d, d, d, d]); }
        a = a2; y = y2; w = w2; pz = z2;
      }
    }
    if (floor !== null) for (let k = 0; k < (low ? 5 : 11); k++) { const R = .007 + .030 * Math.pow(rh(k, 60), 2.2), f = floor - o.y; const c0 = [h.a + (rh(k, 61) - .5) * .7, f + R * .35, .05 + .32 * Math.pow(rh(k, 62), 1.6)]; rock(S, at, dirs, c0, R, h.seed * 7 + k * 31, tone * .8, uvScale, .8); }
  });
  const stones = S.mesh(broken(material || [].concat(wall.mesh)[0].material), 'brecce'); stones.userData.triangles = S.p.length / 9; group.add(stones);

  const list = specs.map((h, i) => createHand({ src, h, cut: cuts[i], low, basis: { ex, n, pos: at([h.a, h.y, 0]), flip }, group }));
  const L = new V3(), eye = new V3(), inv = new THREE.Matrix4(); let lastT = 0;
  const api = {
    group, hands: list, stones,
    // t: secondi; player: posizione mondo degli occhi. Le mani lontane non costano nulla
    update(t, player, reduced = false) {
      const dt = clamp(t - lastT, 0, .05); lastT = t; group.updateWorldMatrix(true, false); inv.copy(group.matrixWorld).invert(); eye.copy(player).applyMatrix4(inv);
      let k = .55; if (key) { k = key(L); L.applyMatrix4(inv); } else L.copy(eye);
      L.y += .75;   // un po' piu' in alto della torcia: l'ombra si vede sotto la mano, non nascosta dietro
      for (const m of list) m.update(dt, t, eye, L, k, reduced);
    },
    ready: Promise.resolve(),
    dispose() { group.removeFromParent(); stones.geometry.dispose(); stones.material.dispose(); for (const m of list) m.dispose(); },
  };
  api.update(0, tmp.set(o.x + n.x * 2, 1.6, o.z + n.z * 2)); return api;
}

function ringGeometry(cut, h, flip) {   // dal bordo della breccia a un cerchio largo 45 cm: dentro il buco non si disegna nulla
  const p = [], ix = [], N = cut.poly.length, cx = (cut.at[0] - h.a) * flip, cy = cut.at[1] - h.y; for (const [a, y] of cut.poly) { const dx = (a - cut.at[0]) * flip, dy = y - cut.at[1], l = Math.hypot(dx, dy); p.push(cx + dx * .97, cy + dy * .97, 0, cx + dx / l * .47, cy + dy / l * .47, 0); }
  for (let i = 0; i < N; i++) { const a = i * 2, b = ((i + 1) % N) * 2; if (flip > 0) ix.push(a, a + 1, b, b, a + 1, b + 1); else ix.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g;
}
function createHand({ src, h, cut, low, basis, group }) {
  const P = h.P, rnd = (k) => H(h.seed, k, 77), root = new THREE.Group(), mirror = new THREE.Group(), reach = new THREE.Group(), model = src.scene.clone(true), B = {}, meshes = {}; root.name = 'mano-' + h.pose;
  root.matrixAutoUpdate = true; root.position.set(...basis.pos); root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(basis.ex, UP, basis.n)); mirror.scale.set(h.left ? -h.S : h.S, h.S, h.S); root.add(mirror); mirror.add(reach); reach.add(model); group.add(root);
  model.traverse((o) => { if (o.isBone) B[o.name] = o; if (o.isSkinnedMesh) meshes[o.name] = o; });
  const hi = meshes['mano-vicina'], lo = meshes['mano-lontana'], bones = hi.skeleton.bones.map((b) => B[b.name]), skel = new THREE.Skeleton(bones, hi.skeleton.boneInverses);
  const tint = new THREE.Color().setHSL(.055 + .03 * rnd(1), .10 + .16 * rnd(2), .46 + .12 * rnd(3)), mat = skin(src, tint), hub = new THREE.Sphere(new V3(0, 0, 0), .42);
  for (const m of [hi, lo]) { m.bind(skel, m.bindMatrix); m.material = mat; m.boundingSphere = hub; }
  const rest = {}; for (const k in B) rest[k] = B[k].quaternion.clone();
  // il modello esce dal muro: braccio lungo +z, dorso verso +y, polso nell'origine
  model.updateMatrixWorld(true); const m4 = new THREE.Matrix4().copy(model.matrixWorld).invert(), aq = new THREE.Quaternion(), wp = new V3(), sc = new V3(); m4.clone().multiply(B.arm.matrixWorld).decompose(wp, aq, sc); m4.clone().multiply(B.wrist.matrixWorld).decompose(wp, new THREE.Quaternion(), sc);
  const goal = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(-1, 0, 0), new V3(0, 0, 1), new V3(0, 1, 0))), mq = goal.multiply(aq.invert()); model.quaternion.copy(mq); model.position.copy(wp.applyQuaternion(mq)).negate();
  const { phi, tilt } = h, roll = (h.roll ?? 0) + (rnd(6) - .5) * (P.touch ? .12 : .6), out = P.out + (P.touch ? 0 : (rnd(7) - .4) * .05);
  const pose = { out, dx: 0, dy: 0, wrist: [P.wrist[0] + (P.touch ? 0 : (rnd(8) - .5) * .25), P.wrist[1] + (rnd(9) - .5) * .16, P.wrist[2]], f: {}, add: {} };
  FINGERS.forEach((f, i) => { const v = P.touch ? .25 : 1; pose.f[f] = [P.f[0] + (rnd(20 + i) - .5) * .26 * v + (i - 1.5) * .05, P.f[1] * (1 + (rnd(24 + i) - .5) * .5 * v) + (i - 1.5) * .04, P.f[2] * (1 + (rnd(28 + i) - .5) * .4 * v), (1.35 - i) * P.s + (rnd(32 + i) - .5) * .05]; pose.add[f] = 0; });
  pose.f.thumb = [P.t[0], P.t[1], P.t[2], 0]; pose.add.thumb = 0;

  const e = new THREE.Euler(), q = new THREE.Quaternion(), qa = new THREE.Quaternion(), d = new V3(), u = new V3(), D = new V3(), X = new V3(), M = new THREE.Matrix4(), mir = h.left ? -1 : 1;
  const aim = (ph, ti, ro, o2, sx = 0, sy = 0) => {   // orienta il braccio: d = direzione, D = dorso della mano (sempre dalla parte della stanza quando si piega sul muro)
    const c = mir * Math.cos(ph); u.set(c, Math.sin(ph), 0); d.copy(u).multiplyScalar(Math.sin(ti)); d.z = Math.cos(ti); D.copy(u).multiplyScalar(-Math.cos(ti)); D.z = Math.sin(ti); X.crossVectors(D, d); M.makeBasis(X, D, d); reach.quaternion.setFromRotationMatrix(M).multiply(q.setFromAxisAngle(tmpZ, ro)); reach.position.copy(d).multiplyScalar(o2); reach.position.x += sx * mir; reach.position.y += sy;
  };
  const bend = (name, x, y, z) => { e.set(-x, y, z); B[name].quaternion.copy(rest[name]).multiply(q.setFromEuler(e)); };
  const finger = (f, extra, open = 0, fan = 0) => { const p = pose.f[f], k = 1 - open, th = f === 'thumb'; const c = [p[0] * k + extra * CURL[0], Math.max(.02, p[1] * k + extra * CURL[1] * 1.6), Math.max(0, p[2] * k + extra * CURL[2] * 1.6)]; c[0] = clamp(c[0], th ? -.2 : -.38, 1.5); c[1] = Math.min(c[1], 1.75); c[2] = Math.min(c[2], 1.1); bend(f + '1', c[0], 0, p[3] * (1 + fan) * (P.touch ? 1 : 1 - .6 * clamp(c[0], 0, 1))); bend(f + '2', c[1], 0, 0); bend(f + '3', c[2], 0, 0); };
  const J = {}, wallInv = new THREE.Matrix4(), tipLen = .021;
  const joints = () => {   // articolazioni nelle coordinate del muro (z = distanza dalla parete)
    root.updateMatrix(); reach.updateMatrix(); mirror.updateMatrix(); mirror.matrixWorld.copy(mirror.matrix); reach.matrixWorld.multiplyMatrices(mirror.matrix, reach.matrix); for (const c of reach.children) c.updateMatrixWorld(true);
    const g = (k) => (J[k] ??= new V3()).setFromMatrixPosition(B[k].matrixWorld); g('arm'); g('wrist'); for (const f of ALL) { g(f + '1'); g(f + '2'); g(f + '3'); (J[f + 't'] ??= new V3()).set(0, tipLen, 0).applyMatrix4(B[f + '3'].matrixWorld); }
  };
  const low1 = (f) => Math.min(J[f + '2'].z - .0095 * h.S, J[f + '3'].z - .0085 * h.S, J[f + 't'].z - .0060 * h.S);
  if (P.slit) B.thumb1.scale.setScalar(.02);   // il pollice resta dall'altra parte del muro
  aim(phi, tilt, roll, pose.out); bend('wrist', ...pose.wrist); for (const f of ALL) finger(f, 0); joints();
  // prima la mano: aggrappata = palmo a due dita dalla pietra (si cerca col polso); dalla fessura = nocche sul filo del muro (si cerca con l'uscita)
  if (P.touch) { const knob = () => (P.slit ? Math.max : Math.min)(...FINGERS.map((f) => J[f + '1'].z)) / h.S; let a = P.slit ? -.16 : .2, b = P.slit ? 0 : 1.35; for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (P.slit) { pose.out = m; aim(phi, tilt, roll, m); } else { pose.wrist[0] = m; bend('wrist', ...pose.wrist); } joints(); if (P.slit ? knob() < .006 : knob() > .030) a = m; else b = m; } }
  // contatto: ogni dito si chiude finche' il polpastrello tocca la pietra (o si apre se ci finirebbe dentro)
  const bedZ = -.010; for (const f of ALL) { const bad = () => { finger(f, pose.add[f]); joints(); return low1(f) < bedZ + (P.touch ? .0005 : .012); }; let a = -1.3, b = .9; pose.add[f] = 0; if (P.slit && f === 'thumb') continue; if (!P.touch || f === 'thumb') { if (!bad()) continue; b = 0; } for (let k = 0; k < 16; k++) { const m = (a + b) / 2; pose.add[f] = m; if (bad()) b = m; else a = m; } pose.add[f] = a; bad(); }

  const shadow = new THREE.Mesh(ringGeometry(cut, h, basis.flip), shadowMaterial()), Us = shadow.material.uniforms; shadow.position.z = .003; shadow.name = 'ombra-mano'; shadow.renderOrder = 1; root.add(shadow);
  Us.uHole.value.set((cut.at[0] - h.a) * basis.flip, cut.at[1] - h.y, cut.rx, cut.ry);
  const SG = [['arm', 'wrist', .030, .026], ['wrist', '#', .030, .040], ...FINGERS.flatMap((f) => [[f + '1', f + '2', .0105, .0095], [f + '2', f + 't', .0095, .0075]]), ['thumb1', 'thumb2', .013, .011], ['thumb2', 'thumbt', .011, .008]], a3 = new V3(), b3 = new V3(), Lw = new V3(), rootInv = new THREE.Matrix4(), palm = new V3(), eyeL = new V3();
  J['#'] = palm;
  const cast = (v, o2, L) => { const z = Math.max(.001, v.z + .015), k = z / Math.max(.25, L.z - v.z); let dx = (v.x - L.x) * k, dy = (v.y - L.y) * k; const l = Math.hypot(dx, dy); if (l > .16) { dx *= .16 / l; dy *= .16 / l; } o2.set(v.x + dx, v.y + dy, .003 + z * .24); };
  const shade = (L, k) => { palm.copy(J.middle1).add(J.ring1).multiplyScalar(.5); SG.forEach(([p, r2, ra, rb], i) => { cast(J[p], a3, L); cast(J[r2], b3, L); Us.uA.value[i].set(a3.x, a3.y, b3.x, b3.y); Us.uB.value[i].set(ra * h.S, rb * h.S, a3.z, b3.z); }); Us.uK.value = .82 * k; };
  const settle = () => { // piano del muro nelle coordinate della mesh (per polvere e buio)
    model.updateMatrix(); M.multiplyMatrices(reach.matrixWorld, model.matrix); const el = M.elements; mat.userData.plane.value.set(el[2], el[6], el[10], el[14]);
  };
  // movimento: lento, sfasato dal mignolo all'indice; ogni tanto una stretta. 'vigile': la mano si accorge di chi arriva
  const life = h.life || 'ferma', ph = rnd(50) * 40, sp = .8 + .5 * rnd(51), S = { near: 0, grab: 0, wait: 0, twitch: 0, tx: 0, ty: 0, still: false, dist: 9 };
  const wave = (t, k) => Math.sin(t * .53 * sp + ph + k * .62) * .55 + Math.sin(t * .29 * sp + ph * 1.7 + k * .41) * .45;
  const act = (dt, t, eye, reduced) => {
    const m = reduced ? .25 : 1, alive = life !== 'ferma'; let near = 0;
    if (life === 'vigile') {
      S.near += ((S.dist < 2.7 ? sm(2.7, 1.25, S.dist) : 0) - S.near) * (1 - Math.exp(-dt * (S.dist < 2.7 ? 1.5 : .7))); near = S.near;
      const az = Math.atan2(eyeL.x, Math.max(.3, eyeL.z)), el = Math.atan2(eyeL.y, Math.max(.3, eyeL.z)), kk = 1 - Math.exp(-dt * 1.6); S.tx += (clamp(az, -.6, .6) - S.tx) * kk; S.ty += (clamp(el, -.45, .45) - S.ty) * kk;
      S.wait -= dt; if (S.dist < 1.25 && near > .8 && S.wait <= 0) { S.grab = 1; S.wait = 4.5 + 3 * rnd(Math.floor(t) & 63); } S.grab = Math.max(0, S.grab - dt * (S.grab > .68 ? .9 : .5));
    }
    const slow = .5 + .5 * Math.sin(t * .23 * sp + ph), squeeze = alive ? Math.pow(Math.max(0, Math.sin(t * .17 * sp + ph * 2.3)), 10) * m : 0, br = alive ? Math.sin(t * .8 + ph) * .0022 * m : 0, g = S.grab > 0 ? sm(0, .32, 1 - S.grab) * sm(0, .55, S.grab) : 0, tr = near * Math.sin(t * 23 + ph) * .006 * m;
    if (P.touch) {   // aggrappata alla pietra: le dita si staccano una alla volta e tornano giu', mai dentro il muro
      aim(phi, tilt, roll, pose.out); bend('wrist', ...pose.wrist);
      ALL.forEach((f, i) => { const c = Math.sin(t * .42 * sp + ph - i * .55), lift = alive ? Math.pow(Math.max(0, c), 4) * (.22 + .14 * slow) * m * (f === 'thumb' ? .5 : 1) : 0; finger(f, pose.add[f] - lift - near * (.10 + .10 * Math.max(0, Math.sin(t * 2.6 - i * .7)))); });
      return;
    }
    const kx = near * .75, ex2 = pose.out + br + near * .055 + g * .03, aimPh = Math.atan2(S.ty, S.tx * mir * 1 || 1e-6), aimT = Math.min(.42, Math.hypot(S.tx, S.ty) * .7);
    aim(phi, tilt, roll + (alive ? wave(t, 9) * .05 * m : 0), ex2); if (kx > .001) { qa.copy(reach.quaternion); const px = reach.position.x, py = reach.position.y, pz = reach.position.z; aim(P.phi, .12, roll * .4, ex2); q.setFromAxisAngle(u.set(-S.ty, S.tx * mir, 0).normalize().lengthSq() ? u : UP, aimT); reach.quaternion.premultiply(q); reach.position.applyQuaternion(q); reach.quaternion.slerpQuaternions(qa, reach.quaternion.clone(), kx); reach.position.lerpVectors(d.set(px, py, pz), reach.position, kx); }
    bend('wrist', lerp(pose.wrist[0], -.34, near) + (alive ? wave(t, 5) * .075 * m : 0) + g * .25 + tr, pose.wrist[1] + (alive ? wave(t, 7) * .04 * m : 0), pose.wrist[2]);
    ALL.forEach((f, i) => { const a = alive ? (wave(t, 4 - i) * .17 * m + squeeze * (.45 + .1 * i) * sm(0, .7, squeeze + .2)) : 0; finger(f, pose.add[f] * (1 - near) + a * (1 - near * .6) + g * (1.55 + .1 * i) + tr * (i - 2), near * .62 * (1 - g), near * .55 * (1 - g)); });
  };
  joints(); settle();
  const refresh = () => { joints(); if (!P.touch) { let fix = false; for (const f of ALL) if (low1(f) < bedZ) { const w = (bedZ - low1(f)) / .07; const b = B[f + '1']; b.quaternion.multiply(q.setFromEuler(e.set(w, 0, 0))); fix = true; } if (fix) joints(); } settle(); };
  return {
    root, spec: h, meshes: { hi, lo }, joints: J, state: S, cut, shadow, pose, add: pose.add, flipSign: basis.flip,
    update(dt, t, eye, L, k, reduced) {
      const p = root.position, dist = Math.hypot(eye.x - p.x, eye.z - p.z); S.dist = Math.hypot(dist, (eye.y - p.y) * .5); const far = dist > 3.4 || low; hi.visible = !far; lo.visible = far;
      root.updateMatrix(); rootInv.copy(root.matrix).invert(); eyeL.copy(eye).applyMatrix4(rootInv); Lw.copy(L).applyMatrix4(rootInv);
      if (dist < 11 && (life !== 'ferma' || !S.still)) { act(dt, t, eye, reduced); refresh(); S.still = true; }
      if (dist < 7 || !S.lit) { shade(Lw, k); S.lit = true; }
      root.updateMatrixWorld(true);
    },
    dispose() { root.removeFromParent(); mat.dispose(); shadow.geometry.dispose(); shadow.material.dispose(); skel.dispose(); },
  };
}
const tmpZ = new V3(0, 0, 1);
