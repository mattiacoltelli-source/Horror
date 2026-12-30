// IL VELO DEI PORTALI: a filo del muro, nel vano di un arco del tunnel, una pellicola sottile come acqua in verticale. Dietro si vede l'altro mondo, piegato;
// da lontano e di sbieco (dove dal vano si vedrebbe solo il passaggio) la pellicola porta a galla un'immagine di quel mondo. Si increspa quando ti avvicini
// e si apre mentre la attraversi. Dal vano esce la luce dell'altro mondo: sul pavimento, sul muro di fronte e sulle pietre dell'arco.
// Niente luci in piu' e niente render in piu': una copia dello schermo (solo da vicino, una per fotogramma per tutti i veli) e l'immagine del mondo scattata al caricamento.
import * as THREE from 'three';
import { W } from './tunnel.js';
import { createFrameCopy } from '../ui/frame-copy.js';
import { createArchRunes } from './arch-runes.js';

const SHOT = [400, 600], NEAR = 6.5;   // immagine del mondo in pixel; entro quanti metri il velo piega quello che ha dietro
const NOISE = `
  float h2(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`;

let copy = null, stamp = -1, last = null;
const frameCopy = (renderer) => { copy ??= createFrameCopy(renderer); if (stamp !== renderer.info.render.frame || !last) { last = copy.take(); stamp = renderer.info.render.frame; } return last; };

