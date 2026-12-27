// Volute di fumo che coprono una figura mentre si forma o si disfa (una draw call), nate solo sui punti indicati e sfalsate nel tempo, cosi' non c'e'
// uno sbuffo tutto insieme. Usato dal Pac-Man in penombra. Il fumo e' quello volumetrico della sala (hall-smoke-atlas.js): nero, ombreggiato
// dal suo spessore, bordi sfatti; niente contorni chiari ne' bagliori.
import * as THREE from 'three';
import { SMOKE_VERT } from './agnese-smoke.js';
import { getNoiseTexture } from '../events/drain-presence-flow.js';
import { getSmokeAtlas } from '../events/hall-smoke-atlas.js';

const FRAG = `
  uniform sampler2D uAtlas, uNoise; uniform float uTime, uOpacity;
  varying vec2 vUv; varying vec4 vC; varying vec3 vS;
  vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
  vec4 tile(float id, vec2 q) { vec2 uv = clamp(q + .5, .012, .988); return texture2D(uAtlas, (vec2(mod(id, 2.0), floor(id / 2.0)) + uv) * .5); }
  void main() {
    if (vC.a < .004) discard;
    float t = uTime, seed = vS.x, life = vS.y;
    vec2 q = vUv - .5;
    vec4 n = texture2D(uNoise, q * .7 + vec2(seed * 7.1, seed * 3.3) + vec2(t * .018, -t * .03));
    vec4 m = texture2D(uNoise, q * 1.9 - vec2(seed * 2.7, t * .045));
    vec2 w = (n.gb - .5) * (.16 + .14 * life) + (m.rg - .5) * (.05 + .07 * life);      // volute: invecchiando si sfilaccia
    float a0 = seed * 6.2832 + t * .09 * (seed < .5 ? -1.0 : 1.0);
    vec4 A = tile(floor(seed * 3.999), rot(q, a0) * 1.04 + w);
    vec4 B = tile(floor(fract(seed * 7.31) * 3.999), rot(q, -a0 * 1.3 + 2.0) * 1.3 + w * 1.6);
    float soft = 1.0 - smoothstep(.3, .5, length(q));                                  // mai un bordo del quadrato
    float er = .02 + .34 * life;
    float a = smoothstep(er, er + .8, A.a * (.5 + .7 * B.a) * (.62 + .76 * n.r)) * soft;
    a = clamp(a * vC.a * uOpacity * .72, 0.0, .9);
    if (a < .005) discard;
    float key = smoothstep(.12, .95, mix(A.r, B.r, .35));                              // luce del cielo dall'alto: solo spessore, nessun filo chiaro
    gl_FragColor = vec4(mix(vec3(.0035, .004, .0065), vC.rgb * .42, key * key), a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function createSmokePuffs({ parent, count = 40, reduced = false }) {
  const atlas = getSmokeAtlas();
  const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1);
  g.index = quad.index; g.setAttribute('position', quad.attributes.position);
  const iPos = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3), iA = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4), iB = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2), vel = new Float32Array(count * 3), drift = new Float32Array(count * 2); let next = 0;
  g.setAttribute('iPos', iPos); g.setAttribute('iA', iA); g.setAttribute('iB', iB); g.instanceCount = count;
  const u = { uFwd: { value: new THREE.Vector3(0, 0, -1) }, uLight: { value: new THREE.Vector3(0, 0, .75) }, uAtlas: { value: atlas.texture }, uNoise: { value: getNoiseTexture() }, uTime: { value: 0 }, uOpacity: { value: 1.5 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: SMOKE_VERT.replace('* size;', '* size * 1.3;'), fragmentShader: FRAG, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  mesh.name = 'volute'; mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false; parent.add(mesh);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return {
    mesh,
    bake(renderer) { atlas.bake(renderer); },
    clear() { mesh.visible = false; },
    // point(i, rnd) -> Vector3 dentro la figura; size = lato di una voluta; spread = secondi in cui nascono
    // delay(i, rnd) = dopo quanti secondi nasce la voluta i (se manca: a caso entro spread)
    burst(point, size, spread, opacity = 1.5, delay = null) {
      if (reduced || !atlas.baked) return;
      for (let i = 0; i < count; i++) {
        const p = point(i, rnd), life = 3 + rnd() * 2;
        iPos.setXYZ(i, p.x, p.y, p.z); iA.setXYZW(i, -(delay ? Math.max(0, delay(i, rnd)) : rnd() * spread) / life, size * (.8 + rnd() * .4), (rnd() - .5) * 1.3, 1 + rnd() * .3); iB.setXY(i, rnd(), 0);
        vel.set([.04 + rnd() * .12, size * (.01 + rnd() * .03), life], i * 3);   // salita, crescita, durata
      }
      drift.fill(0); u.uOpacity.value = opacity; iPos.needsUpdate = iA.needsUpdate = iB.needsUpdate = true; mesh.visible = true;
    },
    // una voluta sola, da un punto che si muove: deriva (vx, vy, vz) al secondo, cresce di `grow`
    emit(p, size, vx, vy, vz, life, grow = .6, opacity = 1.5) {
      if (reduced || !atlas.baked) return;
      const i = next++ % count;
      iPos.setXYZ(i, p.x, p.y, p.z); iA.setXYZW(i, .001, size * (.8 + rnd() * .4), (rnd() - .5) * 1.3, 1 + rnd() * .3); iB.setXY(i, rnd(), 0);
      vel.set([vy, size * grow / life, life], i * 3); drift.set([vx, vz], i * 2);
      u.uOpacity.value = opacity; iPos.needsUpdate = iA.needsUpdate = iB.needsUpdate = true; mesh.visible = true;
    },
    update(dt, camera) {
      if (!mesh.visible) return;
      u.uTime.value += dt; camera.getWorldDirection(u.uFwd.value);
      let live = 0;
      for (let i = 0; i < count; i++) {
        const life = Math.min(1, iA.getX(i) + dt / vel[i * 3 + 2]); if (life < 1) live++;
        iA.setX(i, life); if (life <= 0) continue;
        iA.setY(i, iA.getY(i) + vel[i * 3 + 1] * dt * (1 - life)); iPos.setXYZ(i, iPos.getX(i) + drift[i * 2] * dt, iPos.getY(i) + vel[i * 3] * dt, iPos.getZ(i) + drift[i * 2 + 1] * dt);
      }
      iPos.needsUpdate = iA.needsUpdate = true; if (!live) mesh.visible = false;
    },
    dispose() { g.dispose(); quad.dispose(); mesh.material.dispose(); parent.remove(mesh); },
  };
}
