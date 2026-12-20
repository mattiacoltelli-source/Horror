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
    gl_FragColor = vec4(vec3(.62, .64, .74) * (.6 + .6 * soft), soft * vA);
  }`;

const smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
export function createPacmanSmoke({ lowQuality = false } = {}) {
  const N = lowQuality ? 260 : 520, pos = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N);
  const P = Array.from({ length: N }, () => ({ s: 1, dur: 1, a: [0, 0, 0], c: [0, 0, 0], b: [0, 0, 0], ph: 0, amp: 0, sz: 0, live: false }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(size, 1)); g.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uScale: { value: 400 } }, transparent: true, depthWrite: false, fog: false });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.visible = false; pts.name = 'pacman-fumo'; pts.renderOrder = 4;
  const S = { points: pts, count: 0, rad: 0, alphaMul: 1, turns: 1, sizeMul: 1 }; let next = 0, acc = 0, ready = false; const K = lowQuality ? 7 : 10;
  const ax = new THREE.Vector3(1, 0, 0), u1 = new THREE.Vector3(), u2 = new THREE.Vector3(), dir = new THREE.Vector3(), perp = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  // rate: particelle al secondo; sources: [{x,y,z}] punti di partenza (figure vive); mouth/front: [x,y,z]
  S.spawn = (dt, rate, sources, mouth, front, weights) => {
    if (!sources.length) return; let wsum = 0; if (weights) for (let i = 0; i < sources.length; i++) wsum += weights[i];
    acc += dt * rate * (weights ? wsum : 1) / K;   // con i pesi la quantita' totale segue quanta figura si sta sciogliendo adesso
    while (acc >= 1) {   // un filamento = una fila di K sbuffi sulla stessa curva, uno dietro l'altro (si legge come una scia)
      acc -= 1; let pick = sources.length - 1; if (weights) { let r = Math.random() * wsum; for (let i = 0; i < sources.length; i++) { r -= weights[i]; if (r <= 0) { pick = i; break; } } } else pick = (Math.random() * sources.length) | 0; const src = sources[pick];
      const dur = 1.1 + Math.random() * 1.3, ph = Math.random() * 6.28, amp = .25 + Math.random() * .6, sz = .3 + Math.random() * .22;
      const a = [src[0] + (Math.random() - .5) * .9, src[1] + (Math.random() - .55) * 1.7, src[2] + (Math.random() - .5) * .9];
      const c = [front[0] + (Math.random() - .5) * 1.6, front[1] + (Math.random() - .5) * 1.2, front[2] + (Math.random() - .5) * 1.6];
      const b = [mouth[0] + (Math.random() - .5) * .35, mouth[1] + (Math.random() - .5) * .3, mouth[2] + (Math.random() - .5) * .35];
      for (let i = 0; i < K; i++) { const p = P[next]; next = (next + 1) % N; p.live = true; p.s = -i * .022; p.dur = dur; p.ph = ph; p.amp = amp; p.sz = sz * (1 - .06 * i); p.a = a; p.c = c; p.b = b; }
    }
  };
  // imbuto: attorno all'asse della bocca le particelle girano stringendo il raggio (rad) mano a mano che arrivano
  S.setFunnel = (axis, rad) => { ax.set(axis[0], axis[1], axis[2]).normalize(); u1.crossVectors(ax, UP); if (u1.lengthSq() < 1e-4) u1.set(0, 0, 1); u1.normalize(); u2.crossVectors(ax, u1).normalize(); S.rad = rad; };
  S.update = (dt, camera) => {
    const uh = (typeof innerHeight === 'number' ? innerHeight : 800) * Math.min(2, (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1));
    mat.uniforms.uScale.value = uh * .5 / Math.tan(camera.fov * Math.PI / 360); let n = 0;
    for (let i = 0; i < N; i++) {
      const p = P[i]; if (!p.live) { alpha[i] = 0; size[i] = 0; continue; }
      p.s += dt / p.dur; if (p.s >= 1) { p.live = false; alpha[i] = 0; size[i] = 0; continue; }
      if (p.s < 0) { alpha[i] = 0; size[i] = 0; n++; continue; }
      n++; const s = p.s, e = Math.pow(s, 1.6), w = 1 - e, k = 1 - w;
      let x = w * w * p.a[0] + 2 * w * e * p.c[0] + e * e * p.b[0], y = w * w * p.a[1] + 2 * w * e * p.c[1] + e * e * p.b[1], z = w * w * p.a[2] + 2 * w * e * p.c[2] + e * e * p.b[2];
      dir.set(p.b[0] - p.a[0], 0, p.b[2] - p.a[2]).normalize(); perp.crossVectors(dir, UP); const sw = Math.sin(p.ph + s * 9) * p.amp * w * (.4 + s);
      x += perp.x * sw; z += perp.z * sw; y += Math.cos(p.ph + s * 7) * p.amp * .5 * w;
      if (S.rad) { const th = p.ph + s * 16 * S.turns, r = S.rad * Math.pow(w, 1.4) * (.5 + .6 * p.amp) * Math.min(1, s * 4); x += (u1.x * Math.cos(th) + u2.x * Math.sin(th)) * r; y += (u1.y * Math.cos(th) + u2.y * Math.sin(th)) * r; z += (u1.z * Math.cos(th) + u2.z * Math.sin(th)) * r; }
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; size[i] = p.sz * S.sizeMul * (1.25 - .7 * k); alpha[i] = .38 * S.alphaMul * Math.min(1, s * 6) * (1 - smooth((s - .6) / .4));
    }
    S.count = n; g.attributes.position.needsUpdate = g.attributes.aSize.needsUpdate = g.attributes.aAlpha.needsUpdate = true; pts.visible = n > 0 || ready; ready = n > 0;
  };
  S.clear = () => { for (const p of P) p.live = false; acc = 0; S.count = 0; pts.visible = false; ready = false; };
  S.dispose = () => { g.dispose(); mat.dispose(); };
  return S;
}
