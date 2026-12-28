// LE MOSSE DI SPADA DELLA BADESSA: katana impugnata a due mani, colpi con passo, bacino, busto e lama. Le usano la torre (abbess-presence.js) e il banco labs/spada.
// Una mossa e' una tabella di pose nel tempo (MOVES). La spada comanda, le mani la seguono: destra sotto la guardia, sinistra in fondo al manico; i piedi stanno dove dice la posa.
// Spazio: lei guarda +z, la sua destra e' -x, metri e radianti. Ossa senza rotazione a riposo, quindi le rotazioni si compongono direttamente.
import * as THREE from 'three';

const { clamp, lerp } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), rad = Math.PI / 180;
// canali di una posa
//  s: impugnatura (mano destra) rispetto al bacino; a: angolo della lama nel piano del taglio (0 = in alto, 90 = avanti, negativo = dietro la schiena); p: inclinazione del piano (+ = da destra in alto a sinistra in basso); w: piano girato a destra/sinistra
//  h: bacino x, abbassamento, z; hr / v / c: rotazioni di bacino, ventre, petto (avanti, giro, fianco); D / S: avampiede destro e sinistro (x, z, altezza, giro, tallone alzato); g: gomiti larghi 0..1
//  spada e fodero: f lama libera (0 = ancora nel fodero, che la guida; 1 = libera), j rinfoderata del tutto, r filo nel fodero (0 in su, 1 in fuori), m bocca del fodero spostata, y fodero in linea con la lama
//  braccia: gr / gl mano destra e sinistra che stringono (0 = braccio libero), lh la sinistra sta sul fodero (0) o sul manico (1); R / L braccio libero: avanti, largo, gomito piegato; n: mento in giu'
const BASE = { p: 0, w: 0, f: 1, j: 0, r: 0, m: [0, 0, 0], y: 0, gr: 1, gl: 1, lh: 1, R: [.02, .30, .26], L: [.02, .30, .26], n: 0 };
const GUARD = { s: [-.005, .20, .43], a: 60, h: [0, .07, .06], hr: [.03, -.16, 0], v: [.05, .06, 0], c: [.05, .06, 0], D: [-.115, .33, 0, -.06, 0], S: [.115, -.13, 0, .22, .30], g: .15 };
const IN = { f: 0, y: 1, lh: 0 };   // lama nel fodero, sinistra sulla bocca del fodero
const STILL = { ...IN, j: 1, gr: 0, s: [.236, .10, .156], a: -60, p: -105, h: [0, .012, .0], hr: [0, 0, 0], v: [.0, 0, 0], c: [.01, 0, 0], D: [-.115, .13, 0, -.14, 0], S: [.115, .12, 0, .16, 0], g: .1 };
const T = { ...STILL, n: 0 };
export const MOVES = {
  guardia: { armed: true, loop: true, keys: [[0, GUARD], [2, GUARD]] },
  quiete: { loop: true, keys: [[0, STILL], [2, STILL]] },
  // estrazione (iaido): le mani arrivano piano, ci si abbassa, un attimo fermi; la destra tira avanti mentre la sinistra porta indietro il fodero, il filo gira in fuori e la lama esce gia' tagliando da sinistra a destra
  estrazione: { hit: 1.18, armed: true, keys: [
    [0, STILL],
    [.50, { ...T, gr: 1, r: .5, h: [0, .06, .01], hr: [.04, .05, 0], v: [.05, .08, 0], c: [.06, .16, 0], D: [-.115, .13, 0, -.12, 0], S: [.115, .12, 0, .20, 0], m: [-.02, .015, .06], n: .10, g: 1.15 }],
    [.86, { ...T, gr: 1, r: .55, s: [.215, .105, .175], h: [0, .115, .02], hr: [.07, .07, 0], v: [.09, .10, 0], c: [.09, .20, 0], D: [-.115, .13, 0, -.10, .06], S: [.115, .12, 0, .24, 0], m: [-.03, .02, .075], n: .02, g: 1.15 }],
    [.92, { ...T, gr: 1, j: 0, r: .65, s: [.15, .135, .295], h: [0, .12, .04], hr: [.08, .10, 0], v: [.09, .12, 0], c: [.09, .24, 0], D: [-.12, .20, .04, -.10, .12], S: [.115, .12, 0, .26, .06], m: [-.01, .01, .03], g: 1.15 }],
    [1.06, { ...T, gr: 1, j: 0, r: 1, s: [-.075, .245, .525], h: [0, .135, .13], hr: [.10, .30, 0], v: [.09, .16, 0], c: [.08, .26, 0], D: [-.125, .42, .035, -.06, -.08], S: [.115, .12, 0, .34, .26], m: [.03, .01, -.105], g: .7 }],
    [1.12, { ...T, gr: 1, j: 0, f: .7, r: 1, s: [-.135, .285, .535], a: -12, h: [0, .14, .155], hr: [.10, .27, 0], v: [.08, .12, 0], c: [.07, .16, 0], D: [-.125, .47, 0, -.04, 0], S: [.115, .12, 0, .36, .34], m: [.03, .01, -.12], g: .45 }],
    [1.18, { ...T, gr: 1, j: 0, f: 1, r: 1, s: [-.255, .315, .515], a: 34, h: [0, .145, .165], hr: [.09, .20, 0], v: [.07, .04, 0], c: [.05, .02, 0], D: [-.125, .48, 0, -.04, 0], S: [.115, .12, 0, .36, .38], m: [.03, .01, -.12], y: .8, g: .55 }],
    [1.25, { ...T, gr: 1, j: 0, f: 1, r: .8, s: [-.39, .345, .465], a: 58, h: [0, .148, .17], hr: [.08, .12, 0], v: [.05, -.05, 0], c: [.03, -.12, 0], D: [-.125, .48, 0, -.04, 0], S: [.115, .12, 0, .34, .40], m: [.025, .01, -.11], y: .5, g: .6 }],
    [1.40, { ...T, gr: 1, j: 0, f: 1, r: .3, s: [-.50, .36, .405], a: 74, h: [0, .148, .17], hr: [.07, .06, 0], v: [.04, -.10, 0], c: [.02, -.22, 0], D: [-.125, .48, 0, -.04, 0], S: [.115, .12, 0, .32, .40], m: [.02, .005, -.08], y: .12, g: .6 }],
    [1.76, { ...T, gr: 1, j: 0, f: 1, r: 0, s: [-.49, .345, .41], a: 71, h: [0, .14, .165], hr: [.07, .05, 0], v: [.04, -.09, 0], c: [.02, -.20, 0], D: [-.125, .48, 0, -.04, 0], S: [.115, .12, 0, .30, .36], m: [.01, 0, -.03], y: 0, g: .55 }],
    [2.12, { ...GUARD, lh: .55, s: [-.20, .20, .40], a: 50, p: -48, h: [0, .10, .10], hr: [.05, -.05, 0], v: [.05, -.01, 0], c: [.03, -.04, 0], D: [-.12, .42, .012, -.05, .04], S: [.115, .0, .02, .26, .34], g: .35 }],
    [2.45, GUARD], [2.7, GUARD]] },
  // rinfodero: la lama passa davanti, la punta trova la bocca del fodero guidata dalla sinistra, poi scivola dentro piano mentre lei si rialza
  rinfodero: { armed: false, keys: [
    [0, GUARD],
    [.42, { ...GUARD, lh: .35, s: [-.15, .24, .42], a: 26, p: -58, h: [0, .06, .05], hr: [.03, -.04, 0], v: [.04, .04, 0], c: [.05, .06, 0], D: [-.115, .30, 0, -.06, 0], S: [.115, -.06, .015, .22, .24], g: .35, n: .12 }],
    [.80, { ...T, gr: 1, j: 0, f: .6, r: 1, y: .7, s: [-.12, .28, .50], a: -46, h: [0, .06, .05], hr: [.04, .12, 0], v: [.05, .10, 0], c: [.06, .18, 0], D: [-.115, .29, 0, -.06, 0], S: [.115, .0, 0, .22, .16], m: [.01, .01, -.05], n: .30, g: .35 }],
    [1.02, { ...T, gr: 1, j: 0, f: 0, r: .9, s: [-.095, .275, .525], h: [0, .06, .05], hr: [.05, .16, 0], v: [.05, .12, 0], c: [.07, .20, 0], D: [-.115, .29, 0, -.06, 0], S: [.115, .0, 0, .22, .14], m: [.015, .01, -.06], n: .34, g: .7 }],
    [1.55, { ...T, gr: 1, j: 0, r: .7, s: [.09, .165, .33], h: [0, .055, .04], hr: [.04, .10, 0], v: [.05, .10, 0], c: [.06, .16, 0], D: [-.115, .27, 0, -.08, 0], S: [.115, .03, 0, .20, .10], m: [-.005, .01, .02], n: .26, g: 1.15 }],
    [1.95, { ...T, gr: 1, j: 1, r: .5, h: [0, .04, .03], hr: [.03, .05, 0], v: [.04, .08, 0], c: [.05, .13, 0], D: [-.115, .22, .0, -.10, .04], S: [.115, .06, 0, .18, .05], m: [-.02, .015, .05], n: .16, g: 1.15 }],
    [2.15, { ...T, gr: 1, r: .5, m: [-.015, .01, .04], h: [0, .03, .02], hr: [.02, .03, 0], v: [.03, .05, 0], c: [.04, .10, 0], D: [-.115, .17, .015, -.12, .05], S: [.115, .10, 0, .17, .0], n: .05, g: 1.15 }],
    [2.70, STILL], [2.8, STILL]] },
  // fendente a due mani: in affondo largo porta le mani sopra la testa con la lama stesa di traverso dietro (si vede anche di fronte), scivola avanti, taglia a braccia distese e finisce basso alla sua sinistra, lama sempre in vista
  fendente: { hit: .93, armed: true, keys: [
    [0, GUARD],
    [.22, { s: [-.02, .46, .36], a: 14, p: 8, w: -.12, h: [0, .12, .05], hr: [.02, -.14, 0], v: [0, 0, 0], c: [-.01, 0, 0], D: [-.14, .4, .03, -.1, .04], S: [.155, -.14, 0, .28, .36], g: .5 }],
    [.48, { s: [-.02, .85, .18], a: -66, p: 12, w: -.45, h: [-.008, .17, .065], hr: [.02, -.16, 0], v: [-.05, 0, 0], c: [-.08, .02, .01], D: [-.15, .45, 0, -.12, 0], S: [.165, -.14, 0, .3, .46], g: .95 }],
    [.72, { s: [-.025, .87, .14], a: -80, p: 12, w: -.55, h: [-.008, .19, .055], hr: [.02, -.18, 0], v: [-.06, 0, 0], c: [-.09, .01, .01], D: [-.15, .45, 0, -.12, 0], S: [.165, -.14, 0, .3, .46], g: 1 }],
    [.82, { s: [-.018, .85, .24], a: -62, p: 18, w: -.36, h: [0, .18, .09], hr: [.05, -.11, 0], v: [-.02, 0, 0], c: [-.05, .01, .01], D: [-.15, .47, .035, -.1, -.05], S: [.165, -.14, 0, .3, .46], g: .9 }],
    [.88, { s: [-.008, .695, .46], a: -8, p: 26, w: -.121, h: [.005, .17, .13], hr: [.09, -.04, 0], v: [.05, 0, 0], c: [.04, .02, 0], D: [-.15, .51, .03, -.08, -.1], S: [.165, -.135, 0, .3, .47], g: .596 }],
    [.93, { s: [-.018, .392, .593], a: 66, p: 27, h: [.012, .165, .155], hr: [.12, .06, 0], v: [.1, .03, 0], c: [.1, .03, 0], D: [-.15, .53, 0, -.08, 0], S: [.165, -.13, 0, .3, .48], g: .299 }],
    [.985, { s: [.044, .166, .537], a: 94, p: 38, w: .449, h: [.022, .2, .19], hr: [.15, .12, 0], v: [.13, .06, 0], c: [.13, .08, 0], D: [-.15, .54, 0, -.07, 0], S: [.165, -.12, 0, .32, .58], g: .223 }],
    [1.08, { s: [.077, .005, .426], a: 138, p: 74, w: .948, h: [.028, .215, .2], hr: [.16, .16, 0], v: [.15, .08, 0], c: [.14, .12, 0], D: [-.15, .54, 0, -.07, 0], S: [.165, -.12, 0, .32, .62], g: .284 }],
    [1.55, { s: [.047, .039, .428], a: 153, p: 59, w: .975, h: [.028, .2, .19], hr: [.13, .15, 0], v: [.13, .08, 0], c: [.12, .11, 0], D: [-.15, .54, 0, -.07, 0], S: [.165, -.12, 0, .32, .58], g: .437 }],
    [1.95, { s: [.018, .178, .485], a: 102, p: 7, w: .409, h: [.008, .13, .11], hr: [.07, -.01, 0], v: [.08, .06, 0], c: [.08, .08, 0], D: [-.135, .44, .035, -.07, .05], S: [.14, -.125, 0, .26, .42], g: .178 }],
    [2.3, GUARD], [2.7, GUARD]] },
  // taglio orizzontale: si avvolge a destra col peso dietro e la lama indietro all'altezza del petto, poi il piede destro avanza e bacino e spalle si srotolano; la lama spazza da destra a sinistra
  taglio: { hit: .87, armed: true, keys: [
    [0, GUARD],
    [.25, { s: [-.148, .333, .346], a: 14, p: 60, h: [-.015, .13, .02], hr: [.02, -.285, 0], v: [.02, -.116, 0], c: [.02, -.159, 0], D: [-.14, .34, .025, -.16, .06], S: [.16, -.15, 0, .26, .22], g: .545 }],
    [.55, { s: [-.239, .382, .199], a: -39, p: 80, h: [-.03, .16, -.015], hr: [.02, -.404, 0], v: [.02, -.201, 0], c: [0, -.299, 0], D: [-.15, .33, 0, -.2, 0], S: [.165, -.16, 0, .25, .14], g: .821 }],
    [.7, { s: [-.258, .412, .149], a: -47, p: 87, h: [-.032, .17, -.02], hr: [.02, -.433, 0], v: [.02, -.224, 0], c: [0, -.332, 0], D: [-.15, .35, .02, -.2, .04], S: [.165, -.16, 0, .25, .16], g: .826 }],
    [.8, { s: [-.228, .293, .432], a: 3, p: 78, h: [-.005, .19, .08], hr: [.06, -.169, 0], v: [.05, -.072, 0], c: [.05, -.085, 0], D: [-.155, .48, .035, -.12, -.05], S: [.165, -.155, 0, .28, .36], g: .611 }],
    [.87, { s: [-.049, .21, .592], a: 83, p: 84, h: [.01, .2, .14], hr: [.1, .05, 0], v: [.08, .061, 0], c: [.08, .089, 0], D: [-.155, .53, 0, -.08, 0], S: [.165, -.145, 0, .32, .46], g: .389 }],
    [.95, { s: [.169, .245, .454], a: 144, p: 97, h: [.025, .2, .165], hr: [.1, .228, 0], v: [.08, .156, 0], c: [.07, .224, 0], D: [-.155, .54, 0, -.06, 0], S: [.165, -.14, 0, .36, .54], g: .648 }],
    [1.08, { s: [.237, .245, .282], a: 190, p: 93, h: [.035, .2, .165], hr: [.09, .308, 0], v: [.06, .223, 0], c: [.05, .309, 0], D: [-.155, .54, 0, -.05, 0], S: [.165, -.14, 0, .4, .58], g: .778 }],
    [1.45, { s: [.218, .227, .26], a: 182, p: 98, h: [.032, .19, .16], hr: [.08, .291, 0], v: [.06, .184, 0], c: [.05, .319, 0], D: [-.155, .54, 0, -.05, 0], S: [.165, -.14, 0, .38, .54], g: .872 }],
    [1.9, { s: [.09, .222, .384], a: 105, p: 50, h: [.01, .12, .11], hr: [.05, .032, 0], v: [.06, .078, 0], c: [.05, .085, 0], D: [-.135, .44, .035, -.07, .05], S: [.14, -.135, 0, .28, .4], g: .391 }],
    [2.3, GUARD], [2.6, GUARD]] },
};

