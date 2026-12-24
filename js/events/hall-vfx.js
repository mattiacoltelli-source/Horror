// SALA DELLA FOLLA — effetti di NASCITA e RISUCCHIO dei mostri di fumo (la stessa materia, percorsa nei due versi).
//  - il portale fuma: sbuffi che rotolano dal bordo e una nebbia pesante che cola sul pavimento;
//  - nascita: per ogni mostro il fumo esce dal portale, scende rasoterra, risale e si condensa nella sua sagoma;
//  - risucchio: dalla sagoma il fumo si stira a vortice, sempre piu' veloce, dentro la bocca del Pac-Man.
// Solo fumo grigio (hall-smoke-atlas.js: sbuffi volumetrici con ombre proprie), niente fili ne' scintille. Tutto il movimento e' nello shader:
// nessuna allocazione per fotogramma, due draw call accese solo mentre serve. In piu' una LENTE che piega l'aria attorno al portale o alla bocca.
import * as THREE from 'three';
import { TURB_GLSL, getNoiseTexture } from './drain-presence-flow.js';
import { getSmokeAtlas } from './hall-smoke-atlas.js';

// vertice comune: dato il moto (p, vel, size, alpha, erode) costruisce il quadrato rivolto alla camera, stirato lungo il movimento
const vert = (decl, motion) => `
  attribute vec4 aS; ${decl}
  uniform sampler2D uNoise; uniform float uTime; uniform vec4 uPortal;
  ${TURB_GLSL}
  varying vec2 vUv; varying float vA, vErode, vSeed, vTile, vY, vLit;
  void main() {
    vec3 p = vec3(0.0), vel = vec3(0.0); float size = 0.0, alpha = 0.0, erode = 0.0, stretchK = 0.0, lit = 0.0;
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; vErode = 0.0; vSeed = aS.y; vUv = uv; vY = 1.0; vLit = 0.0; vTile = floor(fract(aS.y * 13.7) * 4.0);
    { ${motion} }
    if (alpha <= .003 || size <= 0.0) return;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    size = min(size, max(-mv.z, 0.0) * .7);   // mai un quadrato enorme davanti agli occhi
    vec2 fv = (modelViewMatrix * vec4(vel, 0.0)).xy; float fl = length(fv), stretch = 1.0 + clamp(fl * stretchK, 0.0, .9);
    vec2 q = position.xy * size * vec2(pow(stretch, -.25), stretch);
    float an = (aS.z - .5) * 1.1 + uTime * (aS.w - .5) * .22;   // ruota piano: le ombre restano coerenti
    if (stretch > 1.02) { vec2 d = fv / fl; q = mat2(d.y, -d.x, d.x, d.y) * q; }
    else q = mat2(cos(an), sin(an), -sin(an), cos(an)) * q;
    mv.xy += q;
    gl_Position = projectionMatrix * mv;
    vUv = vec2(aS.x > .5 ? 1.0 - uv.x : uv.x, uv.y);
    vA = alpha * smoothstep(.6, 2.6, -mv.z); vErode = erode; vLit = lit;
    vY = cameraPosition.y + dot(viewMatrix[1].xyz, mv.xyz);   // altezza del punto: il fumo si appoggia al pavimento senza tagli netti
  }`;

const frag = `uniform sampler2D uAtlas, uNoise; uniform float uTime;
  varying vec2 vUv; varying float vA, vErode, vSeed, vTile, vY, vLit;
  void main() {
    if (vA <= .003) discard;
    vec2 uv = vUv + (texture2D(uNoise, vUv * .85 + vec2(vSeed * 3.1, vSeed * 7.7 - uTime * .06)).gb - .5) * .17;   // il fumo ribolle
    vec4 s = texture2D(uAtlas, (clamp(uv, .006, .994) + vec2(mod(vTile, 2.0), floor(vTile * .5))) * .5);
    float n = texture2D(uNoise, uv * 1.9 + vec2(vSeed * 5.0 + uTime * .045, -uTime * .1)).r;
    float a = smoothstep(vErode, vErode + .9, s.a * (.6 + .8 * n)) * vA * smoothstep(.0, .55, vY) * .66;   // sempre velato: dietro si intravede   // dissolvendosi si sfilaccia, non sbiadisce
    if (a < .004) discard;
    float key = s.r * s.r * .8 + s.r * .2;   // ombre piene, luce solo sulle creste
    vec3 col = vec3(.0022, .0023, .003) + vec3(.1, .096, .094) * key * (.7 + .5 * vLit) + vec3(.05, .05, .058) * s.g * (.25 + .9 * vLit);
    col *= .7 + .6 * n;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb * a, a);
  }`;

