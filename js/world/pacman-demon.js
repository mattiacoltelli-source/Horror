// PAC-MAN DEMONIACO (sala della folla, versione Alice): una sfera scura con una fetta tolta (la bocca), denti storti lungo i due labbri, due corna corte,
// due occhi rossi da fantasma e crepe di brace sul corpo. La bocca si apre e si chiude con un moto continuo (mai a scatti): chiusa e' un ghigno sottile con i denti incastrati.
// Tutto procedurale: nessuna immagine, nessuna luce nella scena (le zone luminose sono emissive), una sfera + due facce interne + denti e corna fusi in una sola mesh.
// Sistema locale: l'asse della bocca e' +x (la fetta tolta e' attorno a +x), +z guarda chi guarda di profilo, +y e' l'alto.
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';

const NOISE = `
  float h31(vec3 p) { p = fract(p * .1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
  float vn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float fbm3(vec3 p) { return vn(p) * .55 + vn(p * 2.03 + 7.1) * .3 + vn(p * 4.1 + 3.3) * .15; }`;

// scioglimento: la roccia brucia a chiazze (6 punti caldi che si accendono uno dopo l'altro, uSpots = direzione locale + intensita') e si sgretola; uSpotK 0 = erosione uniforme dall'alto, 1 = tutta a chiazze. Ritorna il fattore di bordo, -1 = scartato
const ERODE = `
  uniform vec4 uSpots[6]; uniform float uSpotK;
  float spotField(vec3 P) { float m = 0.; for (int i = 0; i < 6; i++) m = max(m, uSpots[i].w * smoothstep(.8, .05, distance(P, uSpots[i].xyz))); return m; }
  float erodeEdge(vec3 p, float yy, float sp) {
    if (uDissolve <= 0.) return 0.;
    float nz = fbm3(p * 3.4 + vec3(2.1, .7, 4.3)), thr = uDissolve * 1.05 * (1. + sp * uSpotK * 1.6) - (1. - yy) * .25 * (1. - uSpotK);
    if (nz < thr) return -1.;
    return 1. - smoothstep(thr, thr + .14, nz);
  }`;

const VERT = `
  varying vec3 vLocal, vN, vView; varying vec2 vUv;
  #include <fog_pars_vertex>
  void main() {
    vLocal = position; vUv = uv; vN = normalize(normalMatrix * normal);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vView = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

// vertice del corpo: la sfera e' "rovinata": rigonfiamenti, solchi profondi lungo le crepe e qualche morso mancante. Lungo il bordo della bocca lo spostamento va a zero (li' si incollano le facce interne)
const BODY_VERT = `
  uniform float uMouth; varying vec3 vLocal, vN, vView; varying vec2 vUv;
  ${NOISE}
  #include <fog_pars_vertex>
  void main() {
    vLocal = position; vUv = uv; vN = normalize(normalMatrix * normal);
    float ang = atan(position.y, position.x), k = position.x > 0. ? smoothstep(uMouth + .04, uMouth + .5, abs(ang)) : 1.;
    float lump = (fbm3(position * 1.7 + 11.) - .5) * .2;
    float ridge = 1. - abs(2. * fbm3(position * 3.1 + 4.) - 1.), groove = smoothstep(.88, .985, ridge) * .08;
    float bite = smoothstep(.62, .78, vn(position * 2.2 + 21.)) * .24;
    vec3 P0 = normalize(position); float de = max(dot(P0, normalize(vec3(.1, .52, .84))), dot(P0, normalize(vec3(.1, .52, -.84))));
    bite += smoothstep(.93, .975, de) * .06;   // la cavita' dell'occhio e' scavata davvero
    vec3 pos = position * (1. + (lump - groove - bite) * k);
    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0); vView = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const FOG_F = `#include <fog_pars_fragment>`;