// curva liscia che non supera mai le pose scritte (PCHIP): niente rimbalzi non voluti
const flat = (o) => { const k = { ...BASE, ...o }; return [...k.s, k.a * rad, k.p * rad, k.w * rad, ...k.h, ...k.hr, ...k.v, ...k.c, ...k.D, ...k.S, k.g, k.f, k.j, k.r, ...k.m, k.y, k.gr, k.gl, k.lh, ...k.R, ...k.L, k.n]; };
function curve(keys) {
  const T = keys.map((k) => k[0]), Y = keys.map((k) => flat(k[1])), n = T.length, C = Y[0].length, D = Y.map((r) => r.map(() => 0)), out = new Array(C);
  for (let c = 0; c < C; c++) for (let i = 1; i < n - 1; i++) { const h0 = T[i] - T[i - 1], h1 = T[i + 1] - T[i], d0 = (Y[i][c] - Y[i - 1][c]) / h0, d1 = (Y[i + 1][c] - Y[i][c]) / h1; if (d0 * d1 > 0) { const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0; D[i][c] = (w1 + w2) / (w1 / d0 + w2 / d1); } }
  return (t) => { t = clamp(t, T[0], T[n - 1]); let i = 0; while (i < n - 2 && t > T[i + 1]) i++; const h = T[i + 1] - T[i], u = (t - T[i]) / h, a = u * u * (3 - 2 * u), b = u * (1 - u) * (1 - u) * h, c = -u * u * (1 - u) * h;
    for (let k = 0; k < C; k++) out[k] = Y[i][k] * (1 - a) + Y[i + 1][k] * a + D[i][k] * b + D[i + 1][k] * c; return out; };
}

