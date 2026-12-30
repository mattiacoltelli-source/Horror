// L'ECLISSI (tutte le versioni; ?eclissi=0 la spegne; prova in labs/eclissi): disegnato il Pac-Man, il soffitto della sala si smonta e sopra c'e' l'universo.
// Il mostro e' una testa 3D grande come una luna (pacman-beast.js) che si muove con peso e sguardo (pacman-act.js); i fantasmi salgono fin dentro la sua bocca.
// Se il modello non si carica resta quello di prima, disegnato nello shader del cielo (tutto il codice con uShow).
// Stessa interfaccia del gate di hall-pacman.js (onHold / update / reset / prepare), cosi' si innesta sul portale senza toccarlo.
import * as THREE from 'three';
import { createPacmanSigil } from './pacman-sigil.js';
import { createSmokePuffs } from '../world/smoke-puffs.js';
import { createPacmanVanish } from './pacman-vanish.js';
import { MAW_GLSL } from './pacman-maw.js';
import { createPacmanBeast } from '../world/pacman-beast.js';
import { createPacmanAct, ACT } from './pacman-act.js';

export const ECLIPSE = { elev: .54, radius: .185, lookUp: .36, ceilY: 6, open: 9, arrive: 7, appear: 5, feedAt: 14, seconds: 10, slow: 1.8, vanish: 6, dist: 24, mouthAx: 4.36, smokeDraw: true, drawAt: 5.8 };   // smokeDraw: prima si apre il tetto, poi si disegna il mostro nel cielo con il fumo   // mouthAx: verso della bocca nel piano del cielo (4.71 = dritto in giu')

