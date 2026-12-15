// Occhi di fuoco della versione Alice: fragment shader condiviso dalla sala del portale e dal mostro del tunnel.
// Forma a mandorla con angolo interno basso (sguardo arrabbiato), fuoco che scorre dentro, fiammelle minime sul bordo superiore, piccole scariche violacee.
import * as THREE from 'three';
import { getNoiseTexture } from './drain-presence-flow.js';

export const EYE_FRAG = `uniform sampler2D uNoise; uniform float uTime; uniform vec4 uPortal; uniform vec2 uAx;
      varying vec2 vUv; varying float vAlpha, vSeed, vBehind, vSide; varying vec3 vWorld;
      float hsh(float x) { return fract(sin(x * 12.9898 + 78.233) * 43758.5453); }
      void main() {
        float tk = uTime;
        vec2 p = (vUv - .5) * 3.2;                                                                     // il quad e' 1.6x l'occhio: il margine ospita fiamme e scintille
        vec2 q = p; q.y -= q.x * .5 * vSide; q.y = q.y > 0.0 ? q.y * 1.5 : q.y * .9;                   // angolo interno piu' basso: sguardo arrabbiato
        float edge = 1.0 - smoothstep(.62, .98, length(vUv - .5) * 2.0);
        vec2 nw = texture2D(uNoise, vec2(p.x * .25 + vSeed * 5.0, p.y * .25 - tk * .5)).gb - .5;
        vec2 qw = q + nw * .075;                                                                         // il bordo dell'occhio freme come fuoco
        float flick = 1.0 + .16 * sin(tk * 3.1 + vSeed * 29.0) + .1 * sin(tk * 7.3 + vSeed * 13.0) + .22 * (texture2D(uNoise, vec2(vSeed * 3.0, tk * .4)).r - .5);
        float lid = min(abs(qw.x), 1.0), hh = (1.0 - pow(lid, 1.5)) * .5 + .004;
        float mand = (1.0 - smoothstep(hh * .55, hh, abs(qw.y))) * (1.0 - smoothstep(.86, 1.0, lid));   // sagoma a mandorla, bordo netto
        float inner = .72 + .55 * texture2D(uNoise, vec2(p.x * .45 + tk * .12, p.y * .8 - tk * .35 + vSeed * 4.0)).r;   // il fuoco scorre dentro l'occhio
        float cx = qw.x + .22 * vSide, ir = exp(-(cx * cx * 3.6 + pow(qw.y / .3, 2.0) * 1.3)), pup = exp(-(cx * cx * 26.0 + pow(qw.y / .24, 2.0) * 2.2));   // nucleo caldo verso il naso
        float veil = texture2D(uNoise, vec2(vSeed * 7.0 + tk * .05, .3 + tk * .031)).r;
        float a = vAlpha * smoothstep(.12, .45, veil + .22);
        if (vBehind > .002) { vec3 rd = vWorld - cameraPosition; float t = (uPortal.z - cameraPosition.z) / min(rd.z, -.001); vec2 hp = (cameraPosition + rd * t).xy - uPortal.xy; a *= mix(1.0, 1.0 - smoothstep(.76, .96, length(hp / max(uAx, vec2(.02)))), vBehind); }
        float brow = exp(-pow((q.y - .5 + .15 * abs(q.x)) / .17, 2.0)) * (1.0 - smoothstep(.55, .95, abs(q.x)));   // sopracciglio scuro accigliato
        float sock = (exp(-(q.x * q.x * .8 + q.y * q.y * 1.7)) * .6 + brow * .55) * a * (1.0 - smoothstep(.5, .98, length(q)));                       // orbita scura attorno all'occhio
        // fiammelle minuscole che salgono dal bordo superiore
        float fy = max(qw.y - hh, 0.0) / 1.5, n1 = texture2D(uNoise, vec2(p.x * .55 + vSeed * 9.0, p.y * .3 - tk * .8)).r;
        float H = (.12 + .34 * n1) * (1.0 - smoothstep(.5, 1.15, abs(qw.x)));
        float fl = smoothstep(H, 0.0, fy) * step(hh, qw.y) * smoothstep(.0, .05, fy) * smoothstep(.42, .7, n1 + .4 * (1.0 - fy / max(H, .01)));   // solo fuori dall'occhio, sul bordo superiore
        vec3 flame = mix(vec3(1.0, .3, .05), vec3(.7, .04, .02), clamp(fy / max(H, .01), 0.0, 1.0)) * fl * .85;
        // piccole scariche elettriche demoniache dagli angoli: a raffiche brevi, violacee
        float ox = p.x * vSide, tick = floor(tk * 12.0 + vSeed * 40.0), h1 = hsh(tick + vSeed * 9.0), h2 = hsh(tick * 1.7 + 3.0 + vSeed * 5.0);
        float g1 = step(.8, h1), g2 = step(.86, h2);
        float u1 = clamp((ox - .88) / .62, 0.0, 1.0);
        float y1 = .44 + u1 * (.16 + .5 * (h1 - .9)) + ((texture2D(uNoise, vec2(u1 * 6.0 + tick * .37, vSeed * 3.0)).r - .5) * .55 + (abs(fract(u1 * 5.0 + h1 * 3.0) - .5) - .25) * .5) * .3 * u1;
        float d1 = abs(p.y - y1), m1 = g1 * step(.88, ox) * (1.0 - smoothstep(.72, 1.0, u1));
        float v2 = clamp((p.y - .46) / .62, 0.0, 1.0);
        float x2 = .3 + .35 * (h2 - .5) * v2 + ((texture2D(uNoise, vec2(v2 * 6.0 + tick * .29, vSeed * 6.0)).r - .5) * .5 + (abs(fract(v2 * 4.0 + h2 * 3.0) - .5) - .25) * .5) * .26 * v2;
        float d2 = abs(ox - x2), m2 = g2 * step(.46, p.y) * (1.0 - smoothstep(.7, 1.0, v2));
        vec3 arcs = vec3(.9, .72, 1.0) * (exp(-d1 * d1 * 1800.0) * m1 + exp(-d2 * d2 * 1800.0) * m2) * 1.5 + vec3(.5, .1, .5) * (exp(-d1 * d1 * 140.0) * m1 + exp(-d2 * d2 * 140.0) * m2) * .5;
        vec3 emit = (vec3(.42, .015, .02) * mand * .6 + vec3(1.0, .06, .03) * ir * mand * 1.35 * flick * inner + vec3(1.0, .82, .6) * pup * mand * 1.25 + vec3(.55, .012, .02) * exp(-(q.x * q.x * .9 + q.y * q.y * 1.3)) * .34 * flick * (1.0 - smoothstep(.5, 1.0, length(q))) + flame + arcs) * a * edge;
        if (a * edge < .004) discard;
        gl_FragColor = vec4(emit, sock * edge);
      }`;