// corpo: roccia carbonizzata con placche e crepe di brace (texture ritagliata dal riferimento, in triplanare), occhi rossi da fantasma sopra il labbro, gola quasi nera
const BODY_FRAG = `
  uniform float uTime, uMouth, uFade, uSuck, uPulse, uRockOn, uEye, uReveal, uDissolve, uCrackAmt, uBurnGlow, uCorner, uRim; uniform vec3 uCrackCol, uTintBody, uTintEye; uniform sampler2D uRock; varying vec3 vLocal, vN, vView; varying vec2 vUv;
  ${NOISE}
  ${ERODE}
  ${FOG_F}
  vec3 rock1(vec2 a, vec2 b, vec2 c, vec3 w) { return texture2D(uRock, a).rgb * w.x + texture2D(uRock, b + .31).rgb * w.y + texture2D(uRock, c + .67).rgb * w.z; }
  vec3 rock(vec3 p, vec3 n) {
    vec3 w = pow(abs(n), vec3(4.)); w /= w.x + w.y + w.z;
    // due strati a scala e rotazione diverse, scelti a chiazze da un rumore: nasconde la ripetizione e la specchiatura del tile
    vec3 A = rock1(p.yz * .62 + .27, p.xz * .62 + .41, p.xy * .62 + .19, w);
    mat2 R = mat2(.8, .6, -.6, .8);
    vec3 B = rock1(R * p.yz * .4 + 1.7, R * p.xz * .4 + 2.3, R * p.xy * .4 + 3.1, w);
    return mix(A, B, smoothstep(.38, .62, vn(p * 2.3 + 5.)));
  }
  void main() {
    vec3 p = vLocal; float ang = atan(p.y, p.x);
    if (abs(ang) < uMouth && p.x > -.02) discard;   // la fetta e' proprio tolta: la bocca e' vuota, ci si vede attraverso (resta solo il fondo della gola dietro il vertice)
    if (h31(floor(p * 90.)) > uFade) discard;
    float spf = spotField(normalize(p)); float ed = erodeEdge(p, clamp(p.y * .5 + .5, 0., 1.), spf); if (ed < 0.) discard;
    vec3 N = normalize(vN), V = normalize(vView), P = normalize(p);
    // buchi: dove il rumore supera la soglia la roccia e' sfondata (si vede l'interno); mai sugli occhi ne' vicino alla bocca
    float hn = fbm3(P * 2.5 + 8.1), hm = smoothstep(uMouth + .2, uMouth + .6, abs(ang)) * (p.x > 0. ? 1. : 1.);
    vec3 e1 = normalize(vec3(.1, .52, .84)), e2 = normalize(vec3(.1, .52, -.84)); hm *= 1. - smoothstep(.55, .75, max(dot(P, e1), dot(P, e2)));
    float hole = hn - (.67 + (1. - hm) * .5);
    if (hole > 0. && uRim < .5) discard;   // in controluce i buchi sono chiusi: attraverso si vedrebbe il bagliore
    if (gl_FrontFacing) { vec3 g = normalize(cross(dFdx(-vView), dFdy(-vView))); N = normalize(mix(N, g, .6)); }
    vec3 col;
    if (!gl_FrontFacing) {
      // gola: dall'interno, nera con un vortice di brace appena visibile che si stringe e si accende quando risucchia
      float r = length(p.yz), a = atan(p.z, p.y), sw = sin(a * 3. + r * 8. - uTime * (1.1 + 3.2 * uSuck)) * .5 + .5;
      float depth = smoothstep(1., 0., length(p));
      col = vec3(.006, .001, .002) + vec3(.16, .02, .005) * (.1 + .9 * sw) * (.2 + .8 * depth) * (.2 + .9 * uSuck) + vec3(.6, .14, .04) * pow(depth, 5.) * (.05 + .5 * uSuck);
    } else {
      vec3 t = rock(p, P); t = pow(t, vec3(1.05)) * 1.6;
      if (uRockOn < .5) { float f = fbm3(p * 4. + 2.); t = vec3(.05, .04, .04) * (.4 + 1.2 * f); }
      float lum = dot(t, vec3(.3, .55, .15));
      vec3 L = normalize(vec3(-.45, .75, .5)); float dif = max(dot(N, L), 0.);
      col = t * (.75 + .6 * pow(dif, 1.3));
      // brace: i pixel arancio della texture pulsano piano e si accendono quando risucchia
      float em = smoothstep(.12, .42, t.r - max(t.g * 1.5, t.b * 1.5));
      col += vec3(1., .26, .05) * em * (.9 + 1.2 * uSuck + .35 * uPulse + .15 * sin(uTime * 1.3 + p.x * 5.));
      col *= 1. - smoothstep(-.05, 0., hole) * .8; col += vec3(.3, .045, .012) * smoothstep(-.02, -.003, hole) * (.2 + .3 * uPulse);
      col *= 1. - .7 * smoothstep(.72, .8, vn(P * 15. + 3.)) * smoothstep(.0, .3, abs(ang) - uMouth);   // piccoli fori e alveoli sulla roccia   // orlo dei buchi: bruciato, con un filo di brace
      // bordo: appena un filo di luce fredda
      col += vec3(.1, .07, .07) * pow(1. - max(dot(N, V), 0.), 3.);
      // crepe incandescenti: linee sottili dove due rumori a cresta si annullano, solo a zone; brillano piano, pulsano, e si accendono dove la roccia sta bruciando
      { vec3 Pw = P + .07 * (vec3(vn(P * 11. + 3.), vn(P * 11. + 9.), vn(P * 11. + 15.)) - .5);   // domino distorto: fratture spezzate, non curve di livello
        float f1 = fbm3(Pw * 2.0 + vec3(1.3, 4.1, 2.2)), zone = smoothstep(.5, .7, fbm3(P * 1.3 + 9.)), px = 3.4 * uCrackAmt;
        float dist = abs(f1 - .5) / (fwidth(f1) + 1e-4);   // distanza dal centro della frattura in pixel: larghezza costante
        float line = (1. - smoothstep(px * .35, px * .8, dist)) * zone, halo = (1. - smoothstep(px * .8, px * 2.6, dist)) * zone;
        float heat = 1. + 1.3 * spf + 1.2 * smoothstep(0., .5, uDissolve);
        float lit = (.75 + .25 * sin(uTime * 1.3 + P.x * 5. + P.y * 3.) + .3 * uSuck + .15 * uPulse) * heat, mk = smoothstep(.0, .3, abs(ang) - uMouth);
        col *= 1. - .65 * halo * mk;   // il bordo della frattura: roccia scheggiata piu' scura
        col = mix(col, vec3(.006, .002, .002), line * mk * .8);
        col += uCrackCol * line * lit * mk; }
      // bordo della bocca sporco: la roccia si strappa in carne scura irregolare e la sporcizia sfuma sulla roccia (niente linea netta)
      { float ea = abs(ang) - uMouth, en = fbm3(P * 11. + vec3(3., 1., 5.)), en2 = vn(P * 34. + 2.);
        float torn = 1. - smoothstep(.015, .035 + .15 * en + .03 * en2, ea), halo = 1. - smoothstep(.08, .34 + .22 * en, ea);
        vec3 fl2 = vec3(.085, .013, .02) * (.45 + 1.3 * fbm3(P * 22.));
        col *= 1. - .5 * halo * (1. - torn) * uCorner;
        col = mix(col, fl2, torn * .92 * uCorner); }
      // occhi: una cavita' scavata nella roccia (bordo irregolare, buio sul fondo) e dentro una palla rossa lucida con la pupilla a fessura, come nel riferimento; due, uno per lato
      col *= uTintBody;   // tinta del corpo (1,1,1 = originale)
      vec3 ev = normalize(vec3(.1, .52, .84 * sign(p.z + 1e-4)));
      // in penombra l'occhio segue il labbro alto: a bocca spalancata la testa si piega indietro (e l'occhio si stringe)
      float gape = uRim > .5 ? smoothstep(.05, .84, uMouth) : 0., tip = .3 * gape;
      ev.xy = mat2(cos(tip), sin(tip), -sin(tip), cos(tip)) * ev.xy;
      vec3 eu = normalize(vec3(0., 1., 0.) - ev * ev.y), ep = cross(eu, ev);
      vec2 q = vec2(dot(P, ep), dot(P, eu)) - vec2(dot(ev, ep), dot(ev, eu));
      float er = length(q), rc = .31 * (.82 + .36 * vn(P * 13. + 5.)) * (1. + .12 * smoothstep(0., .2, q.y));
      float cav = smoothstep(rc, rc * .62, er);
      col = mix(col, col * .12 + vec3(.012, .004, .004), cav);
      col *= 1. - .55 * smoothstep(rc * 1.35, rc, er);   // ombra sul bordo: il labbro della cavita'
      vec2 qb = q - vec2(0., -.012); float rb = .19, rr = length(qb);
      if (uRim > .5) {
        // in penombra: occhio vero, infossato e socchiuso, scuro e bagnato, con il riflesso pallido degli animali al buio
        float lx = qb.x / .2, ly = qb.y + .3 * qb.x * sign(ep.x);                       // mandorla inclinata: l'angolo verso la bocca e' piu' basso
        float blink = smoothstep(.012, .045, abs(fract(uTime / 5.7) - .5));              // un battito di palpebre ogni tanto
        float h = .082 * (1. - .32 * gape) * max(0., 1. - lx * lx) * (.12 + .88 * blink);
        float open = smoothstep(h, h * .55, abs(ly)) * step(abs(lx), 1.);
        col *= 1. - .6 * smoothstep(.07, .0, abs(abs(ly) - h - .012)) * step(abs(lx), 1.15);   // piega scura delle palpebre
        vec2 iq = vec2(qb.x, ly); float ir = length(iq);
        float grain = .65 + .7 * vn(vec3(atan(iq.y, iq.x) * 9., ir * 40., 2.));          // fibre dell'iride
        vec3 ball = vec3(.022, .014, .012) * (1. - .5 * abs(lx));                        // il bianco non e' bianco: quasi nero
        ball = mix(ball, vec3(.12, .062, .016) * grain, smoothstep(.092, .074, ir));      // iride ambra spenta
        ball = mix(ball, vec3(.004, .002, .001), smoothstep(.042 - .014 * uSuck, .03 - .014 * uSuck, ir));   // pupilla tonda, si stringe mentre risucchia
        ball *= .35 + .65 * smoothstep(h, -h, ly);                                       // ombra della palpebra alta
        ball += vec3(.7, .66, .55) * smoothstep(.021, .005, length(iq - vec2(-.022, .016)));   // un solo riflesso, piccolo
        col = mix(col, ball * (1. + .4 * uSuck) * smoothstep(.62, 1., uReveal) * (1. - smoothstep(.05, .45, uDissolve)), open);
      } else if (rr < rb) {
        vec2 bq = qb / rb; float zz = sqrt(max(0., 1. - dot(bq, bq)));
        float sh = .3 + .7 * max(dot(vec3(bq, zz), normalize(vec3(-.4, .55, .72))), 0.);
        vec3 ball = vec3(.3, .028, .02) * sh * (.35 + .65 * zz) * (.9 + .1 * uPulse + .2 * uSuck) * uTintEye * uEye * smoothstep(.62, 1., uReveal) * (1. - smoothstep(.05, .45, uDissolve));   // rosso sangue secco, opaco: niente bagliore
        ball *= 1. - .5 * smoothstep(.05, .9, bq.y) * .6;   // la palpebra superiore ombreggia
        float slit = smoothstep(.42, .2, abs(bq.x) * (1. + 2.2 * abs(bq.y))) * smoothstep(.95, .75, abs(bq.y));
        ball = mix(ball, vec3(.01, .002, .002), slit * .95);
        ball += vec3(.7, .45, .4) * smoothstep(.2, .0, length(bq - vec2(-.38, .42))) * .12;
        col = mix(col, ball, smoothstep(rb, rb * .93, rr));
      }
    }
    col += vec3(.2, .17, .2) * pow(1. - max(dot(N, V), 0.), 4.) * uRim;   // filo di luce sul bordo (solo in penombra)
    col = mix(col, vec3(.01, .008, .01), ed * .9) + uCrackCol * uBurnGlow * pow(ed, 3.) * (.45 + .9 * vn(p * 26. + uTime * 1.6));   // bordo che brucia: nero con brace viva
    gl_FragColor = vec4(col * mix(.05, 1., uReveal), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

// facce di taglio (labbro alto e basso): carne bordeaux umida con fili e venature, piu' scura verso la gola
const CUT_FRAG = `
  uniform float uTime, uFade, uSuck, uPulse, uReveal, uDissolve, uCorner; uniform vec3 uTintFlesh; varying vec3 vLocal, vN, vView; varying vec2 vUv;
  ${NOISE}
  ${ERODE}
  ${FOG_F}
  void main() {
    if (h31(floor(vLocal * 90.)) > uFade) discard;
    float ed = erodeEdge(vLocal * 1.3, .5, 0.); if (ed < 0.) discard;
    float r = vUv.x, depth = 1. - r;
    // angolo della bocca sporco: dove le due facce si incontrano la carne e' strappata e sfrangiata (bordo irregolare, non una V netta)
    float tn = fbm3(vec3(vUv * vec2(7., 15.), 5.3)), tn2 = vn(vec3(vUv * vec2(26., 40.), 1.7));
    if (r < uCorner * (.03 + .11 * smoothstep(.32, .72, tn) + .05 * tn2 * smoothstep(.45, .8, tn))) discard;
    float fl = fbm3(vec3(vUv * vec2(6., 9.), 2.));
    float v = 1. - abs(2. * fbm3(vec3(vUv * vec2(9., 14.), uTime * .04) + 4.) - 1.), strand = smoothstep(.82, .96, v);
    vec3 flesh = mix(vec3(.1, .014, .026), vec3(.004, .001, .002), smoothstep(.0, .55, depth)) * (.5 + .8 * fl);
    float clot = smoothstep(.56, .74, fbm3(vec3(vUv * vec2(10., 16.), 8.8))) * smoothstep(.0, .6, 1. - r * 1.1), wet = pow(smoothstep(.6, .9, fbm3(vec3(vUv * vec2(13., 22.), 3.1))), 2.);
    flesh = mix(flesh, vec3(.02, .006, .008), clot * .8 * uCorner) + vec3(.07, .012, .02) * smoothstep(.0, .35, r + tn * .2) * (1. - r) * .6 * uCorner;   // grumi scuri e carne un po' piu' viva verso l'angolo
    vec3 col = flesh + vec3(.2, .09, .1) * wet * (.25 + .5 * r) * .5 * uCorner + vec3(.4, .05, .07) * strand * (.1 + .5 * r * r) * (.7 + .4 * uPulse) + vec3(.5, .08, .03) * pow(depth, 5.) * (.02 + .3 * uSuck);
    col *= uTintFlesh;
    col = mix(col, vec3(.01, .008, .01) + vec3(.35, .05, .015) * ed * ed * .35, ed * .92);
    gl_FragColor = vec4(col * mix(.05, 1., uReveal), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

const TOOTH_FRAG = `
  uniform float uFade, uReveal, uDissolve; uniform vec3 uTintTooth; varying vec3 vLocal, vN, vView; varying vec2 vUv;
  ${NOISE}
  ${ERODE}
  ${FOG_F}
  void main() {
    if (h31(floor(vLocal * 90.)) > uFade) discard;
    float ed = erodeEdge(vLocal * 1.3 + 3.7, .5, 0.); if (ed < 0.) discard;
    vec3 N = normalize(vN), V = normalize(vView); float dif = max(dot(N, normalize(vec3(-.3, .8, .6))), 0.);
    vec3 bone = mix(vec3(.07, .03, .025), vec3(.56, .46, .3), smoothstep(.0, .85, vUv.y)) * (.35 + .7 * dif);   // radice bordeaux scura, punta d'avorio
    bone = mix(bone, vec3(.03, .02, .015), smoothstep(.93, 1., vUv.y) * .5);
    bone *= (.75 + .45 * fbm3(vLocal * 16.));
    bone += vec3(.5, .1, .05) * pow(1. - max(dot(N, V), 0.), 3.) * .15;
    bone *= uTintTooth;
    bone = mix(bone, vec3(.01, .008, .01), ed * .92);
    gl_FragColor = vec4(bone * mix(.05, 1., uReveal), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;


// fili di carne/saliva tesi tra i due labbri vicino all'angolo (come nel riferimento): sottili, scuri, semitrasparenti; si tendono quando la bocca si apre e si spezzano se si allarga troppo
const STRAND_VERT = `
  attribute float aA; varying vec3 vLocal; varying float vA;
  #include <fog_pars_vertex>
  void main() { vLocal = position; vA = aA; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const STRAND_FRAG = `
  uniform float uFade, uReveal, uDissolve; varying vec3 vLocal; varying float vA;
  ${NOISE}
  ${ERODE}
  ${FOG_F}
  void main() {
    if (h31(floor(vLocal * 90.)) > uFade) discard;
    float ed = erodeEdge(vLocal * 1.3 + 9.1, .5, 0.); if (ed < 0.) discard;
    vec3 col = vec3(.2, .035, .05) + vec3(.16, .08, .09) * h31(floor(vLocal * 40.));
    gl_FragColor = vec4(col * mix(.05, 1., uReveal), vA * (1. - ed));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;
const NSTR = 9, SSEG = 9;

function mat(frag, uniforms, vert = VERT) {
  return new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uniforms), fog: true, side: THREE.DoubleSide, transparent: false });
}

// faccia di taglio: mezzo disco nel piano y = 0, x da 0 al bordo della sfera, z da -1 a 1
function lipFace(low) {
  const nr = low ? 8 : 14, nz = low ? 14 : 26, pos = [], uv = [], idx = [];
  for (let j = 0; j <= nz; j++) { const z = -1 + 2 * j / nz, w = Math.sqrt(Math.max(0, 1 - z * z)); for (let i = 0; i <= nr; i++) { pos.push(w * i / nr, 0, z); uv.push(i / nr, j / nz); } }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nr; i++) { const a = j * (nr + 1) + i, b = a + 1, c = a + nr + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx); return g;
}

// un dente: cono a quattro lati con la base nell'origine e la punta lungo +y, poi orientato e spostato
const Y = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), m = new THREE.Matrix4(), s1 = new THREE.Vector3(1, 1, 1);
function tooth(base, dir, len, rad) {
  const g = new THREE.ConeGeometry(rad, len, 4, 1, true); g.translate(0, len / 2, 0);
  q.setFromUnitVectors(Y, dir.clone().normalize()); m.compose(base, q, s1); g.applyMatrix4(m); return g.index ? g.toNonIndexed() : g;
}

// denti lungo il semicerchio del labbro (nel piano y = 0): side = +1 labbro alto (denti verso -y), -1 labbro basso (verso +y). I due labbri sono sfalsati: i denti si incastrano.
function lipTeeth(side, count, low) {
  const parts = [], rnd = (() => { let s = side > 0 ? 17 : 41; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
  for (let i = 0; i < count; i++) {
    const u = (i + (side > 0 ? .5 : 1)) / (count + 1), a = Math.PI * (.08 + .84 * u), x = Math.sin(a), z = Math.cos(a), mid = 1 - Math.abs(2 * u - 1);
    const fang = Math.abs(u - (side > 0 ? .4 : .62)) < .06 || Math.abs(u - (side > 0 ? .78 : .2)) < .04, len = (fang ? .38 : .13 + .17 * mid * mid) * (.8 + .4 * rnd()), rad = (fang ? .085 : .06 + .024 * mid) * (.85 + .3 * rnd());
    const base = new THREE.Vector3(x * .975, 0, z * .975), dir = new THREE.Vector3(-x * .3 + (rnd() - .5) * .25, -side * .95, -z * .3 + (rnd() - .5) * .25);
    parts.push(tooth(base, dir, len, rad));
  }
  return parts;
}

export function createPacmanDemon({ lowQuality = false } = {}) {
  const U = { uTime: { value: 0 }, uMouth: { value: .05 }, uFade: { value: 0 }, uSuck: { value: 0 }, uPulse: { value: 0 }, uRockOn: { value: 0 }, uEye: { value: 1 }, uRim: { value: 0 }, uReveal: { value: 1 }, uDissolve: { value: 0 }, uCrackCol: { value: new THREE.Vector3(1, .25, .04) }, uTintBody: { value: new THREE.Vector3(1, 1, 1) }, uTintEye: { value: new THREE.Vector3(1, 1, 1) }, uTintFlesh: { value: new THREE.Vector3(1, 1, 1) }, uTintTooth: { value: new THREE.Vector3(1, 1, 1) }, uCrackAmt: { value: 1 }, uBurnGlow: { value: 1 }, uCorner: { value: 1 }, uSpotK: { value: 1 }, uSpots: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 1, 0, 0)) }, uRock: { value: null } };
  const bodyMat = mat(BODY_FRAG, U, BODY_VERT), cutMat = mat(CUT_FRAG, U), toothMat = mat(TOOTH_FRAG, U);
  // texture della roccia: caricata senza bloccare nulla; finche' non arriva il corpo usa un rumore scuro
  const rockTex = new THREE.Texture(); rockTex.wrapS = rockTex.wrapT = THREE.RepeatWrapping; rockTex.colorSpace = THREE.SRGBColorSpace; rockTex.anisotropy = 4; U.uRock.value = rockTex;
  const ready = new Promise((res) => {
    const img = new Image(); img.decoding = 'async';
    img.onload = () => { rockTex.image = img; rockTex.needsUpdate = true; U.uRockOn.value = 1; res(true); };
    img.onerror = () => res(false);
    img.src = new URL('../../assets/tex/pacman_rock.jpg', import.meta.url).href;
  });
  const root = new THREE.Group(); root.name = 'pacman-demoniaco'; root.visible = false;
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, lowQuality ? 36 : 56, lowQuality ? 24 : 38), bodyMat); body.frustumCulled = false; body.name = 'corpo';
  // le facce interne e i denti sono dentro a un perno per labbro: ruotano di +/- la meta' dell'apertura attorno all'asse z
  const faceGeo = lipFace(lowQuality), upper = new THREE.Group(), lower = new THREE.Group();
  const teethN = lowQuality ? 13 : 19, upTeeth = mergeGeometries(lipTeeth(1, teethN, lowQuality)), dnTeeth = mergeGeometries(lipTeeth(-1, teethN - 1, lowQuality));
  for (const [g, face, teeth] of [[upper, faceGeo, upTeeth], [lower, faceGeo, dnTeeth]]) {
    const f = new THREE.Mesh(face, cutMat); f.frustumCulled = false; const t = new THREE.Mesh(teeth, toothMat); t.frustumCulled = false; g.add(f, t);
  }
  // fili tesi tra i labbri: estremi fissi sulle due facce (ruotano con esse), curva che si affloscia verso l'angolo
  const strandPar = Array.from({ length: NSTR }, (_, i) => { const h = (k) => { const s = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); }; return { xu: .1 + .42 * h(1), zu: -.78 + 1.56 * (i + .5 * h(2)) / NSTR, xl: .1 + .46 * h(3), dz: (h(4) - .5) * .2, ph: h(5) * 6.28, k: .55 + .45 * h(6) }; });
  const sPos = new Float32Array(NSTR * SSEG * 2 * 3), sA = new Float32Array(NSTR * SSEG * 2), sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sPos, 3)); sg.setAttribute('aA', new THREE.BufferAttribute(sA, 1));
  const strandMat = mat(STRAND_FRAG, U, STRAND_VERT); strandMat.transparent = true; strandMat.depthWrite = false;
  const strands = new THREE.LineSegments(sg, strandMat); strands.frustumCulled = false; strands.name = 'fili'; strands.renderOrder = 2;
  const refreshStrands = () => {
    const a = D.mouth, c = Math.cos(a), s = Math.sin(a), t = U.uTime.value, K = U.uCorner.value; let w = 0, wa = 0;
    for (const q of strandPar) {
      const ux = q.xu * c, uy = q.xu * s, uz = q.zu, lx = q.xl * c, ly = -q.xl * s, lz = q.zu + q.dz, gap = Math.hypot(ux - lx, uy - ly, uz - lz);
      const vis = K * q.k * Math.min(1, Math.max(0, (gap - .05) / .14)) * (1 - Math.min(1, Math.max(0, (gap - .62) / .3)));
      let px = ux, py = uy, pz = uz;
      for (let i = 1; i <= SSEG; i++) {
        const u = i / SSEG, sag = Math.sin(Math.PI * u), x = ux + (lx - ux) * u - sag * gap * .3, y = uy + (ly - uy) * u, z = uz + (lz - uz) * u + Math.sin(t * .9 + q.ph + u * 6) * .022 * sag * (.4 + gap);
        sPos[w++] = px; sPos[w++] = py; sPos[w++] = pz; sPos[w++] = x; sPos[w++] = y; sPos[w++] = z; px = x; py = y; pz = z;
        sA[wa++] = vis * (.55 + .4 * Math.sin(Math.PI * (i - 1) / SSEG)); sA[wa++] = vis * (.55 + .4 * Math.sin(Math.PI * i / SSEG));
      }
    }
    sg.attributes.position.needsUpdate = sg.attributes.aA.needsUpdate = true;
  };
  root.add(body, upper, lower, strands);
  const D = { group: root, uniforms: U, ready, texture: rockTex, materials: [bodyMat, cutMat, toothMat, strandMat], radius: 1, mouth: .05 };
  // meta' apertura in radianti (ogni labbro a +/- mouth)
  D.setMouth = (a) => { D.mouth = a; U.uMouth.value = a; upper.rotation.z = a; lower.rotation.z = -a; refreshStrands(); };
  D.setFade = (k) => { U.uFade.value = k; };
  D.setDissolve = (k) => { U.uDissolve.value = k; };
  // crepe: hue 0 = rosso, 1 = arancio; glow = luminosita'
  D.setCracks = ({ glow = 1.4, hue = .55, amt = 1, burn = 1.3 } = {}) => { const h = Math.max(0, Math.min(1, hue)); U.uCrackCol.value.set(1, .07 + .36 * h, .015 + .04 * h).multiplyScalar(glow); U.uCrackAmt.value = amt; U.uBurnGlow.value = burn; };
  D.setSpots = (dirs, gains, k = 1) => { for (let i = 0; i < 6; i++) { const s = U.uSpots.value[i], v = dirs[i]; if (v) s.set(v.x, v.y, v.z, gains[i] || 0); else s.w = 0; } U.uSpotK.value = k; };
  // tinte moltiplicative per parte (1,1,1 = colori originali): part = body | eye | flesh | tooth
  D.setTint = (part, r, g, b) => { const u = { body: U.uTintBody, eye: U.uTintEye, flesh: U.uTintFlesh, tooth: U.uTintTooth }[part]; if (u) u.value.set(r, g, b); };
  D.setCorner = (k) => { U.uCorner.value = k; refreshStrands(); };
  D.update = (dt) => { U.uTime.value += dt; refreshStrands(); };
  D.metrics = { triangles: body.geometry.index.count / 3 + faceGeo.index.count / 3 * 2 + (upTeeth.attributes.position.count + dnTeeth.attributes.position.count) / 3, drawCalls: 1 + 2 * 2 + 1 };
  D.dispose = () => { for (const o of [body, ...upper.children, ...lower.children]) o.geometry.dispose(); rockTex.dispose(); bodyMat.dispose(); cutMat.dispose(); toothMat.dispose(); strandMat.dispose(); sg.dispose(); };
  D.setMouth(.05); return D;
}
