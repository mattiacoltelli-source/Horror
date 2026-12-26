// IL BUDELLO (primo tunnel, parete sinistra): qualcosa di vivo ha sfondato il muro. Da fuori si vedono radici di carne, sacche,
// uova e, dietro, il varco aperto. Chi vuole entra: un cunicolo storto che respira, circa 12 secondi
// fino in fondo, al buio fra le candele: li' la bocca si apre, la sua luce abbaglia e ci si ritrova nel tunnel. Chi tira dritto trova il gioco di sempre.
// Coordinate locali: x = di lato, y = altezza, z = -profondita' oltre la parete (il gruppo e' ruotato nel mondo).
// Nessuna luce aggiunta alla scena: i materiali hanno la loro torcia (segue quella vera), cosi' il resto del gioco non cambia.
import * as THREE from 'three';
import { W, H0, SIDE_DOORS } from '../world/tunnel.js';
import { ORGAN } from '../world/organ-door.js';

const EYE = 1.62, RADIUS = .32, CY = 1.2, MOUTH = -18, DEEPEST = 15.1;   // DEEPEST: dove ci si ferma, davanti alla bocca
const TEX = (n) => `assets/tex/organ/${n}.webp`;
const ss = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// il cunicolo serpeggia: la stessa formula in CPU e in GPU
const cx = (z) => ss(.8, 4.5, -z) * (1 - ss(11, 14.5, -z)) * (1.25 * Math.sin((z + 1) * .55) + .25 * Math.sin(z * 1.4));
const CANDLES = 10;
const CANDLE = `
  uniform vec4 uCand[${CANDLES}]; uniform vec4 uMouth;
  vec3 candles(vec3 p, vec3 n) {
    float s = 0.0;
    for (int i = 0; i < ${CANDLES}; i++) { vec3 l = uCand[i].xyz - p; float d2 = dot(l, l) + .0001; s += uCand[i].w * max(0.0, .3 + .7 * dot(n, l) * inversesqrt(d2)) / (1.0 + 5.0 * d2 + 2.0 * d2 * d2); }
    vec3 m = uMouth.xyz - p; float md = dot(m, m) + .0001;
    return s * vec3(1.0, .5, .17) + vec3(1.0, .96, .9) * (uMouth.w * max(0.0, .45 + .55 * dot(n, m) * inversesqrt(md)) / (1.0 + .18 * md));
  }`;
const HEAD = `
  uniform float uTime, uPlayer, uBr; uniform mat4 uG, uGi;
  float centre(float z) { return smoothstep(.8, 4.5, -z) * (1.0 - smoothstep(11.0, 14.5, -z)) * (1.25 * sin((z + 1.0) * .55) + .25 * sin(z * 1.4)); }
  vec3 breathe(vec3 p) {
    float c = centre(p.z), al = smoothstep(.2, 1.8, -p.z);
    vec2 d = vec2(p.x - c, p.y - 1.2); float th = atan(d.y, d.x + .0001);
    float wave = al * (1.0 - smoothstep(14.5, 16.5, -p.z)) * smoothstep(.1, .8, p.y) * (.07 * sin(uTime * 1.25 + p.z * 1.3 + th * 2.0) + .03 * sin(uTime * 2.9 + p.z * 3.6 + th * 4.0));
    d += d / (length(d) + .001) * wave;
    float b = sin(uTime * 1.25 + p.z * .55) * al, behind = al * smoothstep(.8, 4.5, p.z - uPlayer) * smoothstep(.8, 2.2, -uPlayer);
    float y = 1.2 + d.y;
    return vec3(c + d.x * (1.0 - (.035 * b + behind * (.18 + .05 * b)) * smoothstep(0.0, 1.0, y)), y * (1.0 - (.015 * b + behind * .07)), p.z);
  }`;
const breatheCpu = (p, t, player) => {
  const c = cx(p.z), al = ss(.2, 1.8, -p.z), dx = p.x - c, dy = p.y - CY, th = Math.atan2(dy, dx + .0001), len = Math.hypot(dx, dy) + .001;
  const wave = al * (1 - ss(14.5, 16.5, -p.z)) * ss(.1, .8, p.y) * (.07 * Math.sin(t * 1.25 + p.z * 1.3 + th * 2) + .03 * Math.sin(t * 2.9 + p.z * 3.6 + th * 4));
  const b = Math.sin(t * 1.25 + p.z * .55) * al, behind = al * ss(.8, 4.5, p.z - player) * ss(.8, 2.2, -player), y = CY + dy * (1 + wave / len);
  p.x = c + dx * (1 + wave / len) * (1 - (.035 * b + behind * (.18 + .05 * b)) * ss(0, 1, y)); p.y = y * (1 - (.015 * b + behind * .07)); return p;
};
const END = `
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #ifdef INSIDE
        gl_FragColor.rgb *= .75;
      #endif`;
const beatAt = (t) => { const c = ((t % 1.15) + 1.15) % 1.15; return Math.exp(-(((c - .12) / .07) ** 2)) + .65 * Math.exp(-(((c - .37) / .08) ** 2)); };

