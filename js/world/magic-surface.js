// SUPERFICI MAGICHE: il dito (o il mouse) trascinato su una superficie la fa reagire con onde di energia che nascono da sotto la pietra.
// Niente simulazione e niente render pass: le onde sono una somma analitica di fronti d'onda irregolari calcolata nel fragment shader del materiale
// stesso (onBeforeCompile), con al massimo MAX_WAVES contatti vivi. Ogni contatto e' (u, v, eta', forza, seme).
//  - distorsione: le UV della mappa sono spostate dal gradiente dell'onda (la pietra diventa fluida per un istante);
//  - luce: bianco sporco e grigio cenere sulle creste, sottili venature rosso brace nei punti d'energia, piu' forti dove la pittura e' scura;
//  - fronti irregolari (non cerchi perfetti), attenuazione con distanza e tempo, interferenza tra contatti, pulsazione al punto di contatto.
// Uso:
//   const surf = applyMagicSurface(mesh, { intensity: 1, speed: .55, wavelength: .3, life: 3.2, distortion: 1 });   // mesh con UV (e di norma una map)
//   const ptr = attachMagicPointer({ domElement: renderer.domElement, camera, surfaces: [surf] });
//   ogni frame: surf.update(dt); ptr.update(dt);
//   surf.watch(renderer)  -> se lo shader non compila, il materiale originale viene ripristinato (fallback) e la superficie resta normale.
// Non tocca altre scene: si applica solo alle mesh passate, clonando il loro materiale (opzione cloneMaterial).
import * as THREE from 'three';

export const MAGIC_DEFAULTS = {
  intensity: 1,        // luminosita' di creste e venature
  speed: .55,          // m/s di avanzamento del fronte
  wavelength: .3,      // m tra una cresta e l'altra
  width: .42,          // m: larghezza del pacchetto d'onda (quante creste si vedono)
  life: 3.4,           // s prima che l'onda sia spenta
  distortion: 1,       // quanto la pittura si deforma
  veins: 1,            // venature rosso brace
  pulse: 1,            // pulsazione al punto di contatto
  ash: '#cfc8bb',      // bianco sporco / grigio cenere
  ember: '#ff4a1c',    // brace
  maxWaves: 8,         // contatti simultanei (da 1 a 8)
};

const GLSL_COMMON = (N) => `
#define MS_N ${N}
uniform vec4 uMsA[MS_N]; uniform float uMsS[MS_N]; uniform vec2 uMsSize; uniform vec4 uMsP, uMsQ; uniform vec3 uMsAsh, uMsEmber;
varying vec2 vMsUv;
#ifdef MS_GLOW
uniform sampler2D uMsGlow;
#endif
float msHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float msNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(msHash(i), msHash(i + vec2(1.0, 0.0)), f.x), mix(msHash(i + vec2(0.0, 1.0)), msHash(i + vec2(1.0, 1.0)), f.x), f.y); }
// x = altezza, yz = spostamento UV, w = energia
vec4 msField(vec2 uv) {
  float h = 0.0, e = 0.0; vec2 g = vec2(0.0);
  float k = 6.2832 / uMsP.y, wd = uMsP.z * uMsP.z;
  for (int i = 0; i < MS_N; i++) {
    vec4 w = uMsA[i]; float a = w.z;
    if (w.w <= .001 || a > uMsP.w) continue;
    vec2 d = (uv - w.xy) * uMsSize; float r = length(d) + 1e-4; vec2 dir = d / r; float s = uMsS[i];
    float th = atan(d.y, d.x);
    // fronte organico: non e' mai un cerchio, ondeggia e cambia con il tempo
    float wob = sin(th * 3.0 + s * 6.283 + a * .6) * .55 + sin(th * 5.0 - s * 11.0 + a * .35) * .3 + (msNoise(vec2(th * 1.5 + s * 9.0, a * .5)) - .5) * .6;
    float rr = r * (1.0 + .09 * wob) + .025 * wob;
    float dd = rr - uMsP.x * a, ph = k * dd;
    float env = exp(-dd * dd / wd);
    float life = 1.0 - a / uMsP.w; life = pow(life, 1.4);
    float att = life * w.w * 1.25 / (1.0 + 2.0 * r);
    h += att * cos(ph) * env;
    g += dir * att * (-k * sin(ph) * env - cos(ph) * env * 2.0 * dd / wd);
    e += att * env * (.5 + .5 * cos(ph));
    // pulsazione al punto di contatto
    float pu = exp(-r * r * 38.0) * (.5 + .5 * sin(a * 10.0 - s * 6.0)) * exp(-a * 2.2) * w.w * uMsQ.w;
    h += pu * .8; e += pu;
  }
  return vec4(h, g / uMsSize * (.0035 * uMsQ.y), e);
}`;

