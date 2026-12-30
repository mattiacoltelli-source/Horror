// Svanire nel fumo camminando: c'e' una soglia invisibile, ferma nel mondo, e quello che la passa diventa fumo. Prima il ginocchio e le mani, per ultima la spada trascinata.
// Tre cose insieme: il corpo si sfalda e viene tirato in avanti (shader), il fumo nasce dai punti del corpo che si stanno consumando in quell'istante, un velo si addensa poco prima.
// Usa l'atlante di fumo e il rumore del gioco (js/events). Coordinate del mondo: funziona ovunque sia messo il personaggio.
import * as THREE from 'three';
import { loadSmokeLookTextures } from '../../events/smoke-look.js';
import { getNoiseTexture } from '../../events/drain-presence-flow.js';

const COMMON = `
  uniform float uSvOn, uSvGone, uSvTime, uSvFog, uSvS; uniform vec3 uSvO, uSvD;`;
const VERT = `
  vSv = (modelMatrix * vec4(transformed, 1.)).xyz;
  if (uSvOn > .5) {
    float s = dot(vSv - uSvO, uSvD), w = smoothstep(-.28, .8, s); vec3 p = vSv, side = vec3(uSvD.z, 0., -uSvD.x);
    p += uSvD * (.24 * w * w) + side * (.075 * w * sin(vSv.y * 7. + uSvTime * 2.3 + s * 5.)) + vec3(0., .07 * w * sin(vSv.y * 4.3 - uSvTime * 1.7 + dot(vSv, side) * 9.) + .05 * w * w, 0.);
    mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
  }`;
// il corpo si dirada quasi tutto insieme (uSvS: quanto il suo centro ha passato la soglia); la spada, che gli sta dietro, lo segue di un soffio
// e: 0 = intero, 1 = svanito. Il rumore scorre verso l'alto nel mondo: il corpo ci passa attraverso, non e' un taglio dritto
const EDGE = `
  uniform sampler2D uSvN; varying vec3 vSv;
  vec4 svEdge(float ahead) {
    vec3 r = vSv - uSvO; float s = dot(r, uSvD), l = dot(r, vec3(uSvD.z, 0., -uSvD.x));
    s += ahead - .85 * clamp(s - uSvS, -1.7, .5);
    vec3 n = texture2D(uSvN, vec2(l * .5 + s * .3, vSv.y * .42 - uSvTime * .09)).rgb, m = texture2D(uSvN, vec2(l * 1.5 + s * .9 - uSvTime * .06, vSv.y * 1.15 - uSvTime * .24) + (n.gb - .5) * .35).rgb;
    float j = (n.r - .5) * 1.7 + (m.g - .5) * .8, e = max(s / .7 + j + max(0., uSvS - .35) * 1.8, uSvGone > 0. ? uSvGone * 3.4 - .9 + j : -9.);
    float a = 1. - smoothstep(0., 1.2, e); a *= mix(1., smoothstep(.2, .7, m.r), .8 * smoothstep(.2, 1.1, e));
    return vec4(a, smoothstep(-.25, .6, e), m.b, m.r);
  }`;

// la profondita' e' presa quasi un metro piu' vicino: cosi' le volute non vengono tagliate di netto dove toccano il corpo o il pavimento
export const P_VERT = `
  attribute vec3 iPos; attribute vec4 iA, iB; varying vec2 vUv; varying vec4 vP; varying float vT;   // iA: vita, lato, giro, allungamento; iB: seme, densita', tinta, -
  void main() {
    vec3 rgt = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float c = cos(iA.z), s = sin(iA.z); vec2 q = vec2(position.x, position.y * iA.w);
    vec3 w = iPos + (rgt * (c * q.x - s * q.y) + up * (s * q.x + c * q.y)) * iA.y; vec4 mv = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * mv; vec4 n = projectionMatrix * vec4(mv.xy, mv.z + .9, 1.); gl_Position.z = n.z / n.w * gl_Position.w;
    float d = distance(iPos, cameraPosition), low = smoothstep(-.1, .45, w.y);
    vP = vec4(iB.x, iA.x, iB.y * smoothstep(0., .18, iA.x) * pow(max(0., 1. - iA.x), 2.1) * smoothstep(.35, 1.3, d), low); vT = iB.z; vUv = position.xy;
  }`;
