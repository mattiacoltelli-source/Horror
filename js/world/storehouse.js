// Magazzino: arredi e strutture veri (nessuna foto incollata). Capriate e colonne d'acciaio, scaffalature da bancale piene di cartoni,
// casse e sacchi; dentro la gabbia di rete a sinistra, le reliquie portate via dalla cappella (statua velata, crocifissi, candele, libri).
// Tutto esce da un solo atlante (tools/magazzino/texture.py): una mesh per zona, nessuna luce aggiunta alla scena.
// La zona che sprofonda durante la fuga e' separata per lato e resta sotto i 3 m: warehouse-bridge la porta giu' insieme al pavimento.
import * as THREE from 'three';
import { TILES } from './materials.js';
import { wetFloor } from './wet-floor.js';
import { addContactShadow } from './contact-shadows.js';

const DIR = 'assets/models/magazzino/', D2 = Math.PI / 2;
const C = {"cassa1":[0,0,512,512],"cassa2":[512,0,512,384],"cassa3":[1024,0,512,384],"cart1":[1536,0,512,384],"cart2":[512,384,512,384],"cart3":[1024,384,512,384],"cart4":[1536,384,512,384],"iuta":[0,512,512,512],"assi":[512,768,512,512],"scuro":[0,1024,512,512],"asse":[512,1280,512,128],"assescura":[512,1408,512,128],"montante":[1024,768,96,1024],"trave":[1120,768,416,96],"ferro":[1120,864,416,416],"libri1":[1536,768,512,160],"libri2":[1536,928,512,160],"pagine":[1536,1088,256,64],"cuoio":[1792,1088,256,192],"oro":[1536,1152,256,128],"pietra":[0,1536,512,512],"cera":[1536,1280,128,128],"quadro1":[512,1536,384,512],"stoffa":[1664,1280,384,256]};
const LUNGHE = { asse: 1.3, assescura: 1.3, trave: 1.6, montante: 2.2, oro: .8 };   // celle venate: metri coperti dalla lunghezza intera
export const TRUSSES = [3.2, 7.6, 10.5, 13.45, 20.2, 23.15, 27.9, 30.8, 34.2];   // mai sotto le lastre del soffitto che cadono (ROOF_BAYS)
TILES.muro = [12, 6.5]; TILES.cemento = [4, 4];