const AIM = .11;   // quanto a destra del portale si guarda (radianti): il portale resta un filo a sinistra
const SPOTS = 22;   // punti in cui nascono le volute: gli stessi per il fumo e per la sagoma
const SKY_VERT = `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); }`;   // sempre centrato su chi guarda
const SKY_FRAG = `precision highp float;
  uniform float uTime, uOpen, uShow, uMouth, uRad, uSuck, uFlow, uT, uMode, uPull, uSwirl; uniform vec3 uC; uniform vec3 uSpot[SPOTS]; varying vec3 vDir;
  uniform vec4 uEye; uniform float uPup;   // occhio (versione solida): apertura delle palpebre, sguardo x/y, intensita'; larghezza della pupilla
  float h3(vec3 p) { p = fract(p * .3183099 + vec3(.1, .2, .3)); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float vn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
  uniform float uTurn;   // di quanto la testa si e' girata verso chi guarda
  uniform float uAim;    // piccola rotazione del muso verso cio' che sta aspirando
#ifdef SOLIDO
MAW_SOURCE
#endif
  float stars(vec3 d, float scale, float th) { vec3 p = d * scale, i = floor(p); float h = h3(i); if (h < th) return 0.;
    vec3 o = vec3(h3(i + 1.3), h3(i + 4.7), h3(i + 8.9)) * .6 + .2; float m = (h - th) / (1. - th);
    return smoothstep(.22, .0, length(p - i - o)) * (.25 + .75 * m * m) * (.85 + .15 * sin(uTime * (1. + 3. * m) + h * 40.)); }
  void main() {
    vec3 d = normalize(vDir);
    if (uSwirl > .001) { float r0 = acos(clamp(dot(d, uC), -1., 1.)), an = uSwirl * exp(-r0 * 2.6), cs = cos(an); d = normalize(d * cs + cross(uC, d) * sin(an) + uC * dot(uC, d) * (1. - cs)); }   // il cielo si avvita attorno alla gola
    // nebulosa fredda, piu' densa dietro il punto in cui passa il mostro: e' lei che lo fa leggere
    float n = fbm(d * 3.1 + 4.), n2 = fbm(d * 6.5 + vec3(0., uTime * .006, 0.)), back = pow(max(dot(d, uC), 0.), 14.);
    float neb = smoothstep(.38, .78, n) * (.35 + .65 * n2) + back * (.45 + .9 * n2 * n);
    vec3 col = vec3(.004, .005, .010) + mix(vec3(.030, .026, .062), vec3(.045, .070, .095), n2) * neb;
    col += vec3(.75, .8, .95) * (stars(d, 90., .965) + .55 * stars(d, 190., .955)) * (1. + .6 * neb);
    // il Pac-Man: sagoma di profilo nel piano tangente, bocca verso il basso a sinistra (verso la sala)
    float front = dot(d, uC);
    if ((uShow > .001 || uFlow > .001) && front > .5) {
      vec3 R = normalize(cross(uC, vec3(0., 1., 0.))), U = cross(R, uC);
      vec2 q = vec2(dot(d, R), dot(d, U)) / front / uRad;
      q = mat2(cos(uAim), -sin(uAim), sin(uAim), cos(uAim)) * q;
      float ax = MOUTH_AX; vec2 m = vec2(cos(ax), sin(ax)), k = vec2(-m.y, m.x);
      vec2 p = vec2(dot(q, m), dot(q, k));                       // x lungo la bocca, y verso il labbro
      float len = length(q), ang = atan(q.y, q.x);
      float rock = (vn(vec3(cos(ang), sin(ang), 1.) * 5.) - .5) * .09 + (vn(vec3(cos(ang), sin(ang), 2.) * 17.) - .5) * .045 + (vn(vec3(q * 34., 3.)) - .5) * .016;
#ifdef SOLIDO
      float body = smoothstep(.05, -.028, len - 1. - rock + (vn(vec3(q * 11. + uTime * .07, 6.)) - .5) * .07);   // bordo di fumo, non di pietra
#else
      float body = smoothstep(.012, -.012, len - 1. - rock);
#endif
      // bocca: cuneo con i denti che fanno parte della sagoma
      float edge = abs(p.y) - max(p.x, 0.) * tan(uMouth) - .004;
      float cell = p.x * 11. + (p.y > 0. ? 0. : .5), tri = 1. - abs(fract(cell) - .5) * 2.;
      float tooth = tri * tri * (.09 + .13 * h3(vec3(floor(cell), sign(p.y), 5.))) * smoothstep(.3, .5, p.x) * smoothstep(.04, .22, uMouth);
#ifdef SOLIDO
      tooth = 0.;
#endif
      float mouth = p.x > 0. ? smoothstep(.01, -.01, edge + tooth) * smoothstep(.035, .12, uMouth) : 0.;
#ifdef SOLIDO
      // 'mouth' e' solo dove si vede attraverso: il resto della bocca e' volume (pacman-maw.js)
      float fit = 1. / (1.012 + rock);   // l'interno segue il bordo mosso della sagoma
      vec3 inCol; float inDepth, inRim, kind = maw(p * fit, uMouth, uTurn, m, k, inCol, inDepth, inRim);
      mouth = kind > 1.5 ? 1. : 0.;
#endif
      float sil = body * (1. - mouth);
      // rilievo appena percettibile e filo di luce solo dal lato della nebulosa
      float surf = fbm(vec3(q * 3.2, 7.)), ridge = 1. - abs(fbm(vec3(q * 2.1, 12.)) - .5) * 2.;
      vec3 rockCol = vec3(.0022, .0024, .0036) + vec3(.010, .011, .017) * smoothstep(.45, .8, surf) * smoothstep(1., .2, len) * .6 + vec3(.012, .004, .002) * pow(ridge, 14.) * smoothstep(.4, .7, surf);
      float rimD = 1. + rock - len, lit = .25 + .75 * max(dot(q / max(len, .001), normalize(vec2(.55, .83))), 0.);
      rockCol += vec3(.14, .17, .27) * exp(-max(rimD, 0.) * 26.) * lit * (.6 + .6 * vn(vec3(q * 9., 1.)));
      float lip = p.x > 0. ? exp(-max(edge + tooth, 0.) * 70.) * smoothstep(.1, .5, p.x) : 0.;
#ifndef SOLIDO
      rockCol += vec3(.09, .018, .012) * lip * (.4 + 1.6 * uSuck) * smoothstep(.03, .2, uMouth);
#endif
      // l'occhio: una brace lontana, socchiusa
      vec2 e = p - vec2(.12, -.52);   // sul labbro alto
      rockCol += vec3(.55, .27, .05) * smoothstep(1., .2, length(e / vec2(.06, .022))) * .8 + vec3(.05, .018, .003) * exp(-dot(e, e) * 180.);
#ifdef SOLIDO
      vec2 eyeAt = mawView(vec3(.17, -.66, .731), uTurn).xy;   // l'occhio sta sulla testa: si gira con lei
      // 1-2: il corpo e' una sfera di fumo: luce fredda dall'alto, riflesso viola del portale da sotto, il bordo gira nel buio
      if (len < 1.45) {
        float z = sqrt(max(0., 1. - min(1., len * len)));
        vec3 N = normalize(vec3(q, z + .02)), Lk = normalize(vec3(.62, .68, .38)), Lp = normalize(vec3(-.15, -.92, .36));
        vec3 sp = N * 2.7 + vec3(uTime * .022, -uTime * .014, 0.);
        float h = fbm(sp), h2 = fbm(sp + Lk * .22), relief = clamp(.5 + (h - h2) * 3.2, 0., 1.);
        float key = smoothstep(-.25, 1., dot(N, Lk));
        rockCol = vec3(.0016, .0018, .0030) + vec3(.017, .023, .044) * key * key * (.35 + 1.3 * relief) * (.55 + .8 * h)
          + vec3(.040, .006, .050) * pow(max(dot(N, Lp), 0.), 2.) * (.4 + 1.2 * relief)
          + vec3(.070, .092, .160) * pow(1. - z, 4.) * smoothstep(-.1, .9, dot(N.xy, Lk.xy));
        // 7: occhio predatore dentro un'orbita scavata: iride fibrosa, pupilla verticale, cornea umida, palpebre che affiorano dal fumo
        vec2 eq = (q - (m * eyeAt.x + k * eyeAt.y)) / 1.35;                                     // 1.35 = grandezza dell'occhio
        vec2 er = vec2(eq.x * .929 + eq.y * .371, -eq.x * .371 + eq.y * .929);          // scende verso il muso
        rockCol *= 1. - .93 * exp(-pow(length(er / vec2(.215, .130)), 3.));             // cavita'
        float ex = er.x / .132, arch = pow(max(0., 1. - ex * ex), .75);
        float warp = (vn(vec3(er * 34., 2.)) - .5) * .009 + (vn(vec3(er * 90., 5.)) - .5) * .004;
        float top = (.040 + .021 * ex) * arch * uEye.x - .006 * (1. - uEye.x) + warp;   // palpebra alta pesante: piu' bassa davanti
        float bot = -.036 * arch * (.45 + .55 * uEye.x) + warp * .6;
        float ball = smoothstep(-.004, .004, top - er.y) * smoothstep(-.004, .004, er.y - bot) * step(abs(ex), 1.);
        // pelle: piega sopra la palpebra, bordi appena lucidi
        float fold = er.y - top - .022 - .006 * ex;
        rockCol *= 1. - .55 * exp(-fold * fold / .00008) * arch;
        rockCol += vec3(.022, .012, .018) * exp(-pow((er.y - top - .007) / .006, 2.)) * arch;
        rockCol += vec3(.040, .016, .012) * exp(-pow((er.y - bot + .006) / .0045, 2.)) * arch;
        // calore che l'occhio getta sulla carne li' intorno, poco
        rockCol += vec3(.026, .009, .001) * exp(-dot(er / vec2(.15, .085), er / vec2(.15, .085))) * uEye.x * uEye.w;
        if (ball > 0.) {
          vec2 g = eq - uEye.yz;                                    // centro dell'iride: segue lo sguardo
          float r = length(g / vec2(1., .96)), an = atan(g.y, g.x), ri = .056;
          float fib = vn(vec3(an * 11., r * 46., 1.)) * .55 + vn(vec3(an * 29., r * 110., 4.)) * .45;
          float spots = smoothstep(.66, .86, vn(vec3(g * 150., 7.)));
          vec3 iris = mix(vec3(.66, .36, .022), vec3(.46, .12, .004), smoothstep(.12, .72, r / ri));
          iris = mix(iris, vec3(.17, .028, .002), smoothstep(.66, 1., r / ri));
          iris *= .22 + 1.4 * fib;
          iris = mix(iris, vec3(.10, .025, .004), spots * .55);
          iris += vec3(.30, .15, .01) * exp(-pow((r - .019 - .006 * fib) / .0055, 2.));       // collaretto
          vec3 sclera = mix(vec3(.105, .040, .010), vec3(.022, .005, .002), smoothstep(.05, .13, length(eq)));
          sclera += vec3(.07, .006, .002) * smoothstep(.62, .8, vn(vec3(eq.x * 75., eq.y * 190., 3.)));   // venature
          vec3 eye = mix(iris, sclera, smoothstep(ri - .006, ri + .004, r + (fib - .5) * .006));
          eye *= 1. - .65 * exp(-pow((r - ri) / .006, 2.));                                   // anello scuro
          float ph = .052, py = g.y / ph;
          float pw = uPup * pow(max(0., 1. - py * py), .9) + (vn(vec3(g.y * 160., 2., 1.)) - .5) * .0014;
          float pup = smoothstep(.0022, -.0018, abs(g.x + .06 * g.y) - pw) * step(abs(py), 1.);
          eye = mix(eye, vec3(.0008, .0004, .0002), pup);
          eye *= (.72 + .5 * uEye.w) * (1. + .3 * uSuck);
          eye *= 1. - .80 * smoothstep(.026, .0, top - er.y);                                 // ombra della palpebra
          eye *= 1. - .45 * smoothstep(.016, .0, er.y - bot);
          eye *= .45 + .55 * smoothstep(1.02, .45, abs(ex));                                  // il globo gira nel buio agli angoli
          vec2 h1 = (g - vec2(-.019, .016)) / vec2(.0085, .006), h2_ = (g - vec2(.021, -.015)) / vec2(.016, .005);
          eye += vec3(.55, .60, .72) * smoothstep(1., .2, length(h1)) * .9 + vec3(.14, .10, .07) * exp(-dot(h2_, h2_));   // riflessi umidi
          eye += vec3(.20, .15, .12) * exp(-pow((er.y - bot - .004) / .0022, 2.)) * smoothstep(.9, .3, abs(ex)) * (.5 + .8 * vn(vec3(er.x * 120., uTime * .3, 1.)));
          rockCol = mix(rockCol, eye, ball);
        }
      }
      if (kind > .5 && kind < 1.5) rockCol = mix(inCol, rockCol * 1.25, inRim);
#endif
      // gola: dentro la bocca le stelle si vedono ancora, con un alone scuro che le inghiotte
#ifdef SOLIDO
      const float swallow_ = .1;
#else
      const float swallow_ = .85;
#endif
      col *= 1. - (p.x > 0. ? mouth * body * uSuck * swallow_ * smoothstep(1., .1, len) : 0.) * uShow;
      vec3 haze = vec3(.016, .020, .034) * fbm(d * 9. + vec3(uTime * .012, 0., 0.)) * 1.3;   // foschia davanti: lo allontana
      // compare e svanisce insieme al fumo: ogni voluta ha un punto e un istante, e li' la sagoma si forma (o si disfa)
      float field = 1e3, wob = (fbm(vec3(q * 3.1, uTime * .12)) - .45) * 1.5;
      if (len < 1.9) for (int i = 0; i < SPOTS; i++) field = min(field, uSpot[i].z + length(q - uSpot[i].xy) * 1.5);
      field += wob;
      float grown = smoothstep(field + .25, field + 1.5, uT), vis = uMode > 1.5 ? 1. - smoothstep(field + .15, field + 1.3, uT) : grown;
#ifdef SOLIDO
      haze *= kind > .5 && kind < 1.5 ? .3 : 1.;   // dentro la bocca niente foschia: il fondo resta nero
#endif
      col = mix(col, rockCol + haze * .55, sil * vis);
#ifdef SOLIDO
      // 6 (dietro): volute che girano piano oltre il bordo
      if (len < 1.6) {
        float a1 = uTime * .035, c1 = cos(a1), s1 = sin(a1);
        float back_ = smoothstep(.46, .78, fbm(vec3(mat2(c1, s1, -s1, c1) * q * 2.6, uTime * .05))) * smoothstep(1.55, 1.02, len) * smoothstep(.82, 1.04, len);
        col = mix(col, vec3(.030, .038, .068), min(1., back_ * 1.15) * vis * (1. - sil));
      }
#endif
      // il fronte: fumo nero proprio dove sta avvenendo il passaggio
      float lag = uT - field, front2 = exp(-pow((lag - .55) / .85, 2.)) * step(0., uT);
      float wisp = smoothstep(.34, .7, fbm(vec3(q * 2.4 + vec2(0., -uTime * .18), uTime * .14))) * front2 * smoothstep(1.7, .7, len);
      col = mix(col, vec3(.0015, .0015, .0025), min(1., wisp * 1.25));
      // la gola: dentro la bocca il buio si fa sempre piu' fondo verso il vertice, con appena le pieghe della carne; il fumo ci finisce dentro e sparisce
      float hr = length(p), th = atan(p.y, p.x);
#ifdef SOLIDO
      float throat_ = mouth * body;
#else
      float throat_ = max(mouth * body, smoothstep(.3, .1, hr));
#endif
      float deep = smoothstep(.85, .12, hr) * throat_ * uShow * vis * smoothstep(.04, .3, uMouth);
      float fold = smoothstep(.5, .85, fbm(vec3(th * 5., hr * 7. + uTime * 1.6 * uSuck, 4.))) * smoothstep(.1, .3, hr);
      #ifdef SOLIDO
#else
      col = mix(col, vec3(.0012, .0008, .0012) + vec3(.022, .004, .005) * fold, deep);
#endif
#ifdef SOLIDO
      // i fili di saliva stanno davanti a quello che c'e' dentro
      if (len < 1.05 && vis > 0.) { vec4 sl = mawStrands(p * fit, inDepth, uMouth, uTurn); col = mix(col, sl.rgb, sl.a * vis * uShow * body); }
      // il fumo attraversa l'orbita: filamenti lenti, ogni tanto quasi lo coprono
      if (len < 1.2) {
        vec2 eq2 = (q - (m * eyeAt.x + k * eyeAt.y)) / 1.35;
        float near_ = exp(-pow(length(eq2 / vec2(.20, .12)), 4.));
        float bend_ = (fbm(vec3(eq2 * 7., uTime * .09)) - .5) * .11;
        float f1 = smoothstep(.46, .70, fbm(vec3((eq2.x + uTime * .018) * 8., (eq2.y + bend_) * 34., uTime * .06)));
        float hide_ = smoothstep(.45, .85, vn(vec3(uTime * .13, 3., 1.)));
        float rimS = smoothstep(.55, 1.25, length(eq2 / vec2(.14, .062)));
        col = mix(col, vec3(.018, .019, .036), min(.9, f1 * (.55 + .35 * hide_) + rimS * f1 * .4) * near_ * vis);
      }
      // 6 (davanti): veli di fumo che gli passano sopra, a due velocita'
      if (len < 1.5) {
        float v1 = smoothstep(.50, .82, fbm(vec3(q * vec2(1.5, 3.1) + vec2(uTime * .085, 0.), uTime * .04)));
        float v2 = smoothstep(.55, .85, fbm(vec3(q * vec2(2.6, 4.4) - vec2(uTime * .14, uTime * .02), 9.)));
        float where_ = smoothstep(1.5, .55, len) * (.35 + .65 * smoothstep(.15, -.75, q.y));
        col = mix(col, vec3(.040, .044, .070), min(.7, v1 * .7 + v2 * .4) * where_ * vis);
      }
#endif
    }
    gl_FragColor = vec4(col * uOpen, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function createHallEclipse({ group, camera, player, controls, audio = null, say, lowQuality = false, tune = {}, softVanish = false }) {
  const Tn = { ...ECLIPSE, ...tune };
  const G = { state: 'idle', t: 0, pitch: 0, stats: null, tune: Tn };
  const sigil = createPacmanSigil({ smoke: Tn.smokeDraw }); G.sigil = sigil;
  const clamp = (v) => Math.max(0, Math.min(1, v)), ss = (v) => { v = clamp(v); return v * v * (3 - 2 * v); }, lerp = (a, b, k) => a + (b - a) * k;

  const U = { uTime: { value: 0 }, uOpen: { value: 0 }, uShow: { value: 0 }, uMouth: { value: .03 }, uTurn: { value: 0 }, uAim: { value: 0 }, uFlesh: { value: null }, uFleshOn: { value: 0 }, uRad: { value: Tn.radius }, uSuck: { value: 0 }, uFlow: { value: 0 }, uT: { value: -1 }, uEye: { value: new THREE.Vector4(1, 0, 0, 1) }, uPup: { value: .0085 }, uMode: { value: 1 }, uPull: { value: Tn.smokeDraw ? 1 : 0 }, uSwirl: { value: 0 }, uSpot: { value: Array.from({ length: SPOTS }, () => new THREE.Vector3()) }, uC: { value: new THREE.Vector3(0, .5, -.87) } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(45, 32, 20), new THREE.ShaderMaterial({ uniforms: U, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG.replace('MAW_SOURCE', MAW_GLSL).replaceAll('MOUTH_AX', Tn.mouthAx.toFixed(3)).replaceAll('SPOTS', String(SPOTS)), side: THREE.BackSide, depthWrite: false, fog: false, defines: (Tn.solid ?? true) ? { SOLIDO: '' } : {} }));   // mostro tridimensionale in tutte le versioni (approvato in Alice)
  // la carne dell'interno della bocca (specchiata ai bordi: nessuna giuntura)
  const flesh = new Promise((done) => new THREE.TextureLoader().load(new URL('../../assets/tex/maw_flesh.webp', import.meta.url).href, (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; U.uFlesh.value = t; U.uFleshOn.value = 1; done();
  }, undefined, done));
  sky.name = 'universo'; sky.renderOrder = -10; sky.frustumCulled = false; sky.visible = false; group.add(sky);
  // l'occhio e' vivo: sguardo lento che ti cerca, contrazioni involontarie, strette e un battito raro e lentissimo
  const hash = (n) => { const x = Math.sin(n * 91.7 + 13.1) * 43758.5453; return x - Math.floor(x); };
  const bump = (v, a, b) => v < a || v > b ? 0 : Math.sin((v - a) / (b - a) * Math.PI);
  let eyeLast = 0, gx = 0, gy = -.006;
  const eyeStep = () => {
    const t = G.eyeClock ?? performance.now() * .001, dt = Math.min(.1, Math.max(0, t - eyeLast)); eyeLast = t;
    const look = Math.floor(t / 3.4 + hash(Math.floor(t / 7.9)) * 1.7);                       // ogni tanto sposta lo sguardo, di poco
    const tx = (hash(look) - .5) * .034 - .004, ty = -.004 - hash(look + .5) * .012;   // in basso: verso di te
    const k = 1 - Math.exp(-dt * 2.2); gx += (tx - gx) * k; gy += (ty - gy) * k;
    const w = Math.floor(t / 5.7), tw = t - w * 5.7 - 1 - hash(w) * 3.5;                       // contrazione
    const twitch = bump(tw, 0, .16) + .7 * bump(tw, .23, .36);
    const b = Math.floor(t / 19), tb = t - b * 19 - 6 - hash(b + 7) * 9;                       // battito: chiude piano, resta, riapre
    const blink = tb < 0 || tb > 2.1 ? 0 : tb < .7 ? ss(tb / .7) : tb < 1.05 ? 1 : 1 - ss((tb - 1.05) / 1.05);
    const squint = ss((Math.sin(t * .37) + Math.sin(t * .91 + 2)) * .5 + .35) * .26 + .18 * U.uSuck.value;
    U.uEye.value.set(Math.max(0, (1 - squint - .28 * twitch) * (1 - blink)), gx, gy, .92 + .08 * Math.sin(t * 1.7) * Math.sin(t * .63) + .12 * twitch);
    U.uPup.value = .0062 + .0045 * hash(look + 9) * (1 - U.uSuck.value) - .0025 * twitch;
  };
  sky.onBeforeRender = () => { U.uTime.value = performance.now() * .001 % 1000; eyeStep(); };   // il cielo resta vivo anche quando la scena e' finita

  // il soffitto a blocchi: da chiuso e' un tetto, poi i blocchi si staccano (prima al centro) e salgono nel buio
  const NX = 8, NZ = 29, W = 12 / NX, D = 40 / NZ;   // come la sala vera: 12 x 40 m
  const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(W * 1.01, .28, D * 1.01), new THREE.MeshStandardMaterial({ color: 0x151518, roughness: .95 }), NX * NZ);
  tiles.name = 'soffitto-a-blocchi'; tiles.frustumCulled = false; group.add(tiles);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const T = Array.from({ length: NX * NZ }, (_, i) => { const x = -6 + W * (i % NX + .5), z = -50.35 - D * (Math.floor(i / NX) + .5);
    return { x, z, delay: clamp(Math.hypot(x * 1.6, z + 68) / 30) * .55 + rnd() * .15, up: 10 + rnd() * 16, dx: x * (.2 + rnd() * .5), rx: (rnd() - .5) * 2.4, rz: (rnd() - .5) * 2.4 }; });
  const dummy = new THREE.Object3D();
  let lastRoof = -1;
  let lid = null, roofY = Tn.ceilY, onRoof = null, snd = null, bitten = false;
  let ownDebris = false, stoneSnd = null, stoneAt = 0;   // la cattedrale si rompe da se' (lastre sue): qui restano solo i colpi di pietra
  const stoneHit = () => {
    const now = performance.now(); if (now - stoneAt < 230) return; stoneAt = now;
    stoneSnd ??= audio?.collapseScene?.([0, roofY, -66]) || null; stoneSnd?.impact(.55 + Math.random() * .45);
  };
  const stoneStop = (s = 1.6) => { stoneSnd?.stop(s); stoneSnd = null; };
  const roof = (k) => {
    if (k < .002) k = 0;   // chiuso e' chiuso: il soffitto intero deve tornare
    if (k === lastRoof) return; lastRoof = k;
    const fresh = onRoof?.(k);
    if (fresh > 0 && k < 1 && G.state !== 'idle') stoneHit();
    if (lid) { lid.visible = k <= 0; tiles.visible = k > 0 && !ownDebris; }   // nella sala vera il tetto intero lascia il posto ai blocchi
    for (let i = 0; i < T.length; i++) { const t = T[i], u = clamp((k - t.delay) / .3), e = u * u;
      dummy.position.set(t.x + t.dx * e, roofY + .14 + e * t.up, t.z); dummy.rotation.set(t.rx * e, 0, t.rz * e); dummy.scale.setScalar(1 - ss((u - .55) / .45)); dummy.updateMatrix(); tiles.setMatrixAt(i, dummy.matrix); }
    tiles.instanceMatrix.needsUpdate = true;
  };
  roof(0);
  // il soffitto vero della sala (hall.js): i blocchi ne prendono la pietra
  G.openRoof = (ceiling, extra) => { if (!ceiling) return; lid = ceiling; roofY = extra?.y ?? Tn.ceilY; onRoof = extra?.onRoof ?? null; ownDebris = !!extra?.ownDebris; const map = ceiling.material?.map; if (map) { tiles.material.map = map; tiles.material.color.set(0x2a2a2e); if (extra?.stone) { tiles.material.color.set(extra.stone.color); tiles.material.emissive.set(extra.stone.emissive); tiles.material.emissiveMap = map; } tiles.material.needsUpdate = true; } lastRoof = -1; roof(0); };

  let puffs = createSmokePuffs({ parent: group, count: lowQuality ? 34 : 56 }), smoked = 0;
  // il fumo dello sfaldamento: una voluta per ogni lembo che si consuma, nata sulla pelle e portata via dalla testa
  const ash = createSmokePuffs({ parent: group, count: lowQuality ? 110 : 210 }); let shed = 0, ashSeed = 3;
  const ashRnd = () => (ashSeed = (ashSeed * 16807) % 2147483647) / 2147483647, skin = new THREE.Vector3(), out = new THREE.Vector3();
  const vanish = softVanish ? createPacmanVanish({ parent: group, count: lowQuality ? 300 : 620 }) : null;
  const crumble = (dt) => {
    const b = act.beast, gone = b.U.uGone.value, R0 = Tn.radius * Tn.dist;
    if (vanish) { b.U.uSoft.value = 1; b.ghost(gone > -.5); vanish.update(dt, camera, b, act.group.position, R0, gone); return; }
    if (gone < -.5) { shed = 0; return; }
    for (; shed < b.samples.length && b.samples[shed].at <= gone + .05; shed++) {
      b.posed(b.samples[shed], skin); out.copy(skin).sub(act.group.position).divideScalar(R0);
      const v = R0 * (.14 + ashRnd() * .16);   // si stacca e se ne va: la pelle che resta si vede
      ash.emit(skin, R0 * (.2 + ashRnd() * .18), out.x * v + (ashRnd() - .5) * v, out.y * v * .6 + R0 * (.06 + ashRnd() * .08), out.z * v, 1.4 + ashRnd() * 1., 1.3, 1.6);
    }
  };
  const E0 = new THREE.Vector3(), C = new THREE.Vector3(), M = new THREE.Vector3(), F = new THREE.Vector3(), P = new THREE.Vector3(), R = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  let A = null, saved = null, yawFrom = 0, yaw0 = 0, pitch0 = 0, fed = false, feedEnd = 0, tr = 0;   // tr: da quanto si sta aprendo il tetto
  const dirAt = (azim, elev, out) => out.set(Math.sin(yaw0 + azim) * -Math.cos(elev), Math.sin(elev), -Math.cos(yaw0 + azim) * Math.cos(elev));
  const owner = { updatePlayer() { camera.position.copy(E0); const k = act && G.state === 'show' ? act.shake * .022 + act.roar * .005 : 0, c = G.t; camera.rotation.set(G.pitch + k * Math.sin(c * 47), player.yaw + k * Math.sin(c * 39 + 1), k * .6 * Math.sin(c * 31 + 2)); } };
  // il mostro vero: si scarica con la sala; le figure inseguono la bocca mentre si muove
  let act = null, loading = null, gone = false; const last = new THREE.Vector3(), step = new THREE.Vector3();
  const loadBeast = () => (loading ??= createPacmanBeast({ parent: group, base: new URL('../../assets/', import.meta.url).href, quality: lowQuality ? 'low' : 'high' }).then((beast) => { if (gone) { beast.dispose(); return; } act = G.act = createPacmanAct({ beast, radius: Tn.radius * Tn.dist, dist: Tn.dist, mouthAx: Tn.mouthAx }); }).catch((e) => console.warn('Pac-Man 3D non caricato', e)));
  const follow = () => { step.copy(act.mouth).sub(last); last.copy(act.mouth); const D = A.debug; D?.uniforms.uMouthW?.value.copy(act.mouth); D?.vfx?.front.copy(act.front); for (const c of D?.C || []) if (c.suck) { c.suck.to[0] += step.x; c.suck.to[1] += step.y; c.suck.to[2] += step.z; c.suck.ctrl[0] += step.x; c.suck.ctrl[1] += step.y; c.suck.ctrl[2] += step.z; } };

  // il disegno con il fumo sta esattamente dove comparira' il mostro (stesso centro, grandezza e verso della bocca)
  const at = new THREE.Vector3(), rim = new THREE.Vector3();
  if (Tn.smokeDraw) sigil.place = (w, h) => {
    camera.updateMatrixWorld(); dirAt(0, Tn.elev, C); R.crossVectors(C, UP).normalize(); P.crossVectors(R, C);
    at.copy(E0).addScaledVector(C, Tn.dist); rim.copy(at).addScaledVector(P, Tn.radius * Tn.dist).project(camera); at.project(camera);
    return { cx: (at.x + 1) * w / 2, cy: (1 - at.y) * h / 2, R: Math.hypot((rim.x - at.x) * w / 2, (rim.y - at.y) * h / 2), rot: Math.atan2(-Math.sin(Tn.mouthAx), Math.cos(Tn.mouthAx)) };
  };
  const ask = () => say?.('disegna la bocca del muro. è così che lo chiami.', 6500);
  const startDraw = () => { G.state = 'draw'; sigil.start(() => G.begin()); ask(); };
  G.onHold = (portal) => {
    A = portal; G.state = Tn.smokeDraw ? 'open' : 'draw'; G.t = 0; tr = 0; fed = false; bitten = false; smoked = 0;
    E0.copy(camera.position); yawFrom = player.yaw || 0; pitch0 = G.pitch = player.pitch || 0;
    // il mostro nasce sempre nello stesso punto rispetto ai fantasmi, ovunque si stesse guardando: sopra il portale, appena a destra (la bocca punta giu' verso di loro)
    const hole = group.getObjectByName('portale-della-sala'), px = hole?.position.x ?? 0, pz = hole?.position.z ?? E0.z - 30;
    yaw0 = Math.atan2(E0.x - px, E0.z - pz) - AIM;
    saved = { frozen: player.frozen, owner: player.motionOwner ?? null, lookOnly: controls?.lookOnly ?? false };
    player.frozen = true; player.speedNow = 0; if (controls) controls.lookOnly = true; player.motionOwner = owner;
    if (Tn.smokeDraw) { dirAt(0, Tn.elev, U.uC.value); U.uT.value = -1; U.uMode.value = 1; sky.visible = true; audio?.swell?.(3.6, .5); }
    else startDraw();
  };
  G.begin = () => {
    if (G.state !== 'draw') return; G.state = 'show'; bitten = false; smoked = 0; U.uT.value = -1; U.uMode.value = 1; sky.visible = true;
    G.t = Tn.smokeDraw ? Tn.arrive - .8 : 0; act?.reset(); if (!Tn.smokeDraw) { tr = 0; audio?.swell?.(3.6, .5); }   // col disegno di fumo il mostro si forma subito, dove l'hai tracciato
  };
  // fine: il tetto resta aperto (e il cielo resta) finche' si e' nella stanza; torna solo ricominciando (reset)
  const finish = () => {
    ash.clear(); shed = 0;
    G.state = 'done'; G.pitch = pitch0; roof(1); stoneStop(2.5); if (act) act.group.visible = false; U.uSwirl.value = 0; U.uShow.value = U.uSuck.value = U.uFlow.value = 0; puffs.clear(); snd?.stop?.(1.4); snd = null;
    if (saved) { player.frozen = saved.frozen; player.motionOwner = saved.owner; if (controls) controls.lookOnly = saved.lookOnly; player.pitch = pitch0; camera.rotation.set(pitch0, yaw0, 0); }
    A?.endHold?.();
  };
  // i punti delle volute: sparsi sul disco, con un ordine che avanza da un lato all'altro (un po' irregolare)
  const smokeAt = new THREE.Vector3(); let tMode = 0;
  const burst = (mode, span, from, far = Tn.dist) => {
    dirAt(0, Tn.elev, C); R.crossVectors(C, UP).normalize(); P.crossVectors(R, C);
    const near = act ? far - Tn.radius * Tn.dist * 1.04 : far - .6, rad = Tn.radius * Tn.dist * (act ? near / far : 1), sp = U.uSpot.value;   // davanti alla testa, grande uguale a schermo
    for (let i = 0; i < SPOTS; i++) {
      const r = Math.sqrt((i + .5) / SPOTS) * .98, a = i * 2.39996 + mode, x = Math.cos(a) * r, y = Math.sin(a) * r;
      const side = (x * Math.cos(from) + y * Math.sin(from) + 1) / 2;   // 1 = dal lato 'from': parte per primo
      sp[i].set(x, y, (1 - side) * span * .8 + ((i * .618) % 1) * span * .2);
    }
    U.uMode.value = mode; tMode = 0;
    puffs.burst((i, rn) => { const s = sp[i % SPOTS]; return smokeAt.copy(E0).addScaledVector(C, near).addScaledVector(R, (s.x + (rn() - .5) * .22) * rad).addScaledVector(P, (s.y + (rn() - .5) * .22) * rad); },
      rad * .6, span, 1.7, (i, rn) => sp[i % SPOTS].z + rn() * .45 - .15);
  };

  G.update = (dt, cameraRef, portal) => {
    if (G.state === 'done' && vanish?.mesh.visible) vanish.update(dt, camera, act.beast, act.group.position, Tn.radius * Tn.dist, -1);   // le ultime volute finiscono di disperdersi
    if (G.state === 'idle' || G.state === 'done') return;
    A = portal; G.t += dt; sigil.update(dt);
    controls?.consumeLook?.();   // durante la scena lo sguardo lo guida il gioco: i trascinamenti non si accumulano per dopo
    if (G.state === 'open' || G.state === 'draw') {
      if (!Tn.smokeDraw) return;
      // il tetto si apre e lo sguardo sale, poi si disegna
      tr += dt; roof(clamp((tr - .6) / Tn.open));
      player.yaw = yawFrom + Math.atan2(Math.sin(yaw0 - yawFrom), Math.cos(yaw0 - yawFrom)) * ss((tr - .3) / 4.7);   // lentamente, mentre si alza: finito prima del disegno
      U.uOpen.value = ss(tr / 2.5); A.dim = .6 * ss(tr / Tn.open); G.pitch = lerp(pitch0, Tn.lookUp, ss((tr - .3) / 5));
      if (G.state === 'open') { if (tr >= Tn.drawAt) startDraw(); return; }
      return;
    }
    if (G.state !== 'show') return;
    tr += dt;
    const t = G.t, tClose = fed ? feedEnd : 1e9, tGo = tClose + (act ? ACT.leave + .9 : 1.5), tEnd = act ? tClose + ACT.leave + 5.6 : tGo + Tn.vanish + .8;
    roof(clamp((tr - .6) / Tn.open)); U.uOpen.value = ss(tr / 2.5);
    const home = ss((t - (tEnd - 4)) / 4);   // alla fine lo sguardo torna giu' e la sala torna come luce
    A.dim = .6 * ss(tr / Tn.open) * (1 - home);
    G.pitch = lerp(lerp(pitch0, Tn.lookUp, ss((tr - .3) / 5)), pitch0, home);
    // compare e se ne va sul posto, nel fumo
    const arr = ss((t - Tn.arrive) / Tn.appear), away = ss((t - tGo) / Tn.vanish);
    dirAt(0, Tn.elev, U.uC.value);
    if (smoked === 0 && t >= Tn.arrive - .8) { smoked = 1; burst(1, 3.2, Tn.mouthAx + Math.PI); }   // si forma partendo dal dorso
    if (!act && smoked === 1 && fed && t >= tGo - .4) { smoked = 2; burst(2, 3.6, Tn.mouthAx, Tn.dist); }          // solo senza modello 3D: si disfa partendo dalla bocca
    if (smoked) tMode += dt;
    U.uT.value = smoked ? tMode : -1; U.uShow.value = !act && smoked && away < 1 ? 1 : 0;
    puffs.update(dt, camera);
    U.uAim.value += ((portal.vfxAim || 0) * ss((t - Tn.feedAt) / 1.5) - U.uAim.value) * Math.min(1, dt * 1.4);
    const gape = ss((t - Tn.feedAt + 1.6) / 2.4) * (1 - ss((t - tClose) / 1.3));
    U.uFlow.value = fed ? ss((t - Tn.feedAt - 1) / 3) * (1 - ss((t - tClose + 2.5) / 2.5)) : 0;   // il risucchio parte solo a Pac-Man completo
    // col disegno di fumo nasce gia' con la forma tracciata (bocca aperta), poi la spalanca e morde
    const rest = Tn.smokeDraw ? .6 : .03;
    U.uMouth.value = lerp(lerp(rest, .71 * (1 + .035 * Math.sin(t * 2.3)), gape), .03, ss((t - tClose) / 1.3)); U.uSuck.value = gape;
    // si forma di profilo, come l'hai disegnato, poi gira la testa verso di te (e non sta mai ferma del tutto)
    U.uTurn.value = ss((t - Tn.arrive - 2.5) / 5) * (.34 - .06 * gape + .05 * Math.sin(t * .55));
    if (act) {
      dirAt(0, Tn.elev, C); R.crossVectors(C, UP).normalize(); P.crossVectors(R, C); const s0 = Tn.arrive - .8;
      act.update(dt, { s: t - s0, feed: Tn.feedAt - s0, bite: tClose - s0, aim: portal.vfxAim || 0, eye: E0, C, R, P });
      G.pitch += .07 * ss((t - Tn.feedAt + 1) / 3) * (1 - home);   // si avvicina: lo sguardo sale con lui
      U.uSwirl.value += ((fed && t < tClose ? 1.5 : 0) - U.uSwirl.value) * Math.min(1, dt * (t < tClose ? .22 : .5));
      if (fed) follow();
      crumble(dt);
    }
    ash.update(dt, camera);
    // voce del mostro: lontana, cresce con la bocca e finisce con il morso
    if (!snd && t >= Tn.arrive) snd = audio?.pacman?.([E0.x, 8, E0.z - 24]) || null;
    snd?.drive(act ? act.open * ss((t - Tn.feedAt + 1.6) / .8) : gape, (act ? .5 : .2) * gape, (.3 + .7 * arr) * (1 - away));
    if (fed && !bitten && (act ? act.bit : t >= tClose + 1.1)) { bitten = true; snd?.close?.(); audio?.heartbeat?.(1); A.kick = 1; }
    if (!fed && t >= Tn.feedAt) {
      // i fantasmi finiscono in fondo alla gola (il centro della sagoma), entrando dal verso della bocca
      dirAt(0, Tn.elev, C); R.crossVectors(C, UP).normalize(); P.crossVectors(R, C);
      M.copy(E0).addScaledVector(C, Tn.dist);
      F.copy(M).addScaledVector(R, Math.cos(Tn.mouthAx) * Tn.radius * Tn.dist * 2).addScaledVector(P, Math.sin(Tn.mouthAx) * Tn.radius * Tn.dist * 2);
      if (act) { M.copy(act.mouth); F.copy(act.front); last.copy(M); }
      const r = A.absorb({ mouth: M.toArray(), front: F.toArray(), seconds: Tn.seconds, slow: Tn.slow });
      fed = true; feedEnd = t + r.duration + .6; G.stats = { fed: r.count };
    }
    if (fed && t >= tEnd) finish();
  };
  G.reset = () => {
    act?.reset(); U.uSwirl.value = 0;
    snd?.stop?.(.6); snd = null; sigil.stop(); puffs.clear(); ash.clear(); vanish?.clear(); shed = 0; if (G.state !== 'idle' && G.state !== 'done' && saved) { player.frozen = saved.frozen; player.motionOwner = saved.owner; }
    G.state = 'idle'; G.t = 0; tr = 0; fed = false; sky.visible = false; roof(0); stoneStop(.2); U.uShow.value = U.uOpen.value = U.uSuck.value = U.uFlow.value = U.uTurn.value = U.uAim.value = 0;
  };
  G.prepare = async (renderer, camera_, scene) => { puffs.bake(renderer); ash.bake(renderer); await Promise.all([flesh, loadBeast()]); const v = sky.visible, b = act?.group; sky.visible = true; if (b) { b.visible = true; b.traverse((o) => { for (const k of Object.values(o.material?.uniforms || {})) if (k.value?.isTexture) renderer.initTexture(k.value); }); } try { renderer.compile(scene, camera_); } finally { sky.visible = v; if (b) b.visible = false; } };
  G.dispose = () => { gone = true; G.reset(); act?.beast.dispose(); sigil.dispose(); U.uFlesh.value?.dispose(); puffs.dispose(); puffs = null; ash.dispose(); vanish?.dispose(); for (const o of [sky, tiles]) { o.geometry.dispose(); o.material.dispose(); group.remove(o); } };
  return G;
}
