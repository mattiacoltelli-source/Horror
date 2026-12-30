// I TENTACOLI 3D DELL'ESSERE DELL'ABISSO. Il corpo e' un'immagine con dei monconi tagliati: da ogni moncone esce un tentacolo tondo,
// grosso quanto il moncone. Parte dentro il corpo, emerge dalla pelle prendendone i colori (cosi' non si vede l'attacco) e oltre il taglio
// si muove nello spazio. Tre disegni in tutto: i tubi, le ventose, le spine.
import * as THREE from 'three';

// uno per moncone: punta del moncone (pixel del corpo), direzione (gradi), grossezza (pixel), lunghezza oltre il taglio, ricciolo, si allunga verso di te
const STUBS = [
  [801, 334, 28, 36, 19, 1.6, 0], [857, 388, 12, 49, 24, -1.5, 1], [879, 545, -27, 55, 26, 1.6, 0], [835, 647, -38, 47, 23, -1.7, 1],
  [778, 708, -24, 28, 16, 1.9, 0], [772, 812, -38, 56, 26, 1.4, 0], [712, 852, -56, 28, 18, -1.8, 0], [637, 887, -78, 35, 22, 1.5, 1],
  [560, 922, -108, 31, 18, -1.6, 0], [512, 910, -90, 38, 23, 1.8, 0], [467, 952, -80, 38, 21, -2.0, 0], [382, 892, -102, 33, 20, 1.6, 1],
  [310, 855, -130, 30, 18, -1.5, 0], [272, 795, -138, 50, 25, 1.8, 0], [212, 648, -135, 31, 18, -1.7, 0], [147, 577, -148, 55, 26, -1.5, 1],
  [138, 495, -151, 45, 24, 1.6, 0], [202, 380, 161, 30, 19, -1.7, 0],
];
// dietro la corona, nascosti dal corpo (li' non ci sono monconi)
const BEHIND = [[330, 330, 128, 52, 26, -1.6], [700, 330, 52, 52, 26, 1.5], [230, 470, 164, 60, 30, 1.1], [800, 450, 20, 60, 30, -1.2]];

// il colore di ogni moncone rispetto a quello della pelle usata per i tubi (misurato sull'immagine del corpo): cosi' ognuno ha la tinta del suo
const TONE = [
  [1.37, 1.51, 1.44], [1.87, 1.95, 1.86], [1.79, 2.02, 1.86], [1.15, 1.25, 1.18], [1.22, 1.41, 1.26], [1.65, 1.69, 1.61],
  [1.01, 1.10, 1.04], [1.61, 1.70, 1.60], [1.22, 1.30, 1.24], [1.51, 1.43, 1.39], [1.27, 1.36, 1.27], [1.14, 1.25, 1.16],
  [1.01, 1.13, 1.06], [1.93, 2.04, 1.91], [1.09, 1.23, 1.14], [1.34, 1.57, 1.41], [1.16, 1.31, 1.22], [1.47, 1.63, 1.50],
];
const BODY_TONE = [1.38, 1.49, 1.40];

const PARS = `
  uniform sampler2D uBody; uniform float uTime, uDim; uniform vec3 uHole;
  varying vec3 vW, vN, vLocal, vTone; varying vec2 vUv; varying vec4 vInfo;`;
// luce finta, senza luci in scena: il vortice illumina da davanti, la nebulosa fa il controluce viola sui bordi
const LIT = `
  vec3 lit(vec3 base, vec3 N, float gloss) {
    vec3 V = normalize(cameraPosition - vW), L = normalize(uHole + vec3(0.0, 0.0, 7.0) - vW);
    float dif = max(0.0, dot(N, L) * .7 + .3), near = 1.0 - smoothstep(6.0, 34.0, distance(vW.xy, uHole.xy));
    float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.6), spec = pow(max(0.0, dot(reflect(-L, N), V)), 26.0);
    return base * (.55 + .62 * dif) + base * vec3(.22, .13, .36) * near * dif + vec3(.10, .065, .17) * rim * (.5 + .5 * near) + vec3(.24, .21, .31) * spec * gloss;
  }`;
const VS = `
  attribute vec4 info; attribute vec3 tone; ${PARS}
  void main() {
    mat4 m = modelMatrix;
    #ifdef USE_INSTANCING
      m = modelMatrix * instanceMatrix;
    #endif
    vUv = uv; vInfo = info; vTone = tone; vLocal = position; vec4 w = m * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(m) * normal); gl_Position = projectionMatrix * viewMatrix * w;
  }`;
