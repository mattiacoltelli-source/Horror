// Keep the authored wood/leather and metal masks. The imported ORM already
// supplies metalnessFactor, so this tint adds no texture lookup or render pass.
export function finishWeaponMetal(root) {
  const materials = new Map();
  root.traverse(mesh => {
    if (!mesh.isMesh || !mesh.visible) return;
    const finish = source => {
      if (materials.has(source)) return materials.get(source);
      const material = source.clone();
      material.roughness = Math.max(.78, material.roughness ?? 1);
      material.envMapIntensity = Math.min(.25, material.envMapIntensity ?? 1);
      material.emissive?.setScalar(0);
      material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
           diffuseColor.rgb *= mix(1.0, 0.32, smoothstep(0.15, 0.7, metalnessFactor));`
        );
      };
      material.customProgramCacheKey = () => 'worn-weapon-metal-v1';
      material.userData.weaponMetal = true;
      materials.set(source, material);
      return material;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(finish) : finish(mesh.material);
  });
}
