// Svanire nel fumo camminando: c'e' una soglia invisibile, ferma nel mondo, e quello che la passa diventa fumo. Prima il ginocchio e le mani, per ultima la spada trascinata.
// Tre cose insieme: il corpo si sfalda e viene tirato in avanti (shader), il fumo nasce dai punti del corpo che si stanno consumando in quell'istante, un velo si addensa poco prima.
// Usa l'atlante di fumo e il rumore del gioco (js/events). Coordinate del mondo: funziona ovunque sia messo il personaggio.
import * as THREE from 'three';
import { loadSmokeLookTextures } from '../../events/smoke-look.js';
import { getNoiseTexture } from '../../events/drain-presence-flow.js';

const COMMON = `
  uniform float uSvOn, uSvGone, uSvTime, uSvFog; uniform vec3 uSvO, uSvD;`;
const VERT = `
  vSv = (modelMatrix * vec4(transformed, 1.)).xyz;
  if (uSvOn > .5) {
    float s = dot(vSv - uSvO, uSvD), w = smoothstep(-.28, .8, s); vec3 p = vSv, side = vec3(uSvD.z, 0., -uSvD.x);
    p += uSvD * (.24 * w * w) + side * (.075 * w * sin(vSv.y * 7. + uSvTime * 2.3 + s * 5.)) + vec3(0., .07 * w * sin(vSv.y * 4.3 - uSvTime * 1.7 + dot(vSv, side) * 9.) + .05 * w * w, 0.);
    mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
  }`;
// e: 0 = intero, 1 = svanito. Il rumore scorre verso l'alto nel mondo: il corpo ci passa attraverso, non e' un taglio dritto
const EDGE = `
  uniform sampler2D uSvN; varying vec3 vSv;
  vec4 svEdge(float ahead) {
    vec3 r = vSv - uSvO; float s = dot(r, uSvD) + ahead, l = dot(r, vec3(uSvD.z, 0., -uSvD.x));
    vec3 n = texture2D(uSvN, vec2(l * .5 + s * .3, vSv.y * .42 - uSvTime * .09)).rgb, m = texture2D(uSvN, vec2(l * 1.5 + s * .9 - uSvTime * .06, vSv.y * 1.15 - uSvTime * .24) + (n.gb - .5) * .35).rgb;
    float j = (n.r - .5) * 1.7 + (m.g - .5) * .8, e = max(s / .6 + j, uSvGone > 0. ? uSvGone * 2.6 - .9 + j : -9.);
    float a = 1. - smoothstep(.12, 1., e); a *= mix(1., smoothstep(.3, .62, m.r), smoothstep(.25, .95, e));
    return vec4(a, smoothstep(-.25, .6, e), m.b, m.r);
  }`;

const P_VERT = `
  attribute vec3 iPos; attribute vec4 iA, iB; varying vec2 vUv; varying vec4 vP; varying float vT;   // iA: vita, lato, giro, allungamento; iB: seme, densita', tinta, -
  void main() {
    vec3 rgt = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float c = cos(iA.z), s = sin(iA.z); vec2 q = vec2(position.x, position.y * iA.w);
    vec3 w = iPos + (rgt * (c * q.x - s * q.y) + up * (s * q.x + c * q.y)) * iA.y; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
    float d = distance(iPos, cameraPosition), low = smoothstep(-.12, .3, w.y);   // niente taglio netto dove il fumo tocca terra
    vP = vec4(iB.x, iA.x, iB.y * smoothstep(0., .14, iA.x) * pow(max(0., 1. - iA.x), 1.3) * smoothstep(.35, 1.3, d), low); vT = iB.z; vUv = position.xy;
  }`;
