// ONDE SULL'ACQUA SULLO SCHERMO: come quando si lancia un sasso in uno stagno, dal punto toccato partono anelli che deformano e illuminano cio' che c'e' dietro (stesso modello del sigillo
// della cappella, js/world/magic-surface.js: fronti d'onda analitici, irregolari, con attenuazione e interferenza; qui calcolati in un passaggio a schermo intero).
// Il gioco disegna direttamente a schermo; il passaggio in piu' (scena su texture + distorsione) scatta SOLO finche' c'e' almeno un'onda viva (come rgbshift.js), quindi il resto del tempo non costa nulla.
// Chi vuole un'onda la chiede con rippleBus.add(x, y, opzioni) (coordinate 0..1, y verso l'alto) e fa avanzare rippleBus.now. Se la scheda non puo' (nessun render target a mezza precisione), rippleBus.available
// resta false e chi chiama usa un ripiego 2D.
import * as THREE from 'three';

import { rippleBus, MAXW } from './ripple-bus.js';

export function createScreenRipples(renderer) {
  const ok = renderer.capabilities.isWebGL2 && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
  rippleBus.available = ok;
  let rt = null, quad = null, cam = null, mat = null, qs = null;
  const A = Array.from({ length: MAXW }, () => new THREE.Vector4()), B = Array.from({ length: MAXW }, () => new THREE.Vector2());
  const init = () => {
    rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2, depthBuffer: true });
    mat = new THREE.ShaderMaterial({
      uniforms: { tD: { value: rt.texture }, uA: { value: A }, uB: { value: B }, uAsp: { value: 1 }, uDist: { value: 1 }, uLight: { value: 1 } }, depthTest: false, depthWrite: false, toneMapped: true,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform sampler2D tD; uniform vec4 uA[${MAXW}]; uniform vec2 uB[${MAXW}]; uniform float uAsp, uDist, uLight; varying vec2 vUv;
        void main() {
          vec2 p = vUv, g = vec2(0.0); float h = 0.0, e = 0.0;
          for (int i = 0; i < ${MAXW}; i++) {
            vec4 w = uA[i]; if (w.w <= 0.001) continue;
            float big = uB[i].y, s = uB[i].x, a = w.z;
            // * 3.0: tutta l'onda (raggio, passo tra i cerchi, spessore) e' un terzo della misura di partenza, stessa durata e stessa forza
            vec2 d = (p - w.xy) * vec2(uAsp, 1.0) * 3.0; float r = length(d) + 1e-4; vec2 dir = d / r;
            float spd = mix(0.17, 0.36, big), wl = mix(0.042, 0.09, big), wd = mix(0.0024, 0.012, big), k = 6.2832 / wl, lf = mix(2.0, 2.6, big);
            // fronte irregolare (mai un cerchio perfetto): armoniche dell'angolo ricavate dalla direzione, senza atan
            float sn = dir.y, cs = dir.x, s3 = 3.0 * sn - 4.0 * sn * sn * sn, c2 = cs * cs - sn * sn;
            float wob = 0.55 * s3 * cos(s * 6.283 + a * 0.6) + 0.3 * c2 * sin(s * 11.0 - a * 0.35) + 0.25 * sn * sin(s * 4.0 + a * 0.9);
            float rr = r * (1.0 + 0.032 * wob) + 0.003 * wob, dd = rr - spd * a, ph = k * dd;
            float env = exp(-dd * dd / wd), life = pow(max(0.0, 1.0 - a / lf), 1.5), att = life * w.w / (1.0 + 5.0 * r);
            float cp = cos(ph), sp = sin(ph);
            h += att * cp * env; e += att * env;
            g += dir * att * (-k * sp * env - cp * env * 2.0 * dd / wd);
          }
          // spostamento: lo schermo "si piega" lungo il gradiente dell'onda (rifrazione); il canale rosso e blu un filo diversi, come nell'acqua vera
          vec2 off = g * 0.0002 * uDist / vec2(uAsp, 1.0);
          vec3 col = vec3(texture2D(tD, p + off * 1.07).r, texture2D(tD, p + off).g, texture2D(tD, p + off * 0.93).b);
          // luce: la cresta che guarda la luce (in alto a sinistra) si accende di bianco cenere, la pendenza opposta si scurisce
          vec3 n = normalize(vec3(-g * 0.0016, 1.0)); vec3 L = normalize(vec3(-0.45, 0.6, 0.66));
          float spec = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 18.0), dif = dot(n, L) - L.z;
          col *= 1.0 + dif * 1.7 * uLight;
          // la cresta stessa emette luce cenere (come sul sigillo): le onde si leggono anche sul buio
          col += vec3(0.82, 0.77, 0.68) * (spec * 0.6 + pow(max(h, 0.0), 1.4) * 0.3 + e * 0.01) * uLight;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    qs = new THREE.Scene(); quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; qs.add(quad); cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  };
  const size = new THREE.Vector2();
  return {
    // ritorna true se ha disegnato lui il fotogramma (altrimenti il chiamante disegna come sempre)
    render(scene, camera) {
      if (!ok) return false;
      rippleBus.prune(); if (!rippleBus.waves.length) return false;
      if (!rt) init();
      renderer.getDrawingBufferSize(size); if (rt.width !== size.x || rt.height !== size.y) rt.setSize(size.x, size.y);
      // age < 0: onda programmata, non ancora partita
      for (let i = 0; i < MAXW; i++) { const w = rippleBus.waves[i]; const age = w ? rippleBus.now - w.t0 : -1; if (age >= 0) { A[i].set(w.x, w.y, age, w.amp * rippleBus.strength); B[i].set(w.seed, w.big); } else A[i].set(0, 0, 0, 0); }
      mat.uniforms.uAsp.value = size.x / Math.max(1, size.y);
      renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null);
      renderer.render(qs, cam); return true;
    },
    dispose() { rt?.dispose(); mat?.dispose(); },
  };
}