// info: distanza lungo il tentacolo (0..1), dove sta il taglio del moncone, luminosita', sfasamento
const TUBE_FS = `${PARS} ${LIT}
  void main() {
    // la pelle e' presa dalle radici dipinte in basso sul corpo (stessa materia): lungo il tentacolo e intorno, a specchio per non avere cuciture
    float m = abs(fract(vUv.x * .5) * 2.0 - 1.0), round = abs(fract(vUv.y + .055 * sin(vUv.x * 4.4 + vInfo.w) + .025 * sin(vUv.x * 11.0)) * 2.0 - 1.0);
    vec2 patchUv = vec2(440.0 + 150.0 * round + 22.0 * m, 1024.0 - (690.0 + 190.0 * m)) / 1024.0;
    vec3 skin = texture2D(uBody, patchUv).rgb; float h = dot(skin, vec3(.3, .5, .2));
    skin *= vTone * vec3(1.62, 1.58, 1.45);
    float top = max(skin.r, skin.b); if (top > .37) skin *= (.37 + (top - .37) * .34) / top;   // i punti gia' chiari non diventano macchie bianche, senza cambiare tinta
    // rilievo dalla pelle stessa
    vec3 N = normalize(vN), px = dFdx(vW), py = dFdy(vW), r1 = cross(py, N), r2 = cross(N, px); float det = dot(px, r1);
    N = normalize(abs(det) * N - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2) * .22);
    vec3 c = lit(skin, N, .12 + h * .9);
    c += smoothstep(.04, .13, skin.r - skin.g) * vec3(.22, .04, .2) * pow(.5 + .5 * sin(uTime * 2.6 - vInfo.x * 16.0 + vInfo.w), 4.0);
    // alla base e' il corpo: stessi colori del moncone, presi dall'immagine, fino a prima del taglio
    float s = vInfo.x / vInfo.y;
    vec4 body = texture2D(uBody, vLocal.xy / 40.0 + .5);
    vec3 N0 = normalize(vN), L = normalize(uHole + vec3(0.0, 0.0, 7.0) - vW);
    c = mix(c, body.rgb * mix(1.0, .5 + .75 * max(0.0, dot(N0, L)), smoothstep(.0, .6, s)), body.a * (1.0 - smoothstep(.38, .8, s)));
    gl_FragColor = vec4(c * vInfo.z * uDim, 1.0);
  }`;
const BIT_FS = `${PARS} ${LIT}
  void main() {
    // uv.y: 0 al centro della ventosa (buio), verso l'orlo chiaro
    vec3 base = mix(vec3(.035, .015, .03), vec3(.30, .235, .27), smoothstep(.2, .65, vUv.y)) * mix(1.0, .35, smoothstep(.68, 1.0, vUv.y));
    gl_FragColor = vec4(lit(base * 1.25, normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), .5) * vInfo.z * uDim, 1.0);
  }`;

const ss = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b), SWELL = 1.4;   // SWELL: quanto e' piu' grossa la base rispetto al moncone

