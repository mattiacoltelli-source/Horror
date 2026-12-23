// Volute di fumo che coprono una figura mentre si forma o si disfa: stesso fumo di suor Agnese (una draw call), nate solo sui punti indicati
// e sfalsate nel tempo, cosi' non c'e' uno sbuffo tutto insieme. Usato dal Pac-Man in penombra.
import * as THREE from 'three';
import { SMOKE_VERT, SMOKE_FRAG_ATLAS } from './agnese-smoke.js';
import { getMistTexture } from './mist-texture.js';
import { getNoiseTexture } from '../events/drain-presence-flow.js';
import { loadSmokeLookTextures } from '../events/smoke-look.js';

export function createSmokePuffs({ parent, count = 40, reduced = false }) {
  const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1);
  g.index = quad.index; g.setAttribute('position', quad.attributes.position);
  const iPos = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3), iA = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4), iB = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2), vel = new Float32Array(count * 3);
  g.setAttribute('iPos', iPos); g.setAttribute('iA', iA); g.setAttribute('iB', iB); g.instanceCount = count;
  const u = { uFwd: { value: new THREE.Vector3(0, 0, -1) }, uLight: { value: new THREE.Vector3(0, 0, .75) }, uAtlas: { value: null }, uTex: { value: getMistTexture() }, uNoise: { value: getNoiseTexture() }, uTime: { value: 0 }, uOpacity: { value: 1.5 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: SMOKE_VERT, fragmentShader: SMOKE_FRAG_ATLAS, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  mesh.name = 'volute'; mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false; parent.add(mesh);
  const ready = loadSmokeLookTextures().then((t) => { u.uAtlas.value = t?.atlas || null; }).catch(() => {});
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return {
    mesh, ready,
    clear() { mesh.visible = false; },
    // point(i, rnd) -> Vector3 dentro la figura; size = lato di una voluta; spread = secondi in cui nascono
    // delay(i, rnd) = dopo quanti secondi nasce la voluta i (se manca: a caso entro spread)
    burst(point, size, spread, opacity = 1.5, delay = null) {
      if (reduced || !u.uAtlas.value) return;
      for (let i = 0; i < count; i++) {
        const p = point(i, rnd), life = 3 + rnd() * 2;
        iPos.setXYZ(i, p.x, p.y, p.z); iA.setXYZW(i, -(delay ? Math.max(0, delay(i, rnd)) : rnd() * spread) / life, size * (.8 + rnd() * .4), (rnd() - .5) * 1.3, 1 + rnd() * .3); iB.setXY(i, rnd(), 0);
        vel.set([.04 + rnd() * .12, size * (.01 + rnd() * .03), life], i * 3);   // salita, crescita, durata
      }
      u.uOpacity.value = opacity; iPos.needsUpdate = iA.needsUpdate = iB.needsUpdate = true; mesh.visible = true;
    },
    update(dt, camera) {
      if (!mesh.visible) return;
      u.uTime.value += dt; camera.getWorldDirection(u.uFwd.value);
      let live = 0;
      for (let i = 0; i < count; i++) {
        const life = Math.min(1, iA.getX(i) + dt / vel[i * 3 + 2]); if (life < 1) live++;
        iA.setX(i, life); if (life <= 0) continue;
        iA.setY(i, iA.getY(i) + vel[i * 3 + 1] * dt * (1 - life)); iPos.setY(i, iPos.getY(i) + vel[i * 3] * dt);
      }
      iPos.needsUpdate = iA.needsUpdate = true; if (!live) mesh.visible = false;
    },
    dispose() { g.dispose(); quad.dispose(); mesh.material.dispose(); parent.remove(mesh); },
  };
}
