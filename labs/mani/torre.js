// Corridoio di prova: pietre della torre a sinistra e in fondo, mattoni a destra; 13 mani, tutte le pose
import { TILES } from '../../js/world/materials.js';
import { createStoneWalls } from '../../js/world/stone-walls.js';
import { createWallHands, scatterHands } from '../../js/world/wall-hands.js';
export async function build({ scene, lights, mats, plane, low, seed, base }) {
  const W = 3.4, L = 9, Hh = 4;
  lights.setLamps([[0, 3.5, -2.2], [0, 3.5, -7]], .55, 0xffc890); lights.grade({ fog: 0x060504, hemi: [0x2a2622, 0x0c0906, .5], density: .055 });
  plane(W + .2, L, mats.floorA, TILES.floorA, .6, [0, 0, -L / 2], [-Math.PI / 2, 0, 0]); plane(W + .2, L, mats.stone, TILES.stone, .3, [0, Hh, -L / 2], [Math.PI / 2, 0, 0]); plane(W + .2, Hh, mats.brick, TILES.brick, .5, [0, Hh / 2, 0], [0, Math.PI, 0]);
  const brick = plane(L, Hh, mats.brick, TILES.brick, .55, [W / 2, Hh / 2, -L / 2], [0, -Math.PI / 2, 0]);
  const FL = { name: 'sinistra', o: [-W / 2, 0, 0], r: [0, 0, -1], n: [1, 0, 0], len: L }, FB = { name: 'fondo', o: [-W / 2, 0, -L], r: [1, 0, 0], n: [0, 0, 1], len: W }, FR = { o: [W / 2, 0, 0], r: [0, 0, -1], n: [-1, 0, 0] };
  const back = [plane(L, Hh, mats.tstone, TILES.tstone, .1, [-W / 2 - .075, Hh / 2, -L / 2], [0, Math.PI / 2, 0]), plane(W + .2, Hh, mats.tstone, TILES.tstone, .1, [0, Hh / 2, -L - .075], [0, 0, 0])];
  const stones = createStoneWalls({ mats, h: Hh, dark: .95, walls: [FL, FB] }); scene.add(stones); await stones.userData.ready;
  const key = (v) => { lights.torch.getWorldPosition(v); return Math.min(1, lights.torch.intensity / 20) * .8 + .1; };
  const mesh = (n) => stones.children.find((m) => m.name === 'pietre-' + n);
  const LEFT = seed ? scatterHands({ area: [1, 8, .7, 2.5], count: 7, seed }) : [
    { a: 1.75, y: 1.50, pose: 'aggrappata', life: 'viva', scale: 1.25, phi: -.35 }, { a: 2.75, y: 1.95, pose: 'pendente', life: 'viva', left: true, scale: 1.16 }, { a: 3.35, y: 1.12, pose: 'artiglio', life: 'viva', scale: 1.30 },
    { a: 4.35, y: 1.62, pose: 'dita', life: 'viva', scale: 1.28 }, { a: 5.05, y: 1.05, pose: 'tesa', life: 'ferma', left: true, scale: 1.10 }, { a: 5.55, y: 2.12, pose: 'aggrappata', life: 'viva', left: true, scale: 1.22, phi: -2.5 }, { a: 7.0, y: 1.45, pose: 'implorante', life: 'viva', scale: 1.18 }];
  const RIGHT = seed ? scatterHands({ area: [1.2, 8, .7, 2.4], count: 4, seed: seed + 50 }) : [{ a: 2.4, y: 1.42, pose: 'pendente', life: 'vigile', scale: 1.23 }, { a: 4.6, y: 1.75, pose: 'dita', life: 'viva', left: true, scale: 1.28 }, { a: 5.7, y: 1.2, pose: 'tesa', life: 'viva', scale: 1.16 }];
  const BACK = [{ a: 1.12, y: 1.62, pose: 'aggrappata', life: 'viva', scale: 1.28, phi: -.5 }, { a: 2.15, y: 1.42, pose: 'tesa', life: 'vigile', left: true, scale: 1.30 }, { a: 1.62, y: 2.35, pose: 'pendente', life: 'viva', scale: 1.18 }];
  const add = (wall, hands, o) => createWallHands({ parent: scene, wall, hands, base, key, low, floor: 0, ...o });
  const sets = await Promise.all([add({ ...FL, mesh: [mesh('sinistra'), back[0]] }, LEFT), add({ ...FB, mesh: [mesh('fondo'), back[1]] }, BACK), add({ ...FR, mesh: brick }, RIGHT, { tone: .5, uvScale: 1 })]);
    return { sets, bounds: [-W / 2 + .4, W / 2 - .4, -L + .4, -.35], start: [0, 1.6, -.7, 0, -.04] };
}