export function createTentacles({ bodyMap, hole, clock, bulge, at, unit, dim = 1, low = false }) {
  const SEG = low ? 32 : 46, SIDES = low ? 10 : 14, SUCK = low ? 22 : 34, THORN = low ? 5 : 8, group = new THREE.Group();
  let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const arms = [
    ...STUBS.map(([x, y, deg, wide, len, curl, reach], i) => ({ x, y, deg, wide, len, curl, reach, back: false, tone: TONE[i] })),
    ...BEHIND.map(([x, y, deg, wide, len, curl]) => ({ x, y, deg, wide, len, curl, reach: 0, back: true, tone: BODY_TONE })),
  ].map((arm, i) => {
    const a = arm.deg * Math.PI / 180, IN = Math.max(92, arm.wide * 2) * unit, [tx, ty] = at(arm.x, arm.y), L = IN + arm.len;
    return { ...arm, a, IN, L, s0: IN / L, R: arm.wide * .66 * unit, root: [tx - Math.cos(a) * IN, ty - Math.sin(a) * IN],
      z0: arm.back ? -3 - rnd() * 2 : null, depth: (i % 2 ? -.3 : .42) + (rnd() - .5) * .25, ph: i * 1.73, speed: .55 + rnd() * .35,
      side: Math.cos(a) > 0 ? -1 : 1, tint: arm.back ? .72 : 1 };
  });
  const uniforms = { uBody: { value: bodyMap }, uTime: clock, uHole: hole, uDim: { value: dim } };
  const mat = (fs, side = THREE.FrontSide) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: fs, side, fog: false });

  // i tubi: una sola geometria per tutti
  const RING = SIDES + 1, PER = (SEG + 1) * RING, N = arms.length * PER;
  const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), uv = new Float32Array(N * 2), info = new Float32Array(N * 4), tone = new Float32Array(N * 3), idx = [];
  arms.forEach((arm, k) => {
    for (let i = 0; i <= SEG; i++) for (let j = 0; j <= SIDES; j++) {
      const v = k * PER + i * RING + j;
      uv.set([i / SEG * arm.L / 8, j / SIDES], v * 2); info.set([i / SEG, arm.s0, arm.tint, arm.ph], v * 4); tone.set(arm.tone, v * 3);
      if (i < SEG && j < SIDES) idx.push(v, v + RING, v + 1, v + 1, v + RING, v + RING + 1);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('info', new THREE.BufferAttribute(info, 4)); geo.setAttribute('tone', new THREE.BufferAttribute(tone, 3)); geo.setIndex(idx);
  // in senso antiorario guardando da fuori: la faccia interna non si disegna
  const tubes = new THREE.Mesh(geo, mat(TUBE_FS, THREE.DoubleSide)); tubes.name = 'essere-tentacolo'; tubes.frustumCulled = false; group.add(tubes);

  // ventose (coppe con l'orlo) e spine
  const instanced = (base, count, name) => {
    const data = new Float32Array(count * 4), g = base;
    g.setAttribute('info', new THREE.InstancedBufferAttribute(data, 4));
    const m = new THREE.InstancedMesh(g, mat(BIT_FS, THREE.DoubleSide), count); m.name = name; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(m); m.userData.data = data;
    return m;
  };
  const cup = new THREE.LatheGeometry([[0, .02], [.3, .04], [.48, .2], [.68, .24], [.86, .12], [1.08, -.2]].map(([x, y]) => new THREE.Vector2(x, y)), low ? 8 : 10);
  const cone = new THREE.ConeGeometry(.24, 1.5, 6, 1, true); cone.translate(0, .6, 0);
  { const a = cone.attributes.uv; for (let i = 0; i < a.count; i++) a.setY(i, .2 + .14 * a.getY(i)); }
  const suckers = instanced(cup, arms.length * SUCK, 'essere-ventose'), thorns = instanced(cone, arms.length * THORN, 'essere-spine');
  arms.forEach((arm, k) => {
    for (let i = 0; i < SUCK; i++) suckers.userData.data.set([0, 1, arm.tint, arm.ph], (k * SUCK + i) * 4);
    for (let i = 0; i < THORN; i++) thorns.userData.data.set([0, 1, arm.tint * .8, arm.ph], (k * THORN + i) * 4);
  });

  // la spina dorsale di un tentacolo, anello per anello: centro, i due assi del cerchio, raggio
  const P = new Float32Array((SEG + 1) * 3), A = new Float32Array((SEG + 1) * 3), B = new Float32Array((SEG + 1) * 3), rad = new Float32Array(SEG + 1);
  const spine = (arm, t) => {
    const { a, L, s0, R, root, ph, speed, curl } = arm, step = L / SEG;
    const unfurl = ss(.6, 7.5, t + (ph % 1.4)), grab = arm.reach * ss(7.8, 11.6, t);
    let x = root[0], y = root[1], z = arm.back ? arm.z0 : bulge(x, y) - R * 1.2, px = x, py = y, pz = z, slope = 0;
    for (let i = 0; i <= SEG; i++) {
      const s = i / SEG, f = Math.max(0, (s - s0) / (1 - s0));
      if (s <= s0) {   // dentro il moncone: dritto e fermo, affiora dalla pelle
        x = root[0] + Math.cos(a) * s * L; y = root[1] + Math.sin(a) * s * L;
        z = arm.back ? arm.z0 : bulge(x, y) - R * 1.2 * (1 - ss(0, .75, s / s0));
        if (i) slope = Math.atan2(z - pz, Math.hypot(x - px, y - py));
      } else {
        const free = ss(0, .3, f);
        const wave = Math.sin(t * speed * 1.7 - f * 5.2 + ph) * .55 * f + Math.sin(t * speed * .9 + f * 2.6 + ph * 2) * .25 * f;
        const th = a + free * (wave + curl * (f * f * (1.25 + .5 * Math.sin(t * speed + ph)) + (1 - unfurl) * f * 2.4) * (1 - .6 * grab));
        const phi = THREE.MathUtils.clamp(slope * (1 - free) + free * (arm.depth * (arm.back ? -.3 : 1) * (.4 + f) + Math.sin(t * .7 + ph * 1.3 + f * 3.5) * .5 * f + grab * 1.25 * f), -1.25, 1.25);
        const d = Math.min(step, (s - s0) * L);
        x += Math.cos(th) * Math.cos(phi) * d; y += Math.sin(th) * Math.cos(phi) * d; z += Math.sin(phi) * d;
      }
      P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; px = x; py = y; pz = z;
      // grossi alla base (si gonfiano gia' dentro il moncone), poi si affusolano fino alla punta
      rad[i] = s <= s0 ? R * THREE.MathUtils.lerp(1.05, SWELL, ss(.25, 1, s / s0)) : R * THREE.MathUtils.lerp(SWELL, 1.12, ss(0, .5, f)) * (1 - .95 * ss(.05, 1, f) ** 1.1) * (1 + .035 * Math.sin(f * arm.len * 4.2));
    }
    for (let i = 0; i <= SEG; i++) {
      const p = Math.max(0, i - 1) * 3, q = Math.min(SEG, i + 1) * 3;
      let tx = P[q] - P[p], ty = P[q + 1] - P[p + 1], tz = P[q + 2] - P[p + 2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      const n = Math.hypot(tx, ty) || 1, ax = -ty / n, ay = tx / n;
      A[i * 3] = ax; A[i * 3 + 1] = ay; A[i * 3 + 2] = 0;
      B[i * 3] = -tz * ay; B[i * 3 + 1] = tz * ax; B[i * 3 + 2] = tx * ay - ty * ax;   // T x A: guarda verso di te
    }
  };

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), c = new THREE.Vector3(), size = new THREE.Vector3(), tan = new THREE.Vector3();
  // un pezzo attaccato alla pelle: a distanza s lungo il tentacolo, all'angolo al
  const stick = (mesh, slot, s, al, grow, lift, lean) => {
    const g = Math.min(SEG - 1e-3, s * SEG), i = Math.floor(g), w = g - i, o = i * 3, p = o + 3, r = rad[i] + (rad[i + 1] - rad[i]) * w, co = Math.cos(al), si = Math.sin(al);
    n.set(A[o] * co + B[o] * si, A[o + 1] * co + B[o + 1] * si, B[o + 2] * si).normalize();
    c.set(P[o] + (P[p] - P[o]) * w, P[o + 1] + (P[p + 1] - P[o + 1]) * w, P[o + 2] + (P[p + 2] - P[o + 2]) * w).addScaledVector(n, r * lift);
    if (lean) n.addScaledVector(tan.set(P[p] - P[o], P[p + 1] - P[o + 1], P[p + 2] - P[o + 2]).normalize(), lean).normalize();
    mesh.setMatrixAt(slot, m4.compose(c, q.setFromUnitVectors(up, n), size.setScalar(r * grow)));
  };

  const update = (t) => {
    arms.forEach((arm, k) => {
      spine(arm, t);
      for (let i = 0; i <= SEG; i++) {
        const o = i * 3, s = i / SEG;
        for (let j = 0; j <= SIDES; j++) {
          const al = j / SIDES * Math.PI * 2, co = Math.cos(al), si = Math.sin(al), v = (k * PER + i * RING + j) * 3;
          const nx = A[o] * co + B[o] * si, ny = A[o + 1] * co + B[o + 1] * si, nz = B[o + 2] * si;
          const r = rad[i] * (1 + .085 * Math.sin((j % SIDES) / SIDES * Math.PI * 8 + s * 24 + arm.ph));   // nervature che girano come nei monconi
          pos[v] = P[o] + nx * r; pos[v + 1] = P[o + 1] + ny * r; pos[v + 2] = P[o + 2] + nz * r; nor[v] = nx; nor[v + 1] = ny; nor[v + 2] = nz;
        }
      }
      // le ventose guardano in basso e un po' verso di te, in due file; le spine stanno sul dorso
      const belly = Math.atan2(.72, arm.side * .7);
      for (let i = 0; i < SUCK; i++) {
        const f = .03 + .86 * (i / SUCK), al = belly + (i % 2 ? .36 : -.36) + Math.sin(f * 4 + arm.ph) * .35;
        stick(suckers, k * SUCK + i, arm.s0 + f * (1 - arm.s0), al, .3 + .07 * Math.sin(i * 5.3 + arm.ph) + .06 * f, 1.03, 0);
      }
      for (let i = 0; i < THORN; i++) {
        const f = .04 + .7 * ((i + .5 * Math.sin(i * 7 + arm.ph)) / THORN);
        stick(thorns, k * THORN + i, arm.s0 + Math.max(0, f) * (1 - arm.s0), belly + Math.PI + Math.sin(i * 3.1 + arm.ph) * .7, .4, .85, .8);
      }
    });
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
    suckers.instanceMatrix.needsUpdate = thorns.instanceMatrix.needsUpdate = true;
  };

  return { group, update };
}