// CAMMINATA lenta a spada rinfoderata, sul posto: il terreno le scorre sotto a WALK.speed. Tallone, pianta, spinta della punta; il bacino sale e scende, si sposta sulla gamba che regge e gira col passo; le spalle girano al contrario.
export const WALK = { cycle: 1.34, speed: .80, stance: .64 };
const walkPose = (() => {
  const { cycle, speed, stance: ST } = WALK, C = (x) => Math.cos(x * Math.PI * 2), front = .375, back = front - speed * cycle * ST, sm = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);
  const foot = (u) => {   // u: 0 = il tallone tocca terra. Torna z, altezza dell'avampiede, tallone alzato
    u -= Math.floor(u); const pitch = u < ST ? -.30 * (1 - sm(u, 0, .10)) + .78 * Math.pow(clamp((u - .34) / (ST - .34), 0, 1), 1.7) : lerp(.78 + .22 * Math.sin(Math.min(1, (u - ST) / .1) * Math.PI / 2), -.30, sm(u, ST + .08, .985));
    if (u < ST) return [front - speed * cycle * u, Math.max(0, -Math.sin(pitch)) * .19, pitch];
    const q = (u - ST) / (1 - ST), v = -speed * cycle * (1 - ST), a = q * q * (3 - 2 * q); return [back * (1 - a) + front * a + v * q * (1 - q) * (1 - q) - v * q * q * (1 - q), .030 * Math.sin(Math.PI * q) * (.7 + q) + Math.max(0, -Math.sin(pitch)) * .19, pitch];
  };
  return (t) => { const u = t / cycle, [zr, yr, pr] = foot(u), [zl, yl, pl] = foot(u + .5), sw = C(u - .04);
    return flat({ ...STILL, h: [-.022 * C(u - .32), .034 - .017 * C(2 * (u - .33)), .0], hr: [.025, .095 * C(u), -.040 * C(u - .27)], v: [.02, -.05 * C(u), .018 * C(u - .27)], c: [.02 + .010 * C(2 * (u - .1)), -.12 * C(u - .03), .020 * C(u - .27)],
      D: [-.078, zr, yr, -.10, pr], S: [.078, zl, yl, .10, pl], R: [.0 - .30 * sw, .27, .24 - .13 * sw], n: .015 }); };
})();

