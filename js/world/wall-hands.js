// LE MANI DEL MURO: braccia vere (modello con 17 ossa) che escono da buchi veri nella parete. La breccia si taglia nella geometria del muro che c'e' gia' (pietre della torre o
// parete piana), con lo spessore rotto, schegge incastrate, crepe che seguono le pietre e calcinacci a terra. Nessuna luce in piu': ombra della mano sul muro calcolata dalle ossa.
// Tutte le mani di una parete si disegnano insieme: un modello per distanza (vicina, media, folla) e per lato, le ossa stanno in una texture. Quaranta mani animate costano pochi disegni.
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
  protesa:    { phi: .75, tilt: .72, out: .200, wrist: [-.30, 0, 0], f: [.16, .62, .42], s: .17, t: [.0, .22, .34], hole: [.104, .092], sway: 1.5, turn: 2.2 },
  implorante: { phi: 1.57, tilt: .16, out: .165, wrist: [-.16, .08, 0], f: [.26, .42, .26], s: .10, t: [.02, .16, .20], hole: [.100, .092] },
  pendente:   { phi: -1.57, tilt: .42, out: .125, wrist: [.62, .06, 0], f: [.24, .38, .24], s: .06, t: [.06, .14, .18], hole: [.100, .094] },
  aggrappata: { phi: 0, tilt: .84, out: .090, wrist: [.86, 0, 0], f: [-.05, .30, .20], s: .20, t: [-.05, .10, .14], hole: [.120, .100], touch: true },
  dita:       { phi: -1.57, tilt: .02, out: -.080, wrist: [.05, 0, 0], f: [1.22, .26, .18], s: .15, t: [.55, .6, .5], hole: [.112, .044], touch: true, rise: .026, slit: true },
};

let source = null;
// partenze a riposo per una mano 'vigile' (hands[].from): sta cosi' finche' non ti avvicini, poi passa alla sua posa e fa gli stessi gesti delle altre
const RESTS = { abbandonata: { phi: -1.45, tilt: .30, roll: .16, wrist: [.50, .07, 0], f: [.16, .34, .22], s: .055, t: [.06, .20, .22] } };

export const loadWallHand = (base = 'assets/') => source ??= (async () => {
  const tl = new THREE.TextureLoader(), [gltf, map, normalMap] = await Promise.all([new GLTFLoader().loadAsync(base + 'models/wall_hand.glb'), tl.loadAsync(base + 'tex/wall_hand_c.webp'), tl.loadAsync(base + 'tex/wall_hand_n.webp')]);
  map.colorSpace = THREE.SRGBColorSpace; map.flipY = normalMap.flipY = false; map.anisotropy = 4;
  return { scene: gltf.scene, map, normalMap };
})().catch((e) => { source = null; throw e; });

// pelle: nel buco si spegne, vicino alla pietra e' impolverata. Le ossa arrivano da una texture: una riga per mano, 17 matrici 3x4 e la tinta
const BONES = 17, ROW = BONES * 3 + 1;
function skin(src, U) {
  const m = new THREE.MeshStandardMaterial({ name: 'pelle-del-muro', map: src.map, normalMap: src.normalMap, roughness: .66 }); m.normalScale.set(.95, .95);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform highp sampler2D uBones;uniform vec4 uWall;attribute float aRow;attribute vec4 skinIndex,skinWeight;varying float vOut;varying vec3 vTone;
mat4 wBone(float b){int x=int(b+.5)*3,y=int(aRow+.5);return transpose(mat4(texelFetch(uBones,ivec2(x,y),0),texelFetch(uBones,ivec2(x+1,y),0),texelFetch(uBones,ivec2(x+2,y),0),vec4(0.,0.,0.,1.)));}`)
      .replace('#include <beginnormal_vertex>', 'mat4 wM=wBone(skinIndex.x)*skinWeight.x;if(skinWeight.y>0.)wM+=wBone(skinIndex.y)*skinWeight.y;if(skinWeight.z>0.)wM+=wBone(skinIndex.z)*skinWeight.z;if(skinWeight.w>0.)wM+=wBone(skinIndex.w)*skinWeight.w;\nvec3 objectNormal=normalize(mat3(wM)*normal);')
      .replace('#include <begin_vertex>', `vec3 transformed=(wM*vec4(position,1.)).xyz;vOut=dot(uWall.xyz,transformed)+uWall.w;vTone=texelFetch(uBones,ivec2(${BONES * 3},int(aRow+.5)),0).rgb;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOut;varying vec3 vTone;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=vTone;float wDust=1.-smoothstep(-.02,.06,vOut),wGrey=dot(diffuseColor.rgb,vec3(.3,.59,.11));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(wGrey)*vec3(.80,.76,.70),wDust*.45);')
      .replace('#include <opaque_fragment>', 'float wDeep=smoothstep(-.085,.035,vOut);outgoingLight*=wDeep*wDeep;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'mano-del-muro-folla'; return m;
}

