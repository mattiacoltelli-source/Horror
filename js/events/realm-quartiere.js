// L'altra realta' del primo portale: il quartiere bruciato (quello di labs/patibolo), di notte: nebbia, pioggia, torcia, braci.
// Si carica solo quando serve (import dinamico): le altre versioni non scaricano niente.
import * as THREE from 'three';
import { createWornArch } from '../world/worn-arch.js';
import { portalMask } from './realm-portal.js';

const AT = { x: 25, z: 0 };   // in mezzo alla via, poco oltre il passaggio dalla piazza; si esce guardando verso la chiesa

export async function createRealmQuartiere({ renderer, stone, door, audio, low }) {
  const [{ createVillaggio, skyEnvironment }, { createSuono }] = await Promise.all([import('../../labs/patibolo/villaggio.js'), import('../../labs/patibolo/suono.js')]);
  const town = createVillaggio({ low, night: true, far: false }); await town.ready;
  town.setRain(true); town.setFlames(false);
  const scene = new THREE.Scene(); scene.name = 'quartiere'; scene.add(town.group); scene.fog = town.fog; town.fog.density0 = town.fog.density;
  scene.environment = skyEnvironment(renderer, town); scene.environmentIntensity = .14;

  // dalla parte da cui si arriva: il muro di cinta in rovina, da una casa all'altra, con l'arco dentro. Di qua non si va oltre, e non si vede cosa c'e' dietro
  const hw = door.w / 2, B = town.kit.builder(), x = AT.x - .27, END = 4.7, TOP = 4.3;
  const rnd = (i) => { const n = Math.sin(i * 91.7) * 43758.5453; return n - Math.floor(n); };
  B.burnt(() => {
    for (const s of [-1, 1]) {
      B.box('pietra', .46, TOP, END - hw, x, TOP / 2, AT.z + s * (hw + (END - hw) / 2));
      B.box('pietra', .34, 2.9, .5, x + .3, 1.45, AT.z + s * (hw + 1.3)); B.box('pietra', .44, .18, .62, x + .3, 2.98, AT.z + s * (hw + 1.3), { rx: s * .04 });   // contrafforti
    }
    B.box('pietra', .46, TOP - 2.17, door.w, x, (TOP + 2.17) / 2, AT.z);
    for (let k = 0, z = -END + .2; z < END; k++) {   // il ciglio crollato
      const w = .3 + rnd(k) * .5, h = .15 + rnd(k + 40) ** 2 * 1.4; B.box('pietra', .36 + rnd(k + 9) * .1, h, w - .03, x, TOP + h / 2 - .04, AT.z + z + w / 2, { ry: (rnd(k + 5) - .5) * .12 }); z += w;
    }
    for (let k = 0; k < 16; k++) { const d = .12 + rnd(k + 70) * .2, s = k % 2 ? 1 : -1; B.box('pietra', d, d * .6, d * 1.2, x + .35 + rnd(k + 2) * .7, d * .2, AT.z + s * (hw + .2 + rnd(k + 13) * 2.4), { ry: rnd(k) * 3, rz: rnd(k + 3) * .3 }); }   // blocchi caduti
  });
  scene.add(B.finish());
  const arch = createWornArch({ stone, side: -1, wallX: -AT.x, centerZ: AT.z, radius: hw, spring: door.spring, seed: 47, reference: true }); scene.add(arch); await arch.ready;
  const mask = portalMask(door, AT.x, AT.z, 1); scene.add(mask);
  // porte e finestre vuote: nere davvero, o la torcia le fa sembrare pannelli lisci
  const hole = new THREE.MeshBasicMaterial({ color: 0x010102 });
  town.group.traverse((o) => { if (o.isMesh && (o.material === town.kit.materials.vuota || o.material === town.kit.materials.buia)) o.material = hole; });
  // la chiesa e' solo una facciata: dentro il portone e le finestre c'e' buio, non il cielo
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(11, 5.7), hole); dark.rotation.y = -Math.PI / 2; dark.position.set(62.6, 2.85, 2); scene.add(dark);
  // la torcia in mano, come nel tunnel
  const torch = new THREE.SpotLight(0xfff1d6, 60, 26, .64, 1, 1.65); scene.add(torch, torch.target);
  const ahead = new THREE.Vector3();

  // si cammina solo fra le case: la via, la piazzetta, il vicolo e il sagrato. Oltre non c'e' niente, e non ci si arriva
  const AREAS = [[AT.x - .05, 34, -3.1, 3.1], [34, 49.7, -7.6, 7.6], [49.7, 56, 2.1, 4.9], [56, 60.1, -3, 7]];
  const inside = (px, pz) => AREAS.some(([x0, x1, z0, z1]) => px >= x0 && px <= x1 && pz >= z0 && pz <= z1);
  const hit = (px, pz) => town.solids.some(([x0, x1, z0, z1]) => px > x0 - .3 && px < x1 + .3 && pz > z0 - .3 && pz < z1 + .3);
  const free = (px, pz) => inside(px, pz) && !hit(px, pz) && (px > AT.x + .3 || Math.abs(pz - AT.z) < hw - .18);

  const suono = createSuono(town.fires, () => audio.bus());
  let level = 0, on = false, time = 0;
  return {
    scene, mask, suono, arrive: AT, exposure: 1.22, speed: 1.6,
    // camera: per l'aria e le luci del posto; eye: da dove si guarda (la torcia parte da li', anche attraverso l'arco)
    update(dt, camera, eye = camera) {
      time += dt; town.update(dt, camera); scene.fog.density = town.fog.density0;
      ahead.set(0, 0, -1).applyQuaternion(eye.quaternion);
      torch.position.set(.14, -.12, .1).applyQuaternion(eye.quaternion).add(eye.position); torch.target.position.copy(eye.position).addScaledVector(ahead, 4); torch.target.updateMatrixWorld();
      torch.intensity = 60 * (.95 + .05 * Math.sin(time * 13) * Math.sin(time * 4.7));
      suono.update(dt, camera);
    },
    move(px, pz, fromX, fromZ) {   // si scivola lungo i muri: un asse alla volta
      const nx = free(px, fromZ) ? px : fromX;
      return [nx, free(nx, pz) ? pz : fromZ];
    },
    floor: town.floor,
    enter() { on = true; suono.start(); suono.setFlames(false); suono.setRain(1); suono.level(1); },
    leave() { on = false; suono.level(level); },
    // dal tunnel: davanti al vano si comincia a sentire il vento di la'
    near(k) { if (on) return; const v = k * k * .45; if (Math.abs(v - level) < .01) return; level = v; if (v > 0) { suono.start(); suono.setRain(1); } suono.level(v); },
  };
}
