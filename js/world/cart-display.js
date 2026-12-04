import * as THREE from 'three';

// Setup only. Alternate pistol meshes must not determine its apparent scale.
export function visiblePropBounds(root, box = new THREE.Box3()) {
  root.updateMatrixWorld(true); box.makeEmpty();
  root.traverseVisible((mesh) => { if (mesh.isMesh) box.expandByObject(mesh, true); });
  return box;
}

// Measured deck of the existing cart.glb at its authored 0.97 m room height.
// Its handles/rim reach 0.97 m; objects rest on the lower wooden deck.
export const CART_DECK_Y = .90568;
export function placeCartDisplay(root, { x, z, yaw = 0, pitch = 0, roll = 0, length, height }) {
  const box = visiblePropBounds(root), size = box.getSize(new THREE.Vector3());
  root.scale.multiplyScalar(height == null ? length / Math.max(size.x, size.y, size.z) : height / size.y);
  root.rotation.set(pitch, yaw, roll, 'YXZ');
  visiblePropBounds(root, box);
  const center = box.getCenter(new THREE.Vector3());
  root.position.add(new THREE.Vector3(x - center.x, CART_DECK_Y + .001 - box.min.y, z - center.z));
  root.userData.supportHeight = CART_DECK_Y;
  return root;
}
