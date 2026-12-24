// SALA DELLA FOLLA — figure di fumo (tutte le versioni; ?figure=0: i volti di prima), al posto dei tre volti con le corna.
// Sette sagome in un'unica immagine (portal-figures.webp, 4 x 2 tessere, la luminosita' e' la trasparenza).
// Chi fa la figura e' il fumo: le particelle dei mostri (le stesse del mostro del tunnel, con i capillari) hanno come
// bersaglio i punti della sagoma, quindi escono sciolte dal portale e si addensano in quella forma. L'immagine e' solo un
// velo trasparente, mosso e bucato dal fumo, che affiora piano quando sono arrivate. Gli occhi colorati stanno nelle orbite.

// per ogni tessera: dx = centro degli occhi rispetto alla mezzeria (frazione della larghezza), ey = altezza degli occhi
// (frazione dal basso), hs = mezza distanza tra le orbite (frazione della larghezza), ang = inclinazione (gradi);
// flip = di quanto girare gli occhi a texture (180 = testa rovesciata)
const TILES = [
  { dx: 0, ey: .758, hs: .0264, ang: 0 },                  // 0 costole aperte
  { dx: .151, ey: .793, hs: .0497, ang: 32, flip: 180 },   // 1 testa rovesciata
  { dx: -.120, ey: .744, hs: .0525, ang: 16 },             // 2 incappucciato
  { dx: .005, ey: .722, hs: .0481, ang: 0 },               // 3 corno spezzato
  { dx: .043, ey: .835, hs: .0323, ang: -18 },             // 4 sei braccia
  { dx: .001, ey: .723, hs: .0355, ang: 0 },               // 5 guardiano
  { dx: 0, ey: .720, hs: .0421, ang: 0 },                  // 6 due corna
];
// chi e' chi: [tessera, specchiata]; i grandi (il primo e' il guardiano) e i medi, in ordine di creazione
const HERO = [[5, false, 2], [0, false], [4, false]];
const MID = [[6, false], [1, false], [2, false], [3, false, 4], [4, true, 3], [0, true], [6, true, 1], [3, true]];
// BRACCIA per chi attacca (combattimento): per tessera, spalla (distanza dalla mezzeria, altezza), quanto si alza (rad), lunghezza
// (in larghezze), zona del braccio (distanza minima dalla mezzeria, da y, a y) e le mani a riposo. Il cappuccio a mani giunte (2) non attacca.
export const ARMS = [
  { s: [.22, .69], a: 1.85, len: .80, z: [.215, .08, .70], hands: [[.17, .14], [.83, .14]] },
  { s: [.17, .56], a: 1.90, len: .72, z: [.175, .08, .57], hands: [[.14, .15], [.86, .15]] },
  null,
  { s: [.17, .56], a: 1.85, len: .72, z: [.170, .06, .57], hands: [[.16, .63], [.81, .12]] },
  { s: [.15, .66], a: 0.95, len: .62, z: [.165, .35, .73], hands: [[.07, .67], [.93, .67]] },
  { s: [.18, .57], a: 1.55, len: .66, z: [.190, .20, .59], hands: [[.13, .38], [.87, .38]] },
  { s: [.19, .56], a: 1.90, len: .72, z: [.185, .05, .58], hands: [[.22, .12], [.78, .12]] },
];
export const eyeHeight = (tile) => TILES[tile].ey;   // altezza degli occhi nella tessera (dal basso)
const armAngle = (A, r) => A.a * (.55 + .65 * Math.min(1, r / A.len));   // le punte girano piu' delle spalle: il braccio si incurva come fumo
// dove sta una mano (coordinate immagine) con le braccia alzate di `cast`; side: 0 sinistra, 1 destra
export function handAt(tile, side, cast) {
  const A = ARMS[tile], sd = side ? 1 : -1, sx = .5 + sd * A.s[0], [hx, hy] = A.hands[side];
  const x = hx - sx, y = (hy - A.s[1]) * 1.5, a = sd * cast * armAngle(A, Math.hypot(x, y)), c = Math.cos(a), s = Math.sin(a);
  return [sx + x * c - y * s, A.s[1] + (x * s + y * c) / 1.5];
}
const f = (n) => n.toFixed(3), v4 = (l) => `vec4[7](${l.map((v) => `vec4(${v.map(f).join(', ')})`).join(', ')})`;
const CAST_GLSL = `const vec4 ARM_A[7] = ${v4(ARMS.map((A) => (A ? [A.s[0], A.s[1], A.a, A.len] : [0, 0, 0, 1])))};
      const vec4 ARM_Z[7] = ${v4(ARMS.map((A) => (A ? [...A.z, 0] : [9, 0, 0, 0])))};
      uniform vec4 uCast[3];   // chi sta attaccando: (riga, braccia alzate, tessera, -)
      float castOf(int row, out int tile) { for (int i = 0; i < 3; i++) if (int(uCast[i].x + .5) == row && abs(uCast[i].y) > .004) { tile = int(uCast[i].z + .5); return uCast[i].y; } tile = 0; return 0.0; }
      float armMask(vec2 p, int t, float side) { vec4 z = ARM_Z[t]; return smoothstep(z.x - .02, z.x + .015, (p.x - .5) * side) * smoothstep(z.y - .03, z.y + .02, p.y) * (1.0 - smoothstep(z.z - .02, z.z + .03, p.y)); }
      vec2 armTurn(vec2 p, int t, float side, float amount) {   // ruota p attorno alla spalla (amount: verso e forza)
        vec4 A = ARM_A[t]; vec2 S = vec2(.5 + side * A.x, A.y), r = (p - S) * vec2(1.0, 1.5);
        float a = side * amount * A.z * (.55 + .65 * min(1.0, length(r) / A.w)), c = cos(a), s = sin(a);
        return S + vec2(r.x * c - r.y * s, r.x * s + r.y * c) / vec2(1.0, 1.5);
      }`;

