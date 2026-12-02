// Eighteen distant tongues, in one draw. Anchors lie on the molten/crust
// boundary of the existing lava map; actual terrain triangles supply height.
import * as THREE from 'three';
import { createFireTongues } from './fire-tongues.js';

export function createLavaFire({ terrainGeometry, fields, x, z, reduced = false }) {
  const anchors = [], phases = [], shapes = [];
  const edgeUV = [[.18514,.82008],[.5528,.70],[.43155,.60365],[.62581,.37940],[.76923,.28],[.78879,.16167]];
  const support = new THREE.Mesh(terrainGeometry), ray = new THREE.Raycaster();
  support.updateMatrixWorld(true); ray.ray.direction.set(0, -1, 0);
  fields.forEach(([ox, oz, width, depth, angle], field) => {
    const c = Math.cos(angle), s = Math.sin(angle);
    edgeUV.forEach(([tu, tv], i) => {
      const u = field === 1 ? 1 - tu : tu, v = field === 2 ? 1 - tv : tv;
      const dx = (u - .5) * width, dz = (v - .5) * depth;
      const wx = x + ox + dx * c - dz * s, wz = z + oz + dx * s + dz * c;
      ray.ray.origin.set(wx, 100, wz); const hit = ray.intersectObject(support)[0];
      if (!hit) return;
      anchors.push(wx, hit.point.y + .013, wz); phases.push((field * edgeUV.length + i) * 2.39996);
      shapes.push(.46 + ((i * 3 + field) % 5) * .075, .40 + ((i + field * 2) % 4) * .075);
    });
  });
  support.material.dispose();
  return createFireTongues({anchors,phases,shapes,reduced});
}
