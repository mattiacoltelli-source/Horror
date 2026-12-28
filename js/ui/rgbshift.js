// SFASAMENTO RGB (aberrazione cromatica) brevissimo: la vista che si appanna per la paura. Solo in 2 momenti della partita.
// Il gioco disegna a schermo come sempre; SOLO nei pochi fotogrammi in cui l'effetto e' acceso si copia l'immagine finita e se ne sfasano i canali ai bordi.
// (perche' una copia e non la scena su texture: frame-copy.js) Sincronizzato come due battiti ravvicinati. Rispetta "riduci movimento".
import * as THREE from 'three';
import { createFrameCopy } from './frame-copy.js';

const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
let t0 = -1e9, k = 1, now = 0;
export function rgbPulse(strength = 1) { if (!reduce) { t0 = now; k = strength; } }
const env = (t) => { const b = (x) => (x < 0 ? 0 : Math.exp(-x * 6.5) * Math.min(1, x * 28)); return Math.min(1, b(t) + 0.7 * b(t - 0.3)); };   // due battiti: il secondo piu' debole

export function createRgbShift(renderer) {
  let cam = null, mat = null, qs = null, held = false; const copy = createFrameCopy(renderer);
  const init = () => {
    if (qs) return;
    mat = new THREE.ShaderMaterial({
      uniforms: { tD: { value: null }, uA: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tD; uniform float uA; varying vec2 vUv;
        void main(){
          vec2 c = vUv - 0.5; float r2 = dot(c, c); vec2 o = c * uA * (0.3 + 2.4 * r2);   // quasi nulla al centro, piu' forte ai bordi
          gl_FragColor = vec4(texture2D(tD, vUv + o).r, texture2D(tD, vUv).g, texture2D(tD, vUv - o).b, 1.0);
        }` });
    qs = new THREE.Scene(); const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; qs.add(quad); cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  };
  return {
    update(dt) { now += dt; },
    // durante il caricamento: il suo unico programma e' gia' pronto quando serve
    prepare() { init(); renderer.compile(qs, cam); },
    render(scene, camera) {
      renderer.render(scene, camera);
      const a = env(now - t0) * k * 0.0042;   // ~2-3 px ai bordi al picco: appena percepibile
      if (a < 0.0002) { if (held) { copy.free(); held = false; } return; }
      init(); held = true;
      mat.uniforms.tD.value = copy.take(); mat.uniforms.uA.value = a;
      renderer.render(qs, cam);
    },
  };
}