export const BODY_SMOKE = .7;   // quanto resta del fumo a particelle quando il velo della figura e' affiorato (le venature restano piene)
// 128 punti per sagoma (x, y dal basso, 0..255), dal piu' importante: anche i primi N coprono tutta la figura
const POINTS = [
  'fMrUMCZb3pyIcySfbT/jaH6ew8UrLzzFqE4hfVxhnLVSimO1rY/STqHilzNc1OWCdBmhzL6rNUSjZkOuj4pwir49K7i8HdS2Om1enJmjyHcyj8WWQx1+uBVrV0+N1UY1GklQvY9Xr72me2Z1fivgP3TabajZW4Or23W3LS2reWU8nK/VUMp0UY3APLomcMCHl0SBki1Pa803gM8jvrZXqbLIw2YhipyS140hPFdBqqvUqGgm6k+DPGGR2cVywKg9cJrPQo+aYYSqnovMMCOjWZLfcrFXbYGAnIRexRKEK83KvT89i6NIKmZO6nMrl5lwiDJ5bjexH2MVd42xQ5FoWQ==',
  'j98VJd5FUI9oSbSSiBOSbVXKw8WmPH6rK0zoHkZrfozFZWYqmcBtcq3Vt3stNVyzhleZn8owctdmnK0mo0+Sf89UgTNGV+MvUH2tx5QjXjqZj2tej0SvtWaHSDCLzy0dgXghQZxeg5qcMG0MmdVe1XK2Rro6h+Ngdx60bWjDo+EoW3I9fmbXOqN3fE7PHR8vcpS5h7nNNyqBgqqcbag/YVJFNVR84XB9V3KmhVeXt0VI2rxZWcBhUZQ6o2mPlnJpHBlcMKi9fgmIpMpcS3WeRby7aOGNxUiFUGGZzHTMppSXh2s1i05yiuomdJ7lPGNr10yctmF9vHONYZwYZpSB1w==',
  'cIpw3XQR3mPDqENOnm68LzzDSHKNtYFFOpnZh2G6o4+vT14vntVS1YHKw3OLKttEKGOGe4OeqKNZnM3AXn3DlK24tGNwXkOuK4RozYaMSGC8hIvhoTh3uspXa05GhN51RjhyNbk/o38wcnJ9XHDIZZfDjVZc4VXDfm3boVmMsplj1y1JcqZ51Ggg41S0qFVEyEmXqcCezTiNcq1rl5l+HldUhsA3aDVXvLGortJua+lGzVysmXhLo566i9VIkrxrNY06e2PF1JZ5j5IeVXhQtWOFt41rsXzmyIpolqFjhoSXMHTMdD/SfWh3ftyvWX6ueSpDaaNELZ9BRHmHsniUjw==',
  'gchmIrlyLX3XKjW1eZJwYaZJxaZZ86EjUp6NeKiRJJlGRVzVfKx5QshXV3eyzUiKykGICZTfWTWXuJ5lY710gGFPJqiSiJfPqDWSn4hXzxZ3cmGPa54/pGYJqH+BL9RoqqEtjIG4a8x5GMBlxTLDI7mIPzVDe6EUgaFts15pkkmBiF7kdMCLwEGXr1yjw1KUbTW8TIbVXkItwotpYy1GwKZw1Deq3M1Ml5R50HCKkqyPOF6ZoVayKlIit5SIgHlodFG0rF4WTS+eP43KHKG3e3cjPIVjgB+PbZaNFG1HRrDXIGh1mX9+epduMJ83dWNcXqSvaIuzP49yplzMNauDTg==',
  'iNyLLxx3vIJro2hwyk4Vru+wo7A1TpJTl3A6l+1rjY9eSc2eecBGf0NluWZ5EI2jr55csWuI13hrW3mwUp+o7H57ZiYNY5fNeUGZP6iNeZfZqyimod1VjKjATTNQcq11mWGDzI+xMHq+koMevlntn1x9ozJBV5Lpo1YkaXyknoB51RKffmttT3C4vkFyMJyZl9fIe4uEhl6GOmZl3m2SST9Ci9SImZLhXJZjPHSPQ42PaIhzi71ZvrlM6HUVbaamhuZrrEiXV6mXqYarQ0xwf9uha5cwnpm7sm2tgoGejSUkruOAS2uNxYNKfjAoc3lzkntmtXBpfLjFpGtEOn3KRA==',
  'XKaXKOrHzXMSV2PsY2mqoaHSF8UakaFWgYpNOGvKS4joo3lE7VcwcoOzPLrDureIl3Kc7GsiOp4Qq3mfWU6ICYjK1JKUl1zZZn+0QWOUfHOBW486S3ftc89elKichLR3Nc+eujBeEnNGq1LFxaNyvVCaOkfvj63FbTjZsdTCOn3lZo3alGNcXBpmctkoqI29KL3Df7yuj0qyYYEmgZYyjG2pcIqLfXwYqpStMIufbVQrl57fo0l5x7xT2W2mrnKW157vtnJhWbG30oapfjfeWZzFIW5onq2AXs9jRKhtj4qPMINoTUVm4nKzj1SoIKNgvJchWejSnJ9I0n5PQXC3pA==',
  'cr7NJTpWuXtoGUuSflGe68BPfHqhnzItYeueNZnNd6NeNUhzow5X1Jxoj7M8EWhlmYjAZcM6XE53j6FKt5I6QY0grdp30GGCYZmIwoELfDDDEUOEbbCoJT9ljXKL3Wtyi5leJn5hoXpDIndBuaSNpn62Zs2GhaO9rYetyojNr22elL4rnFlVxddHWd9NW7JbXI2NPHzHyFkyIo8TxUVITFBobVdNMFxBcoS5HZ4bfqs8NVChzTA6SqbSyht+cJxBlLs8jGtHw4iIj41PYb2j4XKZqpG+bnAoaDyUxWiRTX1ruJIrQSuLe6EteRZXG2vFa3uvmpKCoXBwa1KHXHKDoQ==',
];

const swap = (src, a, b) => { if (!src.includes(a)) throw new Error('hall figures patch: ' + a.slice(0, 48)); return src.replace(a, b); };

