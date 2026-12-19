// Fumo risucchiato dal Pac-Man: scie di sbuffi grigi che partono dalle figure e si avvitano verso la bocca, piu' piccoli e veloci man mano che arrivano.
// Un solo THREE.Points con shader proprio (dimensione e opacita' per particella), aggiornato su CPU (max ~360 particelle, la meta' a qualita' bassa).
import * as THREE from 'three';

const VERT = `
  attribute float aSize, aAlpha; varying float vA; uniform float uScale;
  void main() { vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(aSize * uScale / max(.15, -mv.z), 1., 220.); }`;
const FRAG = `
  varying float vA;
  float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  void main() {
    vec2 q = gl_PointCoord - .5; float d = length(q) * 2.; if (d > 1.) discard;
    float soft = pow(1. - d, 1.6) * (.7 + .3 * h(floor(gl_PointCoord * 6.)));
    gl_FragColor = vec4(vec3(.5, .52, .6) * (.55 + .5 * soft), soft * vA);
  }`;

export function createPacmanSmoke({ lowQuality = false } = {}) {
  const N = lowQuality ? 180 : 360, pos = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N);
  const P = Array.from({ length: N }, () => ({ s: 1, dur: 1, a: [0, 0, 0], c: [0, 0, 0], b: [0, 0, 0], ph: 0, amp: 0, sz: 0, live: false }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(size, 1)); g.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uScale: { value: 400 } }, transparent: true, depthWrite: false, fog: false });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.visible = false; pts.name = 'pacman-fumo'; pts.renderOrder = 4;
  const S = { points: pts, count: 0 }; let next = 0, acc = 0, ready = false;
  const upX = new THREE.Vector3(), dir = new THREE.Vector3(), perp = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  // rate: particelle al secondo; sources: [{x,y,z}] punti di partenza (figure vive); mouth/front: [x,y,z]
  S.spawn = (dt, rate, sources, mouth, front) => {
    if (!sources.length) return; acc += dt * rate;
    while (acc >= 1) {
      acc -= 1; const p = P[next]; next = (next + 1) % N; const src = sources[(Math.random() * sources.length) | 0];
      p.live = true; p.s = 0; p.dur = .8 + Math.random() * 1.1; p.ph = Math.random() * 6.28; p.amp = .25 + Math.random() * .6; p.sz = .5 + Math.random() * .9;
      p.a = [src[0] + (Math.random() - .5) * .9, src[1] + .3 + Math.random() * 2.1, src[2] + (Math.random() - .5) * .9];
      p.c = [front[0] + (Math.random() - .5) * 1.6, front[1] + (Math.random() - .5) * 1.2, front[2] + (Math.random() - .5) * 1.6];
      p.b = [mouth[0] + (Math.random() - .5) * .35, mouth[1] + (Math.random() - .5) * .3, mouth[2] + (Math.random() - .5) * .35];
    }
  };
  S.update = (dt, camera) => {
    const uh = (typeof innerHeight === 'number' ? innerHeight : 800) * Math.min(2, (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1));
    mat.uniforms.uScale.value = uh * .5 / Math.tan(camera.fov * Math.PI / 360); let n = 0;
    for (let i = 0; i < N; i++) {
      const p = P[i]; if (!p.live) { alpha[i] = 0; size[i] = 0; continue; }
      p.s += dt / p.dur; if (p.s >= 1) { p.live = false; alpha[i] = 0; size[i] = 0; continue; }
      n++; const s = p.s, e = Math.pow(s, 1.6), w = 1 - e, k = 1 - w;
      let x = w * w * p.a[0] + 2 * w * e * p.c[0] + e * e * p.b[0], y = w * w * p.a[1] + 2 * w * e * p.c[1] + e * e * p.b[1], z = w * w * p.a[2] + 2 * w * e * p.c[2] + e * e * p.b[2];
      dir.set(p.b[0] - p.a[0], 0, p.b[2] - p.a[2]).normalize(); perp.crossVectors(dir, UP); const sw = Math.sin(p.ph + s * 9) * p.amp * w * (.4 + s);
      x += perp.x * sw; z += perp.z * sw; y += Math.cos(p.ph + s * 7) * p.amp * .5 * w;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; size[i] = p.sz * (1.25 - .7 * k); alpha[i] = .55 * Math.min(1, s * 6) * (1 - Math.pow(s, 6));
    }
    S.count = n; g.attributes.position.needsUpdate = g.attributes.aSize.needsUpdate = g.attributes.aAlpha.needsUpdate = true; pts.visible = n > 0 || ready; ready = n > 0;
  };
  S.clear = () => { for (const p of P) p.live = false; acc = 0; S.count = 0; pts.visible = false; ready = false; };
  S.dispose = () => { g.dispose(); mat.dispose(); };
  return S;
}
