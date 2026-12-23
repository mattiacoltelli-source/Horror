// Vortice di fumo con i mostri dentro (banco di prova, per la cappella): stesso fumo, stessi occhi e stesse venature del mostro del tunnel e della sala della folla.
// Coreografia: gather (si forma lontano) -> wander (vaga, occhi che si accendono e svaniscono) -> tell (silenzio: gli occhi si spengono, poi si aprono tutti insieme)
// -> charge (ti viene addosso) -> engulf (ti avvolge: sei nell'occhio del vortice) -> le anime ti dicono di andare al centro (dov'e' il sigillo, nessuno lo dice mai)
// -> release (il vortice si richiude sul sigillo in una colonna e si spegne).
// Tutto il moto delle particelle e' nello shader (nessun lavoro per particella sulla CPU): la CPU muove solo il centro del vortice, 6 mostri e qualche numero.
import * as THREE from 'three';
import { getNoiseTexture, TURB_GLSL } from './drain-presence-flow.js';
import { getMistTexture } from '../world/mist-texture.js';
import { hallLookFrag, loadSmokeLookTextures } from './smoke-look.js';
import { hallCrackFrag, loadEyeTextures } from './portal-eyes.js';
import { CROWD_PALETTES } from './hall-portal.js';

const TAU = Math.PI * 2, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const BUILD = 'v13 organico';   // mostrata nel banco di prova: serve a capire se si sta vedendo la versione nuova
export const PHASES = { gather: 0, wander: 6, tell: 15, charge: 18.2, engulf: Infinity, release: Infinity, done: Infinity };
// frasi delle anime (dall'inizio dell'abbraccio): nessuno dice mai al giocatore che al centro c'e' una via; sono loro a dirlo
export const SOUL_LINES = [
  [1.2, 'sei arrivato.'],
  [4.4, 'non abbiamo più un posto dove andare.'],
  [8.2, 'vai al centro.'],
  [11.4, 'dove la pietra è incisa.'],
  [14.8, 'da lì si esce.'],
  [21.0, 'al centro…'],
  [28.0, 'non fermarti.'],
];

const VORTEX_GLSL = `
  uniform vec3 uC, uSig, uCam; uniform vec2 uLean; uniform float uRotK, uTimeR, uR, uH, uSpin, uGrow, uEng, uFlow, uCol, uTime;
  // asse del vortice: serpeggia piano (stessa formula in JS, spine(), per tenere le figure dentro)
  vec2 spine(float h) {
    return uR * .24 * smoothstep(0.0, .35, h) * (1.0 - .75 * uEng) * (1.0 - .85 * uCol)
      * vec2(sin(h * 3.1 + uTime * .37) + .5 * sin(h * 6.7 - uTime * .61), cos(h * 2.6 - uTime * .29) + .5 * cos(h * 5.9 + uTime * .53));
  }
  // tre vortici secondari che salgono lungo la parete e arrotolano il fumo che incontrano
  vec3 eddies(vec3 p) {
    for (int j = 0; j < 3; j++) {
      float fj = float(j), eh = fract(uTimeR * (.045 + .013 * fj) + fj * .37), ea = fj * 2.2 + uSpin * (.8 + .17 * fj);
      float rad = uR * (.34 + .5 * eh), R = uR * (.16 + 1.45 * pow(eh, 1.25) + 1.5 * uEng) * .8 * mix(1.0, .3, uCol);
      vec3 n = vec3(cos(ea), 0.0, sin(ea)), tg = vec3(-n.z, 0.0, n.x), c = n * R; c.y = eh * uH * (1.0 + .5 * uCol); c.xz += spine(eh);
      vec3 d = p - c;
      float w = exp(-dot(d, d) / (rad * rad)) * smoothstep(0.0, .14, eh) * (1.0 - smoothstep(.78, 1.0, eh));
      float an = w * (2.3 + .5 * sin(uTime * .7 + fj * 2.0)), cs = cos(an), sn = sin(an), u = dot(d, tg), v = d.y;
      p += tg * (cs * u - sn * v - u); p.y += sn * u + cs * v - v;
    }
    return p;
  }
  vec3 vortexPos(float ang0, float rr, float h, float seed, float tq) {
    float prof = .16 + 1.45 * pow(h, 1.25);
    prof += 1.5 * uEng;                                  // abbracciato: il vortice e' largo anche all'altezza della camera
    // pance e strozzature che scorrono lungo l'altezza, con periodi non commensurabili
    float bulge = 1.0 + (1.0 - .5 * uEng) * (.25 * sin(h * 9.1 - uTime * .83) + .17 * sin(h * 4.3 + uTime * .47 + 1.7) + .09 * sin(h * 17.3 - uTime * 1.31));
    float R = uR * prof * mix(1.0, .3, uCol) * (1.55 - .55 * uGrow) * mix(bulge, 1.0, uCol);
    float r = R * (.30 + .70 * rr);
    float a = ang0 + uSpin * (1.5 - 1.0 * rr) + h * 2.4 - uCol * h * 3.0;   // dentro gira piu' in fretta, e si avvita verso l'alto
    a += .34 * sin(h * 6.0 - uTime * 1.1 + ang0 * 2.0) + .2 * sin(h * 13.0 + uTime * .63 + seed * 6.0);   // rotazione non uniforme: correnti che rallentano e scappano
    r *= 1.0 + (1.0 - .6 * uEng) * (.2 * sin(a - h * 3.0 + uTime * .31) + .12 * sin(2.0 * a + h * 5.0 - uTime * .53));   // silhouette asimmetrica
    vec3 p = vec3(cos(a) * r, h * uH * (1.0 + .5 * uCol), sin(a) * r);
    p.xz += spine(h);
    p.xz += uLean * (h * h) * uH * .3;
    p += turb(vec3(p.x * .5, p.y * .4, p.z * .5) + vec3(seed * 3.0), tq * .6) * (.25 + .5 * h);
    p += turb(p * 1.5 + vec3(seed * 7.0), tq * 1.3) * (.1 + .22 * h);   // secondo livello, piu' fine: i bordi si arricciano
    return uC + eddies(p);
  }`;