// ---- il portale che fuma e la nebbia che cola (non dipendono dai mostri) ----
const ambientVS = (R) => vert('attribute float aKind; uniform float uBreath, uGround;', `
  if (aKind < .5) {   // nebbia pesante: esce dalla base del portale e avanza sul pavimento allargandosi
    float f = fract(aS.x + uTime * .055 * (.7 + .6 * aS.y));
    p = vec3(uPortal.x + (aS.z - .5) * (2.2 + f * 8.5), .3 + aS.w * .45 + sin(uTime * .7 + aS.x * 20.0) * .08, uPortal.z + .6 + f * f * 9.0 + f * 7.0);
    p += turb(p * .6 + vec3(aS.y * 7.0), uTime * .8) * .6 * f;
    size = 1.9 + f * 2.6; alpha = uGround * smoothstep(0.0, .1, f) * (1.0 - smoothstep(.6, 1.0, f)) * .8; erode = .04 + f * .4; lit = 1.0 - smoothstep(0.0, .5, f);
  } else {   // volute che rotolano dal bordo: escono, si gonfiano, ricadono per il peso
    float f = fract(aS.z + uTime * .15 * (.6 + .8 * aS.w)), an = aS.x * 6.2832 + uTime * (.16 + .2 * aS.y) + f * 1.3;
    float r = ${R.toFixed(2)} * (.74 + .34 * aS.y + f * .6);
    p = vec3(uPortal.x + cos(an) * r, uPortal.y + sin(an) * r - f * f * (1.0 + 1.6 * aS.y), uPortal.z + .25 + f * (1.6 + 2.6 * aS.w));
    p += turb(p * .8 + vec3(aS.x * 9.0), uTime) * (.2 + .5 * f);
    size = 1.5 + f * 2.4; alpha = uBreath * smoothstep(0.0, .12, f) * (1.0 - smoothstep(.55, 1.0, f)) * 1.25; erode = .02 + f * .42; lit = 1.0 - f;
  }`);

