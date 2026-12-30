// L'altra realta' del primo portale: il quartiere bruciato (quello di labs/patibolo), di notte: nebbia fitta, due gocce, torcia, braci.
// Si carica solo quando serve (import dinamico): le altre versioni non scaricano niente.
import * as THREE from 'three';
import { createWornArch } from '../world/worn-arch.js';
import { createBoia } from '../world/boia/boia.js';
import { portalMask } from './realm-portal.js';
import { createFireColossus, COLOSSUS_ON } from './fire-colossus.js';

const AT = { x: 25, z: 0 };   // in mezzo alla via, poco oltre il passaggio dalla piazza; si esce guardando verso la chiesa
const WAIT = { x: 42.2, y: 1.2, z: -1.6 }, STEPS = 2.8, MELT = 3.4;   // il boia, in piedi sul patibolo accanto al cappio; dopo quanti metri dall'arco svanisce, e in quanti secondi non si vede piu'

const INFERNO_ON = new URLSearchParams(globalThis.location?.search ?? '').get('incendi') !== '0';   // ?incendi=0: solo braci, senza fiamme
export async function createRealmQuartiere({ renderer, stone, door, audio, player, low }) {
  const [{ createVillaggio, skyEnvironment }, { createSuono }, { createNebbia }] = await Promise.all([import('../../labs/patibolo/villaggio.js'), import('../../labs/patibolo/suono.js'), import('../../labs/patibolo/nebbia.js')]);
  const town = createVillaggio({ low, night: true, far: false, colosso: COLOSSUS_ON, inferno: INFERNO_ON }); await town.ready;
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
  const wall = B.finish(); scene.add(wall);
  const arch = createWornArch({ stone, side: -1, wallX: -AT.x, centerZ: AT.z, radius: hw, spring: door.spring, seed: 47, reference: true }); scene.add(arch); await arch.ready;
  arch.traverse((o) => o.material?.color.multiplyScalar(.55));   // i materiali dell'arco sono suoi: di qua sta al buio
  const nebbia = createNebbia(); for (const o of [town.group, wall, arch]) nebbia.apply(o);
  const mask = portalMask(door, AT.x, AT.z, 1); scene.add(mask);
  // la torcia in mano, come nel tunnel
  const torch = new THREE.SpotLight(0xfff1d6, 36, 26, .64, 1, 1.3); scene.add(torch, torch.target);
  const ahead = new THREE.Vector3();

  // si cammina solo fra le case: la via, la piazzetta, il vicolo e il sagrato. Oltre non c'e' niente, e non ci si arriva
  const AREAS = [[AT.x - .05, 34, -3.1, 3.1], [34, 49.7, -7.6, 7.6], ...(COLOSSUS_ON ? [] : [[49.7, 56, 2.1, 4.9], [56, 60.1, -3, 7]])];   // col colosso il vicolo accanto alla sua casa e' ostruito
  const inside = (px, pz) => AREAS.some(([x0, x1, z0, z1]) => px >= x0 && px <= x1 && pz >= z0 && pz <= z1);
  const hit = (px, pz) => town.solids.some(([x0, x1, z0, z1]) => px > x0 - .3 && px < x1 + .3 && pz > z0 - .3 && pz < z1 + .3);
  const free = (px, pz) => inside(px, pz) && !hit(px, pz) && (px > AT.x + .3 || Math.abs(pz - AT.z) < hw - .18);

  // il boia aspetta in piedi sul patibolo, appoggiato alla spada: una sagoma nella foschia. Fai pochi passi e se ne va nel fumo
  let boia = createBoia({ glow: 0x0a0a0a }); boia.group.name = 'boia-patibolo'; boia.group.position.set(WAIT.x, WAIT.y, WAIT.z); boia.group.rotation.y = -Math.PI / 2; scene.add(boia.group);
  try {
    await boia.ready; boia.fog = .62; boia.lit = [.5, .6, .75]; boia.dim = [.3, 30]; boia.light = 1.6; boia.order = 1; boia.play('lean');
    for (let i = 0; i < 90; i++) boia.update(1 / 30);
  } catch (error) { console.warn('boia al patibolo non disponibile', error); scene.remove(boia.group); boia = null; }

  const suono = createSuono(town.fires, () => audio.bus());
  const move = (px, pz, fromX, fromZ) => { const nx = free(px, fromZ) ? px : fromX; return [nx, free(nx, pz) ? pz : fromZ]; };   // si scivola lungo i muri: un asse alla volta
  const colosso = COLOSSUS_ON ? createFireColossus({ parent: scene, town, player, audio, low, move }) : null; await colosso?.ready;
  let gone = null;   // da quanti secondi il boia non si vede piu'
  let level = 0, on = false, time = 0, stare = 0, seen = false;
  // lo sguardo incontra il boia: e' al centro di quello che guardi, e se sei ancora nel tunnel la linea passa davvero dal vano
  const head = new THREE.Vector3(), sight = new THREE.Vector3();
  const meets = (eye) => {
    head.set(WAIT.x, WAIT.y + 1.45, WAIT.z); sight.copy(head).sub(eye.position);
    if (ahead.angleTo(sight) > .2) return false;
    for (const px of [AT.x - 1.2, AT.x]) {   // le due facce del vano
      if (eye.position.x >= px) continue;
      const k = (px - eye.position.x) / sight.x; if (Math.abs(eye.position.z + sight.z * k - AT.z) > hw || eye.position.y + sight.y * k > door.spring + hw) return false;
    }
    return true;
  };
  return {
    scene, mask, suono, arrive: AT, exposure: 1.22, speed: 1.6,
    get boia() { return boia; }, colosso, warm(v) { colosso?.warm(v); }, get expelled() { return !!colosso?.expelled; },
    get seen() { return seen; },
    // camera: per l'aria e le luci del posto; eye: da dove si guarda (la torcia parte da li', anche attraverso l'arco)
    update(dt, camera, eye = camera) {
      time += dt; town.update(dt, camera); scene.fog.density = town.fog.density0;
      ahead.set(0, 0, -1).applyQuaternion(eye.quaternion);
      torch.position.set(.14, -.12, .65).applyQuaternion(eye.quaternion).add(eye.position); torch.target.position.copy(eye.position).addScaledVector(ahead, 4); torch.target.updateMatrixWorld();
      torch.intensity = 36 * (.95 + .05 * Math.sin(time * 13) * Math.sin(time * 4.7));
      nebbia.update(dt, torch.intensity / 36);
      suono.update(dt, camera);
      if (boia && !boia.gone) {
        if (on && eye.position.x > AT.x + STEPS) { boia.dissolve(); gone ??= -MELT; } boia.update(dt);
        if (!seen && dt > 0) { stare = meets(eye) ? stare + dt : 0; seen = stare > .2; }
      } else if (!boia && on && eye.position.x > AT.x + STEPS) gone ??= 0;
      if (on && gone !== null) gone += dt;
      colosso?.update(dt, eye, on, gone);
    },
    move,
    floor: town.floor,
    enter() { on = true; suono.start(); suono.setFlames(false); suono.setRain(.15); suono.level(1); },
    // chi torna indietro da solo lo fa ricominciare: al prossimo ingresso si aspetta di nuovo
    leave() { on = false; suono.level(level); colosso?.reset(); if (gone !== null) gone = 0; },
    // dal tunnel: davanti al vano si comincia a sentire il vento di la'
    near(k) { if (on) return; const v = k * k * .45; if (Math.abs(v - level) < .01) return; level = v; if (v > 0) { suono.start(); suono.setRain(.15); } suono.level(v); },
  };
}
