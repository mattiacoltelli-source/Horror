// IL DEMONE DELLE COLONNE (dalle tavole dell'autore): un corpo senza forma, sospeso, e tredici tentacoli che si avvolgono davvero ai fusti della cappella.
// Corpo: volume con cavita' scavate (tools/demone/corpo.py), colore e normali cotti su una carta sola. Tentacoli: una sola maglia istanziata, piegata nello shader lungo linee calcolate qui.
// Ogni tentacolo e' una corda a lunghezza vera: dalla radice al fusto una curva tesa, poi l'elica sul fusto. Si stacca come si stacca una corda: dalla tangente, mai attraverso la pietra.
// Luce propria nello shader (buco nero alle spalle, cielo freddo, candele da sotto): nessuna luce di scena, la cappella non ricompila niente.
// createDemone({ parent, columns:[[x,z]], sun:[x,y,z], low }) -> { group, ready, body, legs, eyes(k), step(dt, t, camera, fog), grab, drop, burst, prepare }
import * as THREE from 'three';

const V3 = THREE.Vector3, { smoothstep, lerp, clamp } = THREE.MathUtils, DIR = 'assets/models/demone/', TAU = Math.PI * 2, NODES = 84, COIL = .84;
export const SIZE = 1.12;
export const columnRadius = (y) => 1.1 - .13 * smoothstep(y, 1.45, 108);
const OUT = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;
// quanto e' grosso lungo la lunghezza (0 radice, 1 punta), rispetto alla radice
const taper = (s) => (.60 + .52 * Math.exp(-s * 13)) * Math.pow(Math.max(0, 1 - s), .62) * (1 - .30 * smoothstep(s, .15, .75)) + .012;

const LIGHT = `
  uniform vec3 uSun, uSunC, uSky, uLow, uWarm, uFogC; uniform float uFogD, uGloss;
  vec3 lit(vec3 alb, vec3 n, vec3 gn, vec3 w, float occ, float wet) {
    vec3 v = normalize(cameraPosition - w), s = uSun - w; float d2 = dot(s, s); vec3 l = s / sqrt(d2);
    float nl = dot(n, l), nv = clamp(mix(dot(gn, v), dot(n, v), .30), 0., 1.), back = max(0., dot(-v, l));
    vec3 sky = mix(uLow, uSky, .5 + .5 * n.y), sun = uSunC * smoothstep(90., 12., sqrt(d2));
    float cand = exp(-w.y * .085) * (.35 + .65 * max(0., -n.y * .7 + .3));
    vec3 c = alb * (sky + sun * max(0., nl * .85 + .15) + uWarm * cand * .7 + vec3(.52, .42, .44) * nv * nv * exp(-distance(w, cameraPosition) * .075)) * occ;   // l'ultimo termine: da vicino il volume si legge appena
    // pelle umida ma non lucida: un riflesso largo, piu' forte solo quando la luce arriva di taglio
    vec3 h = normalize(l + v); float sp = pow(max(0., dot(n, h)), 26.) * .55 + pow(max(0., dot(n, h)), 7.) * .12, fr = pow(1. - nv, 4.);
    c += sun * step(0., nl) * sp * (.25 + 1.6 * fr) * uGloss * wet * occ + sky * fr * .11 * uGloss * wet * occ;
    c += sun * alb * pow(1. - nv, 3.) * back * back * .9 * occ + sun * pow(1. - nv, 5.) * back * .07 * occ;   // il bordo contro il buco nero
    float f = distance(w, cameraPosition) * uFogD; return mix(uFogC, c, exp(-f * f));
  }`;