// ---- per mostro: colata dal portale e condensazione (nascita); vortice verso la bocca (risucchio) ----
const creatureVS = (rows, R) => vert(`attribute float aCreature, aKind; attribute vec2 aBody; uniform sampler2D uState, uLook; uniform vec3 uMouthW, uFrontW; uniform float uBirth[${rows}], uPull[${rows}];`, `
  int row = int(aCreature + .5);
  float k = uPull[row], b = uBirth[row]; bool sucking = k > 0.0;
  if (sucking || (b > 0.0 && b < 1.0)) {
    vec4 S0 = texelFetch(uState, ivec2(0, row), 0), S1 = texelFetch(uState, ivec2(1, row), 0), L3 = texelFetch(uLook, ivec2(3, row), 0);
    vec3 c = mix(S0.xyz, S1.xyz, .5);
    float far = 1.0 + .01 * distance(cameraPosition, c), sx = S1.w * L3.x, sy = S0.w * L3.y, hh = clamp((aBody.y + 1.05) / 2.1, 0.0, 1.0);
    vec3 body = c + vec3(aBody.x * sx * far, (aBody.y + 1.05) * sy * far - 1.05 * S0.w, (aS.w - .5) * .3);
    if (sucking) {
      float q = (k - ((1.0 - hh) * .55 + aS.x * .45) * .3) / .7, h = q <= 0.0 || q >= 1.0 ? 0.0 : fract(q * 2.0 + aS.w * .25);
      if (h > 0.0) {
        float s = h * h, m = 1.0 - s;
        vec3 P1 = body + vec3((aS.y - .5) * 3.0, .4 + aS.z * 1.7, (aS.w - .5) * 2.6), P2 = uFrontW + (aS.yzw - .5) * 2.2, P3 = uMouthW + (aS.zwx - .5) * 1.1;
        vec3 ax = normalize(P3 - body + vec3(0.0, 0.0, 1e-4)), U = normalize(cross(ax, vec3(0.0, 1.0, 0.0)) + vec3(1e-4, 0.0, 0.0)), V = cross(U, ax);
        float an = s * (7.0 + 5.0 * aS.y) + aS.z * 6.2832 + uTime * 2.4, rad = (.3 + 1.0 * aS.w) * sin(3.14159 * s) * (1.0 - .55 * s);
        p = body * m * m * m + P1 * 3.0 * m * m * s + P2 * 3.0 * m * s * s + P3 * s * s * s + (U * cos(an) + V * sin(an)) * rad;
        p += turb(p * .7 + vec3(aS.x * 8.0), uTime * 1.6) * .3 * sin(3.14159 * s);
        vel = (P2 - body) * (.25 + s) + (V * cos(an) - U * sin(an)) * rad * 2.0;
        stretchK = .05 + .35 * s; size = mix(1.9 + .9 * aS.z, .65, s); alpha = smoothstep(0.0, .2, h) * (1.0 - smoothstep(.82, 1.0, h)) * .72; erode = .01 + .08 * s; lit = .3 + .7 * s;
      }
    } else if (aKind < .5) {   // colata: fuori dal disco, giu' rasoterra, e su fino al mostro
      float h = (b - aS.x * .42) / .52;
      if (h > 0.0 && h < 1.0) {
        float a0 = aS.y * 6.2832, r0 = sqrt(aS.z) * ${R.toFixed(2)} * .72, s = 1.0 - pow(1.0 - h, 1.6), m = 1.0 - s;
        vec3 P0 = vec3(uPortal.x + cos(a0) * r0, uPortal.y + sin(a0) * r0, uPortal.z + .1);
        vec3 P1 = P0 + vec3((aS.w - .5) * 1.8, -.7, 2.4 + 2.4 * aS.w);
        vec3 P2 = vec3(body.x + (aS.z - .5) * 2.0, .45 + aS.y * .7, body.z - .8 + (aS.w - .5) * 2.2);
        p = P0 * m * m * m + P1 * 3.0 * m * m * s + P2 * 3.0 * m * s * s + body * s * s * s;
        float an = s * 5.0 + aS.z * 6.2832 + uTime * .8, env = sin(3.14159 * s);
        p += vec3(cos(an), sin(an) * .7, sin(an * .7)) * env * (.25 + .4 * aS.w) + turb(p * .55 + vec3(aS.x * 6.0), uTime * .9) * env * .55;
        size = mix(.8, 2.0 + aS.z * 1.1, smoothstep(0.0, .5, s)) * (1.0 - .5 * smoothstep(.62, 1.0, s));
        alpha = smoothstep(0.0, .1, h) * (1.0 - smoothstep(.74, 1.0, h)) * .92; erode = .02 + .55 * smoothstep(.55, 1.0, h); lit = m * m;
      }
    } else {   // condensazione: un turbine che si stringe sulla sagoma e la scopre sfilacciandosi
      float g = clamp((b - .34 - aS.x * .14) / .42, 0.0, 1.0);
      if (g > 0.0) {
        float o = 1.0 - g, an = aS.y * 6.2832 + uTime * 1.1 + o * 3.4, rad = (.35 + 1.5 * aS.z) * o * o;
        p = body + vec3(cos(an) * rad, sin(an * 1.3) * rad * .45 + (aS.w - .5) * .25, sin(an) * rad * .55);
        p += turb(p * 1.1 + vec3(aS.w * 5.0), uTime * 1.2) * .22;
        size = mix(1.6, .6 + .4 * aS.z, g); alpha = smoothstep(0.0, .25, g) * (1.0 - smoothstep(.72, .99, b)) * .85; erode = .04 + .6 * smoothstep(.56, .98, b); lit = .25;
      }
    }
  }`);

