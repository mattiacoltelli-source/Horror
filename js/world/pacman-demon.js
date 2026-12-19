// PAC-MAN DEMONIACO (sala della folla, versione Alice): una sfera scura con una fetta tolta (la bocca), denti storti lungo i due labbri, due corna corte,
// un occhio a fessura che brilla e crepe di brace sul corpo. La bocca si apre e si chiude con un moto continuo (mai a scatti): chiusa e' un ghigno sottile con i denti incastrati.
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

const VERT = `
  varying vec3 vLocal, vN, vView; varying vec2 vUv;
  #include <fog_pars_vertex>
  void main() {
    vLocal = position; vUv = uv; vN = normalize(normalMatrix * normal);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vView = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const FOG_F = `#include <fog_pars_fragment>`;

// corpo: roccia carbonizzata con placche e crepe di brace (texture ritagliata dal riferimento, in triplanare), occhio pallido sul fianco, gola quasi nera
const BODY_FRAG = `
  uniform float uTime, uMouth, uFade, uSuck, uPulse, uRockOn, uInside; uniform sampler2D uRock; varying vec3 vLocal, vN, vView; varying vec2 vUv;
  ${NOISE}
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
    if ((gl_FrontFacing || uInside > .5) && abs(ang) < uMouth && p.x > -.02) discard;   // dentro la bocca resta la parete interna (la gola), non il fondale
    if (h31(floor(p * 90.)) > uFade) discard;
    vec3 N = normalize(vN), V = normalize(vView), P = normalize(p);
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
      // bordo: appena un filo di luce fredda
      col += vec3(.1, .07, .07) * pow(1. - max(dot(N, V), 0.), 3.);
      // occhio pallido, due (uno per lato), sopra l'angolo della bocca: orbita scura, sclera lattea, pupilla piccola, venature rosse
      vec3 ev = normalize(vec3(.62, .6, .5 * sign(p.z + 1e-4)));
      float d = acos(clamp(dot(P, ev), -1., 1.));
      float socket = smoothstep(.26, .1, d) * .95;
      col *= 1. - socket;
      if (d < .095) {
        vec3 sc = vec3(.52, .4, .36) * (.28 + .4 * smoothstep(.095, .0, d)) * (.6 + .5 * dif);
        float ve = smoothstep(.5, .85, fbm3(P * 70. + 3.)) * smoothstep(.02, .1, d);
        sc = mix(sc, vec3(.45, .05, .04), ve * .8);
        vec3 ep = normalize(cross(ev, vec3(0., 1., 0.))); vec3 eu = cross(ep, ev); vec2 q = vec2(dot(P, ep), dot(P, eu));
        float pup = smoothstep(.026, .016, length(q * vec2(1., 1.2) - vec2(.008, 0.)));
        sc = mix(sc, vec3(.012), pup);
        sc += vec3(1., .9, .8) * smoothstep(.014, .0, length(q - vec2(-.025, .03))) * .7;
        col = mix(col, sc, smoothstep(.095, .08, d));
      }
    }
    gl_FragColor = vec4(col, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

// facce di taglio (labbro alto e basso): carne bordeaux umida con fili e venature, piu' scura verso la gola
const CUT_FRAG = `
  uniform float uTime, uFade, uSuck, uPulse; varying vec3 vLocal, vN, vView; varying vec2 vUv;
  ${NOISE}
  ${FOG_F}
  void main() {
    if (h31(floor(vLocal * 90.)) > uFade) discard;
    float r = vUv.x, depth = 1. - r;
    float fl = fbm3(vec3(vUv * vec2(6., 9.), 2.));
    float v = 1. - abs(2. * fbm3(vec3(vUv * vec2(9., 14.), uTime * .04) + 4.) - 1.), strand = smoothstep(.82, .96, v);
    vec3 flesh = mix(vec3(.1, .014, .026), vec3(.004, .001, .002), smoothstep(.0, .55, depth)) * (.5 + .8 * fl);
    vec3 col = flesh + vec3(.4, .05, .07) * strand * (.1 + .5 * r * r) * (.7 + .4 * uPulse) + vec3(.5, .08, .03) * pow(depth, 5.) * (.02 + .3 * uSuck);
    gl_FragColor = vec4(col, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

const TOOTH_FRAG = `
  uniform float uFade, uInside; varying vec3 vLocal, vN, vView; varying vec2 vUv;
  ${NOISE}
  ${FOG_F}
  void main() {
    if (h31(floor(vLocal * 90.)) > uFade) discard;
    vec3 N = normalize(vN), V = normalize(vView); float dif = max(dot(N, normalize(vec3(-.3, .8, .6))), 0.);
    vec3 bone = mix(vec3(.07, .03, .025), vec3(.56, .46, .3), smoothstep(.0, .85, vUv.y)) * (.35 + .7 * dif);   // radice bordeaux scura, punta d'avorio
    bone = mix(bone, vec3(.03, .02, .015), smoothstep(.93, 1., vUv.y) * .5);
    bone *= (.75 + .45 * fbm3(vLocal * 16.));
    bone += vec3(.5, .1, .05) * pow(1. - max(dot(N, V), 0.), 3.) * .15;
    bone = mix(bone, bone * vec3(.62, .46, .42) + vec3(.05, .004, .004) * (1. - vUv.y), uInside);   // visti da dentro: piu' scuri e sporchi di rosso
    gl_FragColor = vec4(bone, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

function mat(frag, uniforms) {
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uniforms), fog: true, side: THREE.DoubleSide, transparent: false });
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
  const U = { uTime: { value: 0 }, uMouth: { value: .05 }, uFade: { value: 0 }, uSuck: { value: 0 }, uPulse: { value: 0 }, uRockOn: { value: 0 }, uRock: { value: null }, uInside: { value: 0 } };
  const bodyMat = mat(BODY_FRAG, U), cutMat = mat(CUT_FRAG, U), toothMat = mat(TOOTH_FRAG, U);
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
    root.add(body, upper, lower);
  const D = { group: root, uniforms: U, ready, texture: rockTex, materials: [bodyMat, cutMat, toothMat], radius: 1, mouth: .05 };
  // meta' apertura in radianti (ogni labbro a +/- mouth)
  D.setMouth = (a) => { D.mouth = a; U.uMouth.value = a; upper.rotation.z = a; lower.rotation.z = -a; };
  D.setFade = (k) => { U.uFade.value = k; };
  D.update = (dt) => { U.uTime.value += dt; };
  D.metrics = { triangles: body.geometry.index.count / 3 + faceGeo.index.count / 3 * 2 + (upTeeth.attributes.position.count + dnTeeth.attributes.position.count) / 3, drawCalls: 1 + 2 * 2 };
  D.dispose = () => { for (const o of [body, ...upper.children, ...lower.children]) o.geometry.dispose(); rockTex.dispose(); bodyMat.dispose(); cutMat.dispose(); toothMat.dispose(); };
  D.setMouth(.05); return D;
}