export function createDemone({ parent, columns, wall = null, sun = [0, 55.8, -859], low = false }) {
  const group = new THREE.Group(); group.name = 'demone-colonne'; group.visible = false; parent.add(group);
  const U = { uT: { value: 0 }, uSun: { value: new V3(...sun) }, uSunC: { value: new THREE.Color(1.9, 1.02, .52) }, uSky: { value: new THREE.Color(.50, .55, .74) }, uLow: { value: new THREE.Color(.24, .20, .21) }, uWarm: { value: new THREE.Color(.62, .33, .15) }, uFogC: { value: new THREE.Color(0x05070c) }, uFogD: { value: .0065 }, uGloss: { value: .8 },
    uCol: { value: null }, uNrm: { value: null }, uSkin: { value: null }, uSkinN: { value: null }, uBreath: { value: 0 }, uPress: { value: 1 }, uOpen: { value: 0 }, uDim: { value: 1 } };
  const D = { group, U, ok: false, legs: [], body: new THREE.Group(), scale: 1, sunPos: new V3(...sun) }; D.body.name = 'demone-corpo'; group.add(D.body);
  const add = (g, m, order, to = group) => { g.boundingSphere = new THREE.Sphere(new V3(), 1e4); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; to.add(o); return o; };
  const load = (n, srgb) => new Promise((ok) => new THREE.TextureLoader().load(DIR + n, (t) => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = low ? 1 : 4; ok(t); }, undefined, () => ok(null)));

  // ---------------------------------------------------------------- corpo
  const bodyMat = new THREE.ShaderMaterial({ uniforms: U,
    vertexShader: `attribute float aKind; uniform float uT, uBreath, uPress; uniform vec4 uRoot[13]; varying vec2 vUv; varying vec3 vW, vN; varying float vK, vR;
      void main() { vUv = uv; vK = aKind; vec3 p = position, d = normalize(p); float skin = 1. - step(.01, aKind);
        // respira, e da dentro qualcosa preme e si sposta sotto la pelle
        float b = sin(d.x * 5.1 + uT * .9) * sin(d.y * 4.3 - uT * .7) * sin(d.z * 4.7 + uT * .55);
        p += d * (uBreath * .11 * (1. - .6 * abs(d.y)) + uPress * .17 * smoothstep(.25, .9, b)) * skin; vR = 0.; for (int i = 0; i < 13; i++) { float al = dot(position, uRoot[i].xyz); vR = max(vR, smoothstep(2.9, 3.9, al) * smoothstep(uRoot[i].w * 2.3, uRoot[i].w * 1.2, length(position - uRoot[i].xyz * al))); } vR *= skin;   // vicino all'attacco di un tentacolo
        vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D uCol, uNrm, uSkin; uniform mat3 uRot; uniform float uT, uDim; varying vec2 vUv; varying vec3 vW, vN; varying float vK, vR; ${LIGHT}
      void main() { vec3 alb = texture2D(uCol, vUv).rgb, n = normalize(uRot * (texture2D(uNrm, vUv).xyz * 2. - 1.)); float horn = step(.01, vK), lum = dot(alb, vec3(.33));
        alb *= 1. / (1. + 9. * max(0., lum - .06)); alb = mix(alb * vec3(.60, .49, .50), mix(vec3(.012, .008, .008), vec3(.055, .036, .028), vK * vK), horn); vec3 sk = texture2D(uSkin, vUv * vec2(9., 5.)).rgb; alb = mix(alb, mix(vec3(.030, .020, .021), sk, .55) * (.6 + 2.2 * min(lum, .3)), vR * .85); n = normalize(mix(mix(n, normalize(vN), .22), vN, horn));
        gl_FragColor = vec4(lit(alb, n, normalize(vN), vW, 1., mix(.35 + .9 * smoothstep(.0, .25, lum), .7, horn)) * uDim, 1.); ${OUT} }` });
  bodyMat.uniforms = { ...U, uRot: { value: new THREE.Matrix3() }, uRoot: { value: Array.from({ length: 13 }, () => new THREE.Vector4(0, 1, 0, 0)) } };

  // ---------------------------------------------------------------- un tentacolo diritto: x,z = sezione (in raggi; x = verso fuori), y = nodo
  const legGeometry = () => {
    const rings = low ? NODES : Math.round(NODES * 1.35), sides = low ? 9 : 12, P = [], N = [], X = [], K = [], I = [], turn = []; let acc = 0; const vAt = (s) => turn[Math.min(rings, Math.round(s * rings))];
    for (let i = 0; i <= rings; i++) { turn.push(acc); acc += (30 / rings) / (TAU * 2 * .8 * Math.max(.06, taper(i / rings))); }
    for (let i = 0; i <= rings; i++) { const s = i / rings, y = s * (NODES - 1);
      for (let j = 0; j <= sides; j++) { const a = j / sides * TAU, back = Math.max(0, Math.cos(a)), knot = .5 + .5 * Math.sin(turn[i] * TAU * 11), r = 1 + .13 * back * knot + .05 * Math.sin(a * 3 + i * .7) * (1 - s), flat = a > 1.9 && a < 4.38 ? .93 : 1; P.push(Math.cos(a) * r * flat, y, Math.sin(a) * r); N.push(Math.cos(a), 0, Math.sin(a)); X.push(turn[i], j / sides); K.push(0);
        if (i < rings && j < sides) { const q = i * (sides + 1) + j, w = q + sides + 1; I.push(q, q + 1, w, q + 1, w + 1, w); } } }
    // spine d'osso: due file sui fianchi, denti piu' piccoli sul dorso. Mai dalla parte della pietra
    let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const spike = (s, a, len, wid) => { const k0 = P.length / 3, y = s * (NODES - 1), rad = taper(s), ny = (wid * rad * .9) / 30 * (NODES - 1), ca = Math.cos(a), sa = Math.sin(a), v = vAt(s), lean = len * rad * .9 / 30 * (NODES - 1);
      const F = low ? 4 : 6, rings_ = [[.84, 1.15, -.1], [1 + len * .28, .62, .08], [1 + len * .68, .32, .42], [1 + len * .9, 0, 1.15]]; for (const [h, w, up] of rings_) for (let q = 0; q < (w ? F : 1); q++) { const b = q / F * TAU, t = Math.cos(b) * wid * w, e = Math.sin(b) * w; P.push(ca * h - sa * t, y + e * ny + up * lean, sa * h + ca * t); N.push(ca * .35 - sa * Math.cos(b), Math.sin(b), sa * .35 + ca * Math.cos(b)); X.push(v, a / TAU); K.push(.06 + .8 * clamp(up, 0, 1)); }
      for (let q = 0; q < F; q++) { const r = (q + 1) % F; for (const o of [0, F]) I.push(k0 + o + q, k0 + o + r, k0 + o + F + q, k0 + o + r, k0 + o + F + r, k0 + o + F + q); I.push(k0 + 2 * F + q, k0 + 2 * F + r, k0 + 3 * F); } };
    for (let s = .10; s < .965;) { const r = taper(s); for (const sd of [1, -1]) if (rnd() > .34) spike(Math.min(.97, s + rnd() * .010), sd * (1.1 + rnd() * .75), .16 + .44 * rnd() * rnd(), .10 + .05 * rnd()); if (rnd() > .6) spike(s, (rnd() - .5) * 1.4, .10 + .18 * rnd(), .09); s += Math.max(.011, r * .046) * (low ? 1.5 : 1); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(X, 2)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I); return g;
  };
  let data = null, tex = null, legMat = null, shadeMat = null;
  const PICK = `uniform highp sampler2D uLine; attribute float aLeg;
      vec4 pick(float i, float r) { float q = clamp(i, 0., ${(NODES - 1).toFixed(1)}), a = floor(q), y = aLeg * 3. + r; vec4 k = texelFetch(uLine, ivec2(int(a), int(y)), 0), m = texelFetch(uLine, ivec2(min(int(a) + 1, ${NODES - 1}), int(y)), 0); return mix(k, m, q - a); }`;
  const buildLegs = (n) => {
    data = new Float32Array(NODES * n * 3 * 4); tex = new THREE.DataTexture(data, NODES, n * 3, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
    const ids = () => new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1), line = { value: tex };
    legMat = new THREE.ShaderMaterial({ uniforms: { ...U, uLine: line },
      vertexShader: `attribute float aKind; varying vec2 vUv; varying vec3 vW, vN, vA, vB; varying float vK, vIn, vS; ${PICK}
        void main() { vec4 p = pick(position.y, 0.), n = pick(position.y, 1.), b = pick(position.y, 2.); vec3 N = normalize(n.xyz), B = normalize(b.xyz), T = cross(N, B);
          float sq = n.w; vec2 o = position.xz; o.x *= 1. - .10 * sq * step(o.x, 0.);   // contro la pietra si schiaccia
          vW = p.xyz + (N * o.x + B * o.y) * p.w; vN = N * normal.x + T * normal.y + B * normal.z; vA = T; vB = normalize(cross(T, vN)); vUv = uv + vec2(aLeg * .37, aLeg * .21); vK = aKind; vS = position.y / ${(NODES - 1).toFixed(1)}; vIn = sq * smoothstep(-.1, -.95, normal.x);
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
      fragmentShader: `uniform sampler2D uSkin, uSkinN; uniform float uDim; varying vec2 vUv; varying vec3 vW, vN, vA, vB; varying float vK, vIn, vS; ${LIGHT}
        void main() { vec3 alb = texture2D(uSkin, vUv).rgb, m = texture2D(uSkinN, vUv).xyz; float horn = step(.01, vK); vec3 N = normalize(vN), n = normalize(N + (normalize(vA) * (m.x - .5) + normalize(vB) * (m.y - .5)) * 1.25 * (1. - horn));
          float big = .72 + .28 * sin(vUv.x * 3.1 + vUv.y * 6.283) ; alb = mix(alb * vec3(1.05, .88, .92) * big, mix(alb * .8, vec3(.048, .034, .027), smoothstep(.05, .5, vK)), horn);
          float root = 1. - smoothstep(.035, .13, vS + .03 * (m.z - .5)); alb = mix(alb, vec3(.030, .020, .021) * (.55 + .9 * m.z), root * .8 * (1. - horn));   // all'attacco la pelle prende il colore della carne
          float occ = (1. - .88 * vIn) * mix(.55, 1., smoothstep(.02, .12, vS)) * mix(.45 + .55 * m.z, 1., horn);
          gl_FragColor = vec4(lit(alb, n, N, vW, occ, mix(.3 + .8 * m.z, .7, horn)) * uDim, 1.); ${OUT} }` });
    const g = legGeometry(); g.instanceCount = n; g.setAttribute('aLeg', ids()); D.legMesh = add(g, legMat, 0);
    // ombra sulla pietra, sotto ogni giro: senza, i tentacoli sembrano sospesi
    const q = [], w = [], I = [], M = NODES * 2; for (let i = 0; i < M; i++) for (let j = 0; j < 5; j++) { q.push(j / 2 - 1, i / 2, 0); if (i < M - 1 && j < 4) { const a = i * 5 + j, b = a + 5; I.push(a, b, a + 1, a + 1, b, b + 1); } }
    const s = new THREE.InstancedBufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); s.setIndex(I); s.instanceCount = n; s.setAttribute('aLeg', ids());
    shadeMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uLine: line },
      vertexShader: `varying float vA, vX; ${PICK} void main() { vec4 p = pick(position.y, 0.), n = pick(position.y, 1.), b = pick(position.y, 2.); vec3 N = normalize(n.xyz), B = normalize(b.xyz); vX = position.x; vA = n.w;
        vec3 w = p.xyz - N * (p.w * ${COIL.toFixed(2)} - .10) + B * position.x * (p.w * 2.1 + .12); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: `varying float vA, vX; void main() { float a = vA * .78 * smoothstep(1., .30, abs(vX)); if (a < .01) discard; gl_FragColor = vec4(0., 0., 0., a); }` });
    D.shade = add(s, shadeMat, 1);
  };

  // ---------------------------------------------------------------- occhi nelle cavita': palpebra chiusa = carne scura; si aprono solo da vicino
  const eyeMat = new THREE.ShaderMaterial({ uniforms: { ...U, uLook: { value: new V3(0, 0, 1) } },
    vertexShader: `attribute vec4 aEye; attribute vec3 aDir; attribute float aSeed; varying vec3 vP, vW, vN, vD; varying float vS; void main() { vP = position; vD = aDir; vS = aSeed; vec3 p = aEye.xyz + position * aEye.w; vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; vN = mat3(modelMatrix) * position; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uOpen, uT, uDim; uniform vec3 uLook; varying vec3 vP, vW, vN, vD; varying float vS; ${LIGHT}
      float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      void main() { vec3 f = normalize(vD), u = normalize(cross(vec3(sin(vS * 9.), cos(vS * 7.), .3), f)), r = cross(f, u), p = normalize(vP), look = normalize(mix(f, uLook, .55));
        float op = smoothstep(0., 1., clamp(uOpen * 1.7 - vS * .7, 0., 1.)) * (1. - .96 * smoothstep(.93, .97, sin(uT * .7 + vS * 31.))), slit = abs(dot(p, u)) - op * (.20 + .22 * fract(vS * 3.7)) * pow(max(0., 1. - pow(dot(p, r) / .92, 2.)), .8);
        float a = acos(clamp(dot(p, look), -1., 1.)); vec2 q = vec2(dot(p, r), dot(p, u)); float an = atan(q.y, q.x), vein = smoothstep(.55, 1., abs(sin(an * 9. + 3. * sin(a * 7. + vS * 20.)))) * smoothstep(.45, 1.2, a);
        // cornea velata: iride quasi spenta, pupilla grande e sfocata, sangue ai bordi, niente bianco pulito
        vec3 white = mix(vec3(.26, .215, .15), vec3(.15, .028, .02), clamp(vein * .8 + .5 * smoothstep(.5, 1.1, a), 0., 1.)), iris = mix(vec3(.34, .31, .22), vec3(.10, .085, .06), smoothstep(.16, .46, a) * (.75 + .25 * sin(an * 37. + vS * 9.)));
        vec3 eye = mix(iris, white, smoothstep(.40, .56, a)) * mix(.06, 1., smoothstep(.05, .34, a + .05 * sin(an * 3. + vS * 20.))); eye = mix(eye, vec3(.15, .145, .125), .20); eye *= mix(.10, 1., smoothstep(.0, -.17, slit));
        float fold = .5 + .5 * sin(dot(p, u) * 11. + sin(dot(p, r) * 5. + vS * 12.) * 2.2); vec3 lid = mix(vec3(.026, .012, .012), vec3(.046, .019, .018), fold) * mix(.25, 1., smoothstep(.0, .16, slit));
        float in_ = step(slit, 0.); vec3 n = normalize(vN), v = normalize(cameraPosition - vW); vec3 c = mix(lit(lid, n, n, vW, .7, .5), eye * .13 + lit(eye * .5, n, n, vW, 1., 0.) + vec3(.22) * pow(max(0., dot(n, normalize(v + vec3(.2, .5, .1)))), 190.), in_);
        c *= smoothstep(.12, .78, dot(n, v));   // affonda nell'orbita: niente bordo di pallina
        gl_FragColor = vec4(c * uDim, 1.); ${OUT} }` });

  // ---------------------------------------------------------------- polvere e schegge: il volo e' nello shader, qui si scrive solo la partenza
  const CH = low ? 36 : 72, DU = low ? 14 : 26; let ci = 0, di = 0;
  const cloud = (base, n) => { const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k of ['position', 'normal', 'uv']) if (base.attributes[k]) g.setAttribute(k, base.attributes[k]); for (const k of ['aFrom', 'aVel']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(-99), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = n; return g; };
  const chipGeo = cloud(new THREE.TetrahedronGeometry(1, 0), CH), dustGeo = cloud(new THREE.PlaneGeometry(2, 2), DU);
  const chipMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: `attribute vec4 aFrom, aVel; uniform float uT; varying vec3 vW, vN; varying float vS; void main() { float t = uT - aFrom.w; vS = aVel.w; float a = t * (3. + aVel.x); mat3 r = mat3(cos(a), sin(a), 0., -sin(a), cos(a), 0., 0., 0., 1.) * mat3(1., 0., 0., 0., cos(a * .7), sin(a * .7), 0., -sin(a * .7), cos(a * .7));
      vec3 w = aFrom.xyz + aVel.xyz * t; w.y = max(.05, w.y - 4.9 * t * t); float on = step(0., t) * smoothstep(5., 4.4, t); vW = w + r * position * vec3(1., .6, .8) * aVel.w * on; vN = r * normal; gl_Position = on > 0. ? projectionMatrix * viewMatrix * vec4(vW, 1.) : vec4(2., 2., 2., 1.); }`,
    fragmentShader: `varying vec3 vW, vN; varying float vS; ${LIGHT} void main() { gl_FragColor = vec4(lit(vec3(.045, .042, .038), normalize(vN), normalize(vN), vW, 1., 0.), 1.); ${OUT} }` });
  const dustMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, vertexShader: `attribute vec4 aFrom, aVel; uniform float uT; varying vec2 vUv; varying float vA, vS; varying vec3 vW; void main() { float t = uT - aFrom.w, k = clamp(t / 3.6, 0., 1.), on = step(0., t) * step(t, 3.6); vUv = position.xy; vS = aVel.w; vA = on * smoothstep(0., .05, k) * pow(1. - k, 1.6); vec3 w = aFrom.xyz + aVel.xyz * (1. - exp(-t * 1.6)) / 1.6 - vec3(0., .35 * t * t * .5, 0.); vW = w; vec4 v = viewMatrix * vec4(w, 1.); float s = aVel.w * (.45 + 1.5 * sqrt(k)), c = cos(vS * 9. + t * .2), n = sin(vS * 9. + t * .2); v.xy += mat2(c, n, -n, c) * position.xy * s * on; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying vec2 vUv; varying float vA, vS; varying vec3 vW; ${LIGHT} float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec4 a = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1., 0.), vec2(127.1, 311.7)), dot(i + vec2(0., 1.), vec2(127.1, 311.7)), dot(i + 1., vec2(127.1, 311.7)))) * 43758.5); return mix(mix(a.x, a.y, f.x), mix(a.z, a.w, f.x), f.y); }
      void main() { float r = length(vUv), a = vA * smoothstep(1., .1, r + .55 * (n2(vUv * 2.6 + vS * 7.) - .5)) * (.35 + .65 * n2(vUv * 4.3 - vS * 5.)) * .34; if (a < .004) discard; vec3 c = lit(vec3(.20, .18, .165), normalize(vec3(vUv.x, .6, .4)), vec3(0., 1., 0.), vW, 1., 0.); gl_FragColor = vec4(c, a); ${OUT} }` });
  const chips = add(chipGeo, chipMat, 0), dust = add(dustGeo, dustMat, 6); chips.visible = dust.visible = false;
  D.burst = (x, y, z, power = 1) => {   // la pietra che cede sotto la stretta
    const put = (g, i, a, b) => { g.attributes.aFrom.array.set(a, i * 4); g.attributes.aVel.array.set(b, i * 4); }, R = Math.random, t = U.uT.value;
    for (let k = 0; k < Math.round((low ? 5 : 10) * power); k++) { const a = R() * TAU, r = columnRadius(y) + .1, s = .5 + R() * 1.6; put(chipGeo, ci = (ci + 1) % CH, [x + Math.sin(a) * r, y + (R() - .5) * 2.4, z + Math.cos(a) * r, t + R() * .5], [Math.sin(a) * s, R() * 1.5 - .3, Math.cos(a) * s, .05 + R() * R() * .22]); }
    for (let k = 0; k < Math.round((low ? 2 : 4) * power); k++) { const a = R() * TAU, r = columnRadius(y) + .3; put(dustGeo, di = (di + 1) % DU, [x + Math.sin(a) * r, y + (R() - .5) * 2, z + Math.cos(a) * r, t + R() * .2], [Math.sin(a) * .8, -.4 - R() * .5, Math.cos(a) * .8, 1.1 + R() * 1.2]); }
    for (const g of [chipGeo, dustGeo]) for (const k of ['aFrom', 'aVel']) g.attributes[k].needsUpdate = true; D.quietAt = t + 6; chips.visible = dust.visible = true;
  };

  // ---------------------------------------------------------------- la corda
  // presa: { x, z (fusto), y (dove tocca), hand (+1/-1: verso), pitch (salita dell'elica), turns }
  D.grab = (leg, g) => { const R = leg.R, rho = columnRadius(g.y) + leg.r * .42 * COIL, a = Math.atan2(R.x - g.x, R.z - g.z), d = Math.max(rho * 1.02, Math.hypot(R.x - g.x, R.z - g.z)); g.rho = rho; g.th0 = a + g.hand * Math.acos(rho / d); g.c = 0; g.wrap = g.length || g.turns * TAU * rho; const C = new V3(g.x + Math.sin(g.th0) * rho, g.y, g.z + Math.cos(g.th0) * rho); g.C = C; g.l0 = C.distanceTo(R) * 1.12 + .4; leg.grip = g; leg.peel = 0; leg.lam = 1; return g; };
  const H = 24, hx = new Float32Array(H + 1), hy = new Float32Array(H + 1), hz = new Float32Array(H + 1), hs = new Float32Array(H + 1), A = new V3(), B = new V3(), T = new V3(), N = new V3(), O = new V3(), Q = new V3(), W = new V3(), G = new Float32Array(NODES * 3), px = new Float32Array(NODES * 3), fr = new Float32Array(NODES * 3);
  // curva tesa fra radice e fusto; la corda che avanza fa pancia (bow), cosi' non torna mai indietro su se stessa
  const hermite = (R, d, C, tc, m, bow, h) => { let s = 0; for (let i = 0; i <= H; i++) { const t = i / H, t2 = t * t, t3 = t2 * t, a = 2 * t3 - 3 * t2 + 1, b = (t3 - 2 * t2 + t) * m, c = -2 * t3 + 3 * t2, e = (t3 - t2) * m, w = 16 * t2 * (1 - t) * (1 - t) * h; hx[i] = a * R.x + b * d.x + c * C.x + e * tc.x + bow.x * w; hy[i] = a * R.y + b * d.y + c * C.y + e * tc.y + bow.y * w; hz[i] = a * R.z + b * d.z + c * C.z + e * tc.z + bow.z * w; if (i) s += Math.hypot(hx[i] - hx[i - 1], hy[i] - hy[i - 1], hz[i] - hz[i - 1]); hs[i] = s; } return s; };
  const gripLine = (leg, dt, t) => {
    const g = leg.grip, R = leg.R, dh = Math.max(g.rho * 1.02, Math.hypot(R.x - g.x, R.z - g.z)), al = Math.atan2(R.x - g.x, R.z - g.z), cp = Math.cos(g.pitch), sp = Math.sin(g.pitch);
    // dove la corda tocca il fusto adesso: il giro gia' fatto resta incollato, cambia solo il punto di distacco
    let da = (al + g.hand * Math.acos(g.rho / dh) - g.th0) * g.hand; const was = g.c * cp / g.rho; da += Math.round((was - da) / TAU) * TAU; g.c = da * g.rho / cp;
    const th = g.th0 + g.hand * da, C = g.C.set(g.x + Math.sin(th) * g.rho, g.y + g.c * sp, g.z + Math.cos(th) * g.rho), tc = T.set(Math.cos(th) * cp * g.hand, sp, -Math.sin(th) * cp * g.hand), d = C.distanceTo(R);
    let l = g.l0 + g.c; if (l < d * 1.035) { g.l0 += d * 1.035 - l; l = d * 1.035; } else if (l > d * 1.32 + 3) { const k = (l - d * 1.32 - 3) * Math.min(1, dt * 1.5); g.l0 -= k; l -= k; }
    const soft = .55 * d + 2.5, bow = O.set(0, -.75, 0).addScaledVector(leg.axis, leg.curl * .5).normalize(), least = hermite(R, leg.D, C, tc, soft, bow, 0); if (l < least) { g.l0 += least - l; l = least; }   // mai un gomito secco: la corda si allunga quanto serve
    let lo = 0, hi = .6 * d + 3; if (l > least + .01) { for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (hermite(R, leg.D, C, tc, soft, bow, m) > l) hi = m; else lo = m; } } else hi = 0; hermite(R, leg.D, C, tc, soft, bow, (lo + hi) / 2); const real = hs[H], k = l / real;
    leg.l = l; leg.L = l + g.wrap - g.c; const ds = leg.L / (NODES - 1), side = B.crossVectors(tc, leg.D); if (side.lengthSq() < .01) side.set(0, 1, 0); side.normalize();
    let j = 0, loose = false, head = 0, yy = 0, rise = 0; const peel = Math.max(0, leg.peel) * (g.wrap - g.c);
    for (let i = 0; i < NODES; i++) { const s = i * ds;
      if (s < l) { const q = s / k; while (j < H - 1 && hs[j + 1] < q) j++; const f = (q - hs[j]) / Math.max(1e-5, hs[j + 1] - hs[j]), u = s / l, w = Math.sin(u * Math.PI) * (.16 + .03 * d) * (1 - .4 * leg.pull), a1 = Math.sin(u * 7 - t * 1.25 + leg.seed * 9), a2 = Math.sin(u * 11 + t * .8 + leg.seed * 5) * .5;
        G[i * 3] = hx[j] + (hx[j + 1] - hx[j]) * f + side.x * a1 * w; G[i * 3 + 1] = hy[j] + (hy[j + 1] - hy[j]) * f + side.y * a1 * w + a2 * w; G[i * 3 + 2] = hz[j] + (hz[j + 1] - hz[j]) * f + side.z * a1 * w; fr[i] = -1; continue; }
      const w = s - l; if (w <= peel + 1e-4) { const u = g.c + w, rho = columnRadius(g.y) + leg.r * taper(s / leg.L) * COIL, a = g.th0 + g.hand * u * cp / g.rho, sq = .05 * Math.sin(t * 1.1 + leg.seed * 7 - w * .5) * leg.squeeze; G[i * 3] = g.x + Math.sin(a) * (rho + sq * 0); G[i * 3 + 1] = g.y + u * sp + sq; G[i * 3 + 2] = g.z + Math.cos(a) * rho; fr[i] = 1 + clamp((peel - w) / 3, 0, 1); continue; }
      // il resto e' staccato: parte dalla tangente e si riapre, piu' arricciato verso la punta
      if (!loose) { loose = true; const u = g.c + peel, rho = columnRadius(g.y) + leg.r * taper((l + peel) / leg.L) * COIL, a = g.th0 + g.hand * u * cp / g.rho; head = a; A.set(g.x + Math.sin(a) * rho, g.y + u * sp, g.z + Math.cos(a) * rho); yy = 0; rise = g.pitch; }
      const step = Math.min(ds, w - peel), from = yy; yy += step; const sN = s / leg.L, kl = .30 + 1.5 * sN ** 5 * (1 - leg.peel * .5) + .05 * Math.sin(t * 2.1 + leg.seed * 4 - w * .4), kk = lerp(1 / g.rho, kl, smoothstep(from, 0, 1.6)); head += g.hand * kk * step * cp; rise += (.18 * Math.sin(t * 1.3 + leg.seed * 3 + w * .25) - .12 - rise) * .07;
      A.x += Math.cos(head) * Math.cos(rise) * g.hand * step; A.y += Math.sin(rise) * step; A.z -= Math.sin(head) * Math.cos(rise) * g.hand * step; G[i * 3] = A.x; G[i * 3 + 1] = A.y; G[i * 3 + 2] = A.z; fr[i] = 0;
    }
  };
  // il muro di fondo: la corda ci passa sopra appoggiandosi al bordo; piu' in basso resta dalla sua parte
  const overWall = (P, r, ov, i, dt) => {   // ov: quanto quel nodo sta sopra, cambia piano cosi' la corda non salta da un lato all'altro
    const mid = (wall.z0 + wall.z1) / 2, half = (wall.z1 - wall.z0) / 2 + r, dz = Math.abs(P.z - mid), up = wall.top + r - Math.max(0, dz - half) * 4 - P.y; if (up <= 0) return;
    const k = ov[i] += clamp((up < (ov[i] > .5 ? 7 : 3) ? 1 : 0) - ov[i], -dt * 1.6, dt * 1.6); P.y += up * k; if (dz < half) P.z += (mid + (P.z < mid ? -half : half) - P.z) * (1 - k);
    return k > .5 && dz < half;
  };
  const free3 = new Float32Array(NODES * 3), grip3 = new Float32Array(NODES * 3), kF = new Float32Array(NODES * 2), kG = new Float32Array(NODES * 2);
  const bends = (leg, dirs, k) => {   // quanto e da che parte piega a ogni nodo, nel riferimento che viaggia con la corda
    T.copy(leg.D); N.copy(leg.N).addScaledVector(T, -leg.N.dot(T)).normalize(); B.crossVectors(T, N);
    for (let i = 1; i < NODES; i++) { Q.set(dirs[i * 3], dirs[i * 3 + 1], dirs[i * 3 + 2]); O.crossVectors(T, Q); const l = O.length(); if (l < 1e-7) { k[i * 2] = k[i * 2 + 1] = 0; continue; } const an = Math.atan2(l, T.dot(Q)); O.multiplyScalar(1 / l); k[i * 2] = O.dot(N) * an; k[i * 2 + 1] = O.dot(B) * an; T.copy(Q); N.applyAxisAngle(O, an); N.addScaledVector(T, -N.dot(T)).normalize(); B.crossVectors(T, N); }
  };
  const solve = (leg, dt, t) => {
    const m = leg.hold, gripping = !!leg.grip && m > 0; if (gripping) gripLine(leg, dt, t); else fr.fill(-1, 0, NODES);
    const freeL = leg.free * D.scale, L = gripping ? lerp(freeL, leg.L, smoothstep(m, 0, 1)) : freeL, ds = L / (NODES - 1); leg.len = L; W.copy(leg.R); px[0] = W.x; px[1] = W.y; px[2] = W.z; T.copy(leg.D);
    const sw = leg.seed * 20; A.copy(leg.D); let roll = 0;
    if (m < 1) {
      // libero: esce dalla radice, ondeggia, la punta si arriccia
      for (let i = 1; i < NODES; i++) { const s = i / (NODES - 1), c = .05 + 3.0 * s ** 3.2; roll = leg.curl * c * ds * .55; A.applyAxisAngle(leg.axis, roll); O.set(Math.sin(t * 1.1 - s * 5 + sw), Math.sin(t * .8 - s * 4 + sw * 2), Math.cos(t * .95 - s * 5.5 + sw)).multiplyScalar(.055); A.add(O).addScaledVector(D.flow, .30 * (1 - s * .4)); A.y -= .012; A.normalize(); free3[i * 3] = A.x; free3[i * 3 + 1] = A.y; free3[i * 3 + 2] = A.z; }
      bends(leg, free3, kF); if (gripping) { for (let i = 1; i < NODES; i++) { B.set(G[i * 3] - G[i * 3 - 3], G[i * 3 + 1] - G[i * 3 - 2], G[i * 3 + 2] - G[i * 3 - 1]).normalize(); grip3[i * 3] = B.x; grip3[i * 3 + 1] = B.y; grip3[i * 3 + 2] = B.z; } bends(leg, grip3, kG); }
      // da una posa all'altra si mescolano le curvature, non le direzioni: non si ribalta mai. Il colpo parte dalla base e arriva in punta
      T.copy(leg.D); N.copy(leg.N).addScaledVector(T, -leg.N.dot(T)).normalize(); B.crossVectors(T, N);
      for (let i = 1; i < NODES; i++) { const s = i / (NODES - 1), k = gripping ? smoothstep(m * 1.4 - s * .4, 0, 1) : 0, u = kF[i * 2] + (gripping ? (kG[i * 2] - kF[i * 2]) * k : 0), v = kF[i * 2 + 1] + (gripping ? (kG[i * 2 + 1] - kF[i * 2 + 1]) * k : 0), an = Math.hypot(u, v); if (an > 1e-6) { O.copy(N).multiplyScalar(u / an).addScaledVector(B, v / an); T.applyAxisAngle(O, an); N.applyAxisAngle(O, an); B.crossVectors(T, N); }
        W.addScaledVector(T, ds);
        for (const [cx, cz] of columns) { const dx = W.x - cx, dz = W.z - cz, q = Math.hypot(dx, dz), r = columnRadius(W.y) + leg.r * taper(s) * .9; if (q < r) { const f = r / Math.max(q, .05); W.x = cx + dx * f; W.z = cz + dz * f; } }
        const fl = leg.r * taper(s) * .8 + .03; if (W.y < fl) W.y = fl; px[i * 3] = W.x; px[i * 3 + 1] = W.y; px[i * 3 + 2] = W.z; }
    } else px.set(G);
    // il peso: dove non e' stretta alla pietra, la corda insegue la posa con una velocita' massima e si trascina dietro la punta
    A.copy(leg.D); const old = leg.was, top_ = D.vmax || 0; leg.lag = 0; let behind = !!wall && leg.R.z < wall.z0; if (leg.fresh) { leg.fresh = false; leg.ov.fill(0); if (behind) for (let i = 2; i < NODES * 3; i += 3) px[i] = Math.min(px[i], wall.z0 - 1); } else if (dt > 0) { const ease = 1 - Math.exp(-dt * 9), lc = gripping ? leg.l + .3 : 1e9; W.copy(leg.R);
      for (let i = 1; i < NODES; i++) { const o = i * 3, s = i / (NODES - 1); const stuck = m >= 1 && fr[i] > .5 ? smoothstep(fr[i], 1, 2) : 0; if (stuck >= 1) { { const x = px[o] - old[o], y = px[o + 1] - old[o + 1], z = px[o + 2] - old[o + 2], q = Math.hypot(x, y, z), mx = (16 + 22 * s + top_ * 1.4) * dt; if (q > mx) { const k = mx / q; px[o] = old[o] + x * k; px[o + 1] = old[o + 1] + y * k; px[o + 2] = old[o + 2] + z * k; } } A.set(px[o] - px[o - 3], px[o + 1] - px[o - 2], px[o + 2] - px[o - 1]).normalize(); W.set(px[o], px[o + 1], px[o + 2]); continue; }
        Q.set(px[o] - old[o], px[o + 1] - old[o + 1], px[o + 2] - old[o + 2]); const d = Q.length(); if (d > 1e-5) { const go = Math.min(d * ease, (7 + 13 * s + top_) * dt); Q.multiplyScalar(go / d); } Q.x += old[o] - W.x; Q.y += old[o + 1] - W.y; Q.z += old[o + 2] - W.z; Q.addScaledVector(A, ds * .8 * Math.min(1, d * 1.5)); Q.normalize(); A.copy(Q); W.addScaledVector(Q, ds);
        for (const [cx, cz] of columns) { const dx = W.x - cx, dz = W.z - cz, q = Math.hypot(dx, dz), r = columnRadius(W.y) + leg.r * taper(s) * .84; if (q < r) { const f = r / Math.max(q, .05); W.x = cx + dx * f; W.z = cz + dz * f; } }
        if (wall) { if (behind && W.y < wall.top + .2) W.z = Math.min(W.z, wall.z0 - leg.r * taper(s)); if (overWall(W, leg.r * taper(s) * .9, leg.ov, i, dt)) behind = false; }
        if (D.near) { Q.copy(W).sub(D.near); const q = Q.length(), f = 4.6 + leg.r; if (q < f) W.addScaledVector(Q, (f - q) / Math.max(q, .2)); }   // mai addosso a chi gioca
        if (stuck > 0) { W.x += (px[o] - W.x) * stuck; W.y += (px[o + 1] - W.y) * stuck; W.z += (px[o + 2] - W.z) * stuck; }
        { const mx = (16 + 22 * s + top_ * 1.4) * dt, x = W.x - old[o], y = W.y - old[o + 1], z = W.z - old[o + 2], q = Math.hypot(x, y, z); if (q > mx) { const k = mx / q; W.set(old[o] + x * k, old[o + 1] + y * k, old[o + 2] + z * k); } }   // niente scatti quando la punta cambia lato di un fusto
        if (i * ds < lc) leg.lag = Math.max(leg.lag, Math.hypot(W.x - px[o], W.y - px[o + 1], W.z - px[o + 2])); px[o] = W.x; px[o + 1] = W.y; px[o + 2] = W.z; } }
    old.set(px);
    // verso della sezione: trasportato dalla radice, e dove tocca la pietra il dorso guarda in fuori
    N.copy(leg.N); let psi = null, pc = 0; const at = leg.id * NODES * 12, ct = gripping ? leg.l / leg.L : 2, rad = leg.r * D.scale; const ang = leg.ang;
    for (let i = 0; i < NODES; i++) { const a = Math.max(0, i - 1) * 3, b = Math.min(NODES - 1, i + 1) * 3; T.set(px[b] - px[a], px[b + 1] - px[a + 1], px[b + 2] - px[a + 2]).normalize(); N.addScaledVector(T, -N.dot(T)); if (N.lengthSq() < 1e-6) N.set(T.y, -T.x, .01); N.normalize(); fr[NODES + i] = 0; const s = i / (NODES - 1);
      if (gripping && s >= ct * .999) { const g = leg.grip; O.set(px[i * 3] - g.x, 0, px[i * 3 + 2] - g.z); O.addScaledVector(T, -O.dot(T)); if (O.lengthSq() > 1e-5) { O.normalize(); let v = Math.atan2(B.crossVectors(N, O).dot(T), N.dot(O)); const ref = psi === null ? leg.psi : psi; v += Math.round((ref - v) / TAU) * TAU; if (psi === null) { leg.psi = v; pc = v; } psi = v; } }
      ang[i] = psi === null ? 0 : psi; const o = at + i * 4; data[o] = px[i * 3]; data[o + 1] = px[i * 3 + 1]; data[o + 2] = px[i * 3 + 2]; data[o + 3] = rad * taper(s) * (1 + .05 * Math.sin(t * 2.2 - s * 16 + sw));
      data[at + NODES * 4 + i * 4] = N.x; data[at + NODES * 4 + i * 4 + 1] = N.y; data[at + NODES * 4 + i * 4 + 2] = N.z; data[at + NODES * 4 + i * 4 + 3] = m >= 1 && fr[i] > .5 ? 1 : 0;
    }
    const gm = smoothstep(m, .3, 1); for (let i = 0; i < NODES; i++) { const a = Math.max(0, i - 1) * 3, b = Math.min(NODES - 1, i + 1) * 3, s = i / (NODES - 1); T.set(px[b] - px[a], px[b + 1] - px[a + 1], px[b + 2] - px[a + 2]).normalize(); const o = at + NODES * 4 + i * 4; N.set(data[o], data[o + 1], data[o + 2]); const v = gm * (s >= ct ? ang[i] : pc * smoothstep(s, .05, Math.max(.06, ct))); if (v) N.applyAxisAngle(T, v); B.crossVectors(T, N); data[o] = N.x; data[o + 1] = N.y; data[o + 2] = N.z;
      // l'inizio e la fine della stretta sfumano
      if (data[o + 3]) { const e = Math.min(1, (s - ct) * leg.L / 1.2); data[o + 3] = clamp(e, 0, 1); } const q = o + NODES * 4; data[q] = B.x; data[q + 1] = B.y; data[q + 2] = B.z; }
  };
  D.flow = new V3(); D.near = null;
  const qi = new THREE.Quaternion(); D.step = (dt, t, camera, fog) => {
    U.uT.value = t; if (fog) { U.uFogC.value.copy(fog.color); U.uFogD.value = fog.density ?? 0; } if (!D.ok) return; if (D.quietAt && t > D.quietAt) { chips.visible = dust.visible = false; D.quietAt = 0; }
    D.body.scale.setScalar(SIZE * D.scale); D.body.updateMatrixWorld(true); bodyMat.uniforms.uRot.value.setFromMatrix4(D.body.matrixWorld).multiplyScalar(1 / (SIZE * D.scale)); eyeMat.uniforms.uLook.value.copy(camera.position).sub(D.body.position).applyQuaternion(qi.copy(D.body.quaternion).invert()).normalize();
    for (const leg of D.legs) { leg.R.copy(leg.at).applyMatrix4(D.body.matrixWorld); leg.D.copy(leg.dir).applyQuaternion(D.body.quaternion); leg.N.copy(leg.n0).applyQuaternion(D.body.quaternion); leg.axis.copy(leg.ax0).applyQuaternion(D.body.quaternion); solve(leg, dt, t); }
    tex.needsUpdate = true;
  };
  D.eyes = (k) => { U.uOpen.value = k; if (D.eyeMesh) D.eyeMesh.visible = true; };

  D.ready = Promise.all([fetch(DIR + 'corpo.json').then((r) => r.ok ? r.json() : null), fetch(DIR + 'corpo.bin').then((r) => r.ok ? r.arrayBuffer() : null), load('carne.webp', true), load('carne_n.webp', false), load('pelle.webp', true), load('pelle_n.webp', false)]).then(([J, buf, c, cn, s, sn]) => {
    if (!J || !buf || !c || !cn || !s || !sn) return D; U.uCol.value = c; U.uNrm.value = cn; U.uSkin.value = s; U.uSkinN.value = sn; for (const x of [s, sn]) x.wrapS = x.wrapT = THREE.RepeatWrapping;
    const n = J.n, q = new Int16Array(buf, 0, n * 3), P = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) P[i] = q[i] / 32767 * J.scala; let o = n * 6; const cut = (X, len) => { const a = new X(buf.slice(o, o + len * X.BYTES_PER_ELEMENT)); o += len * X.BYTES_PER_ELEMENT; return a; };
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(cut(Int8Array, n * 3), 3, true)); g.setAttribute('aKind', new THREE.BufferAttribute(cut(Int8Array, n), 1, true)); g.setAttribute('uv', new THREE.BufferAttribute(cut(Uint16Array, n * 2), 2, true)); g.setIndex(new THREE.BufferAttribute(cut(Uint16Array, J.tri * 3), 1)); c.flipY = cn.flipY = false; D.bodyMesh = add(g, bodyMat, 0, D.body);
    J.radici.slice(0, 13).forEach(([x, y, z, r], id) => bodyMat.uniforms.uRoot.value[id].set(x, y, z, r));
    J.radici.forEach(([x, y, z, r], id) => { const dir = new V3(x, y, z).normalize(), up = Math.abs(y) > .8 ? new V3(0, 0, 1) : new V3(0, 1, 0), ax = new V3().crossVectors(dir, up).normalize(), n0 = new V3().crossVectors(ax, dir).normalize(); D.legs.push({ id, dir, at: dir.clone().multiplyScalar(3.3), ax0: ax, n0, r: r * SIZE * 1.02, seed: (id * .618) % 1, curl: id % 2 ? 1 : -1, free: 15 + (id * 5) % 6, R: new V3(), D: new V3(), N: new V3(), axis: new V3(), hold: 0, peel: 0, pull: 0, squeeze: 1, psi: 0, grip: null, ang: new Float32Array(NODES), was: new Float32Array(NODES * 3), ov: new Float32Array(NODES), fresh: true, lag: 0, L: 20, l: 10 }); });
    buildLegs(D.legs.length);
    const s0 = new THREE.SphereGeometry(1, low ? 12 : 18, low ? 9 : 13), e = new THREE.InstancedBufferGeometry(); e.index = s0.index; e.setAttribute('position', s0.attributes.position); const E = J.occhi; e.setAttribute('aEye', new THREE.InstancedBufferAttribute(new Float32Array(E.flatMap((v) => v.slice(0, 4))), 4)); e.setAttribute('aDir', new THREE.InstancedBufferAttribute(new Float32Array(E.flatMap((v) => v.slice(4, 7))), 3)); e.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(E.map((_, i) => (i * .382) % 1)), 1)); e.instanceCount = E.length; D.eyeMesh = add(e, eyeMat, 0, D.body);
    D.ok = true; return D;
  }).catch(() => D);
  D.hide = () => { chips.visible = dust.visible = false; D.quietAt = 0; }; D.prepare = (renderer) => { group.visible = chips.visible = dust.visible = D.ok; for (const t of [U.uCol.value, U.uNrm.value, U.uSkin.value, U.uSkinN.value, tex]) if (t) renderer.initTexture?.(t); };
  return D;
}
