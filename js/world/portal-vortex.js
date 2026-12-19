// NEBULOSA DEL PORTALE DELLA CANTINA: una luce fredda con filamenti che si muovono piano, dentro la ferita nel pavimento.
// Basato su uno shader Shadertoy "code golf" (nebulosa/vortice cosmico, 18 iterazioni; Shadertoy: CC BY-NC-SA 4.0 salvo diversa indicazione; autore da citare, non indicato nel testo ricevuto).
// Adattato: iterazioni scritte per esteso, tempo rallentato, toni abbassati e freddi come le venature del portale (il gioco e' scuro e realistico) e disegnato a bassa risoluzione
// su una piccola texture (come l'anello di energia): il portale la legge, non ricalcola il ciclo per ogni pixel dello schermo.
import * as THREE from 'three';

const FRAG = `
precision highp float;
varying vec2 vUv; uniform float iTime, uIter; uniform vec2 iResolution;
void main() {
  vec2 v = iResolution.xy;
  vec2 u = .2 * (vUv * v * 2. - v) / v.y;
  vec4 z = vec4(1, 2, 3, 0), o = z;
  float a = .5, t = iTime, i = 0.;
  for (int k = 0; k < 18; k++) {
    if (float(k) >= uIter) break;
    i += 1.; t += 1.; a += .03;
    v = cos(t - 7. * u * pow(a, i)) - 5. * u;
    u *= mat2(cos(i + .02 * t - z.wxzw * 11.));
    u += tanh(40. * dot(u, u) * cos(1e2 * u.yx + t)) / 2e2 + .2 * a * u + cos(4. / exp(dot(o, o) / 1e2) + t) / 3e2;
    o += (1. + cos(z + t)) / length((1. + i * dot(v, v)) * sin(1.5 * u / (.5 - dot(u, u)) - 9. * u.yx + t));
  }
  o = 25.6 / (min(o, 13.) + 164. / max(o, 1e-3)) - dot(u, u) / 250.;
  // ruggine su nero: la luminosita' del vortice, scurita, con un velo dei colori originali
  // nebulosa fredda come le venature del portale, ma scura: il fondo si abbassa e restano i filamenti luminosi
  vec3 col = pow(clamp(o.rgb, 0., 1.), vec3(1.9)) * vec3(.9, .95, 1.1) * .85;
  gl_FragColor = vec4(max(col, 0.), 1.);
}`;

export function createPortalVortex(renderer, size = 128, iterations = 18) {
  const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, stencilBuffer: false, generateMipmaps: false });
  rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter;
  const mat = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: FRAG, depthTest: false, depthWrite: false,
    uniforms: { iTime: { value: 0 }, uIter: { value: iterations }, iResolution: { value: new THREE.Vector2(size, size) } } });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const sc = new THREE.Scene(); sc.add(quad); const cam = new THREE.Camera();
  const V = { texture: rt.texture, rt, ready: false, acc: 0, rate: 1 / 24 };
  // k < 1: meno iterazioni quando il telefono e' in sofferenza
  V.setDetail = (k) => { mat.uniforms.uIter.value = Math.max(8, Math.round(iterations * Math.min(1, Math.max(0, k)))); };
  V.update = (dt, t) => { V.acc += dt; if (V.ready && V.acc < V.rate) return; V.acc = 0; mat.uniforms.iTime.value = t * .3;
    const old = renderer.getRenderTarget(), xr = renderer.xr.enabled, sh = renderer.shadowMap.autoUpdate; renderer.xr.enabled = false; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(old); renderer.xr.enabled = xr; renderer.shadowMap.autoUpdate = sh; V.ready = true; };
  V.dispose = () => { rt.dispose(); mat.dispose(); quad.geometry.dispose(); };
  return V;
}