export function figureLayout(creatures, rows) {
  const eyes = new Float32Array(rows * 4), tile = new Float32Array(rows * 2), mot = new Float32Array(rows * 3);   // per riga: (dx, ey, hs, ang), (tessera, specchiata), (movimento, verso, ey)
  let mid = 0, hero = 0;
  for (const c of creatures) {
    if (c.tier === 0) continue;
    const [t, m, kind = 0] = c.tier === 2 ? HERO[hero++ % HERO.length] : MID[mid++ % MID.length], T = TILES[t], s = m ? -1 : 1;
    eyes.set([T.dx * s, T.ey, T.hs, (T.ang * s + (T.flip || 0)) * Math.PI / 180], c.i * 4);
    tile.set([t, m ? 1 : 0], c.i * 2);
    mot.set([kind, s, T.ey], c.i * 3);
  }
  const vec = Array.from({ length: rows }, (_, i) => ({ x: eyes[i * 4], y: eyes[i * 4 + 1], z: eyes[i * 4 + 2], w: eyes[i * 4 + 3] }));
  return { eyes: vec, tile, form: { value: new Float32Array(rows) }, mot: { value: Array.from({ length: rows }, (_, i) => ({ x: mot[i * 3], y: mot[i * 3 + 1] || 1, z: mot[i * 3 + 2] || 1 })) } };   // form: quanto e' affiorata la figura di ogni creatura
}

// un punto qualsiasi della sagoma di una creatura, nelle coordinate del corpo (le stesse delle particelle): per i filamenti di nascita e risucchio
let decoded = null;
const silhouettes = () => (decoded ??= POINTS.map((b) => Uint8Array.from(atob(b), (ch) => ch.charCodeAt(0))));
export function bodyPoint(layout, c, n) {
  const t = layout.tile[c.i * 2], mirror = layout.tile[c.i * 2 + 1], P = silhouettes()[t], tall = 1.91 / TILES[t].ey;
  return [(P[n * 2] / 255 - .5) * (mirror ? -1 : 1) * tall * .6667 + .08, P[n * 2 + 1] / 255 * tall - 1.05];
}

// le particelle di fumo dei mostri prendono la forma della loro sagoma (nelle coordinate del corpo: piedi a terra, occhi a 1,91)
export function shapeSmoke(creatures, layout, aCreature, aTarget, aA, aB) {
  const count = new Map(), pts = silhouettes();
  let seed = 5151; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < aCreature.length; i++) {
    const c = creatures[aCreature[i]]; if (!c || c.tier === 0 || aA[i * 4 + 3] !== 0) continue;
    const k = count.get(c.i) || 0; count.set(c.i, k + 1);
    const t = layout.tile[c.i * 2], mirror = layout.tile[c.i * 2 + 1], T = TILES[t], P = pts[t], n = k % 128, tall = 1.91 / T.ey;
    const u = P[n * 2] / 255 + (rnd() - .5) * .025, v = P[n * 2 + 1] / 255 + (rnd() - .5) * .018, old = aTarget[i * 3 + 1] + 1.05;
    aTarget[i * 3] = (u - .5) * (mirror ? -1 : 1) * tall * .6667 + .08;
    aTarget[i * 3 + 1] = v * tall - 1.05;
    aTarget[i * 3 + 2] = (rnd() - .5) * .22;
    aA[i * 4] *= .66;   // batuffoli un po' piu' piccoli: braccia, corna e ali si leggono
    aB[i * 4] = Math.max(0, Math.min(1, aB[i * 4] + (v * tall - old) / 2.1 * .62));   // la scia segue la nuova altezza
  }
}

// MOVIMENTI (pochi e lenti, solo su quattro figure): e' una deformazione morbida dello spazio della sagoma, applicata
// insieme alle particelle e al velo, quindi si piega il fumo e non un pezzo rigido. q = punto nell'immagine (0..1, y in alto).
// 1 collo: piega la testa e resta a guardarti; 2 ali: un battito lento; 3 braccia: ondeggiano sfasate; 4 mano: si protende
// Chi si muove e' scritto in HERO/MID (terzo valore): le figure piu' in vista.
const MOTION_GLSL = `float figTilt(float t) { return .3 * smoothstep(-.45, .7, sin(t * .46)); }   // piega piano, resta, torna
      vec2 figMove(float kind, vec2 q, float t) {
        if (kind < .5) return vec2(0.0);
        float side = q.x < .5 ? -1.0 : 1.0, ax = abs(q.x - .5);
        if (kind < 1.5) {
          float w = smoothstep(.58, .74, q.y) * (1.0 - smoothstep(.17, .32, ax)), a = figTilt(t) * w;
          vec2 r = vec2(q.x - .5, (q.y - .63) * 1.5), rr = vec2(r.x * cos(a) - r.y * sin(a), r.x * sin(a) + r.y * cos(a));
          return vec2(rr.x - r.x, (rr.y - r.y) / 1.5);
        }
        if (kind < 2.5) {   // l'onda parte dalle spalle e arriva in ritardo alle punte: come fumo
          float w = smoothstep(.12, .4, ax) * smoothstep(.44, .6, q.y) * (1.0 - smoothstep(.86, .97, q.y)), ph = t * 1.15 - ax * 7.0;
          return w * vec2(side * .022 * cos(ph), .05 * sin(ph));
        }
        if (kind < 3.5) {
          float w = smoothstep(.09, .28, ax) * smoothstep(.1, .22, q.y) * (1.0 - smoothstep(.66, .76, q.y)), ph = t * .85 + q.y * 12.0 + side * 1.9 - ax * 6.0;
          return w * vec2(side * .02 * cos(ph * .8), .032 * sin(ph));
        }
        vec2 r = q - vec2(.22, .62); float w = exp(-dot(r * vec2(1.0, 1.5), r * vec2(1.0, 1.5)) / .025), k = sin(t * .6);
        return w * (r * .26 * k + vec2(.012 * sin(t * 1.3 + r.y * 22.0), .02 * sin(t * .9)));
      }
      // occhi e alone seguono la testa che si piega
      vec4 figEyes(vec4 fg, vec3 mot, float t, float amount) {
        if (mot.x < .5 || mot.x > 1.5) return fg;
        vec2 q = vec2(.5 + fg.x * mot.y, fg.y), d = figMove(mot.x, q, t) * amount;
        return vec4(fg.x + d.x * mot.y, fg.y + d.y, fg.z, fg.w + figTilt(t) * amount * mot.y);
      }`;

