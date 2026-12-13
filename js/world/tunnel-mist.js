// Nebbia bassa del tunnel iniziale: un solo mesh di sbuffi morbidi (stessa texture di foschia della sala della folla), alti al massimo all'altezza dell'anca.
// Si addensa verso il fondo, si illumina un po' vicino alle lampade, si dissolve a meno di mezzo metro dalla camera e scorre lentamente.
import * as THREE from 'three';
import { getMistTexture } from './mist-texture.js';

export function createTunnelMist({ z0 = 2, z1 = -50, halfWidth = 1.25, lamps = [], reduced = false, lowQuality = false } = {}) {
  const count = lowQuality ? 70 : 120;
  let seed = 4417; const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const halton = (i, b) => { let f = 1, r = 0; for (let n = i; n > 0; n = Math.floor(n / b)) { f /= b; r += f * (n % b); } return r; };
  const pos = [], uv = [], anchor = [], shape = [], phase = [], index = [];
  for (let i = 0; i < count; i++) {
    const z = z0 + (z1 - z0) * halton(i + 1, 2), x = (halton(i + 1, 3) * 2 - 1) * halton(i + 1, 5) * halfWidth * 1.3;
    const depth = THREE.MathUtils.clamp((z0 - z) / (z0 - z1), 0, 1);                     // 0 all'ingresso, 1 in fondo
    const y = .12 + rnd() * .22, w = 1.7 + rnd() * .9, h = .65 + rnd() * .35, a = (.09 + depth * .13) * (.8 + rnd() * .4), ph = rnd() * 6.283;
    const s = pos.length / 3;
    for (const [qx, qy, u, v] of [[-.5, -.5, 0, 0], [.5, -.5, 1, 0], [.5, .5, 1, 1], [-.5, .5, 0, 1]]) { pos.push(0, 0, 0); uv.push(u, v); anchor.push(x, y, z); shape.push(w * qx, h * qy, a); phase.push(ph); }
    index.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  const g = new THREE.BufferGeometry(); g.setIndex(index);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aAnchor', new THREE.Float32BufferAttribute(anchor, 3)); g.setAttribute('aShape', new THREE.Float32BufferAttribute(shape, 3)); g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  const lz = new Float32Array(8); lamps.slice(0, 8).forEach((z, i) => lz[i] = z); for (let i = lamps.length; i < 8; i++) lz[i] = 9999;
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uMap: { value: getMistTexture() }, uTime: { value: 0 }, uMotion: { value: reduced ? 0 : 1 }, uLamps: { value: lz }, uLevel: { value: 1 } }]);
  uniforms.uMap.value = getMistTexture(); uniforms.uLamps.value = lz;
  const material = new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, fog: true,
    vertexShader: `attribute vec3 aAnchor, aShape; attribute float aPhase; uniform float uTime, uMotion, uLamps[8];
      varying vec2 vUv; varying float vA, vH, vLit;
      #include <fog_pars_vertex>
      void main() {
        float t = uTime * uMotion; vec3 p = aAnchor;
        p.x += sin(t * .13 + aPhase) * .22; p.z += cos(t * .09 + aPhase * 1.7) * .5; p.y += sin(t * .17 + aPhase * 2.3) * .03;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0); float dist = -mvPosition.z;
        vec2 corner = aShape.xy; mvPosition.xy += corner;
        vH = p.y + viewMatrix[1][1] * corner.y + viewMatrix[1][0] * corner.x;
        float lit = 0.0; for (int i = 0; i < 8; i++) lit = max(lit, 1.0 - smoothstep(1.5, 7.0, abs(p.z - uLamps[i])));
        vLit = lit; vUv = uv;
        vA = aShape.z * smoothstep(.45, 2.2, dist);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D uMap; uniform float uTime, uMotion, uLevel; varying vec2 vUv; varying float vA, vH, vLit;
      #include <fog_pars_fragment>
      void main() {
        if (vH < 0.0) discard;
        float t = uTime * uMotion; vec2 q = vUv; q.x += sin(vUv.y * 3.7 + t * .08) * .04;
        float band = smoothstep(0.0, .06, vH) * (1.0 - smoothstep(.35, .85, vH));
        float a = texture2D(uMap, q).a * vA * band * uLevel;
        vec3 col = mix(vec3(.17, .2, .24), vec3(.5, .55, .62), vLit);
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }` });
  const mesh = new THREE.Mesh(g, material); mesh.name = 'tunnel-nebbia-bassa'; mesh.frustumCulled = false; mesh.renderOrder = 2;
  return { mesh, uniforms, update(dt, time) { uniforms.uTime.value = time; } };
}
