// IL FILTRO DELL'ECLISSE (duello a tempo fermo): i colori muoiono e resta solo il rosso; ogni taglio col dito spezza l'immagine, e le due parti restano sfalsate.
// Come blade-cut.js: il disegno della scena, una copia e un piano, solo mentre il duello e' in corso. Senza WebGL2 il duello va avanti senza filtro.
import * as THREE from 'three';
import { createFrameCopy, UNTONE } from './frame-copy.js';

// quello che il duello regola: mono 0..1, dark (bordi spenti), flash, out (tutto al nero), e i tre tagli (centro in uv, angolo, mezza lunghezza in altezze di schermo, forza)
export const eclisse = {
  active: false, mono: 0, dark: 0, flash: 0, out: 0,
  cuts: [0, 1, 2].map(() => ({ x: .5, y: .5, a: 0, len: .3, k: 0 })),
  reset() { this.active = false; this.mono = this.dark = this.flash = this.out = 0; for (const c of this.cuts) c.k = 0; },
};

export function createEclissePass(renderer) {
  const ok = renderer.capabilities.isWebGL2;
  let mat = null, qs = null, cam = null; const copy = createFrameCopy(renderer), size = copy.size;
  const init = () => {
    mat = new THREE.ShaderMaterial({
      uniforms: { tD: { value: null }, uAsp: { value: 1 }, uMono: { value: 0 }, uDark: { value: 0 }, uFlash: { value: 0 }, uOut: { value: 0 },
        uCut: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uLen: { value: [.3, .3, .3] } },
      depthTest: false, depthWrite: false, toneMapped: true,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tD; uniform float uAsp, uMono, uDark, uFlash, uOut, uLen[3]; uniform vec4 uCut[3]; varying vec2 vUv; ${UNTONE}
        void main() {
          vec2 a = vec2(uAsp, 1.0), uv = vUv; float line = 0.0, halo = 0.0;
          for (int i = 0; i < 3; i++) {
            float k = uCut[i].w; if (k <= 0.0) continue;
            vec2 d = vec2(cos(uCut[i].z), sin(uCut[i].z)), n = vec2(-d.y, d.x), q = (vUv - uCut[i].xy) * a;
            float along = dot(q, d) / uLen[i], s = dot(q, n), w = max(0.0, 1.0 - along * along);
            uv -= d * sign(s) * w * min(k, 3.0) * .014 / a;
            line += exp(-s * s / 7e-6) * w * min(k, 2.0);
            halo += exp(-abs(s) / .016) * w * min(k, 2.0);
          }
          vec3 c = untone(texture2D(tD, clamp(uv, 0.0, 1.0)).rgb);
          float l = dot(c, vec3(.2126, .7152, .0722));
          float red = smoothstep(.62, .86, (c.r - max(c.g, c.b)) / max(c.r, .002)) * smoothstep(.015, .08, c.r);
          vec3 bw = mix(vec3(pow(l, .86) * 1.55), vec3(c.r * 1.6, 0.0, 0.0), red);
          c = mix(c, bw, uMono);
          c *= 1.0 - uDark * smoothstep(.22, .72, length((vUv - .5) * a));
          c += vec3(1.0, .96, .92) * line * 2.6 + vec3(.55, .02, .02) * halo * .5;
          c = mix(c, vec3(1.0, .97, .93), uFlash) * (1.0 - uOut);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    qs = new THREE.Scene(); const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.frustumCulled = false; qs.add(m); cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  };
  return {
    // la scena non serve prepararla: si disegna a schermo come sempre. Solo il piano del filtro
    prepare() { if (ok) { if (!mat) init(); renderer.compile(qs, cam); } },
    render(scene, camera) {   // true se ha disegnato lui
      if (!ok || !eclisse.active) return false; if (!mat) init();
      renderer.render(scene, camera); const shot = copy.take();
      const u = mat.uniforms; u.tD.value = shot; u.uAsp.value = size.x / Math.max(1, size.y); u.uMono.value = eclisse.mono; u.uDark.value = eclisse.dark; u.uFlash.value = eclisse.flash; u.uOut.value = eclisse.out;
      eclisse.cuts.forEach((c, i) => { u.uCut.value[i].set(c.x, c.y, c.a, c.k); u.uLen.value[i] = c.len; });
      renderer.render(qs, cam); return true;
    },
  };
}