const SMOKE_VERT = `attribute vec4 aP, aQ; attribute vec3 aT;
  uniform vec4 uMon[8], uMonB[8]; uniform vec3 uSmoke; uniform float uVeinAmt, uAlphaK, uSize;
  varying vec2 vUv, vTm; varying float vAlpha, vErode, vSeed, vBehind, vTint, vEmb, vCore, vTile, vVn, vLod; varying vec3 vWorld, vB, vPal, vEm0, vEm1;
  uniform vec3 uEm0v, uEm1v;
  #include <fog_pars_vertex>
  ${TURB_GLSL}
  ${VORTEX_GLSL}
  void main() {
    float kind = aQ.z; int mi = int(aQ.w + .5);
    vec3 p; float scale, alpha, erode = .12, core = 0.0, vein = 0.0, emb = 0.0, lit = .1, flowK = 0.0; vec3 vel = vec3(0.0); vec4 M = vec4(0.0), MB = vec4(1.0);
    if (kind < .5) {
      // ogni particella sale lungo la spirale e si rinnova; le correnti non salgono tutte alla stessa velocita'
      float hh = fract(aP.z + uTimeR * (.03 + .035 * aP.w) + .05 * sin(uTimeR * .5 + aP.x * 2.0 + aP.w * 6.0) + .045 * sin(uTimeR * .31 + aP.x * 3.0));
      p = vortexPos(aP.x, aP.y, hh, aP.w, uTime);
      float isFlow = step(aP.w, .24) * uFlow;                // una parte del fumo scorre dal giocatore verso il sigillo: il fiume che indica la via
      float f = fract(aP.x * .159 + uTime * (.1 + .09 * aP.y));
      vec3 a0 = uCam + vec3(0.0, -.5, 0.0), a1 = uSig + vec3(0.0, .45, 0.0);
      vec3 fp = mix(a0, a1, f); float bell = sin(3.14159 * f);
      fp += turb(fp * .6 + vec3(aP.w * 9.0), uTime * .7) * .55 * bell + vec3(cos(aP.x * 7.0 + f * 9.0), .35 * sin(aP.y * 9.0), sin(aP.x * 7.0 + f * 9.0)) * .5 * bell;
      vec3 pa = vortexPos(aP.x + .07 * uRotK, aP.y, hh, aP.w, uTime);      // un passo avanti lungo la spirale: il fumo si allunga nel verso della rotazione (nastri, non macchie)
      // densita' non uniforme: grumi pieni e vuoti che attraversano la massa
      float dn = .5 + .5 * sin(p.x * 1.1 + uTime * .4 + 2.0 * sin(p.y * .9 - uTime * .7)) * sin(p.z * 1.2 - uTime * .33 + p.y * .55);
      // luce: bordi della sagoma (visti di taglio) appena schiariti, e un bagliore interno che risale
      vec2 rad = p.xz - uC.xz - spine(hh), vw = p.xz - uCam.xz; rad /= max(length(rad), .01); vw /= max(length(vw), .01);
      float edge = abs(rad.x * vw.y - rad.y * vw.x) * smoothstep(.5, 1.0, aP.y), inner = smoothstep(.55, 1.0, .5 + .5 * sin(hh * 7.0 - uTime * .9 + aP.x)) * (1.0 - aP.y);
      p = mix(p, fp, isFlow); vel = mix((pa - p) * 14.0, (fp - mix(a0, a1, fract(f - .02))) * 12.0, isFlow); flowK = mix(.95, isFlow, isFlow);
      scale = aQ.x * (.8 + 1.4 * hh) * (.7 + .6 * aP.y) * mix(1.15, .85, dn) * mix(1.0, .5, isFlow);
      alpha = aQ.y * uAlphaK * 1.2 * uGrow * smoothstep(0.0, .07, hh) * (1.0 - smoothstep(.62, 1.0, hh)) * (1.0 - .5 * uCol) * mix(mix(.4, 1.65, dn), 1.7, isFlow) * (1.0 - uCol * smoothstep(.55, .9, hh) * .4);
      core = (1.0 - aP.y) * (1.0 - .5 * hh) * .5; erode = .36 + .3 * hh + .4 * uCol; lit = .02 + .22 * isFlow + .42 * edge + .2 * inner;
    } else if (kind > 2.5) {
      // filamenti: correnti sottili (aP.x = quale, aP.y = posizione lungo il filo) che si staccano dalla parete, si allungano e vengono riassorbite
      float id = aP.x, sq = aP.y, h0 = fract(id * .618 + uTimeR * (.028 + .007 * mod(id, 3.0)));
      float h = clamp(h0 * .8 - .08 + sq * .3, 0.0, .92), peel = pow(max(0.0, sin(uTime * .27 + id * 1.9)), 2.0);
      float rr = .65 + sq * (.15 + .85 * peel) + .14 * sin(sq * 11.0 - uTime * 1.3 + id * 4.0), a0 = id * 2.4 + sq * 3.2 + .3 * sin(sq * 7.0 + uTime * .8 + id);
      p = vortexPos(a0, rr, h, fract(id * .137), uTime);
      vec3 pa = vortexPos(a0 + .22, rr, h + .012, fract(id * .137), uTime); vel = (pa - p) * 14.0; flowK = 1.0;
      p += (vec3(aP.z, fract(aP.z * 7.7), fract(aP.z * 3.1)) - .5) * .16 * uSize;
      float body = sin(3.14159 * clamp(sq, .02, .98));
      scale = aQ.x * (.35 + .65 * body);
      alpha = aQ.y * uAlphaK * 2.1 * uGrow * body * smoothstep(0.0, .1, h0) * (1.0 - smoothstep(.78, 1.0, h0)) * (1.0 - .6 * uCol);
      core = .05; erode = .28 + .34 * sq; lit = .3;
    } else if (kind > 1.5) {
      // base: fumo pesante a terra. Sei lingue di lunghezza diversa rotolano verso il centro e risalgono nella colonna; qualche accumulo si allarga di lato
      float tid = floor(aP.x * .95493), len = 1.1 + 1.5 * fract(tid * .618 + .2) + .4 * sin(uTime * .21 + tid * 2.1);
      float ta = tid * 1.0472 + .55 * sin(tid * 7.1) + uSpin * .2 + .28 * sin(uTime * .17 + tid * 3.0);
      float spread = (1.0 + 1.3 * uEng) * mix(1.0, .2, uCol), r, a, y, sq, fade;
      if (aP.w < .74) {
        sq = fract(aP.y + uTime * (.05 + .03 * fract(tid * .37)));
        float q = 1.0 - sq;
        r = uR * (.1 + len * pow(q, 1.15) * spread);
        a = ta + sq * sq * 2.9 + (aP.z - .5) * (.2 + .8 * q) + .25 * sin(sq * 9.0 + tid);
        y = .1 + 1.3 * pow(abs(sin(sq * 8.0 - uTime * .9 + tid)), 2.0) * q * (.2 + aP.z) + uSize * (.35 * sq * aP.z + 2.3 * smoothstep(.55, 1.0, sq) * (.15 + aP.z));   // in fondo risale: cuce la nebbia alla colonna
        fade = smoothstep(0.0, .14, sq) * (1.0 - smoothstep(.9, 1.0, sq));
        scale = aQ.x * (.55 + .75 * q);
      } else {
        sq = fract(aP.y + uTime * .032);
        r = uR * len * (.4 + .65 * sq) * spread;
        a = ta + (aP.z - .5) * 1.2 + .5 * sq;
        y = .12 + 1.1 * sq * fract(aP.z * 5.3);
        fade = sin(3.14159 * sq);
        scale = aQ.x * (.5 + 1.3 * sq);
      }
      p = uC + vec3(cos(a) * r, y, sin(a) * r);
      p += turb(p * .9 + vec3(tid * 3.0 + aP.z), uTime * 1.1) * (.16 + .2 * sq);
      p.y = max(p.y, .06);
      vel = (uC + vec3(cos(a + .14) * r * .92, p.y, sin(a + .14) * r * .92) - p) * 12.0; flowK = .9;
      alpha = aQ.y * uAlphaK * 1.5 * fade * uGrow * (1.0 - .6 * uCol) * (1.0 - .45 * uEng);
      core = .25; erode = .4; lit = .06 + .14 * fract(aP.z * 9.0);
    } else {
      M = uMon[mi]; MB = uMonB[mi];
      float h = clamp(aT.y / 2.1, 0.0, 1.0), lowB = 1.0 - smoothstep(.1, .62, h);
      p = M.xyz + vec3(aT.x, aT.y, aT.z) * MB.y;
      float gust = .5 + .5 * sin(uTime * .31 + MB.x * 2.0) * sin(uTime * .173 + MB.x);
      p += turb(p * .9 + vec3(MB.x), uTime * 2.4) * (.12 + .12 * gust + .5 * lowB + .35 * (1.0 - M.w));
      p.xz += uLean * .05 * h + vec2(sin(uTime * .8 + MB.x), cos(uTime * .7 + MB.x)) * .1 * h;
      p.z += MB.z * h * h * .6;                              // si protende verso il giocatore quando carica
      scale = aQ.x * (1.0 + .5 * lowB) * (.8 + .2 * M.w);
      alpha = 0.0;   // nessun corpo di fumo: le particelle sono solo il supporto delle vene (il fragment le disegna da sole)
      core = (1.0 - smoothstep(.0, .62, abs(aT.x))) * (1.0 - smoothstep(.12, .62, abs(h - .5)));
      // il fumo denso le copre a tratti: le vene affiorano e spariscono a chiazze che scorrono
      float hid = smoothstep(-.6, .5, sin(p.y * 2.6 - uTime * 1.1 + MB.x * 3.0) + .8 * sin(p.x * 2.1 + p.z * 1.7 + uTime * .7 + MB.x));
      vein = smoothstep(.2, .7, M.w) * uVeinAmt * (.15 + .85 * hid); erode = .12 + .5 * (1.0 - M.w); emb = smoothstep(.0, .25, 1.0 - M.w) * (1.0 - smoothstep(.25, .75, 1.0 - M.w)) * .8; lit = .35 * M.w;
    }
    vec4 mv = viewMatrix * vec4(p, 1.0); float depth = -mv.z;
    alpha *= (kind < .5 || kind > 1.5) ? smoothstep(.8, 2.4, depth) : smoothstep(.45, 1.7, depth);
    if (kind < .5) alpha *= mix(.65, 1.0, uEng);   // fuori dal vortice (non sei avvolto) sempre -35% di opacita'; dentro invariato   // il fumo del vortice non si addensa mai davanti alla faccia
    scale = min(scale, depth * .3);
    vec2 fv = (viewMatrix * vec4(vel, 0.0)).xy; float fl = length(fv); vec2 dir = fl > .05 ? fv / fl : vec2(0.0, -1.0);
    float spin = (aP.w - .5) * 1.7 + uTime * (.09 + .05 * sin(aP.w * 20.0));
    float ang = mix(spin, atan(dir.y, dir.x), clamp(flowK * 1.5 * clamp(fl * .8, 0.0, 1.0), 0.0, 1.0));
    float cs = cos(ang), sn = sin(ang);
    vec2 quad = position.xy * vec2(1.0 + clamp(fl * .5, 0.0, 2.4) * flowK, 1.0) * scale; vec2 off = mat2(cs, -sn, sn, cs) * quad;
    vec4 mvPosition = vec4(mv.xy + off, mv.z, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    vWorld = p + vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * off.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * off.y;
    float rt = fract(aP.w * .159 + aQ.x * 3.7 + .37);
    vTile = kind > 2.5 ? (rt < .7 ? 5.0 : 4.0) : (kind < .5 || kind > 1.5) ? (rt < .34 ? 4.0 : (rt < .68 ? 5.0 : (rt < .86 ? 1.0 : 2.0)))
                      : (core > .35 ? (rt < .4 ? 0.0 : (rt < .75 ? 3.0 : 1.0)) : (rt < .3 ? 2.0 : (rt < .55 ? 4.0 : (rt < .85 ? 5.0 : 1.0))));
    vUv = uv; vAlpha = alpha; vErode = clamp(erode, 0.0, 1.0); vSeed = fract(aP.w * 7.13 + aP.x * .159); vBehind = 0.0;
    vPal = uSmoke * (.5 + .8 * lit) * (.8 + .4 * fract(aP.w * 7.3));
    vEm0 = uEm0v; vEm1 = uEm1v; vTm = vec2(.8 + .5 * fract(aP.w * 5.0), aP.w * 240.0); vTint = .88 + .24 * fract(aP.w * 3.7); vLod = 0.0; vVn = vein; vEmb = emb; vCore = core;
    vB = (vWorld - M.xyz) / max(MB.y, .2);
    #include <fog_vertex>
  }`;