function patch(material, N, uniforms, opt = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    const defs = (opt.glowMap ? '#define MS_GLOW\n' : '') + (opt.extraCall ? '#define MS_EXTRA (' + opt.extraCall + ')\n' : '');
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vMsUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMsUv = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + defs + GLSL_COMMON(N) + (opt.extraDecl || ''))
      .replace('#include <map_fragment>', `vec4 msF = msField(vMsUv);
#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D(map, vMapUv + msF.yz);
  diffuseColor *= sampledDiffuseColor;
#endif`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
  { float en = 1.0 - exp(-msF.w * uMsQ.x * .8);
    float lum = dot(diffuseColor.rgb, vec3(.3, .5, .2));
    vec3 msAdd = vec3(0.0);
    #ifdef MS_GLOW
    vec4 gm = texture2D(uMsGlow, vMsUv);
    #endif
    if (en > .01) {
      vec2 vp = vMsUv * uMsSize * 5.5;
      float n1 = msNoise(vp + msF.x * .6), n2 = msNoise(vp * 2.3 - 7.1);
      float vein = pow(1.0 - abs(n1 * 2.0 - 1.0), 16.0) * (.4 + .6 * n2) * smoothstep(.12, .7, en);
      float hc = msF.x / (1.0 + .8 * abs(msF.x)), ridge = smoothstep(.06, .55, abs(hc));
      #ifdef MS_GLOW
      // le onde scorrono dentro le incisioni: la luce segue i solchi e le vene gia' presenti nella pietra
      msAdd += uMsAsh * (.06 + 1.5 * smoothstep(.5, 1.0, gm.r)) * ridge * en * .7 + uMsEmber * (vein * .25 + gm.g * 1.5 * smoothstep(.08, .55, en)) * uMsQ.z * .7;
      #else
      msAdd += uMsAsh * (.45 + .9 * (1.0 - lum)) * ridge * en * .55 + uMsEmber * vein * uMsQ.z * (.5 + .8 * (1.0 - lum)) * .5;
      #endif
    }
    #ifdef MS_EXTRA
    msAdd += MS_EXTRA;
    #endif
    gl_FragColor.rgb += msAdd; }`);
  };
  material.customProgramCacheKey = () => 'magic-surface-' + N + (opt.glowMap ? 'g' : '') + (opt.extraCall ? 'x' + (opt.extraKey || '') : '');
  material.needsUpdate = true;
}

export function applyMagicSurface(mesh, options = {}) {
  const P = { ...MAGIC_DEFAULTS, ...options };
  const N = Math.max(1, Math.min(8, Math.round(P.maxWaves)));
  const S = { mesh, params: P, status: 'on', active: 0, N };
  const material = options.cloneMaterial === false ? mesh.material : mesh.material.clone();
  const original = mesh.material;
  mesh.material = material;
  // dimensioni reali della superficie (metri) per avere onde circolari nel mondo, non nello spazio UV
  mesh.geometry.computeBoundingBox();
  const bb = mesh.geometry.boundingBox, sc = mesh.scale;
  const size = options.size ? new THREE.Vector2(...options.size) : new THREE.Vector2(Math.max(.01, (bb.max.x - bb.min.x) * Math.abs(sc.x)), Math.max(.01, (bb.max.y - bb.min.y) * Math.abs(sc.y)));
  S.size = size;
  const slots = Array.from({ length: N }, () => ({ x: .5, y: .5, age: 99, str: 0, seed: 0 }));
  const uniforms = {
    uMsA: { value: Array.from({ length: N }, () => new THREE.Vector4(0, 0, 99, 0)) }, uMsS: { value: new Array(N).fill(0) },
    uMsSize: { value: size }, uMsP: { value: new THREE.Vector4() }, uMsQ: { value: new THREE.Vector4() },
    uMsAsh: { value: new THREE.Color() }, uMsEmber: { value: new THREE.Color() },
    ...(options.glowMap ? { uMsGlow: { value: options.glowMap } } : {}), ...(options.extraUniforms || {}),
  };
  const sync = () => {
    uniforms.uMsP.value.set(P.speed, P.wavelength, P.width, P.life);
    uniforms.uMsQ.value.set(P.intensity, P.distortion, P.veins, P.pulse);
    uniforms.uMsAsh.value.set(P.ash); uniforms.uMsEmber.value.set(P.ember);
  };
  sync();
  let counter = 0;
  try { patch(material, N, uniforms, options); } catch (e) { S.status = 'failed'; mesh.material = original; console.warn('magic-surface: patch non applicabile', e); }

  S.set = (o) => { Object.assign(P, o); sync(); };
  // nuovo contatto in UV; strength 0..1.5. Se i posti sono finiti sostituisce il piu' vecchio.
  S.touch = (u, v, strength = 1) => {
    if (S.status !== 'on') return false;
    let slot = slots.find((s) => s.str <= 0) || slots.reduce((a, b) => (b.age > a.age ? b : a));
    slot.x = u; slot.y = v; slot.age = 0; slot.str = Math.max(.05, Math.min(1.5, strength)); slot.seed = (++counter * .6180339) % 1;
    return true;
  };
  S.update = (dt) => {
    if (S.status === 'failed') return;
    let n = 0;
    for (let i = 0; i < N; i++) {
      const s = slots[i];
      if (s.str > 0) { s.age += dt; if (s.age > P.life) s.str = 0; else n++; }
      uniforms.uMsA.value[i].set(s.x, s.y, s.age, s.str); uniforms.uMsS.value[i] = s.seed;
    }
    S.active = n;
  };
  S.clear = () => { for (const s of slots) s.str = 0; S.active = 0; };
  // fallback: se il programma non compila, torna il materiale originale
  S.fail = () => { if (S.status === 'failed') return; S.status = 'failed'; S.active = 0; mesh.material = original; original.needsUpdate = true; };
  S.watch = (renderer) => {
    const prev = renderer.debug.onShaderError;
    renderer.debug.onShaderError = (gl, program, vs, fs) => {
      if (mesh.material === material && material.onBeforeCompile) S.fail();
      prev?.(gl, program, vs, fs);
    };
    return S;
  };
  S.dispose = () => { S.fail(); material.dispose(); };
  S.slots = slots; S.uniforms = uniforms;
  return S;
}

// Puntatore: touch e mouse con gli stessi pointer events. Non interferisce con camera e movimento: ascolta soltanto, e (se consume:true) ferma la propagazione
// solo quando il tocco parte da una superficie magica. Le onde nascono nel punto esatto (UV dal raycast) ogni `spacing` metri di movimento; tenendo premuto
// da fermo il contatto pulsa a intervalli.
export function attachMagicPointer({ domElement, camera, surfaces, spacing = .21, holdEvery = .55, consume = false, hover = false, filter = null, listenOn = domElement, enabled = () => true, onTouch = null, onTrack = null, onRelease = null, only = null }) {
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), meshes = surfaces.map((s) => s.mesh);
  const state = { down: false, id: -1, surf: null, last: null, lastT: 0, held: 0, lastUV: null, lastTime: 0 };
  const hit = (clientX, clientY) => {
    if (!enabled()) return null;
    const r = domElement.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(meshes, false)[0];
    if (!h || !h.uv) return null;
    return { surf: surfaces[meshes.indexOf(h.object)], u: h.uv.x, v: h.uv.y };
  };
  const spawn = (hh, speedK = .7) => { if (hh.surf.status === 'on') { hh.surf.touch(hh.u, hh.v, speedK); state.last = hh; state.held = 0; onTouch?.(hh, speedK); } };
  const meters = (a, b) => Math.hypot((a.u - b.u) * a.surf.size.x, (a.v - b.v) * a.surf.size.y);
  const onMove = (e) => {
    if (!state.down && !hover) return;
    if (state.down && e.pointerId !== state.id) return;
    const evs = e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e];
    for (const ev of evs) {
      const hh = hit(ev.clientX, ev.clientY);
      if (!hh || (filter && !filter(hh))) continue;
      if (state.down) onTrack?.(hh, ev);
      if (!state.last || state.last.surf !== hh.surf) { spawn(hh, .8); continue; }
      const d = meters(hh, state.last);
      if (d >= spacing) { const dt = Math.max(.008, (ev.timeStamp - state.lastTime) / 1000 || .016); spawn(hh, Math.min(1.2, .55 + d / dt * .12)); }
      state.lastTime = ev.timeStamp;
    }
  };
  const onDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target?.closest?.('button') || (only && e.target !== only)) return;
    const hh = hit(e.clientX, e.clientY);
    if (!hh || (filter && !filter(hh)) || hh.surf.status !== 'on') return;
    state.down = true; state.id = e.pointerId; state.lastTime = e.timeStamp;
    state.cap = e.target; try { state.cap.setPointerCapture(e.pointerId); } catch (_) {}
    spawn(hh, 1); onTrack?.(hh, e);
    if (consume) { e.stopImmediatePropagation(); e.preventDefault(); }
  };
  const onUp = (e) => { if (e.pointerId === state.id) { state.down = false; state.last = null; onRelease?.(); try { state.cap?.releasePointerCapture(e.pointerId); } catch (_) {} } };
  listenOn.addEventListener('pointerdown', onDown, { capture: consume });
  listenOn.addEventListener('pointermove', onMove);
  listenOn.addEventListener('pointerup', onUp); listenOn.addEventListener('pointercancel', onUp);
  return {
    hit, state,
    update(dt) { if (state.down && state.last) { state.held += dt; if (state.held >= holdEvery) spawn(state.last, .45); } },   // tenuto fermo: il contatto pulsa
    dispose() { listenOn.removeEventListener('pointerdown', onDown, { capture: consume }); listenOn.removeEventListener('pointermove', onMove); listenOn.removeEventListener('pointerup', onUp); listenOn.removeEventListener('pointercancel', onUp); },
  };
}
