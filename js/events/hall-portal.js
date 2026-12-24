// SALA DELLA FOLLA — versione Alice: un portale verticale che si apre in fondo alla sala e una moltitudine di creature di fumo che lo attraversa.
// Vale per tutte le versioni (import dinamico da main.js; ?sala=orig torna all'evento originale).
//
//  - nebbia: gia' presente all'ingresso (foschia bassa della sala + nuvole alte istanziate), mossa da un campo a divergenza nulla;
//  - portale: un solo quad con shader procedurale (strappo verticale -> cerchio, bordo turbolento, vuoto con controluce, filamenti)
//    + anello di energia dello shader "Portal" di chronos (stessa texture a bassa risoluzione della cantina), bagliori sulle superfici;
//  - creature: istanze di billboard di fumo (stessa grammatica visiva del fumo della grata: texture di foschia erosa dal rumore,
//    corpo a regioni, scia per particella, turbolenza analitica) con posizioni lette da UNA DataTexture aggiornata una volta per fotogramma;
//    il taglio sul disco del portale e' fatto per frammento (raggio -> piano del portale), senza stencil ne' render target;
//  - occhi rossi: istanze separate, disegnate prima del fumo, che li vela; seguono la testa e la sua turbolenza;
//  - regia: archetipi di traiettorie (rasoterra, soffitto, laterale, sopra la testa, molto vicino, finta, orbita, osservatore),
//    percorsi Catmull-Rom con tempi irregolari e punti relativi al giocatore; niente collisioni con muri (limiti morbidi nello shader).
import * as THREE from 'three';
import { firstDrawAll } from '../render/first-draw.js';
import { yieldPreparation } from '../render/scene.js';
import { getMistTexture } from '../world/mist-texture.js';
import { createPortalPlasma } from '../world/portal-plasma.js';
import { Z_END } from '../world/tunnel.js';
import { REGIONS, getNoiseTexture, TURB_GLSL, turbulence } from './drain-presence-flow.js';
import { EYE_FRAG, CRACK_VERT, hallCrackFrag, loadEyeTextures } from './portal-eyes.js';
import { hallLookFrag, loadSmokeLookTextures } from './smoke-look.js';
import { figureLayout, shapeSmoke, bodyPoint, figureVS, figureFS, patchEyesVS, patchEyesFS, patchSmokeVS, patchSmokeFS } from './hall-figures.js';
import { createHallVfx, createVortexLens } from './hall-vfx.js';

export const PORTAL = { x: 0, y: 2.65, z: -87.5, r: 2.55 };   // 4 m piu' indietro di prima (-83.5): figure e portale si vedono tutti con l'inquadratura normale
const REACH = 4.4;                                                   // mezzo lato del quad del portale (alone compreso)
const HALL = { x: 5.5, y0: .1, y1: 5.55, zNear: Z_END - .75, zFar: -89.4 };
const HIST = [.14, .28, .46];
const RES_LIFE = 3.6, TAU = Math.PI * 2;
// linea del tempo (secondi dall'avvio): presenza, apertura, attesa, invasione, chiusura
export const TIMELINE = { tear: 1.7, openEnd: 7.4, tell: 11.1, invade: 12.0, close: 19.6, closeEnd: 23.0, end: 23.8 };
const smooth = (x, a, b) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---- corpo: stessa sagoma a regioni del fumo della grata, campionata a n particelle ----
function bodyTemplate() {
  let sd = 7103; const rnd = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296), out = [];
  for (const [cx, cy, rx, ry, angle, count] of REGIONS) for (let i = 0; i < count; i++) {
    const a = rnd() * TAU, distance = Math.sqrt(rnd()), x = Math.cos(a) * rx * distance, y = Math.sin(a) * ry * distance;
    out.push([(cx + x * Math.cos(angle) - y * Math.sin(angle) - 360) * .01, Math.max(.035, (303 - cy - x * Math.sin(angle) - y * Math.cos(angle)) * .01), (rnd() - .5) * .34, .34 + rnd() * .55, rnd() * TAU]);
  }
  return out;
}

// ---- tavolozze della congregazione: prevalentemente scure, il colore emerge solo dal fumo, dagli occhi e dalle venature (niente saturi, niente neon) ----
// smoke = colore dei filamenti (lineare, molto basso); em0/em1 = brace scura -> brace piena di vene, occhi e fratture; vein/eye = intensita' relative; w = peso nella scelta
export const CROWD_PALETTES = [
  { name: 'abisso', smoke: [.100, .105, .125], em0: [.80, .07, .04], em1: [.96, .18, .09], vein: 1.0, eye: .66, w: 2 },    // nero abissale, occhi rossi
  { name: 'notte', smoke: [.040, .080, .220], em0: [.08, .19, .50], em1: [.20, .38, .76], vein: 1.0, eye: .68, w: 2 },      // blu notte
  { name: 'viola', smoke: [.150, .072, .240], em0: [.30, .10, .46], em1: [.50, .25, .72], vein: 1.0, eye: .70, w: 2 },     // viola occulto
  { name: 'petrolio', smoke: [.035, .140, .150], em0: [.04, .28, .26], em1: [.10, .48, .43], vein: 1.0, eye: .72, w: 2 },  // verde petrolio scuro
  { name: 'bordeaux', smoke: [.220, .050, .080], em0: [.46, .03, .08], em1: [.76, .10, .17], vein: 1.0, eye: .66, w: 2 },  // bordeaux oscuro
  { name: 'cenere', smoke: [.190, .190, .200], em0: [.50, .27, .16], em1: [.80, .54, .36], vein: .9, eye: .62, w: 2 },     // grigio cenere, brace spenta
];
// Intervalli delle variazioni individuali (tutti sovrascrivibili): proporzioni, densita', ritmo delle volute/pulsazioni, oscillazione del corpo
export const CROWD_LOOK = { seed: 5821, width: [.9, 1.14], height: [.9, 1.12], density: [.86, 1.2], rate: [.76, 1.32], sway: [.015, .045], swayFreq: [.35, .9], veins: [.55, .85], eyes: [1.1, 1.35], rage: [0, .3], hue: .08, smoke: .15, dens: .42, lod: [14, 45], veinFade: [28, 52] };   // dens/lod/veinFade: qualita' del fumo come nel tunnel (piu' denso e dettagliato anche a distanza)   // smoke: guadagno globale del colore del fumo (la sala e' piu' scura del tunnel)

