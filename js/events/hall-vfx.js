// SALA DELLA FOLLA — effetti di NASCITA e RISUCCHIO dei mostri di fumo (una sola tecnologia, percorsa nei due versi).
//  - nascita: dal portale escono filamenti e volute a vortice, si intrecciano nel punto dove sta il mostro e si raccolgono nella sua sagoma;
//  - risucchio: dalla sagoma si staccano filamenti, volute e frammenti che scendono a vortice, sempre piu' veloci, nella bocca del Pac-Man.
// Tutto e' calcolato nello shader (curva di Bezier + vortice + turbolenza) da poche uniformi per creatura: nessuna allocazione per fotogramma,
// due draw call accese solo mentre serve. In piu' una LENTE: copia il riquadro di schermo attorno al portale (o alla bocca), lo piega a vortice
// e vi accende una luce; nessuna seconda passata della scena.
import * as THREE from 'three';
import { TURB_GLSL, getNoiseTexture } from './drain-presence-flow.js';

const SEG = 28;

// punto della figura (coordinate del corpo, come le particelle del fumo) e curva percorsa da un filamento
const COMMON = (rows) => `
  uniform sampler2D uState, uLook; uniform float uTime; uniform vec4 uPortal; uniform vec3 uMouthW, uFrontW; uniform float uBirth[${rows}], uPull[${rows}];
  attribute float aCreature; attribute vec4 aS; attribute vec2 aBody;
  ${TURB_GLSL}
  vec3 P0, P1, P2, P3, AU, AV; float vR, vTurns, vPh; bool sucking;
  void setup(int row, vec4 r) {
    vec4 S0 = texelFetch(uState, ivec2(0, row), 0), S1 = texelFetch(uState, ivec2(1, row), 0), L3 = texelFetch(uLook, ivec2(3, row), 0);
    vec3 c = mix(S0.xyz, S1.xyz, .5);
    float far = 1.0 + .01 * distance(cameraPosition, c), sx = S1.w * L3.x, sy = S0.w * L3.y;
    vec3 body = c + vec3(aBody.x * sx * far, (aBody.y + 1.05) * sy * far - 1.05 * S0.w, (r.w - .5) * .25);
    float a = r.x * 6.2832;
    if (sucking) {
      P0 = body;
      P1 = body + vec3((r.y - .5) * 3.4, .5 + r.z * 2.0, (r.w - .5) * 3.0);
      P2 = uFrontW + (r.yzw - .5) * 2.4;
      P3 = uMouthW + (r.zwx - .5) * 1.5;
      vR = .35 + 1.25 * r.w; vTurns = 8.0 + 5.0 * r.y;
    } else {
      P0 = vec3(uPortal.x + cos(a) * r.y * 1.3, uPortal.y + sin(a) * r.y * 1.3, uPortal.z + .08);
      P1 = P0 + vec3((r.z - .5) * 3.0, (r.w - .5) * 2.6, 1.6 + 2.6 * r.w);
      P2 = body + vec3((r.z - .5) * 3.2, (r.w - .35) * 2.2, (r.y - .5) * 2.4);
      P3 = body;
      vR = .3 + .95 * r.w; vTurns = 6.0 + 7.0 * r.y;
    }
    vec3 ax = normalize(P3 - P0 + vec3(0.0, 0.0, 1e-4));
    AU = normalize(cross(ax, vec3(0.0, 1.0, 0.0)) + vec3(1e-4, 0.0, 0.0)); AV = cross(AU, ax); vPh = r.z * 6.2832;
  }
  vec3 flow(float s) {
    float m = 1.0 - s;
    vec3 p = P0 * m * m * m + P1 * 3.0 * m * m * s + P2 * 3.0 * m * s * s + P3 * s * s * s;
    float env = pow(max(sin(3.14159 * s), 0.0), .8), ang = s * vTurns + vPh + uTime * (sucking ? 2.6 : 1.3);
    p += (AU * cos(ang) + AV * sin(ang)) * vR * env * (sucking ? 1.0 - .6 * s : 1.0);
    p += turb(p * .7 + vec3(vPh), uTime * 1.6) * .34 * env;
    return p;
  }`;