export const P_FRAG = `
  uniform sampler2D uAtlas, uNoise; uniform float uTime; uniform vec3 uTint; uniform float uAll; varying vec2 vUv; varying vec4 vP; varying float vT;
  vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
  vec4 tile(float id, vec2 uv) { return texture2D(uAtlas, (vec2(mod(id, 3.), floor(id / 3.)) + clamp(uv + .5, .006, .994)) * vec2(.33333, .5)); }
  void main() {
    if (vP.z <= 0.) discard; float seed = vP.x, life = vP.y; vec2 q = rot(vUv, (1. - smoothstep(0., .6, length(vUv))) * (1.3 * sin(uTime * .5 + seed * 40.) + life * 1.2));
    vec4 n = texture2D(uNoise, q * .8 + seed * vec2(7.1, 3.3) + uTime * vec2(.03, -.06)); vec2 w = (n.gb - .5) * (.2 + .16 * life);
    vec4 A = tile(floor(fract(seed * 7.13) * 5.999), q + w), B = tile(floor(fract(seed * 29.3) * 5.999), rot(q, 1.3 + seed * 6.) * 1.3 + w * 1.5);
    float soft = 1. - smoothstep(.08, .5, length(vUv)), m = clamp(A.r * (.45 + .95 * B.r) * 1.25, 0., 1.), fil = max(A.g * .9, B.g * .75 * A.r), er = .1 + .3 * life, wd = .3 + .35 * life;
    float a = clamp(max(m, fil * .35) * smoothstep(er - wd, er + wd, n.r * .8 + m * .45) * 1.7, 0., 1.) ; a = mix(a, .34 * (.5 + .5 * m), smoothstep(.3, .95, life)) * soft * vP.z * vP.w * uAll;
    float L = smoothstep(.1, 1.1, .3 * fil + (A.b - .35) * 1.5 + .3 * (n.g - .3) + .25 * (1. - m));
    vec3 born = vec3(.062, .058, .058), grey = vec3(.078, .081, .094);
    gl_FragColor = vec4(mix(born, grey, smoothstep(.0, .35, life + vT)) * uTint * (.22 + 1.25 * L), a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function createVanish(group, { count = 240 } = {}) {
  const u = { uSvOn: { value: 0 }, uSvFog: { value: 1 }, uSvS: { value: -9 }, uSvDim: { value: 1 }, uSvCap: { value: 0 }, uSvLit: { value: new THREE.Color(0, 0, 0) }, uSvGone: { value: 0 }, uSvTime: { value: 0 }, uSvO: { value: new THREE.Vector3() }, uSvD: { value: new THREE.Vector3(0, 0, 1) }, uSvN: { value: getNoiseTexture() }, uSvC: { value: new THREE.Color(.1, .1, .115) } };
  const O = u.uSvO.value, D = u.uSvD.value, bodies = [], mats = new Set();
  const inject = (p, colour) => {
    Object.assign(p.uniforms, u);
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vSv;' + COMMON).replace('#include <project_vertex>', '#include <project_vertex>' + VERT).replace('#include <fog_vertex>', '#include <fog_vertex>\n#ifdef USE_FOG\n vFogDepth *= uSvFog;\n#endif');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\n uniform vec3 uSvC, uSvLit; uniform float uSvDim, uSvCap;' + COMMON + EDGE);
    // l'interno vuoto delle stoffe (il rovescio) se ne va prima, cosi' non si vede il cappuccio cavo
    p.fragmentShader = colour ? p.fragmentShader.replace('#include <tonemapping_fragment>', 'gl_FragColor.a = 1.; { float rim = 1. - abs(dot(normal, normalize(vViewPosition))); gl_FragColor.rgb += uSvLit * (diffuseColor.rgb * (.45 + .55 * normal.y) + .035 * rim * rim); } if (uSvOn > .5) { vec4 v = svEdge(gl_FrontFacing ? 0. : .25); if (v.x < .004 && uSvS > .3) discard; float lum = dot(gl_FragColor.rgb, vec3(.35, .5, .15)); vec3 ash = vec3(.92, .96, 1.08) * lum * .55 + uSvC * (.2 + .6 * v.z * v.z + .3 * v.y * v.w); gl_FragColor = vec4(mix(gl_FragColor.rgb, ash, v.y * .42), v.x); } gl_FragColor.rgb *= uSvDim; { float l = dot(gl_FragColor.rgb, vec3(.35, .5, .15)); gl_FragColor.rgb = mix(gl_FragColor.rgb, l * vec3(.9, 1., 1.15), min(1., uSvCap) * .55) / (1. + l * uSvCap); }\n#include <tonemapping_fragment>')
      : p.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n if (uSvOn > .5 && svEdge(0.).x < .5) discard;');
  };
  // le parti del corpo: stessa ombra che si sfalda, e trasparenza vera solo mentre svanisce (la fusione c'e' sempre: cosi' non si ricompila nulla sul momento)
  group.traverse((o) => { if (!o.isMesh || o.material.transparent || !o.geometry.attributes.position) return; bodies.push(o);
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = (p) => inject(p, false); o.customDepthMaterial = depth;
    const m = o.material; if (mats.has(m)) return; mats.add(m); const was = m.onBeforeCompile, key = 'svanire' + was.toString();
    m.onBeforeCompile = (p, r) => { was(p, r); inject(p, true); }; m.customProgramCacheKey = () => key; m.forceSinglePass = true;
    Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }); m.needsUpdate = true; });
  // mentre svanisce, prima si segna solo la profondita' e poi si disegna il colore: si vede sempre e solo la superficie davanti, sempre piu' trasparente, mai gli strati di sotto a pezzi (i punti si scartano solo alla fine, quando sono gia' tutti invisibili)
  const twins = new Map(), veil = bodies.map((o) => { const m = o.material; if (!twins.has(m)) { const t = m.clone(); t.onBeforeCompile = m.onBeforeCompile; t.customProgramCacheKey = m.customProgramCacheKey; t.colorWrite = false; t.transparent = true; t.forceSinglePass = true; twins.set(m, t); }
    const c = o.clone(false); c.material = twins.get(m); c.castShadow = false; c.customDepthMaterial = undefined; c.position.set(0, 0, 0); c.quaternion.identity(); c.scale.set(1, 1, 1); c.frustumCulled = false; c.renderOrder = 4; c.visible = false; c.name = 'velo'; o.add(c); return c; });
  let order = 4;   // turno di disegno mentre svanisce (prima la profondita', poi il colore)
  const ghost = (yes) => { for (const m of mats) m.transparent = yes; for (const c of veil) { c.visible = yes; c.renderOrder = order; } for (const o of bodies) o.renderOrder = yes ? order + 1 : 0; };
  // da dove puo' nascere il fumo: vertici presi a caso, in proporzione a quanto e' grande ogni parte
  const parts = bodies.map((o) => ({ o, w: Math.sqrt(o.geometry.attributes.position.count) })), all = parts.reduce((s, p) => s + p.w, 0);

  const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1), dyn = (n) => new THREE.InstancedBufferAttribute(new Float32Array(count * n), n).setUsage(THREE.DynamicDrawUsage);
  g.index = quad.index; g.setAttribute('position', quad.attributes.position); const iPos = dyn(3), iA = dyn(4), iB = dyn(4); g.setAttribute('iPos', iPos); g.setAttribute('iA', iA); g.setAttribute('iB', iB); g.instanceCount = count;
  const pu = { uAtlas: { value: null }, uNoise: u.uSvN, uTime: u.uSvTime, uTint: { value: new THREE.Color(1, 1, 1) }, uAll: { value: 1 } };
  const smoke = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: pu, vertexShader: P_VERT, fragmentShader: P_FRAG, transparent: true, depthWrite: false, fog: false })); smoke.name = 'fumo-svanire'; smoke.frustumCulled = false; smoke.renderOrder = 6; smoke.visible = false;
  smoke.matrixAutoUpdate = false; smoke.matrixWorldAutoUpdate = false;   // le volute stanno nel mondo, non addosso a lui
  group.add(smoke); loadSmokeLookTextures().then((t) => { pu.uAtlas.value = t?.atlas || null; }).catch(() => {});

  const P = Array.from({ length: count }, () => ({ age: 9, dur: 1, v: new THREE.Vector3(), size: 0, grow: 0, ph: 0, spin: 0 })), v = new THREE.Vector3(), side = new THREE.Vector3(); let next = 0, owed = 0, haze = 0, after = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const spawn = (at, { size, grow, dur, alpha, tint = 0, vel }) => { let i = next++ % count; for (let k = 0; k < 12 && P[i].age < 1; k++) i = next++ % count; const p = P[i]; if (p.age < 1) return; p.age = 0; p.dur = dur; p.size = size; p.grow = grow; p.ph = Math.random() * 6.28; p.spin = rnd(-.5, .5); p.v.copy(vel);
    iPos.setXYZ(i, at.x, at.y, at.z); iA.setXYZW(i, 0, size, Math.random() * 6.28, rnd(1, 1.5)); iB.setXYZW(i, Math.random(), alpha, tint, 0); };
  const point = () => { let r = Math.random() * all, k = 0; while (k < parts.length - 1 && (r -= parts[k].w) > 0) k++; const o = parts[k].o; o.getVertexPosition(Math.floor(Math.random() * o.geometry.attributes.position.count), v); return v.applyMatrix4(o.matrixWorld); };
  const drift = new THREE.Vector3(), best = new THREE.Vector3(), cloth = bodies.filter((o) => o.isSkinnedMesh && o.parent === group);   // corpo e stoffe, non le mani
  // da fermo: un'altezza a caso dai piedi al cappuccio, e il punto del corpo che le sta piu' vicino (senno' si ammassa tutto sulle mani)
  const spread = () => { const y = group.position.y + rnd(.05, 1.9); let d = 9;
    for (let k = 0; k < 12; k++) { const o = cloth[Math.floor(Math.random() * cloth.length)]; o.getVertexPosition(Math.floor(Math.random() * o.geometry.attributes.position.count), v).applyMatrix4(o.matrixWorld); const e = Math.abs(v.y - y); if (e < d) { d = e; best.copy(v); } }
    return v.copy(best); };

  const api = {
    smoke, get live() { return smoke.visible; }, get gone() { return u.uSvGone.value; },
    set order(n) { order = n; },   // se la scena ha veli di foschia davanti, va disegnato prima di loro, senno' quando inizia a svanire salta in primo piano
    set fog(k) { u.uSvFog.value = k; },   // quanta nebbia lo copre rispetto alla stanza (1 = come tutto il resto): da lontano serve per intravederlo
    set lit(c) { u.uSvLit.value.setRGB(...c); },   // luce solo sua, che non tocca la stanza
    set dim([k, cap]) { u.uSvDim.value = k; u.uSvCap.value = cap; },   // k: 1 = luce normale, 0 = nero; cap: quanto spegne le parti chiare (la pelle) rispetto alle stoffe, 0 = niente
    set light(k) { pu.uTint.value.setScalar(k); u.uSvC.value.setRGB(.1, .1, .115).multiplyScalar(k); },   // quanta luce c'e' attorno: il fumo ne ha bisogno per vedersi
    begin(origin, dir) { O.copy(origin); D.copy(dir).setY(0).normalize(); u.uSvOn.value = 1; u.uSvGone.value = 0; owed = haze = after = 0; pu.uAll.value = 1; ghost(true); },
    // la soglia si puo' ancora spostare finche' lui non l'ha toccata
    move(origin) { O.copy(origin); },
    end() { u.uSvOn.value = 0; u.uSvGone.value = 0; ghost(false); },
    // quanto la punta p (nel mondo) ha passato la soglia, in metri
    past: (p) => p.x * D.x + p.z * D.z - O.x * D.x - O.z * D.z,
    // whole = svanisce da fermo: il fumo nasce da tutta la figura, non solo dalla parte che sta passando la soglia
    // walk = velocita' con cui avanza; gone = 1 invisibile, 0 intero (per ricomparire); near = metri che mancano al corpo per toccare la soglia
    update(dt, { walk = 0, gone = 0, near = 9, whole = false } = {}) {
      u.uSvTime.value = (u.uSvTime.value + dt) % 600; const on = u.uSvOn.value > .5, away = gone >= 1, back = gone > 0 && !away, spent = away || (on && !back && near < (whole ? -.75 : -.5));   // away: non c'e' piu'; back: sta ricomparendo; spent: la sagoma e' svanita, niente fumo nuovo
      after = spent ? after + dt : back ? 0 : after; { const x = Math.min(1, after / 3); pu.uAll.value = back ? 1 : 1 - x * x * (3 - 2 * x); }
      u.uSvGone.value = gone; u.uSvS.value = -near; side.set(D.z, 0, -D.x);
      if (on && !spent && dt > 0 && pu.uAtlas.value) {
        if (!back && near < .55) {   // il velo: poche masse larghe e leggere che si raccolgono dove sta per entrare
          haze += dt * 9; while (haze >= 1) { haze--; v.copy(O).addScaledVector(side, rnd(-.6, .6)).addScaledVector(D, rnd(-.1, .35)); v.y = rnd(.1, 1.75); drift.copy(D).multiplyScalar(rnd(0, .06)).setY(rnd(.02, .1)).addScaledVector(side, rnd(-.08, .08)); spawn(v, { size: rnd(.7, 1.1), grow: .5, dur: rnd(2.2, 3.3), alpha: rnd(.12, .22), tint: .5, vel: drift }); }
        }
        owed = Math.min(4, owed + dt * (back ? (gone > .06 ? 46 : 0) : near < .6 ? 110 : 0));
        for (let tries = 0; owed >= 1 && tries < 70; tries++) {
          if (whole) spread(); else point(); const s = api.past(v), core = s > -.45 && s < .5; if (!back && !whole && !core && !(s > -.8 && s <= -.45 && Math.random() < .05)) continue; owed--;
          drift.copy(D).multiplyScalar(back ? 0 : walk * rnd(.05, .3)).addScaledVector(side, rnd(-.12, .12)); drift.y = rnd(-.02, .2);
          if (whole) spawn(v, { size: rnd(.14, .3), grow: rnd(.3, .65), dur: rnd(2, 3.4), alpha: rnd(.34, .58), vel: drift }); else spawn(v, core || back ? { size: rnd(.2, .42), grow: rnd(.7, 1.3), dur: rnd(1.7, 3.2), alpha: rnd(.24, .44), vel: drift } : { size: rnd(.09, .18), grow: .4, dur: rnd(.8, 1.3), alpha: rnd(.16, .3), vel: drift });
        }
      }
      let live = 0;
      for (let i = 0; i < count; i++) {
        const p = P[i]; if (p.age >= 1) { if (iA.getY(i)) iA.setY(i, 0); continue; } live++; p.age += dt / p.dur;
        const x = iPos.getX(i), y = iPos.getY(i), z = iPos.getZ(i), lat = (x - O.x) * side.x + (z - O.z) * side.z, s = (x - O.x) * D.x + (z - O.z) * D.z, t = u.uSvTime.value * 1.6 + p.ph, slow = Math.exp(-dt * (spent ? 2 : .9)); p.v.multiplyScalar(slow);
        // riccioli, un filo di risucchio verso il centro oltre la soglia, e un giro lento attorno alla direzione di marcia
        const pull = !back && !spent && !whole && s > -.1 ? .4 : 0, a = .1 + .22 * p.age, sx = Math.sin(t + y * 3) * a - lat * pull - (y - 1) * pull * .5, sy = Math.cos(t * .8 + lat * 4) * a * .5 - (y - 1) * pull * .35 + lat * pull * .5, sf = 0;
        iPos.setXYZ(i, x + (p.v.x + side.x * sx + D.x * sf) * dt, Math.max(.03, y + (p.v.y + sy) * dt), z + (p.v.z + side.z * sx + D.z * sf) * dt);
        iA.setX(i, Math.min(1, p.age)); iA.setY(i, p.size + p.grow * (1 - Math.exp(-2.2 * p.age))); iA.setZ(i, iA.getZ(i) + p.spin * dt);
      }
      smoke.visible = live > 0 && !!pu.uAtlas.value; iPos.needsUpdate = iA.needsUpdate = iB.needsUpdate = true;
    },
  };
  return api;
}
