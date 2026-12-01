// A small recessed iron grate. Frame, bars and dark well share one draw;
// the six gaps are geometric openings, aligned with the smoke's origins.
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';

export const DRAIN_SLOTS = Object.freeze([-.27, -.16, -.05, .05, .16, .27]);
export const DRAIN_ROTATION = -.7;

export function createDrainGrate() {
  const pieces = [], iron = new THREE.Color(0x454947), rust = new THREE.Color(0x70462c), colour = new THREE.Color();
  const add = (geometry, well = false) => {
    const p = geometry.attributes.position, colours = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), grain = .5 + .5 * Math.sin(x * 91 + z * 53);
      if (well) colour.setRGB(.001, .0015, .0015);
      else colour.copy(iron).lerp(rust, Math.max(0, Math.sin(x * 43 - z * 67) - .25) * .55).multiplyScalar(.78 + grain * .32);
      colours.push(colour.r, colour.g, colour.b);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3)); pieces.push(geometry);
  };
  const box = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); add(g); };
  // 72 x 54 cm, only 24 mm above the floor: no obstacle or collision volume.
  box(.72, .02, .045, 0, .014, -.2475);
  box(.72, .02, .045, 0, .014, .2475);
  box(.045, .02, .45, -.3375, .014, 0);
  box(.045, .02, .45, .3375, .014, 0);
  for (let i = 0; i < DRAIN_SLOTS.length - 1; i++)
    box(.025, .02, .46, (DRAIN_SLOTS[i] + DRAIN_SLOTS[i + 1]) / 2, .014, 0);
  // A black bed a little above the existing floor prevents the floor texture
  // from showing through. The open gaps remain below the raised iron bars.
  const well = new THREE.PlaneGeometry(.63, .45); well.rotateX(-Math.PI / 2); well.translate(0, .005, 0); add(well, true);
  const geometry = mergeGeometries(pieces); for (const g of pieces) g.dispose(); geometry.computeBoundingSphere();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .91, metalness: .45 });
  const grate = new THREE.Mesh(geometry, material); grate.name = 'grata-del-fumo'; grate.rotation.y = DRAIN_ROTATION;
  return grate;
}