const ribbonVS = (rows) => `${COMMON(rows)}
  varying vec2 vUv; varying float vA, vSeed, vGlow; varying vec3 vCol;
  void main() {
    int row = int(aCreature + .5);
    float k = uPull[row], b = uBirth[row]; sucking = k > 0.0;
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; vUv = uv; vSeed = aS.y; vGlow = 0.0; vCol = vec3(0.0);
    if (!sucking && (b <= 0.0 || b >= 1.0)) return;
    float hh = clamp((aBody.y + 1.05) / 2.1, 0.0, 1.0);
    // nascita: i filamenti escono scaglionati; risucchio: si staccano prima dall'alto
    float q = (k - ((1.0 - hh) * .55 + aS.x * .45) * .3) / .7;
    if (sucking && (q <= 0.0 || q >= 1.0)) return;
    float h = sucking ? fract(q * 2.0 + aS.z * .15) : (b - aS.x * .55) / .45;
    if (h <= 0.0 || h >= 1.0) return;
    float len = sucking ? .85 : .72, a = uv.y, t = clamp(h * (1.0 + len) - a * len, 0.0, 1.0);
    float s = sucking ? pow(t, 2.1) : 1.0 - pow(1.0 - t, 1.7);   // risucchio: accelera verso la bocca; nascita: espulso di scatto, rallenta aggregandosi
    setup(row, aS);
    vec3 p = flow(s), ahead = flow(min(s + .015, 1.0)) - flow(max(s - .015, 0.0));
    vec3 view = normalize(cameraPosition - p), side = normalize(cross(ahead, view) + vec3(1e-5, 0.0, 0.0));
    float bright = step(.8, fract(aS.w * 7.31));   // un terzo sono fili di energia sottili e luminosi, gli altri fumo scuro e spesso
    float far = 1.0 + .045 * distance(cameraPosition, p);
    float wd = mix(.11 + .3 * aS.z * aS.z, .075 + .04 * aS.z, bright) * far;
    wd *= smoothstep(0.0, .1, a) * (1.0 - .9 * a) * (1.0 + (sucking ? -.5 * s : .5 * (1.0 - s)));
    p += side * position.x * wd;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float near = smoothstep(.6, 2.0, -mv.z), portalLit = exp(-distance(p, uPortal.xyz) / 3.5);
    vA = smoothstep(0.0, sucking ? .22 : .06, s) * (1.0 - smoothstep(sucking ? .9 : .84, 1.0, s)) * near * smoothstep(0.0, .08, h) * (sucking ? .85 : 1.0);
    vGlow = bright;
    vec3 ember = texelFetch(uLook, ivec2(1, row), 0).rgb;
    vec3 violet = mix(vec3(.36, .2, .72), ember * 1.2, .25);
    vCol = bright > .5 ? mix(violet, vec3(.55, .42, .95), .3) * (.42 + .22 * portalLit + (sucking ? .65 * s : 0.0))
      : mix(vec3(.05, .04, .082), violet * .55, .2 + .4 * portalLit + (sucking ? .35 * s : 0.0));
  }`;

