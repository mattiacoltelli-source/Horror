// Room factories and GPU residency. CPU objects are retained deliberately: a
// revisit restores authored controllers/state without reparsing or network I/O.
// Hidden, retired rooms release their GPU allocations; shared live resources
// and in-flight preparation are protected. No dependency on renderer internals.
export function createAssetManager({ scene, loadingManager, idle = () => new Promise(r => setTimeout(r, 0)) } = {}) {
  const rooms = new Map(), wanted = new Set(), cache = new Map();
  let pending = 0, revision = 0, locks = 0, trimming = null, scheduled = null, epoch = 0;
  const totals = { textures: 0, geometries: 0, materials: 0, instances: 0, evictions: 0 };
  if (loadingManager) {
    const start = loadingManager.itemStart, end = loadingManager.itemEnd;
    loadingManager.itemStart = function (...args) { pending++; revision++; return start.apply(this, args); };
    loadingManager.itemEnd = function (...args) { pending = Math.max(0, pending - 1); revision++; return end.apply(this, args); };
  }
  const roots = r => [r.value?.group, ...(r.value?.assetRoots || [])].filter(Boolean);
  const visible = root => { for (let o = root; o; o = o.parent) if (!o.visible) return false; return true; };
  const isLive=r=>!!(r.value?.active||r.value?.occupied||roots(r).some(root=>root.parent&&visible(root)));
  const resources = (root, out, skip = null) => {
    if (!root || skip?.has(root)) return;
    if (root.geometry) out.geometries.add(root.geometry);
    if (root.isInstancedMesh) out.instances.add(root);
    if (root.skeleton?.boneTexture) out.textures.add(root.skeleton.boneTexture);
    const texture = t => { if (t?.isTexture && !t.isRenderTargetTexture) out.textures.add(t); };
    for (const mat of [].concat(root.material || [])) {
      out.materials.add(mat);
      Object.values(mat).forEach(texture);
      for (const uniform of Object.values(mat.uniforms || {})) {
        if (Array.isArray(uniform.value)) uniform.value.forEach(texture); else texture(uniform.value);
      }
    }
    for (const child of root.children || []) resources(child, out, skip);
  };
  const empty = () => ({ textures: new Set(), geometries: new Set(), materials: new Set(), instances: new Set() });
  const api = {
    register(id, factory) {
      if (rooms.has(id)) throw new Error('Duplicate asset room: ' + id);
      rooms.set(id, { id, factory, value: null, resident: false, evicted: false });
      return api;
    },
    cached(key,load) {
      if(!cache.has(key)){const job=Promise.resolve().then(load);cache.set(key,job);job.catch(()=>cache.delete(key));}
      return cache.get(key);
    },
    peek: id => rooms.get(id)?.value || null,
    get(id) {
      const r = rooms.get(id); if (!r) throw new Error('Unknown asset room: ' + id);
      if (!r.value) { r.value = r.factory(); if (!r.value) throw new Error('Empty asset room: ' + id); }
      if (!r.resident) { epoch++; r.resident = true; if (r.evicted) r.value.invalidate?.(); }
      return r.value;
    },
    // Two quiet turns include GLTF parser/texture continuations and callbacks
    // which attach children or initiate another request after an earlier await.
    async settled() {
      for (;;) { const before = revision; await idle(); await idle(); if (!pending && before === revision) return; }
    },
    async load(id,fromPrefetch=false) { const value=api.get(id);if(!fromPrefetch)await rooms.get(id).prefetch;await value.ready;await api.settled();return value; },
    async protect(work) { locks++; epoch++; try { return await work(); } finally { locks--; epoch++; } },
    isPreparing() { return locks>0; },
    keep(ids) { epoch++; wanted.clear(); ids.forEach(id=>{wanted.add(id);if(rooms.get(id)?.value)api.get(id);}); },
    // Only one look-ahead job at a time; it yields before constructing a room.
    // Callers choose a meaningful exploration threshold, never preload all rooms.
    prefetch(id, work) {
      const r = rooms.get(id); if (!r) return Promise.resolve();
      if (r.prefetch) return r.prefetch;
      const run = async () => { await idle(); return api.protect(async () => { await api.load(id,true); await work?.(r.value); }); };
      const job = (scheduled || Promise.resolve()).then(run);
      scheduled = job.catch(error => console.warn('Room prefetch: ' + id, error));
      r.prefetch = scheduled.finally(() => { r.prefetch = null; }); return r.prefetch;
    },
    trim() {
      if (trimming || locks || pending) return trimming || Promise.resolve(false);
      trimming = (async () => {
        const candidates = [...rooms.values()].filter(r => r.value && r.resident && !wanted.has(r.id) && !isLive(r));
        if (!candidates.length) return false;
        const skip = new Set([...rooms.values()].flatMap(roots)), live = empty(), dead = empty();
        resources(scene, live, skip);
        for (const r of rooms.values()) if (r.value && !candidates.includes(r) && (wanted.has(r.id) || isLive(r))) for (const root of roots(r)) resources(root, live);
        for (const r of candidates) for (const root of roots(r)) resources(root, dead);
        // Drain driver deletions in small slices. Any intervening load, room
        // change or preparation invalidates the plan before its next slice.
        const plan=epoch;let count=0,slice=performance.now();
        for (const kind of Object.keys(dead)) for (const item of dead[kind]) if (!live[kind].has(item)) {
          if(locks||pending||epoch!==plan||candidates.some(r=>wanted.has(r.id)||isLive(r)))return false;
          item.dispose?.();totals[kind]++;
          if(++count>=12||performance.now()-slice>=2){await idle();count=0;slice=performance.now();}
        }
        if(locks||pending||epoch!==plan||candidates.some(r=>wanted.has(r.id)||isLive(r)))return false;
        for (const r of candidates) { r.resident = false; r.evicted = true; r.value.onEvict?.(); totals.evictions++; }
        return true;
      })().finally(() => { trimming = null; });
      return trimming;
    },
    stats() { return { pending, preparing: locks, cached: cache.size, rooms: [...rooms.values()].map(r => ({ id: r.id, created: !!r.value, resident: r.resident, wanted: wanted.has(r.id), visible: !!r.value && isLive(r) })), released: { ...totals } }; },
  };
  return api;
}

// Object3D.clone shares geometry/material but leaves SkinnedMesh skeletons
// pointing at the source bones. Clone the bindings too (the tunnel camera is
// rigged, even though its installed pose is static).
export function cloneAssetModel(source) {
  const clone=source.clone(true),pairs=new Map();
  const pair=(a,b)=>{pairs.set(a,b);for(let i=0;i<a.children.length;i++)pair(a.children[i],b.children[i]);};
  pair(source,clone);
  source.traverse(original=>{
    if(!original.isSkinnedMesh)return;
    const mesh=pairs.get(original),skeleton=original.skeleton.clone();
    skeleton.bones=original.skeleton.bones.map(bone=>pairs.get(bone));
    mesh.bind(skeleton,original.bindMatrix);
  });
  return clone;
}
