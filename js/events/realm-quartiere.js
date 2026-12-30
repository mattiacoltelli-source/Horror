// L'altra realta' del primo portale: il quartiere bruciato (lo stesso di labs/patibolo), a fiamme spente, con vento e braci.
// Si carica solo quando serve (import dinamico): le altre versioni non scaricano niente.
import * as THREE from 'three';
import { createWornArch } from '../world/worn-arch.js';
import { portalMask } from './realm-portal.js';

const AT = { x: 25, z: 0 };   // in mezzo alla via, poco oltre il passaggio dalla piazza; si esce guardando verso la chiesa

export async function createRealmQuartiere({ renderer, stone, door, audio, low }) {
  const [{ createVillaggio, skyEnvironment }, { createSuono }] = await Promise.all([import('../../labs/patibolo/villaggio.js'), import('../../labs/patibolo/suono.js')]);
  const town = createVillaggio({ low }); await town.ready;
  town.setRain(false); town.setFlames(false);
  const scene = new THREE.Scene(); scene.name = 'quartiere'; scene.add(town.group); scene.fog = town.fog; town.fog.density0 = town.fog.density;
  scene.environment = skyEnvironment(renderer, town); scene.environmentIntensity = .45;

  // l'arco dalla parte di qua: un rudere di pietra in piedi in mezzo alla via
  const hw = door.w / 2, B = town.kit.builder(), x = AT.x - .27;
  B.burnt(() => {
    for (const s of [-1, 1]) {
      // pilastro a conci sfalsati, contrafforte basso e moncone che si sfalda in cima
      for (let k = 0, y = 0; k < 6; k++) { const h = .44, wide = .62 + (k % 2 ? .1 : 0) + (k < 1 ? .16 : 0); B.box('pietra', .46 + (k % 3) * .02, h - .015, wide, x, y + h / 2, AT.z + s * (hw + wide / 2)); y += h; }
      B.box('pietra', .44, .5, .5, x, 2.89, AT.z + s * (hw + .33), { rz: s * .03 }); B.box('pietra', .4, .34, .3, x, 3.3, AT.z + s * (hw + (s > 0 ? .2 : .42)), { ry: s * .2 });
      B.box('pietra', .34, .24, .34, x + .34, .12, AT.z + s * (hw + .55), { ry: s * .6 }); B.box('pietra', .24, .16, .26, x + .55, .08, AT.z + s * (hw + .2), { ry: -s });
    }
    B.box('pietra', .44, .78, door.w, x, 2.54, AT.z); B.box('pietra', .4, .3, .7, x, 3.06, AT.z - .3, { rz: .04 }); B.box('pietra', .36, .24, .3, x, 3.3, AT.z - .5, { ry: .3 });
    B.box('pietra', .06, 2.2, door.w, AT.x - .5, 1.1, AT.z);   // il dorso: da dietro e' un muro
  });
  scene.add(B.finish());
  const arch = createWornArch({ stone, side: -1, wallX: -AT.x, centerZ: AT.z, radius: hw, spring: door.spring, seed: 47, reference: true }); scene.add(arch); await arch.ready;
  const mask = portalMask(door, AT.x, AT.z, 1); scene.add(mask);

  // dove non si passa: i muri del quartiere e i due pilastri dell'arco
  const hit = (list, r, px, pz) => list.some(([x0, x1, z0, z1]) => px > x0 - r && px < x1 + r && pz > z0 - r && pz < z1 + r);
  const piers = [-1, 1].map((s) => [AT.x - .55, AT.x, ...[AT.z + s * hw, AT.z + s * (hw + .62)].sort((a, b) => a - b)]).concat([[AT.x - .55, AT.x - .45, AT.z - hw, AT.z + hw]]);
  const free = (px, pz) => !hit(town.solids, .3, px, pz) && !hit(piers, .18, px, pz);

  const suono = createSuono(town.fires, () => audio.bus());
  let level = 0, on = false;
  return {
    scene, mask, suono, arrive: AT, exposure: 1.38, speed: 1.6,
    update(dt, camera) {
      town.update(dt, camera); scene.fog.density = town.fog.density0;
      suono.update(dt, camera);
    },
    move(px, pz, fromX, fromZ) {   // si scivola lungo i muri: un asse alla volta
      const nx = free(px, fromZ) ? px : fromX;
      return [nx, free(nx, pz) ? pz : fromZ];
    },
    floor: town.floor,
    enter() { on = true; suono.start(); suono.setFlames(false); suono.level(1); },
    leave() { on = false; suono.level(level); },
    // dal tunnel: davanti al vano si comincia a sentire il vento di la'
    near(k) { if (on) return; const v = k * k * .45; if (Math.abs(v - level) < .01) return; level = v; if (v > 0) suono.start(); suono.level(v); },
  };
}
