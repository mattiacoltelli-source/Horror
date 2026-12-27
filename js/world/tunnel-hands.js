// LE MANI DEL MURO nel tunnel: poche, sotto la seconda lampada, sulla parete di fronte alla nicchia votiva.
import { W, LAMPS } from './tunnel.js';
import { createWallHands, scatterHands } from './wall-hands.js';

export async function createTunnelHands({ tunnel, bricks, lamp, low = false }) {
  const z0 = -14, a = (z) => z0 - z, zl = LAMPS[1];   // tratto libero tra due costoloni, sotto i tubi: niente scritte da coprire
  const wall = tunnel.children.find((o) => o.isMesh && o.material === bricks);
  const hands = scatterHands({ area: [a(-14.55), a(-19.05), .42, 1.24], count: low ? 7 : 10, seed: 4, minGap: .44, scale: [.98, 1.14], focus: [a(zl), 2.1], poses: ['protesa', 'artiglio', 'tesa', 'protesa', 'aggrappata', 'pendente'] });
  for (const h of hands) if (!['aggrappata', 'pendente'].includes(h.pose)) h.life = 'vigile';
  hands.reduce((p, h) => (h.a > p.a ? h : p)).from = 'abbandonata';   // l'ultima, accanto al costolone: pende finche' non ti avvicini
  for (const [seed, da, y] of [[21, .22, .45], [72, 0, .85], [55, .75, .44]]) { const h = hands.find((o) => o.seed === seed); if (h) { h.a += da; h.y = y; } }   // in fila, viste da lontano, sembravano un braccio solo
  return createWallHands({ parent: tunnel, wall: { mesh: wall, o: [-W, 0, z0], r: [0, 0, -1], n: [1, 0, 0] }, hands, material: bricks, fixed: true, drop: .30, pale: 1.25, cold: .9, crack: .55, floor: 0, low,
    key: (v) => { tunnel.localToWorld(v.set(0, 2.75, zl)); return .2 + .65 * (lamp()?.level ?? 1); } });
}