// altezza e larghezza della figura (metri): l'altezza e' quella che porta gli occhi dove gia' erano (1,91 volte la scala del corpo)
const SIZE_GLSL = `vec2 figSize(float sy, float sx, float ey, float dist) {
        float H = (1.0 + dist * .01) * 1.91 * sy / ey; return vec2(H * .6667 * clamp(sx / max(sy, .01), .85, 1.12), H);
      }`;

// NASCITA: fin dove (0 piedi, 1 testa) la figura e' gia' salita dal fumo, dato l'avanzamento della nascita. La usa anche hall-vfx.js.
export const RISE_GLSL = 'float riseFront(float b) { return mix(-.22, 1.3, smoothstep(.34, .95, b)); }';

export const figureVS = (rows, TURB_GLSL, clampGLSL) => `attribute float aCreature; attribute vec4 aB; attribute vec2 aTile;
    uniform sampler2D uState, uLook; uniform float uTime, uGlow; uniform vec4 uPortal; uniform vec4 uFig[${rows}]; uniform float uForm[${rows}]; uniform vec3 uMot[${rows}]; uniform float uSuckC[${rows}]; uniform float uPull[${rows}]; uniform float uVfx; uniform vec3 uMouthW; uniform float uBirth[${rows}];
    varying float vRise; varying float vDrag; varying vec2 vPull; varying float vSuck; varying vec2 vCast; varying vec3 vMot; varying vec2 vUv; varying float vA, vSeed, vSp, vMat, vEye; varying vec3 vCol, vEm; varying vec4 vFig; varying vec2 vTile;
    #include <fog_pars_vertex>
    ${TURB_GLSL}
    ${SIZE_GLSL}
    ${MOTION_GLSL}
    ${CAST_GLSL}
    ${RISE_GLSL}
    void main() {
      int row = int(aCreature + .5);
      vec4 S0 = texelFetch(uState, ivec2(0, row), 0), S1 = texelFetch(uState, ivec2(1, row), 0), S2 = texelFetch(uState, ivec2(2, row), 0), S3 = texelFetch(uState, ivec2(3, row), 0), E = texelFetch(uState, ivec2(4, row), 0), F = texelFetch(uState, ivec2(5, row), 0);
      vec4 L0 = texelFetch(uLook, ivec2(0, row), 0), L1 = texelFetch(uLook, ivec2(1, row), 0), L2 = texelFetch(uLook, ivec2(2, row), 0), L3 = texelFetch(uLook, ivec2(3, row), 0), L4 = texelFetch(uLook, ivec2(4, row), 0);
      float loose = S2.w, mat = F.w, spread = E.y, fs = clamp(E.w * .62 + mat * .38, 0.0, 1.0), tq = uTime * L4.x + L4.y;
      // la testa si muove come quella che portano gli occhi: figura e occhi restano insieme
      vec3 head = mix(S1.xyz, S2.xyz, .12) + vec3(.08 * S1.w * L3.x, 1.91 * S0.w * L3.y - 1.05 * S0.w, 0.0);
      float gust = .5 + .5 * sin(tq * .31 + 2.0) * sin(tq * .173 + 1.0);
      vec3 t3 = turb(head * .9 + vec3(L4.y), tq * 2.4) * (.13 + .13 * gust + loose * 1.0 + spread * .8) * (1.0 - .9 * fs);
      head += vec3(t3.x * .55, clamp(t3.y * .55, -.03, .08), t3.z * .55);
      head.x += sin(tq * L3.w + L4.y * 1.37 + 2.1) * L3.z * (.4 + .6 * (1.0 - smoothstep(.12, .34, loose)));
      ${clampGLSL}
      vec4 fg = uFig[row];
      float dist = distance(cameraPosition, head), sy = S0.w * L3.y;
      vec2 size = figSize(sy, S1.w * L3.x, fg.y, dist);
      vec3 d = cameraPosition - head; vec3 right = normalize(vec3(d.z, 0.0, -d.x) + vec3(1e-4, 0.0, 0.0));
      float breath = 1.0 + .012 * sin(uTime * .9 + aB.x * 9.0);
      int armTile; float castK = castOf(row, armTile), grow2 = 1.0 + .65 * min(1.0, abs(castK) * 1.6);   // braccia alzate: serve spazio sopra e ai lati
      vPull = vec2(0.0); vDrag = uVfx > .5 ? max(uPull[row], uSuckC[row]) : 0.0;   // tirata gia' da prima di disfarsi
      if (vDrag > 0.0) {   // direzione della bocca nel piano della figura, e spazio per allungarsi
        vec3 toM = uMouthW - head; vPull = normalize(vec2(dot(toM, right) / .6667, toM.y) + vec2(0.0, 1e-3));
        grow2 = max(grow2, 1.0 + 1.1 * smoothstep(0.0, .5, vDrag));
      }
      vec3 wp = vec3(head.x, head.y - 1.91 * sy, head.z) + right * (position.x * size.x * breath * grow2) + vec3(0.0, (position.y + .5) * size.y * breath * grow2, 0.0);
      vec4 mvPosition = modelViewMatrix * vec4(wp, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      float form = uForm[row];
      vRise = uVfx > .5 && uBirth[row] < 1.0 ? riseFront(uBirth[row]) : 2.0;
      float amount = smoothstep(.6, 1.0, form);
      vMot = vec3(uMot[row].x, uMot[row].y, amount);
      vSuck = uSuckC[row]; vCast = vec2(castK, float(armTile));
      vUv = vec2((uv.x - .5) * grow2 + .5, uv.y * grow2); vSeed = fract(aB.x * .173); vSp = spread; vMat = form; vFig = figEyes(fg, uMot[row], uTime, amount); vTile = aTile;
      vA = S3.w * smoothstep(.0, .4, form) * F.x * smoothstep(.5, 1.6, -mvPosition.z);
      vEye = clamp(E.x, 0.0, 1.0) * (1.0 - smoothstep(.22, .72, loose)) * (1.0 - smoothstep(.15, .9, spread));
      vEm = mix(L1.rgb, L2.rgb, .6);
      float pd = length(head - uPortal.xyz); vCol = (L0.rgb * .52 + vec3(.075, .08, .095)) * 2.4 + vec3(.2, .1, .34) * exp(-pd / 9.0) * uGlow * .45 * .7;   // stessa luce e tinta dei volti di prima
      #include <fog_vertex>
    }`;