const ribbonFS = `uniform sampler2D uNoise; uniform float uTime; varying vec2 vUv; varying float vA, vSeed, vGlow; varying vec3 vCol;
  void main() {
    if (vA <= .002) discard;
    // due rumori che scorrono lungo il filamento: lo sfrangiano ai bordi e lo strappano in lunghezza, come un filo di fumo
    float n = texture2D(uNoise, vec2(vUv.y * 1.9 - uTime * .55 + vSeed * 5.0, vSeed * 3.0 + vUv.x * .3)).r;
    float n2 = texture2D(uNoise, vec2(vUv.y * 4.7 - uTime * 1.2 + vSeed * 9.0, vUv.x * .65 + vSeed)).g;
    float x = abs(vUv.x - .5) * 2.0 + (n - .5) * mix(1.3, .6, vGlow) + (n2 - .5) * mix(.7, .25, vGlow);
    float a = vA * (vGlow > .5 ? smoothstep(1.0, .0, x) * (.15 + .7 * smoothstep(.28, .72, n2 * .5 + n * .5))
                               : smoothstep(1.0, -.35, x) * smoothstep(.22, .74, n2 * .55 + n * .55));
    if (a < .004) discard;
    gl_FragColor = vec4(vCol * a * (.55 + .9 * n2), a * mix(.78, .4, vGlow));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// volute (aS.w < .5 circa) e frammenti luminosi: stessi percorsi dei filamenti
const moteVS = (rows) => `${COMMON(rows)}
  attribute float aKind; varying vec2 vUv; varying float vA, vSeed, vGlow; varying vec3 vCol;
  void main() {
    int row = int(aCreature + .5);
    float k = uPull[row], b = uBirth[row]; sucking = k > 0.0;
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; vUv = uv; vSeed = aS.y; vGlow = aKind; vCol = vec3(0.0);
    if (!sucking && (b <= 0.0 || b >= 1.0)) return;
    float hh = clamp((aBody.y + 1.05) / 2.1, 0.0, 1.0);
    bool cloud = !sucking && aKind < .5 && fract(aS.w * 5.17) < .42;   // nube che cresce attorno al punto di nascita
    float q0 = (k - ((1.0 - hh) * .55 + aS.x * .45) * .3) / .7;
    float h = sucking ? (q0 <= 0.0 || q0 >= 1.0 ? 0.0 : fract(q0 * 2.0 + aS.w * .2)) : (b - aS.x * .5) / (aKind > .5 ? .34 : .48);
    vec3 p, vel = vec3(0.0); float sz, al;
    setup(row, aS);
    if (cloud) {
      vec3 core = P3 + vec3(-aBody.x * .5, (1.0 - (aBody.y + 1.05)) * .45, 0.0);
      float g = smoothstep(.04, .55, b), pull = smoothstep(.55, .95, b);
      float ang = aS.x * 6.2832 + uTime * (1.4 + 1.6 * aS.y) + pull * 4.0, rad = (.25 + 1.25 * aS.z) * g * (1.0 - .85 * pull);
      p = core + vec3(cos(ang) * rad, (aS.y - .5) * 2.2 * g * (1.0 - .6 * pull) + sin(ang * 1.7) * .18, sin(ang) * rad * .6);
      p = mix(p, P3, pull * .8) + turb(p * 1.2 + vec3(aS.x * 6.0), uTime * 1.5) * .35;
      sz = (.35 + .85 * g) * (.6 + .8 * aS.z) * (1.0 - .45 * pull);
      al = .62 * smoothstep(0.0, .28, b) * (1.0 - smoothstep(.74, .98, b));
    } else {
      if (h <= 0.0 || h >= 1.0) return;
      float s = sucking ? pow(h, 2.0) : 1.0 - pow(1.0 - h, 1.8);
      p = flow(s); vel = flow(min(s + .02, 1.0)) - flow(max(s - .02, 0.0));
      if (aKind > .5) { sz = .032 + .05 * aS.z; al = smoothstep(0.0, .12, h) * (1.0 - smoothstep(.75, 1.0, h)); p += turb(p * 3.0 + vec3(aS.x * 9.0), uTime * 3.0) * .12; }
      else {
        sz = sucking ? mix(.8 + .7 * aS.z, .14, s) : mix(.16, .75 + .5 * aS.z, smoothstep(0.0, .7, s)) * (1.0 - .35 * smoothstep(.75, 1.0, s));
        al = (sucking ? .66 : .6) * smoothstep(0.0, .14, h) * (1.0 - smoothstep(.8, 1.0, h));
      }
    }
    float dist = distance(cameraPosition, p), far = 1.0 + .03 * dist;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vec2 fv = (modelViewMatrix * vec4(vel, 0.0)).xy; float fl = length(fv);
    float stretch = 1.0 + clamp(fl * (sucking ? 2.2 : .8), 0.0, aKind > .5 ? 4.0 : 2.4);
    vec2 dir = fl > .01 ? fv / fl : vec2(0.0, 1.0);
    vec2 q = position.xy * vec2(stretch, inversesqrt(stretch)) * sz * (aKind > .5 ? far : min(far, 1.6)) * (aKind > .5 ? 1.0 : 1.0);
    q = mat2(dir.x, dir.y, -dir.y, dir.x) * q;
    float ang2 = aS.y * 6.2832 + uTime * (aS.z - .5);
    if (fl <= .01) q = mat2(cos(ang2), sin(ang2), -sin(ang2), cos(ang2)) * q;
    mv.xy += q;
    gl_Position = projectionMatrix * mv;
    vA = al * smoothstep(.7, 2.2, -mv.z);
    float portalLit = exp(-distance(p, uPortal.xyz) / 3.5);
    vec3 ember = texelFetch(uLook, ivec2(1, row), 0).rgb;
    if (aKind > .5) vCol = mix(vec3(.62, .45, 1.0), ember * 1.6, step(.7, aS.w)) * (1.1 + .9 * sin(uTime * (7.0 + 9.0 * aS.x) + aS.y * 40.0));
    else vCol = mix(vec3(.038, .032, .058), vec3(.15, .095, .27), .08 + .45 * portalLit + .35 * fract(aS.y * 3.7));
  }`;

const moteFS = `uniform sampler2D uNoise; uniform float uTime; varying vec2 vUv; varying float vA, vSeed, vGlow; varying vec3 vCol;
  void main() {
    if (vA <= .002) discard;
    vec2 d = (vUv - .5) * 2.0; float r = length(d);
    if (vGlow > .5) {
      float a = exp(-r * r * 5.0) * vA;
      if (a < .004) discard;
      gl_FragColor = vec4(vCol * a, a * .08);
    } else {
      vec2 w = texture2D(uNoise, vUv * .55 + vec2(vSeed * 3.0, vSeed * 7.0 - uTime * .12)).gb - .5;
      float n = texture2D(uNoise, vUv * 1.25 + w * .7 + vec2(vSeed * 5.0 + uTime * .06, -uTime * .2)).r;
      float a = smoothstep(1.0, .1, r + (n - .5) * 1.5) * smoothstep(1.0, .68, r) * smoothstep(.24, .74, n) * vA;
      if (a < .004) discard;
      gl_FragColor = vec4(vCol * (.55 + 1.1 * n) * a, a);
    }
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function instanced(base, creatures, per, point, seed, extra) {
  let s = seed; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
  const id = [], r = [], body = [], kind = [];
  for (const c of creatures) for (let k = 0; k < per; k++) {
    id.push(c.i); r.push(rnd(), rnd(), rnd(), rnd()); body.push(...point(c, Math.floor(((k * 53) % 128 + rnd()) % 128)));
    if (extra) kind.push(extra(k));
  }
  g.setAttribute('aCreature', new THREE.InstancedBufferAttribute(new Float32Array(id), 1));
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(r), 4));
  g.setAttribute('aBody', new THREE.InstancedBufferAttribute(new Float32Array(body), 2));
  if (extra) g.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(kind), 1));
  g.instanceCount = id.length;
  return g;
}

