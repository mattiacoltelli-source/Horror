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
  return drain;
}

// ---- Mostro del tunnel: occhi con fratture rosse (texture illustrata, trasparenza dal rosso). Pulsano lentamente, le crepe cambiano intensita',
// alcune ramificazioni compaiono e spariscono, e piu' il mostro si avvicina piu' le fratture diventano incandescenti. Se la texture non carica restano gli occhi di fuoco procedurali.
const CRACK_VERT = `uniform vec3 uCenter; uniform float uOp; varying vec2 vUv; varying float vAlpha;
  void main() {
    vec4 mv = viewMatrix * vec4(uCenter, 1.0); float depth = -mv.z;
    float sep = .1 + depth * .007, W = sep * 5.04, H = W * .6;                 // distanza tra i centri degli occhi = 2 * sep (nell'immagine sono 0.397 della larghezza)
    mv.xy += position.xy * vec2(W, H) + vec2(0.0, .125 * H);                      // gli occhi stanno un po' sotto il centro dell'immagine
    gl_Position = projectionMatrix * mv;
    vUv = uv; vAlpha = min(1.0, uOp * 1.45) * smoothstep(.5, 1.4, depth) * mix(1.0, exp(-pow(.04 * depth, 2.0)), .55);
  }`;
const CRACK_FRAG = `uniform sampler2D uTex, uNoise; uniform float uTime, uRage; varying vec2 vUv; varying float vAlpha;
  const vec2 EL = vec2(.31, .375), ER = vec2(.68, .38);
  void main() {
    float t = uTime;
    vec2 n = texture2D(uNoise, vUv * vec2(3.2, 2.0) + vec2(t * .03, -t * .05)).gb - .5;
    vec4 tx = texture2D(uTex, vUv + n * .005 * (1.0 + uRage));                       // ondeggio di calore appena percettibile
    float a = tx.a; if (a < .01) discard;
    vec3 c = tx.rgb;
    float heat = smoothstep(.28, .62, c.g);                                           // crepe e vene luminose; il corpo arancio resta piu' scuro (niente bagliore eccessivo)
    vec2 pl = (vUv - EL) * vec2(1.67, 1.0), pr = (vUv - ER) * vec2(1.67, 1.0);
    float cs = .883, sn = .469;
    vec2 ql = vec2(dot(pl, vec2(cs, -sn)), dot(pl, vec2(sn, cs))), qr = vec2(dot(pr, vec2(cs, sn)), dot(pr, vec2(-sn, cs)));
    float eyeM = 1.0 - smoothstep(.55, 1.0, min(length(ql / vec2(.16, .078)), length(qr / vec2(.16, .078))));
    float pulse = .5 + .5 * sin(t * .95 + eyeM * 0.0), pulse2 = .5 + .5 * sin(t * .95 + 1.3);
    float eyeGain = mix(.85, 1.25, mix(pulse, pulse2, step(.5, vUv.x))) * (1.0 + .3 * uRage);   // pulsazione lenta, i due occhi sfasati
    float fl = texture2D(uNoise, vUv * vec2(3.0, 2.2) + vec2(t * .05, t * .035)).r;
    float crackGain = .32 + .95 * smoothstep(.22, .78, fl + .38 * uRage);               // intensita' variabile
    float dE = min(length(pl), length(pr));
    float grow = .2 + .42 * (.5 + .5 * sin(t * .23 + fl * 6.0)) + .5 * uRage;          // ramificazioni che compaiono e scompaiono, piu' lunghe con la rabbia
    float vis = 1.0 - smoothstep(grow - .08, grow + .1, dE + (fl - .5) * .28);
    float gain = mix(crackGain * vis, eyeGain, eyeM);
    vec3 col = c * mix(.55, 1.2, heat);
    col = mix(col, vec3(1.0, .62, .3) * (.55 + heat), uRage * heat * .7) + vec3(.3, .15, .04) * uRage * heat;   // incandescenza progressiva
    col += vec3(.22, .1, .08) * eyeM * eyeGain * .4;
    float veil = texture2D(uNoise, vUv * vec2(2.1, 1.5) + vec2(-t * .04, t * .03)).r;
    a *= .7 + .45 * smoothstep(.2, .8, veil);                                          // fumo che passa davanti: gli occhi stanno dentro la sua densita'
    vec3 emit = min(col * a * gain * vAlpha * .9, vec3(1.05));
    gl_FragColor = vec4(emit, a * .22 * vAlpha);
  }`;

export function upgradeTunnelCracks(drain) {
  const fire = drain?.fireEyes, sprite = drain?.group?.getObjectByName('occhi-nel-fumo');
  if (!fire || !sprite || drain.crackEyes) return drain;
  const plane = new THREE.PlaneGeometry(1, 1);
  const u = { uTex: { value: null }, uNoise: fire.material.uniforms.uNoise, uTime: { value: 0 }, uRage: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uOp: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, depthTest: true, fog: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: CRACK_VERT, fragmentShader: CRACK_FRAG });
  const mesh = new THREE.Mesh(plane, mat); mesh.name = 'occhi-fratture-tunnel'; mesh.frustumCulled = false; mesh.renderOrder = -1; mesh.visible = false;
  let rage = 0, last = performance.now();
  mesh.onBeforeRender = (renderer, scene, camera) => {
    const now = performance.now(), dt = Math.min(.1, (now - last) / 1000); last = now;
    sprite.getWorldPosition(u.uCenter.value); u.uOp.value = sprite.material.opacity; u.uTime.value = now / 1000;
    const d = camera.position.distanceTo(u.uCenter.value), k = Math.max(0, Math.min(1, (10 - d) / 7.5)), target = mesh.userData.forceRage ?? k * k * (3 - 2 * k);
    rage += (target - rage) * Math.min(1, dt * 1.6); u.uRage.value = rage;   // si accende piano quando si avvicina
  };
  mesh.userData.u = u;
  new THREE.TextureLoader().load(new URL('./portal-cracks.webp', import.meta.url).href, (t) => {
    t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    u.uTex.value = t; mesh.visible = true; fire.visible = false; drain.group.add(mesh); drain.crackEyes = mesh;
  }, undefined, () => {});
  return drain;
}
