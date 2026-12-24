// ATLANTE DI FUMO — quattro sbuffi volumetrici "cotti" una volta sulla scheda video, prima che servano: si attraversa una nuvola di rumore 3D
// calcolando quanta luce arriva in ogni punto. A schermo restano semplici quadrati, ma con ombre proprie e spessore da fumo vero.
// Canali: R = luce principale (dall'alto a sinistra), G = controluce (da dietro a destra), B = densita', A = opacita'.
import * as THREE from 'three';

// un solo atlante per la sala: lo usano il portale (hall-vfx.js) e gli attacchi (hall-smoke-fx.js); il primo che puo' lo cuoce
let shared = null;
export function getSmokeAtlas(o) { return shared || (shared = createSmokeAtlas(o)); }

function createSmokeAtlas({ low = false } = {}) {
  const TILE = low ? 192 : 256;
  const rt = new THREE.WebGLRenderTarget(TILE * 2, TILE * 2, { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });
  let baked = false;

  function noise3D(n = 48) {
    let s = 77031; const data = new Uint8Array(n * n * n);
    for (let i = 0; i < data.length; i++) data[i] = (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) >>> 24;
    const t = new THREE.Data3DTexture(data, n, n, n); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
  }

  function bake(renderer) {
    if (baked) return;
    const n3 = noise3D();
    const mat = new THREE.ShaderMaterial({ uniforms: { uN: { value: n3 }, uSeed: { value: 0 }, uTile: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `precision highp float; precision highp sampler3D; uniform sampler3D uN; uniform float uSeed; varying vec2 vUv;
        float nz(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return textureLod(uN, (i + f + .5) / 48.0, 0.0).r; }
        float billow(vec3 p) { float v = 0.0, a = .5; for (int i = 0; i < 4; i++) { v += a * abs(nz(p) * 2.0 - 1.0); p = p * 2.13 + 11.7; a *= .55; } return v; }
        float dens(vec3 p) {
          float edge = 1.0 - smoothstep(.74, .97, length(p)); if (edge <= 0.0) return 0.0;
          vec3 s = vec3(uSeed, uSeed * 1.7, uSeed * .6);
          vec3 q = p + (vec3(nz(p * 2.1 + s), nz(p * 2.1 + s + 19.0), nz(p * 2.1 + s + 41.0)) - .5) * .62;   // volute: lo spazio si torce
          float b = billow(q * 3.1 + s * 2.0);
          return smoothstep(0.0, .34, (.62 - length(q * vec3(1.0, 1.12, 1.0))) + (b - .33) * 1.05) * edge;
        }
        float shade(vec3 p, vec3 l) { float d = 0.0; for (int i = 1; i <= 5; i++) d += dens(p + l * (.085 * float(i))); return exp(-d * .5); }
        void main() {
          vec2 xy = vUv * 2.0 - 1.0; float T = 1.0, R = 0.0, G = 0.0, B = 0.0;
          vec3 key = normalize(vec3(-.45, .8, .4)), back = normalize(vec3(.75, .15, -.65));
          float jit = fract(sin(dot(vUv, vec2(127.1, 311.7))) * 43758.5453);
          for (int i = 0; i < 34; i++) {
            vec3 p = vec3(xy, 1.0 - (float(i) + jit) * (2.0 / 34.0));
            float d = dens(p); if (d < .008) continue;
            float k = 1.0 - exp(-d * .3);
            R += T * k * shade(p, key); G += T * k * shade(p, back); B += T * k * d; T *= 1.0 - k;
            if (T < .02) break;
          }
          float A = 1.0 - T, inv = 1.0 / max(A, .001);
          gl_FragColor = vec4(R * inv, G * inv, B * inv, A);
        }` });
    const scene = new THREE.Scene(), cam = new THREE.Camera(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; scene.add(quad);
    const prev = renderer.getRenderTarget(), auto = renderer.autoClear, clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    try {
      renderer.autoClear = false; renderer.setClearColor(0x000000, 0); rt.scissorTest = false; renderer.setRenderTarget(rt); renderer.clear(true, false, false);
      for (let i = 0; i < 4; i++) {
        mat.uniforms.uSeed.value = 3.7 + i * 13.3;
        rt.viewport.set((i % 2) * TILE, Math.floor(i / 2) * TILE, TILE, TILE); rt.scissor.copy(rt.viewport); rt.scissorTest = true; renderer.setRenderTarget(rt); renderer.render(scene, cam);
      }
      baked = true;
    } finally {
      renderer.setRenderTarget(prev); renderer.autoClear = auto; renderer.setClearColor(clear, alpha);
      n3.dispose(); mat.dispose(); quad.geometry.dispose();
    }
  }
  return { texture: rt.texture, bake, get baked() { return baked; }, dispose() { rt.dispose(); shared = null; } };
}
