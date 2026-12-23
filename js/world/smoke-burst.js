// Una figura che si disfa in volute di fumo: stesso fumo e stesso modo dell'angelo della cappella (fallen-angel.js), a misura d'uomo.
// Una sola draw call (quad istanziati), nessuna allocazione per frame. Lo usa il finale della palla di energia (js/events/lightblade.js).
import * as THREE from 'three';
import { SMOKE_VERT, SMOKE_FRAG_ATLAS } from './agnese-smoke.js';
import { getMistTexture } from './mist-texture.js';
import { getNoiseTexture } from '../events/drain-presence-flow.js';
import { loadSmokeLookTextures } from '../events/smoke-look.js';

// al chiuso, sotto una luce calda, il fumo resta grigio: spenta quasi del tutto la bioluminescenza blu
const FRAG = SMOKE_FRAG_ATLAS.replace('bio * .55', 'bio * .12');

export function createSmokeBurst({ parent, camera, count = 72, light = .75, opacity = 1.7, reduced = false }) {
  const quad = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
  g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.instanceCount = count;
  const attr = (n) => new THREE.InstancedBufferAttribute(new Float32Array(count * n), n).setUsage(THREE.DynamicDrawUsage);
  const iPos = attr(3), iA = attr(4), iB = attr(2), vel = new Float32Array(count * 5);
  g.setAttribute('iPos', iPos); g.setAttribute('iA', iA); g.setAttribute('iB', iB);
  const u = { uFwd: { value: new THREE.Vector3(0, 0, -1) }, uLight: { value: new THREE.Vector3(0, 0, light) }, uAtlas: { value: null }, uTex: { value: getMistTexture() }, uNoise: { value: getNoiseTexture() }, uTime: { value: 0 }, uOpacity: { value: opacity } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: SMOKE_VERT.replace('vec3(.13, .135, .16)', 'vec3(.2, .19, .185)'), fragmentShader: FRAG, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  mesh.name = 'agnese-dissolvenza'; mesh.frustumCulled = false; mesh.renderOrder = 7; mesh.visible = false; parent.add(mesh);
  const S = { mesh, ready: loadSmokeLookTextures().then((t) => { u.uAtlas.value = t?.atlas || null; }).catch(() => {}) };
  // figura in piedi in (x, z), girata di yaw, alta height: meta' delle volute dall'abito, il resto da busto, braccia e velo. Nascono nell'arco di spread secondi.
  S.start = (x, z, yaw, height, spread) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), rnd = Math.random;
    for (let i = 0; i < count; i++) {
      const r = (i + .5) / count, side = i % 2 ? 1 : -1;
      let y, w;
      if (r < .45) { y = .06 + rnd() * .44; w = .15 - y * .1; } else if (r < .65) { y = .5 + rnd() * .3; w = .08; } else if (r < .82) { y = .42 + rnd() * .28; w = 0; } else { y = .82 + rnd() * .16; w = .11; }
      const lx = (w ? (rnd() - .5) * 2 * w : side * (.15 + rnd() * .05)) * height, lz = (.02 + rnd() * .1) * height;   // un po' davanti al corpo
      iPos.setXYZ(i, x + lx * c + lz * s, y * height, z - lx * s + lz * c);
      const life = 3.2 + rnd() * 2.3, out = .1 + rnd() * .16;
      iA.setXYZW(i, -rnd() * spread / life, height * (.2 + rnd() * .16), (rnd() - .5) * 1.3, 1.15 + rnd() * .7); iB.setXY(i, rnd(), 0);
      vel.set([(lx * c + lz * s * .4) * out, .05 + rnd() * .15, (lz * c * .4 - lx * s) * out, height * (.03 + rnd() * .045), life], i * 5);   // deriva, salita, deriva, crescita, durata
    }
    iB.needsUpdate = true; u.uTime.value = 0; mesh.visible = !reduced && !!u.uAtlas.value; S.update(0);
  };
  S.update = (dt) => {
    if (!mesh.visible) return;
    u.uTime.value += dt; camera.getWorldDirection(u.uFwd.value); let live = 0;
    for (let i = 0; i < count; i++) {
      const v = i * 5, life = Math.min(1, iA.getX(i) + dt / vel[v + 4]); if (life < 1) live++;
      iA.setX(i, life); if (life <= 0) continue;   // non ancora nata
      iA.setY(i, iA.getY(i) + vel[v + 3] * dt * (1 - life));
      iPos.setXYZ(i, iPos.getX(i) + vel[v] * dt, iPos.getY(i) + vel[v + 1] * dt, iPos.getZ(i) + vel[v + 2] * dt);
    }
    iPos.needsUpdate = iA.needsUpdate = true; if (!live) mesh.visible = false;
  };
  S.stop = () => { mesh.visible = false; };
  return S;
}
