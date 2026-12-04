// The same industrial fixture should read as frosted glass in every room.
// Reuse the morgue treatment: no extra light, geometry, texture or render pass.
export function sealLampDiffuser(root) {
  const copies = new Map();
  const opaque = (material) => {
    if (material.name !== 'hanging_industrial_lamp_glass') return material;
    if (!copies.has(material)) {
      const copy = material.clone();
      copy.transmission = 0; copy.transparent = false; copy.opacity = 1;
      copy.depthWrite = copy.depthTest = true; copy.roughness = Math.max(.65, copy.roughness);
      copy.needsUpdate = true; copies.set(material, copy);
    }
    return copies.get(material);
  };
  root.traverse((mesh) => {
    if (mesh.isMesh) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(opaque) : opaque(mesh.material);
  });
  return root;
}
