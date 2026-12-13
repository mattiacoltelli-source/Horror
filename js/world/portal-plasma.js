// ANELLO DI ENERGIA DEL PORTALE: onde colorate che si avvolgono attorno al cerchio, bagliore arancio e riflesso.
// Basato sullo shader "Portal" di chronos (https://www.shadertoy.com/view/wf3BWM, Shadertoy: CC BY-NC-SA 4.0 salvo diversa indicazione). Adattato: camera fissa frontale, tolto il paesaggio
// dentro al cerchio (il portale mostra lo spazio vero) e disegnato a bassa risoluzione su una texture che il portale a terra legge. Nessun secondo ciclo/loop di gioco.
import * as THREE from 'three';

const FRAG = `
precision highp float;
varying vec2 vUv; uniform float iTime, uRad; uniform vec2 iResolution;
const float pi = 3.14159265;
vec3 triwave(vec3 x) { return abs(fract(.5 * x / pi - .25) - .5) * 4. - 1.; }
void main() {
  vec2 r = iResolution.xy; vec2 uv = (vUv * r * 2. - r) / r.y;
  float t = iTime, d = 1., i, z = 0.;
  vec4 o = vec4(0, 0, 0, 1);
  vec3 cam_pos = vec3(0, 2.3, 7.4);
  vec3 rd = normalize(vec3(uv, -1.4));
  { float time = iTime * .25; cam_pos += vec3(.25 * cos(time), 0, .3 * sin(time)); float a = cos(time) * .05, c = cos(a), s = sin(a); rd.xz *= mat2(c, s, -s, c); }
  vec3 P = vec3(0, 2.3, 2.5);
  float h = 1.;
  float radius = uRad;
  float D = 9., D2 = 9.;
  vec3 p = vec3(0);
  float transmission = 1.;
  for (i = 0.; i++ < 65. && z < 1e3; ) {
    p = z * rd; p += cam_pos;
    D = length(p - P) - radius;
    D2 = length((p - vec3(P.x, -h, P.z)) * vec3(1.5, 10., 1.5)) - radius;
    if (p.y < -h) { p.y = abs(p.y + h) - h; float F0 = .15; transmission = .8 * (F0 + (1. - F0) * pow(clamp(1. + rd.y, 0., 1.), 5.)); } else transmission = 1.;
    p.y += .8 * sin(p.z * 2. + iTime * 2. - d * 12.) * .3;
    float T = 2.5 * t - d * 14.; float c = cos(T), s = sin(T);
    vec3 q = p - P; q.xy *= mat2(c, s, -s, c);
    for (d = 1.; d++ < 9.;) q += triwave((q * d + t * 2.)).yzx / d;
    d = .1 * abs(length(p - P) - radius) + abs(q.z) * .1;
    float inDisc = smoothstep(0., -.2, max(length(p - P) - radius, p.z - P.z));   // dentro al cerchio: lo riempie il portale (spazio vero)
    o += transmission * (1. - inDisc) * (cos(d / .1 + vec4(1, 2, 2.5, 0)) + 1.) / d * z
       + 2. * (cos(-4.5 * iTime + D / .1 + vec4(1, 2, 2.5, 0)) + 1.) * exp2(-D * D) * z
       + 10. * (cos(vec4(1, 2, 2.5, 0)) + 1.) * exp2(-abs(D2)) * z;
    z += min(abs(p.y + h) * .4 + .03, d);
  }
  o = o / 1e4; o *= 1. - length(uv) * .2; o = sqrt(1. - exp(-1.5 * o * o));
  gl_FragColor = vec4(o.rgb, 1.);
}`;

export function createPortalPlasma(renderer, size = 192) {
  const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, stencilBuffer: false, generateMipmaps: false });
  rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter;
  const mat = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: FRAG, depthTest: false, depthWrite: false,
    uniforms: { iTime: { value: 0 }, uRad: { value: 0 }, iResolution: { value: new THREE.Vector2(size, size) } } });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const sc = new THREE.Scene(); sc.add(quad); const cam = new THREE.Camera();
  const P = { texture: rt.texture, ready: false, acc: 0 };
  // radius: 0..3 (apertura); ogni ~33 ms al massimo
  P.update = (dt, t, radius) => { P.acc += dt; if (P.ready && P.acc < 1 / 30) return; P.acc = 0; mat.uniforms.iTime.value = t; mat.uniforms.uRad.value = radius;
    const old = renderer.getRenderTarget(), xr = renderer.xr.enabled, sh = renderer.shadowMap.autoUpdate; renderer.xr.enabled = false; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(old); renderer.xr.enabled = xr; renderer.shadowMap.autoUpdate = sh; P.ready = true; };
  P.dispose = () => { rt.dispose(); mat.dispose(); quad.geometry.dispose(); };
  return P;
}
