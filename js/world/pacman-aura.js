// Fumo nero che trasuda dal corpo del Pac-Man (come la foschia del sigillo della cappella: un segnale di quanto e' forte).
// Un solo THREE.Points, particelle nel mondo (restano indietro quando il mostro ondeggia), sbuffi scuri e morbidi che salgono lenti e si dissolvono.
import * as THREE from 'three';

const VERT = `
  attribute float aSize, aAlpha; varying float vA; uniform float uScale;
  void main() { vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(aSize * uScale / max(.15, -mv.z), 1., 260.); }`;
const FRAG = `
  varying float vA;
  float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  void main() {
    vec2 q = gl_PointCoord - .5; float d = length(q) * 2.; if (d > 1.) discard;
    float soft = pow(1. - d, 1.4) * (.75 + .25 * h(floor(gl_PointCoord * 7.)));
    gl_FragColor = vec4(vec3(.13, .125, .145), soft * vA);
  }`;

const smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
export function createPacmanAura({ lowQuality = false } = {}) {
  const N = lowQuality ? 48 : 90, pos = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N);
  const P = Array.from({ length: N }, () => ({ live: false, s: 0, dur: 1, v: [0, 0, 0], ph: 0, sz: 1, x: 0, y: 0, z: 0 }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(size, 1)); g.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uScale: { value: 400 } }, transparent: true, depthWrite: false, fog: false });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.visible = false; pts.name = 'pacman-fumo-nero'; pts.renderOrder = 6;
  const A = { points: pts, count: 0 }; let next = 0, acc = 0;
  // center: posizione del corpo, radius: raggio in metri, level 0..1: quanto fumo emette (sale quando risucchia)
  A.update = (dt, camera, center, radius, level, axis) => {
    const uh = (typeof innerHeight === 'number' ? innerHeight : 800) * Math.min(2, (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1));
    mat.uniforms.uScale.value = uh * .5 / Math.tan(camera.fov * Math.PI / 360);
    acc += dt * N / 4.2 * level;   // vita media ~4 s: a regime N particelle vive
    while (acc >= 1) {
      acc -= 1; const p = P[next]; next = (next + 1) % N;
      let nx = Math.random() * 2 - 1, ny = Math.random() * 2 - 1, nz = Math.random() * 2 - 1; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      if (axis && nx * axis.x + ny * axis.y + nz * axis.z > .35) continue;   // mai davanti alla bocca: deve restare vuota e trasparente
      p.live = true; p.s = 0; p.dur = 3.2 + Math.random() * 2.4; p.ph = Math.random() * 6.28; p.sz = radius * (.45 + Math.random() * .4);
      p.x = center.x + nx * radius * 1.04; p.y = center.y + ny * radius * 1.04; p.z = center.z + nz * radius * 1.04;
      p.v[0] = nx * radius * .16; p.v[1] = ny * radius * .05 + radius * .24; p.v[2] = nz * radius * .16;
    }
    let n = 0;
    for (let i = 0; i < N; i++) {
      const p = P[i]; if (!p.live) { alpha[i] = 0; size[i] = 0; continue; }
      p.s += dt / p.dur; if (p.s >= 1) { p.live = false; alpha[i] = 0; size[i] = 0; continue; }
      n++;
      const s = p.s, w = Math.sin(p.ph + s * 5) * radius * .05;
      p.x += (p.v[0] + w) * dt; p.y += p.v[1] * dt * (1 - s * .5); p.z += (p.v[2] + Math.cos(p.ph * 1.3 + s * 4) * radius * .05) * dt;
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; size[i] = p.sz * (.6 + 1.1 * s);
      alpha[i] = .55 * smooth(s * 6) * (1 - smooth((s - .45) / .55));
    }
    A.count = n; g.attributes.position.needsUpdate = g.attributes.aSize.needsUpdate = g.attributes.aAlpha.needsUpdate = true;
  };
  A.clear = () => { for (const p of P) p.live = false; acc = 0; alpha.fill(0); size.fill(0); g.attributes.aAlpha.needsUpdate = g.attributes.aSize.needsUpdate = true; pts.visible = false; };
  A.dispose = () => { g.dispose(); mat.dispose(); };
  return A;
}
