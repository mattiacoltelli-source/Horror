// IL TAGLIO SULLO SCHERMO: una linea di luce attraversa la scena in diagonale e le due meta' scivolano via l'una dall'altra, poi nero. Dentro le due meta' la scena resta VIVA (niente fermo immagine) e lo sguardo cede di lato.
// Chi lo vuole chiama bladeCut.start() e fa avanzare bladeCut.t; il passaggio grafico lavora solo in quei decimi di secondo: un disegno della scena per fotogramma, come sempre, piu' un piano.
import * as THREE from 'three';
export const bladeCut = { active: false, available: false, t: 0, calm: false, start(calm = false) { this.active = true; this.t = 0; this.calm = calm; }, stop() { this.active = false; } };

export function createBladeCut(renderer) {
  const ok = bladeCut.available = renderer.capabilities.isWebGL2 && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
  let rt = null, mat = null, qs = null, cam = null; const size = new THREE.Vector2(), keepP = new THREE.Vector3(), keepQ = new THREE.Quaternion(), ss = THREE.MathUtils.smoothstep;
  const init = () => {
    rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2, depthBuffer: true });
    mat = new THREE.ShaderMaterial({ uniforms: { tD: { value: rt.texture }, uAsp: { value: 1 }, uDraw: { value: 0 }, uOpen: { value: 0 }, uGlow: { value: 1 }, uDark: { value: 0 } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tD; uniform float uAsp, uDraw, uOpen, uGlow, uDark; varying vec2 vUv;
        void main() {
          vec2 a = vec2(uAsp, 1.0), q = (vUv - vec2(.5, .53)) * a, d = normalize(vec2(uAsp * .98, -.62)), n = vec2(-d.y, d.x);   // da in alto a sinistra a in basso a destra, come il fendente
          float len = .5 * length(vec2(uAsp, .8)) + .12, along = dot(q, d) / len, front = mix(-1.05, 1.05, uDraw);
          vec3 col = vec3(0.0); float edge = 1.0;
          for (int i = 0; i < 2; i++) {
            float sg = i == 0 ? 1.0 : -1.0; vec2 p = q - sg * (n * uOpen * .055 + d * uOpen * -.14); float s = dot(p, n) * sg;
            if (s < 0.0) continue;
            vec2 u = p / a + vec2(.5, .53); vec3 c = texture2D(tD, clamp(u, 0.0, 1.0)).rgb;
            float inside = step(0.0, u.x) * step(u.x, 1.0) * step(0.0, u.y) * step(u.y, 1.0);
            col = c * inside; edge = s;
          }
          float lit = smoothstep(front + .02, front - .1, along), w = max(0.0, 1.0 - along * along);
          float open = smoothstep(0.0, .04, uOpen);
          col *= mix(vec3(1.0), mix(vec3(.34, .02, .015), vec3(1.0), smoothstep(0.0, .035, edge)), open);   // il bordo della ferita e' scuro, rosso
          float line = abs(dot(q, n));
          float core = open > 0.0 ? edge : line; core = mix(line, core, open);
          col += (vec3(1.0, .97, .92) * exp(-core * core / 6e-6) * 3.4 + vec3(.55, .66, .8) * exp(-core / .012) * .55) * lit * w * uGlow;
          gl_FragColor = vec4(col * (1.0 - uDark), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    qs = new THREE.Scene(); const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.frustumCulled = false; qs.add(m); cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  };
  return {
    roots() { if (ok && !rt) init(); return ok ? [qs, cam] : null; },
    render(scene, camera) {   // true se ha disegnato lui
      if (!ok || !bladeCut.active) return false; if (!rt) init();
      renderer.getDrawingBufferSize(size);
      if (rt.width !== size.x || rt.height !== size.y) rt.setSize(size.x, size.y);
      const u = mat.uniforms, t = bladeCut.t, fall = bladeCut.calm ? 0 : ss(t, .12, 1.15);   // la testa cede: solo per questo disegno, la camera del gioco non cambia
      keepP.copy(camera.position); keepQ.copy(camera.quaternion); camera.position.y -= .2 * fall; camera.rotateZ(.2 * fall); camera.rotateX(.05 * fall); camera.updateMatrixWorld(true);
      renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null); camera.position.copy(keepP); camera.quaternion.copy(keepQ); camera.updateMatrixWorld(true); u.uAsp.value = size.x / Math.max(1, size.y); u.uDraw.value = ss(t, 0, .07); u.uOpen.value = bladeCut.calm ? 0 : Math.pow(ss(t, .09, 1.05), 1.35); u.uGlow.value = 1 - .8 * ss(t, .1, .55); u.uDark.value = ss(t, .58, .97);
      renderer.render(qs, cam); return true;
    },
  };
}