// Fumo "di sigaretta" delle creature (tutti 0..1; 0 = aspetto di prima, `?sala=orig` li azzera): trasparenza, volute allungate, movimento di salita, emissione continua.
export const SMOKE_FLOW = { trans: .8, stretch: .8, flow: .7, emit: .55 };
export function createHallPortal({ scene, group, audio = null, lights = null, figures = false, ghost = 1, vfx: vfxOn = false, lowQuality = false, reduced = false, palettes = CROWD_PALETTES, look: lookOpts = {}, smoke: smokeOpts = {}, ceil = HALL.y1 }) {   // ceil: fin dove possono salire le creature (oltre HALL.y1 solo senza tetto)
  const low = lowQuality || !!globalThis.__lowQ;
  const A = { live: false, started: false, done: false, t: 0, phase: 'idle', open: 0, energy: 0, glow: 0, invading: false, tInvade: -1, ready: false, variant: 'portal-1', stats: null, gate: null, holding: false, held: 0, holdAt: -1, gateDone: false, kick: 0, dim: 0, litBoost: 0 };   // gate: solo versione Alice (Pac-Man cinematografico); senza gate niente di questo cambia
  let seed = 90417; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const mist = getMistTexture(), noise = getNoiseTexture();
  const TIERS = low ? [{ name: 'far', n: 8, parts: 8, h: [1.8, 2.6] }, { name: 'mid', n: 6, parts: 48, h: [1.85, 2.65] }, { name: 'hero', n: 2, parts: 64, h: [2.1, 2.8] }]
    : [{ name: 'far', n: 12, parts: 10, h: [1.8, 2.6] }, { name: 'mid', n: 8, parts: 96, h: [1.85, 2.65] }, { name: 'hero', n: 3, parts: 128, h: [2.1, 2.8] }];
  // altezze ben distinte: ogni creatura prende una fascia diversa dell'intervallo (stratificate, poi mescolate con un passo coprimo), con il suo scarto casuale dentro la fascia
  const gcd = (a, b) => (b ? gcd(b, a % b) : a), strideOf = (n) => { let s = Math.max(1, Math.round(n * .618)); while (gcd(s, n) !== 1) s++; return s % n || 1; };
  const NC = TIERS.reduce((s, t) => s + t.n, 0), NR = low ? 32 : 56, MASS = low ? 24 : 40, ROWS = NC + NR;
  const plane = new THREE.PlaneGeometry(1, 1);

  // ======================= creature: dati =======================
  const tpl = bodyTemplate(), C = [];
  const kindsMid = ['dart', 'approach', 'dart', 'approach', 'dart', 'dart', 'approach', 'dart'];
  const kindsHero = ['watcher', 'approach', 'dart'];
  const disc = (depth, k = .86) => {   // punto dentro il disco, visto dall'ingresso: il cono si allarga con la profondita'
    const a = rnd() * TAU, r = Math.sqrt(rnd()) * PORTAL.r * k * (1 + depth / 27);
    return [PORTAL.x + Math.cos(a) * r, PORTAL.y + Math.sin(a) * r * .72, PORTAL.z - depth];
  };
  TIERS.forEach((tier, ti) => {
    const midKinds = kindsMid.slice(), heroKinds = kindsHero.slice();
    for (let k = 0; k < tier.n; k++) {
      const hu = rnd(), h = lerp(tier.h[0], tier.h[1], tier.n > 2 ? ((k * strideOf(tier.n)) % tier.n + hu) / tier.n : hu), depth = ti === 2 ? .35 + rnd() * 1.0 : ti === 1 ? .3 + rnd() * 2.2 : .8 + rnd() * 3.6;
      const kind = ti === 0 ? 'burst' : ti === 1 ? midKinds[k % midKinds.length] : heroKinds[k % heroKinds.length];
      C.push({ i: C.length, tier: ti, kind, sy: h / 2.1, sx: lerp(.85, 1.25, rnd()), home: disc(depth, ti === 2 ? .55 : .86), depth, seed: rnd() * TAU,
        side: rnd() < .5 ? -1 : 1, appear: lerp(2.6, 7.2, rnd()), eyeAt: 0, delay: 0, path: null, T: 1, vis: 0, loose: .1, spread: 0, gate: 0, eye: 0,
        pos: [0, 0, 0], prev: [0, 0, 0], prevF: [0, 0, 0], speed: 0, emerged: false, dead: false, parts: tier.parts });
      const c = C[C.length - 1]; c.eyeAt = c.appear + .5 + rnd() * 1.9;
    }
  });
  { let n = 0; for (const c of C) if (c.tier > 0) c.slot = n++; const M = n, ORDER = [5, 1, 8, 3, 10, 0, 6, 2, 9, 4, 7]; for (const c of C) if (c.tier > 0) c.slot = ORDER[c.slot % ORDER.length] % M; C.nMon = M; }   // ogni mostro ha il suo posto nella sala dove si materializza
  const watcher = C.find((c) => c.kind === 'watcher');

  // ---- aspetto individuale: generatore a parte (non tocca la sequenza casuale della regia) -> una piccola texture statica, 5 texel per creatura ----
  // texel0: fumo.rgb, densita'  texel1: brace0.rgb, venature  texel2: brace1.rgb, occhi  texel3: larghezza, altezza, oscillazione, freq.  texel4: velocita' del tempo, sfasamento, rabbia
  const LK = { ...CROWD_LOOK, ...lookOpts };
  const orig = reduced || (typeof location !== 'undefined' && new URLSearchParams(location.search).get('sala') === 'orig');
  const SM = orig ? { trans: 0, stretch: 0, flow: 0, emit: 0 } : { ...SMOKE_FLOW, ...smokeOpts };
  const look = new Float32Array(5 * (NC + 1) * 4);
  {
    let ls = LK.seed >>> 0; const lr = () => ((ls = (Math.imul(ls, 1664525) + 1013904223) >>> 0) / 4294967296), rr = (r) => lerp(r[0], r[1], lr());
    const bag = []; for (let i = 0; i < palettes.length; i++) for (let k = 0; k < (palettes[i].w ?? 1); k++) bag.push(i);
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(lr() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const nMon = C.filter((c) => c.tier > 0).length, monBag = [];   // i mostri pescano da un sacchetto mescolato: ogni tavolozza compare, senza ripetizioni ravvicinate
    while (monBag.length < nMon) monBag.push(...shuffle(bag.slice()));
    let mi = 0, mi0 = 0;
    // forme delle corna, tutte diverse tra loro: l'ordine dei mostri (medi prima, poi i grandi) ruota con il seme; il guardiano (primo dei grandi) ha sempre le due corna
    const HORN_MODES = [1, 0, 2, 3, 0, 1, 3, 2], HERO_MODES = [0, 1, 2], nMid = C.filter((c) => c.tier === 1).length, rot = LK.seed % 8;
    const hornModeOf = (n) => (n < nMid ? HORN_MODES[(n + rot) % 8] : HERO_MODES[(n - nMid) % 3]);
    const put = (row, pal, mon) => {
      const o = row * 20, d = rr(LK.density), hue = () => 1 + (lr() - .5) * 2 * LK.hue, br = .88 + .24 * lr();
      const sm = pal.smoke, e0 = pal.em0, e1 = pal.em1, hk = [hue(), hue(), hue()];
      look.set([sm[0] * br * LK.smoke, sm[1] * br * LK.smoke, sm[2] * br * LK.smoke, d,
        Math.min(1, e0[0] * hk[0]), Math.min(1, e0[1] * hk[1]), Math.min(1, e0[2] * hk[2]), mon ? pal.vein * rr(LK.veins) : 0,
        Math.min(1, e1[0] * hk[0]), Math.min(1, e1[1] * hk[1]), Math.min(1, e1[2] * hk[2]), pal.eye * rr(LK.eyes),
        mon ? rr(LK.width) : 1, mon ? rr(LK.height) : 1, rr(LK.sway), rr(LK.swayFreq),
        rr(LK.rate), lr() * 240, mon ? rr(LK.rage) : 0, mon ? hornModeOf(mi0++) : 0], o);   // L4.w: forma delle corna (0 due, 1 una centrale, 2 solo sinistra, 3 solo destra)
    };
    for (const c of C) { const pal = palettes[c.tier > 0 ? monBag[mi++] : Math.floor(lr() * palettes.length)]; c.look = { palette: pal.name }; put(c.i, pal, c.tier > 0); }
    put(NC, palettes[0], false);   // riga neutra: residui e massa che esce dal portale
  }
  const lookTex = new THREE.DataTexture(look, 5, NC + 1, THREE.RGBAFormat, THREE.FloatType);
  lookTex.minFilter = lookTex.magFilter = THREE.NearestFilter; lookTex.generateMipmaps = false; lookTex.needsUpdate = true; lookTex.name = 'aspetto-creature';

  // ---- istanze del fumo: corpi + residui + massa madre ----
  const aCreature = [], aTarget = [], aA = [], aB = [];
  for (const c of C) {
    const n = c.parts, rs = Math.sqrt(128 / n) * (c.tier > 0 ? 1 : .58);
    for (let k = 0; k < n; k++) {
      const q = tpl[Math.min(127, Math.floor((k + .5) * 128 / n))], hh = clamp(q[1] / 2.1, 0, 1);
      aCreature.push(c.i); aTarget.push(q[0], q[1] - 1.05, q[2]);
      const qi = Math.min(127, Math.floor((k + .5) * 128 / n)), reg = qi < 18 ? 0 : qi < 45 ? 1 : qi < 71 ? 2 : qi < 83 ? 3 : qi < 93 ? 4 : qi < 105 ? 5 : 6;
      const fine = c.tier > 0 ? [.55, .75, .88, .7, .7, .8, .9][reg] : 1;                 // testa e spalle a particelle piu' piccole: la sagoma si legge (testa, spalle, busto, braccia)
      aA.push(q[3] * rs * fine, (.11 + .09 * rnd()) * Math.sqrt(128 / n) * .9 * (c.tier > 0 && reg === 0 ? 1.35 : 1), q[4], 0);
      aB.push(clamp(hh * .62 + (rnd() - .5) * .22, 0, 1), rnd() * .5, rnd(), 0);
    }
  }
  let vfx = null, lens = null;
  const fig = figures ? figureLayout(C, NC) : null;   // sagome di fumo al posto dei volti (hall-figures.js)
  if (fig) shapeSmoke(C, fig, aCreature, aTarget, aA, aB);
  const HP_N = (lookOpts.horns ?? true) ? (low ? 14 : 30) : 0;   // particelle dedicate alle corna disegnate: stesso fumo del corpo, generatore a parte (horns:false = nessuna)
  for (let j = 0; j < NR; j++) { aCreature.push(0); aTarget.push(0, 0, 0); aA.push(.55 + rnd() * .5, .14 + rnd() * .07, rnd() * TAU, 1); aB.push(0, 0, 0, j); }
  for (let j = 0; j < MASS; j++) {
    const d = disc(0, .8); aCreature.push(0); aTarget.push(d[0] - PORTAL.x, d[1] - PORTAL.y, 0);
    aA.push(.9 + rnd() * .8, .2 + rnd() * .12, rnd() * TAU, 2); aB.push(rnd() * 1.4, rnd(), .6 + rnd() * .4, j);
  }
  if (HP_N) {
    let hs = 7717; const hr = () => ((hs = (Math.imul(hs, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (const c of C) if (c.tier > 0) for (let k = 0; k < HP_N * (c.tier === 2 ? 1.4 : 1); k++) {
      aCreature.push(c.i); aTarget.push(0, 99, 0); aA.push(.5, .2, hr() * TAU, 0); aB.push(.3734, ((k >> 1) + .5) / Math.floor(HP_N * (c.tier === 2 ? .7 : .5)), hr(), k);
    }
  }
  const instances = aCreature.length;
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = plane.index; geometry.setAttribute('position', plane.attributes.position); geometry.setAttribute('uv', plane.attributes.uv);
  geometry.setAttribute('aCreature', new THREE.InstancedBufferAttribute(new Float32Array(aCreature), 1));
  geometry.setAttribute('aTarget', new THREE.InstancedBufferAttribute(new Float32Array(aTarget), 3));
  geometry.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(aA), 4));
  geometry.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(aB), 4));
  geometry.instanceCount = instances;

  // stato delle creature: 6 texel per riga (posizione ora + 3 posizioni passate + parametri), poi una riga per residuo (2 texel)
  const state = new Float32Array(6 * ROWS * 4);
  const stateTex = new THREE.DataTexture(state, 6, ROWS, THREE.RGBAFormat, THREE.FloatType);
  stateTex.minFilter = stateTex.magFilter = THREE.NearestFilter; stateTex.generateMipmaps = false; stateTex.needsUpdate = true; stateTex.name = 'stato-creature';
  const residueBirth = new Float32Array(NR).fill(-1000);
  for (let j = 0; j < NR; j++) state[((NC + j) * 6) * 4 + 3] = -1000;

  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uMap: { value: mist }, uNoise: { value: noise }, uState: { value: stateTex }, uLook: { value: lookTex }, uAtlas: { value: null }, uVein: { value: null }, uSmk: { value: new THREE.Vector4(SM.trans, SM.stretch, SM.flow, SM.emit) }, uDens: { value: 1 }, uHorns: { value: HP_N ? 2 : 1 }, uTime: { value: 0 }, uMassT: { value: -10 }, uGlow: { value: 0 }, uSprite: { value: 0 },
    uPortal: { value: new THREE.Vector4(PORTAL.x, PORTAL.y, PORTAL.z, PORTAL.r) }, uAx: { value: new THREE.Vector2(0, 0) },
  }]);
  uniforms.uMap.value = mist; uniforms.uNoise.value = noise; uniforms.uState.value = stateTex; uniforms.uLook.value = lookTex;   // merge() clona le texture: rimettiamo quelle vere
  const smokeMat = new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, depthTest: true, fog: true,
    vertexShader: `attribute float aCreature; attribute vec3 aTarget; attribute vec4 aA, aB;
      uniform sampler2D uState, uLook; uniform float uTime, uMassT, uGlow, uSprite, uDens, uHorns; uniform vec4 uPortal;
      uniform vec4 uSmk;   // fumo di sigaretta: x trasparenza, y volute allungate, z movimento, w emissione
      varying vec2 vUv, vTm; varying float vAlpha, vErode, vSeed, vBehind, vTint, vEmb, vCore, vTile, vVn, vLod; varying vec3 vWorld, vCol, vB, vPal, vEm0, vEm1;
      #include <fog_pars_vertex>
      ${TURB_GLSL}
      vec4 st(int k, int row) { return texelFetch(uState, ivec2(k, row), 0); }
      vec4 lk(int k, int row) { return texelFetch(uLook, ivec2(k, row), 0); }
      float phase0(float ph) { return ph * 1.37 + 2.1; }
      // sagoma delle corna (una corna, 8 punti dalla base alla punta): scostamento laterale/altezza in larghezze della coppia, raggio relativo
      const float HORN_X[8] = float[8](.23, .26, .31, .37, .39, .34, .32, .34), HORN_Y[8] = float[8](0., .085, .16, .23, .31, .39, .48, .55), HORN_R[8] = float[8](1., 1.05, .9, .73, .55, .4, .25, .11);
      void main() {
        float spinUp = 0.0; float kind = aA.w, phase = aA.z; vec3 p, vel = vec3(0.0); float scale, alpha, erode = .12, aspect = 1.0, behind = 0.0, lit = .0, spread = 0.0, flowK = 0.0;
        int lrow = kind < .5 ? int(aCreature + .5) : ${NC};
        vec4 L0 = lk(0, lrow), L1 = lk(1, lrow), L2 = lk(2, lrow), L3 = lk(3, lrow), L4 = lk(4, lrow);   // aspetto individuale (static)
        float tq = uTime * L4.x + L4.y;                                                                  // tempo proprio della creatura: volute e battiti mai sincronizzati
        float mon = 0.0, vein = 0.0, emb = 0.0, lod = 0.0, cull = 0.0; vec3 cc = vec3(0.0); float sxw = 1.0, syw = 1.0;
        if (kind < .5) {
          int row = int(aCreature + .5);
          vec4 S0 = st(0, row), S1 = st(1, row), S2 = st(2, row), S3 = st(3, row), E = st(4, row), F = st(5, row);
          float lag = aB.x, h = clamp((aTarget.y + 1.05) / 2.1, 0.0, 1.0);
          vec3 c = lag < .3334 ? mix(S0.xyz, S1.xyz, lag * 3.0) : lag < .6667 ? mix(S1.xyz, S2.xyz, (lag - .3334) * 3.0) : mix(S2.xyz, S3.xyz, (lag - .6667) * 3.0);
          float loose = S2.w, vis = S3.w; spread = E.y; lit = E.z; float mk = F.z > .5 ? 1.0 - smoothstep(.12, .34, loose) : 0.0;   // mk: figura addensata
          vel = (S0.xyz - S1.xyz) / (.14 * F.y);
          float sp = length(vel); flowK = clamp(sp * .22, 0.0, 1.0);
          mon = F.z > .5 ? 1.0 : 0.0; cc = S1.xyz; sxw = max(S1.w * L3.x, .2); syw = max(S0.w * L3.y, .2);
          p = c + vec3(aTarget.x * S1.w * L3.x, (aTarget.y + 1.05) * syw - 1.05 * S0.w, aTarget.z * S1.w);   // larghezza e altezza individuali, piedi fermi a terra
          float gust = .5 + .5 * sin(tq * .31 + phase * 2.0) * sin(tq * .173 + phase);
          float w = .55 + .45 * smoothstep(.1, .45, h), hornK = 0.0, hornT = 0.0, hornR = 0.0; bool nh = uHorns > 1.5, hornP = aTarget.y > 40.0; float hm = L4.w;
          if (F.z > .5) {   // mostri: fumo piu' mosso in basso (meno sagoma umana); sulla testa due piccole corna di fumo
            float lowB = 1.0 - smoothstep(.1, .62, h);
            w += .9 * lowB;
            // uHorns: 0 spente, 1 corna procedurali (senza particelle dedicate), 2 sagoma delle corna disegnate (gioco): sempre le stesse particelle di fumo del corpo
            if (nh ? hornP : (!hornP && h > .84 && fract(phase * 3.71) < .62 * uHorns)) {   // parte delle particelle della testa si dispone lungo due corna ricurve
              float sd = fract(phase * 5.37) < .5 ? -1.0 : 1.0; hornT = fract(phase * 13.13); hornK = 1.0;
              if (hornP) { sd = hm > 2.5 ? 1.0 : hm > 1.5 ? -1.0 : hm > .5 ? 0.0 : (mod(aB.w, 2.0) < .5 ? -1.0 : 1.0); hornT = min(aB.y, .999); }
              if (nh) {
                float hf = hornT * 7.0, hfi = floor(min(hf, 6.99)); int hi = int(hfi); float hfr = hf - hfi;
                float hx = mix(HORN_X[hi], HORN_X[hi + 1], hfr), hy = mix(HORN_Y[hi], HORN_Y[hi + 1], hfr); hornR = mix(HORN_R[hi], HORN_R[hi + 1], hfr);
                p = c + vec3(sd * hx * .85 * syw * sxw, .95 * syw + hy * .85 * syw * (hm > .5 && hm < 1.5 ? 1.15 : 1.0), -.03 * sxw * hornT);
              } else p = c + vec3(sd * (.09 + .2 * sin(hornT * 1.9)) * S1.w * L3.x, (.93 + .42 * hornT) * syw, -.02 * S1.w * hornT);
            }
          }
          p += turb(p * .9 + vec3(phase), tq * 2.4) * ((.13 + .13 * gust + loose * 1.2 * w + spread * .9) * (1.0 - .7 * hornK) + .02 * hornK);
          // moto interno della figura (come nel tunnel): rotori sfasati e masse che si staccano e si riuniscono; piccola oscillazione del corpo, piu' ampia verso la testa
          float sepa = smoothstep(.45, 1.0, .5 + .5 * sin(tq * (.11 + .07 * fract(phase * 1.7)) + phase * 5.3));
          p += (turb(p * 2.3 + vec3(phase * 1.7), tq * 1.1 + phase) * .14 + turb(p * .8 - vec3(phase), tq * .37 + phase * .3) * .2 * sepa) * mon * mk * (1.0 - .6 * hornK);
          p.x += sin(tq * L3.w + phase0(phase)) * L3.z * smoothstep(.15, 1.0, h) * (.4 + .6 * mk); p.z += cos(tq * L3.w * .83 + phase0(phase) * 1.3) * L3.z * .5 * smoothstep(.15, 1.0, h);
          float orb = tq * (.55 + .35 * fract(phase * 2.3)) + phase * 6.1;
          p += vec3(sin(orb) * .07, cos(orb * .83 + phase) * .06, cos(orb * 1.17) * .07) * (1.0 - .8 * hornK);
          scale = aA.x * (.62 + .38 * S0.w) * (1.0 + loose * .5 + spread * 1.0) * (1.0 + .5 * (F.z > .5 ? 1.0 - smoothstep(.1, .62, h) : 0.0)) * mix(1.0, nh ? .3 + .8 * hornR : .62 - .3 * hornT, hornK);   // in basso fumo piu' gonfio; le corna sono sottili e si assottigliano in punta
          alpha = L0.w * aA.y * (1.25 + 2.2 * mk) * vis * (1.0 - .42 * loose) * pow(1.0 - spread, 1.4) * mix(1.0, (nh ? 2.17 : 1.5) * (1.0 - .35 * hornT) * (hornP && hm > .5 ? .62 : 1.0), hornK) * (1.0 - .6 * smoothstep(.72, .88, h) * uSprite * F.x * clamp(E.w * .62 + F.w * .38, 0.0, 1.0));   // corna nitide
          erode = .12 + spread * .8 + loose * .36;
          behind = smoothstep(uPortal.z + .12, uPortal.z - .4, p.z) * F.x;
          float dc = distance(cameraPosition, c);
          lod = mon * smoothstep(${LK.lod[0].toFixed(1)}, ${LK.lod[1].toFixed(1)}, dc);                                                     // LOD: lontano meno particelle (piu' grandi), una sola tessera, niente venature
          cull = step(mix(1.0, .3, lod), aB.z) * step(.001, lod); scale *= mix(1.0, 1.3, lod) * (uDens < .99 ? .84 : 1.0); if (hornP ? (!nh || uSprite > .5) : uHorns > 2.5) cull = 1.0;   // uHorns 3: solo le corna (verifica della forma) alpha *= mix(1.0, 1.7, lod);   // lontano: meta' delle particelle, un po' piu' grandi e piu' piene (meno sovrapposizione = meno lavoro per pixel)   // con la grafica a tessere le particelle sono un po' piu' piccole: figure piu' leggibili
          vein = mon * mk * smoothstep(.15, .6, vis) * (1.0 - smoothstep(.25, .7, spread)) * (1.0 - smoothstep(${LK.veinFade[0].toFixed(1)}, ${LK.veinFade[1].toFixed(1)}, dc)) * L1.w;
          emb = mon * smoothstep(.0, .25, spread) * (1.0 - smoothstep(.25, .75, spread)) * .8;
          scale *= 1.0 - .4 * exp(-pow((p.z - uPortal.z) / .45, 2.0)) * (1.0 - behind);   // la membrana comprime chi la attraversa
          aspect = 1.0 + clamp(sp * .2, 0.0, 2.4) * (.4 + .6 * (1.0 - h)) * (1.0 - .72 * mk);   // i mostri tengono la sagoma: poca scia
          // FUMO DI SIGARETTA (uSmk): una quota delle particelle sono "volute" che nascono dalla figura, salgono stirandosi (laminari in basso, turbolente in alto) e svaniscono; il resto e' il corpo, piu' trasparente e allungato
          if (uSmk.w + uSmk.z + uSmk.y > .001) {
            float wsel = step(fract(phase * 4.31 + aB.z * 2.7), (.42 + .2 * mon) * uSmk.w * 1.6) * (1.0 - hornK), wl = fract(tq * (.15 + .1 * fract(phase * 3.1)) * (.55 + .9 * uSmk.z) + fract(phase * 9.17 + aB.z * 3.9));
            vec3 cur = turb(p * 1.3 + vec3(phase * 2.0, 0.0, phase), tq * .65 + wl * 2.0);
            float lift = wl * (.5 + 1.3 * smoothstep(.0, .9, h)) * (.55 + .7 * uSmk.z), turbk = .05 + .6 * wl * wl;
            p.y += wsel * lift;
            p.xz += wsel * (cur.xz * turbk + vec2(sin(wl * 7.0 + phase * 3.0), cos(wl * 5.5 + phase * 2.0)) * .2 * wl * wl) * (.5 + uSmk.z);   // volute a S che si aprono salendo
            p.x += (1.0 - wsel) * cur.x * .05 * uSmk.z * smoothstep(.2, 1.0, h);   // anche il corpo ondeggia piano, come fumo fermo
            vel = mix(vel, vec3(cur.x * .5, 1.3, cur.z * .5), wsel); flowK = mix(flowK, 1.0, wsel * clamp(uSmk.y * 1.4, 0.0, 1.0));
            float kb = 1.0 + .9 * uSmk.y, aw = 1.0 + (2.2 + 2.4 * wl) * uSmk.y;
            aspect = mix(aspect * kb, aw, wsel);   // allungare non deve costare riempimento: l'area del quad resta circa la stessa (piu' sottile, piu' alto)
            scale *= mix(inversesqrt(kb), (.5 + .75 * wl) * 1.5 * inversesqrt(aw), wsel); alpha *= mix(1.0 - .3 * uSmk.x, (.5 + 1.1 * uSmk.x) * smoothstep(.0, .14, wl) * pow(1.0 - wl, 1.35), wsel); erode += wsel * .16 * wl;
            lit = mix(lit, .45, wsel * .6);
            if (wsel < .5) spinUp = uSmk.y;   // il corpo si orienta in verticale
          }
        } else if (kind < 1.5) {
          int row = ${NC} + int(aB.w + .5); vec4 R0 = st(0, row), R1 = st(1, row);
          float age = uTime - R0.w, u = clamp(age / ${RES_LIFE.toFixed(2)}, 0.0, 1.0);
          vel = R1.xyz; p = R0.xyz + vel * (.22 * age) * (1.0 - .5 * u) + turb(R0.xyz + vec3(phase), uTime * 2.0) * (.3 + 1.0 * u); p.y += age * .05;
          scale = aA.x * (.9 + u * 1.0); alpha = aA.y * 1.4 * smoothstep(0.0, .1, u) * pow(1.0 - u, 1.4) * step(0.0, age) * step(age, ${RES_LIFE.toFixed(2)});
          erode = .22 + u * .7; flowK = clamp(length(vel) * .2, 0.0, 1.0) * (1.0 - u); aspect = 1.0 + length(vel) * .35 * (1.0 - u); lit = .35;
        } else {
          // massa madre: fumo scuro che esce dal portale e si apre a ventaglio verso la sala
          float u = clamp((uMassT - aB.x) / 3.8, 0.0, 1.0), e = 1.0 - pow(1.0 - u, 2.2);
          p = vec3(uPortal.x + aTarget.x * (1.0 + 2.4 * e), uPortal.y + aTarget.y * (1.0 + 1.4 * e) + .7 * e * aB.y, uPortal.z + .15 + (4.0 + 12.0 * aB.z) * e);
          p += turb(p * .7 + vec3(phase), uTime * 1.6) * (.4 + 1.2 * e);
          vel = vec3(0.0, 0.0, (4.0 + 12.0 * aB.z) * (1.0 - u) * 1.0); flowK = 1.0 - u;
          scale = aA.x * (1.0 + 1.9 * e); alpha = aA.y * sin(3.14159 * u) * step(0.0, uMassT) * .85; erode = .18 + .6 * u; lit = .2;
          behind = smoothstep(uPortal.z + .1, uPortal.z - .4, p.z);
        }
        // contenimento nella sala: le particelle scivolano lungo pareti, pavimento e soffitto
        p.x = clamp(p.x, -${(HALL.x).toFixed(2)}, ${(HALL.x).toFixed(2)}); p.y = clamp(p.y, ${HALL.y0}, ${ceil.toFixed(2)}); p.z = clamp(p.z, ${HALL.zFar}, ${HALL.zNear.toFixed(2)});
        float hb = clamp((aTarget.y + 1.05) / 2.1, 0.0, 1.0);
        float core = kind < .5 ? (1.0 - smoothstep(.0, .62, abs(aTarget.x))) * (1.0 - smoothstep(.12, .62, abs(hb - .5))) : (kind < 1.5 ? .35 : 0.0);
        float rt = fract(phase * .159 + aB.z * .77 + .37);
        float tid = kind > 1.5 ? 2.0 : (kind > .5 ? (rt < .5 ? 0.0 : 3.0)
          : (core > .35 ? (rt < .4 ? 0.0 : (rt < .75 ? 3.0 : 1.0)) : (rt < .3 ? 2.0 : (rt < .55 ? 4.0 : (rt < .85 ? 5.0 : 1.0)))));   // stesse tessere del mostro del tunnel
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        float depth = -mvPosition.z;
        alpha *= smoothstep(.5, 1.9, depth) * uDens * (uDens < .99 ? smoothstep(.0, .3, p.y) : 1.0);                  // uDens: la grafica a tessere e' molto piu' densa del vecchio fumo (1 con il fumo di riserva)
        scale = min(scale, depth * .3);                              // overdraw: mai un quad enorme davanti alla camera
        vec2 fv = (modelViewMatrix * vec4(vel, 0.0)).xy; float fl = length(fv);
        vec2 dir = fl > .05 ? fv / fl : vec2(0.0, -1.0);
        float spin = (phase - 3.14159) * .16 + uTime * (.09 + .05 * sin(phase));
        float ang = mix(spin, atan(dir.y, dir.x), clamp(flowK * 1.5 * clamp(fl * .8, 0.0, 1.0), 0.0, 1.0));
        ang = mix(ang, 1.5708 + .45 * sin(phase * 3.0 + uTime * .3), spinUp * .6);   // volute verticali
        float cs = cos(ang), sn = sin(ang);
        vec2 quad = position.xy * vec2(aspect * (1.0 + spread * .8), 1.0 + spread * .4) * scale;
        mvPosition.xy += mat2(cs, -sn, sn, cs) * quad;
        gl_Position = projectionMatrix * mvPosition;
        vUv = uv; vAlpha = alpha; vErode = clamp(erode, 0.0, 1.0); vSeed = fract(phase * .159 + aB.w * .173); vBehind = behind; vec2 off = mat2(cs, -sn, sn, cs) * quad; vWorld = p + vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * off.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * off.y;
        // colore: fumo scuro con la tinta della creatura; solo chi e' uscito prende luce (dal portale, calda dai lampioni)
        float pd = length(p - uPortal.xyz), front = smoothstep(-1.0, 3.0, p.z - uPortal.z) * (1.0 - behind);
        vec3 base = L0.rgb * (.5 + .8 * lit) * (.8 + .4 * fract(phase * 7.3));
        vCol = base + mix(vec3(.24, .12, .4), L0.rgb * 3.0, .5) * exp(-pd / 8.0) * uGlow * (.25 + .75 * front) * .5 * (.35 + lit) * .6;
        ${ceil > HALL.y1 ? '{ float up = smoothstep(2.6, 7.0, p.y); vCol = mix(vCol, vec3(.14, .145, .19), up); vAlpha = min(1.0, vAlpha * (1.0 + 1.4 * up)); }' : ''}   // senza tetto: contro il cielo (piu' chiaro del nero della sala) restano dello stesso grigio
        vPal = vCol; vEm0 = L1.rgb; vEm1 = L2.rgb; vTm = L4.xy; vTint = .88 + .24 * fract(phase * 3.7); vLod = lod; vVn = vein; vEmb = emb; vCore = core; vTile = tid;
        ${ceil > HALL.y1 ? '{ float cool = 1.0 - smoothstep(2.6, 5.0, p.y); vEmb *= cool; vVn *= cool; vCore *= cool; }' : ''}   // salendo si spengono braci e venature
        vB = vec3((vWorld.x - cc.x) / sxw, (vWorld.y - cc.y) / syw + 1.05 / max(L3.y, .2), (vWorld.z - cc.z) / sxw);   // posizione nel corpo: le vene seguono la figura anche quando si muove
        if (cull > .5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        #include <fog_vertex>
        ${ceil > HALL.y1 ? '#ifdef USE_FOG\n vFogDepth = min(vFogDepth, 16.0);\n #endif' : ''}   // senza tetto: salendo restano del colore che hanno in sala, la nebbia non li spegne
      }`,
    fragmentShader: `uniform sampler2D uMap, uNoise; uniform float uTime; uniform vec4 uPortal; uniform vec2 uAx;
      varying vec2 vUv; varying float vAlpha, vErode, vSeed, vBehind; varying vec3 vWorld, vCol;
      #include <fog_pars_fragment>
      void main() {
        vec4 n = texture2D(uNoise, vUv * .7 + vec2(vSeed * 7.1, vSeed * 3.3) + vec2(uTime * .03, -uTime * .045));
        vec2 w = (n.gb - .5) * (.30 + .35 * vErode);
        float m = texture2D(uMap, vUv + w).a, c = n.r;
        float a = m * smoothstep(vErode - .28, vErode + .22, c * .8 + m * .45);
        if (vBehind > .002) {   // dentro il portale si vede solo attraverso il disco: raggio dalla camera -> piano del portale
          vec3 rd = vWorld - cameraPosition; float t = (uPortal.z - cameraPosition.z) / min(rd.z, -.001);
          vec2 hp = (cameraPosition + rd * t).xy - uPortal.xy; vec2 q = hp / max(uAx, vec2(.02));
          a *= mix(1.0, 1.0 - smoothstep(.78, .98, length(q)), vBehind);
        }
        if (a * vAlpha < .003) discard;
        gl_FragColor = vec4(vCol * mix(.5, 1.18, c), a * vAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const smoke = new THREE.Mesh(geometry, smokeMat); smoke.name = 'creature-di-fumo-portale'; smoke.frustumCulled = false; smoke.renderOrder = 6; group.add(smoke);

  // ---- occhi: istanze separate, prima del fumo; seguono testa e turbolenza ----
  const eA = [], eB = [];
  for (const c of C) { const sd = rnd(); for (const side of [-1, 1]) { eA.push(c.i); eB.push(side, sd, c.tier, 0); } }
  const eyeGeo = new THREE.InstancedBufferGeometry(); eyeGeo.index = plane.index; eyeGeo.setAttribute('position', plane.attributes.position); eyeGeo.setAttribute('uv', plane.attributes.uv);
  eyeGeo.setAttribute('aCreature', new THREE.InstancedBufferAttribute(new Float32Array(eA), 1));
  eyeGeo.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(eB), 4)); eyeGeo.instanceCount = eA.length;
  const eyeMat = new THREE.ShaderMaterial({ uniforms: { uState: uniforms.uState, uNoise: uniforms.uNoise, uTime: uniforms.uTime, uPortal: uniforms.uPortal, uAx: uniforms.uAx, uSprite: uniforms.uSprite, uFog: { value: .04 }, uHideMon: { value: 0 } },
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, fog: false,
    vertexShader: `attribute float aCreature; attribute vec4 aB; uniform sampler2D uState; uniform float uTime, uSprite, uHideMon; uniform vec4 uPortal; uniform float uFog;
      varying vec2 vUv; varying float vAlpha, vSeed, vBehind, vSide; varying vec3 vWorld;
      ${TURB_GLSL}
      vec4 st(int k, int row) { return texelFetch(uState, ivec2(k, row), 0); }
      void main() {
        int row = int(aCreature + .5);
        vec4 S0 = st(0, row), S1 = st(1, row), S2 = st(2, row), S3 = st(3, row), E = st(4, row), F = st(5, row);
        float loose = S2.w, vis = S3.w, side = aB.x;
        vec3 head = mix(S1.xyz, S2.xyz, .12) + vec3(.08 * S1.w, .86 * S0.w, 0.0);
        float gust = .5 + .5 * sin(uTime * .31 + 2.0) * sin(uTime * .173 + 1.0);
        float fk = (aB.z > .5 ? 1.0 : 0.0) * uSprite * clamp(E.w * .62 + F.w * .38, 0.0, 1.0);   // fk: volto illustrato presente, gli occhi vanno nelle sue orbite
        vec3 t3 = turb(head * .9 + vec3(aB.y * 6.0), uTime * 2.4) * (.13 + .13 * gust + loose * 1.0 + E.y * .8) * (1.0 - .9 * fk);
        head += vec3(t3.x * .55, clamp(t3.y * .55, -.03, .08), t3.z * .55);
        head.x = clamp(head.x, -${HALL.x}, ${HALL.x}); head.y = clamp(head.y, ${HALL.y0}, ${ceil.toFixed(2)}); head.z = clamp(head.z, ${HALL.zFar}, ${HALL.zNear.toFixed(2)});
        vec4 mv = modelViewMatrix * vec4(head, 1.0); float depth = -mv.z;
        float fsz = 1.15 * (1.0 + depth * .03) * (.94 + .1 * S0.w);
        float sep = mix((.07 + .006 * aB.y + depth * .0042) * S1.w, .098 * fsz, fk), wd = mix((.14 + depth * .011) * (.9 + .2 * aB.y), .133 * fsz, fk);
        mv.x += side * sep * (1.0 + depth * .02 * (1.0 - fk));
        mv.xy += position.xy * vec2(wd * 1.05, wd * .95) * 1.6;
        gl_Position = projectionMatrix * mv;
        vUv = uv; vSeed = aB.y; vSide = side; vWorld = (modelMatrix * vec4(head, 1.0)).xyz;
        vBehind = smoothstep(uPortal.z + .12, uPortal.z - .35, head.z);
        float fog = exp(-pow(uFog * depth, 2.0)); fog = mix(1.0, fog, .55);
        vAlpha = E.x * vis * (1.0 - smoothstep(.22, .72, loose)) * (1.0 - smoothstep(.15, .9, E.y)) * fog * smoothstep(.5, 1.4, depth);
        if (uHideMon > .5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);   // con gli occhi a texture (sotto) quelli procedurali (sempre rossi) restano solo come riserva
      }`,
    fragmentShader: EYE_FRAG,
  });
  const eyes = new THREE.Mesh(eyeGeo, eyeMat); eyes.name = 'occhi-rossi-portale'; eyes.frustumCulled = false; eyes.renderOrder = 6.5; group.add(eyes);

  // ---- occhi a texture + fratture di tutte le creature: la stessa coppia di occhi del mostro del tunnel (un quad per creatura, istanziato), con la brace della creatura ----
  const mons0 = C;   // tutte le creature (anche i fumi che escono dal portale): ognuna con la brace della propria tavolozza
  const e2 = new THREE.InstancedBufferGeometry(); e2.index = plane.index; e2.setAttribute('position', plane.attributes.position); e2.setAttribute('uv', plane.attributes.uv);
  e2.setAttribute('aCreature', new THREE.InstancedBufferAttribute(new Float32Array(mons0.map((c) => c.i)), 1)); e2.instanceCount = mons0.length;
  const eye2U = { uState: uniforms.uState, uLook: uniforms.uLook, uNoise: uniforms.uNoise, uTime: uniforms.uTime, uPortal: uniforms.uPortal, uAx: uniforms.uAx, uSprite: uniforms.uSprite, uEye: { value: null }, uCrk: { value: null }, uFog: { value: .04 } };
  const eye2Mat = new THREE.ShaderMaterial({ uniforms: eye2U, transparent: true, depthWrite: false, depthTest: true, fog: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute float aCreature; uniform sampler2D uState, uLook; uniform float uTime, uSprite, uFog; uniform vec4 uPortal;
      varying vec2 vUv, vTm; varying float vAlpha, vTw, vRage, vDis, vMid, vBehind; varying vec3 vWorld, vEm0, vEm1;
      ${TURB_GLSL}
      void main() {
        int row = int(aCreature + .5);
        vec4 S0 = texelFetch(uState, ivec2(0, row), 0), S1 = texelFetch(uState, ivec2(1, row), 0), S2 = texelFetch(uState, ivec2(2, row), 0), S3 = texelFetch(uState, ivec2(3, row), 0), E = texelFetch(uState, ivec2(4, row), 0), F = texelFetch(uState, ivec2(5, row), 0);
        vec4 L1 = texelFetch(uLook, ivec2(1, row), 0), L2 = texelFetch(uLook, ivec2(2, row), 0), L3 = texelFetch(uLook, ivec2(3, row), 0), L4 = texelFetch(uLook, ivec2(4, row), 0);
        float loose = S2.w, vis = S3.w, tq = uTime * L4.x + L4.y;
        vec3 head = mix(S1.xyz, S2.xyz, .12) + vec3(.08 * S1.w * L3.x, 1.91 * S0.w * L3.y - 1.05 * S0.w, 0.0);   // testa: stessa proporzione del corpo
        float gust = .5 + .5 * sin(tq * .31 + 2.0) * sin(tq * .173 + 1.0);
        float fk = uSprite * clamp(E.w * .62 + F.w * .38, 0.0, 1.0);   // volto illustrato presente: gli occhi stanno nelle sue orbite
        vec3 t3 = turb(head * .9 + vec3(L4.y), tq * 2.4) * (.13 + .13 * gust + loose * 1.0 + E.y * .8) * (1.0 - .9 * fk);
        head += vec3(t3.x * .55, clamp(t3.y * .55, -.03, .08), t3.z * .55);
        head.x += sin(tq * L3.w + L4.y * 1.37 + 2.1) * L3.z * (.4 + .6 * (1.0 - smoothstep(.12, .34, loose)));   // stessa oscillazione del corpo
        head.x = clamp(head.x, -${HALL.x}, ${HALL.x}); head.y = clamp(head.y, ${HALL.y0}, ${ceil.toFixed(2)}); head.z = clamp(head.z, ${HALL.zFar}, ${HALL.zNear.toFixed(2)});
        vec4 mv = viewMatrix * vec4(head, 1.0); float depth = -mv.z;
        float fsz = 1.15 * (1.0 + depth * .03) * (.94 + .1 * S0.w);
        float sep = mix(.1 + depth * .007, .098 * fsz, fk) * (.94 + .1 * S0.w), W = sep * 8.4, H = W * .599;   // canvas 768x460, come nel tunnel
        mv.xy += position.xy * vec2(W, H) + vec2(0.0, .074 * H);
        gl_Position = projectionMatrix * mv;
        vUv = uv; vTw = W / 768.0; vWorld = head; vBehind = smoothstep(uPortal.z + .12, uPortal.z - .35, head.z);
        vEm0 = L1.rgb; vEm1 = L2.rgb; vMid = L2.w; vTm = L4.xy;
        float k = clamp((10.0 - distance(cameraPosition, head)) / 7.5, 0.0, 1.0); vRage = clamp(L4.z + (1.0 - L4.z) * k * k * (3.0 - 2.0 * k), 0.0, 1.0);   // si accende avvicinandosi, come nel tunnel
        vDis = E.y;
        float fog = mix(1.0, exp(-pow(uFog * depth, 2.0)), .55);
        vAlpha = min(1.0, E.x * .93) * vis * (1.0 - smoothstep(.22, .72, loose)) * fog * smoothstep(.5, 1.4, depth) * (1.0 + 1.1 * smoothstep(10.0, 32.0, depth));   // da lontano (dentro il portale) piu' luminosi: restano leggibili
      }`,
    fragmentShader: hallCrackFrag() });
  const eyes2 = new THREE.Mesh(e2, eye2Mat); eyes2.name = 'occhi-fratture-mostri'; eyes2.frustumCulled = false; eyes2.renderOrder = 6.5; eyes2.visible = false; group.add(eyes2);
  let eyes2Ok = false;
  if (fig) {
    eye2U.uFig = { value: fig.eyes.map((v) => new THREE.Vector4(v.x, v.y, v.z, v.w)) };
    eye2Mat.vertexShader = patchEyesVS(eye2Mat.vertexShader, NC); eye2Mat.fragmentShader = patchEyesFS(eye2Mat.fragmentShader);
    smokeMat.vertexShader = patchSmokeVS(smokeMat.vertexShader, NC); uniforms.uForm = eye2U.uForm = fig.form; uniforms.uSuckC = { value: new Float32Array(NC) }; uniforms.uCast = { value: Array.from({ length: 3 }, () => new THREE.Vector4(-1, 0, 0, 0)) }; uniforms.uMouthW = { value: new THREE.Vector3() }; uniforms.uGhost = { value: ghost }; /* < 1: figure piu' trasparenti, fantasmi (occhi invariati) */ uniforms.uMot = eye2U.uMot = { value: fig.mot.value.map((v) => new THREE.Vector3(v.x, v.y, v.z)) };
    if (vfxOn) {   // il fumo che esce dal portale, la nascita dal basso e il risucchio (hall-vfx.js)
      vfx = createHallVfx({ group, rows: NC, creatures: C.filter((c) => c.tier > 0), point: (c, n) => bodyPoint(fig, c, n), uniforms, portalR: PORTAL.r, low });
      lens = low || reduced ? null : createVortexLens({ group });
    }
    uniforms.uVfx = { value: vfx ? 1 : 0 }; uniforms.uBirth = { value: vfx ? vfx.birth : new Float32Array(NC).fill(1) }; uniforms.uFrontW = { value: vfx ? vfx.front : new THREE.Vector3() }; uniforms.uPull = { value: vfx ? vfx.pull : new Float32Array(NC) };
  }

  // ---- volto illustrato di fumo (luminosita' = trasparenza): billboard verticale sulla testa dei mostri. Il corpo resta fumo a particelle; gli occhi rossi restano nostri, animati ----
  const spriteU = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTex: { value: null }, uLook: { value: null } }]);
  const spriteVS = `attribute float aCreature; attribute vec4 aB; uniform sampler2D uState, uLook; uniform float uTime, uGlow; uniform vec4 uPortal;
    varying vec2 vUv; varying float vA, vSeed, vSp, vMat, vHm; varying vec3 vCol;
    #include <fog_pars_vertex>
    void main() {
      int row = int(aCreature + .5);
      vec4 S0 = texelFetch(uState, ivec2(0, row), 0), S1 = texelFetch(uState, ivec2(1, row), 0), S2 = texelFetch(uState, ivec2(2, row), 0), S3 = texelFetch(uState, ivec2(3, row), 0), E = texelFetch(uState, ivec2(4, row), 0), F = texelFetch(uState, ivec2(5, row), 0);
      float sy = S0.w, sx = S1.w, mat = F.w, spread = E.y, fs = clamp(E.w * .62 + mat * .38, 0.0, 1.0);
      vec4 L0 = texelFetch(uLook, ivec2(0, row), 0), L3 = texelFetch(uLook, ivec2(3, row), 0), L4 = texelFetch(uLook, ivec2(4, row), 0);
      vec3 c = mix(S1.xyz, S2.xyz, .12) + vec3(.08 * sx * L3.x, 1.91 * sy * L3.y - 1.05 * sy, 0.0);
      vec3 d = cameraPosition - c; vec3 right = normalize(vec3(d.z, 0.0, -d.x) + vec3(1e-4, 0.0, 0.0));
      float dist = length(d), fsz = 1.15 * (1.0 + dist * .03) * (.94 + .1 * sy);
      float breath = 1.0 + .014 * sin(uTime * .9 + aB.x * 9.0);
      vec3 wp = c + right * (position.x * fsz * breath) + vec3(0.0, (position.y * breath * 2.232 + .012) * fsz, 0.0);   // immagini alte 1:2,232: il volto (occhi al centro del quadro) resta dove stava
      vec4 mvPosition = modelViewMatrix * vec4(wp, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      vUv = uv; vSeed = fract(aB.x * .173); vSp = spread; vMat = mat; vHm = L4.w;
      vA = S3.w * fs * F.x * smoothstep(.5, 1.6, -mvPosition.z);
      float pd = length(c - uPortal.xyz); vCol = (L0.rgb * .52 + vec3(.075, .08, .095)) * 2.4 + vec3(.2, .1, .34) * exp(-pd / 9.0) * uGlow * .45 * .7;   // volti e corna piu' leggibili: fumo chiaro, appena tinto dalla tavolozza
      #include <fog_vertex>
    }`;
  const spriteFS = `uniform sampler2D uTex, uNoise; uniform float uTime; varying vec2 vUv; varying float vA, vSeed, vSp, vMat, vHm; varying vec3 vCol;
    #include <fog_pars_fragment>
    void main() {
      float top = smoothstep(.55, .92, vUv.y), ag = .045 + .035 * (1.0 - smoothstep(.55, 1.0, vMat)) + .04 * vSp + .02 * top;   // top: corna e fronte piu' sfocate e mosse dal fumo                        // il fumo scorre piu' forte mentre si forma e quando si scioglie
      vec2 n = texture2D(uNoise, vUv * 1.7 + vec2(vSeed * 7.0 + uTime * .05, -uTime * .08)).gb - .5;
      // atlante di tre volti con corna diverse (0 una centrale, 1 due lunghe, 2 una sola): vHm = forma scelta per la creatura (0 due, 1 centrale, 2 solo sinistra = la terza specchiata, 3 solo destra)
      float tile = vHm > .5 && vHm < 1.5 ? 0.0 : vHm > 1.5 ? 2.0 : 1.0, fu = vHm > 1.5 && vHm < 2.5 ? 1.0 - vUv.x : vUv.x;
      vec2 f1 = clamp(vec2(fu, vUv.y) + n * ag, .004, .996), f2 = clamp(vec2(fu, vUv.y) + n * ag * 1.6, .004, .996);
      float a = mix(texture2D(uTex, vec2((tile + f1.x) / 3.0, f1.y), 1.2).r, texture2D(uTex, vec2((tile + f2.x) / 3.0, f2.y), 3.0).r, .55 + .3 * top);
      float nz = texture2D(uNoise, vUv * 2.3 + vec2(vSeed * 5.0, -uTime * .1)).r;
      float ero = max(vSp, .6 * (1.0 - smoothstep(.0, 1.0, vMat))) * 1.35 + .1 * top;                           // formazione e dissolvenza: erosione a rumore
      a *= smoothstep(ero - .35, ero, nz * 1.1 + .02);
      a = clamp(a * 1.0, 0.0, 1.0) * vA * (1.0 - .15 * top) * .85;
      if (a < .004) discard;
      vec3 col = vCol * mix(1.8, 4.6, smoothstep(.1, .85, a / max(vA, .001)));                          // volute dense piu' chiare, bordi scuri
      gl_FragColor = vec4(col, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`;
  const sg = new THREE.InstancedBufferGeometry(); sg.index = plane.index; sg.setAttribute('position', plane.attributes.position); sg.setAttribute('uv', plane.attributes.uv);
  const monsters = C.filter((c) => c.tier > 0);
  sg.setAttribute('aCreature', new THREE.InstancedBufferAttribute(new Float32Array(monsters.map((c) => c.i)), 1));
  sg.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(monsters.flatMap((c) => [c.seed, 0, 0, 0])), 4)); sg.instanceCount = monsters.length;
  Object.assign(spriteU, { uLook: uniforms.uLook, uState: uniforms.uState, uNoise: uniforms.uNoise, uTime: uniforms.uTime, uPortal: uniforms.uPortal, uGlow: uniforms.uGlow });
  const spriteFace = new THREE.Mesh(sg, new THREE.ShaderMaterial({ uniforms: spriteU, transparent: true, depthWrite: false, depthTest: true, fog: true, vertexShader: spriteVS, fragmentShader: spriteFS }));
  spriteFace.frustumCulled = false; spriteFace.renderOrder = 6.3; spriteFace.visible = false; spriteFace.name = 'volto-di-fumo'; group.add(spriteFace);
  if (fig) {   // stesso oggetto dei volti (accensione, spegnimento e dissolvenze restano quelli), con figura intera e disegnato sotto il fumo
    sg.setAttribute('aTile', new THREE.InstancedBufferAttribute(new Float32Array(monsters.flatMap((c) => [fig.tile[c.i * 2], fig.tile[c.i * 2 + 1]])), 2));
    spriteFace.material.vertexShader = figureVS(NC, TURB_GLSL, `head.x = clamp(head.x, -${HALL.x}, ${HALL.x}); head.y = clamp(head.y, ${HALL.y0}, ${ceil.toFixed(2)}); head.z = clamp(head.z, ${HALL.zFar}, ${HALL.zNear.toFixed(2)});`);
    spriteFace.material.fragmentShader = figureFS; spriteFace.material.uniforms.uFig = eye2U.uFig; spriteFace.material.uniforms.uForm = fig.form; spriteFace.material.uniforms.uMot = uniforms.uMot; spriteFace.material.uniforms.uSuckC = uniforms.uSuckC; spriteFace.material.uniforms.uCast = uniforms.uCast; spriteFace.material.uniforms.uGhost = uniforms.uGhost; spriteFace.material.uniforms.uVfx = uniforms.uVfx; spriteFace.material.uniforms.uBirth = uniforms.uBirth; spriteFace.material.uniforms.uMouthW = uniforms.uMouthW; spriteFace.material.uniforms.uPull = uniforms.uPull; spriteFace.renderOrder = 5.9;
  }
  let spritesOk = false, spritesP = null;
  function loadSprites() {   // se l'immagine non carica (offline senza cache) resta il fumo a particelle con le corna procedurali
    return spritesP ??= new Promise((res) => {
      new THREE.TextureLoader().load(new URL(figures ? './portal-figures.webp' : './portal-faces.webp', import.meta.url).href, (t) => {
        t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
        spriteU.uTex.value = t; uniforms.uSprite.value = 1; spritesOk = true; res(true);
      }, undefined, () => res(false));
    });
  }

  // ======================= portale =======================
  let plasmaTex = null, plasmaObj = null;
  const portalU = { uPulse: { value: 0 }, uT: { value: 0 }, uOpen: { value: 0 }, uEnergy: { value: 0 }, uFlash: { value: 0 }, uPl: { value: null }, uPlOn: { value: 0 }, uNoise: { value: noise } };
  const portalMat = new THREE.ShaderMaterial({ uniforms: portalU, transparent: true, depthWrite: false, depthTest: true, fog: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vP; uniform float uT, uOpen, uEnergy, uFlash, uPlOn, uPulse; uniform sampler2D uPl, uNoise;
      const float R = ${PORTAL.r.toFixed(2)};
      float nz(vec2 p) { return texture2D(uNoise, p * .125).r; }
      float fbm(vec2 p) { return nz(p) * .5 + nz(p * 2.07 + 3.7) * .3 + nz(p * 4.3 + 9.1) * .2; }
      void main() {
        float o = uOpen; if (o < .002) discard;
        float rnd = smoothstep(.0, .96, o), tall = smoothstep(.0, .55, o);
        // strappo verticale che si apre a cerchio: l'ellisse si allarga in larghezza
        vec2 ax = vec2(mix(.07, 1.0, pow(rnd, .9)), mix(.07, 1.0, pow(rnd, .9))) * R;   // si apre gia' frontale: un punto che cresce in cerchio, mai un profilo
        ax *= 1.0 + .075 * uPulse;   // il battito che precede e accompagna le nascite
        vec2 n = vP / ax; float dn = length(n), a = atan(n.y, n.x);
        float lt = uT * .55;
        vec2 ca = vec2(cos(a), sin(a));
        vec2 cj = mix(vec2(abs(ca.x), ca.y), ca, smoothstep(.4, .92, rnd));   // fessura: bordo speculare, simmetrico e dritto; poi sempre piu' organico
        float jag = fbm(cj * 1.5 + vec2(lt, lt * .6)) * .62 + fbm(cj * 3.4 + vec2(4.0 - lt * 1.7, lt)) * .3 + (nz(cj * 5.0 + 2.0) - .5) * .25;
        float amp = (mix(.62, .3, rnd) + .12 * uEnergy) * mix(.3, 1.0, smoothstep(.0, .6, rnd));
        float edgeN = 1.0 + (jag - .55) * amp * 1.5;
        float inside = 1.0 - smoothstep(edgeN - .05, edgeN + .012, dn);
        float rel = dn / max(edgeN, .05);
        // interno: controluce di foschia viola/rosso, spirali di fumo che scendono verso il centro; le creature stanno davanti a questo fondo
        vec2 w2 = vec2(fbm(vP * .8 + vec2(lt * .4, 0.0)), fbm(vP * .8 + 5.0 - vec2(0.0, lt * .5))) - .5;
        float ph = a + log(max(rel, .04)) * 1.7 - lt * .8; float sp = fbm(vec2(cos(ph), sin(ph)) * 1.3 + vec2(rel * 2.2 + w2.x * 1.6 - lt * .35, 0.0));
        float deep = 1.0 - smoothstep(.0, 1.0, rel);
        vec3 voidCol = vec3(.04, .01, .07) + vec3(.4, .08, .4) * deep * (.45 + .9 * sp) + vec3(.34, .05, .09) * smoothstep(.25, .95, rel) * (.5 + .7 * w2.y);
        voidCol += vec3(.4, .2, .6) * pow(max(0.0, sp - .55), 2.0) * 1.6 * deep;
        voidCol *= .72 + .5 * uEnergy;
        // bordo: luce sottile e forte, brace nei punti dove il rumore sale
        float dEdge = (dn - edgeN) * min(ax.x, ax.y);
        float rim = exp(-pow(dEdge / .032, 2.0)), rim2 = exp(-pow(dEdge / .17, 2.0));
        float hotspot = smoothstep(.5, .9, fbm(ca * 2.0 + vec2(11.0 - lt * 2.0, 0.0)));
        vec3 rimCol = mix(vec3(.42, .38, .85), vec3(1.0, .26, .14), hotspot * .85) * rim * (.95 + .8 * uEnergy) + vec3(.22, .1, .5) * rim2 * (.3 + .4 * uEnergy);
        // anello di energia (shader chronos a bassa risoluzione), piegato sul bordo organico e virato su viola/ruggine
        vec3 pl = vec3(0.0); float plA = 0.0;
        if (uPlOn > .5) {
          vec2 pu = n / max(edgeN, .3) * .857; vec2 tuv = pu * .5 + .5;
          if (tuv.x > .01 && tuv.x < .99 && tuv.y > .01 && tuv.y < .99) {
            float win = (1.0 - smoothstep(1.0, 1.16, rel)) * smoothstep(.55, .98, rel + .1);
            vec3 t = texture2D(uPl, tuv).rgb; float l = dot(t, vec3(.3, .55, .15));
            pl = mix(t, vec3(l), .5) * vec3(.82, .55, 1.0) * win * 1.35; plA = clamp(max(max(pl.r, pl.g), pl.b) * 1.8, 0.0, 1.0);
          }
        }
        // filamenti di energia fuori dal bordo (venature radiali che pulsano) e alone
        float outd = max(dn - edgeN, 0.0);
        float ridge = abs(fbm(ca * 2.2 + vec2(outd * 2.2 - lt * 1.4, lt * .4)) - .5), ridge2 = abs(fbm(ca * 4.6 + vec2(outd * 4.5 - lt * 2.2, 7.0 - lt * .3)) - .5);
        float fil = max(1.0 - smoothstep(.0, .055, ridge), (1.0 - smoothstep(.0, .035, ridge2)) * .8);
        float reach = (.55 + .45 * uEnergy) * (.35 + .65 * rnd);
        float fade = exp(-outd * 2.1 / max(reach, .1)) * step(1.0, dn) * smoothstep(.0, .2, o);
        float wave = .5 + .5 * sin(outd * 7.0 - uT * 3.0 + fbm(vP * 1.3) * 6.0);
        vec3 filCol = vec3(.48, .3, .9) * fil * fade * (.45 + 1.2 * wave * wave) * (.7 + .8 * uEnergy);
        float halo = exp(-outd * 1.6) * step(1.0, dn) * (.07 + .09 * uEnergy) * smoothstep(.0, .3, o);
        vec3 col = voidCol * inside + rimCol + filCol + pl + vec3(.2, .09, .36) * halo + uFlash * vec3(.8, .75, 1.0) * (rim + rim2 * .5) * 1.2;
        // il colpo: un anello che si stacca dal bordo e si allarga
        float shock = exp(-pow((outd - (1.0 - uPulse) * 1.3) / .07, 2.0)) * step(1.0, dn) * uPulse * step(.002, uPulse);
        col += vec3(.5, .32, .95) * shock * 1.1;
        float alpha = clamp(inside + rim * .6 + fil * fade * .5 + halo + plA + shock * .5, 0.0, 1.0);
        if (alpha < .004) discard;
        col = clamp(col, 0.0, 2.4);
        gl_FragColor = vec4(col * min(1.0, alpha * 1.05) / max(alpha, .001) * alpha, alpha);
      }`,
  });
  const portal = new THREE.Mesh(new THREE.PlaneGeometry(REACH * 2, REACH * 2), portalMat);
  portal.position.set(PORTAL.x, PORTAL.y, PORTAL.z); portal.frustumCulled = false; portal.renderOrder = 2; portal.name = 'portale-della-sala'; group.add(portal);

  // bagliori sulle superfici attorno: pavimento, soffitto e pareti, un solo mesh additivo
  const spillGeo = new THREE.BufferGeometry(), sp = [], si = [];
  const quad = (a, b, c, d) => { const o = sp.length / 3; sp.push(...a, ...b, ...c, ...d); si.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const zA = PORTAL.z + 15, zB = Math.max(PORTAL.z - 5, -90.1), W = HALL.x + .45;   // il bagliore non esce dalla parete di fondo (-90.35)
  quad([-W, .045, zA], [W, .045, zA], [W, .045, zB], [-W, .045, zB]);                       // pavimento
  quad([-W, 5.93, zB], [W, 5.93, zB], [W, 5.93, zA], [-W, 5.93, zA]);                       // soffitto
  quad([-W - .0, .05, zB], [-W, .05, zA], [-W, 5.9, zA], [-W, 5.9, zB]);                    // pareti
  quad([W, .05, zA], [W, .05, zB], [W, 5.9, zB], [W, 5.9, zA]);
  spillGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); spillGeo.setIndex(si);
  const spillMat = new THREE.ShaderMaterial({ uniforms: { uT: portalU.uT, uNoise: uniforms.uNoise, uAmt: { value: 0 }, uC: { value: new THREE.Vector3(PORTAL.x, PORTAL.y, PORTAL.z) } },
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vW; uniform float uT, uAmt; uniform vec3 uC; uniform sampler2D uNoise;
      void main() {
        vec3 d = vW - uC; float dist = length(d * vec3(1.0, 1.0, .75));
        float k = exp(-dist / 3.6) * .9 + exp(-dist / 9.0) * .35;
        float v = texture2D(uNoise, vW.xz * .09 + vW.y * .05 + vec2(uT * .02, -uT * .03)).r;
        float a = uAmt * k * (.55 + .7 * v) * smoothstep(-.4, 1.2, vW.z - (uC.z - 5.0)) * .5;
        if (a < .003) discard;
        gl_FragColor = vec4(vec3(.5, .27, .85) * a, a);
      }` });
  const spill = new THREE.Mesh(spillGeo, spillMat); spill.frustumCulled = false; spill.renderOrder = 1; spill.name = 'bagliore-portale'; group.add(spill);

  // ======================= nebbia alta, gia' presente =======================
  const FOG = low ? 36 : 64, fA = [], fB = [];
  for (let i = 0; i < FOG; i++) {
    const z = lerp(Z_END - 2.5, -88, Math.pow(rnd(), .85));
    fA.push(lerp(-5.2, 5.2, rnd()), lerp(.45, 3.4, rnd()), z); fB.push(lerp(2.4, 4.4, rnd()), lerp(.09, .19, rnd()), rnd() * TAU, lerp(.3, 1, rnd()));
  }
  const fogGeo = new THREE.InstancedBufferGeometry(); fogGeo.index = plane.index; fogGeo.setAttribute('position', plane.attributes.position); fogGeo.setAttribute('uv', plane.attributes.uv);
  fogGeo.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(fA), 3)); fogGeo.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(fB), 4)); fogGeo.instanceCount = FOG;
  const fogU = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uMap: { value: mist }, uTime: { value: 0 }, uGlow: { value: 0 }, uSurge: { value: 0 }, uPortal: uniforms.uPortal, uFade: { value: 0 } }]);
  fogU.uMap.value = mist; fogU.uPortal = uniforms.uPortal;
  const fogMat = new THREE.ShaderMaterial({ uniforms: fogU, transparent: true, depthWrite: false, depthTest: true, fog: true,
    vertexShader: `attribute vec3 aPos; attribute vec4 aS; uniform float uTime, uGlow, uSurge, uFade; uniform vec4 uPortal; varying vec2 vUv; varying float vAlpha; varying vec3 vCol;
      #include <fog_pars_vertex>
      ${TURB_GLSL}
      void main() {
        vec3 p = aPos + turb(aPos * .45 + vec3(aS.z), uTime * .9) * (1.5 + 1.2 * uSurge);
        float tow = smoothstep(26.0, 0.0, distance(p.xz, uPortal.xz));
        p.z += uSurge * 5.0 * tow * aS.w; p.x += sin(uTime * .21 + aS.z) * .4;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0); float depth = -mvPosition.z;
        vec2 q = position.xy * aS.x * (1.0 + .12 * sin(uTime * .17 + aS.z * 3.0)); float ca = cos(aS.z + uTime * .02), sa = sin(aS.z + uTime * .02);
        mvPosition.xy += mat2(ca, -sa, sa, ca) * q;
        gl_Position = projectionMatrix * mvPosition; vUv = uv;
        float pd = distance(p, uPortal.xyz);
        vAlpha = aS.y * smoothstep(1.3, 4.0, depth) * (1.0 + .5 * uSurge) * uFade;
        vCol = vec3(.2, .22, .26) * .55 + vec3(.46, .26, .72) * exp(-pd / 12.0) * uGlow * 1.05;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D uMap; varying vec2 vUv; varying float vAlpha; varying vec3 vCol;
      #include <fog_pars_fragment>
      void main() { float a = texture2D(uMap, vUv).a * vAlpha; if (a < .002) discard; gl_FragColor = vec4(vCol, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }` });
  const tallFog = new THREE.Mesh(fogGeo, fogMat); tallFog.frustumCulled = false; tallFog.renderOrder = 7; tallFog.name = 'nebbia-alta-sala'; group.add(tallFog);

  // ======================= regia =======================
  const cam = new THREE.Vector3(), tmpT = { x: 0, y: 0, z: 0 }, P3 = [0, 0, 0];
  // Catmull-Rom su punti [x,y,z,rel]: rel=1 -> x e z sono offset dalla posizione attuale del giocatore
  const resolve = (pt, out) => { out[0] = pt[3] ? cam.x + pt[0] : pt[0]; out[1] = pt[1]; out[2] = pt[3] ? cam.z + pt[2] : pt[2]; return out; };
  const A0 = [0, 0, 0], A1 = [0, 0, 0], A2 = [0, 0, 0], A3 = [0, 0, 0];
  function evalPath(path, tau, out) {
    const pts = path.pts, keys = path.keys, n = pts.length; tau = clamp(tau, 0, 1);
    let k = 0; while (k < n - 2 && tau > keys[k + 1]) k++;
    const s = clamp((tau - keys[k]) / Math.max(1e-4, keys[k + 1] - keys[k]), 0, 1), e = s * s * (3 - 2 * s), m = lerp(s, e, .45);   // la velocita' cambia tra un punto e l'altro, ma non si azzera
    resolve(pts[Math.max(0, k - 1)], A0); resolve(pts[k], A1); resolve(pts[k + 1], A2); resolve(pts[Math.min(n - 1, k + 2)], A3);
    const m2 = m * m, m3 = m2 * m;
    for (let i = 0; i < 3; i++) out[i] = .5 * ((2 * A1[i]) + (-A0[i] + A2[i]) * m + (2 * A0[i] - 5 * A1[i] + 4 * A2[i] - A3[i]) * m2 + (-A0[i] + 3 * A1[i] - 3 * A2[i] + A3[i]) * m3);
    return out;
  }
  // posti finali dei mostri: aperti a ventaglio visti da chi guarda (angoli distanti quanto serve perche' due figure vicine non si coprano: quella dietro deve vedersi)
  let _spots = null;
  function spotOf(slot) {
    if (!_spots) {
      const n = Math.max(1, C.nMon), hash = (i) => { const v = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); };
      _spots = Array.from({ length: n }, (_, i) => ({ i, dist: 10.5 + (i % 3) * 3.8 + hash(i) * 1.4, ang: lerp(-.25, .25, (i + .5) / n) }));
      for (let it = 0; it < 40; it++) {
        const o = _spots.slice().sort((a, b) => a.ang - b.ang);
        for (let j = 0; j + 1 < o.length; j++) {
          const a = o[j], b = o[j + 1], need = 1.3 / a.dist + 1.3 / b.dist, gap = b.ang - a.ang;   // mezza larghezza ~1.3 m a testa (corna comprese)
          if (gap < need) { const d = (need - gap) / 2; a.ang -= d; b.ang += d; }
        }
        for (const q of _spots) q.ang = clamp(q.ang, -.27, .27);   // ang = scostamento laterale / distanza: entro il campo visivo verticale del telefono (meta' ~.31), cosi' i mostri ai lati non escono dallo schermo né finiscono dietro colonne
      }
      for (const q of _spots) { q.x = cam.x + q.ang * q.dist; q.z = cam.z - q.dist; }
    }
    return _spots[slot % _spots.length];
  }
  function makePath(c) {
    const H = c.home, s = c.side, r = rnd, ZP = PORTAL.z;
    const E = [uniforms.uPortal.value.x + (H[0] - uniforms.uPortal.value.x) * .5, lerp(H[1], PORTAL.y, .3), ZP + .2, 0];
    const pts = [[H[0], H[1], H[2], 0], E, [E[0] + (E[0] - uniforms.uPortal.value.x) * .2 + s * .3, E[1], ZP + 2.4 + r(), 0]];
    let T = 6.5, hold = -1;
    const add = (x, y, z, rel = 0) => pts.push([x, y, z, rel]);
    // le creature restano lontane dal giocatore: scattano, sembrano venire avanti e si dissolvono prima di arrivargli vicino
    const PX = uniforms.uPortal.value.x, ZN = cam.z - 12, SP = c.tier > 0 ? spotOf(c.slot) : null, SX = SP ? SP.x : 0, SZ = SP ? SP.z : 0;   // posto finale: x su tutta la larghezza, tre file in profondita'                 // ZN: limite piu' vicino che raggiungono (11 m davanti a chi guarda)
    switch (c.kind) {
      case 'burst': { const sx = s * (1.5 + r() * 3.5); add(PX + sx, 1 + r() * 3.4, ZP + 4 + r() * 3.5); add(PX + sx * 1.5 + s * r(), 2 + r() * 2.6, ZP + 8 + r() * 4); add(PX - s * (1 + r() * 2.5), 2.5 + r() * 2.4, ZP + 11 + r() * 4); T = 2.6 + r() * 1.4; break; }
      case 'dart': {   // scatti rapidi e irregolari: basso, alto o di lato, senza tornare indietro
        const lane = r(), y0 = lane < .33 ? .9 + r() * .5 : lane < .66 ? 3.6 + r() * 1.4 : 1.8 + r() * 1.8, wide = 2.2 + r() * 3.2;
        let z = ZP + 3 + r() * 3, x = PX + s * (.6 + r() * 1.6);
        for (let k = 0; k < 4; k++) { z += 3.2 + r() * 4.2; x = PX + s * wide * (k % 2 ? -.6 : 1) * (.5 + r() * .6); add(x, clamp(y0 + (r() - .5) * 1.6, .8, 5.2), Math.min(z, ZN)); }
        add(SX, 1.5, SZ);
        T = 3.6 + r() * 1.4; break; }
      case 'approach': {   // sembra puntare dritto verso chi guarda, ma svanisce prima
        const stop = SZ, x0 = SX;
        add(PX + (x0 - PX) * .3 + s * 1.2, 1.5 + r() * 1.5, lerp(ZP, stop, .35)); add(x0 + s * .8 * (r() - .5), 1.5 + r() * .8, lerp(ZP, stop, .72)); add(x0, 1.6 + r() * .5, stop);
        T = 3.6 + r() * 1.2; break; }
      case 'watcher': add(SX, 1.55, lerp(ZP, ZN - 2, .5)); add(SX, 1.55, ZN - 2.5); add(SX, 1.55, ZN - 2); T = 5.2; hold = 3; break;
      default: add(PX, 2, ZP + 8);
    }
    if (c.tier > 0) pts[pts.length - 1][1] = 1.12 * c.sy;                   // a fine corsa la figura sta in piedi sul pavimento, come quella del tunnel
    // tempi: lunghezza dei tratti, resa irregolare (alternanza di lenti e veloci), pausa dove serve
    const n = pts.length, w = [0]; let tot = 0;
    for (let i = 1; i < n; i++) { resolve(pts[i - 1], A0); resolve(pts[i], A1); const len = Math.hypot(A1[0] - A0[0], A1[1] - A0[1], A1[2] - A0[2]) + .2; tot += len * lerp(.6, 1.5, r()) * (hold === i ? 3.2 : 1); w.push(tot); }
    const keys = w.map((x) => x / tot);
    return { pts, keys, T };
  }
  let camera0 = { position: new THREE.Vector3(0.1, 1.62, Z_END - 1) };

  // residui sospesi
  let resSlot = 0, resAcc = 0, tInv = -1, lastEmit = 0, spawnT = 0;
  const writeRes = (pos, vel, now) => {
    const j = resSlot++ % NR, o = (NC + j) * 6 * 4;
    state[o] = pos[0]; state[o + 1] = pos[1]; state[o + 2] = pos[2]; state[o + 3] = now;
    state[o + 4] = vel[0]; state[o + 5] = vel[1]; state[o + 6] = vel[2]; state[o + 7] = 0;
  };
  const gateOf = (c, t) => { const g = Math.sin(t * .41 + c.seed) + .8 * Math.sin(t * .173 + c.seed * 1.9) + .6 * Math.sin(t * .097 + c.seed * .7); return smooth(g, -1.15, -.45); };

  const lampsExt = (open, energy, t) => {
    const L = lights?.lamps; if (!L || L.length < 3) return;
    const tell = smooth(t, TIMELINE.tell - .2, TIMELINE.tell + .3) * (1 - smooth(t, TIMELINE.invade, TIMELINE.invade + .15));
    for (let i = 0; i < 3; i++) {
      const lamp = L[i]; if (!lamp) continue; lamp.mode = 'ext';
      const present = smooth(t, .3 + i * .55, 1.2 + i * .55);
      let k = .3 + .24 * open + .16 * energy;
      k *= 1 + .35 * Math.sin(t * (2.1 + i * .6) + i * 1.7) * energy;
      if (Math.random() < .04 * (.3 + energy + (A.invading ? 1.4 : 0))) k *= .1 + Math.random() * .3;     // il filamento cede a tratti
      if (A.invading && t < TIMELINE.invade + 4) k *= 1.0 + .7 * Math.max(0, Math.sin(t * 17 + i * 2.1));
      k *= 1 - .88 * tell; k *= 1 - .9 * A.dim;                                                                                // un istante prima dell'invasione i lampioni si spengono quasi
      lamp.ext = clamp(k * present, 0, 1.25);
    }
    if (L[3]) { L[3].mode = 'ext'; L[3].ext = clamp(open * (.35 + .55 * energy) * (A.phase === 'closing' ? .6 : 1), 0, 1); }
  };

  let sndRumble = null, portalLamp = null; const movers = [];
  function ensureAudio() {
    if (sndRumble || !audio?.portalHall) return; sndRumble = audio.portalHall([PORTAL.x + offX, PORTAL.y, PORTAL.z]);
    if (audio.smokeBreath) for (const c of [watcher, C.find((q) => q.kind === 'approach'), C.find((q) => q.kind === 'dart')]) { const b = c && audio.smokeBreath([c.pos[0], 1.5, c.pos[2]]); if (b) { b.drive(0, 0, .1); movers.push({ c, b }); } }
  }

  // posizione di una creatura al tempo tt: a casa (con respiro) oppure lungo il suo percorso. Nessuna allocazione.
  function placeC(c, tt, out, t) {
    if (c.suck && tt >= c.suck.t0) {   // risucchio: prima (le figure grandi) si piegano verso la bocca e resistono tremando, poi vengono strappate via lungo una curva che accelera
      const s = c.suck, kk = clamp((tt - s.t0) / s.T, 0, 1), rho = s.rho || 0, k = rho > 0 ? clamp((kk - rho) / (1 - rho), 0, 1) : kk, e = Math.pow(k, s.keep ? 1.25 : 1.7), w = 1 - e;
      if (fig && s.keep) {   // figure di fumo: restano dove sono (appena tirate verso la bocca); a partire sono le particelle, una per volta (hall-figures.js)
        const lean = .35 * smooth(kk, 0, .5), trem = .025 * Math.sin(Math.PI * kk);
        out[0] = s.from[0] + s.dir[0] * lean + Math.sin(tt * 23 + c.seed * 9) * trem; out[1] = s.from[1] + s.dir[1] * lean * .5; out[2] = s.from[2] + s.dir[2] * lean + Math.sin(tt * 19 + c.seed * 3) * trem;
        return out;
      }
      const sw = Math.sin(e * Math.PI) * s.swirl, ca = Math.cos(e * 5.2 * c.side + c.seed), sa = Math.sin(e * 5.2 * c.side + c.seed);
      out[0] = w * w * s.from[0] + 2 * w * e * s.ctrl[0] + e * e * s.to[0] + sw * ca;
      out[1] = w * w * s.from[1] + 2 * w * e * s.ctrl[1] + e * e * s.to[1] + sw * sa * .7;
      out[2] = w * w * s.from[2] + 2 * w * e * s.ctrl[2] + e * e * s.to[2];
      if (rho > 0) {   // resistenza: si inclina verso la bocca (poi lo strappo la porta via) e trema sempre di piu'
        const lean = s.lean * smooth(kk / rho, 0, 1) * (1 - e), trem = s.shake * smooth(kk / rho, 0, 1) * (kk < rho ? 1 : 1 - k);
        out[0] += s.dir[0] * lean + Math.sin(tt * 47 + c.seed * 9) * .06 * trem; out[1] += s.dir[1] * lean * .5 + Math.sin(tt * 39 + c.seed * 5) * .05 * trem; out[2] += s.dir[2] * lean + Math.sin(tt * 43 + c.seed * 3) * .06 * trem;
      }
      return out;
    }
    if (vfx && c.path && c.tier > 0) return evalPath(c.path, 1, out);   // nascono al loro posto: dal portale esce il fumo, non la figura
    if (!c.path || tt - c.delay < 0) {
      turbulence(c.home[0], c.home[1], c.home[2], tt * 1.1 + c.seed, tmpT);
      out[0] = c.home[0] + tmpT.x * .5; out[1] = c.home[1] + tmpT.y * .4 + .05 * Math.sin(tt * .8 + c.seed); out[2] = c.home[2] + tmpT.z * .8;
      if (!c.path && t > TIMELINE.tell - 1.2) out[2] += .55 * smooth(t, TIMELINE.tell - 1.2, TIMELINE.tell + .8);   // si sporgono verso il bordo un istante prima
      return out;
    }
    const x = clamp((tt - c.delay) / c.T, 0, 1); return evalPath(c.path, 1 - Math.pow(1 - x, 1.5), out);   // parte a razzo, poi rallenta e si scioglie
  }
  const born_ = (c, t) => c.path ? clamp((t - c.delay + .25) / (c.T + 2.3), 0, 1) : 0;
  const poolScratch = new Array(C.length), resPos = [0, 0, 0], resVel = [0, 0, 0];
  function updateCreatures(dt, t) {
    const invading = tInv >= 0, ti = invading ? t - tInv : -1;
    bornAct = 0; let aimSum = 0, aimW = 0;
    for (const c of C) {
      const stretch = c.tier > 0 ? clamp(1 + c.speed * .05, 1, 1.9) : clamp(1 + c.speed * .06, 1, 2.1), o = c.i * 24;
      placeC(c, t, c.pos, t); const lean = c.lean || 0; c.pos[2] += lean; c.pos[1] += lean * .2;   // chi attacca si sporge verso il giocatore
      for (let k = 0; k < 3; k++) { placeC(c, t - HIST[k] * stretch, P3, t); P3[2] += lean; P3[1] += lean * .2; const q = o + (k + 1) * 4; state[q] = P3[0]; state[q + 1] = P3[1]; state[q + 2] = P3[2]; }
      c.speed += (Math.hypot(c.pos[0] - c.prev[0], c.pos[1] - c.prev[1], c.pos[2] - c.prev[2]) / Math.max(dt, 1e-3) - c.speed) * Math.min(1, dt / .15);
      // il giocatore non viene mai attraversato: distanza minima in orizzontale
      const dx = c.pos[0] - cam.x, dz = c.pos[2] - cam.z, dh = Math.hypot(dx, dz);
      if (dh < 1.35 && Math.abs(c.pos[1] - cam.y) < 1.8) { const e = .95 + dh * .296, k = e / Math.max(dh, .05); const ux = dh > .05 ? dx : c.side, uz = dh > .05 ? dz : -.1; c.pos[0] = cam.x + ux * k; c.pos[2] = cam.z + uz * k; }   // spinta continua: mai a meno di ~1 m dal giocatore, senza scatti
      c.pos[0] = clamp(c.pos[0], -HALL.x + .4, HALL.x - .4); c.pos[1] = clamp(c.pos[1], .4, ceil - .3); c.pos[2] = clamp(c.pos[2], HALL.zFar, HALL.zNear + .2);
      // visibilita', dissoluzione, occhi
      const tau = c.path ? (t - c.delay) / c.T : -1, watch = c.kind === 'watcher';
      let vis = smooth(t, c.appear, c.appear + 1.7) * (1 - .52 * clamp(c.depth / 6.5, 0, 1) * (c.path && tau > .02 ? 0 : 1)), spread = 0, loose;
      let mat = 0;
      if (c.path) {
        const after = t - c.delay - c.T;                                       // secondi trascorsi dall'arrivo
        mat = c.tier > 0 ? smooth(tau, .7, 1.0) : 0;                          // fumo in volo -> a fine corsa si addensa nella figura
        spread = clamp(c.tier > 0 ? smooth(after, c.hold, c.hold + 1.0) : smooth(tau, .5, 1.03), 0, 1);
        if (spread >= 1 || (c.tier === 0 && tau > 1.05)) c.dead = true;
        if (watch && spread > .05) c.pos[1] += spread * spread * 1.4;
        const fly = .2 + .1 * smooth(c.speed, 1.5, 7) + .05 * Math.sin(t * .9 + c.seed * 3);
        if (c.tier > 0) loose = lerp(tau > 0 ? Math.max(fly, .3 * smooth(tau, .02, .16)) : .1, .05, mat);
        else if (tau > 0) loose = Math.max(clamp(.2 + .5 * smooth(c.speed, 1.5, 7) + .2 * (.5 + .5 * Math.sin(t * .9 + c.seed * 3) * Math.sin(t * .37 + c.seed)), 0, 1), .5 * smooth(tau, .02, .16));
        else loose = .1;
      } else loose = .08 + .06 * Math.sin(t * .7 + c.seed) + .12 * smooth(t, TIMELINE.tell - .4, TIMELINE.tell + .4);
      if (vfx && c.tier > 0) mat = smooth(born_(c, t), .34, .92);
      c.mat = mat;
      let born = 1;   // nascita: da quando il fumo esce dal portale a quando la figura e' salita tutta (con il tempo vivo, anche a regia ferma)
      if (vfx && c.tier > 0) {
        born = born_(c, t); vfx.birth[c.i] = born;
        vis *= smooth(born, .28, .46); loose = lerp(loose, .3, 1 - smooth(born, .45, .92));
        if (born > 0 && born < 1) bornAct = Math.max(bornAct, Math.sin(Math.PI * born));
      }
      let kS = 0, resistK = 0; const thread = !!(fig && c.suck?.keep);   // risucchio a fili (figure di fumo)
      if (c.suck && t >= c.suck.t0) {   // il corpo si scioglie in fumo, si allunga verso la bocca e sparisce all'ultimo
        const kR = clamp((t - c.suck.t0) / c.suck.T, 0, 1), rho = c.suck.rho || 0; kS = rho > 0 ? clamp((kR - rho) / (1 - rho), 0, 1) : kR; resistK = rho > 0 ? smooth(kR / rho, 0, 1) * (kR < rho ? 1 : 1 - kS) : 0;
        const keep = c.suck.keep;   // keep: salita lunga (eclissi), restano fumo com'e' fin quasi alla bocca
        loose = lerp(loose, keep ? .15 : 1, Math.max(smooth(kS, 0, .55), .35 * resistK)); if (!thread) vis *= 1 - Math.pow(smooth(kS, keep ? .9 : .12, 1), 1.15);   // la figura sfuma piano piano lungo tutto l'avvicinamento (non di colpo alla fine) spread = Math.max(spread, .6 * smooth(kS, .2, .9));
        if (kS >= 1) c.dead = true;
      }
      if (c.dead) vis = 0;
      for (let i = 0; i < 3; i++) c.prev[i] = c.pos[i];
      c.vis = vis; c.loose = loose; c.spread = spread;
      if (fig) fig.form.value[c.i] = vfx ? smooth(born, .28, .62) : c.path ? smooth(t, c.delay + .55 * c.T, c.delay + c.T + 2.8) : 0;   // il velo affiora dopo l'arrivo, con il tempo vivo (anche a regia ferma)
      let eye = smooth(t, c.eyeAt, c.eyeAt + 1.1) * (1 - spread);
      eye *= c.path ? .62 + .38 * gateOf(c, t) : (.72 + .28 * gateOf(c, t * .7)) * (1 + .5 * smooth(t, TIMELINE.tell - .3, TIMELINE.tell + .3));
      if (c.tier > 0 && c.path) eye = Math.max(eye, .95 * mat * (1 - spread));
      if (vfx && c.tier > 0) eye *= smooth(born, .7, .93) * (1 + .9 * Math.sin(Math.PI * clamp((born - .76) / .24, 0, 1)));   // gli occhi si accendono per ultimi, con un lampo
      if (kS > 0) eye *= 1 - (thread ? smooth(kS, .6, .9) : smooth(kS, .2, .9));
      if (fig) uniforms.uSuckC.value[c.i] = thread ? kS : 0;
      // salita lunga (eclissi): le maschere (occhi, volto, mostro nel fumo) svaniscono appena parte il risucchio e alla bocca non ci sono piu'; il fumo resta
      const face = thread ? 1 - smooth(kS, .8, 1) : c.suck?.keep && t >= c.suck.t0 ? 1 - smooth((t - c.suck.t0) / c.suck.T, 0, .72) : 1;
      c.eye = clamp(eye, 0, vfx ? 1.6 : 1.2) * (thread ? 1 : face); c.face = face;
      if (vfx && c.tier > 0) {   // i filamenti cominciano a staccarsi appena la bocca tira, e finiscono quando la creatura sparisce
        const pl = c.suck && A.suckEnd > 0 ? clamp((t - suckStart) / Math.max(1, c.suck.t0 + c.suck.T - suckStart), 0, 1) : 0;
        vfx.pull[c.i] = pl;
        if (pl > 0 && pl < 1) { const w = Math.sin(Math.PI * pl); aimSum += (c.pos[0] - cam.x) * w; aimW += w; }
      }
      const lit = c.path ? clamp(.12 + (c.pos[2] - (PORTAL.z + 1)) / 18, .12, .75) + (c.tier === 1 ? .22 : c.tier === 2 ? .3 : 0) + .3 * mat : (c.tier > 0 ? .2 : 0); const litB = A.litBoost * (c.tier > 0 ? 1 : .6);
      const thin = thread ? 0 : c.suck?.keep ? .7 : .55; state[o + 3] = c.sy * (1 - thin * smooth(kS, .5, 1)); state[o + 7] = c.sx * (1 - thin * smooth(kS, .5, 1)); state[o + 11] = loose; state[o + 15] = vis;
      state[o + 16] = c.eye; state[o + 17] = spread; state[o + 18] = lit + litB; state[o + 19] = c.path && tau > 0 ? smooth(tau, .12, .3) : 0;
      state[o + 20] = face; state[o + 21] = kS > 0 && !thread ? Math.max(stretch, 1 + 1.6 * Math.sin(Math.PI * Math.min(1, kS * 1.1)), 1 + .7 * resistK) : (resistK > 0 ? Math.max(stretch, 1 + .7 * resistK) : stretch); state[o + 22] = c.tier; state[o + 23] = c.mat || 0;
      state[o] = c.pos[0]; state[o + 1] = c.pos[1]; state[o + 2] = c.pos[2];
    }
    // residui: nascono dal corpo delle creature in volo
    if (invading) {
      resAcc += dt * (ti < 9.5 ? 6.5 : 2) * (NR / 56);
      while (resAcc >= 1) {
        resAcc -= 1; let n = 0;
        for (const c of C) if (c.tier > 0 && c.path && !c.dead && c.speed > 1.8 && c.vis > .3) poolScratch[n++] = c;
        if (!n) { resAcc = 0; break; }
        const c = poolScratch[Math.floor(rnd() * n)], q = tpl[Math.floor(rnd() * 128)], idt = 1 / Math.max(dt, 1e-3);
        resPos[0] = c.pos[0] + q[0] * c.sx * .8; resPos[1] = c.pos[1] + (q[1] - 1.05) * c.sy * .8; resPos[2] = c.pos[2];
        turbulence(resPos[0], resPos[1], resPos[2], t * 1.7, tmpT); resPos[0] += tmpT.x * .3; resPos[1] += tmpT.y * .2; resPos[2] += tmpT.z * .3;
        resVel[0] = (c.pos[0] - c.prevF[0]) * idt * .25 + tmpT.x; resVel[1] = (c.pos[1] - c.prevF[1]) * idt * .25 + tmpT.y; resVel[2] = (c.pos[2] - c.prevF[2]) * idt * .25 + tmpT.z;
        writeRes(resPos, resVel, t);
      }
    }
    for (const c of C) { c.prevF[0] = c.pos[0]; c.prevF[1] = c.pos[1]; c.prevF[2] = c.pos[2]; }
    A.vfxAim = aimW > .05 ? clamp(aimSum / aimW / 6, -1, 1) * .2 : 0;   // il Pac-Man si orienta verso quello che sta aspirando
  }

  // effetti di nascita e risucchio: visibilita', battiti del portale, lente (aria che si piega)
  let bornAct = 0, beats = [], suckStart = 0;
  const PRE_BEATS = [8.2, 9.5, 10.5, 11.25, 11.75], portalAt = [0, 0, 0];
  function vfxStep(t, tc, open) {
    const sucking = A.suckEnd > 0 && tc < A.suckEnd + 1;
    let pulse = 0;
    for (const b of PRE_BEATS) if (t >= b && t < TIMELINE.invade + 1) pulse = Math.max(pulse, Math.exp(-(t - b) * 3.4));
    for (const b of beats) if (tc >= b) pulse = Math.max(pulse, Math.exp(-(tc - b) * 3.0));
    pulse *= smooth(open, .6, 1); portalU.uPulse.value = pulse;
    // nebbia che cola dal portale: solo durante l'evocazione, poi ne resta un velo
    vfx.show(smooth(open, .6, 1) * smooth(t, TIMELINE.invade - .5, TIMELINE.invade + .6) * (.2 + .8 * bornAct) * (sucking ? 1 - smooth(tc, suckStart, suckStart + 2) : 1), bornAct > 0 || sucking);
    if (!lens) return;
    if (sucking) {   // vortice di aspirazione e luce in gola, a boccate
      const k = smooth(tc, suckStart, suckStart + 1.8) * (1 - smooth(tc, A.suckEnd - .4, A.suckEnd + .9));
      const gulp = .72 + .28 * Math.sin(tc * 7.3) * Math.sin(tc * 2.9 + 1);
      lens.set(uniforms.uMouthW.value.toArray(), 4.6, k * .85, k * gulp, -1, tc);
    } else {
      portalAt[0] = portal.position.x; portalAt[1] = PORTAL.y; portalAt[2] = PORTAL.z;
      const amp = Math.max(pulse * .9, bornAct * .6, .22 * smooth(t, 7.6, 10.5) * (1 - smooth(tc, TIMELINE.invade + 5, TIMELINE.invade + 7)));
      lens.set(portalAt, PORTAL.r * 2.1, amp * smooth(open, .6, 1), (pulse * .55 + bornAct * .3) * smooth(open, .6, 1), 1, tc);
    }
  }

  // avvio dell'invasione: tutti i percorsi, con ritardi diversi
  function beginInvasion(t) {
    tInv = t; A.invading = true; A.tInvade = t;
    for (const c of C) {
      c.path = makePath(c); c.T = c.path.T;
      c.hold = c.tier === 0 ? 0 : c.kind === 'watcher' ? 3.0 : 1.4 + rnd() * .9;
      c.delay = c.kind === 'watcher' ? t + .9 : c.tier === 0 ? t + rnd() * 1.4 : t + .1 + rnd() * 1.7;
    }
    if (A.gate) {   // Alice con il Pac-Man: le figure restano in piedi (niente dissolvenza) e il tempo si ferma quando sono arrivate tutte
      let arrive = t; for (const c of C) if (c.tier > 0) { c.hold = 999; arrive = Math.max(arrive, c.delay + c.T); }
      A.holdAt = Math.min(arrive + (vfx ? 1.5 : .6), TIMELINE.close - .35); A.gateDone = false; A.held = 0; A.holding = false;
    }
    beats = [t, ...C.filter((c) => c.tier > 0).map((c) => c.delay - .2)];
    sndRumble?.invade?.();
  }

  // ======================= ciclo di vita =======================
  A.enable = () => { A.suckEnd = 0; A.vfxAim = 0; beats = []; bornAct = 0; if (vfx) { vfx.visible = false; vfx.birth.fill(0); vfx.pull.fill(0); } lens?.hide(); portalLamp ??= null; A.kick = 0; A.dim = 0; A.litBoost = 0; A.holding = false; A.held = 0; A.holdAt = -1; A.gateDone = false; A.gate?.reset?.(); for (const c of C) c.suck = null; A.live = true; A.started = false; A.done = false; A.t = 0; A.phase = 'wait'; A.invading = false; tInv = -1; for (const c of C) { c.path = null; c.dead = false; c.speed = 0; } smoke.visible = eyes.visible = portal.visible = spill.visible = tallFog.visible = true; spriteFace.visible = spritesOk; eyes2.visible = eyes2Ok;
    if (lights?.addLamp && lights.lamps.length < 4) { portalLamp = lights.addLamp(PORTAL.x, PORTAL.y, PORTAL.z + 1.6, 0x9a78ff); portalLamp.mode = 'ext'; portalLamp.ext = 0; } };
  // il portale si apre sempre sulla verticale del giocatore: parete del portale perpendicolare alla sua direzione di marcia, mai di taglio
  const homes0 = C.map((c) => c.home[0]); let offX = 0;
  function recenter(x) {
    const nx = clamp(x, -1.6, 1.6); offX = nx - PORTAL.x;
    portal.position.x = nx; uniforms.uPortal.value.x = nx; spillMat.uniforms.uC.value.x = nx;
    for (const c of C) c.home[0] = homes0[c.i] + nx;
    if (portalLamp) portalLamp.x = nx;
  }
  A.start = () => { if (A.started) return; A.started = true; A.t = 0; A.phase = 'presence'; recenter(camera0.position.x); ensureAudio(); };
  A.prepare = async (renderer, camera) => {
    if (A.ready) return;
    renderer.initTexture?.(mist); renderer.initTexture?.(noise); renderer.initTexture?.(stateTex);
    try { vfx?.bake(renderer); } catch (e) { console.warn('Smoke atlas not baked', e?.message || e); }
    if (!reduced) { plasmaObj = createPortalPlasma(renderer, low ? 128 : 160); plasmaObj.update(0, 0, 3); plasmaTex = plasmaObj.texture; portalU.uPl.value = plasmaTex; portalU.uPlOn.value = 1; }
    uniforms.uAx.value.set(PORTAL.r * .9, PORTAL.r * .9);
    if (await loadSprites()) { renderer.initTexture?.(spriteU.uTex.value); spriteFace.visible = true; }
    // grafica del mostro del tunnel: atlante di fumo + rete di venature (condivisi con il tunnel) e occhi a texture; se mancano restano il fumo e gli occhi di prima
    const [look, eyeT] = await Promise.all([loadSmokeLookTextures().catch(() => null), loadEyeTextures().catch(() => null)]);
    if (look) {
      uniforms.uAtlas.value = look.atlas; uniforms.uVein.value = look.veins; renderer.initTexture?.(look.atlas); renderer.initTexture?.(look.veins);
      try { smokeMat.fragmentShader = figures ? patchSmokeFS(hallLookFrag()) : hallLookFrag(); uniforms.uDens.value = LK.dens; smokeMat.needsUpdate = true; A.look = true; } catch (e) { console.warn(e.message); }
    }
    if (eyeT) {
      eye2U.uEye.value = eyeT[0]; eye2U.uCrk.value = eyeT[1]; renderer.initTexture?.(eyeT[0]); renderer.initTexture?.(eyeT[1]);
      eyeMat.uniforms.uHideMon.value = 1; eyes2Ok = true; eyes2.visible = A.live; A.eyesTex = true;
    }
    // compila adesso i programmi del portale e delle creature: sono nascosti fino all'apertura e il precaricamento generale non li vede,
    // quindi al primo frame visibile la sala si bloccava per ~1 s (misurato su telefono)
    try {
      const objs = [smoke, eyes, eyes2, portal, spill, tallFog, spriteFace, ...(vfx?.meshes || []), ...(lens ? [lens.mesh] : [])], vis = objs.map((o) => o.visible); objs.forEach((o) => { o.visible = true; });
      try { await (renderer.compileAsync ? renderer.compileAsync(group, camera, scene) : renderer.compile(group, camera, scene)); await firstDrawAll(renderer, scene, camera, objs, yieldPreparation); } finally { objs.forEach((o, i) => { o.visible = vis[i]; }); }
    } catch (e) { console.warn('Hall portal shader warm-up skipped', e?.message || e); }
    try { await A.gate?.prepare?.(renderer, camera, scene); } catch (e) { console.warn('Pac-Man warm-up skipped', e?.message || e); }
    A.ready = true;
  };
  A.release = () => { if (!A.live) return; A.gate?.release?.(); A.holding = false; A.live = false; sndRumble?.stop?.(1.5); movers.forEach((m) => m.b.stop(1.2)); sndRumble = null; movers.length = 0; for (const o of [smoke, eyes, eyes2, portal, spill, tallFog, spriteFace]) o.visible = false; if (vfx) vfx.visible = false; lens?.hide(); };
  // --- Pac-Man (solo Alice): il tempo della regia si ferma quando le figure sono arrivate; il gate (hall-pacman.js) decide quando risucchiarle
  A.arm = (gate) => { A.gate = gate; };
  A.absorb = ({ mouth, front, seconds = 4.6, slow = 1 }) => {   // slow: viaggio piu' lungo e partenze piu' scaglionate   // mouth/front: punti [x,y,z] (dentro la bocca / davanti alla bocca). Ritorna la durata totale
    uniforms.uMouthW?.value.fromArray(mouth); vfx?.front.fromArray(front);
    const tcNow = A.t + A.held; suckStart = tcNow; let maxD = 1e-3; const live = C.filter((c) => !c.dead && c.vis > .02);
    for (const c of live) maxD = Math.max(maxD, Math.hypot(c.pos[0] - mouth[0], c.pos[1] - mouth[1], c.pos[2] - mouth[2]));
    let end = tcNow;
    for (const c of live) {
      const d = Math.hypot(c.pos[0] - mouth[0], c.pos[1] - mouth[1], c.pos[2] - mouth[2]), moving = c.speed > 1.2;
      // gerarchia: lontane = strappate in fretta; intermedie = traiettoria ben leggibile; principali = piu' lunghe, resistono e tremano prima dello strappo
      const main = c.tier === 2 || c === watcher, far = !main && d > .62 * maxD;
      const T = main ? 2.3 + 1.0 * rnd() + .04 * d : far ? .8 + .5 * rnd() + .03 * d : (moving ? 1.1 : 1.5) + .9 * rnd() + .05 * d, rs = main ? .5 + .6 * rnd() : far ? 0 : .2 * rnd();
      const t0 = tcNow + (moving ? 0 : (d / maxD) * Math.max(.5, seconds - 3.4) + rnd() * .35) + (slow > 1 ? rnd() * (slow - 1) * 3 : 0);
      const fr = [front[0] + (rnd() - .5) * 1.4, front[1] + (rnd() - .5) * 1.1, front[2] + (rnd() - .5) * 1.4], dl = Math.hypot(fr[0] - c.pos[0], fr[1] - c.pos[1], fr[2] - c.pos[2]) || 1;
      c.suck = { keep: slow > 1, t0, T: T * slow, rho: rs / T, lean: main ? .9 + .5 * rnd() : .3, shake: main ? 1 : .4, dir: [(fr[0] - c.pos[0]) / dl, (fr[1] - c.pos[1]) / dl, (fr[2] - c.pos[2]) / dl], from: [c.pos[0], c.pos[1], c.pos[2]], ctrl: fr, to: [mouth[0] + (rnd() - .5) * .4, mouth[1] + (rnd() - .5) * .4, mouth[2] + (rnd() - .5) * .4], swirl: ((main ? .5 : .3) + .5 * rnd()) * (slow > 1 ? 2.4 : 1) };
      end = Math.max(end, t0 + T * slow);
    }
    A.suckEnd = end; return { duration: end - tcNow, count: live.length };
  };
  A.endHold = () => { A.holding = false; A.gateDone = true; };
  // combattimento: chi attacca alza le braccia di fumo (fino a tre insieme). tileOf: quale sagoma e' (null se non ne ha)
  A.tileOf = (c) => (fig && c.tier > 0 ? { tile: fig.tile[c.i * 2], mirror: fig.tile[c.i * 2 + 1] } : null);
  A.cast = (slot, c, amount) => { const v = uniforms.uCast?.value[slot]; if (!v) return; if (!c || !amount) v.set(-1, 0, 0, 0); else v.set(c.i, amount, fig.tile[c.i * 2], 0); };
  A.lampIdle = () => { const L = lights?.lamps; if (L) for (let i = 0; i < 3; i++) if (L[i]) { L[i].mode = 'pulse'; } };

  let plasmaClock = 0, audioClock = 0, wispClock = 0;
  A.update = (dt, camera) => {
    if (!A.live) return;
    camera0 = camera || camera0; cam.copy(camera0.position);
    const idleFog = !A.started ? 1 : 1; fogU.uFade.value = idleFog; fogU.uTime.value += dt;
    if (!A.started) { uniforms.uTime.value += dt; return; }
    if (A.done) return;
    if (A.holding) A.held += dt; else A.t += dt;
    const t = A.t, tc = t + A.held; uniforms.uTime.value += dt;   // t: tempo della regia (fermo durante il Pac-Man); tc: tempo vivo delle creature
    if (t < 5.5) { const tx = clamp(camera0.position.x, -1.6, 1.6), cx = portal.position.x; recenter(cx + clamp(tx - cx, -dt * 2.5, dt * 2.5)); }   // finche' il portale e' una fessura sottile segue il giocatore; poi resta fermo
    // fasi e apertura: lenta, a strappi, mai lineare
    if (t < TIMELINE.tear) A.phase = 'presence';
    else if (t < TIMELINE.openEnd) A.phase = 'opening';
    else if (t < TIMELINE.invade) A.phase = 'waiting';
    else if (t < TIMELINE.close) A.phase = 'invasion';
    else if (t < TIMELINE.closeEnd) A.phase = 'closing';
    else A.phase = 'ending';
    if (t >= TIMELINE.invade && tInv < 0) beginInvasion(t);
    if (A.gate && !A.gateDone && !A.holding && tInv >= 0 && A.holdAt > 0 && t >= A.holdAt) { A.holding = true; A.gate.onHold?.(A); }
    if (A.gate) A.gate.update?.(dt, camera0, A);
    const u = clamp((t - TIMELINE.tear) / (TIMELINE.openEnd - TIMELINE.tear), 0, 1);
    let open = u < 1 ? (u * u * (3 - 2 * u)) * (.94 + .06 * Math.sin(u * 23)) + .035 * Math.sin(u * 9.3) * Math.sin(u * Math.PI) : 1;
    if (t >= TIMELINE.close) { const k = clamp((t - TIMELINE.close) / (TIMELINE.closeEnd - TIMELINE.close), 0, 1); open = 1 - Math.pow(k, 1.6) * (1 - .0) + .05 * Math.sin(k * 31) * (1 - k); }
    open = clamp(open, 0, 1); A.open = open;
    const tell = smooth(t, TIMELINE.tell, TIMELINE.tell + .6) * (1 - smooth(t, TIMELINE.invade, TIMELINE.invade + .1));
    const surge = tInv >= 0 ? Math.exp(-(t - tInv) / 3.2) : 0;
    A.kick = Math.max(0, A.kick - dt * 1.8);
    A.energy = clamp(.28 + .22 * Math.sin(t * 2.1) * Math.sin(t * .83) + .35 * smooth(open, .1, 1) + .5 * surge + .3 * tell + .7 * A.kick, 0, 1.4);
    A.glow = open * (.4 + .6 * A.energy);
    portalU.uOpen.value = open; portalU.uT.value = t; portalU.uEnergy.value = A.energy; portalU.uFlash.value = .5 * A.kick + (tInv >= 0 ? Math.exp(-(t - tInv) * 5) : 0) + (t > TIMELINE.closeEnd - .5 ? smooth(t, TIMELINE.closeEnd - .5, TIMELINE.closeEnd) * (1 - smooth(t, TIMELINE.closeEnd, TIMELINE.closeEnd + .25)) : 0);
    uniforms.uGlow.value = A.glow; fogU.uGlow.value = A.glow; fogU.uSurge.value = surge * (1 - smooth(t, TIMELINE.close, TIMELINE.closeEnd));
    spillMat.uniforms.uAmt.value = A.glow * (1 + .6 * surge);
    uniforms.uMassT.value = tInv >= 0 ? t - tInv : -10;
    // taglio degli occhi/corpi dietro al disco: segue l'apertura reale
    const ex = PORTAL.r * lerp(.07, 1, Math.pow(smooth(open, 0, .96), .9)) * .92, ey = ex;
    uniforms.uAx.value.set(ex, ey);
    // ring di energia di chronos: ~30 Hz, solo se il portale e' visibile
    plasmaClock += dt; if (plasmaObj && open > .05 && plasmaClock > 1 / 30) { plasmaObj.update(plasmaClock, t, 3); plasmaClock = 0; }
    updateCreatures(dt, tc);
    stateTex.needsUpdate = true;
    if (vfx) vfxStep(t, tc, open);
    lampsExt(open, A.energy, t);
    // audio
    audioClock += dt;
    if (sndRumble && audioClock > .08) {
      audioClock = 0;
      sndRumble.drive?.(open, A.energy, tell, tInv >= 0 ? clamp((t - tInv) / 8, 0, 1) : 0, A.phase === 'closing' || A.phase === 'ending' ? smooth(t, TIMELINE.close, TIMELINE.closeEnd) : 0);
      for (const m of movers) { const c = m.c, k = c.path ? smooth(c.vis, 0, .4) * (1 - c.spread) : 0; m.b.set(c.pos[0], c.pos[1], c.pos[2]); m.b.drive(.55 * k, clamp(c.speed * .16, 0, 1)); }
    }
    if (t >= TIMELINE.end) { A.done = true; A.phase = 'done'; sndRumble?.stop?.(2.4); movers.forEach((m) => m.b.stop(1.4)); sndRumble = null; movers.length = 0; for (const o of [smoke, eyes, eyes2, portal, spill, spriteFace]) o.visible = false; if (vfx) vfx.visible = false; lens?.hide(); }
  };
  A.metrics = { palettes: C.map((c) => c.look.palette), creatures: NC, instances, eyeInstances: eA.length, texturedEyes: mons0.length, fogWisps: FOG, residues: NR, mass: MASS, drawCalls: 6, tiers: TIERS.map((t) => `${t.name}:${t.n}x${t.parts}`) };
  A.smoke = { get params() { const v = uniforms.uSmk.value; return { trans: v.x, stretch: v.y, flow: v.z, emit: v.w }; }, set(o) { const v = uniforms.uSmk.value; if (o.trans !== undefined) v.x = o.trans; if (o.stretch !== undefined) v.y = o.stretch; if (o.flow !== undefined) v.z = o.flow; if (o.emit !== undefined) v.w = o.emit; } };
  A.debug = { C, look, uniforms, portalU, state, get lens() { return lens; }, get vfx() { return vfx; }, get tInv() { return tInv; }, TIMELINE, meshes: { smoke, eyes, eyes2, portal, spill, tallFog, spriteFace } };
  A.forceTime = (t) => { A.t = t; };
  // rilascio delle risorse GPU proprie dell'istanza (il gioco non lo chiama: serve al banco di prova, che ricostruisce la folla piu' volte)
  A.dispose = () => { A.gate?.dispose?.(); A.release(); vfx?.dispose(); lens?.dispose(); plasmaObj?.dispose?.(); plasmaObj = null; lookTex.dispose(); stateTex.dispose(); spriteU.uTex.value?.dispose?.(); };
  return A;
}