const EYE_VERT = `attribute vec4 aE; uniform vec4 uMon[8], uMonB[8]; uniform float uFog, uHush, uAll, uEyes, uMonEyes; uniform vec3 uEm0v, uEm1v;
  varying vec2 vUv, vTm; varying float vAlpha, vTw, vRage, vDis, vMid, vBehind; varying vec3 vWorld, vEm0, vEm1;
  ${TURB_GLSL}
  ${VORTEX_GLSL}
  float hs(float x) { return fract(sin(x * 12.9898 + 78.233) * 43758.5453); }
  void main() {
    vec3 head; float vis;
    if (aE.x < .5) {                                       // occhi dei mostri: sulla testa della figura
      int mi = int(aE.y + .5); vec4 M = uMon[mi], MB = uMonB[mi];
      head = M.xyz + vec3(sin(uTime * .8 + MB.x) * .1, 1.78 * MB.y, MB.z * .6 * .5); vis = MB.w * uMonEyes;
      // ogni tanto la massa li inghiotte (non quando si aprono tutti insieme)
      vis *= mix(smoothstep(-1.15, -.45, sin(uTime * 1.3 + aE.y * 2.1) + sin(uTime * .71 + aE.y * 4.4)), 1.0, uAll);
    } else {                                               // occhi liberi: compaiono in un punto del vortice, si spostano con lui, svaniscono; al ciclo dopo sono altrove
      float cyc0 = uTime * aE.z + (aE.x - 1.0), cyc = floor(cyc0), life = cyc0 - cyc;
      float s1 = hs(cyc * 7.31 + aE.y * 91.7), s2 = hs(cyc * 3.17 + aE.y * 17.3), s3 = hs(cyc * 5.51 + aE.y * 41.9);
      head = vortexPos(s1 * 6.2832, .3 + .7 * s2, .07 + .86 * clamp(aE.y + (s3 - .5) * 1.3 / 32.0, 0.0, 1.0), aE.y, uTime);   // ogni occhio ha la sua fascia d'altezza: sempre distribuiti lungo tutto il vortice
      float bl = 1.0 - (1.0 - smoothstep(.0, .035, abs(life - .62))) * .0;
      vis = smoothstep(.0, .035, life) * (1.0 - smoothstep(.17, .3, life)) * (.55 + .45 * smoothstep(.0, .05, abs(sin(life * 90.0 + aE.y * 20.0)) - .05));   // si accende, esita (sfarfalla), svanisce
      vis = mix(vis, 1.0, uAll) * (1.0 - uHush) * uEyes * uGrow;
    }
    vec4 mv = viewMatrix * vec4(head, 1.0); float depth = -mv.z;
    float sep = (.1 + depth * .007) * aE.w, W = sep * 8.4, H = W * .599;
    mv.xy += position.xy * vec2(W, H) + vec2(0.0, .074 * H);
    gl_Position = projectionMatrix * mv;
    vUv = uv; vTw = W / 768.0; vWorld = head; vBehind = 0.0; vEm0 = uEm0v; vEm1 = uEm1v; vMid = .36; vTm = vec2(1.0, aE.y * 240.0);
    float k = clamp((10.0 - distance(cameraPosition, head)) / 7.5, 0.0, 1.0); vRage = clamp(.04 + .3 * k * k * (3.0 - 2.0 * k), 0.0, 1.0);
    vDis = (1.0 - vis) * .7;
    float fog = mix(1.0, exp(-pow(uFog * depth, 2.0)), .55);
    vAlpha = clamp(vis, 0.0, 1.0) * fog * smoothstep(.5, 1.4, depth) * (.5 + .4 * smoothstep(10.0, 32.0, depth));
  }`;