export function createHallVfx({ group, rows, creatures, point, uniforms, low = false }) {
  const birth = new Float32Array(rows).fill(1), pull = new Float32Array(rows), front = new THREE.Vector3();
  const u = {
    uState: uniforms.uState, uLook: uniforms.uLook, uTime: uniforms.uTime, uPortal: uniforms.uPortal, uPull: { value: pull }, uMouthW: uniforms.uMouthW,
    uNoise: { value: getNoiseTexture() }, uBirth: { value: birth }, uFrontW: { value: front },
  };
  const mat = (vs, fs) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, depthTest: true, fog: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const strip = new THREE.PlaneGeometry(1, 1, 1, SEG), quad = new THREE.PlaneGeometry(1, 1);
  const NR = low ? 18 : 34, NP = low ? 14 : 24, NS = low ? 10 : 24;
  const ribbons = new THREE.Mesh(instanced(strip, creatures, NR, point, 3301), mat(ribbonVS(rows), ribbonFS));
  const motes = new THREE.Mesh(instanced(quad, creatures, NP + NS, point, 9907, (k) => (k < NP ? 0 : 1)), mat(moteVS(rows), moteFS));
  ribbons.name = 'filamenti-di-fumo'; motes.name = 'volute-e-frammenti';
  for (const [m, order] of [[motes, 6.6], [ribbons, 6.7]]) { m.frustumCulled = false; m.renderOrder = order; m.visible = false; group.add(m); }
  return { birth, pull, front, meshes: [ribbons, motes], set visible(v) { ribbons.visible = motes.visible = v; }, dispose() { for (const m of [ribbons, motes]) { m.geometry.dispose(); m.material.dispose(); group.remove(m); } } };
}

