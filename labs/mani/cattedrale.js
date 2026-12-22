// Parete fitta della cattedrale: una quarantina di braccia strette nella pietra, luce fredda da una finestra alta in fondo a destra, ombre lunghe in diagonale. Una luce del gioco fa da luna: nessuna luce in piu'
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';
import { TILES } from '../../js/world/materials.js';
import { createStoneWalls } from '../../js/world/stone-walls.js';
import { H, noise } from '../../js/world/ruined-pillars.js';
import { createWallHands, scatterHands } from '../../js/world/wall-hands.js';

const W = 6.4, L = 9.6, T = 6.6, K = .31, MOON = [2.9, 6.6, -6.9];   // K: le pietre della torre rimpicciolite, due mani di larghezza
export async function build({ scene, lights, mats, plane, low, seed, base }) {
  scene.background.setHex(0x05070a); lights.setLamps([MOON, [2.2, 4.4, -1.2]], 9, 0xb4c4da); lights.lamps.forEach((l) => { l.mode = 'steady'; }); lights.lamps[1].mode = 'ext'; lights.lamps[1].ext = .10; scene.traverse((l) => { if (l.isPointLight) { l.distance = 34; l.decay = 1.25; } }); lights.grade({ fog: 0x05070a, hemi: [0x475364, 0x151412, .42], density: .052 });
  const cold = mats.stone.clone(); cold.color.setHex(0x66686a); cold.normalScale.set(1.9, 1.9); cold.roughness = .8;
  const face = { name: 'navata', o: [-W / 2, 0, 0], r: [0, 0, -1], n: [1, 0, 0] };
  const stones = createStoneWalls({ mats: { tstone: cold, tplaster: mats.tplaster }, h: T / K, dark: .92, farY: 2.9 / K, seed: 11, walls: [{ ...face, o: [-W / 2 / K, 0, 0], len: L / K }] }); stones.scale.setScalar(K); scene.add(stones); await stones.userData.ready;
  // umido, muffa e colature: scuriscono e tingono le pietre a macchie, senza texture nuove
  for (const m of stones.children) { const p = m.geometry.attributes.position, c = m.geometry.attributes.color, q = m.geometry.attributes.normal; for (let i = 0; i < p.count; i++) { const y = p.getY(i) * K, z = p.getZ(i) * K, wet = noise(z * .55, y * .4, 3.1), run = noise(z * 3.2, y * .35, 8.4), moss = Math.max(0, noise(z * .9 + 5, y * .8, 6.6) + run * .35 - .72) * 1.7, k = (.05 + 1.05 * wet * wet + .42 * run * run) * (.8 + .4 * H(Math.round(z * 2), Math.round(y * 4), 5)); if (q.getX(i) > .85) { const l = Math.hypot(q.getX(i) + 2, q.getY(i), q.getZ(i)); q.setXYZ(i, (q.getX(i) + 2) / l, q.getY(i) / l, q.getZ(i) / l); }
    c.setXYZ(i, c.getX(i) * k * (1 - .16 * moss), c.getY(i) * k * (1 + .05 * moss), c.getZ(i) * k * (1 - .42 * moss)); } }
  const back = plane(L, T, cold, TILES.stone, .025, [-W / 2 - .032, T / 2, -L / 2], [0, Math.PI / 2, 0]);
  plane(W + 6, L + 1, mats.floorA, TILES.floorA, .15, [2.8, 0, -L / 2], [-Math.PI / 2, 0, 0]); plane(W + 6, T + 3, cold, [1.6, 1.6], .20, [2.8, T / 2 + 1, -L], [0, 0, 0]);
  // modanature spezzate e fasci di colonne: stessa pietra, un disegno solo
  const parts = [], stone = (g, u, v, shade) => { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, c = [], t = []; g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = shade * (.55 + .8 * noise(x * 3, y * 3, z * 3)); c.push(k, k, k); t.push((Math.abs(n.getX(i)) > .6 ? z : x + z) * u, (Math.abs(n.getY(i)) > .7 ? x : y) * v); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); parts.push(g); };
  const profile = [[0, -.075], [.035, -.07], [.045, -.035], [.075, -.02], [.09, .02], [.12, .03], [.12, .065], [0, .085]], BEAMS = [[.55, 2.2, 3.05], [2.75, 4.9, 3.03], [5.15, 7.9, 3.05], [8.2, 9.1, 3.04]];
  for (const [a, b, y] of BEAMS) { const n = Math.round((b - a) / .11), g = new THREE.BufferGeometry(), p = [], ix = [], m = profile.length; for (let i = 0; i <= n; i++) for (let j = 0; j < m; j++) { const [d, h] = profile[j], end = i === 0 || i === n ? .5 + .5 * H(i, j, 7) : 1, q = (H(i, j, 5) - .5) * .012; p.push(-W / 2 - .02 + (d * end + q) * (1 - .35 * (H(i, 3, 9) > .86)), y + h + q, -(a + (b - a) * i / n)); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const k = i * m + j; ix.push(k, k + m, k + 1, k + 1, k + m, k + m + 1); } for (const e of [0, n]) for (let j = 1; j < m - 1; j++) ix.push(...(e ? [e * m, e * m + j + 1, e * m + j] : [0, j, j + 1])); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); stone(g, .7, .7, .55); }
  for (const z of [.02, -L + .1]) for (const [x, dz, r] of [[.10, 0, .26], [.36, .20, .13], [.36, -.20, .13], [.12, .36, .10], [.12, -.36, .10]]) { const g = new THREE.CylinderGeometry(r, r, T, low ? 8 : 14, 16, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = Math.abs((y * 2.4) % 1) < .08 ? .97 : 1; p.setXYZ(i, p.getX(i) * k - W / 2 + x, y + T / 2, p.getZ(i) * k + z + dz); } stone(g, .6, .6, .5); }
  const solid = new THREE.Mesh(mergeGeometries(parts), cold); solid.name = 'modanature'; scene.add(solid);
  // finestre a sesto acuto: solo il chiarore, la luce vera viene dalla lampada fredda
  const lancet = new THREE.Shape(); lancet.moveTo(-.34, 0); lancet.lineTo(.34, 0); lancet.lineTo(.34, 1.9); lancet.quadraticCurveTo(.30, 2.5, 0, 2.85); lancet.quadraticCurveTo(-.30, 2.5, -.34, 1.9); const glow = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  for (const x of [.6, 1.7, 2.8]) { const G = new THREE.ShapeGeometry(lancet, 8), gp = G.attributes.position; G.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: gp.count }, (_, i) => { const k = .05 + .30 * (gp.getY(i) / 2.85) ** 1.5; return [k * .74, k * .9, k * 1.15]; }).flat(), 3)); const g = new THREE.Mesh(G, glow); g.position.set(x, 3.7, -L + .02); scene.add(g); for (const o of [-.12, .12]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(.025, 2.7, .03), new THREE.MeshBasicMaterial({ color: 0x07090c })); bar.position.set(x + o, 5, -L + .04); scene.add(bar); } }
  const hands = scatterHands({ area: [.75, L - .75, .62, 4.9], count: low ? 34 : 48, seed: seed + 4, minGap: .57, scale: [1.12, 1.46], watch: .3, poses: ['protesa', 'protesa', 'artiglio', 'protesa', 'pendente', 'tesa', 'artiglio', 'aggrappata'], avoid: BEAMS.map(([a, b, y]) => [(a + b) / 2, y, b - a, .02]) });
  const key = (v) => { v.set(...MOON); return 1; };
  const t0 = performance.now(), set = await createWallHands({ parent: scene, wall: { ...face, mesh: [stones.children.find((m) => m.name === 'pietre-navata'), back] }, hands, material: cold, base, key, fixed: true, drop: .36, low, floor: 0, tone: .24, pale: 1.4, uvScale: .9 }); globalThis.__prep = performance.now() - t0;
  return { sets: [set], bounds: [-W / 2 + .75, W / 2, -L + .8, -.4], start: [.9, 1.6, -1.0, .72, .20], dark: true };
}
