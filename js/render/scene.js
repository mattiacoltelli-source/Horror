// Le stanze inattive sono radici nascoste della scena. Aggiorna una sola volta
// le radici visibili, inclusi i loro figli nascosti usati dagli effetti/specchi.
// I render annidati riutilizzano queste matrici, con le proprie camere.
export function updateVisibleWorldMatrices(scene) {
  scene.matrixWorldAutoUpdate = false;
  if (scene.matrixAutoUpdate) scene.updateMatrix();
  if (scene.parent) scene.matrixWorld.multiplyMatrices(scene.parent.matrixWorld, scene.matrix);
  else scene.matrixWorld.copy(scene.matrix);
  scene.matrixWorldNeedsUpdate = false;
  for (const child of scene.children) if (child.visible) child.updateMatrixWorld(true);
}

// compile(scene) attraversa anche le stanze nascoste. La vista limitata ai soli
// oggetti visibili evita di compilare l'intero gioco con le luci della stanza
// corrente. Il terzo argomento conserva luci, nebbia e ambiente della scena vera.
export const yieldPreparation = () => globalThis.scheduler?.yield ? globalThis.scheduler.yield() : new Promise(resolve => setTimeout(resolve, 0));

export function createScenePreparation(renderer, scene, camera) {
  let pending = null;
  const uploaded = new WeakMap();
  const texture = (t, textures) => {
    if (!t?.isTexture || t.isRenderTargetTexture || t.isCubeTexture || t.isVideoTexture || !t.image || t.image.complete === false) return;
    if (uploaded.get(t) === t.version) return;
    textures.add(t);
  };
  return ({ roots = null, extraRoots = [] } = {}) => {
    if (pending) return pending;
    try {
      const objects = [], textures = new Set();
      const collect = (o) => {
        if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !camera.layers.test(o.layers)) return;
        objects.push(o);
        if (o.isSkinnedMesh && o.skeleton) {
          if (!o.skeleton.boneTexture) o.skeleton.computeBoneTexture();
          texture(o.skeleton.boneTexture, textures);
        }
        for (const mat of [].concat(o.material || [])) {
          for (const value of Object.values(mat)) texture(value, textures);
          if (mat.uniforms) for (const uniform of Object.values(mat.uniforms)) texture(uniform.value, textures);
        }
      };
      const selectedRoots = roots || extraRoots;
      if (!roots) scene.traverseVisible(collect);
      for (const root of selectedRoots.filter(Boolean)) {
        // Ignore only a selected root's hidden flag, never hidden descendants.
        collect(root); for (const child of root.children || []) child.traverseVisible(collect);
      }
      // Non riparentare gli oggetti: il sottoinsieme serve solo alla compilazione.
      const subset = { traverse: (visit) => objects.forEach(visit), traverseVisible() {} };
      const compiled = renderer.compileAsync ? renderer.compileAsync(subset, camera, scene) : renderer.compile(subset, camera, scene);
      // Capture compilation under the caller's current light configuration.
      // Image uploads can then release the main thread without revealing roots.
      pending = (async () => {
        const compilation = Promise.resolve(compiled).catch((e) => console.warn('shader preparation', e));
        for (const t of textures) {
          await yieldPreparation();
          if (uploaded.get(t) !== t.version) { renderer.initTexture(t); uploaded.set(t, t.version); }
        }
        await compilation;
      })().catch((e) => console.warn('texture preparation', e)).finally(() => { pending = null; });
    } catch (e) { console.warn('shader preparation', e); }
    return pending || Promise.resolve();
  };
}