// Mostro del tunnel: sostituisce lo sprite degli occhi con la stessa coppia di occhi di fuoco, nella stessa posizione e con la stessa opacita'.
export function upgradeTunnelEyes(drain) {
  const sprite = drain?.group?.getObjectByName('occhi-nel-fumo');
  if (!sprite || drain.fireEyes) return drain;
  const plane = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
  g.index = plane.index; g.setAttribute('position', plane.attributes.position); g.setAttribute('uv', plane.attributes.uv);
  g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array([-1, .31, 0, 0, 1, .31, 0, 0]), 4)); g.instanceCount = 2;
  const u = { uNoise: { value: getNoiseTexture() }, uTime: { value: 0 }, uPortal: { value: new THREE.Vector4(0, 0, -1e4, 1) }, uAx: { value: new THREE.Vector2(1, 1) }, uCenter: { value: new THREE.Vector3() }, uOp: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, depthTest: true, fog: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 aB; uniform vec3 uCenter; uniform float uOp;
      varying vec2 vUv; varying float vAlpha, vSeed, vBehind, vSide; varying vec3 vWorld;
      void main() {
        vec4 mv = viewMatrix * vec4(uCenter, 1.0); float depth = -mv.z;
        float sep = .06 + .004 * aB.y + depth * .0042, wd = (.12 + depth * .0095) * (.9 + .2 * aB.y);
        mv.x += aB.x * sep * (1.0 + depth * .02);
        mv.xy += position.xy * vec2(wd * 1.05, wd * .95) * 1.6;
        gl_Position = projectionMatrix * mv;
        vUv = uv; vSeed = aB.y; vSide = aB.x; vBehind = 0.0; vWorld = uCenter;
        vAlpha = min(1.0, uOp * 1.5) * smoothstep(.5, 1.4, depth) * mix(1.0, exp(-pow(.04 * depth, 2.0)), .55);
      }`,
    fragmentShader: EYE_FRAG });
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'occhi-di-fuoco-tunnel'; mesh.frustumCulled = false; mesh.renderOrder = -1;
  mesh.onBeforeRender = () => { sprite.getWorldPosition(u.uCenter.value); u.uOp.value = sprite.material.opacity; u.uTime.value = performance.now() / 1000; };
  sprite.visible = false; drain.group.add(mesh); drain.fireEyes = mesh;
  upgradeTunnelCracks(drain);
  upgradeTunnelSmoke(drain);
  return drain;
}

// ---- Mostro del tunnel: occhi di Gemini (texture) + fratture ricostruite a parte. Le fratture sono un campo di distanza (poche crepe sottili, spezzate e ramificate):
// la linea si disegna nello shader con spessore che cala verso la punta e non si impasta mai in macchie, da vicino come da lontano.
// Impulsi di energia percorrono le crepe partendo dagli occhi; piu' il mostro e' vicino, piu' le crepe sono lunghe, numerose e incandescenti (sempre meno luminose degli occhi).
// Se le texture non caricano restano gli occhi di fuoco procedurali.
export const CRACK_VERT = `uniform vec3 uCenter; uniform float uOp; varying vec2 vUv; varying float vAlpha; varying float vTw;
  void main() {
    vec4 mv = viewMatrix * vec4(uCenter, 1.0); float depth = -mv.z;
    float sep = .1 + depth * .007, W = sep * 8.4, H = W * .599; vTw = W / 768.0;   // metri per texel                     // canvas 768x460: gli occhi (stessa grandezza di prima) occupano .238 della larghezza
    mv.xy += position.xy * vec2(W, H) + vec2(0.0, .074 * H);                      // gli occhi stanno un po' sotto il centro dell'immagine
    gl_Position = projectionMatrix * mv;
    vUv = uv; vAlpha = min(1.0, uOp * 1.45) * smoothstep(.5, 1.4, depth) * mix(1.0, exp(-pow(.04 * depth, 2.0)), .55);
  }`;
export const CRACK_FRAG = `uniform sampler2D uEye, uCrk, uNoise; uniform float uTime, uRage, uDis, uMid; varying vec2 vUv; varying float vAlpha; varying float vTw;
  float hsh(float x) { return fract(sin(x * 12.9898 + 78.233) * 43758.5453); }
  vec3 ember(float i) { return mix(vec3(.93, .34, .08), vec3(1.0, .42, .1), smoothstep(.1, .6, i)); }   // unica tavolozza di occhi, fratture, vene del corpo e braci del fumo (smoke-look.js)
  void main() {
    float t = uTime;
    // proporzioni: occhi -12% e distanza tra gli occhi -13% (riposizionamento di ciascun occhio attorno al proprio centro); fratture -13% (scala attorno al centro del volto, spessore invariato)
    float D = uDis;   // spegnimento 0..1: occhi e crepe semplicemente si spengono
    vec2 tp = vUv * vec2(768.0, 460.0); float midX = 381.5, left = step(tp.x, midX);
    vec2 cO = vec2(mix(473.0, 290.0, left), mix(197.0, 196.0, left)), cN = vec2(midX + mix(79.6, -79.6, left), cO.y);
    vec2 dv = tp - cN; vec4 e = texture2D(uEye, (cO + dv / .836) / vec2(768.0, 460.0));
    e.rgb = ember(e.r * 1.4) * e.r;   // occhio nella stessa tavolozza (prima: rosa/giallo)
    vec3 k = texture2D(uCrk, (cO + dv / .8265) / vec2(768.0, 460.0)).rgb;
    float d = k.r * 16.0 * .8265, s = k.g, id = k.b;                                           // distanza (texel) dalla crepa piu' vicina, posizione lungo la crepa (0 = occhio), id della crepa
    float tpp = max(fwidth(vUv.x) * 768.0, 1e-3);                                      // texel per pixel: da lontano la linea resta di ~1 pixel e non diventa una macchia
    float hwB = .00205 * (1.0 - .45 * s) / vTw;                                       // stessa larghezza in metri dei capillari del corpo (smoke-look.js)
    float hw = max(hwB, .36 * tpp), aa = max(.2, .3 * tpp);                        // da lontano resta ~1.5 px: riconoscibile sullo schermo di uno smartphone, mai una macchia
    float cover = 1.0 - smoothstep(hw - aa, hw + aa, d);
    float thin = clamp(hwB / hw, .62, 1.0);
    // intensita' irregolare lungo ogni crepa
    float ph = id * 37.0, ns = texture2D(uNoise, vec2(id * 5.0 + s * .6, t * .08)).r;
    float rip = sin(s * 24.0 - t * (2.4 + id * 3.3) + ph) * sin(s * 9.0 - t * (1.1 + id * 1.9) + ph * 2.1);   // piccole pulsazioni asincrone lungo ogni ramo
    float irr = .6 + .22 * sin(t * (1.3 + id * 1.7) + ph + s * 6.0) + .13 * sin(t * (3.1 + id * 2.3) + ph * 1.7 - s * 9.0) + .25 * (ns - .5) + .2 * rip;
    // quali crepe e quanto lunghe: con la rabbia aumentano e si allungano; ogni tanto una si ritira o ricresce
    float h = fract(id * 7.31 + .17), reach = .62 + .38 * uRage + .12 * sin(t * .21 + ph);
    float vis = smoothstep(0.0, .1, .52 + .5 * uRage - h) * (1.0 - smoothstep(reach - .08, reach, s));
    vis *= 1.0 - smoothstep(.0, .6, D);
    // impulsi di energia: partono dall'occhio e corrono lungo la crepa (e nei suoi rami)
    float sp = .32 + .4 * fract(id * 3.7) + .35 * uRage, cyc = t * sp + id * 9.0, fr = fract(cyc);
    float gate = step(.66 - .34 * uRage, hsh(floor(cyc) * 1.7 + id * 13.0));
    float pulse = exp(-pow((s - fr * 1.45) / (.05 + .035 * s), 2.0)) * gate;
    float hwH = max(hw * .8, .55 * tpp), glow = exp(-pow(d / (hwH * 2.6 + .45), 2.0)) * .1;   // alone minimo, invariato
    float ci = cover * thin * irr * (.6 + .4 * (1.0 - s)) * (1.0 + 1.5 * pulse) * (.64 + .22 * uRage);   // fratture piu' tenui (come i capillari del corpo)
    vec3 hot = ember(ci);   // stesso colore ovunque: niente punte giallo-bianche
    vec3 crack = (hot * ci + vec3(.8, .06, .02) * glow * irr * 1.4) * vis;
    float veil = texture2D(uNoise, vec2(vUv.x * 2.1 - t * .04, vUv.y * 1.5 + t * .03)).r;
    float smoke = .72 + .4 * smoothstep(.2, .8, veil);                                 // il fumo che passa velato le attenuta appena
    float pa = .5 + .5 * sin(t * .95), pb = .5 + .5 * sin(t * .95 + 1.3), pe = mix(pa, pb, step(.5, vUv.x));
    float eyeGain = mix(.66, .71, pe) * (.985 + .015 * sin(t * 2.3 + vUv.x * 9.0)) * (1.0 + .05 * uRage);   // pulsazione appena percettibile: niente picchi da fanale   // il picco non satura piu': pulsa tra un respiro basso e uno medio, mai abbagliante   // pulsazione lenta e irregolare, i due occhi sfasati
    float eyeEnv = 1.0 - smoothstep(.05, .5, D);                                          // si spengono e basta
    vec3 emit = min(crack, vec3(1.0)) * smoke * mix(1.0, uMid, .7) * (1.0 - e.a) + e.rgb * e.a * eyeGain * eyeEnv * .8 * uMid * 1.5 * (.9 + .15 * smoke);   // occhi -20% di luminosita'
    float alpha = e.a * .35 * eyeEnv * .8 * uMid;
    if (max(max(emit.r, emit.g), alpha) < .004) discard;
    gl_FragColor = vec4(emit * vAlpha, alpha * vAlpha);
  }`;

// Variante per le creature della sala: stessa grafica del mostro del tunnel (occhi a texture + fratture), con brace, ritmo, rabbia, intensita' e dissolvenza per creatura (varying)
// e il clip sul disco del portale. Si deriva da CRACK_FRAG: un solo shader da mantenere.
export function hallCrackFrag() {
  const swap = (src, a, b) => { if (!src.includes(a)) throw new Error('crack patch: ' + a.slice(0, 48)); return src.replace(a, b); };
  let f = CRACK_FRAG;
  f = swap(f, 'uniform sampler2D uEye, uCrk, uNoise; uniform float uTime, uRage, uDis, uMid; varying vec2 vUv; varying float vAlpha; varying float vTw;',
    'uniform sampler2D uEye, uCrk, uNoise; uniform float uTime; uniform vec4 uPortal; uniform vec2 uAx; varying vec2 vUv, vTm; varying float vAlpha, vTw, vRage, vDis, vMid, vBehind; varying vec3 vWorld, vEm0, vEm1;');
  f = swap(f, 'vec3 ember(float i) { return mix(vec3(.93, .34, .08), vec3(1.0, .42, .1), smoothstep(.1, .6, i)); }', 'vec3 ember(float i) { return mix(vEm0, vEm1, smoothstep(.1, .6, i)); }');
  f = swap(f, 'float t = uTime;', 'float t = vTm.y + uTime * vTm.x;');
  f = f.split('uRage').join('vRage').split('uDis').join('vDis').split('uMid').join('vMid');
  f = swap(f, 'gl_FragColor = vec4(emit * vAlpha, alpha * vAlpha);',
    `float ck = 1.0;
    if (vBehind > .002) {   // dentro il portale si vede solo attraverso il disco
      vec3 rd = vWorld - cameraPosition; float tp = (uPortal.z - cameraPosition.z) / min(rd.z, -.001);
      ck = mix(1.0, 1.0 - smoothstep(.76, .96, length(((cameraPosition + rd * tp).xy - uPortal.xy) / max(uAx, vec2(.02)))), vBehind);
    }
    gl_FragColor = vec4(emit * vAlpha * ck, alpha * vAlpha * ck);`);
  return f;
}

// Occhi e fratture (texture): condivise tra il mostro del tunnel e le creature della sala, caricate una volta sola.
let eyeTexP = null;
export function loadEyeTextures() {
  const load = (f, setup) => new Promise((res, rej) => new THREE.TextureLoader().load(new URL(f, import.meta.url).href, (t) => { t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; setup(t); res(t); }, undefined, rej));
  return eyeTexP ??= Promise.all([
    load('./portal-eye.webp', (t) => { t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; }),
    load('./portal-fractures.webp', (t) => { t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; }),   // campo di distanza: niente mipmap
  ]).catch((e) => { eyeTexP = null; throw e; });
}

export function upgradeTunnelCracks(drain) {
  const fire = drain?.fireEyes, sprite = drain?.group?.getObjectByName('occhi-nel-fumo');
  if (!fire || !sprite || drain.crackEyes) return drain;
  const plane = new THREE.PlaneGeometry(1, 1);
  const u = { uEye: { value: null }, uCrk: { value: null }, uNoise: fire.material.uniforms.uNoise, uTime: { value: 0 }, uRage: { value: 0 }, uDis: { value: 0 }, uMid: { value: .63 }, uCenter: { value: new THREE.Vector3() }, uOp: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, depthTest: true, fog: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: CRACK_VERT, fragmentShader: CRACK_FRAG });
  const mesh = new THREE.Mesh(plane, mat); mesh.name = 'occhi-fratture-tunnel'; mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.visible = false;   // dopo il fumo: gli occhi non finiscono mai sepolti dietro le volute; la luminosita' e' una via di mezzo (uMid)
  let rage = 0, last = performance.now(), hold = 0;
  mesh.onBeforeRender = (renderer, scene, camera) => {
    const now = performance.now(), dt = Math.min(.1, (now - last) / 1000); last = now;
    sprite.getWorldPosition(u.uCenter.value); u.uTime.value = now / 1000;
    // spegnimento: la dissolvenza dello sprite originale viene compensata, l'inviluppo lo gestisce lo shader (uDis) con un'animazione propria
    const dis = Math.max(0, Math.min(1, drain.dissolved || 0));
    const t0 = Math.max(0, Math.min(1, (dis - .18) / .77)), f = 1 - t0 * t0 * (3 - 2 * t0);
    if (dis < .02) hold = sprite.material.opacity; u.uDis.value = dis;
    u.uOp.value = dis < .02 ? sprite.material.opacity : (f > .15 ? Math.min(hold * 1.2, sprite.material.opacity / f) : hold);
    const d = camera.position.distanceTo(u.uCenter.value), k = Math.max(0, Math.min(1, (10 - d) / 7.5)), target = mesh.userData.forceRage ?? k * k * (3 - 2 * k);
    rage += (target - rage) * Math.min(1, dt * 1.6); u.uRage.value = rage;   // si accende piano quando si avvicina
  };
  mesh.userData.u = u;
  loadEyeTextures().then(([eye, crk]) => { u.uEye.value = eye; u.uCrk.value = crk; mesh.visible = true; fire.visible = false; drain.group.add(mesh); drain.crackEyes = mesh; }).catch(() => {});
  return drain;
}

// Dissolvenza del fumo del mostro del tunnel (solo Alice): la testa si consuma per prima, il fronte di erosione si accende di brace e scende verso i piedi,
// e quello che resta si stacca in ceneri che il vento solleva e disperde in volute. L'apparizione resta quella originale.
export function upgradeTunnelSmoke(drain) {
  const cloud = drain?.group?.getObjectByName('fumo-istanzato'), m = cloud?.material;
  if (!m || drain.smokeVanish) return drain;
  const swap = (src, a, b, all) => { if (!src.includes(a)) throw new Error('smoke patch: ' + a.slice(0, 40)); return all ? src.split(a).join(b) : src.replace(a, b); };
  try {
    let vs = m.vertexShader, fs = m.fragmentShader;
    vs = swap(vs, `float delay = clamp(.035 + phase * .022 - h * .075 - clamp(abs(aTarget.x) / .6, 0.0, 1.0) * .025, 0.0, .17);
        float spread = smoothstep(0.0, 1.0, clamp((uDissolve - delay) / (1.0 - delay), 0.0, 1.0));
        float fade = pow(1.0 - spread, 1.55);`,
    `float nz = fract(phase * 5.37 + aB.w * .311);
        float delay = clamp((1.0 - h) * .34 + nz * .14 + clamp(abs(aTarget.x) / .6, 0.0, 1.0) * .04, 0.0, .54);
        float lt = clamp((uDissolve - delay) / .43, 0.0, 1.0);
        float spread = lt * lt * (3.0 - 2.0 * lt);
        float fade = pow(1.0 - spread, 1.9);
        float emb = smoothstep(0.0, .2, lt) * (1.0 - smoothstep(.2, .6, lt));`);
    vs = swap(vs, 'varying vec2 vUv; varying float vAlpha, vErode, vSeed, vTint;', 'varying vec2 vUv; varying float vAlpha, vErode, vSeed, vTint, vEmb;');
    vs = swap(vs, '        // contenimento: dentro il corridoio e sotto il soffitto',
    `        // ceneri: il fumo sciolto sale, scivola di lato e si avvolge in volute sempre piu' larghe
        p += vec3(.5 * sin(phase * 3.1) + .25, 1.0 + .6 * nz, -.55) * spread * (.45 + .95 * nz) + turb(p * 1.6 + vec3(phase), uTime * 1.7) * (spread * (1.0 - spread) * 3.0);
        // contenimento: dentro il corridoio e sotto il soffitto`);
    vs = swap(vs, 'vUv = uv; vAlpha = alpha;', 'vUv = uv; vEmb = emb; vAlpha = alpha;');
    fs = swap(fs, 'varying vec2 vUv; varying float vAlpha, vErode, vSeed, vTint;', 'varying vec2 vUv; varying float vAlpha, vErode, vSeed, vTint, vEmb;');
    fs = swap(fs, 'gl_FragColor = vec4(uColor * vTint * mix(.5, 1.18, c), a * vAlpha);',
    `vec3 col = uColor * vTint * mix(.5, 1.18, c);
        float rim = clamp(4.0 * a * (1.0 - a), 0.0, 1.0), burn = vEmb * rim * rim * smoothstep(.52, .74, n.b + .15 * c);   // brace solo sul bordo sottile che si sta consumando
        col = mix(col, vec3(.7, .05, .006) * (.9 + 1.8 * burn), clamp(burn * 2.6, 0.0, 1.0));
        a = mix(a, 1.0, burn * .55);
        gl_FragColor = vec4(col, a * vAlpha);`);
    m.vertexShader = vs; m.fragmentShader = fs; m.needsUpdate = true; drain.smokeVanish = true;
  } catch (e) { console.warn(e.message); }
  import('./smoke-look.js').then((k) => k.upgradeTunnelSmokeLook(drain)).catch((e) => console.warn('Smoke look unavailable; keeping the current smoke', e));
  return drain;
}