// CARICA: corsa sul posto a falcate lunghe, ginocchia alte e busto avanti; la katana sta alta a destra, inclinata indietro sopra la testa. Il fendente parte da qui
const runPose = (() => {
  const cycle = .56, ST = .36, C = (x) => Math.cos(x * Math.PI * 2), S = (x) => Math.sin(x * Math.PI * 2), front = .357, back = -.427;
  const foot = (u) => { u -= Math.floor(u); if (u < ST) { const q = u / ST, pit = .97 * q * q; return [lerp(front, back, q), 0, pit]; } const q = (u - ST) / (1 - ST), a = q * q * (3 - 2 * q); return [lerp(back, front, a), .39 * Math.sin(Math.PI * q) * (1.3 - .6 * q), lerp(.97, .0, a)]; };
  return (t) => { const u = t / cycle, [zr, yr, pr] = foot(u), [zl, yl, pl] = foot(u + .5);
    return flat({ s: [-.19, .715, .333 + .022 * S(2 * u)], a: -37 + 3 * S(2 * u - .3), p: -44, h: [-.016 * C(u - .18), .168 + .038 * C(2 * (u - .18)), .05], hr: [.24, -.12 + .17 * C(u), 0], v: [.14, -.09 - .07 * C(u), 0], c: [.11, -.14 - .12 * C(u), .03],
      D: [-.08, zr, yr, -.05, pr], S: [.08, zl, yl, .05, pl], g: .75 }); };
})();

const BLADE = .80;                  // lama e fodero accorciati insieme (1 = lunghezza della tavola): cosi' la mano riesce a sfilarla tutta
const INSIDE = .065, CLEAR = INSIDE + .76 * BLADE, AX = V(.161, -.456, -.875).normalize(), MOUTH = V(.001, -.003, -.005);   // fodero del modello: asse dalla bocca alla punta
const SHIFT = -.045, LEFT = -.145;   // la guardia tocca quasi la mano destra; la sinistra sta in fondo al manico (metri lungo la lama)
const ULNAR = .50, RADIAL = .35, FLEX = .30, PALM = .75;   // quanto si piega un polso vero (verso il mignolo, verso il pollice, avanti e indietro) e quanto il manico sta in diagonale nel palmo
const SOFT = .35;                    // quanto la spallina resiste alla rotazione dell'omero
const TOE = V(0, -.154, .13);        // avampiede rispetto alla caviglia