// la pietra del muro, ma dove il colore dei vertici e' nero (fondo del buco, crepe) non resta nemmeno il riflesso della torcia
function broken(src) {
  const m = src.clone(), previous = src.onBeforeCompile, key = src.customProgramCacheKey();
  m.onBeforeCompile = function (s, renderer) { previous.call(this, s, renderer); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight*=smoothstep(.004,.11,vColor.r);\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => key + '|breccia'; return m;
}

// ombra morbida sul muro: 12 segmenti (braccio, palmo, due per dito) proiettati dalla luce, 4 per le mani lontane; il bordo si allarga con la distanza dalla pietra. In piu' il buio attorno alla breccia.
// Una mesh sola per parete: ogni anello legge la sua riga
const SEG = 12;
function shadowMaterial(tex, k) {
  return new THREE.ShaderMaterial({ name: 'ombra-mani', transparent: true, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uSeg: { value: tex }, uK: k },
    vertexShader: 'attribute float aRow;attribute vec2 aAt,aEdge;varying vec2 vP,vE;flat varying int vRow;\n#include <fog_pars_vertex>\nvoid main(){vP=aAt;vE=aEdge;vRow=int(aRow+.5);vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: `uniform highp sampler2D uSeg;uniform float uK;varying vec2 vP,vE;flat varying int vRow;
#include <common>
#include <fog_pars_fragment>
void main(){float free=1.;int n=int(texelFetch(uSeg,ivec2(${SEG * 2},vRow),0).x+.5);for(int i=0;i<n;i++){vec4 A=texelFetch(uSeg,ivec2(i*2,vRow),0),B=texelFetch(uSeg,ivec2(i*2+1,vRow),0);vec2 a=A.xy,d=A.zw-a;float t=clamp(dot(vP-a,d)/max(dot(d,d),1e-6),0.,1.),l=length(vP-a-d*t),r=mix(B.x,B.y,t),s=mix(B.z,B.w,t);free*=1.-(1.-smoothstep(r-s*.55,r+s,l))*r/(r+s*.45);}
float ao=.55*exp(-vE.x*38.),a=(1.-free)*uK;a=1.-(1.-a)*(1.-ao);a*=1.-smoothstep(.86,1.,vE.y);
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
      const near = [], rest = [], R = [[b[0], b[2]], [b[1], b[2]], [b[1], b[3]], [b[0], b[3]]], off = (p, i, lo, hi) => p.every((q) => q.w[i] <= lo) || p.every((q) => q.w[i] >= hi);
      for (let p of polys ?? [corner(w, t)]) {   // prima si isola il riquadro della breccia: il resto del muro resta a pezzi grandi
        if (off(p, 0, b[0], b[1]) || off(p, 1, b[2], b[3])) { rest.push(p); continue; }
        for (let e = 0; e < 4 && p; e++) { const o = clip(p, R[e], R[(e + 1) % 4], -1); if (o && !thinPiece(o)) rest.push(o); p = clip(p, R[e], R[(e + 1) % 4], 1); } if (p) near.push(p);
      }
      polys = near;
      for (let i = 0; i < c.poly.length && polys.length; i++) {
        const S = [c.at, c.poly[i], c.poly[(i + 1) % c.poly.length]], out = [];
        for (let p of polys) { for (let e = 0; e < 3 && p; e++) { const A = S[e], B = S[(e + 1) % 3], o = clip(p, A, B, -1); if (o && !thinPiece(o)) out.push(o); p = clip(p, A, B, 1); } }
        polys = out;
      }
      polys = rest.concat(polys);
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
export function rock(S, at, dirs, c, r, key, tone, uvk, flat) {   // scheggia di blocco: spaccata da piani storti (facce larghe e spigoli mangiati), schiacciata verso il muro
  const h = (k) => H(key, k * 7 + 3, k + 21), planes = Array.from({ length: 7 }, (_, i) => { const a = i * 2.4 + h(i) * 1.6, z = h(i + 10) * 1.7 - .85, q = Math.sqrt(1 - z * z); return [Math.cos(a) * q, Math.sin(a) * q, z, .50 + .26 * h(i + 20)]; }), sx = r * (.85 + .6 * h(4)), sy = r * (.7 + .5 * h(5)), sz = r * flat, rot = h(6) * 6.28, cs = Math.cos(rot), sn = Math.sin(rot);
  const pt = ([x, y, z]) => { const k0 = 1 + (noise(x * 3 + key, y * 3, z * 3) - .5) * .22; let k = 1; for (const [a, b, d, m] of planes) { const q = x * a + y * b + z * d; if (q > m) k = Math.min(k, m / q); } k *= k0; const X = x * k * sx, Y = y * k * sy; return [c[0] + X * cs - Y * sn, c[1] + X * sn + Y * cs, c[2] + z * k * sz]; };
  for (const f of ICO[r > .02 ? 1 : 0]) {
    const L = f.map(pt), W = L.map(at), n = faceN(W[0], W[1], W[2], dirs([(L[0][0] + L[1][0] + L[2][0]) / 3 - c[0], (L[0][1] + L[1][1] + L[2][1]) / 3 - c[1], (L[0][2] + L[1][2] + L[2][2]) / 3 - c[2]]));
    const col = L.map((p) => { const d = tone * (.72 + .5 * noise(p[0] * 40, p[1] * 40, key)) * (.12 + .88 * sm(-.05, .012, p[2])); return [d, d * .97, d * .93]; }), uv = L.map((p) => [(p[0] + p[2] * .7) * uvk + h(8), (p[1] + p[2] * .7) * uvk + h(9)]);
    S.tri(W[0], W[1], W[2], n, uv[0], uv[1], uv[2], col[0], col[1], col[2]);
  }
}

// lastra di blocco: pezzo di faccia della pietra (4-6 lati spezzati) con il suo spessore, sollevato dalla parte del braccio che lo ha spinto fuori
function slab(S, at, dirs, c, R, dir, lift, key, tone, uvk) {
  const h = (k) => H(key, k * 5 + 1, k + 13), n = 4 + Math.floor(h(1) * 2.8), t = [Math.cos(dir), Math.sin(dir)], th = R * (.55 + .4 * h(2)), top = [], rim = [], low = [], turn = (h(3) - .5) * .8, long = .62 + .38 * h(5), rot = h(9) * 3.14;
  const put = (x, y, k, z0) => { const u = -(x * t[0] + y * t[1]) / R, v = (y * t[0] - x * t[1]) / R; return [c[0] + x * k, c[1] + y * k, c[2] + lift * (.30 + .55 * u + turn * v) + z0]; };
  for (let i = 0; i < n; i++) {   // faccia piana, spigolo consumato, spessore che rientra
    const a = (i + (h(i + 10) - .5) * .75) / n * 6.283, r = R * (.78 + .44 * h(i + 20)), X = Math.cos(a) * r, Y = Math.sin(a) * r * long, x = X * Math.cos(rot) - Y * Math.sin(rot), y = X * Math.sin(rot) + Y * Math.cos(rot);
    top.push(put(x, y, .86 + .08 * h(i + 60), 0)); rim.push(put(x, y, 1, -R * (.08 + .14 * h(i + 30)))); low.push(put(x, y, .84 + .14 * h(i + 70), -th));
  }
  const face = (P, out, l) => { const W = P.map(at), nn = faceN(W[0], W[1], W[2], dirs(out)), C = P.map((p) => { const g = tone * l * (.10 + .90 * sm(-.034, .006, p[2])); return [g, g * .98, g * .95]; }), U = P.map((p) => [(p[0] + p[2] * .8) * uvk + h(7), (p[1] + p[2] * .8) * uvk + h(8)]); for (let i = 1; i < P.length - 1; i++) S.tri(W[0], W[i], W[i + 1], nn, U[0], U[i], U[i + 1], C[0], C[i], C[i + 1]); };
  face(top, [0, 0, 1], .85 + .3 * h(40)); for (let i = 0; i < n; i++) { const j = (i + 1) % n, o = [(rim[i][0] + rim[j][0]) / 2 - c[0], (rim[i][1] + rim[j][1]) / 2 - c[1], 0]; face([top[i], top[j], rim[j], rim[i]], [o[0], o[1], R * .5], 1.05); face([rim[i], rim[j], low[j], low[i]], o, .45 + .4 * h(i + 50)); }
}

// disposizione varia: mai due pose uguali vicine, distanze minime, destre e sinistre, taglie, angoli. area: [a0, a1, y0, y1]; poses: un nome ripetuto esce piu' spesso;
// watch: quota di mani 'vigili'; verso: -1 se la luce verso cui si tendono sta a sinistra; avoid: rettangoli liberi [a, y, larghezza, altezza]; focus: punto [a, y] verso cui si tendono tutte
export function scatterHands({ area: [a0, a1, y0, y1], count = 6, seed = 1, minGap = .62, poses = Object.keys(HAND_POSES), avoid = [], scale = [.94, 1.18], watch = 0, verso = 1, focus = null }) {
  const out = []; let last = '';
  for (let tries = 0; out.length < count && tries < count * 90; tries++) {
    const h = (k) => H(tries + seed * 131, k * 5 + 1, seed + k), a = lerp(a0, a1, h(1)), y = lerp(y0, y1, h(2));
    if (out.some((o) => Math.hypot(o.a - a, (o.y - y) * 1.15) < minGap) || avoid.some(([p, q, w, v]) => Math.abs(a - p) < w / 2 + .25 && Math.abs(y - q) < v / 2 + .25)) continue;
    const near = [...out].sort((p, q) => Math.hypot(p.a - a, p.y - y) - Math.hypot(q.a - a, q.y - y)).slice(0, 2).map((o) => o.pose), free = poses.filter((p) => p !== last && !near.includes(p)), pose = free.length ? free[Math.floor(h(3) * free.length) % free.length] : poses[0]; last = pose;
    const phi = HAND_POSES[pose].phi;
    out.push({ a, y, pose, seed: tries * 17 + seed, left: h(4) > .5, scale: lerp(scale[0], scale[1], h(5)), life: h(7) < watch && !HAND_POSES[pose].touch ? 'vigile' : h(6) > .45 ? 'viva' : 'ferma', phi: focus && !HAND_POSES[pose].touch && pose !== 'pendente' ? Math.atan2(focus[1] - y, focus[0] - a) : verso < 0 ? PI - phi : phi });
  }
  return out;
}

// Movimento "vivo" delle dita (-1..1): l'orologio di ogni dito corre irregolare (si ferma, riparte, esita) e ogni tanto parte un piccolo scatto
export function handWave(t, seed, speed = 1, lag = 0) {
  const u = t + 1.15 * Math.sin(t * .67 + seed) + .55 * Math.sin(t * 1.63 + seed * 2.3);
  const jerk = Math.pow(Math.max(0, Math.sin(t * .91 + seed * 3.1) * Math.sin(t * 1.77 + seed * 1.3)), 14);
  return Math.sin(u * .62 * speed + seed * .4 + lag) * .55 + Math.sin(u * .35 * speed + seed * 1.7 + lag * .66) * .45 - jerk * .7;
}

// wall: { mesh (o elenco: pietre + fondo delle fughe), o:[x,y,z] (punto a=0,y=0), r:[..] (verso di a), n:[..] (verso la stanza) } nelle coordinate di parent; hands: [{ a, y, pose, left, scale, life, phi?, seed? }]
// hands[].range: moltiplica la distanza a cui una mano 'vigile' si accorge di chi arriva (1 = da 2,7 m)
// key(v): scrive in v la posizione mondo della luce principale e ritorna la sua forza 0..1 (di solito la torcia); fixed: quella luce non si muove (finestra, lampada), le ombre si calcolano solo quando si muove la mano
// drop: lunghezza massima dell'ombra in metri; pale: chiarezza della pelle; cold: 0..1 pelle piu' livida, per staccare dalle luci calde; crack: spessore delle crepe
export async function createWallHands({ parent, wall, hands, material, base = 'assets/', floor = null, tone = .42, pale = 1, cold = 0, crack = 1, uvScale = 1.1, low = globalThis.__quality === 'low', key = null, fixed = false, lift = fixed ? 0 : .75, drop = fixed ? .30 : .16 }) {
  const src = await loadWallHand(base), group = new THREE.Group(); group.name = 'mani-del-muro'; parent.add(group);
  const o = new V3(...wall.o), r = new V3(...wall.r), n = new V3(...wall.n), ex = new V3().crossVectors(UP, n), flip = Math.sign(ex.dot(r)) || 1, tmp = new V3();
  const at = ([a, y, z]) => [o.x + r.x * a + n.x * z, o.y + y, o.z + r.z * a + n.z * z], dirs = ([a, y, z]) => nrm(r.x * a + n.x * z, y, r.z * a + n.z * z), toWall = (v) => { v.sub(o); return v.set(v.dot(r), v.y, v.dot(n)); };
  const specs = hands.map((h, i) => { const P = HAND_POSES[h.pose], seed = h.seed ?? i * 37 + 5, S = h.scale ?? 1, w = (k) => H(seed, k, 77) - .5;
    return { ...h, P, seed, S, i, phi: (h.phi ?? P.phi) + w(4) * (P.touch ? .30 : .7) * (P.sway || 1), tilt: P.tilt + w(5) * (P.touch ? .06 : .22) * (P.sway || 1) }; });
  // contorno della breccia: la pietra stringe il braccio (sezione inclinata = ellisse), appena piu' larga per chi si muove; la fessura delle dita ha la sua misura
  const cuts = specs.map((h) => { const N = low ? 16 : 24, slit = h.P.slit, b = (armHalf(h.P.out) + .0035) * h.S + (h.life === 'vigile' ? .014 : .003), rx = slit ? h.P.hole[0] * h.S : b / Math.cos(Math.min(1, h.tilt)), ry = slit ? h.P.hole[1] * h.S : b, c = [h.a, h.y + (h.P.rise || 0) * h.S], ca = slit ? 1 : Math.cos(h.phi) * flip, sa = slit ? 0 : Math.sin(h.phi);
    return { at: c, rx: Math.hypot(rx * ca, ry * sa), ry: Math.hypot(rx * sa, ry * ca), poly: Array.from({ length: N }, (_, i) => { const t = (i + (H(h.seed, i, 3) - .5) * .6) / N * 2 * PI, x = Math.cos(t), y = Math.sin(t), k = slit ? .72 + .84 * noise(x * 1.7 + h.seed, y * 1.7, 4.5) + .16 * (H(h.seed, i, 5) - .5) : .92 + .52 * noise(x * 1.9 + h.seed, y * 1.9, 4.5) ** 2 + .14 * H(h.seed, i, 5); return [c[0] + (x * rx * ca - y * ry * sa) * k, c[1] + (x * rx * sa + y * ry * ca) * k]; }) }; });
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
    // blocco spaccato attorno al braccio: lastre sollevate e girate che lo stringono, schegge piccole nel mezzo
    const K = h.P.slit ? 6 : low ? 6 : 11; for (let k = 0; k < K; k++) {
      const i = Math.floor((k + rh(k, 40) * .9) / K * N) % N, [a, y] = c.poly[i], big = k % 2 === 0, R = (big ? .034 + .040 * rh(k, 42) ** 1.5 : .010 + .014 * rh(k, 42)) * h.S, dx = a - c.at[0], dy = y - c.at[1], l = Math.hypot(dx, dy), along = (dx * Math.cos(h.phi) * flip + dy * Math.sin(h.phi)) / l;
      if (h.P.slit ? y < c.at[1] : along > .55 && h.tilt > .55) continue;   // da questa parte passa il braccio
      const w = (l + R * (big ? .72 + .5 * rh(k, 41) : .1 + .9 * rh(k, 41))) / l; const p = [c.at[0] + dx * w, c.at[1] + dy * w, z0[i]], key2 = h.seed * 13 + k * 29; if (big) slab(S, at, dirs, p, R, Math.atan2(dy, dx), R * (.10 + .50 * rh(k, 43)), key2, tone * (.9 + .5 * rh(k, 44)), uvScale); else rock(S, at, dirs, p, R, key2, tone * (.7 + .5 * rh(k, 44)), uvScale, .7);
    }
    // crepe: strisce sottili appoggiate alla quota vera delle pietre
    for (let k = 0; k < (low ? 4 : 9); k++) {
      const i = Math.floor((k + rh(k, 50)) / 9 * N) % N; let [a, y] = c.poly[i], pz = null; const dir = Math.atan2(y - c.at[1], a - c.at[0]) + (rh(k, 51) - .5) * .8, steps = 6 + Math.floor(16 * rh(k, 53) ** 1.4), w0 = (.0022 + .0024 * rh(k, 52)) * crack; let w = w0;
      for (let s = 0; s < steps; s++) {
        const t = dir + (rh(k * 23 + s, 55) - .5) * 2.1, l = .007 + .016 * rh(k * 23 + s, 54), a2 = a + Math.cos(t) * l, y2 = y + Math.sin(t) * l, w2 = w0 * (1 - (s + 1) / steps) * (.6 + .8 * rh(k * 23 + s, 56)) + .0003, z1 = pz ?? depth(ci, a, y), z2 = depth(ci, a2, y2), nx = -Math.sin(t), ny = Math.cos(t);
        if (z1 !== null && z2 !== null && Math.abs(z1 - z2) < .03) { const e = .0014, Q = [[a + nx * w, y + ny * w, z1 + e], [a - nx * w, y - ny * w, z1 + e], [a2 - nx * w2, y2 - ny * w2, z2 + e], [a2 + nx * w2, y2 + ny * w2, z2 + e]].map(at), d = [.006, .005, .004]; S.quad(Q, n.toArray(), [[0, 0], [.01, 0], [.01, .01], [0, .01]], [d, d, d, d]); }
        a = a2; y = y2; w = w2; pz = z2;
      }
    }
    if (floor !== null && h.y < 2.4) for (let k = 0; k < (low ? 4 : specs.length > 16 ? 6 : 11); k++) { const R = .007 + .030 * Math.pow(rh(k, 60), 2.2), f = floor - o.y; const c0 = [h.a + (rh(k, 61) - .5) * .7, f + R * .35, .05 + .32 * Math.pow(rh(k, 62), 1.6)]; rock(S, at, dirs, c0, R, h.seed * 7 + k * 31, tone * .8, uvScale, .8); }
  });
  const stones = S.mesh(broken(material || [].concat(wall.mesh)[0].material), 'brecce'); stones.userData.triangles = S.p.length / 9; group.add(stones);

  // ossa e ombre di tutte le mani in due texture; un disegno per modello e lato
  const n0 = specs.length, tex = (w) => { const t = new THREE.DataTexture(new Float32Array(w * n0 * 4), w, n0, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }, bones = tex(ROW), segs = tex(SEG * 2 + 1), rig = rigOf(src), uK = { value: .6 };
  const L = new V3(), eye = new V3(), inv = new THREE.Matrix4(), light = () => { let k = .55; if (key) { k = key(L); L.applyMatrix4(inv); } else L.copy(eye); L.y += lift; return k; };
  group.updateWorldMatrix(true, false); inv.copy(group.matrixWorld).invert(); eye.set(o.x + n.x * 2, o.y + 1.6, o.z + n.z * 2); light();
  const list = specs.map((h, i) => createHand({ rig, h, cut: cuts[i], row: i, bones: bones.image.data, segs: segs.image.data, drop, basis: { ex, n, pos: at([h.a, h.y, 0]), flip }, L, pale, cold, group }));
  const mat = skin(src, { uBones: { value: bones }, uWall: { value: new THREE.Vector4(n.x, n.y, n.z, -n.dot(o)) } }), hub = new THREE.Box3().setFromPoints(list.map((m) => m.root.position)).expandByScalar(.45).getBoundingSphere(new THREE.Sphere());
  const lods = low ? ['mano-lontana', 'mano-folla'] : ['mano-vicina', 'mano-lontana', 'mano-folla'], reachOf = low ? [2.4, 99] : [2.3, 5, 99], most = low ? [6, 999] : [4, 12, 999];
  const batches = lods.map((name) => [false, true].map((left) => {
    const from = rig.geometry[name], g = new THREE.InstancedBufferGeometry(), rows = new THREE.InstancedBufferAttribute(new Float32Array(n0), 1); for (const k in from.attributes) g.setAttribute(k, from.attributes[k]); rows.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aRow', rows);
    if (left) { const a = from.index.array.slice(); for (let i = 0; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2], a[i + 1]]; g.setIndex(new THREE.BufferAttribute(a, 1)); } else g.setIndex(from.index);
    g.boundingSphere = hub; g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.name = name + (left ? '-sinistra' : '-destra'); m.visible = false; m.userData.rows = rows; group.add(m); return m;
  }));
  const shade = new THREE.Mesh(shadowGeometry(list, at, fixed), shadowMaterial(segs, uK)); shade.name = 'ombra-mani'; shade.renderOrder = 1; group.add(shade);
  const order = [...list], frustum = new THREE.Frustum(), ball = new THREE.Sphere(new V3(), .42), count = lods.map(() => [0, 0]), used = lods.map(() => 0); let lastT = 0, frame = 0;
  const api = {
    group, hands: list, stones, batches: batches.flat(), shade, rig,
    // punto del modello (geometria g, vertice i) nelle coordinate di parent, come lo disegna la scheda grafica: serve alle verifiche
    skinned(hand, g, i, out) { const a = bones.image.data, b = hand.row * ROW * 4, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, p = g.attributes.position, v = [p.getX(i), p.getY(i), p.getZ(i), 1], q = [0, 0, 0]; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k), m = b + si.getComponent(i, k) * 12; if (w) for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) q[y] += w * a[m + y * 4 + x] * v[x]; } return out.set(...q); },
    // t: secondi; player: posizione mondo degli occhi; camera (facoltativa): le mani fuori vista non si disegnano. Le mani lontane si aggiornano piu' di rado
    update(t, player, reduced = false, camera = null) {
      const dt = clamp(t - lastT, 0, .05); lastT = t; frame++; group.updateWorldMatrix(true, false); inv.copy(group.matrixWorld).invert(); eye.copy(player).applyMatrix4(inv); uK.value = .82 * light();
      let moved = false, cast = false; for (const m of list) { const w = m.update(dt, t, eye, L, reduced, frame, fixed); moved ||= w & 1; cast ||= w & 2; } if (moved) bones.needsUpdate = true; if (cast) segs.needsUpdate = true;
      for (let i = 1; i < order.length; i++) { const m = order[i]; let j = i - 1; while (j >= 0 && order[j].state.range > m.state.range) { order[j + 1] = order[j]; j--; } order[j + 1] = m; }
      if (camera) { camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(M4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(group.matrixWorld)); }
      count.forEach((c, i) => { c[0] = c[1] = used[i] = 0; });
      for (const m of order) { ball.center.copy(m.root.position); if (camera && !frustum.intersectsSphere(ball)) continue; let k = 0; while (k < lods.length - 1 && (m.state.range > reachOf[k] || used[k] >= most[k])) k++; used[k]++; const s = m.spec.left ? 1 : 0; batches[k][s].userData.rows.array[count[k][s]++] = m.row; }
      batches.forEach((b, k) => b.forEach((m, s) => { m.geometry.instanceCount = count[k][s]; m.visible = count[k][s] > 0; m.userData.rows.needsUpdate = true; }));
    },
    ready: Promise.resolve(),
    dispose() { group.removeFromParent(); stones.geometry.dispose(); stones.material.dispose(); for (const m of batches.flat()) m.geometry.dispose(); mat.dispose(); shade.geometry.dispose(); shade.material.dispose(); bones.dispose(); segs.dispose(); },
  };
  api.update(0, tmp.set(o.x + n.x * 2, 1.6, o.z + n.z * 2)); return api;
}
const M4 = new THREE.Matrix4();

