// LO SVANIRE DEL PAC-MAN (tutte le versioni; ?svani=0: quello di prima): lo stesso fumo e lo stesso metodo del boia (js/world/boia/svanire.js).
// La pelle si scioglie morbida (pacman-beast.js, uSoft) e il fumo nasce fitto dai punti del fronte che si sta consumando in quell'istante;
// poco prima, sulla pelle ancora intera, si raccoglie un velo. Il ritmo e' quello di uGone: fumo e svanimento vanno insieme.
import * as THREE from 'three';
import { P_VERT, P_FRAG } from '../world/boia/svanire.js';
import { getNoiseTexture } from './drain-presence-flow.js';
import { loadSmokeLookTextures } from './smoke-look.js';

export function createPacmanVanish({ parent, count = 620 } = {}) {
  const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1), dyn = (n) => new THREE.InstancedBufferAttribute(new Float32Array(count * n), n).setUsage(THREE.DynamicDrawUsage);
  g.index = quad.index; g.setAttribute('position', quad.attributes.position); const iPos = dyn(3), iA = dyn(4), iB = dyn(4); g.setAttribute('iPos', iPos); g.setAttribute('iA', iA); g.setAttribute('iB', iB); g.instanceCount = count;
  const u = { uAtlas: { value: null }, uNoise: { value: getNoiseTexture() }, uTime: { value: 0 }, uTint: { value: new THREE.Color(2.1, 1.8, 3.0) }, uAll: { value: 1 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: P_VERT, fragmentShader: P_FRAG, transparent: true, depthWrite: false, fog: false }));
  mesh.name = 'fumo-svanire-pacman'; mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false; parent.add(mesh);
  loadSmokeLookTextures().then((t) => { u.uAtlas.value = t?.atlas || null; }).catch(() => {});
  const P = Array.from({ length: count }, () => ({ age: 9, dur: 1, v: new THREE.Vector3(), size: 0, grow: 0, ph: 0, spin: 0 })), at = new THREE.Vector3(), out = new THREE.Vector3();
  const rnd = (a, b) => a + Math.random() * (b - a); let next = 0, owed = 0, haze = 0;
  const spawn = (p3, size, grow, dur, alpha, vel, tint) => {
    let i = next++ % count; for (let k = 0; k < 10 && P[i].age < 1; k++) i = next++ % count; const p = P[i]; if (p.age < 1) return;
    p.age = 0; p.dur = dur; p.size = size; p.grow = grow; p.ph = rnd(0, 6.28); p.spin = rnd(-.35, .35); p.v.copy(vel);
    iPos.setXYZ(i, p3.x, p3.y, p3.z); iA.setXYZW(i, 0, size, rnd(0, 6.28), rnd(1, 1.5)); iB.setXYZW(i, Math.random(), alpha, tint, 0);
  };
  // i campioni sono ordinati per momento di sfaldamento: indice del primo oltre il valore v
  const first = (s, v) => { let a = 0, b = s.length; while (a < b) { const m = (a + b) >> 1; if (s[m].at < v) a = m + 1; else b = m; } return a; };
  const emit = (beast, centre, R, a, b, n, kind) => {
    const i0 = first(beast.samples, a), i1 = first(beast.samples, b); if (i1 <= i0) return;
    for (; n > 0; n--) {
      beast.posed(beast.samples[i0 + Math.floor(Math.random() * (i1 - i0))], at);
      at.x += rnd(-.04, .04) * R; at.y += rnd(-.04, .04) * R; out.copy(at).sub(centre).divideScalar(R).multiplyScalar(R * (kind ? .03 : rnd(.06, .16))); out.y += R * rnd(.01, .07);
      if (kind) spawn(at, R * rnd(.26, .42), R * .26, rnd(1.2, 2), rnd(.2, .34), out, .5);        // il velo: largo, leggero, sulla pelle ancora intera
      else spawn(at, R * rnd(.17, .32), R * rnd(.28, .52), rnd(2, 3.8), rnd(.6, .95), out, .25);       // la pelle che diventa fumo
    }
  };
  return {
    mesh,
    clear() { for (const p of P) p.age = 9; for (let i = 0; i < count; i++) iA.setY(i, 0); iA.needsUpdate = true; mesh.visible = false; owed = haze = 0; },
    // gone: fin dove e' arrivato lo sfaldamento (uGone, < -.5 = intero)
    update(dt, camera, beast, centre, R, gone) {
      u.uTime.value = (u.uTime.value + dt) % 600;
      if (gone > -.5 && gone < 1.19 && dt > 0 && u.uAtlas.value) {
        owed = Math.min(30, owed + dt * (count / 2.6)); haze = Math.min(6, haze + dt * 30);
        const n = Math.floor(owed), h = Math.floor(haze); owed -= n; haze -= h;
        emit(beast, centre, R, gone - .09, gone + .07, n, 0); emit(beast, centre, R, gone + .1, gone + .28, h, 1);
      }
      let live = 0;
      for (let i = 0; i < count; i++) {
        const p = P[i]; if (p.age >= 1) { if (iA.getY(i)) iA.setY(i, 0); continue; } live++; p.age += dt / p.dur;
        const x = iPos.getX(i), y = iPos.getY(i), z = iPos.getZ(i), t = u.uTime.value * 1.3 + p.ph, a = R * (.02 + .06 * p.age), slow = Math.exp(-dt * .8);
        p.v.multiplyScalar(slow); p.v.y += R * .012 * dt;
        iPos.setXYZ(i, x + (p.v.x + Math.sin(t + y * .7) * a) * dt, y + (p.v.y + Math.cos(t * .8 + x * .9) * a * .6) * dt, z + (p.v.z + Math.cos(t + x * .5) * a) * dt);   // riccioli
        iA.setX(i, Math.min(1, p.age)); iA.setY(i, p.size + p.grow * (1 - Math.exp(-2.2 * p.age))); iA.setZ(i, iA.getZ(i) + p.spin * dt);
      }
      mesh.visible = live > 0 && !!u.uAtlas.value; iPos.needsUpdate = iA.needsUpdate = iB.needsUpdate = true;
    },
    dispose() { g.dispose(); quad.dispose(); mesh.material.dispose(); parent.remove(mesh); },
  };
}