export function createOrgan({ scene, tunnel, player, camera, audio, lights, instab, onExit, vision, low = false }) {
  const door = ORGAN.door, z0 = door.z, hw = door.w / 2, spring = door.spring;
  const plug = tunnel.userData.plugs?.[SIDE_DOORS.indexOf(door)]; if (plug) plug.visible = false;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const root = new THREE.Group(); root.name = 'budello'; root.rotation.y = Math.PI / 2; root.position.set(-W, 0, z0); root.visible = false; scene.add(root); root.updateMatrixWorld(true);
  const outer = new THREE.Group(), inner = new THREE.Group(), maw = new THREE.Group(); root.add(outer, inner); inner.add(maw); inner.visible = false; maw.position.z = MOUTH;
  const U = { uBr: { value: 0 }, uTime: { value: 0 }, uPlayer: { value: 0 }, uOpen: { value: 0 }, uBeat: { value: 0 }, uLevel: { value: 1 }, uAmb: { value: .6 }, uLevelIn: { value: .3 }, uAmbIn: { value: .1 }, uWave: { value: -5 }, uGlow: { value: 0 }, uMouth: { value: new THREE.Vector4(0, 1.25, MOUTH + .25, 0) },
    uCand: { value: Array.from({ length: CANDLES }, () => new THREE.Vector4()) },
    uCam: { value: V(0, EYE, 1) }, uTorch: { value: V(0, EYE, 1) }, uG: { value: root.matrixWorld }, uGi: { value: root.matrixWorld.clone().invert() } };

  // ---- immagini (fatte con Gemini)
  const loader = new THREE.TextureLoader(), waits = [], textures = [];
  const file = (name, { srgb = true, repeat = true } = {}) => {
    let done; waits.push(new Promise((r) => { done = r; }));
    const t = loader.load(TEX(name), done, undefined, () => { console.warn('budello: manca ' + name); done(); });
    t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; textures.push(t); return t;
  };
  const boneMap = file('ossa'), skinMap = file('pelle'), veinMap = file('membrana'), floorMap = file('suolo'), meatMap = file('carne'), eggsMap = file('uova');
  const sacMap = file('sacche', { repeat: false }), veilMap = file('filamenti', { repeat: false }), nidoMap = file('nido', { repeat: false });

  // ---- il materiale di tutto cio' che cresce: la propria torcia, rilievo dalla trama, riflesso bagnato
  const flesh = ({ map, tint = 0xffffff, bump = 1.2, gloss = 34, spec = 1, rep = [1, 1], emis = 0, sat = 1, side = THREE.FrontSide, defines = {} }) => new THREE.ShaderMaterial({
    side, fog: false, defines: { ...defines },
    uniforms: { uBr: U.uBr, uTime: U.uTime, uPlayer: U.uPlayer, uOpen: U.uOpen, uBeat: U.uBeat, uLevel: U.uLevel, uCam: U.uCam, uTorch: U.uTorch, uG: U.uG, uGi: U.uGi, uAmb: U.uAmb, uCand: U.uCand, uMouth: U.uMouth, uGlow: U.uGlow,
      uMap: { value: map }, uTint: { value: new THREE.Color(tint) }, uBumpK: { value: bump }, uGloss: { value: gloss }, uSpec: { value: spec }, uRep: { value: new THREE.Vector2(...rep) }, uEmis: { value: emis }, uSat: { value: sat } },
    vertexShader: HEAD + `
      uniform float uBeat, uOpen;
      #ifdef SWAY
        attribute float aPh, aLen;
      #endif
      #ifdef MOUTH
        attribute float aSide;
      #endif
      #ifdef NEST
        uniform sampler2D uMap; attribute vec3 aLift;
      #endif
      #ifdef VCOL
        attribute vec3 aCol;
      #endif
      varying vec2 vUv; varying vec3 vW, vN, vC;
      void main() {
        vec3 p = position; vUv = uv; vC = vec3(1.0);
        #ifdef VCOL
          vC = aCol;
        #endif
        #ifdef SWAY
          float w = aLen * aLen;
          #if SWAY == 1
            p.x += w * (.12 * sin(uTime * 1.1 + aPh) + .03 * sin(uTime * 3.3 + aPh * 2.0)); p.z += w * .09 * sin(uTime * .8 + aPh * 1.6);
          #else
            p.x += w * (.22 * sin(uTime * .8 + aPh + aLen * 4.0) + .05 * sin(uTime * 7.0 + aPh * 3.0) * pow(max(0.0, sin(uTime * .53 + aPh * 2.0)), 18.0)); p.y += w * .18 * sin(uTime * .63 + aPh * 1.7 + aLen * 5.0);
          #endif
        #endif
        #ifdef MOUTH
          float gap = sin(3.14159 * clamp((p.y - .17) / 2.16, 0.0, 1.0)); p.x += aSide * uOpen * pow(gap, .8) * (.45 + .035 * sin(uTime * 2.2 + p.y * 4.0)); p.z += sin(uTime * 1.7 + p.y * 5.0) * .015;
        #endif
        #ifdef NEST
          vec4 root_ = textureLod(uMap, uv, 3.0); p += aLift * root_.a * (.25 + 1.6 * root_.r) * (1.0 + .08 * uBr);
        #endif
        #ifdef PULSE
          p += normalize(normal) * uBr * .01;
        #endif
        mat4 M = uGi * modelMatrix;
        #ifdef USE_INSTANCING
          M = M * instanceMatrix;
        #endif
        vec3 l = (M * vec4(p, 1.0)).xyz; vN = normalize(mat3(M) * normal);
        vW = breathe(l); gl_Position = projectionMatrix * viewMatrix * uG * vec4(vW, 1.0);
      }`,
    fragmentShader: CANDLE + `
      uniform sampler2D uMap; uniform vec3 uTint, uTorch, uCam; uniform vec2 uRep; uniform float uBumpK, uGloss, uSpec, uEmis, uBeat, uLevel, uSat, uAmb, uGlow;
      varying vec2 vUv; varying vec3 vW, vN, vC;
      void main() {
        vec4 t_ = texture2D(uMap, vUv * uRep);
        #ifdef NEST
          if (t_.a < .35) discard;
        #endif
        vec3 tex = t_.rgb; float h = dot(tex, vec3(.3, .55, .15));
        vec3 V = normalize(uCam - vW), N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
        vec3 px = normalize(dFdx(vW)), py = normalize(dFdy(vW)), r1 = cross(py, N), r2 = cross(N, px); float det = dot(px, r1);
        N = normalize(abs(det) * N - sign(det) * clamp(dFdx(h) * r1 + dFdy(h) * r2, -.25, .25) * uBumpK);
        vec3 L = uTorch - vW; float d = length(L); L /= d; float att = uLevel / (1.3 + .2 * d * d);
        float diff = max(0.0, dot(N, L)), spec = pow(max(0.0, dot(N, normalize(L + V))), uGloss) * uSpec;
        vec3 base = tex * uTint * vC; base = mix(vec3(dot(base, vec3(.3, .55, .15))), base, uSat);
        vec3 c = base * (diff * diff * att * 3.1 + diff * att * .5 + .018) * vec3(1.0, .92, .86) + vec3(1.0, .82, .72) * spec * att * 1.5;
        c += base * vec3(.03, .036, .05) * (.6 + .4 * N.y) * uAmb;                 // le lampade del tunnel, da lontano
        c += tex * vec3(1.0, .12, .06) * uEmis * (.12 + 1.1 * uBeat);       // il battito sotto la pelle
        c += vec3(.5, .04, .02) * base * smoothstep(6.0, 0.0, vW.z + 18.0) * .6 * uAmb;
        c = mix(vec3(.0016, .0004, .0004), c, exp(-d * d * .006));
        c += (base * 1.7 + spec * .12) * candles(vW, N);
        #ifdef GLOW
          c = mix(c, vec3(1.0, .93, .84) * 2.8, clamp(uGlow * (1.8 - vC.r), 0.0, 1.0));   // piu' in fondo, piu' bianca: a bocca accesa e' solo luce
        #endif
        #ifdef MELT
          c = mix(c, vec3(1.0, .93, .84) * 2.8, clamp(uGlow * 3.5, 0.0, 1.0));   // i denti di dentro si sciolgono nella luce
        #endif
        gl_FragColor = vec4(c, 1.0);` + END + `
      }`,
  });
  const boneM = flesh({ map: boneMap, tint: 0xf2ece0, bump: 1.4, gloss: 16, spec: .45 });
  const sinewM = flesh({ map: meatMap, tint: 0xd0a8a4, bump: 1.6, gloss: 40, spec: 1.1 });
  const strandM = flesh({ map: skinMap, tint: 0xa87f76, gloss: 46, spec: 1.2, defines: { SWAY: 1 } });

  // ---- geometrie: tubi irregolari uniti in poche maglie
  const merge = (list) => {
    const out = new THREE.BufferGeometry(), idx = []; let base = 0;
    for (const n of Object.keys(list[0].attributes)) { const size = list[0].attributes[n].itemSize, a = new Float32Array(list.reduce((s, g) => s + g.attributes[n].count * size, 0)); let o = 0; for (const g of list) { a.set(g.attributes[n].array, o); o += g.attributes[n].array.length; } out.setAttribute(n, new THREE.BufferAttribute(a, size)); }
    for (const g of list) { const I = g.index ? g.index.array : [...Array(g.attributes.position.count).keys()]; for (const i of I) idx.push(i + base); base += g.attributes.position.count; g.dispose(); }
    out.setIndex(idx); out.computeBoundingSphere(); return out;
  };
  const tube = (points, radius, { seg = 36, side = 9, knob = .18, rep = 3 } = {}) => {
    const curve = new THREE.CatmullRomCurve3(points), g = new THREE.TubeGeometry(curve, seg, 1, side, false), p = g.attributes.position, uv = g.attributes.uv, c = V(0, 0, 0), v = V(0, 0, 0), ph = rnd() * 6, len = curve.getLength();
    for (let i = 0; i <= seg; i++) {
      const t = i / seg; curve.getPointAt(t, c);
      for (let j = 0; j <= side; j++) {
        const k = i * (side + 1) + j, a = j / side * 6.283, r = radius(t) * (1 + knob * Math.sin(t * len * 9 + ph) * Math.sin(t * len * 3.1 + ph * 2) + knob * .5 * Math.sin(a * 3 + t * 11 + ph));
        v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c); p.setXYZ(k, v.x, v.y, v.z); uv.setXY(k, j / side, t * rep);
      }
    }
    g.computeVertexNormals(); return g;
  };
  const blob = (at, r, detail = 1) => {
    const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .22 * Math.sin(x * 4.3 + at.z) * Math.sin(y * 5.1) + .14 * Math.sin(z * 7 + x * 3); p.setXYZ(i, at.x + x * r * k, at.y + y * r * k, at.z + z * r * k); }
    g.computeVertexNormals(); return g;
  };
  // attributi per cio' che oscilla: fase uguale per tutto il filo, ampiezza che cresce verso la punta
  const swaying = (g, ring, seg) => { const n = g.attributes.position.count, ph = new Float32Array(n).fill(rnd() * 6.283), len = new Float32Array(n); for (let k = 0; k < n; k++) len[k] = Math.floor(k / ring) / seg; g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1)); g.setAttribute('aLen', new THREE.BufferAttribute(len, 1)); return g; };
  const add = (group, geo, mat) => { const m = new THREE.Mesh(geo, mat); group.add(m); return m; };

  // ================= FUORI: quello che si vede dal tunnel =================
  // il contorno del varco visto dal suo centro (0, 1): quanto e' lontano il bordo in ogni direzione
  const inDoor = (x, y) => y > -.08 && (y <= spring ? Math.abs(x) <= hw : x * x + (y - spring) ** 2 <= hw * hw);
  const edge = (a) => { let lo = 0, hi = 3; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (inDoor(Math.cos(a) * m, 1 + Math.sin(a) * m)) lo = m; else hi = m; } return lo; };
  const rim = (a, grow = 0) => { const r = edge(a) + grow; return [Math.cos(a) * r, 1 + Math.sin(a) * r]; };
  // una coordinata «srotolata» sulla parete: sotto lo zero continua sul pavimento, sopra l'imposta segue la volta del tunnel
  const onWall = (u, v, lift) => {
    if (v < 0) return { p: V(u, Math.max(.006, lift * .5), Math.min(2 * W - .08, -v + .004)), n: V(0, 1, 0) };
    if (v > H0) { const f = Math.min(1.5, (v - H0) / W), R = W - lift; return { p: V(u, H0 + R * Math.sin(f), W - R * Math.cos(f)), n: V(0, -Math.sin(f), Math.cos(f)) }; }
    return { p: V(u, v, lift), n: V(0, 0, 1) };
  };

  // il nido di radici: la foto avvolta attorno al varco (il bordo interno coincide), gonfiata dove le radici sono grosse
  {
    // raggio (in pixel) del buco nella foto, ogni 3,75 gradi
    const HOLE = [92, 91, 91, 92, 95, 98, 99, 101, 102, 103, 105, 107, 108, 112, 117, 120, 121, 122, 122, 123, 126, 130, 132, 132, 132, 131, 129, 128, 127, 126, 125, 122, 119, 117, 115, 112, 107, 103, 101, 101, 100, 100, 100, 99, 98, 96, 96, 96, 95, 94, 93, 93, 93, 94, 97, 100, 102, 104, 106, 108, 109, 111, 114, 117, 120, 121, 122, 124, 128, 130, 131, 132, 132, 132, 131, 129, 126, 124, 124, 123, 122, 119, 116, 112, 109, 104, 102, 101, 101, 100, 99, 98, 97, 96, 95, 94];
    const NA = low ? 150 : 230, NR = low ? 40 : 56, pos = [], uv = [], lift = [], idx = [];
    for (let i = 0; i <= NR; i++) for (let j = 0; j <= NA; j++) {
      const t = i / NR, a = j / NA * 6.283185, h = a / 6.283185 * 96, h0 = Math.floor(h), rh = lerp(HOLE[h0 % 96], HOLE[(h0 + 1) % 96], h - h0) * .93, rp = rh + t * (505 - rh);
      const [u, v] = rim(a, -.11 + 1.95 * t ** 1.12 + .03 * Math.sin(a * 7) * (1 - t)), at = onWall(u, v, .02), amp = .24 * (1 - t) ** 1.6 + .035;
      pos.push(at.p.x, at.p.y, at.p.z); uv.push((512 + Math.cos(a) * rp) / 1024, 1 - (514 - Math.sin(a) * rp) / 1024); lift.push(at.n.x * amp, at.n.y * amp, at.n.z * amp);
    }
    for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + NA + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aLift', new THREE.Float32BufferAttribute(lift, 3)); g.setIndex(idx); g.computeVertexNormals();
    add(outer, g, flesh({ map: nidoMap, tint: 0x8c7876, bump: 1.8, gloss: 40, spec: .28, sat: .55, side: THREE.DoubleSide, defines: { NEST: '' } })).frustumCulled = false;
  }
  {
    // labbra, radici che strisciano su muro, volta e pavimento
    const lips = [], growth = [], pale = [];
    for (const [grow, depth, r, a0, a1] of [[.0, .07, .085, 0, 6.6], [.16, .15, .055, 1.2, 5.4], [-.07, -.04, .075, 3.3, 8.2]]) {
      const pts = []; for (let k = 0; k <= 22; k++) { const a = a0 + (a1 - a0) * k / 22, [x, y] = rim(a, grow + (rnd() - .5) * .22); pts.push(V(x, Math.max(.02, y), depth + (rnd() - .5) * .18)); }
      lips.push(tube(pts, (t) => r * (.45 + .55 * Math.sin(3.14 * (.06 + t * .88))) * (1 + .45 * Math.max(0, Math.sin(t * 23 + grow * 9)) ** 3), { seg: low ? 70 : 100, side: 9, knob: .5, rep: 9 }));
    }
    const creep = (u, v, dir, reach, thick, list, n = 9) => {
      const pts = [];
      for (let k = 0; k <= n; k++) { pts.push(onWall(u, v, .015 + (.03 + thick * .09) * (1 - k / n)).p); dir += (rnd() - .5) * .8; u += Math.cos(dir) * reach / n; v += Math.sin(dir) * reach / n; }
      list.push(tube(pts, (t) => (.014 + thick * .1) * (1 - t) ** .9 + .003, { seg: 30, side: 6, knob: .34, rep: 6 }));
    };
    for (let i = 0; i < (low ? 14 : 22); i++) { const a = rnd() * 6.283, thick = rnd() ** 2.2, [u, v] = rim(a, .1); creep(u, v, a + (rnd() - .5) * .7, .7 + rnd() * 1.5 + thick, thick, i % 5 === 0 ? pale : growth); }
    // tre radici grosse che attraversano il pavimento fino al muro di fronte, e tre che salgono sulla volta: si vedono arrivando
    for (const u of [-1.0, -.1, .85]) creep(u, -.02, -Math.PI / 2 + u * .35, 2.5, .55, growth, 11);
    for (const u of [-.8, .25, 1.0]) creep(u, H0 - .05, Math.PI / 2 - u * .3, 1.7, .5, u > .5 ? pale : growth, 10);
    add(outer, merge(lips), flesh({ map: meatMap, tint: 0x8c6e6c, bump: 2.4, gloss: 44, spec: .22, sat: .6, defines: { PULSE: '' } }));
    add(outer, merge(growth), flesh({ map: skinMap, tint: 0x80605a, bump: 1.8, gloss: 40, spec: .5, sat: .6, defines: { PULSE: '' } }));
    add(outer, merge(pale), flesh({ map: boneMap, tint: 0x8f8278, bump: 1.4, gloss: 22, spec: .35, sat: .7 }));
  }

  // ---- veli di filamenti
  const veil = (group, x, top, z, w, h, turn, bright = 1) => {
    const g = new THREE.PlaneGeometry(w, h, 6, 10); g.translate(0, -h / 2, 0);
    const m = add(group, g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      uniforms: { uBr: U.uBr, uTime: U.uTime, uPlayer: U.uPlayer, uCam: U.uCam, uTorch: U.uTorch, uLevel: U.uLevel, uG: U.uG, uGi: U.uGi, uMap: { value: veilMap }, uPh: { value: rnd() * 6.283 }, uFlip: { value: rnd() < .5 ? 1 : 0 }, uBright: { value: bright } },
      vertexShader: HEAD + `
        uniform float uPh, uFlip; varying vec2 vUv; varying vec3 vW;
        void main() {
          vUv = vec2(mix(uv.x, 1.0 - uv.x, uFlip), uv.y); float w = (1.0 - uv.y) * (1.0 - uv.y);
          vec3 l = (uGi * modelMatrix * vec4(position, 1.0)).xyz;
          l.x += w * (.08 * sin(uTime * 1.2 + uPh) + .02 * sin(uTime * 3.1 + uv.x * 6.0)); l.z += w * .09 * sin(uTime * .9 + uPh * 2.0 + uv.x * 3.0);
          vW = breathe(l); gl_Position = projectionMatrix * viewMatrix * uG * vec4(vW, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D uMap; uniform vec3 uTorch, uCam; uniform float uLevel, uBright; varying vec2 vUv; varying vec3 vW;
        void main() {
          vec3 tex = texture2D(uMap, vUv).rgb; float d = length(uTorch - vW), att = uLevel / (1.0 + .2 * d * d);
          float a = smoothstep(.004, .09, tex.g) * smoothstep(.2, .9, distance(uCam, vW)) * exp(-d * d * .008);
          if (a < .02) discard;
          gl_FragColor = vec4(tex * vec3(.95, .68, .63) * min(1.15, .16 + 1.7 * att) * uBright, a * .8);` + END + `
        }`,
    }));
    m.position.set(x, top, z); m.rotation.y = turn; return m;
  };
  veil(outer, -.42, 2.18, .2, .65, .8, .15, .62); veil(outer, .45, 2.12, .15, .55, .72, -.25, .62); veil(outer, -.92, 1.75, .26, .4, .7, .4, .62); veil(outer, .95, 1.6, .24, .36, .62, -.45, .62); veil(outer, .08, 2.3, .28, .45, .45, .05, .62);

  // ================= DENTRO =================
  const hash = (x, y, z) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
  const noise = (x, y, z) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (v) => v * v * (3 - 2 * v), u = f(x - i), v = f(y - j), w = f(z - k);
    const at = (dz) => lerp(lerp(hash(i, j, k + dz), hash(i + 1, j, k + dz), u), lerp(hash(i, j + 1, k + dz), hash(i + 1, j + 1, k + dz), u), v);
    return lerp(at(0), at(1), w);
  };
  const angle = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const CHOKE = [[-5.4, .2], [-10.2, .24]];
  const POCKETS = [[-3.6, 2.4], [-6.6, .5], [-8.6, 2.9], [-11.6, 1.2], [-13.4, .2], [-14.6, 2.3]];
  const swell = (z, th) => {
    const al = ss(.3, 2.2, -z), c = Math.cos(th), sn = Math.sin(th);
    let m = 1 + al * ((noise(c * 1.5 + 3, sn * 1.5 + 5, z * .7) - .5) * .48 + (noise(c * 3.6 + 9, sn * 3.6 + 7, z * 1.8) - .5) * .24);
    const fold = Math.abs(Math.sin(z * 4 + noise(c * 2 + 1, sn * 2 + 2, z * .9) * 7 + th * 1.7));
    m += al * ((1 - fold) ** 3 * .11 - .035);   // pieghe di traverso
    for (const [zk, k] of CHOKE) m -= al * k * Math.exp(-(((z - zk - .35 * Math.sin(th * 2 + zk)) / .3) ** 2)) * (.65 + .35 * Math.sin(th * 3 + zk * 2));
    for (const [zp, tp] of POCKETS) m += al * .32 * Math.exp(-(((z - zp) / .6) ** 2) - (angle(th, tp) / .55) ** 2);
    return Math.max(.7, lerp(m, 1, ss(15.2, 17, -z))) * (1 - .6 * ss(17.7, 19.2, -z));
  };
  const surf = (z, th, inset = 0) => {
    const m = swell(z, th), k = 1 - ss(0, 2.4, -z), c = Math.cos(th), sn = Math.sin(th), [ex, ey] = rim(th, .05);
    return V(lerp(cx(z) + c * (1.35 * m - inset), ex - c * inset, k), Math.max(-.1, lerp(CY + sn * (1.4 * m - inset), ey - sn * inset, k)), z);
  };

  // gli occhi stanno DENTRO la parete: qui il posto, perche' carne, tendini e uova devono lasciarglielo
  const spots = [[-2.9, .35, .1], [-3.25, .68, .058], [-4.8, Math.PI - .35, .12], [-4.45, Math.PI - .02, .062], [-7.4, .3, .13], [-7.8, .66, .066], [-9.6, Math.PI - .3, .13],
    [-9.2, Math.PI - .7, .062], [-11.1, .15, .09], [-14.2, Math.PI - .28, .11], [-14.65, Math.PI, .058], [-15.5, .35, .12], [-15.85, .72, .062]].map(([z, th, size]) => ({ z, th, size, R: size * 2.5, at: surf(z, th) }));
  const nearEye = (p, k = 1) => spots.some((e) => e.at.distanceTo(p) < e.R * k);
  const eyes = [];

  // pareti: carne, membrana, pelle a chiazze e uova affondate
  {
    const NZ = low ? 130 : 180, NT = low ? 56 : 80, pos = [], uv = [], mix = [], egg = [], calm = [], idx = [];
    for (let i = 0; i <= NZ; i++) {
      const z = -.02 - i / NZ * 19.4;
      for (let j = 0; j <= NT; j++) {
        const th = -Math.PI / 2 + j / NT * Math.PI * 2, p = surf(z, th), x = p.x - cx(z), y = p.y, c = Math.cos(th), sn = Math.sin(th);
        pos.push(p.x, p.y, p.z);
        calm.push(spots.reduce((s, e) => Math.max(s, 1 - ss(e.R * 1.1, e.R * 1.9, e.at.distanceTo(p))), 0));
        uv.push(j / NT * 4 + .5 * (noise(c * 2.2, sn * 2.2, z * .9) - .5), z * .62 + .5 * (noise(c * 2.6 + 4, sn * 2.6, z * 1.1) - .5));
        egg.push(Math.min(1, POCKETS.reduce((s, [zp, tp]) => s + Math.exp(-(((z - zp) / .5) ** 2) - (angle(th, tp) / .5) ** 2), 0)));
        mix.push(ss(.3, 2, -z), ss(.46, .62, noise(x * 1.1 + 11, y * 1.1, z * .8)), ss(.48, .64, noise(x, y + 23, z * .75)), clamp(1 - (swell(z, th) - 1) * 1.9, .28, 1.2));
      }
    }
    for (let i = 0; i < NZ; i++) for (let j = 0; j < NT; j++) { const k = i * (NT + 1) + j; idx.push(k, k + NT + 1, k + 1, k + 1, k + NT + 1, k + NT + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aMix', new THREE.Float32BufferAttribute(mix, 4)); g.setAttribute('aEgg', new THREE.Float32BufferAttribute(egg, 1)); g.setIndex(idx); g.computeVertexNormals();
    g.setAttribute('aCalm', new THREE.Float32BufferAttribute(calm, 1)); g.setAttribute('aBase', g.attributes.position.clone()); g.setAttribute('aWn', g.attributes.normal.clone());
    const wallMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, fog: false,
      uniforms: { uBr: U.uBr, uTime: U.uTime, uPlayer: U.uPlayer, uCam: U.uCam, uTorch: U.uTorch, uLevel: U.uLevel, uAmb: U.uAmb, uCand: U.uCand, uMouth: U.uMouth, uG: U.uG, uGi: U.uGi, uVein: { value: veinMap }, uSkin: { value: skinMap }, uMeat: { value: meatMap }, uEggs: { value: eggsMap } },
      vertexShader: HEAD + `
        uniform sampler2D uMeat; attribute vec4 aMix; attribute float aEgg; attribute vec3 aBase, aWn; varying vec4 vMix; varying float vEgg; varying vec2 vUv; varying vec3 vW, vN, vWn, vP;
        #ifdef SOCKET
          attribute vec3 aE; varying vec3 vE;
        #else
          attribute float aCalm;
        #endif
        void main() {
          vUv = uv; vMix = aMix; vEgg = aEgg; vN = normal; vWn = aWn; vP = aBase;
          vec3 p = position;
          #ifdef SOCKET
            vE = aE;
          #else
            vec2 d = vec2(position.x - centre(position.z), position.y - 1.2);
            float relief = (textureLod(uMeat, uv, 2.5).r - .22) * .24 * aMix.x * smoothstep(.1, .6, position.y) * (1.0 - aCalm);
            p.xy -= d / (length(d) + .001) * relief;
          #endif
          vW = breathe(p); gl_Position = projectionMatrix * viewMatrix * uG * vec4(vW, 1.0);
        }`,
      fragmentShader: CANDLE + `
        uniform sampler2D uVein, uSkin, uMeat, uEggs; uniform float uTime, uLevel, uAmb; uniform vec3 uTorch, uCam; varying vec4 vMix; varying float vEgg; varying vec2 vUv; varying vec3 vW, vN, vWn, vP;
        #ifdef SOCKET
          uniform float uLid; varying vec3 vE;
        #endif
        float luma(vec3 c) { return dot(c, vec3(.3, .55, .15)); }
        void main() {
          vec3 membrane = texture2D(uVein, vUv).rgb, skinT = texture2D(uSkin, vUv * vec2(1.0, 1.3) + .37).rgb;
          vec3 meat = texture2D(uMeat, vUv).rgb * vec3(.9, .82, .86), eggs = texture2D(uEggs, vUv * 1.25).rgb;
          float grain = luma(skinT);
          float wSkin = smoothstep(.45, .75, (vMix.y - .34) + (grain - .25) * 1.4), wVein = smoothstep(.35, .65, vMix.z - .12 + (.12 - luma(meat)) * 1.2), wEgg = smoothstep(.3, .6, vEgg + (luma(eggs) - .2) * .8);
          vec3 base = mix(mix(mix(meat, membrane * .9, wVein), skinT * vec3(.36, .2, .2), wSkin), eggs * .78, wEgg);
          base = mix(base, texture2D(uMeat, vP.xy * .62).rgb * vec3(.8, .72, .76), smoothstep(.4, .72, abs(normalize(vWn).z)));
          float h = luma(base) * (1.0 + .8 * (1.0 - wSkin));
          vec3 V = normalize(uCam - vW), N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
          vec3 px = normalize(dFdx(vW)), py = normalize(dFdy(vW)), r1 = cross(py, N), r2 = cross(N, px); float det = dot(px, r1);
          N = normalize(abs(det) * N - sign(det) * clamp(dFdx(h) * r1 + dFdy(h) * r2, -.25, .25) * 2.2);
          vec3 L = uTorch - vW; float d = length(L); L /= d; float att = uLevel / (1.3 + .2 * d * d);
          float diff = max(0.0, dot(N, L)), spec = pow(max(0.0, dot(N, normalize(L + V))), 34.0) * (.55 + .45 * wSkin);
          base = mix(vec3(luma(base)), base, .76);
          vec3 c = base * (diff * diff * att * 3.1 + diff * att * .5 + .018) * vec3(1.0, .92, .86) + vec3(1.0, .82, .72) * spec * att * 1.7;
          float thin = wVein * (1.0 - wSkin) * (1.0 - wEgg);
          c += membrane * membrane * vec3(1.5, .5, .34) * thin * .04 * uAmb;
          c += vec3(.5, .04, .02) * base * smoothstep(6.0, 0.0, vW.z + 18.0) * .7 * uAmb;
          c *= vMix.w;
          #ifdef SOCKET
            if (vE.z > .5) {
              // le palpebre sono la stessa carne della parete: si scostano, hanno il bordo umido e le pieghe attorno
              float lid = max(0.0, 1.0 - vE.x * vE.x / .86), e = abs(vE.y - .07 * vE.x) - uLid * .54 * lid, on = step(abs(vE.x), .94);
              if (e < 0.0 && lid > 0.0 && uLid > .015) discard;
              c = mix(c, vec3(.2, .035, .03) * (att * 1.8 + .06), smoothstep(.2, .03, e) * on * .8);
              c *= 1.0 - .7 * smoothstep(.08, 0.0, e) * on;
              float r_ = length(vE.xy * vec2(1.0, 1.35));
              c *= 1.0 - .45 * pow(max(0.0, sin(r_ * 8.5 - 1.0 + vE.x)), 8.0) * smoothstep(1.0, 1.25, r_) * (1.0 - smoothstep(1.8, 2.3, r_));
            }
          #endif
          c = mix(vec3(.0016, .0004, .0004), c, exp(-d * d * .006));
          c += (base * 1.7 + spec * .1) * candles(vW, N) * vMix.w;
          gl_FragColor = vec4(c, 1.0);` + END + `
        }`,
    });
    add(inner, g, wallMat);

    // ---- le orbite: un rigonfiamento cucito sulla parete (stessa trama, campionata dalla sua griglia) con il bulbo sotto le palpebre
    const sample = (name, z, th) => {
      const a = g.attributes[name], n = a.itemSize, fi = clamp((-.02 - z) / 19.4 * NZ, 0, NZ - .001), fj = clamp((th + Math.PI / 2) / (Math.PI * 2) * NT, 0, NT - .001), i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j;
      const at = (r, c, k) => a.array[(r * (NT + 1) + c) * n + k];
      return Array.from({ length: n }, (_, k) => lerp(lerp(at(i, j, k), at(i, j + 1, k), v), lerp(at(i + 1, j, k), at(i + 1, j + 1, k), v), u));
    };
    const inward = (nrm, z, p) => (nrm.dot(V(cx(z), CY, z).sub(p)) < 0 ? nrm.negate() : nrm);
    for (const e of spots) {
      const base = V(...sample('position', e.z, e.th)), nW = inward(V(...sample('normal', e.z, e.th)).normalize(), e.z, base);
      const rad = Math.hypot(base.x - cx(e.z), base.y - CY), turnTh = (Math.cos(e.th) > 0 ? 1 : -1) / rad, Re = e.size * 1.4, high = .03 + .32 * e.size;
      // il bulbo guarda un po' verso chi arriva
      const ne = nW.clone().add(V(0, 0, .65)).normalize(), ex = V(0, 1, 0).cross(ne).normalize(), ey = ne.clone().cross(ex);
      const C = base.clone().addScaledVector(nW, high).addScaledVector(ne, .02 - Re);
      const NR = 20, NA = 40, A = { position: [], uv: [], aMix: [], aEgg: [], aBase: [], aWn: [], aE: [], wn: [], k: [] }, idx = [];
      for (let i = 0; i <= NR; i++) for (let j = 0; j <= NA; j++) {
        const q = (i / NR) ** 1.25, an = j / NA * 6.283185, dz = Math.cos(an) * q * e.R, z = e.z + dz, th = e.th + Math.sin(an) * q * e.R * turnTh;
        const w = V(...sample('position', z, th)), n = inward(V(...sample('normal', z, th)).normalize(), z, w);
        const flat = 1 - ss(.45, 1, q), h = Math.max(.004, .006 + high * flat + .2 * e.size * Math.exp(-(((q - .52) / .17) ** 2)) - .34 * dz * flat);
        const P = w.clone().addScaledVector(n, h);
        if (P.distanceTo(C) < Re + .009) P.sub(C).setLength(Re + .009).add(C);   // le palpebre fasciano il bulbo
        const r = P.clone().sub(C);
        if (r.dot(ne) > 0) {   // attorno all'apertura la carne aderisce al bulbo, senza vuoti
          const hug = 1 - ss(1.05, 1.7, Math.hypot(r.dot(ex) / e.size, r.dot(ey) / e.size * 1.5));
          if (hug > 0) { r.setLength(lerp(r.length(), Re + .009, hug)); P.copy(C).add(r); }
        }
        A.position.push(P.x, P.y, P.z); A.aBase.push(w.x, w.y, w.z); A.aWn.push(n.x, n.y, n.z); A.wn.push(n); A.k.push(ss(.6, 1, q));
        A.uv.push(...sample('uv', z, th)); A.aMix.push(...sample('aMix', z, th)); A.aEgg.push(sample('aEgg', z, th)[0] * ss(.5, 1, q));
        A.aE.push(r.dot(ex) / e.size, r.dot(ey) / e.size, r.dot(ne) > 0 ? 1 : 0);
      }
      for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + NA + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const sg = new THREE.BufferGeometry(); for (const [n, size] of [['position', 3], ['uv', 2], ['aMix', 4], ['aEgg', 1], ['aBase', 3], ['aWn', 3], ['aE', 3]]) sg.setAttribute(n, new THREE.Float32BufferAttribute(A[n], size));
      sg.setIndex(idx); sg.computeVertexNormals();
      { const nr = sg.attributes.normal, t = V(0, 0, 0); for (let i = 0; i < nr.count; i++) { t.fromBufferAttribute(nr, i); if (t.dot(A.wn[i]) < 0) t.negate(); t.lerp(A.wn[i], A.k[i]).normalize(); nr.setXYZ(i, t.x, t.y, t.z); } }
      const uLid = { value: 0 }, look = new THREE.Vector2();
      add(inner, sg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, defines: { SOCKET: '' }, uniforms: { ...wallMat.uniforms, uLid }, vertexShader: wallMat.vertexShader, fragmentShader: wallMat.fragmentShader }));
      const bg = new THREE.SphereGeometry(Re, 28, 20), aq = Float32Array.from(bg.attributes.position.array, (v) => v / Re);
      bg.setAttribute('aQ', new THREE.BufferAttribute(aq, 3)); bg.applyMatrix4(new THREE.Matrix4().makeBasis(ex, ey, ne)); bg.translate(C.x, C.y, C.z);
      const ball = add(inner, bg, new THREE.ShaderMaterial({
        fog: false, uniforms: { uBr: U.uBr, uTime: U.uTime, uPlayer: U.uPlayer, uCam: U.uCam, uTorch: U.uTorch, uLevel: U.uLevel, uG: U.uG, uGi: U.uGi, uLid, uLook: { value: look }, uSeed: { value: rnd() * 30 } },
        vertexShader: HEAD + `
          attribute vec3 aQ; varying vec3 vQ, vW, vN;
          void main() { vQ = aQ; vN = normal; vW = breathe(position); gl_Position = projectionMatrix * viewMatrix * uG * vec4(vW, 1.0); }`,
        fragmentShader: `
          uniform vec3 uTorch, uCam; uniform float uLevel, uLid, uSeed; uniform vec2 uLook; varying vec3 vQ, vW, vN;
          void main() {
            vec3 q = normalize(vQ), gz = normalize(vec3(uLook * .5, 1.0)), gx = normalize(cross(vec3(0.0, 1.0, 0.0), gz)), gy = cross(gz, gx);
            float a = acos(clamp(dot(q, gz), -1.0, 1.0)) * 1.16; vec2 p = vec2(dot(q, gx), dot(q, gy)); float an = atan(p.y, p.x + .0001);
            vec3 white = mix(vec3(.24, .15, .1), vec3(.11, .025, .018), smoothstep(.45, 1.15, a));
            white = mix(white, vec3(.2, .008, .008), smoothstep(.7, 1.0, sin(an * 11.0 + sin(a * 14.0 + uSeed) * 2.0)) * smoothstep(.5, .9, a));
            vec3 iris = mix(vec3(.6, .29, .025), vec3(.11, .022, 0.0), smoothstep(.12, .47, a)) * (.78 + .22 * sin(an * 37.0 + uSeed));
            float onIris = smoothstep(.54, .46, a), pupil = smoothstep(.2, .28, length(p * vec2(3.2, 1.0)));
            vec3 c = mix(white, iris, onIris); c *= mix(1.0, pupil, onIris);
            vec2 v = q.xy * 1.4; float lid = max(0.0, 1.0 - v.x * v.x / .86), under = smoothstep(0.0, .3, uLid * .54 * lid - abs(v.y - .07 * v.x));
            vec3 V = normalize(uCam - vW), N = normalize(vN), L = uTorch - vW; float d = length(L); L /= d; float att = uLevel / (1.0 + .2 * d * d);
            vec3 col = c * (max(0.0, dot(N, L)) * att * 1.35 + .07) + iris * onIris * pupil * .1;
            col += vec3(1.0, .93, .82) * (pow(max(0.0, dot(N, normalize(L + V))), 160.0) * att * .22 * mix(1.0, pupil, onIris) + pow(max(0.0, dot(q, normalize(vec3(-.34, .36, 1.0)))), 420.0) * .28);
            col *= .25 + .75 * under;
            col = mix(vec3(.0016, .0004, .0004), col, exp(-d * d * .006));
            gl_FragColor = vec4(col, 1.0);` + END + `
          }`,
      }));
      ball.visible = false;
      eyes.push({ ball, uLid, look, C, ex, ey, delay: .15 + rnd() * 1.1, wait: .5, blink: 2 + rnd() * 5 });
    }
  }

  {
    // tendini e ossa che strisciano, ossa rotte, legamenti sopra la testa, radici a terra
    const bones = [], cords = [];
    for (let i = 0; i < (low ? 34 : 56); i++) {
      let z = -1.8 - rnd() * 15, th = rnd() * 6.283; const dz = (rnd() - .5) * .7, dt = (rnd() - .5) * .9, thick = rnd() ** 2, pts = [], n = 6 + Math.floor(rnd() * 5);
      for (let k = 0; k < n; k++) { pts.push(surf(z, th, .02 + thick * .05 + Math.max(0, Math.sin(k / n * 3.14)) * rnd() * .1)); z += dz * .6 + (rnd() - .5) * .45; th += dt * .4 + (rnd() - .5) * .55; z = Math.min(-1.3, Math.max(-17.4, z)); }
      if (pts.some((p) => nearEye(p, 1.2))) continue;
      (i % 4 === 0 ? bones : cords).push(tube(pts, (t) => (.011 + thick * .085) * (.6 + .4 * Math.sin(3.14 * t)) * (1 + .5 * Math.max(0, Math.sin(t * 17 + thick * 40)) ** 6), { seg: 26, side: 6, knob: .42, rep: 3 }));
    }
    for (let i = 0; i < (low ? 12 : 20); i++) {
      const z = -2.6 - rnd() * 12.5, th = -.3 + rnd() * (Math.PI + .6), from = surf(z, th, -.04), reach = .2 + rnd() * .5;
      const mid = surf(z + (rnd() - .5) * .5, th + (rnd() - .5) * .5, reach * .55), tip = surf(z + (rnd() - .2) * .7, th + (rnd() - .5) * .8, reach);
      if (tip.y < .1 || (Math.abs(tip.x - cx(tip.z)) < .8 && tip.y < 2.0)) continue;   // il passaggio resta libero
      if (nearEye(from, 1.5) || nearEye(mid, 1.3) || nearEye(tip, 1.3)) continue;
      bones.push(tube([from, mid, tip], (t) => .075 * (1 - t * .65), { seg: 14, side: 6, knob: .3, rep: 2 }), blob(from, .13), blob(tip, .04 + rnd() * .03, 0));
    }
    for (let i = 0; i < (low ? 3 : 5); i++) {
      const z = -3 - rnd() * 12, a = surf(z, .35 + rnd(), 0), b = surf(z + (rnd() - .5) * 1.6, Math.PI - .35 - rnd(), 0), mid = a.clone().lerp(b, .5); mid.y = Math.max(2.05, mid.y - .1 - rnd() * .4);
      cords.push(tube([a, a.clone().lerp(mid, .5).add(V(0, -.07, (rnd() - .5) * .3)), mid, mid.clone().lerp(b, .5).add(V(0, -.06, (rnd() - .5) * .3)), b], (t) => .02 + .07 * Math.abs(t - .5) ** 1.6 * 2.2, { seg: 28, side: 6, knob: .65, rep: 5 }));
    }
    for (let i = 0; i < (low ? 14 : 24); i++) { const z = -1.6 - rnd() * 15, s = rnd() < .5 ? -1 : 1, x = s * (.35 + rnd() * .8), c = cx(z); cords.push(tube([V(c + s * 1.4, .08, z), V(c + x + s * .25, .025 + rnd() * .05, z + (rnd() - .5) * .6), V(cx(z + .4) + x * .3, .008, Math.min(-.4, z + (rnd() - .5) * 1.7))], (t) => .07 * (1 - t) + .006, { seg: 16, side: 5, knob: .45 })); }
    add(inner, merge(bones), boneM); add(inner, merge(cords), sinewM);
    const strands = [];
    for (let i = 0; i < (low ? 16 : 28); i++) {
      const z = -2 - rnd() * 14, top = surf(z, .55 + rnd() * 2.05, .02), len = .2 + rnd() * rnd() * .9, end = Math.max(1.95, top.y - len);
      if (top.y - end < .14) continue;
      strands.push(swaying(tube([top, V(top.x + (rnd() - .5) * .12, (top.y + end) / 2, z + (rnd() - .5) * .12), V(top.x + (rnd() - .5) * .18, end, z + (rnd() - .5) * .18)], (t) => .022 * (1 - t) + .003 + .016 * Math.max(0, t - .86) * 7 * (1 - t) * 7, { seg: 14, side: 5, knob: .5, rep: 4 }), 6, 14));
    }
    add(inner, merge(strands), strandM);
  }

  // ---- grappoli di uova con l'embrione (fuori attorno al varco, dentro nelle sacche della parete)
  {
    const geo = new THREE.IcosahedronGeometry(1, 2);
    { const p = geo.attributes.position, n = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .13 * Math.sin(x * 3.1 + y * 2.3) * Math.sin(z * 3.7 + x) + (y < 0 ? .08 * -y : 0); p.setXYZ(i, x * k, y * k, z * k); n.push(...V(x, y, z).normalize().toArray()); } geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); }
    const D = new THREE.Object3D(), mat = new THREE.ShaderMaterial({
      fog: false, uniforms: { uPulse: { value: 1 }, uSat: { value: 1 }, uSwell: { value: 0 }, uBr: U.uBr, uTime: U.uTime, uPlayer: U.uPlayer, uCam: U.uCam, uTorch: U.uTorch, uLevel: U.uLevel, uCand: U.uCand, uMouth: U.uMouth, uG: U.uG, uGi: U.uGi, uSac: { value: sacMap } },
      vertexShader: HEAD + `
        attribute float aPh; uniform float uPulse, uSwell; varying vec3 vW, vN; varying float vPh;
        void main() {
          vPh = aPh; float s = 1.0 + (.08 * sin(uTime * 1.9 + aPh) + .05 * sin(uTime * 4.3 + aPh * 2.0)) * (.2 + .8 * uPulse);
          s += uSwell * (.5 - .5 * cos(uTime * 1.55 + sin(aPh) * .6) - .3);   // le sacche fuori respirano insieme al varco
          mat4 M = uGi * modelMatrix * instanceMatrix; vec3 l = (M * vec4(position * s, 1.0)).xyz; vN = normalize(mat3(M) * normal);
          vW = breathe(l); gl_Position = projectionMatrix * viewMatrix * uG * vec4(vW, 1.0);
        }`,
      fragmentShader: CANDLE + `
        uniform sampler2D uSac; uniform float uTime, uLevel, uPulse, uSat; uniform vec3 uTorch, uCam; uniform mat4 uG; varying vec3 vW, vN; varying float vPh;
        void main() {
          vec3 V = normalize(uCam - vW), N = normalize(vN), L = uTorch - vW; float d = length(L); L /= d; float att = uLevel / (1.0 + .22 * d * d), nv = max(0.0, dot(N, V));
          vec2 q = normalize((viewMatrix * uG * vec4(N, 0.0)).xyz).xy;
          float a = sin(vPh * 7.0) * .9 + .05 * sin(uTime * 1.3 + vPh) + .25 * pow(max(0.0, sin(uTime * .8 + vPh * 2.0)), 24.0);
          q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
          float cell = floor(mod(vPh, 4.0));
          vec3 tex = texture2D(uSac, (clamp(q * .47 + .5, .02, .98) + vec2(mod(cell, 2.0), floor(cell / 2.0))) * .5).rgb;
          float pulse = (.5 + .5 * sin(uTime * 1.9 + vPh)) * uPulse;
          tex = mix(vec3(dot(tex, vec3(.3, .55, .15))), tex, uSat);
          vec3 c = tex * (max(0.0, dot(N, L)) * att * 2.3 + .08) + tex * tex * vec3(1.0, .6, .25) * pulse * .2 * nv;
          c += vec3(1.0, .88, .78) * pow(max(0.0, dot(N, normalize(L + V))), 50.0) * att * .6;
          c = mix(vec3(.0016, .0004, .0004), c, exp(-d * d * .006));
          c += tex * candles(vW, N) * 1.4;
          gl_FragColor = vec4(c, 1.0);` + END + `
        }`,
    });
    const clusters = (group, list, material) => {
      const g = geo.clone(), inst = new THREE.InstancedMesh(g, material, list.length), ph = new Float32Array(list.length);
      list.forEach(([m, p], i) => { inst.setMatrixAt(i, m); ph[i] = p; });
      g.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1)); inst.frustumCulled = false; group.add(inst);
    };
    const egg = (list, at, r) => { D.position.copy(at); D.scale.set(r * (.75 + rnd() * .4), r * (.9 + rnd() * .8), r * (.75 + rnd() * .35)); D.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); D.updateMatrix(); list.push([D.matrix.clone(), rnd() * 20]); };
    const outside = [], within = [];
    for (const [u, v, n, size] of [[-1.3, 1.95, 7, .09], [1.4, .8, 8, .1], [-1.45, -.3, 9, .1], [.95, 2.4, 5, .07], [1.85, -.15, 6, .08], [-1.05, 1.15, 4, .06]]) for (let i = 0; i < (low ? Math.ceil(n * .6) : n); i++) {
      const r = size * (.4 + rnd() * rnd() * 1.3), o = onWall(u + (rnd() - .5) * .45, v + (rnd() - .5) * .35, r * .8 + .04); o.p.y = Math.max(r * .7, o.p.y); egg(outside, o.p, r);
    }
    for (const [z, th, n, size] of [...POCKETS.map(([z, th]) => [z, th, 12, .13]), [-4.8, 1.9, 6, .08], [-9.6, 2.2, 7, .09], [-12.4, .8, 7, .09]]) for (let i = 0; i < (low ? Math.ceil(n * .6) : n); i++) {
      const r = size * (.45 + rnd() * rnd() * 1.35); const at = surf(z + (rnd() - .5) * .8, th + (rnd() - .5) * .7, r * .55); if (!nearEye(at, 1.2)) egg(within, at, r);
    }
    const still = mat.clone(); still.uniforms = { ...mat.uniforms, uPulse: { value: 0 }, uSat: { value: .55 }, uSwell: { value: .24 } };
    clusters(outer, outside, still); clusters(inner, within, mat);
  }

  for (let i = 0; i < (low ? 7 : 11); i++) {
    const side = i % 3, z = -2.6 - i * (12.5 / (low ? 7 : 11)) - rnd() * .4, w = .4 + rnd() * .55, h = w * 1.25 * (.75 + rnd() * .6);
    const x = cx(z) + (side === 0 ? (rnd() < .5 ? -1 : 1) * (.2 + rnd() * .35) : (side === 1 ? -1 : 1) * (.55 + rnd() * .45)), top = surf(z, Math.PI / 2 - (x - cx(z)) * .65, .1).y + .06;
    veil(inner, x, top, z, w, h, Math.atan2(-(cx(z - 1) - cx(z)), 1) + (rnd() - .5) * 1.3);
  }

  // ---- sfinteri
  const vents = [[-4.2, .35], [-7.7, 2.75], [-9.8, 1.95], [-12.7, -.05]].map(([z, th], n) => {
    const g = new THREE.Group(), R = .09 + rnd() * .07, ring = new THREE.TorusGeometry(R, R * .55, 12, 40), p = ring.attributes.position, tall = 1.15 + rnd() * .6, roll = rnd() * 3;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z_ = p.getZ(i), a = Math.atan2(y, x), k = 1 + .5 * (noise(Math.cos(a) * 2.2 + n * 7, Math.sin(a) * 2.2, z_ * 9) - .5) + .1 * (noise(x * 22, y * 22, n) - .5), xx = x * k, yy = y * k * tall; p.setXYZ(i, xx * Math.cos(roll) - yy * Math.sin(roll), xx * Math.sin(roll) + yy * Math.cos(roll), z_ * (.7 + .9 * noise(a * 3, n, 1))); }
    ring.computeVertexNormals();
    const lip = add(g, ring, flesh({ map: skinMap, tint: 0x8a6260, bump: 1.8, gloss: 44, spec: 1.1 })), hole = add(g, new THREE.CircleGeometry(R * .9, 20), new THREE.MeshBasicMaterial({ color: 0x050000, fog: false }));
    inner.add(g); return { g, lip, hole, home: surf(z, th, .02), n };
  });

  // ---- il suolo d'ossa
  {
    const g = new THREE.PlaneGeometry(4.6, 19.4, 24, 90); g.rotateX(-Math.PI / 2); g.translate(0, 0, -9.7);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setXYZ(i, x + cx(z), .055 * Math.sin(x * 2.9 + z * 2.1) * Math.sin(z * 1.1) * ss(.3, 2, -z) + .004, z); uv.setXY(i, x / 2.4, z / 2.4); }
    g.computeVertexNormals(); add(inner, g, flesh({ map: floorMap, tint: 0xd8d0c8, bump: 2, gloss: 26, spec: .5 }));
  }

  // ---- la bocca: due labbra con tre file di denti, gola, ossa e tentacoli attorno (costruita attorno a y 1.75 e poi rimpicciolita)
  {
    const fit = (g) => { g.translate(0, -1.75, 0); g.scale(.72, .72, .72); g.translate(0, 1.25, 0); return g; };
    const at = (a, rx, ry, dz) => V(Math.cos(a) * rx, 1.75 + Math.sin(a) * ry, dz);
    const sided = (g, s) => { g.setAttribute('aSide', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(s), 1)); return g; };
    const cage = [], lips = [], teeth = [], deepTeeth = [];   // teeth: la fila sul bordo; deepTeeth: tutto quello che sta dentro
    for (let i = 0; i < (low ? 30 : 48); i++) {
      const a = rnd() * 6.283, sweep = (rnd() < .5 ? -1 : 1) * (.7 + rnd() * 1.6), r = 1.18 + rnd() * rnd() * 1.3;
      const pts = []; for (let k = 0; k <= 4; k++) { const t = k / 4, o = r + Math.sin(t * 3.14) * (rnd() - .3) * .5; pts.push(at(a + sweep * t, o, o * 1.3, .25 + (rnd() - .5) * .7 - (o - 1) * .25)); }
      cage.push(fit(tube(pts, (t) => (.045 + .09 * (i % 7 === 0)) * (.35 + Math.sin(t * 3.14)), { seg: 26, side: 6, knob: .3 })));
    }
    for (const s of [-1, 1]) {
      const spine = (off, dz, bulge) => { const pts = []; for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push(V(s * (off + Math.sin(t * 3.14) * bulge + (rnd() - .5) * .04), .2 + t * 3.1, dz + Math.sin(t * 3.14) * .18)); } return pts; };
      for (const [off, dz, bulge, r0, r1, seg, side, knob] of [[.04, -.05, .05, .09, .15, 40, 10, .14], [.2, -.28, .14, .1, .2, 36, 8, .3], [.45, -.5, .3, .1, .24, 30, 8, .4]]) lips.push(sided(fit(tube(spine(off, dz, bulge), (t) => r0 + r1 * Math.sin(t * 3.14), { seg, side, knob, rep: 4 })), s));
      [[.03, .13, 30, .36], [.09, -.08, 30, .26], [.17, -.3, 26, .2]].forEach(([off, dz, n, len], row) => {
        for (let i = 0; i < n; i++) {
          const t = (i + .5 + (rnd() - .5) * .7) / n, y = .42 + t * 2.66, L = len * (.45 + rnd() * rnd() * 1.2), g = new THREE.ConeGeometry(.022 + L * .15, L, low ? 5 : 7, 4), p = g.attributes.position;
          const hook = (rnd() - .5) * .12; for (let k = 0; k < p.count; k++) { const h = p.getY(k) / L + .5; p.setZ(k, p.getZ(k) + h * h * hook); }
          g.translate(0, L / 2, 0); g.rotateZ(s * (Math.PI / 2 + (rnd() - .5) * .5)); g.rotateY(s * (rnd() * .5 - .1)); g.translate(s * (off + .05 + Math.sin(t * 3.14) * (.05 + row * .04)), y, dz + Math.sin(t * 3.14) * .2);
          const col = new Float32Array(p.count * 3), uvT = g.attributes.uv; for (let k = 0; k < p.count; k++) { const h = uvT.getY(k), c = .16 + .84 * ss(0, .75, h); col.set([c, c * (.55 + .4 * h), c * (.34 + .5 * h)], k * 3); }
          g.setAttribute('aCol', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); (row ? deepTeeth : teeth).push(sided(fit(g), s));
        }
      });
    }
    {
      const g = new THREE.SphereGeometry(1, low ? 36 : 52, low ? 28 : 40), p = g.attributes.position, uv = g.attributes.uv, I = g.index.array, keep = [], side = new Float32Array(p.count);
      for (let i = 0; i < p.count; i++) {
        let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 1 + .09 * Math.sin(x * 5.1 + y * 2) * Math.sin(y * 6.3) + .06 * Math.sin(z * 9 + x * 7) + .035 * Math.sin(y * 17 + x * 13);
        x *= 1.3 * k; y = 1.75 + y * 1.78 * k; z = -.72 + z * .72 * k; p.setXYZ(i, x, y, z); uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 3); side[i] = Math.sign(x) * Math.max(0, 1 - Math.abs(x) / 1.2);
      }
      for (let t = 0; t < I.length; t += 3) { let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { x += p.getX(I[t + k]) / 3; y += p.getY(I[t + k]) / 3; z += p.getZ(I[t + k]) / 3; } if (!(z > -.72 && (x / .5) ** 2 + ((y - 1.72) / 1.42) ** 2 < 1)) keep.push(I[t], I[t + 1], I[t + 2]); }
      g.setIndex(keep); g.computeVertexNormals(); g.setAttribute('aSide', new THREE.BufferAttribute(side, 1)); lips.push(fit(g));
    }
    for (let i = 0; i < 34; i++) {
      const a = i / 34 * 6.283 + rnd() * .1, deep = i % 2, L = .1 + rnd() * rnd() * .26, g = new THREE.ConeGeometry(.012 + L * .12, L, 5, 3), p = g.attributes.position, uvT = g.attributes.uv, col = new Float32Array(p.count * 3);
      for (let k = 0; k < p.count; k++) { const c = .08 + .5 * ss(0, .8, uvT.getY(k)); col.set([c, c * .75, c * .55], k * 3); }
      g.translate(0, L / 2, 0); g.rotateZ(a + Math.PI / 2); g.translate(Math.cos(a) * (deep ? .46 : .62), 1.75 + Math.sin(a) * (deep ? .95 : 1.25), -(deep ? .95 : .66));
      g.setAttribute('aCol', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); deepTeeth.push(sided(fit(g), 0));
    }
    add(maw, merge(cage), boneM);
    add(maw, merge(lips), flesh({ map: skinMap, tint: 0xc29a92, bump: 1.8, gloss: 40, spec: 1, defines: { MOUTH: '' } }));
    for (const [list, extra] of [[teeth, {}], [deepTeeth, { MELT: '' }]]) add(maw, merge(list), flesh({ map: boneMap, tint: 0xe6d8ae, bump: .4, gloss: 60, spec: 1.3, rep: [.2, .2], defines: { MOUTH: '', VCOL: '', ...extra } })).frustumCulled = false;
    const throat = new THREE.CylinderGeometry(.95, .15, 1.6, 24, 6, true); throat.rotateX(Math.PI / 2); throat.scale(.8, 1.6, 1); throat.translate(0, 1.75, -.85);
    { const p = throat.attributes.position, col = []; for (let i = 0; i < p.count; i++) { const k = ss(-1.5, -.1, p.getZ(i)); col.push(k * k, k * k * .5, k * k * .5); } throat.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3)); }
    add(maw, fit(throat), flesh({ map: skinMap, tint: 0x3a0f0d, spec: .2, side: THREE.BackSide, defines: { VCOL: '', GLOW: '' } }));
    const arms = [];
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * 6.283 + .35 + (rnd() - .5) * .4, reach = 1.4 + rnd() * 1.8, base = at(a, 1.25, 1.75, -.1), pts = [base];
      for (let k = 1; k <= 4; k++) { const t = k / 4; pts.push(V(base.x * (1 + Math.sin(t * 3.14) * .35) + (rnd() - .5) * .3, Math.max(.2, base.y + (i % 2 ? -.5 : .15) * t * reach * .5 + (rnd() - .5) * .3), t * reach)); }
      arms.push(fit(swaying(tube(pts, (t) => .13 * (1 - t) ** 1.2 + .008, { seg: 36, side: 8, knob: .12, rep: 6 }), 9, 36)));
    }
    add(maw, merge(arms), flesh({ map: skinMap, tint: 0xc0aaa4, gloss: 40, spec: .9, defines: { SWAY: 2 } }));
    // il fondo della gola (nero, finche' non si accende) e l'alone che trabocca davanti
    const shine = (w, h, z, k, gain, extra) => {
      const g = new THREE.PlaneGeometry(w, h); g.translate(0, 1.25, z);
      add(maw, g, new THREE.ShaderMaterial({
        fog: false, userData: { flame: true }, ...extra, uniforms: { uBr: U.uBr, uTime: U.uTime, uPlayer: U.uPlayer, uG: U.uG, uGi: U.uGi, uGlow: U.uGlow },
        vertexShader: HEAD + `
          varying vec2 vQ;
          void main() { vQ = position.xy - vec2(0.0, 1.25); vec3 l = (uGi * modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * uG * vec4(breathe(l), 1.0); }`,
        fragmentShader: `
          uniform float uGlow; varying vec2 vQ;
          void main() {
            float a = exp(-dot(vQ * vec2(${k}), vQ * vec2(${k}))) * ${gain};
            gl_FragColor = vec4(vec3(1.0, .96, .9) * a, 1.0);` + END + `
          }`,
      })).frustumCulled = false;
    };
    shine(6, 5, -1.15, '1.1, .65', 'clamp(uGlow * 1.6, 0.0, 1.0) * 1.05', {});
    shine(5, 6, .5, '1.7, .9', 'uGlow * uGlow * 1.1 * (1.0 - smoothstep(1.6, 2.4, length(vQ * vec2(1.0, .85))))', { transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
  }
  // ---- candele basse ai due lati (le ultime due stanno sotto la bocca): quasi l'unica luce che c'e'
  const flames = [];
  {
    const wax = [], quads = [];
    [[1.25, -1], [1.9, 1], [3.9, -1], [5.7, 1], [7.9, -1], [9.5, 1], [11.6, -1], [13.3, 1], [17.2, -1.55, 1.8], [17.2, 1.55, 1.8]].forEach(([deep, side, power = 1], n) => {
      const z = -deep, xr = side * (.5 + rnd() * .04), x = cx(z) + xr, y = .055 * Math.sin(xr * 2.9 + z * 2.1) * Math.sin(z * 1.1) * ss(.3, 2, deep) + .012;
      let top = 0;
      for (let k = 0; k < 3; k++) {
        const h = k === 0 ? .15 + rnd() * .07 : .05 + rnd() * .08, r = .017 + rnd() * .012, ox = k === 0 ? 0 : (k === 1 ? -1 : 1) * (.045 + rnd() * .025), oz = k === 0 ? 0 : (rnd() - .5) * .11;
        const g = new THREE.CylinderGeometry(r * .92, r * 1.12, h, 9, 3), pos = g.attributes.position, lit = new Float32Array(pos.count);
        for (let i = 0; i < pos.count; i++) {
          const a = Math.atan2(pos.getZ(i), pos.getX(i)), up = pos.getY(i) / h + .5, drip = 1 + .22 * Math.max(0, Math.sin(a * 3 + n + k)) * (1 - up);
          lit[i] = up; pos.setXYZ(i, pos.getX(i) * drip + x + ox, pos.getY(i) + h / 2 + y - (up > .9 ? .012 * Math.max(0, Math.sin(a * 2 + n)) : 0), pos.getZ(i) * drip + z + oz);
        }
        g.setAttribute('aLit', new THREE.BufferAttribute(lit, 1)); wax.push(g);
        const q = new THREE.PlaneGeometry(1, 1), at = new Float32Array(12), ph = new Float32Array(4).fill(rnd() * 6.283);
        for (let i = 0; i < 4; i++) at.set([x + ox, y + h + .012, z + oz], i * 3);
        q.setAttribute('aAt', new THREE.BufferAttribute(at, 3)); q.setAttribute('aPh', new THREE.BufferAttribute(ph, 1)); quads.push(q);
        top = Math.max(top, h);
      }
      flames.push({ at: V(x - side * .03, y + top + .07, z), power, ph: rnd() * 6.283 });
    });
    add(inner, merge(wax), new THREE.ShaderMaterial({
      fog: false, uniforms: { uBr: U.uBr, uTime: U.uTime, uPlayer: U.uPlayer, uG: U.uG, uGi: U.uGi },
      vertexShader: HEAD + `
        attribute float aLit; varying float vLit; varying vec3 vN;
        void main() { vLit = aLit; vN = normal; gl_Position = projectionMatrix * viewMatrix * uG * vec4(breathe(position), 1.0); }`,
      fragmentShader: `
        varying float vLit; varying vec3 vN;
        void main() {
          vec3 c = vec3(.34, .25, .15) * (.05 + .75 * vLit * vLit * vLit + .5 * step(.99, vN.y)) + vec3(.5, .17, .03) * pow(vLit, 8.0) * .5;
          gl_FragColor = vec4(c, 1.0);` + END + `
        }`,
    })).frustumCulled = false;
    add(inner, merge(quads), new THREE.ShaderMaterial({
      fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, userData: { flame: true }, uniforms: { uBr: U.uBr, uTime: U.uTime, uPlayer: U.uPlayer, uG: U.uG, uGi: U.uGi, uWave: U.uWave },
      vertexShader: HEAD + `
        attribute vec3 aAt; attribute float aPh; uniform float uWave; varying vec2 vQ; varying float vPh, vOn;
        void main() {
          vQ = position.xy; vPh = aPh; vec4 mv = viewMatrix * uG * vec4(breathe(aAt), 1.0);
          float tall = 1.0 + .13 * sin(uTime * 11.0 + aPh) + .09 * sin(uTime * 23.0 + aPh * 2.3);
          vOn = smoothstep(-.3, .3, -aAt.z - uWave); mv.xy += position.xy * vec2(.2, .24 * tall) * vOn; mv.z += .03; gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uTime; varying vec2 vQ; varying float vPh, vOn;
        void main() {
          float up = max(0.0, vQ.y), x = vQ.x - sin(uTime * 6.0 + vPh) * up * up * .35;
          float wide = .075 * (1.0 - smoothstep(-.01, .2, vQ.y)) + .006;
          float core = 1.0 - smoothstep(.45, 1.0, length(vec2(x / wide, (vQ.y - .03) / (vQ.y < .03 ? .06 : .17))));
          vec3 c = mix(vec3(.9, .28, .03), vec3(1.0, .82, .46), core * core) * core + vec3(1.0, .38, .07) * exp(-dot(vQ, vQ) * 34.0) * .16;
          c *= (1.0 - smoothstep(.36, .5, length(vQ))) * vOn;
          gl_FragColor = vec4(c, 1.0);` + END + `
        }`,
    })).frustumCulled = false;
  }
  // dentro e' molto piu' buio che fuori: torcia fioca e quasi niente luce di riempimento
  inner.traverse((o) => {
    const m = o.material, u = m?.uniforms; if (!u) return;
    if (u.uLevel) u.uLevel = U.uLevelIn; if (u.uAmb) u.uAmb = U.uAmbIn;
    if (!m.userData.flame) m.defines = { ...m.defines, INSIDE: '' };   // tutto il dentro al 75%, fiamme escluse
  });

  // ================= SUONO =================
  let au = null;
  const sound = () => {
    const b = audio.bus?.(); if (!b) return null;
    if (au && au.ctx === b.ctx) return au;
    const ctx = b.ctx, buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4; const breath = ctx.createGain(); breath.gain.value = 0; src.connect(f); f.connect(breath); breath.connect(b.out); src.start();
    const osc = ctx.createOscillator(); osc.frequency.value = 43; const drone = ctx.createGain(); drone.gain.value = 0; osc.connect(drone); drone.connect(b.out); osc.start();
    return (au = { ctx, out: b.out, verb: b.verb, noise: buf, f, breath, drone });
  };
  const panned = (node, pan, wet = .4) => {
    let out = node; if (au.ctx.createStereoPanner) { const p = au.ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); node.connect(p); out = p; }
    out.connect(au.out); if (au.verb && wet) { const g = au.ctx.createGain(); g.gain.value = wet; out.connect(g); g.connect(au.verb); }
  };
  const thump = (vol, pan) => {
    if (!au || vol < .006) return;
    for (const [at, k] of [[0, 1], [.25, .65]]) { const c = au.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(78, t); o.frequency.exponentialRampToValueAtTime(36, t + .16); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol * k, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .24); o.connect(g); panned(g, pan, .25); o.start(t); o.stop(t + .26); }
  };
  const voice = (pan, { from, to, len, vol, q = 6 }) => {
    if (!au) return;
    const c = au.ctx, t = c.currentTime, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), v = c.createOscillator(), vg = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len); v.frequency.value = 7; vg.gain.value = from * .06; v.connect(vg); vg.connect(o.frequency);
    f.type = 'lowpass'; f.Q.value = q; f.frequency.setValueAtTime(from * 6, t); f.frequency.exponentialRampToValueAtTime(from * 1.5, t + len);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + len * .12); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(f); f.connect(g); panned(g, pan, .6); o.start(t); v.start(t); o.stop(t + len + .1); v.stop(t + len + .1);
  };
  const rise = () => {
    if (!au) return;
    const c = au.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = au.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(140, t); f.frequency.exponentialRampToValueAtTime(3200, t + 3.6);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.3, t + 3.5); g.gain.exponentialRampToValueAtTime(.0001, t + 5.2);
    s.connect(f); f.connect(g); panned(g, 0, .7); s.start(t); s.stop(t + 5.3);
    voice(0, { from: 70, to: 150, len: 4, vol: .2, q: 3 });
  };

  // ================= STATO E MOVIMENTO =================
  const E = { state: 'idle', t: 0, open: 0, time: 0, beat: -1, group: root, inner, eyes };
  const depth = () => -W - player.pos.x;
  const lim = W - RADIUS;
  // oltre il varco il cunicolo: stretto sulla soglia, poi segue il serpeggiare
  let previous = null;
  const move = (x, z) => {
    const through = root.visible;
    const inside = player.pos.x < -lim - .001 && Math.abs(player.pos.z - z0) < 3;
    if (!inside && !(through && x < -lim && Math.abs(z - z0) < .56)) return previous?.(x, z) ?? null;
    const d = clamp(-W - x, -W * 2, DEEPEST);
    if (d < 0 && x > -lim) return previous?.(x, z) ?? null;   // di nuovo nel tunnel
    const zc = cx(-Math.max(0, d)), half = lerp(.42, .36, ss(.4, 2.4, d));
    return [-W - d, z0 - clamp(z0 - z, zc - half, zc + half)];
  };
  // altri eventi rimettono le loro regole (la porta di destra quando si azzera): vicino al varco ci si riaggancia sopra
  const hook = () => { if (player.constrainMove !== move) { previous = player.constrainMove; player.constrainMove = move; } };
  hook();

  let speed = null;
  const slow = (on) => { if (on && speed == null) { speed = player.speedMul; player.speedMul = speed * .85; } else if (!on && speed != null) { player.speedMul = speed; speed = null; } };
  const turn = (to, k) => { player.yaw += Math.atan2(Math.sin(to - player.yaw), Math.cos(to - player.yaw)) * k; };

  let white = null;
  const flash = (o) => {
    if (!white) { if (!o) return; white = document.createElement('div'); white.id = 'organfade'; white.style.cssText = 'position:fixed;inset:0;z-index:8;background:#fdf8ee;pointer-events:none'; document.body.appendChild(white); }
    white.style.opacity = o;
  };

  const camL = V(0, 0, 0), fwd = V(0, 0, 0), to = V(0, 0, 0), world = V(0, 0, 0);
  E.update = (dt) => {
    const near = tunnel.visible && Math.abs(player.pos.z - z0) < 24;
    root.visible = near;
    if (!near) { if (au) { au.breath.gain.value = 0; au.drone.gain.value = 0; } slow(false); flash(0); return; }
    E.time += dt; const t = E.time, P = player.pos, d = depth(), inGut = d > 0;
    if (Math.abs(P.z - z0) < 3 && Math.abs(P.x) <= W) hook();
    const level = lights.torch ? clamp(lights.torch.intensity / 32, 0, 1.25) : 1;
    root.worldToLocal(camL.copy(camera.position)); U.uCam.value.copy(camL);
    camera.getWorldDirection(fwd);
    // la torcia in coordinate locali: appena davanti e sotto gli occhi
    root.worldToLocal(U.uTorch.value.copy(camera.position).addScaledVector(fwd, .3)); U.uTorch.value.y -= .15; U.uLevel.value = level * .62; U.uLevelIn.value = level * .24;
    for (let i = 0; i < CANDLES; i++) { const f = flames[i]; U.uCand.value[i].set(f.at.x, f.at.y, f.at.z, f.power * (1 + .07 * Math.sin(t * 11 + f.ph) + .05 * Math.sin(t * 23 + f.ph * 2.3))); }
    U.uTime.value = t; U.uPlayer.value = -Math.max(0, d);
    U.uBr.value = (.5 - .5 * Math.cos(t * 1.55)) ** 1.2;
    const beat = beatAt(t), cycle = Math.floor(t / 1.15); U.uBeat.value = beat;
    const toDoor = Math.hypot(P.x + W, P.z - z0), pan = (() => { to.set(-W - P.x, 0, z0 - P.z).normalize(); return to.x * -fwd.z + to.z * fwd.x; })();
    sound();
    // in fondo: le candele si spengono, la bocca si apre piano, la luce che esce ti abbaglia e ti ritrovi fra i mattoni
    if (E.end == null && d >= DEEPEST - .5) { E.end = 0; E.moved = false; player.frozen = true; slow(false); rise(); }
    let open = .2 + .04 * Math.sin(t * 1.25), wave = -5, glow = 0;
    if (E.end != null) {
      const k = E.end += dt; flash(ss(2.7, 3.8, k) * (1 - ss(4.4, 6, k)));
      if (!E.moved) {
        open += 1.15 * ss(.4, 3.2, k); wave = lerp(-1, 18.5, ss(.2, 2.4, k)); glow = ss(.6, 3.5, k) ** 1.5;
        root.localToWorld(world.set(0, 1.25, MOUTH)); turn(Math.atan2(-(world.x - P.x), -(world.z - P.z)), Math.min(1, dt * 2.5)); player.pitch += (-.08 - player.pitch) * Math.min(1, dt * 2);
        if (k >= 4.1) { E.moved = true; player.frozen = false; player.speedNow = 0; P.set(0, EYE, z0); player.yaw = 0;   // proprio davanti al varco: il tunnel (e il fumo) riparte da dove lo avevi lasciato
          player.pitch = 0; open = .2; wave = -5; glow = 0; onExit?.();
          if (vision?.()?.start(flash)) { E.end = 4.4; if (au) for (const g of [au.breath, au.drone]) g.gain.setTargetAtTime(0, au.ctx.currentTime, .05); } }   // l'Abisso: al ritorno il bianco si dissolve come sempre
      }
      if (k > 6) E.end = null;
    }
    E.open = open; U.uOpen.value = open; U.uWave.value = wave; U.uGlow.value = glow; U.uMouth.value.w = glow * 1.6;
    for (let i = 0; i < CANDLES; i++) U.uCand.value[i].w *= ss(-.3, .3, -flames[i].at.z - wave);
    if (cycle !== E.beat) { E.beat = cycle; thump(inGut ? .28 * (1 - ss(2, 12, d) * .7) : .42 * (1 - ss(1.5, 11, toDoor)), inGut ? 0 : pan); }

    // passandogli accanto si fa sentire (una volta)
    if (E.state === 'idle' && toDoor < 2.3) { E.state = 'open'; voice(pan, { from: 120, to: 48, len: 2.2, vol: .14 }); }
    // il cunicolo si disegna solo quando dal tunnel ci si puo' guardare dentro
    inner.visible = inGut || Math.abs(P.z - z0) < 13;
    slow(inGut && E.state === 'open');

    // camminando lo sguardo accompagna le curve (poco: se guardi altrove di proposito non ti corregge)
    if (E.state === 'open' && d > .2 && player.speedNow > .2) {
      const dd = d + 1.5, yaw = Math.atan2(-(-W - dd - P.x), -(z0 - cx(-dd) - P.z));
      if (Math.abs(Math.atan2(Math.sin(yaw - player.yaw), Math.cos(yaw - player.yaw))) < .9) turn(yaw, Math.min(1, dt * 1.4));
    }

    if (inner.visible) for (const v of vents) {
      const o = Math.max(0, Math.sin(t * .9 + v.n * 2.1)) ** 1.5; v.g.position.copy(v.home); breatheCpu(v.g.position, t, -Math.max(0, d));
      v.g.lookAt(root.localToWorld(world.set(cx(v.g.position.z + .8), CY, v.g.position.z + .8))); v.hole.scale.set(.12 + .6 * o, .2 + .95 * o, 1); v.lip.scale.set(.82 + .22 * o, .82 + .22 * o, 1);
    }
    if (inner.visible) for (const e of eyes) {
      const dist = camL.distanceTo(e.C), want = dist < 7 && dist > .5;
      e.wait = want ? e.wait - dt : e.delay; e.blink -= dt; if (e.blink < -.16) e.blink = 2.5 + Math.random() * 4.5;
      const goal = want && e.wait <= 0 && e.blink > 0 ? 1 : 0;
      e.uLid.value += (goal - e.uLid.value) * Math.min(1, dt * (goal ? 2.6 : e.blink <= 0 ? 26 : 8)); e.ball.visible = e.uLid.value > .015;
      // il bulbo ti segue
      to.copy(camL).sub(e.C).normalize(); const k = Math.min(1, dt * 7);
      e.look.x += (clamp(to.dot(e.ex) * 1.4, -1, 1) - e.look.x) * k; e.look.y += (clamp(to.dot(e.ey) * 1.4, -1, 1) - e.look.y) * k;
    }
    if (au) {
      const now = au.ctx.currentTime, b = Math.sin(t * 1.25 - Math.max(0, d) * .55), k = ss(-.2, 2.5, d);
      au.breath.gain.setTargetAtTime((.02 + .07 * b * b) * k, now, .08); au.f.frequency.setTargetAtTime(b > 0 ? 520 : 290, now, .25); au.drone.gain.setTargetAtTime(k * (.035 + .1 * ss(8, 14, d)), now, .2);
    }
  };
  // mentre sei dentro, il racconto del tunnel aspetta
  Object.defineProperty(E, 'busy', { get: () => root.visible && depth() > .2 });
  E.ready = Promise.all(waits);
  // immagini e programmi pronti prima di partire: nessuno scatto quando la membrana si apre
  E.prepare = async (renderer) => {
    await E.ready; for (const t of textures) renderer.initTexture?.(t);
    const was = [root.visible, inner.visible]; root.visible = inner.visible = true; for (const e of eyes) e.ball.visible = true;
    try { renderer.compile(root, camera, scene); } catch (e) { console.warn('budello compile', e); }
    [root.visible, inner.visible] = was; for (const e of eyes) e.ball.visible = false;
  };
  return E;
}