function instanced(base, list, extra) {
  const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(list.s), 4));
  for (const [name, size] of extra) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(list[name]), size));
  g.instanceCount = list.s.length / 4;
  return g;
}

export function createHallVfx({ group, rows, creatures, point, uniforms, portalR = 2.55, low = false }) {
  const birth = new Float32Array(rows).fill(1), pull = new Float32Array(rows), front = new THREE.Vector3();
  const atlas = getSmokeAtlas({ low });
  let seed = 3301; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const shared = { uTime: uniforms.uTime, uPortal: uniforms.uPortal, uNoise: { value: getNoiseTexture() }, uAtlas: { value: atlas.texture } };
  const amb = { ...shared, uBreath: { value: 0 }, uGround: { value: 0 } };
  const own = { ...shared, uState: uniforms.uState, uLook: uniforms.uLook, uPull: { value: pull }, uBirth: { value: birth }, uMouthW: uniforms.uMouthW, uFrontW: { value: front } };
  const mat = (vs, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: frag, transparent: true, depthWrite: false, depthTest: true, fog: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const quad = new THREE.PlaneGeometry(1, 1);
  const A = { s: [], aKind: [] };
  for (const [kind, n] of [[0, low ? 22 : 40], [1, low ? 36 : 64]]) for (let i = 0; i < n; i++) { A.s.push((i + rnd()) / n, rnd(), rnd(), rnd()); A.aKind.push(kind); }
  const C = { s: [], aKind: [], aCreature: [], aBody: [] };
  for (const c of creatures) for (const [kind, n] of [[0, low ? 12 : 20], [1, low ? 10 : 18]]) for (let i = 0; i < n; i++) {
    C.s.push((i + rnd()) / n, rnd(), rnd(), rnd()); C.aKind.push(kind); C.aCreature.push(c.i); C.aBody.push(...point(c, Math.floor(((i * 53 + kind * 29) % 128 + rnd()) % 128)));
  }
  const ambient = new THREE.Mesh(instanced(quad, A, [['aKind', 1]]), mat(ambientVS(portalR), amb));
  const bodies = new THREE.Mesh(instanced(quad, C, [['aKind', 1], ['aCreature', 1], ['aBody', 2]]), mat(creatureVS(rows, portalR), own));
  ambient.name = 'fumo-del-portale'; bodies.name = 'fumo-dei-mostri';
  // il fumo del portale sta dietro le figure (subito dopo il disco), quello che le forma davanti
  for (const [m, order] of [[ambient, 2.5], [bodies, 6.6]]) { m.frustumCulled = false; m.renderOrder = order; m.visible = false; group.add(m); }
  return {
    birth, pull, front, atlas, meshes: [ambient, bodies],
    bake: (renderer) => atlas.bake(renderer),
    // breath: quanto fuma il bordo; ground: quanta nebbia cola; bodies: c'e' un mostro che nasce o viene aspirato
    show(breath, ground, active) { amb.uBreath.value = breath; amb.uGround.value = ground; ambient.visible = breath + ground > .004; bodies.visible = active; },
    set visible(v) { ambient.visible = bodies.visible = v; },
    dispose() { for (const m of [ambient, bodies]) { m.geometry.dispose(); m.material.dispose(); group.remove(m); } atlas.dispose(); },
  };
}

// ---- lente: distorsione a vortice e luce attorno a un punto del mondo ----
const LENS_PX = 448;
export function createVortexLens({ group }) {
  let tex = null;
  const U = { uTex: { value: null }, uNoise: { value: getNoiseTexture() }, uCorner: { value: new THREE.Vector2() }, uMid: { value: new THREE.Vector2() }, uRad: { value: 1 }, uScreen: { value: new THREE.Vector2(1, 1) },
    uAmp: { value: 0 }, uLight: { value: 0 }, uDir: { value: 1 }, uT: { value: 0 }, uCol: { value: new THREE.Color(.17, .17, .18) } };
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
        col += uCol * uLight * (arms * .5 + exp(-r * r * 26.0) * .4);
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
