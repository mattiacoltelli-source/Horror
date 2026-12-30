// LO SCUDO DA AVAMBRACCIO della Valchiria, sul braccio senza ascia: bracciale con rune e piccola lama ricurva sopra il dorso della mano.
// Forma e pittura vengono dal disegno (scudo.webp, scudo_e.webp: rune che brillano). Origine al polso, +Y verso il gomito, +Z verso l'esterno.
import * as THREE from 'three';

const W = 880, H = 1960, K = .000204, AXIS = 455, WRIST = 1345;   // misure del disegno: metri per punto, mezzeria e polso
const { clamp } = THREE.MathUtils;

// una lamiera: griglia sul pezzo di disegno [y0, y1], piegata da depth(x, y)
function plate(y0, y1, depth, material, offset) {
  const g = new THREE.PlaneGeometry(1, 1, 24, 40), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const px = (p.getX(i) + .5) * W, py = y0 + (.5 - p.getY(i)) * (y1 - y0), x = (px - AXIS) * K, y = (WRIST - py) * K;
    p.setXYZ(i, x, y, depth(x, y) - offset); uv.setXY(i, px / W, 1 - py / H);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material); m.frustumCulled = false; m.castShadow = true; return m;
}

export function createBracer(map, glow) {
  const group = new THREE.Group(); group.name = 'scudo';
  const face = new THREE.MeshStandardMaterial({ map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 1.7, alphaTest: .5, metalness: .55, roughness: .45 });
  const edge = new THREE.MeshStandardMaterial({ map, color: 0x55565c, alphaTest: .5, metalness: .6, roughness: .55, side: THREE.DoubleSide });
  // il bracciale avvolge l'avambraccio (piu' largo al gomito) e lo scudo al centro e' bombato
  const guard = (x, y) => .047 + clamp(y / .26, 0, 1) * .012 - x * x / .11 + .016 * clamp(1 - (x / .065) ** 2 - ((y - .135) / .1) ** 2, 0, 1);
  const blade = (x, y) => .047 + clamp(-y / .12, 0, 1) * .002 - Math.abs(x - .002) * .18;
  for (const [y0, y1, depth] of [[0, 1356, guard], [1356, H, blade]]) {
    const layers = depth === guard ? 6 : 4;
    group.add(plate(y0, y1, depth, face, 0));
    for (let i = 1; i < layers; i++) group.add(plate(y0, y1, depth, edge, i * (depth === guard ? .0022 : .0012)));   // lo spessore
  }
  return group;
}