// accorcia lama e fodero, una volta sola per modello (le copie fatte dopo sono gia' corte)
export function shorten(root) {
  const katana = root.getObjectByName('katana'), saya = root.getObjectByName('fodero'); if (katana.userData.corta) return; katana.userData.corta = true;
  const k = katana.geometry = katana.geometry.clone(), a = k.attributes.position; for (let i = 0; i < a.count; i++) { const z = a.getZ(i); if (z > .115) a.setXYZ(i, a.getX(i), a.getY(i), .115 + (z - .115) * BLADE); } katana.position.z += SHIFT;
  const f = saya.geometry = saya.geometry.clone(), b = f.attributes.position, v = V(); for (let i = 0; i < b.count; i++) { v.fromBufferAttribute(b, i); const t = Math.max(0, v.dot(AX)); v.addScaledVector(AX, t * (BLADE - 1)); b.setXYZ(i, v.x, v.y, v.z); } k.computeBoundingSphere(); f.computeBoundingSphere();
}

export function createSwordsman(root) {
  const B = {}, rest = []; root.traverse((o) => { if (o.isBone || o.name === 'presa') { B[o.name] = o; rest.push([o, o.position.clone()]); } });
  const saya = root.getObjectByName('fodero'), hip0 = B.bacino.position.clone(), mouth0 = saya.position.clone(); rest.push([saya, mouth0]);
  shorten(root);
  const arm = (s, sx) => { const up = B['gomito' + s].position.clone(), lo = B['polso' + s].position.clone(), E = V(-.551 * sx, -.834, 0).normalize(), Z = V(0, 0, 1);
    return { sx, sh: B['spalla' + s], el: B['gomito' + s], wr: B['polso' + s], sh0: B['spalla' + s].position.clone(), a: up.length(), b: lo.length(), up: up.normalize(), lo: lo.normalize(), grip: V(-.055 * sx, -.084, 0), back: V(-.35 * sx, 0, -1).normalize(),
      inv: Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(E, Z, V().crossVectors(E, Z))).invert(), hand: Q(), target: V(), pole: V(), gap: 0, tilt: 0, bend: 0 }; };
  const leg = (s) => { const up = B['ginocchio' + s].position.clone(), lo = B['piede' + s].position.clone(); return { hip: B['anca' + s], knee: B['ginocchio' + s], foot: B['piede' + s], a: up.length(), b: lo.length(), up: up.normalize(), lo: lo.normalize(), swing: 0, side: 0, gap: 0 }; };
  const R = arm('D', 1), L = arm('S', -1), RL = leg('D'), LL = leg('S');
  const eu = new THREE.Euler(), m = new THREE.Matrix4(), t1 = V(), t2 = V(), t3 = V(), t4 = V(), q1 = Q(), q2 = Q(), q3 = Q(), q4 = Q(), qHip = Q(), qBel = Q(), qChest = Q(), qi = Q(), chest = V(), blade = V(), edge = V(), grip = V(), Qs = Q(), swordRest = R.inv;
  const euler = (o, x, y, z) => o.setFromEuler(eu.set(x, y, z, 'YXZ'));
  const solve = (A, d, D, pole, u) => { const c = clamp((A.a * A.a + D * D - A.b * A.b) / (2 * A.a * D), -1, 1); u.copy(pole).addScaledVector(d, -pole.dot(d)).normalize().multiplyScalar(Math.sqrt(1 - c * c)).addScaledVector(d, c); };   // direzione del primo osso

  const frame = (o, dir, side) => { const x = V().copy(side).addScaledVector(dir, -side.dot(dir)).normalize(); return o.setFromRotationMatrix(m.makeBasis(x, dir, V().crossVectors(x, dir))); };

  // un braccio che stringe: la mano sta nel punto `at` attorno all'asse `blade`, nocche verso `edge`. Polso e mano si cercano a vicenda, bastano pochi giri
  const reach = (A, at, blade, edge, open, hilt = 1) => {
    A.target.copy(at); const inv = qi.copy(qChest).invert(), P = t1.copy(at).sub(chest).applyQuaternion(inv).clone(), bl = blade.clone().applyQuaternion(inv), ed = edge.clone().applyQuaternion(inv);
    A.pole.set(-A.sx * lerp(.45, .95, open), lerp(-.9, -.15, open), lerp(-.25, .35, open)); if (hilt < 1 && A === L) A.pole.lerp(t4.set(-A.sx * .62, -.12, -.78), 1 - hilt); A.pole.normalize();   // sul fodero il gomito va indietro
   
    const f = V(-.3 * A.sx, -.4, .8).normalize(), W = V(), d = V(), u = V(), hx = V(), hq = A.hand, S = V();
    for (let i = 0; i < 9; i++) {
      // la mano prosegue l'avambraccio. Quello che manca fra avambraccio e lama lo fanno in due: il polso (poco) e il manico, che nel palmo sta in diagonale
      const c = clamp(bl.dot(f), -1, 1), need = Math.PI / 2 - Math.acos(c), sg = Math.sign(need), n = Math.abs(need), lim = sg > 0 ? ULNAR : RADIAL, tilt = Math.min(PALM, Math.max(n * .55, n - lim)), dev = sg * (n - tilt), ef = ed.dot(f);
      hx.copy(bl).addScaledVector(f, -c).addScaledVector(ed, -.4 * hilt).addScaledVector(f, .4 * hilt * ef).normalize();   // da che parte si piega il polso: mai dal lato del filo
      const hb = t2.copy(f).multiplyScalar(Math.sin(dev)).addScaledVector(hx, Math.cos(dev)), he = t3.copy(f).multiplyScalar(Math.cos(dev)).addScaledVector(hx, -Math.sin(dev));
      t4.copy(ed).addScaledVector(hb, -ed.dot(hb)); he.applyAxisAngle(hb, clamp(Math.atan2(V().crossVectors(he, t4).dot(hb), he.dot(t4)) * .4 * hilt, -FLEX, FLEX));   // le nocche girano appena verso il filo
      A.tilt = hb.angleTo(bl); A.bend = he.angleTo(f);
      hq.setFromRotationMatrix(m.makeBasis(he, hb, t4.crossVectors(he, hb))).multiply(A.inv);
      W.copy(A.grip).applyQuaternion(hq).negate().add(P);   // dove deve stare il polso
      S.copy(A.sh0); d.copy(W).sub(S); let D = d.length(); const far = clamp(D - (A.a + A.b) * .955, 0, .075); S.addScaledVector(d.normalize(), far);   // la scapola accompagna: la spalla si sporge verso il manico
      d.copy(W).sub(S); D = d.length(); A.gap = Math.max(0, D - (A.a + A.b) * .998); D = Math.min(D, (A.a + A.b) * .998); d.normalize(); solve(A, d, D, A.pole, u); f.copy(d).multiplyScalar(D).addScaledVector(u, -A.a).normalize();
    }
    // omero: gira su se stesso perche' il gomito si pieghi dalla parte giusta; l'avambraccio poi si piega e basta, e la rotazione che manca e' quella vera del polso
    A.sh.position.copy(S); frame(q1, u, A.pole).multiply(frame(q3, A.up, A.back).invert()); q4.setFromUnitVectors(A.up, u); q1.slerp(q4, SOFT); A.sh.quaternion.copy(q1);
    t2.copy(A.lo).applyQuaternion(q1); q2.setFromUnitVectors(t2, f).multiply(q1);
    q4.copy(q2).invert().multiply(hq); const tw = 2 * Math.atan2(q4.x * A.lo.x + q4.y * A.lo.y + q4.z * A.lo.z, q4.w), half = clamp(Math.atan2(Math.sin(tw), Math.cos(tw)) * .6, -1.3, 1.3); A.twist = Math.atan2(Math.sin(tw), Math.cos(tw));
    q2.multiply(q4.setFromAxisAngle(A.lo, half)); A.el.quaternion.copy(q1).invert().multiply(q2); A.wr.quaternion.copy(q2).invert().multiply(hq);
  };
  // braccio libero lungo il fianco, che si mescola con la presa: w = 1 stringe, 0 pende
  const hang = (A, w, sw, ab, el) => {
    if (w > .999) return; const sp = A.sh.position.clone(), a = A.sh.quaternion.clone(), b = A.el.quaternion.clone(), c = A.wr.quaternion.clone();
    const dir = (sg, wide) => V(-A.sx * Math.sin(wide), -Math.cos(wide) * Math.cos(sg), Math.cos(wide) * Math.sin(sg)), u = dir(sw, ab), f = dir(sw + el, ab * .15);
    frame(q1, u, A.back).multiply(frame(q3, A.up, A.back).invert()); t2.copy(A.lo).applyQuaternion(q1); q2.setFromUnitVectors(t2, f).multiply(q1);
    A.sh.position.copy(A.sh0).lerp(sp, w); A.sh.quaternion.copy(q1).slerp(a, w); A.el.quaternion.copy(q1).invert().multiply(q2).slerp(b, w); A.wr.quaternion.identity().slerp(c, w);
  };
  const stand = (A, x, z, y, yaw, heel, sx) => {
    const fq = euler(q3, heel, yaw, 0), ank = t1.copy(TOE).applyQuaternion(fq).negate().add(t2.set(x, y, z)), inv = qi.copy(qHip).invert(); ank.sub(B.bacino.position).applyQuaternion(inv);
    const d = t2.copy(ank).sub(A.hip.position); let D = d.length(); A.gap = Math.max(0, D - (A.a + A.b) * .999); D = Math.min(D, (A.a + A.b) * .999); d.normalize();
    const pole = t3.set(Math.sin(yaw) + sx * .12, .05, Math.cos(yaw)).applyQuaternion(inv), u = V(); solve(A, d, D, pole, u); const f = t4.copy(d).multiplyScalar(D).addScaledVector(u, -A.a).normalize();
    q1.setFromUnitVectors(A.up, u); q2.setFromUnitVectors(A.lo, f); A.hip.quaternion.copy(q1); A.knee.quaternion.copy(q1).invert().multiply(q2); A.foot.quaternion.copy(q2).invert().multiply(inv).multiply(fq);
    A.swing = Math.atan2(u.z, -u.y); A.side = Math.atan2(u.x, -u.y);
  };

  // stoffa: ogni telo insegue la gamba che ha sotto, con peso e ritardo
  const cloth = {}; for (const n of ['F1', 'F2', 'B1', 'B2', 'D1', 'D2', 'S1', 'S2', 'V1', 'V2']) cloth[n] = { x: 0, v: 0 };
  let lastHip = null, push = 0, spinY = 0, lastYaw = 0;
  const swing = (n, want, dt, k = 150, c = 15) => { const o = cloth[n]; for (let left = Math.min(dt, .1); left > 1e-6; left -= 1 / 120) { const h = Math.min(left, 1 / 120); o.v += ((want - o.x) * k - o.v * c) * h; o.x += o.v * h; } return o.x; };
  const drape = (dt) => {
    const z = B.bacino.position.z, yaw = eu.setFromQuaternion(qChest, 'YXZ').y; if (lastHip === null) { lastHip = z; lastYaw = yaw; }
    if (dt > 0) { push += (clamp((z - lastHip) / dt, -2, 2) - push) * (1 - Math.exp(-dt * 14)); spinY += (clamp((yaw - lastYaw) / dt, -8, 8) - spinY) * (1 - Math.exp(-dt * 16)); } lastHip = z; lastYaw = yaw;
    const pit = eu.setFromQuaternion(qHip, 'YXZ').x, fwd = Math.max(RL.swing, LL.swing, 0), bk = Math.min(RL.swing, LL.swing, 0), set = (b, x, zr = 0) => B[b].quaternion.copy(euler(q1, x, 0, zr));
    const f = swing('F1', fwd * .98 - push * .10, dt); set('teloF1', -Math.max(f, fwd * .9)); set('teloF2', clamp(swing('F2', -f * .55 + push * -.12, dt, 90, 9) * -1, -.2, .9));
    const b = swing('B1', bk * .85 - push * .16 + pit * .5, dt); set('teloB1', -Math.min(b, bk * .7)); set('teloB2', clamp(-swing('B2', -b * .3 - push * .2, dt, 90, 9), -.5, .6));
    for (const [n, A, s] of [['D', RL, -1], ['S', LL, 1]]) { const x = swing(n + '1', A.swing * .62 - push * .16 - spinY * s * .02, dt); set('telo' + n + '1', -x, clamp(A.side * .7, -.4, .4)); set('telo' + n + '2', clamp(-swing(n + '2', -x * .45 - push * .12, dt, 90, 9), -.6, .6)); }
    set('velo1', clamp(swing('V1', push * .16, dt, 110, 11), -.05, .4), clamp(spinY * .02, -.15, .15)); set('velo2', clamp(swing('V2', push * .3, dt, 80, 8), -.08, .6), clamp(spinY * .035, -.25, .25));
  };

  const curves = Object.fromEntries(Object.entries(MOVES).map(([k, o]) => [k, curve(o.keys)])); curves.camminata = walkPose; curves.carica = runPose;
  const state = { move: 'quiete', time: 0, breath: 0, armed: false, speed: 0, lookX: 0, lookY: 0, queue: [] }, tip = V(), M = V(), dir0 = V(), dirIn = V(), dirS = V(), eIn = V(), eS = V(), up = V(0, 1, 0), fr = Q(), fr2 = Q(), Qsaya0 = Q(), out = V(), now = flat(STILL); let last = null, from = now.slice(), fade = 0, fadeT = 1;
  frame(Qsaya0, AX, V(-.03, -.89, .456)).invert();
  const across = (o, v, d) => o.copy(v).addScaledVector(d, -v.dot(d)).normalize();
  const pose = (dt) => {
    for (const [b, p] of rest) { b.position.copy(p); b.quaternion.identity(); }
    const raw = curves[state.move](state.time), mix = fade < fadeT ? THREE.MathUtils.smootherstep(fade / fadeT, 0, 1) : 1; for (let q = 0; q < now.length; q++) now[q] = mix < 1 ? lerp(from[q], raw[q], mix) : raw[q];
    const k = now, br = Math.sin(state.breath * 1.5) * .006; let i = 0; const n = () => k[i++];
    const sx = n(), sy = n(), sz = n(), a = n(), pl = n(), w = n(), hx = n(), hy = n(), hz = n();
    B.bacino.position.set(hip0.x + hx, hip0.y - hy + br * .4, hip0.z + hz); B.bacino.quaternion.copy(euler(qHip, n(), n(), n())); B.ventre.quaternion.copy(euler(q1, n(), n(), n())); qBel.copy(qHip).multiply(q1); B.petto.quaternion.copy(euler(q1, n() - br * 1.5, n(), n())); qChest.copy(qBel).multiply(q1);
    chest.copy(B.petto.position).applyQuaternion(qBel).add(t1.copy(B.ventre.position).applyQuaternion(qHip)).add(B.bacino.position);
    stand(RL, n(), n(), n(), n(), n(), -1); stand(LL, n(), n(), n(), n(), n(), 1); const open = n(), free = n(), sheathed = n(), turn = n(), mx = n(), my = n(), mz = n(), along = n(), gr = n(), gl = n(), lh = n();
    // fodero: bocca e asse a riposo seguono il bacino
    M.set(mx, my, mz).add(mouth0).applyQuaternion(qHip).add(B.bacino.position); dir0.copy(AX).applyQuaternion(qHip);
    grip.set(sx, sy + br, sz).add(B.bacino.position); if (sheathed > 0) grip.lerp(t1.copy(M).addScaledVector(dir0, -INSIDE), sheathed);
    // lama libera: piano del taglio inclinato di pl, angolo a; il filo guarda sempre dove va il colpo
    const ux = -Math.sin(pl), uy = Math.cos(pl); blade.set(ux * Math.cos(a), uy * Math.cos(a), Math.sin(a)).applyAxisAngle(up, w); edge.set(-ux * Math.sin(a), -uy * Math.sin(a), Math.cos(a)).applyAxisAngle(up, w);
    // lama nel fodero: sta sulla retta fra mano e bocca, e il fodero le va dietro
    dirIn.copy(M).sub(grip); state.pulled = dirIn.length(); state.free = free; state.inside = free <= 0; dirIn.normalize(); across(eIn, out.set(.84, -.22, .5).multiplyScalar(turn).addScaledVector(up, 1 - turn), dirIn);
    if (free < 1) { frame(fr, dirIn, eIn); frame(fr2, blade, edge); fr.slerp(fr2, free); edge.set(1, 0, 0).applyQuaternion(fr); blade.set(0, 1, 0).applyQuaternion(fr); }
    dirS.copy(dir0).lerp(dirIn, along).normalize(); across(eS, t1.copy(up).lerp(out, turn * along), dirS);
    saya.quaternion.copy(qHip).invert().multiply(frame(fr, dirS, eS).multiply(Qsaya0)); saya.position.copy(M).sub(B.bacino.position).applyQuaternion(qi.copy(qHip).invert()).sub(t1.copy(MOUTH).applyQuaternion(saya.quaternion));
    Qs.setFromRotationMatrix(m.makeBasis(edge, blade, t2.crossVectors(edge, blade))).multiply(swordRest);
    R.on = gr > .5; L.on = gl > .5; if (gr > .001) reach(R, grip, blade, edge, open, .3 + .7 * Math.max(free, turn)); hang(R, gr > .001 ? gr : 0, n(), n(), n());
    if (gl > .001) { const hilt = grip.clone().addScaledVector(blade, LEFT).addScaledVector(edge, -.013), at = M.clone().addScaledVector(dirS, .05), ax = dirS.clone().negate().lerp(blade, lh).normalize(), kn = across(V(), V(.75, -.55, .35).lerp(edge, lh), ax); reach(L, at.lerp(hilt, lh), ax, kn, open * lh, lh); } hang(L, gl > .001 ? gl : 0, n(), n(), n());
    // la katana e' figlia della mano destra: qui la si rimette dove deve stare davvero (nel fodero o nel pugno)
    q1.copy(R.sh.quaternion); t1.copy(R.el.position).applyQuaternion(q1).add(R.sh.position); q1.multiply(R.el.quaternion); t1.add(t2.copy(R.wr.position).applyQuaternion(q1)); q1.multiply(R.wr.quaternion);
    t3.copy(grip).sub(chest).applyQuaternion(qi.copy(qChest).invert()).sub(t1); q2.copy(q1).invert(); B.presa.position.copy(t3.applyQuaternion(q2)); B.presa.quaternion.copy(qChest).multiply(q1).invert().multiply(Qs); tip.copy(grip).addScaledVector(blade, .115 + .745 * BLADE + SHIFT);
    // la testa resta sull'avversario mentre il corpo gira sotto
    q2.copy(qChest).invert().multiply(euler(q3, .06 + n() + state.lookX, state.lookY, 0)); eu.setFromQuaternion(q2, 'YXZ'); const hp = clamp(eu.x, -.5, .45), hyaw = clamp(eu.y, -.95, .95), hr = clamp(eu.z, -.25, .25); B.collo.quaternion.copy(euler(q1, hp * .4, hyaw * .4, hr * .4)); B.testa.quaternion.copy(euler(q1, hp * .6, hyaw * .6, hr * .6));
    // quanto avanza: esattamente quanto arretra il piede appoggiato (anche mentre parte o si ferma), cosi' non pattina
    const low = k[20] <= k[25] ? 19 : 24, walking = state.move === 'camminata' || (state.was === 'camminata' && mix < 1); state.speed = walking && dt > 0 && last ? clamp((last[low] - k[low]) / dt, -.2, 1.4) : 0; last = [...k]; drape(dt);
  };
  const start = (name, t = .16) => { from = now.slice(); state.was = state.move; fade = 0; fadeT = t; state.move = name; state.time = name === 'camminata' ? WALK.cycle * .20 : 0; if ('armed' in (MOVES[name] || {})) state.armed = MOVES[name].armed; };
  const idle = () => (state.armed ? 'guardia' : 'quiete'), resting = () => state.move === 'guardia' || state.move === 'quiete';
  const next = () => {   // la mossa dopo; estrae o rinfodera da sola quando serve
    let name = state.queue.shift(); while (name && name === (state.armed ? 'estrazione' : 'rinfodero')) name = state.queue.shift();
    if ((name === 'fendente' || name === 'taglio') && !state.armed) { state.queue.unshift(name); name = 'estrazione'; } else if (name === 'camminata' && state.armed) { state.queue.unshift(name); name = 'rinfodero'; }
    start(name || idle(), state.move === 'camminata' || name === 'camminata' ? .45 : .16);
  };
  return {
    state, tip, blade, edge, saya: { mouth: M, dir: dirS, clear: CLEAR }, limbs: { R, L, RL, LL }, get resting() { return resting() && !state.queue.length; }, duration: (n) => (n === 'camminata' ? WALK.cycle : n === 'carica' ? .56 : MOVES[n].keys.at(-1)[0]),
    // chiede una mossa: se serve prima estrae o rinfodera da sola. 'camminata' continua finche' non si chiama stop()
    play(name) {
      if (!curves[name]) throw new Error('mossa sconosciuta: ' + name); if (name === state.move || state.queue.includes(name)) return; if (state.queue.length < 2) state.queue.push(name); if (resting() || state.move === 'camminata') next();
    },
    // passa subito a una mossa, senza coda: t = da che punto, blend = secondi di passaggio (0 = di colpo, e la stoffa riparte ferma)
    jump(name, t = 0, blend = 0) { state.queue = []; start(name, blend || 1); state.time = t; if (name === 'carica') state.armed = true; if (!blend) { last = null; fade = fadeT; lastHip = null; push = spinY = 0; for (const o of Object.values(cloth)) o.x = o.v = 0; pose(0); } },
    // tempo deciso da fuori: la mossa sta esattamente al secondo t
    hold(t, dt) { state.breath += dt; fade += dt; state.time = t; pose(dt); },
    stop() { state.queue = []; if (state.move === 'camminata') start('quiete', .45); },
    seek(name, t) { state.move = name; state.time = t; fade = fadeT; pose(0); },
    update(dt) { if (!(dt > 0)) return; state.breath += dt; state.time += dt; fade += dt; const end = this.duration(state.move); if (state.move !== 'camminata' && state.move !== 'carica' && state.time >= end) { if (MOVES[state.move].loop) { state.time %= end; if (state.queue.length) next(); } else next(); } pose(dt); },
  };
}