export const figureFS = `#define GAIN 1.55   // presenza del velo (mai piu' di CAP: il fumo resta trasparente, si deve vedere attraverso)
    #define CAP .5
    uniform sampler2D uTex, uNoise; uniform float uTime, uGhost, uVfx;
    varying float vRise; varying float vDrag; varying vec2 vPull; varying float vSuck; varying vec2 vCast; varying vec3 vMot; varying vec2 vUv; varying float vA, vSeed, vSp, vMat, vEye; varying vec3 vCol, vEm; varying vec4 vFig; varying vec2 vTile;
    #include <fog_pars_fragment>
    ${MOTION_GLSL}
    ${CAST_GLSL}
    float tileAt(vec2 q, float t, float bias) {
      float in_ = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
      return in_ * texture2D(uTex, (vec2(mod(t, 4.0), 1.0 - floor(t / 4.0)) + clamp(q, .004, .996)) * vec2(.25, .5), bias).r;
    }
    float gArm = 0.0;   // quanto questo punto e' un braccio alzato
    vec2 gWisp = vec2(0.0);   // il braccio non ha contorni: il punto da cui si legge ondeggia nel fumo
    float lum(vec2 f, float bias) {
      vec2 q = vec2(vTile.y > .5 ? 1.0 - f.x : f.x, f.y);
      q -= figMove(vMot.x, q, uTime) * vMot.z;
      float t = floor(vTile.x + .5);   // il numero della tessera arriva interpolato: va arrotondato
      if (abs(vCast.x) <= .004) return tileAt(q, t, bias);
      int at = int(vCast.y + .5); float keep = 1.0, arms = 0.0;
      for (int i = 0; i < 2; i++) {
        float side = i == 0 ? -1.0 : 1.0, piece = 0.0;
        for (int k = 0; k < 3; k++) {   // il braccio e la sua scia: due fantasmi di se stesso un po' piu' indietro
          float step_ = 1.0 - .24 * float(k); vec2 src = armTurn(q, at, side, -vCast.x * step_) + gWisp * (1.0 + .5 * float(k));
          piece = max(piece, tileAt(src, t, bias + .6 + .9 * float(k)) * armMask(src, at, side) * (1.0 - .28 * float(k)));
        }
        float streak = texture2D(uNoise, q * vec2(2.6, 4.2) + vec2(side * uTime * .12, -uTime * .5)).r;
        piece *= .5 + 1.4 * smoothstep(.25, .72, streak);   // a fili e a vuoti
        arms = max(arms, piece);
        gArm = max(gArm, smoothstep(.04, .3, piece));
        keep *= 1.0 - armMask(q, at, side);
      }
      return max(tileAt(q, t, bias) * keep, arms);
    }
    void main() {
      // il fumo scorre sempre: poco sulla testa (orbite e occhi restano al loro posto), molto in basso e mentre si forma
      float low = 1.0 - smoothstep(.2, .75, vUv.y), unformed = 1.0 - vMat;
      float ag = .026 + .085 * low + .09 * vSp + .16 * unformed * unformed;
      vec2 n1 = texture2D(uNoise, vUv * 1.3 + vec2(vSeed * 7.0 + uTime * .035, -uTime * .09)).gb - .5;
      vec2 n2 = texture2D(uNoise, vUv * 3.1 + vec2(vSeed * 3.0 - uTime * .06, -uTime * .17) + n1 * .3).gb - .5;
      vec2 w = (n1 + n2 * .5) * ag;
      // volute lente e larghe: tutta la sagoma ondeggia come fumo (la testa poco, gli occhi restano nelle orbite)
      w += (texture2D(uNoise, vUv * .7 + vec2(vSeed * 4.0 - uTime * .025, -uTime * .06)).gb - .5) * (.025 + .06 * low);
      // risucchio: il velo se ne va dall'alto in basso, sfilacciandosi verso la bocca, insieme alle particelle
      float left = 1.0;
      if (vSuck > 0.0) {
        float ord = (1.0 - clamp(vUv.y * 1.2, 0.0, 1.0)) * .65 + clamp(.5 + (n1.x + n2.y) * 1.3, 0.0, 1.0) * .35, at = ord * .64 + .04;
        float pre = smoothstep(at - .28, at + .06, vSuck);
        w += vec2((vUv.x - .5) * .35 * pre + n1.x * .16 * pre, -pre * (.2 + .25 * max(0.0, n2.x + .3)));   // si allunga in fili verso l'alto
        left = 1.0 - smoothstep(at - .04, at + .12, vSuck);
        left *= mix(1.0, smoothstep(0.0, .3, vUv.x) * smoothstep(0.0, .3, 1.0 - vUv.x) * smoothstep(0.0, .45, 1.0 - vUv.y), smoothstep(0.0, .3, vSuck));   // i fili tirati non devono mostrare il bordo del riquadro
      }
      if (uVfx > .5) {
        if (vDrag > 0.0) {   // si allunga in lingue verso la bocca e si stringe: la parte alta parte per prima
          vec2 side_ = vec2(-vPull.y, vPull.x);
          float tongue = texture2D(uNoise, vec2(dot(vUv, side_) * 3.2 + vSeed, uTime * .12 - dot(vUv, vPull) * .25)).r;
          float amt = smoothstep(0.0, .8, vDrag) * (.1 + 1.0 * smoothstep(.35, .72, tongue)) * smoothstep(.05, .85, vUv.y);
          amt *= .85 + .15 * sin(uTime * 5.0 + vSeed * 20.0 + vUv.y * 9.0);   // resiste e cede
          w -= vPull * amt * .62;
          w.x += (vUv.x - .5) * .6 * amt + sin(vUv.y * 11.0 - uTime * 6.0 + vSeed * 30.0) * .035 * amt;
        }
      }
      // nascita dal basso verso l'alto: sotto il fronte c'e' gia', sul fronte il fumo sale a lingue e ondeggia, sopra ancora niente
      float risen = 1.0, edge_ = 0.0;
      if (vRise < 1.9) {
        float lick = texture2D(uNoise, vec2(vUv.x * 2.6 + vSeed * 3.0, vUv.y * 1.7 - uTime * .55)).r;
        float hr = vUv.y + (lick - .5) * .34;
        risen = 1.0 - smoothstep(vRise - .1, vRise + .03, hr);
        edge_ = risen * smoothstep(vRise - .22, vRise - .02, hr);
        w += vec2(sin(vUv.y * 13.0 - uTime * 5.0 + vSeed * 9.0) * .045, -.07 * lick) * edge_;
      }
      float foc = smoothstep(0.0, .35, abs(vCast.x));   // sta attaccando: esce appena dalla folla, sempre fumo
      gWisp = (n1 * .09 + n2 * .055) * foc;
      float l = mix(lum(vUv + w, .4), lum(vUv + w * 2.0, 2.7), .3 + .3 * low);   // contorni sfatti, niente ritaglio
      // scie che si staccano dai bordi e salgono
      float thread_ = texture2D(uNoise, vec2(vUv.x * 4.0 + n1.x * 1.4 + vSeed, vUv.y * 1.5 - uTime * .3)).r;
      l = max(l, lum(vUv + w * 1.5 + vec2(n2.x * .1, -.085), 2.8) * smoothstep(.42, .75, thread_) * .9);
      // volute che salgono e mangiano la figura: non e' mai piena due volte nello stesso punto
      float veil = texture2D(uNoise, vec2(vUv.x * 2.2 + n1.x * .5 + vSeed * 2.0, vUv.y * 1.2 - uTime * .11)).r;
      veil = mix(veil, texture2D(uNoise, vec2(vUv.x * 4.3 - uTime * .035 + vSeed * 5.0, vUv.y * 2.4 - uTime * .24) + n2 * .4).g, .45);
      float holes = mix(.34 + .4 * smoothstep(.62, .86, vUv.y), 1.35, smoothstep(.3, .68, veil));
      holes *= mix(.18, 1.0, smoothstep(.02, .5, vUv.y));   // in basso non ha piedi: si perde nella nebbia
      // affiora a chiazze mentre il fumo si addensa; si scioglie allo stesso modo
      float nz = texture2D(uNoise, vUv * 2.3 + vec2(vSeed * 5.0, -uTime * .1)).r;
      float grow = smoothstep(.0, .35, nz - (1.0 - vMat * 1.35) + .2);
      float ero = vSp * 1.35, gone = smoothstep(ero - .35, ero, nz * 1.1 + .02);
      float a = min(l * GAIN * holes * (1.0 + .35 * foc), CAP) * grow * gone * vA * left * min(1.0, uGhost * (1.0 + .45 * foc) + gArm * foc * .6) * .7;
      vec3 col = vCol * mix(1.6, 3.6, smoothstep(.1, .85, l));   // chiaro ma sottile: si riconosce e si vede attraverso
      float lit_ = smoothstep(0.0, .25, vDrag) * (1.0 - smoothstep(.55, 1.0, vSuck));   // la luce della gola la raggiunge: si vede mentre viene tirata
      col = mix(col, vec3(.34, .2, .66) * (.5 + 1.1 * l), lit_ * .55);
      a = min(a * (1.0 + 1.1 * lit_), .5);
      // il bordo che si sta formando e' appena piu' chiaro (si deve vedere crescere), sempre velo
      col += vec3(.24, .23, .27) * edge_; a = min(a * (1.0 + .6 * edge_), .5) * risen;
      col = mix(col, vec3(.8, .09, .05) * (.55 + 1.3 * l), gArm * foc * .6);   // le braccia prendono un riflesso rosso cupo
      // alone nelle orbite, del colore degli occhi: si vede anche da lontano, dove le orbite sono piccole
      vec2 dir = vec2(cos(vFig.w), sin(vFig.w)), p = vec2(vUv.x - .5 - vFig.x, (vUv.y - vFig.y) * 1.5);
      vec2 q1 = p - dir * vFig.z, q2 = p + dir * vFig.z;
      float r2 = vFig.z * vFig.z * .45, halo = (exp(-dot(q1, q1) / r2) + exp(-dot(q2, q2) / r2)) * vEye * vA * .5 * (1.0 - smoothstep(.6, .9, vSuck));
      halo *= risen; col = mix(col, vEm * 1.5, clamp(halo, 0.0, 1.0)); a = max(a, halo * .65);
      if (a < .004) discard;
      gl_FragColor = vec4(col, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`;

