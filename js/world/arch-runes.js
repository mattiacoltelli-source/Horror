// LE RUNE DEI PORTALI: una per concio, incise nella pietra attorno al vano. Solo solchi scuri, sempre spente.
// Ogni mondo ha il suo alfabeto (assets/tex/portal_runes.webp: distanza dal segno, rosso = pianeta, verde = quartiere). Un solo disegno per arco.
import * as THREE from 'three';
import { W } from './tunnel.js';

let sheet = null;
const runes = () => sheet ??= Object.assign(new THREE.TextureLoader().load('assets/tex/portal_runes.webp'), { name: 'rune-portali', generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 });

export function createArchRunes({ door, alphabet }) {
  const hw = door.w / 2, N = 13, pos = [], uv = [], idx = [];
  const put = (z, y, turn, size, sign) => {
    const c = Math.cos(turn), s = Math.sin(turn), h = size / 2, b = pos.length / 3, u = sign % 4, v = 2 - Math.floor(sign / 4);
    for (const [a, e] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(W - .106, y + (a * s + e * c) * h, door.z + z + (a * c - e * s) * h); uv.push((u + .5 + a * .49) / 4, (v + .5 + e * .49) / 3); }
    idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  };
  let n = 0; const mid = (N - 1) / 2;
  for (let i = 0; i < N; i++) { const a = (i + .5) / N * Math.PI, key = i === mid, r = hw + (key ? .19 : .165); put(r * Math.cos(a), door.spring + r * Math.sin(a), a - Math.PI / 2, key ? .23 : .175, (i * 5 + 3) % 12); n++; }
  for (const side of [-1, 1]) for (let j = 0; j < 2; j++) { put(side * (hw + .165), .62 + j * .42, 0, .19, (n * 5 + 3) % 12); n++; }   // i piedritti
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { tR: { value: runes() } }, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `
      uniform sampler2D tR; varying vec2 vU;
      float sd(vec2 u) { return texture2D(tR, u).${alphabet ? 'g' : 'r'}; }
      void main() {
        float d = sd(vU)${alphabet ? ' + .045' : ''}, w = fwidth(d) * .8 + .012, cut = smoothstep(.5 - w, .5 + w, d);
        float lip = smoothstep(.5 - w, .5 + w, sd(vU + vec2(.0012, -.0022))) * (1. - cut);   // il labbro del solco prende luce dall'alto
        gl_FragColor = vec4(vec3(.5, .47, .42) * lip * .10, cut * .72);
      }` }));
  mesh.name = 'rune-arco'; mesh.renderOrder = 2;
  return mesh;
}