// door: { z, w, spring }; tint: colore della luce che esce; world: quanto l'immagine del mondo resta visibile anche di fronte (0..1); arch, lining: le pietre che prendono la luce
export function createArchVeil({ renderer, scene, door, tint, world = 0, gain = 1, seed = 0, arch = null, lining = [], alphabet = 0, strength = 1 }) {
  const hw = door.w / 2, color = new THREE.Color(tint), X = W + .03;
  const group = new THREE.Group(); group.name = 'velo-portale'; group.visible = false; scene.add(group);
  const black = new THREE.DataTexture(new Uint8Array(4), 1, 1); black.needsUpdate = true;
  const U = { tD: { value: black }, tW: { value: black }, uRes: { value: new THREE.Vector2(1, 1) }, uT: { value: seed }, uTint: { value: color }, uBend: { value: 0 }, uWorld: { value: world }, uGain: { value: gain }, uSide: { value: 1 },
    uGlow: { value: strength }, uDim: { value: 1 }, uTouch: { value: new THREE.Vector3(0, 1.3, 0) }, uHole: { value: 0 }, uHw: { value: hw }, uSpr: { value: door.spring }, uSeed: { value: seed } };

  // ---- la pellicola ----
  const shape = new THREE.Shape(); shape.moveTo(-hw, 0); shape.lineTo(-hw, door.spring); shape.absarc(0, door.spring, hw, Math.PI, 0, true); shape.lineTo(hw, 0);
  const film = new THREE.Mesh(new THREE.ShapeGeometry(shape, 20), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `varying vec2 vP; varying vec3 vV; void main() { vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.); vV = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform sampler2D tD, tW; uniform vec2 uRes; uniform vec3 uTint, uTouch; uniform float uGain, uT, uBend, uWorld, uSide, uGlow, uDim, uHole, uHw, uSpr, uSeed; varying vec2 vP; varying vec3 vV;
      ${NOISE}
      float H(vec2 p) {   // la superficie: colature lente e, da vicino, cerchi dal punto in cui la si sta per toccare
        float a = vn(vec2(p.x * 3.1, p.y * 1.5 + uT * .22) + uSeed) * .62 + vn(vec2(p.x * 7.3 + uT * .13, p.y * 4.1 + uT * .41) - uSeed) * .3;
        float d = length(p - uTouch.xy); return a + uTouch.z * sin(d * 21. - uT * 5.2) * exp(-d * 1.7) * smoothstep(0., .3, d) * .3;
      }
      void main() {
        vec2 p = vP; float e = .012, h = H(p); vec2 n = vec2(H(p + vec2(e, 0.)) - h, H(p + vec2(0., e)) - h) / e;   // pendenza
        float edge = p.y > uSpr ? uHw - length(vec2(p.x, p.y - uSpr)) : uHw - abs(p.x);
        vec3 V = normalize(vV); float face = abs(V.x);
        // l'apertura: la pellicola si ritira attorno a chi passa
        float d = length((p - uTouch.xy) * vec2(1., .62)) + (h - .45) * .22, open = smoothstep(uHole - .1, uHole + .02, d), lip = uHole > .01 ? smoothstep(.16, 0., abs(d - uHole)) : 0.;
        // quello che c'e' dietro, piegato
        vec2 s = gl_FragCoord.xy / uRes, o = n / (1. + length(n) * .35) * .013 * uBend; vec3 back = vec3(texture2D(tD, s + o * 1.12).r, texture2D(tD, s + o).g, texture2D(tD, s + o * .88).b);
        // l'altro mondo a galla: resta "lontano" dietro la pellicola (parallasse), di sbieco prende il posto del passaggio
        vec2 par = vec2(V.z, V.y) / (face + .35); vec2 q = vec2(.5 + p.x * .52 + par.x * .13, .47 + (p.y - 1.25) * .36 + par.y * .06) + n * .012;
        vec3 far = texture2D(tW, clamp(q, .01, .99)).rgb; far *= uGain * (.6 + .7 * smoothstep(.25, .75, h)); far += far * far * .5;
        float k = uSide * uGlow * max(uWorld, smoothstep(.80, .30, face)) * (.72 + .28 * smoothstep(.3, .6, h)) * smoothstep(-.02, .10, edge) * smoothstep(-.02, .12, q.y) * smoothstep(1.02, .9, q.y) * smoothstep(-.02, .08, q.x) * smoothstep(1.02, .92, q.x);
        float a = max(k * .95, step(.001, uBend)) * open;
        vec3 c = mix(back, far, k * .95) * a;
        // luce propria: orlo teso contro la pietra, creste, labbro dell'apertura
        float rim = smoothstep(0., .25, p.y) * exp(-max(edge, 0.) * 17.) * (.35 + .9 * smoothstep(.3, .75, vn(vec2(p.x * 2. + p.y * 2.6, uT * .35 + uSeed))));
        float ridge = 1. - abs(vn(vec2(p.x * 4.2 + h * 1.6, p.y * 2.2 + uT * .3) + uSeed * 3.) * 2. - 1.), crest = pow(clamp(length(n) * .42, 0., 1.), 3.) * .5 + pow(ridge, 9.) * .55 * smoothstep(.35, .7, h);
        c += uTint * uGlow * (rim * .34 * open + crest * .30 * open + lip * .30 * (.4 + h));
        gl_FragColor = vec4(c * uDim, a * uDim);
      }` }));
  film.name = 'pellicola'; film.rotation.y = -Math.PI / 2; film.position.set(X, 0, door.z); film.renderOrder = 3; group.add(film);   // dopo il mondo che ha dietro
  film.onBeforeRender = () => { renderer.getDrawingBufferSize(U.uRes.value); if (U.uBend.value > .001) U.tD.value = frameCopy(renderer); };

  // ---- la luce che esce: moltiplica quello che c'e' sotto (la pietra resta pietra) e tremola come sotto l'acqua ----
  const lit = (additive) => new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    blending: THREE.CustomBlending, blendSrc: additive ? THREE.OneFactor : THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `varying vec3 vQ; void main() { vec4 w = modelMatrix * vec4(position, 1.); vQ = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform vec3 uTint; uniform float uT, uGlow, uDim, uHw, uSpr, uSeed; varying vec3 vQ; ${NOISE}
      void main() {
        float d = max(0., ${W.toFixed(2)} - vQ.x), z = vQ.z - (${door.z.toFixed(3)}), half_ = uHw * .92 + d * .30, soft = .10 + d * .30;
        float l = smoothstep(half_ + soft, half_ - soft, abs(z)) * mix(1., .34, smoothstep(0., 2.8, d));
        l *= mix(1., smoothstep(uSpr + uHw + .55, uSpr * .55, vQ.y), step(.05, vQ.y));   // sul muro di fronte: la sagoma dell'arco, sfumata in alto
        vec2 c = vec2(z * 3.2, (d + vQ.y) * 2.6); float w = vn(c + vec2(uT * .3, -uT * .21) + uSeed), y = vn(c * 1.9 - vec2(uT * .24, uT * .33)); w = 1. - abs(w + y - 1.) * 2.;
        l *= .55 + .75 * pow(clamp(w, 0., 1.), 3.);
        gl_FragColor = vec4(uTint * l * uGlow * uDim * ${additive ? '.045' : '1.25'}, 0.);
      }` });
  const floor = new THREE.PlaneGeometry(2 * W, 4.4); floor.rotateX(-Math.PI / 2); floor.translate(0, .014, door.z);
  const wall = new THREE.PlaneGeometry(4.4, 2.3); wall.rotateY(Math.PI / 2); wall.translate(-W + .036, 1.16, door.z);
  const alive = [film], times = lit(false), plus = lit(true);
  for (const g of [floor, wall]) for (const m of [times, plus]) { const o = new THREE.Mesh(g, m); o.name = 'luce-portale'; o.renderOrder = 1; group.add(o); alive.push(o); }

  const runes = createArchRunes({ door, alphabet, uniforms: { uT: U.uT, uTint: { value: new THREE.Color().setHex(tint, THREE.LinearSRGBColorSpace) }, uDim: { value: 1 } } }); group.add(runes.mesh);

  // ---- le pietre dell'arco: accese da dentro, poco sulla faccia e di piu' nell'intradosso ----
  const stones = [];
  arch?.traverse((o) => { if (!o.isMesh) return; const m = o.material; stones.push([m, o.name.startsWith('intradosso') ? .6 : .32]);
    m.onBeforeCompile = (s) => {   // solo attorno al vano: gli orli di fuori restano al buio
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vArch;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvArch = position.zy;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vArch;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec2 q = vArch - vec2(${door.z.toFixed(3)}, 0.); float r = q.y > ${door.spring.toFixed(3)} ? length(q - vec2(0., ${door.spring.toFixed(3)})) : abs(q.x); totalEmissiveRadiance *= exp(-max(0., r - ${(hw + .015).toFixed(3)}) * 13.); }`);
    }; m.customProgramCacheKey = () => 'arco-acceso-' + door.z; });
  for (const m of [].concat(lining)) stones.push([m, .2]);
  const wear = () => { for (const [m] of stones) if (m.emissiveMap !== m.map) { m.emissiveMap = m.map; m.needsUpdate = true; } };
  wear(); arch?.ready?.then(wear);

  let level = 1, inside = false;
  return {
    group, film,
    // draw(w, h): disegna l'altro mondo nell'angolo dello schermo, w x h pixel; da chiamare durante il caricamento
    shoot(draw) {
      const pr = renderer.getPixelRatio(), size = renderer.getDrawingBufferSize(new THREE.Vector2()), w = Math.min(SHOT[0], size.x), h = Math.min(SHOT[1], size.y), vp = renderer.getViewport(new THREE.Vector4());
      const t = new THREE.FramebufferTexture(w, h); t.minFilter = t.magFilter = THREE.LinearFilter;
      renderer.setScissorTest(false); renderer.setViewport(0, 0, w / pr, h / pr); draw(w / h); renderer.copyFramebufferToTexture(t); renderer.setViewport(vp); U.tW.value = t;
    },
    tick(dt) { U.uT.value += dt; },   // visto da un altro mondo, attraverso l'arco
    // a ogni fotogramma del tunnel. on: il portale esiste ancora; eye: la camera; body: dov'e' chi gioca (di la' da un mondo a parte, null)
    update(dt, on, eye, body) {
      level += ((on ? 1 : 0) - level) * Math.min(1, dt * 4); if (level < .01) level = 0;
      const dx = eye.x - X, dz = eye.z - door.z, dist = Math.hypot(dx, dz); group.visible = dist < 17;
      for (const [m, k] of stones) m.emissive.copy(color).multiplyScalar(k * strength * level * (.9 + .1 * Math.sin(U.uT.value * 1.7)));
      runes.mesh.material.uniforms.uDim.value = level; for (const o of alive) o.visible = level > 0;   // a portale spento restano solo i solchi
      if (!group.visible) return;
      U.uT.value += dt; U.uDim.value = level * Math.min(1, (17 - dist) / 5); U.uSide.value = eye.x < X ? Math.min(1, -dx / .5) : 0;
      U.uWorld.value = world * Math.max(0, Math.min(1, (dist - .9) / 1.3));   // a un passo dall'arco resta solo quello che c'e' davvero
      U.uBend.value = Math.max(0, Math.min(1, (NEAR - dist) / 1.5));
      const b = body ?? { x: 9, y: 0, z: 1e3 }, off = Math.abs(b.x - X), side = Math.abs(b.z - door.z), reach = Math.max(0, 1 - Math.hypot(off, Math.max(0, side - hw)) / 2.6), T = U.uTouch.value;
      T.x = Math.max(-hw, Math.min(hw, b.z - door.z)); T.y = 1.35; T.z += (reach * reach - T.z) * Math.min(1, dt * 5);
      U.uHole.value = side < hw ? 1.75 * Math.max(0, Math.min(1, (.85 - off) / .6)) ** 1.5 : 0;
      // le rune: da cinque metri, tutte accese quando ci si ferma davanti; si spengono piu' piano di come si accendono
      const want = Math.max(0, Math.min(1.15, (5 - Math.hypot(b.x - X, b.z - door.z)) / 2.4)), r = runes.lit; r.value += (want - r.value) * Math.min(1, dt * (want > r.value ? 2.6 : .9));
      const now = b.x > X; if (now !== inside) { inside = now; if (side < hw) T.z = 1.6; }   // attraversato: un'onda piu' forte
    },
  };
}