// occhi a texture: nelle orbite della figura di quella creatura (posizione, distanza tra gli occhi, inclinazione)
export function patchEyesVS(src, rows) {
  let v = swap(src, 'void main() {', `uniform vec4 uFig[${rows}]; uniform float uForm[${rows}]; uniform vec3 uMot[${rows}];\n      ${SIZE_GLSL}\n      ${MOTION_GLSL}\n      void main() {`);
  v = swap(v, 'vec4 mv = viewMatrix * vec4(head, 1.0); float depth = -mv.z;',
    `vec4 fg = uFig[row]; vec2 fsize = vec2(0.0);
        if (fg.z > 0.0) {
          float dist = distance(cameraPosition, head), sy = S0.w * L3.y; fsize = figSize(sy, S1.w * L3.x, fg.y, dist);
          vec3 d = cameraPosition - head; vec3 right = normalize(vec3(d.z, 0.0, -d.x) + vec3(1e-4, 0.0, 0.0));
          fg = figEyes(fg, uMot[row], uTime, smoothstep(.6, 1.0, uForm[row]));
          head += right * fg.x * fsize.x + vec3(0.0, fg.y * fsize.y - 1.91 * sy, 0.0);
        }
        vec4 mv = viewMatrix * vec4(head, 1.0); float depth = -mv.z;`);
  v = swap(v, 'float sep = mix(.1 + depth * .007, .098 * fsz, fk) * (.94 + .1 * S0.w),', 'float sep = fg.z > 0.0 ? fg.z * fsize.x * (1.35 + .03 * clamp(distance(cameraPosition, head) - 7.0, 0.0, 24.0)) : mix(.1 + depth * .007, .098 * fsz, fk) * (.94 + .1 * S0.w),');
  return swap(v, 'mv.xy += position.xy * vec2(W, H) + vec2(0.0, .074 * H);',
    'vec2 eq = position.xy * vec2(W, H) + vec2(0.0, .074 * H); float ea = fg.z > 0.0 ? fg.w : 0.0;\n        mv.xy += mat2(cos(ea), sin(ea), -sin(ea), cos(ea)) * eq;');
}