// scheletro senza le mesh (ogni mano ne copia uno), matrici di posa e geometrie da condividere
// AVAMBRACCIO: il modello dopo il polso e' quasi un tubo (5,2 cm il polso, 6,5 l'avambraccio, con una mano larga 8,7). Qui prende le misure di un braccio vero: polso ovale, testa dell'ulna,
// muscolo che cresce verso il gomito, prima dalla parte del pollice. Solo per le mani del muro: Agnese e il coro usano il modello com'e'. ARM: [metri dal polso, larghezza, spessore] rispetto al modello
const ARM = [[-.034, 1, 1], [-.008, 1.15, 1.14], [.016, 1.17, 1.20], [.05, 1.20, 1.25], [.09, 1.27, 1.33], [.14, 1.32, 1.40], [.20, 1.35, 1.44], [.40, 1.32, 1.42]], WRIST = new V3(.0391, .0558, .0092), ALONG = new V3(.17, 1, 0).normalize();
const armAt = (s, c) => { if (s <= ARM[0][0]) return ARM[0][c]; let i = 1; while (i < ARM.length - 1 && s > ARM[i][0]) i++; const [p, q] = [ARM[i - 1], ARM[i]]; return lerp(p[c], q[c], sm(0, 1, clamp((s - p[0]) / (q[0] - p[0]), 0, 1)) * .5 + clamp((s - p[0]) / (q[0] - p[0]), 0, 1) * .5); };
export const armHalf = (s) => .0325 * armAt(s, 1);   // mezza larghezza a s metri dal polso
function forearm(from) {
  const g = from.clone(), P = g.attributes.position, N = g.attributes.normal, side = new V3(ALONG.y, -ALONG.x, 0), v = new V3(), n = new V3(), box = [9, -9, 9, -9];   // side: verso il dorso; z: verso il mignolo
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).sub(WRIST); if (v.dot(ALONG) > .05) { const x = v.dot(side); box[0] = Math.min(box[0], x); box[1] = Math.max(box[1], x); box[2] = Math.min(box[2], v.z); box[3] = Math.max(box[3], v.z); } }
  const cx = (box[0] + box[1]) / 2, cz = (box[2] + box[3]) / 2, map = (s, x, z) => { const m = sm(.03, .15, s), ulna = .0034 * Math.exp(-(((s - .014) / .013) ** 2) - ((x - .012) / .012) ** 2 - ((z - .018) / .011) ** 2); return [x * armAt(s, 2) + ulna, z * armAt(s, 1) * (1 - .07 * m * Math.tanh(z / .02)) + ulna * .6]; };
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).sub(WRIST); const s = v.dot(ALONG); if (s <= ARM[0][0]) continue;
    const x = v.dot(side) - cx, z = v.z - cz, [X, Z] = map(s, x, z), e = .002, a = map(s + e, x, z), b = map(s - e, x, z), kx = Math.max(.5, (map(s, x + e, z)[0] - map(s, x - e, z)[0]) / (2 * e)), kz = Math.max(.5, (map(s, x, z + e)[1] - map(s, x, z - e)[1]) / (2 * e));
    n.fromBufferAttribute(N, i); const nx = n.dot(side) / kx, nz = n.z / kz, ns = n.dot(ALONG) - nx * (a[0] - b[0]) / (2 * e) - nz * (a[1] - b[1]) / (2 * e);
    P.setXYZ(i, ...v.copy(WRIST).addScaledVector(ALONG, s).addScaledVector(side, X + cx).add(n.set(0, 0, Z + cz)).toArray()); N.setXYZ(i, ...v.set(0, 0, nz).addScaledVector(ALONG, ns).addScaledVector(side, nx).normalize().toArray());
  }
  return g;
}
function rigOf(src) {
  if (src.rig) return src.rig; const geometry = {}; let sk = null; src.scene.updateMatrixWorld(true); src.scene.traverse((o) => { if (o.isSkinnedMesh) { geometry[o.name] = forearm(o.geometry); sk ??= o; } });
  const bones = src.scene.clone(true), gone = []; bones.traverse((o) => { if (o.isSkinnedMesh) gone.push(o); }); for (const o of gone) o.removeFromParent();
  return src.rig = { bones, geometry, names: sk.skeleton.bones.map((b) => b.name), inverse: sk.skeleton.boneInverses.map((m) => m.clone().multiply(sk.bindMatrix)) };
}