// luci finte dentro i materiali: candele della gabbia, candela sul banco, finestra alta. Costano tre distanze per pixel, non una luce vera.
const glow = { uStPos: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uStCol: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] }, uStRoot: { value: new THREE.Vector3() } };
// pozze: specchiano le lampade appese (livello vero, le stesse della luce precalcolata) e un filo di soffitto
export const lampMirror = { uStLamp: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] }, uStLevel: { value: new THREE.Vector4() }, uStTint: { value: new THREE.Color(1, .8, .55) } };
function mirror(material) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = function (s, r) {
    before.call(this, s, r); Object.assign(s.uniforms, lampMirror);
    s.fragmentShader = 'uniform vec3 uStLamp[3];uniform vec4 uStLevel;uniform vec3 uStTint;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
    { float wet=max(wetPool,wetRim*.35);if(wet>.01){vec3 P=vStW-uStRoot,V=normalize(vStW-cameraPosition);vec2 rip=(vec2(wetN(wq*5.),wetN(wq*5.+30.))-.5)*.05*(1.-wetPool*.7);
      vec3 Rf=normalize(vec3(V.x+rip.x,-V.y,V.z+rip.y)),sum=(uStTint*.018+.006)*(1.-.5*Rf.y);
      for(int i=0;i<3;i++){vec3 D=uStLamp[i]-P;float t=max(0.,dot(D,Rf)),q=length(Rf*t-D),lv=i==0?uStLevel.x:(i==1?uStLevel.y:uStLevel.z);sum+=uStTint*lv*(smoothstep(.34,.10,q)*2.4+.16*exp(-q*1.5));}
      vec3 W=uStPos[2].xyz-P;float tw=max(0.,dot(W,Rf));sum+=vec3(.30,.40,.48)*smoothstep(1.1,.35,length(Rf*tw-W));
      float fr=.05+.95*pow(1.-max(0.,-V.y),4.);outgoingLight=mix(outgoingLight,outgoingLight*.6+sum,wet*fr);}}
    #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => key + '|specchio-1';
  return material;
}
function lit(material) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = function (s, r) {
    before.call(this, s, r); Object.assign(s.uniforms, glow);
    s.vertexShader = 'varying vec3 vStW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vStW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = 'varying vec3 vStW;uniform vec4 uStPos[3];uniform vec3 uStCol[3];uniform vec3 uStRoot;\n' + s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    { vec3 stN=inverseTransformDirection(normal,viewMatrix),stP=vStW-uStRoot,stE=vec3(0.);
      for(int i=0;i<3;i++){vec3 L=uStPos[i].xyz-stP;float d2=dot(L,L),k=max(0.,1.-d2/(uStPos[i].w*uStPos[i].w));stE+=uStCol[i]*k*k/(.35+d2)*(.16+.84*max(0.,dot(stN,L)/sqrt(d2+.0001)));}
      reflectedLight.indirectDiffuse+=diffuseColor.rgb*stE; }`);
  };
  material.customProgramCacheKey = () => key + '|magazzino-1';
  return material;
}

// materiali della sola stanza: stesso oggetto per stanza, ponte e fuga, cosi' i pezzi che si staccano hanno la stessa pelle
export function storehouseMaterials(mats, low = !!globalThis.__lowQ) {
  const L = new THREE.TextureLoader(), tex = (f, srgb, wrap) => { const t = L.load(DIR + f); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = low ? 1 : 4; return t; };
  const make = (n, wrap, o) => new THREE.MeshStandardMaterial({ map: tex(n + (low && n === 'arredi' ? '_low' : '') + '.webp', true, wrap), normalMap: low && n === 'arredi' ? null : tex(n + '_n.webp', false, wrap), vertexColors: true, metalness: 0, roughness: .93, ...o });
  const muro = lit(make('muro', true, {})), cemento = mirror(lit(wetFloor(make('cemento', true, { roughness: .82 })))), arredi = lit(make('arredi', false, { roughness: .86 }));
  muro.color.setRGB(1.75, 1.74, 1.68); cemento.color.setRGB(2.1, 2.08, 2); arredi.color.setRGB(1.5, 1.5, 1.46);
  arredi.name = 'arredi-magazzino';
  return { ...mats, muro, cemento, brick: muro, floorB: cemento, arredi };
}

class Forge {   // accumula triangoli pronti per una mesh sola
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.m = new THREE.Matrix4(); this.k = 1; this.v = new THREE.Vector3(); }
  at(x, y, z, ry = 0, rx = 0, rz = 0) { this.m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)); return this; }
  put(p, n, u, k) { const v = this.v.set(...p).applyMatrix4(this.m); this.p.push(v.x, v.y, v.z); v.set(...n).transformDirection(this.m); this.n.push(v.x, v.y, v.z); this.u.push(...u); const s = this.k * k; this.c.push(s, s * .985, s * .96); }
  quad(P, N, U, K) { for (const i of [0, 1, 2, 0, 2, 3]) this.put(P[i], Array.isArray(N[0]) ? N[i] : N, U[i], K[i]); }
  uv(cell, s, t) { const [x, y, w, h] = C[cell], e = 1.5; return [(x + e + s * (w - 2 * e)) / 2048, 1 - (y + h - e - t * (h - 2 * e)) / 2048]; }
  // scatola centrata; cells: nome o [lati, sopra/sotto, testate]; ao: quanto si scurisce verso il basso
  box(cells, w, h, d, { x = 0, y = 0, z = 0, ao = .3, r = 0, skip = '' } = {}) {
    const [a, b, e] = Array.isArray(cells) ? cells : [cells, cells, cells], X = w / 2, Y = h / 2, Z = d / 2;
    const face = (id, cell, nx, o, s, t, sl, tl) => { if (skip.includes(id)) return;
      const len = LUNGHE[cell], alongT = tl > sl; let S = 1, T = 1, s0 = 0; if (len) { S = Math.min(1, Math.max(sl, tl) / len); s0 = (1 - S) * ((r * 7.31 + sl * 3.7 + tl) % 1); }
      const m = (i, j) => { if (!len) return this.uv(cell, i, j); const g = alongT ? j : i, q = alongT ? i : j; return cell === 'montante' ? this.uv(cell, q, s0 + g * S) : this.uv(cell, s0 + g * S, q); };
      const P = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => [x + o[0] + s[0] * i + t[0] * j, y + o[1] + s[1] * i + t[1] * j, z + o[2] + s[2] * i + t[2] * j]);
      this.quad(P, nx, [m(0, 0), m(1, 0), m(1, 1), m(0, 1)], P.map((q) => nx[1] < -.5 ? .45 : 1 - ao * (1 - (q[1] - y + Y) / h) - (nx[1] > .5 ? 0 : .06))); };
    face('f', a, [0, 0, 1], [-X, -Y, Z], [w, 0, 0], [0, h, 0], w, h); face('b', a, [0, 0, -1], [X, -Y, -Z], [-w, 0, 0], [0, h, 0], w, h);
    face('r', e, [1, 0, 0], [X, -Y, Z], [0, 0, -d], [0, h, 0], d, h); face('l', e, [-1, 0, 0], [-X, -Y, -Z], [0, 0, d], [0, h, 0], d, h);
    face('t', b, [0, 1, 0], [-X, Y, Z], [w, 0, 0], [0, 0, -d], w, d); face('u', b, [0, -1, 0], [-X, -Y, -Z], [w, 0, 0], [0, 0, d], w, d); return this;
  }
  bar(cell, a, b, w, t = w, k = 1) {   // profilo tra due punti
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length(), m0 = this.m.clone(), k0 = this.k; d.normalize();
    const up = Math.abs(d.y) > .98 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), s = up.clone().cross(d).normalize(), u = d.clone().cross(s);
    this.m.multiply(new THREE.Matrix4().makeBasis(s, u, d).setPosition(A.add(B).multiplyScalar(.5))); this.k *= k; this.box(cell, w, t, len, { ao: .12, r: len + a[0], skip: 'fb' }); this.m.copy(m0); this.k = k0; return this;
  }
  // superficie da funzione f(s,t) -> [x,y,z], s chiuso in tondo; ombra opzionale k(s,t)
  skin(cell, ns, nt, f, k = () => 1, rs = 1, rt = 1) {
    const P = [], e = .002, N = (s, t) => { const a = f(s + e, t), b = f(s - e, t), c = f(s, Math.min(1, t + e)), d = f(s, Math.max(0, t - e)), u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [c[0] - d[0], c[1] - d[1], c[2] - d[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n); return l > 1e-12 ? n.map((q) => q / l) : [0, t > .5 ? 1 : -1, 0]; };
    const tri = (q) => 1 - Math.abs(((q % 1) + 1) % 1 * 2 - 1);
    for (let j = 0; j <= nt; j++) { const row = []; for (let i = 0; i <= ns; i++) { const s = i / ns, t = j / nt; row.push([f(s, t), N(s, t), this.uv(cell, tri(s * rs), tri(t * rt * .5)), k(s, t)]); } P.push(row); }
    for (let j = 0; j < nt; j++) for (let i = 0; i < ns; i++) { const q = [P[j][i], P[j][i + 1], P[j + 1][i + 1], P[j + 1][i]]; this.quad(q.map((v) => v[0]), q.map((v) => v[1]), q.map((v) => v[2]), q.map((v) => v[3])); }
    return this;
  }
  tube(cell, r0, r1, h, n = 8, { x = 0, y = 0, z = 0, cap = true } = {}) { const f = (s, t) => [x + Math.sin(s * 6.2832) * (r0 + (r1 - r0) * t), y + h * t, z + Math.cos(s * 6.2832) * (r0 + (r1 - r0) * t)]; this.skin(cell, n, 1, f, (s, t) => .7 + .3 * t);
    if (cap) for (let i = 0; i < n; i++) { const a = f(i / n, 1), b = f((i + 1) / n, 1), u = this.uv(cell, .5, .5); for (const v of [[x, y + h, z], a, b]) this.put(v, [0, 1, 0], u, 1); } return this; }
  mesh(material, name) {
    if (!this.p.length) return null; const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    g.computeBoundingBox(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, material); m.name = name; return m;
  }
}

export function createStorehouse({ group, skin, z0, low = !!globalThis.__lowQ }) {
  let seed = 90127; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296), R = (a, b) => a + (b - a) * rnd(), pick = (a) => a[Math.floor(rnd() * a.length)];
  const zones = { struttura: new Forge(), avanti: new Forge(), 'fossa-sx': new Forge(), 'fossa-dx': new Forge(), fondo: new Forge() }, Z = (d) => z0 - d, flames = new Forge();
  const zone = (side, d) => zones[d < 8.5 ? 'avanti' : d > 22 ? 'fondo' : side < 0 ? 'fossa-sx' : 'fossa-dx'];
  const shadow = (x, d, w, l, s = .5) => addContactShadow(group, { x, z: Z(d), y: .004, w, d: l, strength: s });

  // ---- pezzi (origine a terra, m gia' impostata) ----
  const sub = (G, x, y, z, ry, rx, rz, fn) => { const m = G.m.clone(), k = G.k; const T = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)); G.m.multiply(T); fn(); G.m.copy(m); G.k = k; };
  const carton = (G, w, h, d, open = false) => { G.k *= R(.72, 1.08); const a = pick(['cart1', 'cart2', 'cart3', 'cart4']); G.box([a, 'cart2', pick(['cart2', 'cart3'])], w, h, d, { y: h / 2, skip: open ? 'tu' : 'u' });
    if (open) { G.box('iuta', w * .94, .01, d * .94, { y: h * .55, skip: 'fbrlu' }); for (const [x, z, ry] of [[0, d / 2, 0], [0, -d / 2, Math.PI], [w / 2, 0, D2], [-w / 2, 0, -D2]]) { const wide = ry % Math.PI ? d : w, len = (ry % Math.PI ? w : d) * .46; sub(G, x, h, z, ry, R(.35, 1.25), 0, () => { G.k *= .85; G.box('cart2', wide * .97, .012, len, { z: len / 2 }); }); } } };
  const crate = (G, w, h, d) => { G.k *= R(.75, 1.1); const a = pick(['cassa1', 'cassa2', 'cassa3']); G.box([a, 'assi', a], w, h, d, { y: h / 2 }); };
  const sack = (G, w, h, d, tied = false) => { G.k *= R(.75, 1.05); const q = R(0, 9), n = low ? 8 : 12, f = (s, t) => { const a = s * 6.2832, v = t * Math.PI, bulge = Math.pow(Math.sin(Math.max(.02, v)), tied ? .62 : .5), lump = 1 + .07 * Math.sin(a * 3 + q) * Math.sin(v * 2 + q) + .04 * Math.sin(a * 7 + q * 2), ca = Math.cos(a), sa = Math.sin(a), sq = (c) => Math.sign(c) * Math.pow(Math.abs(c), .62);
      return [sq(sa) * w / 2 * bulge * lump, h * (.5 - .5 * Math.cos(v)) * (1 + .05 * Math.sin(a * 2 + q)), sq(ca) * d / 2 * bulge * lump]; }; G.skin('iuta', n, low ? 5 : 7, f, (s, t) => .5 + .5 * Math.min(1, t * 1.7), 2, 1.4); if (tied) { G.tube('iuta', .035, .07, .10, 6, { y: h * .97 }); } };
  const pallet = (G, w, d) => { for (const x of [-.42, 0, .42]) G.box('asse', .09, .08, d, { x: x * w, y: .05, r: x }); const n = low ? 4 : 6; for (let i = 0; i < n; i++) G.box('asse', w, .022, d / n * .72, { y: .102, z: ((i + .5) / n - .5) * d, r: i * .37 }); };
  const candle = (G, r, h, flame = true) => { G.skin('cera', 9, 4, (s, t) => { const a = s * 6.2832, w = r * (1 + .10 * Math.sin(a * 3 + h * 40)) * (t < .15 ? 1.35 - t * 2 : 1); return [Math.sin(a) * w, h * t + (t > .9 ? .012 * Math.sin(a * 2) : 0), Math.cos(a) * w]; }, (s, t) => .55 + .75 * t); G.tube('cera', r * .9, r * .2, .003, 8, { y: h });
    if (flame) { const p = new THREE.Vector3(0, h + .004, 0).applyMatrix4(G.m); flames.at(p.x, p.y, p.z); flames.skin('cera', 6, 5, (s, t) => { const w = .0115 * Math.sin(Math.pow(t, .6) * Math.PI) + .0004; return [Math.sin(s * 6.2832) * w, .006 + t * .062, Math.cos(s * 6.2832) * w]; }, (s, t) => .55 + t * .45); } };
  const book = (G, w, h, d) => { G.k *= R(.7, 1.25); G.box('cuoio', w, h * .16, d, { y: h * .08 }); G.box('cuoio', w, h * .16, d, { y: h * .92 }); G.box('pagine', w * .95, h * .7, d * .95, { y: h / 2, skip: 'tul' }); G.box('cuoio', .012, h, d, { x: -w / 2, y: h / 2 }); };
  const cross = (G, h, t = .045, cell = 'assescura') => { const a = h * .31, y = h * .68; G.box(cell, t * 1.5, h, t, { y: h / 2, ao: .1 }); G.box(cell, a * 2, t * 1.5, t * .96, { y, ao: .1 }); for (const [x, yy] of [[a, y], [-a, y], [0, h], [0, .02]]) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) sub(G, x + dx * t * .8, yy + dy * t * .8, 0, 0, D2, 0, () => { G.k = .55; G.tube('oro', t * .62, t * .62, t * .5, 7, { y: -t * .25 }); }); G.k *= .6; G.box('oro', t * 2.4, t * 2.4, t * 1.25, { y, ao: .1 }); };
  const painting = (G, w, h) => { G.box(['quadro1', 'assescura', 'assescura'], w, h, .02, { y: h / 2, ao: .1 }); const b = .075; for (const [x, y, a, c] of [[0, 0, w + b * 2, b], [0, h, w + b * 2, b], [-w / 2 - b / 2, h / 2, b, h], [w / 2 + b / 2, h / 2, b, h]]) { G.box('oro', a, c, .06, { x, y, z: .012, r: x + y, ao: .15 }); G.box('oro', a * (a > c ? .97 : .45), c * (a > c ? .45 : 1), .085, { x, y, z: .012, r: y, ao: .1 }); } };
  // statua velata: panneggio a pieghe, cappuccio, volto in ombra, mani giunte
  const veiled = (G, H) => {
    G.k = 1.02; G.box('pietra', .62, .10, .56, { y: .05 }); G.box('pietra', .52, .09, .47, { y: .145 });
    const lerp = (T, t) => { for (let i = 1; i < T.length; i++) if (t <= T[i][0]) { const a = T[i - 1], b = T[i], k = (t - a[0]) / (b[0] - a[0]), q = k * k * (3 - 2 * k); return a.slice(1).map((v, j) => v + (b[j + 1] - v) * q); } return T[T.length - 1].slice(1); };
    //        t    mezza x  mezza z  avanti  pieghe
    const T = [[0, .262, .250, 0, .040], [.05, .240, .226, 0, .040], [.30, .186, .172, 0, .030], [.50, .172, .150, .004, .022], [.62, .190, .150, .012, .020], [.72, .222, .150, .012, .016], [.79, .226, .140, .006, .012], [.825, .186, .124, .008, .009], [.852, .118, .108, .014, .006], [.885, .106, .114, .022, .003], [.93, .108, .122, .024, .002], [.968, .086, .098, .018, .001], [.99, .042, .050, .012, 0], [1, .004, .004, .010, 0]];
    const fold = (a, t) => .55 * Math.sin(a * 9 + 1.3 * Math.sin(t * 5)) + .30 * Math.sin(a * 17 + t * 6) + .25 * Math.sin(a * 5 - t * 4), face = (a, t) => Math.exp(-Math.pow(a / .52, 4)) * Math.exp(-Math.pow((t - .908) / .040, 4));
    const f = (s, t) => { const a = (s * 2 - 1) * Math.PI, [x, z, fw, p] = lerp(T, t), k = 1 + p / .2 * fold(a, t), cut = face(a, t) * .055; return [Math.sin(a) * x * k, .19 + (H - .19) * t, Math.cos(a) * (z * k - cut) + fw]; };
    G.skin('pietra', low ? 36 : 60, low ? 30 : 54, f, (s, t) => { const a = (s * 2 - 1) * Math.PI; return (.42 + .58 * Math.min(1, .5 + .55 * fold(a, t) + (t > .8 ? .45 : 0))) * (.55 + .45 * Math.min(1, t * 1.8)) * (.80 + .20 * Math.min(1, Math.abs(t - .62) * 14)) * (1 - .78 * face(a, t)); }, 3, 6);
    const y = .19 + (H - .19) * .912; G.skin('pietra', 14, 10, (s, t) => { const a = s * 6.2832, v = t * Math.PI; return [Math.sin(a) * Math.sin(v) * .062, y - .078 * Math.cos(v), .062 + Math.cos(a) * Math.sin(v) * .062 + (Math.cos(a) > .9 && Math.abs(v - 1.5) < .5 ? .014 : 0)]; }, () => .5);
    for (const sx of [-1, 1]) { G.skin('pietra', 9, 6, (s, t) => { const a = s * 6.2832, e = Math.sin(Math.PI * Math.min(1, t * .94 + .06)); return [sx * (.155 - .135 * t) + Math.cos(a) * .046 * (1.1 - t * .5), H * (.60 + .055 * t) + Math.sin(a) * .058 * (1.1 - t * .55), .075 + .115 * t + e * .02]; }, (s, t) => .6 + .3 * t); sub(G, sx * .013, H * .655, .195, 0, -.35, 0, () => G.skin('pietra', 7, 6, (s, t) => { const a = s * 6.2832, w = Math.sin(Math.pow(t, .75) * Math.PI) + .12; return [Math.cos(a) * .017 * w, t * .165, Math.sin(a) * .036 * w]; }, () => 1.1)); }
  };

  // ---- acciaio: colonne, capriate, correnti, tubi ----
  { const G = zones.struttura; G.k = .62;
    const free = (sx, d) => sx < 0 ? ![13.45, 20.2, 23.15].includes(d) : ![10.5, 13.45, 23.15].includes(d);   // davanti ai murali niente colonna: solo la mensola
    for (const d of TRUSSES) { const z = Z(d), top = 6.40, low1 = 5.55, n = 8;
      for (const sx of [-1, 1]) { const x = sx * 5.83, y0 = free(sx, d) ? -.3 : 5.05; for (const o of [-.10, .10]) G.at(0, 0, 0).box('trave', .018, 6.45 - y0, .16, { x: x + o, y: (6.45 + y0) / 2, z, r: d, ao: 0 }); G.box('ferro', .20, 6.45 - y0, .02, { x, y: (6.45 + y0) / 2, z, ao: 0 }); if (y0 < 0) { G.box('ferro', .34, .03, .34, { x, y: .015, z }); for (const o of [-.12, .12]) G.tube('ferro', .016, .016, .05, 5, { x: x - sx * .13, y: .03, z: z + o }); } G.bar('trave', [x, 5.0, z], [sx * 4.9, low1, z], .06, .06); }
      G.at(0, 0, 0); for (const o of [-.055, .055]) { G.bar('trave', [-5.9, top, z + o], [5.9, top, z + o], .016, .13); G.bar('trave', [-5.9, low1, z + o], [5.9, low1, z + o], .016, .11); }
      for (let i = 0; i < n; i++) { const a = -5.6 + 11.2 * i / n, b = -5.6 + 11.2 * (i + 1) / n, m = (a + b) / 2; G.bar('trave', [a, low1, z], [m, top, z], .05, .05, .9).bar('trave', [m, top, z], [b, low1, z], .05, .05, .9); if (!low) { G.box('ferro', .26, .20, .012, { x: m, y: top - .08, z }); G.box('ferro', .26, .20, .012, { x: b, y: low1 + .06, z }); } } }
    for (const sx of [-1, 1]) { G.bar('trave', [sx * 5.35, 6.30, Z(.1)], [sx * 5.35, 6.30, Z(35.9)], .10, .16, .9); }
    G.k = .55; for (const [x, y, r] of [[5.72, 4.82, .055], [5.74, 4.66, .03]]) for (const [a, b] of [[.1, 10], [15.2, 16], [18, 23], [26, 35.9]]) G.at(x, y, Z(a), 0, -D2).tube('ferro', r, r, b - a, 8, { cap: false }); }

  // ---- scaffalatura da bancale: x del centro, da d0 a d1, altezze dei ripiani ----
  const rack = (sx, d0, d1, levels, top, bays) => {
    const G = zone(sx, (d0 + d1) / 2), dep = 1.02, L = d1 - d0, bay = L / bays, X = sx * 5.28; shadow(X, (d0 + d1) / 2, 1.7, L * 1.15, .62);
    const base = () => G.at(X, 0, Z((d0 + d1) / 2), sx < 0 ? D2 : -D2);   // locale: x lungo la fila, z verso la sala
    base(); G.k = .8;
    for (let i = 0; i <= bays; i++) { const x = -L / 2 + i * bay; for (const z of [-dep / 2, dep / 2]) { G.box('montante', .085, top, .07, { x, y: top / 2, z, r: i }); G.box('ferro', .15, .012, .14, { x, y: .006, z }); }
      for (let y = .25, k = 0; y < top - .5; y += .72, k++) G.bar('trave', [x, y, k % 2 ? dep / 2 : -dep / 2], [x, y + .66, k % 2 ? -dep / 2 : dep / 2], .028, .028, .85); }
    for (const y of levels) for (const z of [-dep / 2, dep / 2]) G.box('trave', L, .115, .045, { y, z, r: y + z, ao: .2 });
    const heights = [0, ...levels.map((y) => y + .06)];
    heights.forEach((y, l) => { const room = (l + 1 < heights.length ? heights[l + 1] - .2 : (l ? y + 1.05 : top)) - y - .12; for (let i = 0; i < bays; i++) { const cx = -L / 2 + (i + .5) * bay; base(); G.k = .9;
      if (l && rnd() < .10) continue; sub(G, cx, y, R(-.03, .03), R(-.03, .03), 0, 0, () => { pallet(G, bay * .86, dep * 1.02); const kind = rnd(), W = bay * .8, k = G.k;
        const row = (fn, w, h, d, tiers) => { for (let t = 0; t < tiers; t++) { let x = -W / 2; while (x + w * .8 < W / 2) { const ww = Math.min(w * R(.75, 1.15), W / 2 - x), hh = h * R(.86, 1.06); if ((t + 1) * h * 1.06 < room && (t === 0 || rnd() > .28)) sub(G, x + ww / 2, .114 + t * h, R(-.05, .08), R(-.09, .09), 0, 0, () => fn(G, ww * .97, hh, d * R(.85, 1))); G.k = k; x += ww + .012; } } };
        if (kind < .50) row((g, w, h, d) => carton(g, w, h, d, rnd() < .12), R(.40, .56), R(.30, .42), .74, 3); else if (kind < .76) row(crate, R(.62, .9), Math.min(.62, room * .8), .82, 1);
        else { for (let t = 0; t < 3; t++) for (const o of [-.25, .25]) if ((t + 1) * .2 < room && (t < 2 || rnd() > .4)) { sub(G, W * o + R(-.04, .04), .11 + t * .165, R(-.03, .05), R(-.12, .12), 0, R(-.04, .04), () => sack(G, W * .54, .23, .78)); G.k = k; } } }); } });
  };
  rack(1, 1.0, 5.4, [1.35, 2.55, 3.7], 4.55, 2);
  rack(-1, 8.75, 10.95, [1.15, 2.05], 2.92, 1); rack(1, 19.95, 21.9, [1.15, 2.05], 2.92, 1);
  rack(-1, 28.1, 29.4, [1.35, 2.55], 3.4, 1); rack(1, 26.2, 28.3, [1.35, 2.55, 3.7], 4.55, 1);
  rack(-1, 30.1, 35.2, [1.35, 2.55, 3.7], 4.55, 2); rack(1, 30.1, 35.2, [1.35, 2.55, 3.7], 4.55, 2);

  // ---- mucchi a terra ----
  const place = (sx, x, d, ry, rx, rz, fn, y = 0) => { const G = zone(sx, d); G.at(sx * x, y, Z(d), ry, rx, rz); G.k = .95; fn(G); };
  place(1, 4.2, 9.4, .5, 0, 0, (G) => crate(G, .85, .62, .62)); place(1, 4.15, 9.35, .2, 0, 0, (G) => carton(G, .52, .36, .42), .62); place(1, 4.05, 10.3, -.35, 0, 0, (G) => carton(G, .56, .40, .46, true)); shadow(4.05, 9.6, 2.0, 1.7);
  place(1, 4.75, 11.4, .1, 0, 0, (G) => sack(G, .62, .62, .5, true)); place(1, 4.35, 12.0, .8, 0, 0, (G) => sack(G, .60, .56, .52, true)); place(1, 4.95, 12.6, 0, 0, .06, (G) => sack(G, .85, .28, .55)); shadow(4.65, 12, 1.6, 2);
  place(1, 4.35, 14.4, .35, 0, 1.12, (G) => crate(G, .72, .55, .55), .28); place(1, 4.1, 15.0, 1.1, 0, 0, (G) => carton(G, .5, .36, .42, true)); shadow(4.1, 14.6, 1.8, 1.4);
  place(-1, 4.6, 16.6, -.2, 0, 0, (G) => crate(G, .95, .66, .7)); place(-1, 4.65, 16.65, .3, 0, 0, (G) => crate(G, .6, .42, .5), .66); place(-1, 4.15, 17.45, .9, 0, 0, (G) => carton(G, .55, .38, .44)); shadow(-4.3, 16.8, 2, 1.6);
  place(-1, 4.8, 20.9, .1, 0, 0, (G) => sack(G, .85, .27, .55)); place(-1, 4.75, 20.95, -.25, 0, 0, (G) => sack(G, .8, .25, .52), .2); place(-1, 4.1, 21.3, 0, 0, 0, (G) => sack(G, .55, .58, .5, true)); shadow(-4.6, 21, 1.9, 1.2);
  place(-1, 4.1, 24.7, .6, 0, 0, (G) => carton(G, .55, .42, .45, true)); place(-1, 4.35, 23.9, -.3, 0, 0, (G) => crate(G, .9, .6, .66)); shadow(-4, 23.8, 2, 1.4);
  place(1, 4.3, 29.0, .25, 0, 0, (G) => crate(G, .8, .58, .6)); shadow(4.3, 29, 1.2, 1);
  if (!low) for (let i = 0; i < 46; i++) { const sx = rnd() < .5 ? -1 : 1, d = R(1.5, 34), x = R(1.4, 4.2); place(sx, x, d, R(0, 6.28), 0, 0, (G) => { G.k = R(.4, .9); rnd() < .5 ? G.box('asse', R(.12, .5), .02, R(.03, .07), { y: .012, r: i }) : G.box(pick(['pagine', 'cart2']), R(.12, .22), .003, R(.12, .28), { y: .006, skip: 'fbrlu' }); }); }
  // carrello a mano contro la scaffalatura
  { const G = zones['fossa-dx']; G.at(4.42, .02, Z(20.5), -D2 + .2, -.22); G.k = .8; for (const s of [-1, 1]) { G.bar('ferro', [s * .21, .12, 0], [s * .21, 1.22, 0], .032, .032); G.bar('ferro', [s * .21, 1.22, 0], [s * .15, 1.32, .10], .032, .032); sub(G, s * .27, .125, -.02, 0, 0, D2, () => G.tube('cuoio', .125, .125, .05, 14, { y: -.025 })); } for (const y of [.35, .65, .95, 1.2]) G.bar('ferro', [-.21, y, 0], [.21, y, 0], .026, .026); G.box('ferro', .46, .012, .24, { y: .05, z: .12 }); }

  // ---- le reliquie, dentro la gabbia a sinistra (d 3-8) ----
  { const G = zones.avanti, T = (x, y, d, ry, fn, rx = 0, rz = 0) => { G.at(x, y, Z(d), ry, rx, rz); G.k = 1; fn(); };
    T(-5.05, 0, 5.8, D2 - .1, () => veiled(G, 2.0)); shadow(-5.05, 5.8, 1.1, 1.1, .7);
    // scaffale di legno scuro con libri, croci, moccoli
    T(-5.68, 0, 3.45, D2, () => { G.k = .8; for (const x of [-.62, .62]) G.box('assescura', .06, 2.5, .40, { x, y: 1.25, r: x }); [.10, .68, 1.24, 1.80, 2.40].forEach((y, i) => { G.k = .85; G.box('assescura', 1.24, .045, .42, { y, r: i }); if (i > 3) return; const n = i % 2; G.box([n ? 'libri1' : 'libri2', 'pagine', 'cuoio'], .62, .34, .24, { x: n ? -.26 : .26, y: y + .195, z: .02 }); sub(G, n ? .32 : -.34, y + .024, .02, .2, 0, 0, () => { book(G, .30, .07, .22); }); sub(G, n ? .30 : -.36, y + .096, .02, -.15, 0, 0, () => book(G, .27, .06, .20)); });
      G.k = .7; G.box('scuro', 1.2, 2.4, .02, { y: 1.25, z: -.19 }); G.k = 1; sub(G, .3, 2.425, .02, .3, 0, 0, () => cross(G, .42, .026)); sub(G, -.32, 2.42, .05, 0, 0, 0, () => candle(G, .035, .16)); sub(G, .08, 1.98, .13, 0, 0, 0, () => candle(G, .03, .10, false)); }); shadow(-5.6, 3.45, 1, 1.7, .7);
    // cassone con telo, rosario e candele
    T(-4.85, 0, 7.35, D2 + .06, () => { G.k = .9; G.box(['cassa2', 'assi', 'cassa3'], 1.02, .56, .66, { y: .28 }); G.box('stoffa', .56, .008, .70, { x: .1, y: .566, r: 1 }); G.box('stoffa', .56, .26, .008, { x: .1, y: .43, z: .345 }); const n = low ? 22 : 40; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, x = .08 + Math.cos(a) * (.21 + .03 * Math.sin(a * 3)), z = .02 + Math.sin(a) * (.15 + .02 * Math.sin(a * 2)); G.k = .5; sub(G, x, .574, z, 0, 0, 0, () => G.skin('cuoio', 5, 3, (s, t) => [Math.sin(s * 6.2832) * Math.sin(t * Math.PI) * .0105, .0105 * (1 - Math.cos(t * Math.PI)), Math.cos(s * 6.2832) * Math.sin(t * Math.PI) * .0105])); }
      G.k = 1; sub(G, .05, .576, .30, .3, -D2, 0, () => cross(G, .15, .012)); for (const [x, z, r, h] of [[-.38, .12, .042, .17], [-.29, -.14, .036, .11], [.41, -.10, .045, .21], [-.44, -.06, .028, .07]]) sub(G, x, .56, z, 0, 0, 0, () => candle(G, r, h)); sub(G, .40, .56, .20, .5, 0, 0, () => book(G, .20, .05, .15)); }); shadow(-4.85, 7.35, 1.2, 1.5, .65);
    T(-5.64, .06, 4.75, D2 - .05, () => painting(G, .74, 1.0), -.16); T(-5.5, .02, 6.65, D2 + .2, () => cross(G, 1.55, .06), -.20, .07);
    T(-5.6, 0, 8.15, D2, () => { G.k = .85; G.box(['cassa3', 'scuro', 'cassa3'], .8, .42, .5, { y: .21, skip: 't' }); sub(G, 0, .42, -.25, 0, -1.15, 0, () => G.box(['cassa3', 'scuro', 'cassa3'], .8, .12, .5, { y: .06, z: .25 })); G.k = 1; sub(G, 0, .32, 0, 0, 0, 0, () => G.skin('stoffa', 12, 6, (s, t) => { const a = s * 6.2832, w = Math.sin(t * Math.PI); return [Math.sin(a) * .37 * w * (1 + .08 * Math.sin(a * 5)), .06 + .11 * t + .03 * Math.sin(a * 4), Math.cos(a) * .22 * w]; }, (s, t) => .5 + .5 * t)); }); shadow(-5.6, 8.15, .9, 1.1, .6); }

  // una seconda statua oltre il cancello, voltata verso chi arriva: da lontano e' solo una figura ferma
  { const G = zones.fondo; G.at(-2.75, 0, Z(33.6), .28); veiled(G, 2.05); shadow(-2.75, 33.6, 1.1, 1.1, .7); }

  // ---- banco da lavoro, oltre il murale con le fiamme ----
  { const G = zones.fondo; G.at(-5.15, 0, Z(26.75), D2); G.k = .85; G.box('assi', 1.7, .06, .72, { y: .82 }); for (const x of [-.78, .78]) for (const z of [-.3, .3]) G.box('assescura', .08, .79, .08, { x, y: .395, z, r: x + z }); G.box('assescura', 1.6, .10, .04, { y: .72, z: .32 }); G.box('assi', 1.5, .03, .6, { y: .22 }); G.k = 1;
    sub(G, -.5, .22, 0, .2, 0, 0, () => carton(G, .5, .34, .42)); sub(G, .45, .85, .05, .3, 0, 0, () => book(G, .30, .06, .22)); for (let i = 0; i < 7; i++) sub(G, R(-.6, .3), .853 + i * .0012, R(-.18, .2), R(-1, 1), 0, 0, () => { G.k = R(.7, 1.1); G.box('pagine', .21, .002, .29, { skip: 'fbrlu' }); }); G.k = 1; sub(G, -.66, .85, -.12, 0, 0, 0, () => candle(G, .036, .15)); sub(G, .74, .85, -.2, 0, 0, 0, () => candle(G, .03, .08, false)); shadow(-5.15, 26.75, 1.3, 2.1, .55); }

  // ---- finestre alte con le sbarre: fuori c'e' solo nebbia fredda ----
  const panes = new THREE.MeshBasicMaterial({ color: 0x6f8794, fog: false });
  panes.onBeforeCompile = (s) => { s.vertexShader = 'varying vec3 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vP=position;'); s.fragmentShader = 'varying vec3 vP;\nfloat ph(vec2 p){p=fract(p*vec2(.1031,.1127));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}float pn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ph(i),ph(i+vec2(1,0)),f.x),mix(ph(i+vec2(0,1)),ph(i+1.),f.x),f.y);}\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    vec2 q=vP.zy*vec2(3.2,2.4)+40.;float g=pn(q)*.6+pn(q*3.1)*.4;diffuseColor.rgb*=(.16+.62*smoothstep(3.6,5.1,vP.y))*(.45+.8*g)*(1.-.55*smoothstep(.55,.8,pn(q*1.3+9.)));`); };
  const glass = new Forge(), WIN = [[1, 6.9], [1, 28.9]];
  for (const [sx, d] of WIN) { const G = zones.struttura, w = 1.15, y0 = 3.55, y1 = 4.95, x = sx * 5.95, z = Z(d); glass.at(x, (y0 + y1) / 2, z, -sx * D2).box('pietra', w, y1 - y0, .004, { skip: 'brltu', ao: 0 });
    G.at(x - sx * .03, 0, z, -sx * D2); G.k = .8; for (const s of [-1, 1]) G.box('trave', .07, y1 - y0 + .12, .10, { x: s * (w / 2 + .03), y: (y0 + y1) / 2 }); for (const y of [y0 - .03, y1 + .03]) G.box('trave', w + .13, .07, y < y1 ? .2 : .1, { y }); for (let i = 1; i < 6; i++) G.box('ferro', .022, y1 - y0, .022, { x: (i / 6 - .5) * w, y: (y0 + y1) / 2, z: .03 }); for (const y of [4.02, 4.48]) G.box('ferro', w, .03, .012, { y, z: .02 }); }

  const S = { meshes: [], skin, t: 0 }, add = (m) => { if (m) { group.add(m); S.meshes.push(m); } return m; };
  for (const [name, G] of Object.entries(zones)) { const m = add(G.mesh(skin.arredi, 'magazzino-' + name)); if (m) m.userData.supportHeight = name === 'struttura' ? 9 : 0; }
  add(glass.mesh(panes, 'magazzino-vetri'));
  const fire = new THREE.MeshBasicMaterial({ color: 0xffb45a, fog: false }); fire.onBeforeCompile = (s) => { s.uniforms.uT = fireT; s.vertexShader = 'uniform float uT;varying float vH;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vH=clamp((uv.y-${flames.uv('cera', 0, 0)[1].toFixed(5)})/${(flames.uv('cera', 0, 1)[1] - flames.uv('cera', 0, 0)[1]).toFixed(5)}*2.,0.,1.);float fs=position.z*9.+position.x*5.;transformed.x+=vH*vH*.007*sin(uT*7.+fs);transformed.z+=vH*vH*.006*sin(uT*9.3+fs*1.7);transformed.y+=vH*.006*sin(uT*11.+fs);`); s.fragmentShader = 'varying float vH;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb=mix(vec3(.10,.16,.42),mix(vec3(1.5,.92,.38),vec3(1.2,.42,.08),smoothstep(.55,1.,vH)),smoothstep(.0,.22,vH));'); };
  const fireT = { value: 0 }; add(flames.mesh(fire, 'magazzino-fiammelle'));

  const P = glow.uStPos.value, K = glow.uStCol.value; P[0].set(-4.7, 1.0, Z(7.2), 5.6); P[1].set(-5.2, 1.25, Z(26.1), 4.0); P[2].set(5.2, 4.3, Z(6.9), 9);
  const base = [[1.9, .88, .30], [1.15, .52, .17], [.62, .86, 1.05]];
  S.update = (dt) => { S.t += dt; fireT.value = S.t; glow.uStRoot.value.copy(group.position); const t = S.t; [1 + .10 * Math.sin(t * 9.1) * Math.sin(t * 3.7) + .05 * Math.sin(t * 17), 1 + .12 * Math.sin(t * 8.3 + 2) * Math.sin(t * 2.9), 1].forEach((f, i) => K[i].setRGB(base[i][0] * f, base[i][1] * f, base[i][2] * f, THREE.LinearSRGBColorSpace)); };
  S.lamps = (list, baked) => { list.slice(0, 3).forEach(([x, y, z], i) => lampMirror.uStLamp.value[i].set(x, y - .05, z)); lampMirror.uStLevel.value = baked.levels.value; lampMirror.uStTint.value = baked.tint.value; };
  S.update(0); S.triangles = S.meshes.reduce((a, m) => a + m.geometry.attributes.position.count / 3, 0);
  return S;
}