const P_FRAG = `
  uniform sampler2D uAtlas, uNoise; uniform float uTime; uniform vec3 uTint; varying vec2 vUv; varying vec4 vP; varying float vT;
  vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
  vec4 tile(float id, vec2 uv) { return texture2D(uAtlas, (vec2(mod(id, 3.), floor(id / 3.)) + clamp(uv + .5, .006, .994)) * vec2(.33333, .5)); }
  void main() {
    if (vP.z < .004) discard; float seed = vP.x, life = vP.y; vec2 q = rot(vUv, (1. - smoothstep(0., .6, length(vUv))) * (1.3 * sin(uTime * .5 + seed * 40.) + life * 1.2));
    vec4 n = texture2D(uNoise, q * .8 + seed * vec2(7.1, 3.3) + uTime * vec2(.03, -.06)); vec2 w = (n.gb - .5) * (.2 + .16 * life);
    vec4 A = tile(floor(fract(seed * 7.13) * 5.999), q + w), B = tile(floor(fract(seed * 29.3) * 5.999), rot(q, 1.3 + seed * 6.) * 1.3 + w * 1.5);
    float soft = 1. - smoothstep(.26, .5, length(vUv)), m = clamp(A.r * (.45 + .95 * B.r) * 1.25, 0., 1.), fil = max(A.g * .9, B.g * .75 * A.r), er = .1 + .5 * life;
    float a = clamp(max(m, fil * .35) * smoothstep(er - .28, er + .25, n.r * .8 + m * .45) * 1.7, 0., 1.) * soft * vP.z * vP.w; if (a < .005) discard;
    float L = smoothstep(.1, 1.1, .3 * fil + (A.b - .35) * 1.5 + .3 * (n.g - .3) + .25 * (1. - m));
    vec3 born = vec3(.062, .05, .04), grey = vec3(.078, .081, .094);
    gl_FragColor = vec4(mix(born, grey, smoothstep(.0, .35, life + vT)) * uTint * (.22 + 1.25 * L), min(a, .92));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function createVanish(group, { count = 130 } = {}) {
  const u = { uSvOn: { value: 0 }, uSvFog: { value: 1 }, uSvGone: { value: 0 }, uSvTime: { value: 0 }, uSvO: { value: new THREE.Vector3() }, uSvD: { value: new THREE.Vector3(0, 0, 1) }, uSvN: { value: getNoiseTexture() }, uSvC: { value: new THREE.Color(.1, .1, .115) } };
  const O = u.uSvO.value, D = u.uSvD.value, bodies = [], mats = new Set();
  const inject = (p, colour) => {
    Object.assign(p.uniforms, u);
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vSv;' + COMMON).replace('#include <project_vertex>', '#include <project_vertex>' + VERT).replace('#include <fog_vertex>', '#include <fog_vertex>\n#ifdef USE_FOG\n vFogDepth *= uSvFog;\n#endif');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\n uniform vec3 uSvC;' + COMMON + EDGE);
    // l'interno vuoto delle stoffe (il rovescio) se ne va prima, cosi' non si vede il cappuccio cavo
    p.fragmentShader = colour ? p.fragmentShader.replace('#include <tonemapping_fragment>', 'gl_FragColor.a = 1.; if (uSvOn > .5) { vec4 v = svEdge(gl_FrontFacing ? 0. : .42);if (v.x < .1) discard; float lum = dot(gl_FragColor.rgb, vec3(.35, .5, .15)); vec3 ash = vec3(.92, .96, 1.08) * lum * .55 + uSvC * (.2 + .6 * v.z * v.z + .3 * v.y * v.w); gl_FragColor = vec4(mix(gl_FragColor.rgb, ash, v.y * .9), v.x); }\n#include <tonemapping_fragment>')
      : p.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n if (uSvOn > .5 && svEdge(0.).x < .5) discard;');
  };
  // le parti del corpo: stessa ombra che si sfalda, e trasparenza vera solo mentre svanisce (la fusione c'e' sempre: cosi' non si ricompila nulla sul momento)
  group.traverse((o) => { if (!o.isMesh || o.material.transparent || !o.geometry.attributes.position) return; bodies.push(o);
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = (p) => inject(p, false); o.customDepthMaterial = depth;
    const m = o.material; if (mats.has(m)) return; mats.add(m); const was = m.onBeforeCompile, key = 'svanire' + was.toString();
    m.onBeforeCompile = (p, r) => { was(p, r); inject(p, true); }; m.customProgramCacheKey = () => key; m.forceSinglePass = true;
    Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }); m.needsUpdate = true; });
  // da dove puo' nascere il fumo: vertici presi a caso, in proporzione a quanto e' grande ogni parte
  const parts = bodies.map((o) => ({ o, w: Math.sqrt(o.geometry.attributes.position.count) })), all = parts.reduce((s, p) => s + p.w, 0);

  const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1), dyn = (n) => new THREE.InstancedBufferAttribute(new Float32Array(count * n), n).setUsage(THREE.DynamicDrawUsage);
  g.index = quad.index; g.setAttribute('position', quad.attributes.position); const iPos = dyn(3), iA = dyn(4), iB = dyn(4); g.setAttribute('iPos', iPos); g.setAttribute('iA', iA); g.setAttribute('iB', iB); g.instanceCount = count;
  const pu = { uAtlas: { value: null }, uNoise: u.uSvN, uTime: u.uSvTime, uTint: { value: new THREE.Color(1, 1, 1) } };
  const smoke = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: pu, vertexShader: P_VERT, fragmentShader: P_FRAG, transparent: true, depthWrite: false, fog: false })); smoke.name = 'fumo-svanire'; smoke.frustumCulled = false; smoke.renderOrder = 6; smoke.visible = false;
  smoke.matrixAutoUpdate = false; smoke.matrixWorldAutoUpdate = false;   // le volute stanno nel mondo, non addosso a lui
  group.add(smoke); loadSmokeLookTextures().then((t) => { pu.uAtlas.value = t?.atlas || null; }).catch(() => {});

  const P = Array.from({ length: count }, () => ({ age: 9, dur: 1, v: new THREE.Vector3(), size: 0, grow: 0, ph: 0, spin: 0 })), v = new THREE.Vector3(), side = new THREE.Vector3(); let next = 0, owed = 0, haze = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const spawn = (at, { size, grow, dur, alpha, tint = 0, vel }) => { const i = next++ % count, p = P[i]; p.age = 0; p.dur = dur; p.size = size; p.grow = grow; p.ph = Math.random() * 6.28; p.spin = rnd(-.5, .5); p.v.copy(vel);
    iPos.setXYZ(i, at.x, at.y, at.z); iA.setXYZW(i, 0, size, Math.random() * 6.28, rnd(1, 1.5)); iB.setXYZW(i, Math.random(), alpha, tint, 0); };
  const point = () => { let r = Math.random() * all, k = 0; while (k < parts.length - 1 && (r -= parts[k].w) > 0) k++; const o = parts[k].o; o.getVertexPosition(Math.floor(Math.random() * o.geometry.attributes.position.count), v); return v.applyMatrix4(o.matrixWorld); };
  const drift = new THREE.Vector3();

  const api = {
    smoke, get live() { return smoke.visible; }, get gone() { return u.uSvGone.value; },
    set fog(k) { u.uSvFog.value = k; },   // quanta nebbia lo copre rispetto alla stanza (1 = come tutto il resto): da lontano serve per intravederlo
    set light(k) { pu.uTint.value.setScalar(k); u.uSvC.value.setRGB(.1, .1, .115).multiplyScalar(k); },   // quanta luce c'e' attorno: il fumo ne ha bisogno per vedersi
    begin(origin, dir) { O.copy(origin); D.copy(dir).setY(0).normalize(); u.uSvOn.value = 1; u.uSvGone.value = 0; owed = haze = 0; for (const m of mats) m.transparent = true; },
    // la soglia si puo' ancora spostare finche' lui non l'ha toccata
    move(origin) { O.copy(origin); },
    end() { u.uSvOn.value = 0; u.uSvGone.value = 0; for (const m of mats) m.transparent = false; },
    // quanto la punta p (nel mondo) ha passato la soglia, in metri
    past: (p) => p.x * D.x + p.z * D.z - O.x * D.x - O.z * D.z,
    // walk = velocita' con cui avanza; gone = 1 invisibile, 0 intero (per ricomparire); near = metri che mancano al corpo per toccare la soglia
    update(dt, { walk = 0, gone = 0, near = 9 } = {}) {
      u.uSvTime.value = (u.uSvTime.value + dt) % 600; const on = u.uSvOn.value > .5, back = gone > 0; u.uSvGone.value = gone; side.set(D.z, 0, -D.x);
      if (on && dt > 0 && pu.uAtlas.value) {
        if (!back && near < .55) {   // il velo: poche masse larghe e leggere che si raccolgono dove sta per entrare
          haze += dt * 9; while (haze >= 1 && near > -1.5) { haze--; v.copy(O).addScaledVector(side, rnd(-.6, .6)).addScaledVector(D, rnd(.05, .6)); v.y = rnd(.1, 1.75); drift.copy(D).multiplyScalar(rnd(.02, .16)).setY(rnd(.02, .1)).addScaledVector(side, rnd(-.08, .08)); spawn(v, { size: rnd(.7, 1.1), grow: .5, dur: rnd(1.8, 2.8), alpha: rnd(.2, .34), tint: .5, vel: drift }); }
        }
        owed = Math.min(4, owed + dt * (back ? (gone > .06 ? 46 : 0) : near < .7 ? 78 : 0));
        for (let tries = 0; owed >= 1 && tries < 70; tries++) {
          point(); const s = api.past(v), core = s > -.12 && s < .42; if (!back && !core && !(s > -.6 && s <= -.12 && Math.random() < .05)) continue; owed--;
          drift.copy(D).multiplyScalar(back ? 0 : walk * rnd(.45, 1.05)).addScaledVector(side, rnd(-.12, .12)); drift.y = rnd(-.02, .2);
          spawn(v, core || back ? { size: rnd(.2, .42), grow: rnd(.55, 1.05), dur: rnd(1, 2.1), alpha: rnd(.5, .85), vel: drift } : { size: rnd(.09, .18), grow: .4, dur: rnd(.8, 1.3), alpha: rnd(.25, .45), vel: drift });
        }
      }
      let live = 0;
      for (let i = 0; i < count; i++) {
        const p = P[i]; if (p.age >= 1) { if (iA.getY(i)) iA.setY(i, 0); continue; } live++; p.age += dt / p.dur;
        const x = iPos.getX(i), y = iPos.getY(i), z = iPos.getZ(i), lat = (x - O.x) * side.x + (z - O.z) * side.z, s = (x - O.x) * D.x + (z - O.z) * D.z, t = u.uSvTime.value * 1.6 + p.ph, slow = Math.exp(-dt * .7); p.v.multiplyScalar(slow);
        // riccioli, un filo di risucchio verso il centro oltre la soglia, e un giro lento attorno alla direzione di marcia
        const pull = !back && s > -.1 ? .5 : 0, a = .1 + .22 * p.age, sx = Math.sin(t + y * 3) * a - lat * pull - (y - 1) * pull * .5, sy = Math.cos(t * .8 + lat * 4) * a * .5 - (y - 1) * pull * .35 + lat * pull * .5, sf = pull * .22;
        iPos.setXYZ(i, x + (p.v.x + side.x * sx + D.x * sf) * dt, Math.max(.03, y + (p.v.y + sy) * dt), z + (p.v.z + side.z * sx + D.z * sf) * dt);
        iA.setX(i, Math.min(1, p.age)); iA.setY(i, p.size + p.grow * (1 - Math.exp(-2.2 * p.age))); iA.setZ(i, iA.getZ(i) + p.spin * dt);
      }
      smoke.visible = live > 0 && !!pu.uAtlas.value; iPos.needsUpdate = iA.needsUpdate = iB.needsUpdate = true;
    },
  };
  return api;
}