// un anello per mano, dal bordo della breccia fin dove arriva l'ombra: dentro il buco non si disegna nulla. aAt: coordinate della mano; aEdge: distanza dal bordo, 0..1 verso l'esterno
function shadowGeometry(list, at, fixed) {
  const p = [], q = [], e = [], w = [], ix = [];
  for (const m of list) {
    const { cut, spec: h, flipSign: flip } = m, N = cut.poly.length, b0 = p.length / 3, cx = cut.at[0] - h.a, cy = cut.at[1] - h.y, far = m.span(), more = .07 + (h.life === 'vigile' ? .10 : 0);
    cut.poly.forEach(([a, y]) => { const dx = a - cut.at[0], dy = y - cut.at[1], l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l; let R = .47; if (fixed) { R = l + .09; for (const [sx, sy, sr] of far) R = Math.max(R, (sx * flip - cx) * ux + (sy - cy) * uy + sr + more); }
      for (const k of [0, 1]) { const X = cx + (k ? ux * R : dx * .97), Y = cy + (k ? uy * R : dy * .97); p.push(...at([h.a + X, h.y + Y, .003])); q.push(X * flip, Y); e.push(k ? R - l : 0, k); w.push(m.row); } });
    for (let i = 0; i < N; i++) { const a = b0 + i * 2, b = b0 + ((i + 1) % N) * 2; if (flip > 0) ix.push(a, a + 1, b, b, a + 1, b + 1); else ix.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', p, 3], ['aAt', q, 2], ['aEdge', e, 2], ['aRow', w, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(ix); return g;
}
function createHand({ rig, h, cut, row, bones, segs, drop, basis, L, pale, cold, group }) {
  const P = h.P, rnd = (k) => H(h.seed, k, 77), root = new THREE.Group(), mirror = new THREE.Group(), reach = new THREE.Group(), model = rig.bones.clone(true), B = {}; root.name = 'mano-' + h.pose;
  root.position.set(...basis.pos); root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(basis.ex, UP, basis.n)); root.updateMatrix(); root.matrixAutoUpdate = false; group.add(root); mirror.scale.set(h.left ? -h.S : h.S, h.S, h.S); mirror.add(reach); reach.add(model);
  model.traverse((o) => { if (o.isBone) B[o.name] = o; }); const chain = rig.names.map((k) => B[k]), tint = new THREE.Color().setHSL(.055 + .03 * rnd(1), .10 + .16 * rnd(2), .46 + .12 * rnd(3)).multiplyScalar(pale).multiply(new THREE.Color(1 - .10 * cold, 1 + .02 * cold, 1 + .26 * cold)), at0 = row * ROW * 4; bones.set([tint.r, tint.g, tint.b, 1], at0 + BONES * 12);
  const rest = {}; for (const k in B) rest[k] = B[k].quaternion.clone();
  // il modello esce dal muro: braccio lungo +z, dorso verso +y, polso nell'origine
  model.updateMatrixWorld(true); const m4 = new THREE.Matrix4().copy(model.matrixWorld).invert(), aq = new THREE.Quaternion(), wp = new V3(), sc = new V3(); m4.clone().multiply(B.arm.matrixWorld).decompose(wp, aq, sc); m4.clone().multiply(B.wrist.matrixWorld).decompose(wp, new THREE.Quaternion(), sc);
  const goal = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(-1, 0, 0), new V3(0, 0, 1), new V3(0, 1, 0))), mq = goal.multiply(aq.invert()); model.quaternion.copy(mq); model.position.copy(wp.applyQuaternion(mq)).negate();
  const { phi, tilt } = h, roll = (h.roll ?? 0) + (rnd(6) - .5) * (P.touch ? .12 : .6) * (P.turn || 1), out = P.out + (P.touch ? 0 : (rnd(7) - .4) * .05);
  const pose = { out, dx: 0, dy: 0, wrist: [P.wrist[0] + (P.touch ? 0 : (rnd(8) - .5) * .25), P.wrist[1] + (rnd(9) - .5) * .16, P.wrist[2]], f: {}, add: {} };
  FINGERS.forEach((f, i) => { const v = P.touch ? .25 : 1; pose.f[f] = [P.f[0] + (rnd(20 + i) - .5) * .26 * v + (i - 1.5) * .05, P.f[1] * (1 + (rnd(24 + i) - .5) * .5 * v) + (i - 1.5) * .04, P.f[2] * (1 + (rnd(28 + i) - .5) * .4 * v), (1.35 - i) * P.s + (rnd(32 + i) - .5) * .05]; pose.add[f] = 0; });
  pose.f.thumb = [P.t[0], P.t[1], P.t[2], 0]; pose.add.thumb = 0;

  // mano abbandonata: dorso in su, il polso cede, le dita si chiudono un po' di piu' verso il mignolo
  const F = RESTS[h.from], own = F && { wrist: pose.wrist, f: pose.f }, loose = F && { thumb: [...F.t, 0] }, qb = new THREE.Quaternion(), pb = new V3(); if (F) { FINGERS.forEach((f, i) => { loose[f] = [F.f[0] + i * .05 + (rnd(40 + i) - .5) * .08, F.f[1] + i * .09 + (rnd(44 + i) - .5) * .10, F.f[2] + i * .05, (1.35 - i) * F.s]; }); pose.wrist = [...own.wrist]; pose.f = {}; for (const f of ALL) pose.f[f] = [...own.f[f]]; }
  const settle = (k) => { for (let i = 0; i < 3; i++) pose.wrist[i] = lerp(F.wrist[i], own.wrist[i], k); for (const f of ALL) for (let i = 0; i < 4; i++) pose.f[f][i] = lerp(loose[f][i], own.f[f][i], k); };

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

  const SG = [['arm', 'wrist', .038, .029], ['wrist', '#', .031, .040], ...FINGERS.flatMap((f) => [[f + '1', f + '2', .0105, .0095], [f + '2', f + 't', .0095, .0075]]), ['thumb1', 'thumb2', .013, .011], ['thumb2', 'thumbt', .011, .008]], a3 = new V3(), b3 = new V3(), Lw = new V3(), rootInv = root.matrix.clone().invert(), palm = new V3(), ends = new V3(), eyeL = new V3(), row0 = row * (SEG * 2 + 1) * 4;
  J['#'] = palm; J['*'] = ends; const FEW = [SG[0], SG[1], ['#', '*', .036, .026], ['thumb1', 'thumbt', .013, .009]];
  const cast = (v, o2, L) => { const z = Math.max(.001, v.z + .015), k = z / Math.max(.25, L.z - v.z); let dx = (v.x - L.x) * k, dy = (v.y - L.y) * k; const l = Math.hypot(dx, dy); if (l > drop) { dx *= drop / l; dy *= drop / l; } o2.set(v.x + dx, v.y + dy, .003 + z * .24); };
  const shade = (few) => { palm.copy(J.middle1).add(J.ring1).multiplyScalar(.5); ends.copy(J.middlet).add(J.ringt).multiplyScalar(.5); const S0 = few ? FEW : SG; S0.forEach(([p, r2, ra, rb], i) => { cast(J[p], a3, Lw); cast(J[r2], b3, Lw); const k = row0 + i * 8; segs[k] = a3.x; segs[k + 1] = a3.y; segs[k + 2] = b3.x; segs[k + 3] = b3.y; segs[k + 4] = ra * h.S; segs[k + 5] = rb * h.S; segs[k + 6] = a3.z; segs[k + 7] = b3.z; }); segs[row0 + SEG * 8] = S0.length; };
  const span = () => { const o2 = []; for (let i = 0; i < SEG; i++) { const k = row0 + i * 8; o2.push([segs[k], segs[k + 1], segs[k + 4] + segs[k + 6]], [segs[k + 2], segs[k + 3], segs[k + 5] + segs[k + 7]]); } return o2; };
  const write = () => chain.forEach((b, i) => { M.multiplyMatrices(root.matrix, b.matrixWorld).multiply(rig.inverse[i]); const e2 = M.elements, k = at0 + i * 12; for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) bones[k + y * 4 + x] = e2[x * 4 + y]; });
  // movimento: lento, sfasato dal mignolo all'indice; ogni tanto una stretta. 'vigile': la mano si accorge di chi arriva
  const life = h.life || 'ferma', ph = rnd(50) * 40, sp = .8 + .5 * rnd(51), S = { near: 0, grab: 0, far: 1 / (h.range || 1), wait: 0, twitch: 0, tx: 0, ty: 0, still: false, dist: 9 };
  const wave = (t, k) => handWave(t, ph + k * 1.9, sp * .95, k * .62);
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
    const turn = alive ? wave(t, 9) * .05 * m : 0;
    if (F) { settle(near); aim(F.phi, F.tilt, F.roll + turn, ex2); qb.copy(reach.quaternion); pb.copy(reach.position); }
    aim(phi, tilt, roll + turn, ex2); if (F) { reach.quaternion.slerpQuaternions(qb, qa.copy(reach.quaternion), near); reach.position.lerpVectors(pb, d.copy(reach.position), near); }
    if (kx > .001) { qa.copy(reach.quaternion); const px = reach.position.x, py = reach.position.y, pz = reach.position.z; aim(P.phi, .12, roll * .4, ex2); q.setFromAxisAngle(u.set(-S.ty, S.tx * mir, 0).normalize().lengthSq() ? u : UP, aimT); reach.quaternion.premultiply(q); reach.position.applyQuaternion(q); reach.quaternion.slerpQuaternions(qa, reach.quaternion.clone(), kx); reach.position.lerpVectors(d.set(px, py, pz), reach.position, kx); }
    bend('wrist', lerp(pose.wrist[0], -.34, near) + (alive ? wave(t, 5) * .075 * m : 0) + g * .25 + tr, pose.wrist[1] + (alive ? wave(t, 7) * .04 * m : 0), pose.wrist[2]);
    ALL.forEach((f, i) => { const a = alive ? (wave(t, 4 - i) * .17 * m + squeeze * (.45 + .1 * i) * sm(0, .7, squeeze + .2)) : 0; finger(f, pose.add[f] * (1 - near) + a * (1 - near * .6) + g * (1.55 + .1 * i) + tr * (i - 2), near * .62 * (1 - g), near * .55 * (1 - g)); });
  };
  const refresh = () => { joints(); if (!P.touch) { let fix = false; for (const f of ALL) if (low1(f) < bedZ) { const w = (bedZ - low1(f)) / .07; const b = B[f + '1']; b.quaternion.multiply(q.setFromEuler(e.set(w, 0, 0))); fix = true; } if (fix) joints(); } write(); };
  refresh(); Lw.copy(L).applyMatrix4(rootInv); shade(false);
  return {
    root, row, spec: h, joints: J, state: S, cut, pose, add: pose.add, flipSign: basis.flip, span,
    update(dt, t, eye, L, reduced, frame, fixed) {   // ritorna 1 se si e' mossa, +2 se e' cambiata l'ombra
      const p = root.position, dist = Math.hypot(eye.x - p.x, eye.z - p.z), dy = eye.y - p.y; S.dist = Math.hypot(dist, dy * .5) * S.far; S.range = Math.hypot(dist, dy); eyeL.copy(eye).applyMatrix4(rootInv); S.dt = Math.min(.12, (S.dt || 0) + dt); let w = 0;
      if (S.still && S.range > 3.6 && (frame + row) % (S.range > 7 ? 4 : 2)) return 0;
      if (S.range < 14 && (life !== 'ferma' || !S.still)) { act(S.dt, t, eye, reduced); refresh(); S.still = true; w = 1; } S.dt = 0;
      if (!S.lit || (fixed ? w : S.range < 7)) { Lw.copy(L).applyMatrix4(rootInv); shade(S.range > 4.5 && !P.touch && life !== 'ferma'); S.lit = true; w |= 2; }
      return w;
    },
  };
}
const tmpZ = new V3(0, 0, 1);