// Le vene dei mostri vengono disegnate senza il corpo di fumo: niente scarto per alpha bassa, maschera morbida dal bordo del batuffolo, opacita' delle sole vene.
function veinOnly(f) {
  const sw = (a, b) => { if (!f.includes(a)) throw new Error('vortex vein patch: ' + a.slice(0, 40)); f = f.replace(a, b); };
  sw('if (a * va < .012) discard;', 'if (a * va < .012 && vVn < .004) discard;');
  sw('float inside = smoothstep(.1, .45, aF), msk = inside * ends * vVn;', 'float inside = 1.0 - smoothstep(.26, .5, length(vUv - .5)), msk = inside * ends * vVn;');
  sw('aF = max(aF, min(vk * .9, aF * 2.2));', 'aF = max(aF, vk * .8);');
  return f;
}
export function createSmokeVortex({ scene, lowQuality = false, palette = 'abisso', gain = .13, alphaK = .2475, size = 1, params = {} } = {}) {
  const low = lowQuality || !!globalThis.__lowQ;
  const pal = CROWD_PALETTES.find((p) => p.name === palette) || CROWD_PALETTES[0];
  const SZ = size, NV = Math.round((low ? 700 : 1900) * (SZ > 1 ? 1.5 : 1)), NM = low ? 4 : 6, MP = low ? 34 : 56, NF = Math.round((low ? 16 : 32) * SZ), NS = Math.round(NV * .17), RIB = low ? 5 : 7, RSEG = low ? 26 : 48, NR = RIB * RSEG, NC = NV - NS - NR;   // base e filamenti vengono dallo stesso totale: nessuna particella in piu'
  const group = new THREE.Group(); group.name = 'vortice-di-fumo'; scene.add(group);
  const A = { group, t: 0, phase: 'gather', ready: false, line: '', lineK: 0, sigGlow: 0, fogBoost: 0, eng: 0, tE: -1, tR: -1, done: false, C: new THREE.Vector3(), sigil: new THREE.Vector3(0, 0, -10), walkSpeedK: 1, snd: { x: 0, y: 3, z: 0, level: 0, wind: 0, souls: 0, rot: 1 }, eyesOpen: false, rotK: params.rotK ?? 1, stats: { particles: NV + NM * MP, eyes: NM + NF } };
  A.tune = { radius: 1, height: 1, rise: 1 };   // ritocchi del banco di prova (Creature Lab): 1 = vortice originale
  let timeR = 0; let seed = 4421; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

  // ---- particelle: vortice + mostri ----
  const aP = [], aQ = [], aT = [];
  { const list = [];
    for (let i = 0; i < NC; i++) { const rr = Math.sqrt(rnd()), h = Math.pow(rnd(), .85); list.push([[rnd() * TAU, rr, h, rnd()], [(.6 + .5 * rnd()) * (low ? 1.5 : 1) * SZ, (.17 + .09 * rnd()) * (low ? 1.7 : 1), 0, 0]]); }
    for (let i = 0; i < NS; i++) list.push([[rnd() * TAU, rnd(), rnd(), rnd()], [(.6 + .45 * rnd()) * (low ? 1.45 : 1) * SZ * .72, (.17 + .08 * rnd()) * (low ? 1.5 : 1), 2, 0]]);
    for (let k = 0; k < RIB; k++) for (let j = 0; j < RSEG; j++) list.push([[k, (j + rnd() * .6) / RSEG, rnd(), rnd()], [(.46 + .2 * rnd()) * (low ? 1.4 : 1) * SZ, (.17 + .07 * rnd()) * (low ? 1.6 : 1), 3, 0]]);
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    for (const [pp, qq] of list) { aP.push(...pp); aQ.push(...qq); aT.push(0, 0, 0); }
  }
  // sagoma del mostro (come nella sala: testa piccola, spalle, busto, braccia lungo i fianchi, e in basso fumo che si sfilaccia); y 0..2.1
  const body = [];
  { const n = MP, nh = Math.round(n * .14), nt = Math.round(n * .34), na = Math.round(n * .26), nl = n - nh - nt - na;
    for (let k = 0; k < nh; k++) { const a = rnd() * TAU, r = .12 * Math.sqrt(rnd()), y = 1.78 + (rnd() - .5) * .26; body.push([Math.cos(a) * r, y, Math.sin(a) * r * .8, .17 + .04 * rnd()]); }
    for (let k = 0; k < nt; k++) { const y = .75 + 1.0 * rnd(), w = .22 + .16 * sstep(.75, 1.7, y), a = rnd() * TAU, r = w * Math.sqrt(rnd()); body.push([Math.cos(a) * r, y, Math.sin(a) * r * .55, .27 + .1 * rnd()]); }
    for (let k = 0; k < na; k++) { const s = k % 2 ? 1 : -1, y = .4 + 1.2 * rnd(); body.push([s * (.34 + .06 * Math.sin(y * 3)), y, (rnd() - .5) * .16, .2 + .07 * rnd()]); }
    for (let k = 0; k < nl; k++) { const y = .75 * rnd(), a = rnd() * TAU, r = (.12 + .32 * (1 - y / .75)) * Math.sqrt(rnd()); body.push([Math.cos(a) * r, y, Math.sin(a) * r * .8, .3 + .12 * rnd()]); } }
  for (let m = 0; m < NM; m++) for (let k = 0; k < MP; k++) { const b = body[k % body.length]; aP.push(rnd() * TAU, 0, 0, rnd()); aQ.push(b[3], (.12 + .09 * rnd()) * 1.15 * (low ? 1.2 : 1), 1, m); aT.push(b[0], b[1], b[2]); }
  // i mostri vanno per primi: cosi' basta accorciare instanceCount per togliere solo particelle di fumo del vortice (A.setDetail)
  { const nV = NV, mv = (arr, stride) => { const head = arr.slice(0, nV * stride), tail = arr.slice(nV * stride); arr.length = 0; arr.push(...tail, ...head); }; mv(aP, 4); mv(aQ, 4); mv(aT, 3); }
  const plane = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry(); geo.index = plane.index; geo.setAttribute('position', plane.attributes.position); geo.setAttribute('uv', plane.attributes.uv);
  geo.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(aP), 4)); geo.setAttribute('aQ', new THREE.InstancedBufferAttribute(new Float32Array(aQ), 4)); geo.setAttribute('aT', new THREE.InstancedBufferAttribute(new Float32Array(aT), 3));
  geo.instanceCount = NV + NM * MP;
  const nMon = NM * MP;

  const mist = getMistTexture(), noise = getNoiseTexture();
  const shared = {
    uC: { value: new THREE.Vector3() }, uSig: { value: A.sigil }, uCam: { value: new THREE.Vector3() }, uLean: { value: new THREE.Vector2() },
    uRotK: { value: 1 }, uTimeR: { value: 0 }, uR: { value: 2.1 * SZ }, uH: { value: 10.0 * SZ }, uSpin: { value: 0 }, uGrow: { value: 0 }, uEng: { value: 0 }, uFlow: { value: 0 }, uCol: { value: 0 }, uTime: { value: 0 },
    uMon: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uMonB: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 1, 0, 1)) },
    uEm0v: { value: new THREE.Vector3(...pal.em0) }, uEm1v: { value: new THREE.Vector3(...pal.em1) },
  };
  const smoke = pal.smoke.map((v) => v * gain);
  const smokeMat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uMap: { value: mist }, uNoise: { value: noise }, uAtlas: { value: null }, uVein: { value: null }, uPortal: { value: new THREE.Vector4(0, 0, 1e4, 1) }, uAx: { value: new THREE.Vector2(1, 1) }, uAlphaK: { value: alphaK }, uSmoke: { value: new THREE.Vector3(...smoke) }, uVeinAmt: { value: 0 } }]),
    transparent: true, depthWrite: false, depthTest: true, fog: true, vertexShader: SMOKE_VERT,
    fragmentShader: `uniform sampler2D uMap, uNoise; uniform float uTime; varying vec2 vUv; varying float vAlpha, vErode, vSeed; varying vec3 vPal; #include <fog_pars_fragment>
      void main() { float c = texture2D(uNoise, vUv * .7 + vec2(vSeed * 7.1, vSeed * 3.3) + vec2(uTime * .03, -uTime * .045)).r; float a = texture2D(uMap, vUv).a * smoothstep(vErode - .28, vErode + .22, c * .8 + .3); if (a * vAlpha < .004) discard; gl_FragColor = vec4(vPal * 2.5, a * vAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  // uniformi condivisi: stessi oggetti (non copie) tra i due materiali
  for (const k of Object.keys(shared)) smokeMat.uniforms[k] = shared[k];
  smokeMat.uniforms.uSize = { value: SZ };
  const veinU = smokeMat.uniforms.uVeinAmt;
  const mesh = new THREE.Mesh(geo, smokeMat); mesh.name = 'fumo-vortice'; mesh.frustumCulled = false; mesh.renderOrder = 6; group.add(mesh);

  // ---- occhi: monsters + liberi ----
  const eE = [];
  for (let m = 0; m < NM; m++) eE.push(0, m, 0, 1.0);
  for (let i = 0; i < NF; i++) eE.push(1 + ((i * .618034) % 1), (i * 7 % NF + .5) / NF, .072 + .012 * rnd(), .62 + .5 * rnd());   // x = 1 + fase: gli occhi accesi in ogni momento sono distribuiti in tutte le fasce d'altezza
  const eg = new THREE.InstancedBufferGeometry(); eg.index = plane.index; eg.setAttribute('position', plane.attributes.position); eg.setAttribute('uv', plane.attributes.uv);
  eg.setAttribute('aE', new THREE.InstancedBufferAttribute(new Float32Array(eE), 4)); eg.instanceCount = eE.length / 4;
  const eyeU = { uEye: { value: null }, uCrk: { value: null }, uNoise: { value: noise }, uPortal: { value: new THREE.Vector4(0, 0, 1e4, 1) }, uAx: { value: new THREE.Vector2(1, 1) }, uFog: { value: .04 }, uHush: { value: 0 }, uMonEyes: { value: .3 }, uAll: { value: 0 }, uEyes: { value: 1 } };
  for (const k of Object.keys(shared)) eyeU[k] = shared[k];
  const eyeMat = new THREE.ShaderMaterial({ uniforms: eyeU, transparent: true, depthWrite: false, depthTest: true, fog: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: EYE_VERT, fragmentShader: hallCrackFrag() });
  const eyes = new THREE.Mesh(eg, eyeMat); eyes.name = 'occhi-vortice'; eyes.frustumCulled = false; eyes.renderOrder = 6.5; eyes.visible = false; group.add(eyes);

  // ---- mostri (CPU: 6 posizioni) ----
  const mons = Array.from({ length: NM }, (_, i) => ({ th: i / NM * TAU + rnd(), rho: .5 + .3 * rnd(), w: (.35 + .3 * rnd()) * (i % 2 ? -1 : 1), off: i * 2.3 + rnd() * 3, per: 9 + 5 * rnd(), ph: rnd() * 40, sc: .95 + .25 * rnd(), vis: 0, body: 0, hy: rnd() }));

  // ---- stato ----
  const camXZ = new THREE.Vector2(), tmp = new THREE.Vector3();
  const centre = new THREE.Vector2(), vel = new THREE.Vector2(); let spin = 0, spinRate = 1, chargeSpeed = 0, grow = 0, cam0 = null, hush = 0, all = 0, sigGlow = 0, flow = 0, col = 0, eng = 0, colT = 0, lineIdx = -1, lastLine = '';
  const path = (t, c0) => {   // percorso di avvicinamento: ondeggia davanti alla navata, poi si ferma a distanza
    const s = sstep(PHASES.wander, PHASES.tell - 1, t), k = .5 + .5 * sstep(0, 8, t);   // somma di oscillazioni non commensurabili: mai due passaggi uguali
    const x = c0.x + k * (3.0 * Math.sin(t * .33) + 1.5 * Math.sin(t * .71 + 1.3) + .8 * Math.sin(t * 1.37 + .4)), z = lerp(c0.z - 27, c0.z - 14, s) + 1.3 * Math.sin(t * .47 + .8) + .6 * Math.sin(t * 1.13);
    return [x, z];
  };
  const spineAt = new THREE.Vector2(), spine = (h, t) => {   // come spine() nello shader
    const k = shared.uR.value * .24 * sstep(0, .35, h) * (1 - .75 * eng) * (1 - .85 * col);
    spineAt.set((Math.sin(h * 3.1 + t * .37) + .5 * Math.sin(h * 6.7 - t * .61)) * k, (Math.cos(h * 2.6 - t * .29) + .5 * Math.cos(h * 5.9 + t * .53)) * k);
  };
  A.setSigil = (x, y, z) => A.sigil.set(x, y, z);
  A.reset = (camera) => {
    A.t = 0; A.phase = 'gather'; A.done = false; A.tE = A.tR = -1; lineIdx = -1; A.line = ''; A.lineK = 0; spin = 0; grow = 0; hush = all = sigGlow = flow = col = eng = 0; chargeSpeed = 0; colT = 0;
    cam0 = new THREE.Vector3().copy(camera.position); const [x, z] = path(0, cam0); centre.set(x, z); vel.set(0, 0);
    for (const m of mons) { m.vis = 0; m.body = 0; }
    sync(camera, 0);
  };
  A.skip = (camera) => {   // salta alla fase successiva
    const order = ['gather', 'wander', 'tell', 'charge', 'engulf', 'release'];
    const i = order.indexOf(A.phase);
    if (i < 0 || i >= order.length - 1) return;
    const nx = order[i + 1];
    if (nx === 'engulf') { centre.set(camera.position.x, camera.position.z); begin('engulf'); } else if (nx === 'release') begin('release'); else { A.t = PHASES[nx]; A.phase = nx; }
  };
  function begin(ph) { A.phase = ph; if (ph === 'engulf') A.tE = A.t; if (ph === 'release') { A.tR = A.t; colT = 0; } }

  function sync(camera, dt) {
    shared.uTime.value = A.t; shared.uRotK.value = A.rotK; timeR += dt * A.rotK * A.tune.rise; shared.uTimeR.value = timeR; shared.uCam.value.copy(camera.position);
    shared.uC.value.set(centre.x, 0, centre.y); A.C.set(centre.x, 0, centre.y);
    shared.uSpin.value = spin; shared.uGrow.value = grow; shared.uEng.value = eng; shared.uFlow.value = flow; shared.uCol.value = col; shared.uLean.value.set(clamp(-vel.x * .22, -2.2, 2.2), clamp(-vel.y * .22, -2.2, 2.2));
    eyeU.uHush.value = hush; eyeU.uAll.value = all; veinU.value = .5 * sstep(0, 1, grow);
    A.sigGlow = sigGlow; A.fogBoost = eng * .055 * (1 - col * .8); A.eng = eng;
  }
  A.prepare = async (renderer, camera, { compile = true } = {}) => {
    const [look, eyeT] = await Promise.all([loadSmokeLookTextures().catch(() => null), loadEyeTextures().catch(() => null)]);
    renderer.initTexture?.(mist); renderer.initTexture?.(noise);
    if (look) { smokeMat.uniforms.uAtlas.value = look.atlas; smokeMat.uniforms.uVein.value = look.veins; renderer.initTexture?.(look.atlas); renderer.initTexture?.(look.veins); smokeMat.fragmentShader = veinOnly(hallLookFrag()); smokeMat.needsUpdate = true; A.look = true; }
    if (eyeT) { eyeU.uEye.value = eyeT[0]; eyeU.uCrk.value = eyeT[1]; renderer.initTexture?.(eyeT[0]); renderer.initTexture?.(eyeT[1]); eyes.visible = true; A.eyesTex = true; }
    if (compile) try { await (renderer.compileAsync ? renderer.compileAsync(group, camera, scene) : renderer.compile(group, camera, scene)); } catch (e) { console.warn(e.message); }
    A.ready = true;
  };

  // Dettaglio 0.3..1: se il telefono e' in sofferenza si disegna solo una parte delle particelle di fumo (sono tantissime e sovrapposte: costo di riempimento).
  // La densita' totale resta quasi la stessa: meno particelle, ciascuna un po' piu' piena. I mostri non cambiano.
  A.detail = 1;
  A.setDetail = (k) => {
    k = Math.min(1, Math.max(.3, k)); if (Math.abs(k - A.detail) < .01) return; A.detail = k;
    geo.instanceCount = nMon + Math.round(NV * k); smokeMat.uniforms.uAlphaK.value = alphaK * (1 + .45 * (1 - k));
  };
  A.update = (dt, camera) => {
    if (!cam0) A.reset(camera);
    A.t += dt; const t = A.t;
    camXZ.set(camera.position.x, camera.position.z);
    // ---- fasi ----
    if (A.phase === 'gather' && t >= PHASES.wander) A.phase = 'wander';
    if (A.phase === 'wander' && t >= PHASES.tell) A.phase = 'tell';
    if (A.phase === 'tell' && t >= PHASES.charge) A.phase = 'charge';
    const px0 = centre.x, pz0 = centre.y;
    if (A.phase === 'gather' || A.phase === 'wander' || A.phase === 'tell') {
      const [x, z] = path(Math.min(t, PHASES.tell), cam0); const k = 1 - Math.exp(-dt * (1.3 + .5 * Math.sin(t * .8)));
      centre.x += (x - centre.x) * k; centre.y += (z - centre.y) * k;
    } else if (A.phase === 'charge') {
      const d = centre.distanceTo(camXZ), tc = t - PHASES.charge;
      chargeSpeed = Math.min(15, chargeSpeed + dt * (3 + 6 * tc)); const step = Math.min(d, chargeSpeed * dt * (1 + .22 * Math.sin(tc * 3.1) + .12 * Math.sin(tc * 7.3)));   // a ondate, non costante
      const ux = (camXZ.x - centre.x) / Math.max(d, .01), uz = (camXZ.y - centre.y) / Math.max(d, .01), wv = Math.sin(tc * 2.3) * Math.min(1, d / 6) * .55;   // si avvicina serpeggiando
      centre.x += (ux - uz * wv) * step; centre.y += (uz + ux * wv) * step;
      if (d < 2.4) begin('engulf');
    } else if (A.phase === 'engulf') {
      const k = 1 - Math.exp(-dt * 2.2); centre.x += (camXZ.x + .6 * Math.sin(t * .6) + .3 * Math.sin(t * 1.7) - centre.x) * k; centre.y += (camXZ.y + .6 * Math.cos(t * .47) + .3 * Math.sin(t * 1.3) - centre.y) * k;   // segue il giocatore dovunque vada
      if (camXZ.distanceTo(tmp2.set(A.sigil.x, A.sigil.z)) < 1.8 && t - A.tE > 4) begin('release');
    } else if (A.phase === 'release') {
      colT += dt; const k = 1 - Math.exp(-dt * 1.8); centre.x += (A.sigil.x - centre.x) * k; centre.y += (A.sigil.z - centre.y) * k;
      if (colT > 9.5) { A.phase = 'done'; A.done = true; }
    }
    vel.set((centre.x - px0) / Math.max(dt, 1e-3), (centre.y - pz0) / Math.max(dt, 1e-3));
    // ---- parametri continui ----
    if (A.phase === 'gather') grow = Math.min(1, t / 5.5);
    else if (A.phase === 'release') grow = colT > 4.5 ? Math.max(0, grow - dt * .22) : 1;
    else if (A.phase === 'done') grow = Math.max(0, grow - dt * .3);
    else grow = 1;
    const rate = { gather: .9, wander: 1.15, tell: .3, charge: 2.6, engulf: 1.9, release: 3.2, done: .6 }[A.phase];
    spinRate += (rate * A.rotK * (1 + .22 * Math.sin(t * .37) + .12 * Math.sin(t * .91 + 1)) - spinRate) * (1 - Math.exp(-dt * 1.4)); spin += spinRate * dt;
    shared.uR.value = 2.1 * SZ * A.tune.radius * (1 + .12 * Math.sin(t * .4) + .07 * Math.sin(t * 1.1 + 2)); shared.uH.value = 10 * SZ * A.tune.height * (1 + .06 * Math.sin(t * .29 + 1));
    eng += ((A.phase === 'engulf' ? 1 : A.phase === 'release' ? 1 - sstep(0, 2.6, colT) : 0) - eng) * (1 - Math.exp(-dt * (A.phase === 'engulf' ? 1.1 : 1.6)));
    col = A.phase === 'release' ? sstep(0, 5, colT) : A.phase === 'done' ? 1 : 0;
    // occhi: nel 'tell' si spengono tutti, poi si aprono insieme e restano fissi su di te
    const tt = t - PHASES.tell; hush = A.phase === 'tell' ? sstep(0, .5, tt) * (1 - sstep(1.7, 1.75, tt)) : 0; all = A.phase === 'tell' ? sstep(1.75, 1.95, tt) : A.phase === 'charge' ? 1 : A.phase === 'engulf' ? 1 - sstep(.5, 3.5, t - A.tE) * .55 : 0;
    eyeU.uMonEyes.value = A.phase === 'charge' || A.phase === 'engulf' ? .75 : .3;
    eyeU.uEyes.value = A.phase === 'release' || A.phase === 'done' ? 1 - sstep(0, 3.5, colT) : 1;
    // ---- le anime ----
    let text = '', k = 0;
    if (A.phase === 'engulf' && A.tE >= 0) {
      const te = t - A.tE; for (let i = SOUL_LINES.length - 1; i >= 0; i--) if (te >= SOUL_LINES[i][0]) { text = SOUL_LINES[i][1]; k = sstep(0, .9, te - SOUL_LINES[i][0]) * (1 - sstep(3.4, 4.6, te - SOUL_LINES[i][0])); lineIdx = i; break; }
      // dopo 'vai al centro' il fumo scorre verso il sigillo e il sigillo si accende
      flow = Math.max(flow, sstep(8.2, 11.5, te)); sigGlow = Math.max(sigGlow, sstep(9.5, 14, te) * .8);
      if (te >= 28) { const lt = (te - 28) % 6; text = Math.floor((te - 28) / 6) % 2 ? 'non fermarti.' : 'al centro…'; k = sstep(0, .9, lt) * (1 - sstep(3.4, 4.6, lt)); }
    } else { flow = Math.max(0, flow - dt * .35); }
    if (A.phase === 'release') { sigGlow = Math.min(1, sigGlow + dt * .35); flow = Math.max(0, flow - dt * .5); if (colT > 1.2 && colT < 5) { text = 'ora.'; k = sstep(1.2, 2, colT) * (1 - sstep(3.6, 5, colT)); } }
    if (A.phase === 'done') { sigGlow = Math.max(.55, sigGlow - dt * .05); flow = 0; }
    A.line = text; A.lineK = k;
    // ---- mostri ----
    const eg = A.phase === 'charge' || A.phase === 'engulf';
    mons.forEach((m, i) => {
      // corpo (M.w): quasi assente finche' il vortice vaga; compare, molto tenue, solo quando ti avvolge. occhi (MB.w): a turno, poi tutti.
      const cyc = ((t + m.off) % m.per) / m.per, cycVis = sstep(.05, .22, cyc) * (1 - sstep(.55, .75, cyc)) * (A.phase === 'gather' ? sstep(3.5, 6, t) : 1);
      const wantEye = A.phase === 'release' ? 1 - sstep(.3, 3.2, colT) : A.phase === 'done' ? 0 : eg ? 1 : A.phase === 'tell' ? cycVis * (1 - hush) : cycVis;
      const wantBody = A.phase === 'engulf' ? .85 : A.phase === 'charge' ? .5 : 0;
      m.vis += (wantEye - m.vis) * (1 - Math.exp(-dt * 2.2)); m.body += (wantBody - m.body) * (1 - Math.exp(-dt * 1.2));
      m.th += (.5 + .12 * (i % 3)) * spinRate * dt * (A.phase === 'tell' ? .3 : 1);   // girano con la spirale, non camminano
      let rho = shared.uR.value * (.22 + 1.2 * .32 + 1.5 * eng) * (.7 + .4 * m.rho) * lerp(1, .3, col);
      if (A.phase === 'engulf' && A.tE >= 0) { const te = t - A.tE; if (i === 0) rho = lerp(rho, 1.4, sstep(5, 9, te) * (.5 + .5 * Math.sin(te * .6))); }   // uno si avvicina troppo
      const hy = (A.phase === 'engulf' || A.phase === 'release' ? .3 : .6) + m.hy * (A.phase === 'engulf' || A.phase === 'release' ? 2.6 * SZ : 6.5 * SZ) + Math.sin(t * .35 + m.ph) * .4;   // in volo dentro il vortice, a quote diverse
      spine(hy / shared.uH.value, t);
      m.x = centre.x + spineAt.x + Math.cos(m.th) * rho; m.z = centre.y + spineAt.y + Math.sin(m.th) * rho;
      shared.uMon.value[i].set(m.x, hy, m.z, m.body);
      shared.uMonB.value[i].set(m.ph, m.sc, A.phase === 'charge' ? .8 : A.phase === 'engulf' ? .4 : 0, m.vis);
    });
    {   // stato per il suono: livello, vento, anime, giri (il vortice e' una sorgente nello spazio; il livello segue la regia)
      const ph = A.phase, tc = t - PHASES.charge, te = A.tE >= 0 ? t - A.tE : 0;
      const level = ph === 'gather' ? .35 * grow : ph === 'wander' ? .5 : ph === 'tell' ? .45 * (1 - hush) + .45 * all : ph === 'charge' ? .6 + .4 * Math.min(1, tc / 3) : ph === 'engulf' ? 1 : ph === 'release' ? 1 - sstep(0, 7, colT) : 0;
      const wind = ph === 'gather' ? .25 * grow : ph === 'wander' ? .35 : ph === 'tell' ? .2 : ph === 'charge' ? .7 : ph === 'engulf' ? .9 : ph === 'release' ? .9 * (1 - sstep(0, 6, colT)) : 0;
      const souls = ph === 'engulf' ? sstep(0, 3, te) : ph === 'release' ? 1 - sstep(0, 4, colT) : ph === 'charge' ? .3 * sstep(0, 3, tc) : 0;
      A.snd.x = centre.x; A.snd.y = 3; A.snd.z = centre.y; A.snd.level = level; A.snd.wind = wind; A.snd.souls = souls; A.snd.rot = spinRate;
      A.eyesOpen = ph === 'tell' && all > .5;
    }
    sync(camera, dt);
  };
  const tmp2 = new THREE.Vector2();
  A.dispose = () => { scene.remove(group); geo.dispose(); eg.dispose(); smokeMat.dispose(); eyeMat.dispose(); };
  A.debug = { shared, eyeU, smokeMat, eyeMat, mons, mesh, eyes };
  return A;
}
