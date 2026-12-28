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

// Cio' che e' gia' stato compilato e disegnato una volta nelle stesse condizioni (luci, nebbia, ambiente, materiale, geometria) non si rifa':
// le stanze si preparano a strati e ripassano sugli stessi oggetti. Un dispose() (stanza liberata) cambia la generazione, e l'oggetto torna da fare.
const settledDraws = new WeakMap(), generations = new WeakMap();
const generation = r => {
  if (!r) return 0;
  if (!generations.has(r)) { generations.set(r, 1); r.addEventListener?.('dispose', () => generations.set(r, generations.get(r) + 1)); }
  return generations.get(r);
};
const conditions = (job, target, drawn) => {
  const count = {}; for (const l of job.lights) { const k = l.type + (l.castShadow ? '+' : '') + (l.map ? 'm' : ''); count[k] = (count[k] || 0) + 1; }
  return [target ? 'texture' : 'schermo', drawn ? 'disegnato' : 'compilato', JSON.stringify(Object.entries(count).sort()), job.view.fog ? (job.view.fog.isFogExp2 ? 'exp' : 'lin') : '', job.view.environment?.uuid || ''].join('|');
};
const signature = (o, where) => where + '|' + o.geometry?.uuid + ':' + generation(o.geometry) + [].concat(o.material || []).map(m => `|${m?.uuid}:${m?.version}:${generation(m)}:${m?.side}${m?.transparent ? 't' : ''}:${m?.envMap?.uuid || ''}`).join('');

// Keep driver work bounded too: compileAsync still submits programs synchronously.
// A snapshot preserves the caller's light configuration after preview visibility
// is restored. Only the public renderer API is used; nothing is drawn here.
export function createScenePreparation(renderer, scene, camera, { renderTarget, firstDraw } = {}) {
  const uploaded = new WeakMap(), observed = new WeakSet(), jobs = [];
  let running = false;
  const texture = (t, textures, versions) => {
    if (t?.isTexture) versions.push(t, t.version, t.image?.complete);
    if (!t?.isTexture || t.isRenderTargetTexture || t.isCubeTexture || t.isVideoTexture || !t.image || t.image.complete === false) return;
    if (uploaded.get(t) !== t.version) textures.add(t);
  };
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  const drain = async () => {
    running = true;
    while (jobs.length) {
      const job = jobs[0];
      try {
        let count = 0, slice = performance.now();
        for (const geometry of job.geometries) {
          if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
          if (geometry.boundingBox === null) geometry.computeBoundingBox();
          if (++count >= 8 || performance.now() - slice >= 3) { await yieldPreparation(); count = 0; slice = performance.now(); }
        }
        // Upload before compiling, so image work and a large shader queue cannot
        // land in the same continuation. Shared textures retain their versions.
        for (const t of job.textures) {
          await yieldPreparation();
          if (uploaded.get(t) !== t.version) { renderer.initTexture(t); uploaded.set(t, t.version); if(!observed.has(t)){observed.add(t);t.addEventListener('dispose',()=>uploaded.delete(t));} }
        }
        // Prima si consegnano tutti i programmi, a piccoli gruppi, poi si aspettano: il driver li compila insieme su piu' core invece che quattro alla volta.
        const where = conditions(job, renderTarget, !!firstDraw), todo = job.objects.filter(o => !settledDraws.get(o)?.has(signature(o, where))), waiting = [];
        for (let i = 0; i < todo.length; i += 4) {
          await yieldPreparation();
          const batch = todo.slice(i, i + 4);
          const subset = { traverse: visit => batch.forEach(visit), traverseVisible() {} };
          // Offscreen passes use a different output-colour shader variant.
          // Bind only for submission; a normal frame may run during the await.
          const previous = renderTarget !== undefined ? renderer.getRenderTarget() : null;
          let compilation;
          try {
            if (renderTarget !== undefined) renderer.setRenderTarget(renderTarget);
            compilation = renderer.compileAsync ? renderer.compileAsync(subset, camera, job.view) : renderer.compile(subset, camera, job.view);
          } finally {
            if (renderTarget !== undefined) renderer.setRenderTarget(previous);
          }
          waiting.push([batch, compilation]);
        }
        for (const [batch, compilation] of waiting) {
          await compilation; await yieldPreparation();
          const marks = batch.map(o => signature(o, where));
          // Finish driver work (pipelines, vertex buffers) now, not on first sight.
          if (firstDraw) firstDraw(renderer, scene, camera, batch, job.lights, renderTarget ?? null);
          batch.forEach((o, i) => { if (!settledDraws.has(o)) settledDraws.set(o, new Set()); settledDraws.get(o).add(marks[i]); });
        }
      } catch (e) { console.warn('scene preparation', e); }
      jobs.shift(); job.resolve();
    }
    running = false;
  };
  return ({ roots = null, extraRoots = [] } = {}) => {
    const objects = [], textures = new Set(), geometries = new Set(), unique = new Set(), lights = [], versions = [];
    const collect = o => {
      if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !camera.layers.test(o.layers) || unique.has(o)) return;
      unique.add(o); objects.push(o);
      if (o.geometry) geometries.add(o.geometry);
      versions.push(o.geometry);
      if (o.isSkinnedMesh && o.skeleton) {
        if (!o.skeleton.boneTexture) o.skeleton.computeBoneTexture();
        texture(o.skeleton.boneTexture, textures, versions);
      }
      for (const mat of [].concat(o.material || [])) {
        versions.push(mat, mat.version);
        for (const value of Object.values(mat)) texture(value, textures, versions);
        if (mat.uniforms) for (const uniform of Object.values(mat.uniforms)) texture(uniform.value, textures, versions);
      }
    };
    if (!roots) scene.traverseVisible(collect);
    for (const root of (roots || extraRoots).filter(Boolean)) {
      // Ignore only a selected root's hidden flag, never hidden descendants.
      collect(root); for (const child of root.children || []) child.traverseVisible(collect);
    }
    scene.traverseVisible(o => { if (o.isLight && camera.layers.test(o.layers)) lights.push(o); });
    const view = Object.create(scene);
    view.fog = scene.fog; view.environment = scene.environment;
    view.traverseVisible = visit => lights.forEach(visit);
    const inFlight = jobs.find(job => same(job.objects, objects) && same(job.lights, lights) && same(job.versions, versions) && job.view.fog === view.fog && job.view.environment === view.environment);
    if (inFlight) return inFlight.promise;
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    jobs.push({ objects, textures, geometries, lights, versions, view, promise, resolve });
    if (!running) void drain();
    return promise;
  };
}