// ---- lente: distorsione a vortice e luce attorno a un punto del mondo ----
const LENS_PX = 448;
export function createVortexLens({ group }) {
  let tex = null;
  const U = { uTex: { value: null }, uNoise: { value: getNoiseTexture() }, uCorner: { value: new THREE.Vector2() }, uMid: { value: new THREE.Vector2() }, uRad: { value: 1 }, uScreen: { value: new THREE.Vector2(1, 1) },
    uAmp: { value: 0 }, uLight: { value: 0 }, uDir: { value: 1 }, uT: { value: 0 }, uCol: { value: new THREE.Color(.36, .18, .66) } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false,
    vertexShader: 'uniform vec2 uMid, uScreen; uniform float uRad; void main() { vec2 px = uMid + position.xy * uRad; gl_Position = vec4(px / uScreen * 2.0 - 1.0, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D uTex, uNoise; uniform vec2 uCorner, uMid; uniform float uRad, uAmp, uLight, uDir, uT; uniform vec3 uCol;
      void main() {
        vec2 d = gl_FragCoord.xy - uMid; float r = length(d) / uRad;
        if (r >= 1.0 || uAmp + uLight <= .002) discard;
        float k = 1.0 - r, ang = atan(d.y, d.x);
        // vortice (piu' stretto al centro) + onde concentriche che escono (nascita) o rientrano (risucchio) + aria che trema
        float tw = uAmp * 1.5 * k * k * smoothstep(0.0, .18, r) * uDir, c = cos(tw), s = sin(tw);
        vec2 e = vec2(c * d.x - s * d.y, s * d.x + c * d.y);
        e *= 1.0 + uAmp * .13 * sin(r * 20.0 - uT * 7.0 * uDir) * k;
        e += (texture2D(uNoise, vec2(ang * .32, r * .9 - uT * .25 * uDir)).gb - .5) * uRad * .11 * uAmp * k;
        vec2 uv = (uMid + e - uCorner) / ${LENS_PX}.0;
        vec3 col = texture2D(uTex, clamp(uv, .002, .998)).rgb;
        // luce: cuore acceso e bracci a spirale
        float arm = texture2D(uNoise, vec2(ang * 3.0 / 6.2832 + r * .9 + uT * .12 * uDir, r * 1.3 - uT * .55 * uDir)).r;
        float arms = smoothstep(.55, .86, arm) * smoothstep(.02, .2, r) * k * k;
        col += uCol * uLight * (arms * 1.25 + exp(-r * r * 26.0) * .85) + vec3(.5, .42, .9) * uLight * exp(-r * r * 130.0) * .7;
        gl_FragColor = vec4(col, smoothstep(1.0, .86, r));
      }` });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); mesh.name = 'lente-vortice'; mesh.frustumCulled = false; mesh.renderOrder = 30; mesh.visible = false; group.add(mesh);
  const P = new THREE.Vector3(), Q = new THREE.Vector3(), corner = new THREE.Vector2(), size = new THREE.Vector2();
  let radiusW = 1; const world = new THREE.Vector3();
  mesh.onBeforeRender = (renderer, scene, camera) => {
    // con la scena disegnata su texture (onde del disegno, scostamento RGB) non si copia nulla
    if (renderer.getRenderTarget()) { U.uRad.value = 0; return; }
    renderer.getDrawingBufferSize(size); U.uScreen.value.copy(size);
    P.copy(world).applyMatrix4(camera.matrixWorldInverse); const depth = -P.z;
    if (depth < .5) { U.uRad.value = 0; return; }
    Q.copy(P); P.applyMatrix4(camera.projectionMatrix); Q.x += radiusW; Q.applyMatrix4(camera.projectionMatrix);
    const rad = Math.min(LENS_PX / 2 - 6, Math.abs(Q.x - P.x) * size.x / 2), cx = (P.x + 1) * size.x / 2, cy = (P.y + 1) * size.y / 2;
    if (cx + rad < 0 || cx - rad > size.x || cy + rad < 0 || cy - rad > size.y) { U.uRad.value = 0; return; }
    U.uRad.value = rad; U.uMid.value.set(cx, cy);
    corner.set(Math.floor(cx - LENS_PX / 2), Math.floor(cy - LENS_PX / 2)); U.uCorner.value.copy(corner);
    if (!tex) { tex = new THREE.FramebufferTexture(LENS_PX, LENS_PX); tex.minFilter = tex.magFilter = THREE.LinearFilter; U.uTex.value = tex; }
    renderer.copyFramebufferToTexture(tex, corner);
    mat.uniformsNeedUpdate = true;
  };
  return {
    mesh,
    // at: [x,y,z] nel mondo; radius in metri; amp: forza della distorsione; light: luce; dir: +1 espelle, -1 risucchia
    set(at, radius, amp, light, dir, t) {
      mesh.visible = amp + light > .004; if (!mesh.visible) return;
      world.set(at[0], at[1], at[2]); radiusW = radius; U.uAmp.value = amp; U.uLight.value = light; U.uDir.value = dir; U.uT.value = t;
    },
    hide() { mesh.visible = false; },
    dispose() { tex?.dispose(); mesh.geometry.dispose(); mat.dispose(); group.remove(mesh); },
  };
}