// fumo a particelle: davanti a una figura formata diventa un velo (le venature restano); durante il risucchio le figure
// svaniscono e il fumo torna pieno
// RISUCCHIO: la figura non vola via intera. Ogni particella parte per conto suo (prima quelle in alto), accelera in un filo
// ritorto fino alla bocca, si assottiglia e sparisce; quello che resta della figura sta dov'e' finche' non tocca a lui.
const SUCK_GLSL = `float fly_ = 0.0;   // quanto questa particella e' in viaggio verso la bocca
        if (kind < .5 && uSuckC[int(aCreature + .5)] > 0.0) {
          float ord = (1.0 - clamp((aTarget.y + 1.05) / 2.1, 0.0, 1.0)) * .65 + fract(phase * 7.31 + aB.z * 3.1) * .35;
          float k = clamp((uSuckC[int(aCreature + .5)] - ord * .5) / .5, 0.0, 1.0);
          if (k > 0.0) {
            float e = k * k * (1.6 - .6 * k); vec3 p0 = p;
            vec3 goal = uMouthW + (vec3(fract(phase * 3.7), fract(phase * 5.9), fract(phase * 8.3)) - .5) * 1.4;
            vec3 mid = mix(p, goal, .3) + vec3(sin(phase * 4.0) * 1.2, 1.6, cos(phase * 3.0) * 1.2);
            vec3 q = mix(mix(p, mid, e), mix(mid, goal, e), e);
            float turn = e * 7.0 + phase * 2.0; q.xy += vec2(cos(turn), sin(turn)) * .55 * sin(3.14159 * e);
            vel = normalize(mix(mid - p, goal - mid, e) + 1e-4) * 6.0; p = q;
            float go = smoothstep(0.0, .25, k); fly_ = smoothstep(0.0, .15, k) * (1.0 - smoothstep(.95, 1.0, k));
            aspect = mix(aspect, 4.2, go); scale *= mix(1.0, .55, go) * (1.0 - .4 * smoothstep(.85, 1.0, k)); flowK = max(flowK, go);
            alpha *= (1.0 + .9 * sin(3.14159 * k)) * (1.0 - smoothstep(.93, 1.0, k));
            behind = 0.0; spinUp = 0.0; vein *= 1.0 - go; emb = 0.0;
            if (uVfx > .5) {   // passa davanti alla bocca, si avvita e accelera: a fili, non a nuvola
              float a3 = pow(k, 1.35), m3 = 1.0 - a3, turn3 = a3 * 14.0 + phase * 2.0 + uTime * 2.0;
              vec3 from3 = p0, c1 = from3 + vec3((fract(phase * 2.9) - .5) * 3.0, .6 + 1.6 * fract(phase * 4.7), (fract(phase * 6.1) - .5) * 2.4), c2 = uFrontW + (vec3(fract(phase * 5.9), fract(phase * 8.3), fract(phase * 3.7)) - .5) * 2.0;
              vec3 nx = from3 * m3 * m3 * m3 + c1 * 3.0 * m3 * m3 * a3 + c2 * 3.0 * m3 * a3 * a3 + goal * a3 * a3 * a3;
              nx.xy += vec2(cos(turn3), sin(turn3)) * (.35 + .75 * fract(phase * 1.9)) * sin(3.14159 * a3) * (1.0 - .6 * a3);
              vel = normalize(mix(c1 - from3, goal - c2, a3) + 1e-4) * (2.0 + 9.0 * a3); p = nx; aspect = mix(1.2, 2.6, a3) * go + (1.0 - go);
              scale *= 1.0 + fly_ * (1.8 + 2.0 * sin(3.14159 * a3)); alpha = max(alpha, .36 * fly_); erode *= 1.0 - .5 * fly_; if (aTarget.y < 40.0 && fly_ > 0.0) cull = 0.0;   // in volo e' fumo vero: sbuffi grandi, tutti (niente LOD)
            }
          }
        }
        if (uVfx > .5 && kind < .5 && mon > .5 && uPull[int(aCreature + .5)] > 0.0 && uPull[int(aCreature + .5)] < 1.0) {
          float pl = uPull[int(aCreature + .5)], hy = clamp((aTarget.y + 1.05) / 2.1, 0.0, 1.0), tg = smoothstep(.55, 1.0, .5 + .5 * sin(aTarget.x * 7.0 + aTarget.y * 3.0 + aCreature * 2.1));
          float free_ = 1.0 - clamp((uSuckC[int(aCreature + .5)] - .3) * 2.0, 0.0, 1.0);
          p += normalize(uMouthW - p) * smoothstep(0.0, .8, pl) * hy * hy * (.3 + 1.9 * tg) * free_ * (.85 + .15 * sin(uTime * 5.0 + phase * 3.0));
        }
        if (uVfx > .5 && kind < .5 && mon > .5 && uBirth[int(aCreature + .5)] < 1.0) {   // nascita: le particelle arrivano a spirale e si stringono nella sagoma
          float hy_ = clamp((aTarget.y + 1.05) / 2.1, 0.0, 1.0) + (fract(phase * 2.7 + aB.z * 1.9) - .5) * .18;
          float got = clamp((riseFront(uBirth[int(aCreature + .5)]) - hy_) / .28 + .35, 0.0, 1.0), ub = 1.0 - got;
          alpha *= smoothstep(0.0, .4, got);
          if (ub > 0.0) {
            vec3 rb = p - cc; float ab = ub * ub * (4.0 + 3.0 * fract(phase * 3.3));
            rb.xz = vec2(cos(ab) * rb.x - sin(ab) * rb.z, sin(ab) * rb.x + cos(ab) * rb.z) * (1.0 + .8 * ub);
            p = cc + rb + turb(p * 1.4 + vec3(phase), uTime * 1.8) * ub * .4;
            p.y -= ub * .7;
            vel = vec3(-rb.z, 1.2, rb.x) * 2.0 * ub; flowK = max(flowK, ub * .85); aspect = mix(aspect, 2.6, ub);
          }
        }`;

export function patchSmokeVS(src, rows) {
  let v = swap(src, 'varying vec2 vUv, vTm;', 'varying float vThin, vBody; varying vec2 vUv, vTm;');
  v = swap(v, 'vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);', `${SUCK_GLSL}\n        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);`);
  v = swap(v, 'void main() {\n        float spinUp', `${CAST_GLSL}\n      ${RISE_GLSL}\n      uniform float uGhost; uniform float uSuckC[${rows}]; uniform vec3 uMouthW, uFrontW; uniform float uVfx; uniform float uBirth[${rows}], uPull[${rows}]; uniform float uForm[${rows}]; uniform vec3 uMot[${rows}];\n      ${MOTION_GLSL}\n      void main() {\n        float spinUp`);
  v = swap(v, 'p = c + vec3(aTarget.x * S1.w * L3.x, (aTarget.y + 1.05) * syw - 1.05 * S0.w, aTarget.z * S1.w);',
    `float far = F.z > .5 ? 1.0 + .01 * distance(cameraPosition, c) : 1.0;
          vec3 at = aTarget; vec3 mot = uMot[int(aCreature + .5)];
          if (mot.x > .5) {   // stessa deformazione del velo, nelle coordinate dell'immagine
            float tall = 1.91 / mot.z; vec2 q = vec2((at.x - .08) / (tall * .6667) * mot.y + .5, (at.y + 1.05) / tall);
            vec2 dq = figMove(mot.x, q, uTime) * smoothstep(.6, 1.0, uForm[int(aCreature + .5)]);
            at.x += dq.x * mot.y * tall * .6667; at.y += dq.y * tall;
          }
          int armTile; float castK = castOf(int(aCreature + .5), armTile);
          if (castK != 0.0) {
            float tall = 1.91 / mot.z; vec2 q = vec2((at.x - .08) / (tall * .6667) * mot.y + .5, (at.y + 1.05) / tall);
            for (int i = 0; i < 2; i++) { float side = i == 0 ? -1.0 : 1.0; if (armMask(q, armTile, side) > .5) {
              float lag = fract(phase * 5.17 + aB.x * 3.3);   // non tutte arrivano in cima: resta una scia
              q = armTurn(q, armTile, side, castK * (1.0 - .45 * lag * lag)) + vec2(sin(phase * 3.0 + uTime * 2.1), cos(phase * 5.0 + uTime * 1.7)) * .035 * min(1.0, abs(castK)); break; } }
            at.x = (q.x - .5) * mot.y * tall * .6667 + .08; at.y = q.y * tall - 1.05;
          }
          p = c + vec3(at.x * S1.w * L3.x * far, (at.y + 1.05) * syw * far - 1.05 * S0.w, at.z * S1.w);`);
  return swap(v, '#include <fog_vertex>', `vBody = 1.0; vThin = 1.0;
        bool thin_ = kind < .5 && uVfx > .5 && st(5, int(aCreature + .5)).z > .5; if (thin_) vThin = mix(.21, 1.0, fly_);   // il fumo delle figure e' molto trasparente; si addensa solo quello che sta gia' volando verso la bocca (niente fumo in piu')
        if (kind < .5) { vec4 Ff = st(5, int(aCreature + .5)); if (Ff.z > .5) vBody = mix(1.0, ${BODY_SMOKE.toFixed(2)} * uGhost, (thin_ ? 1.0 : Ff.x) * uForm[int(aCreature + .5)]); }
        vBody = mix(vBody, 1.0, fly_);
        vCol = mix(vCol, vec3(.165, .17, .22), fly_); vPal = vCol; vEmb *= 1.0 - fly_; vVn *= 1.0 - fly_;   // in volo ha il grigio delle figure
        #include <fog_vertex>`);
}
export function patchSmokeFS(src) {
  let f = swap(src, 'void main() {\n    float t =', 'varying float vBody, vThin;\n  void main() {\n    float t =');
  f = swap(f, 'varying float vBody, vThin;', 'uniform float uGhost; varying float vBody, vThin;');
  return swap(f, '#include <fog_fragment>', 'gl_FragColor.a *= mix(vBody, mix(vBody, 1.0, uGhost < .999 ? .65 : 1.0), smoothstep(0.0, .2, vk)) * vThin;   // nei fantasmi le venature restano piu\' presenti del corpo\n    #include <fog_fragment>');
}

// crepe degli occhi: con gli occhi piccoli (orbite) viste da lontano il loro bagliore riempiva tutto il quadrato
export function patchEyesFS(src) {
  return swap(src, 'float veil = texture2D(uNoise,', 'crack *= (1.0 - smoothstep(.45, 1.0, length((vUv - .5) * vec2(2.0, 2.2)))) * (1.0 - .8 * smoothstep(3.0, 9.0, tpp));\n    float veil = texture2D(uNoise,');
}
