// Primo disegno vero durante il caricamento. compileAsync collega i programmi, ma molti driver mobili finiscono il lavoro
// (pipeline, buffer dei vertici) solo al primo disegno: qui avviene su un pixel, al buio, invece che nel primo fotogramma in cui l'oggetto compare.
import * as THREE from 'three';

// objects: mesh/punti da scaldare; lights: le luci vere della stanza (stessa variante di shader); target: texture su cui si disegnera' (altra variante), null = schermo. Sincrono: chi chiama lavora a piccoli gruppi.
export function firstDraw(renderer, scene, camera, objects, lights, target = null) {
  if (!renderer?.render || !renderer.setScissorTest || renderer.getRenderTarget?.()) return;
  const noop = () => {}, warm = new THREE.Scene(), eye = camera.clone(false), saved = [], lit = lights.map((l) => [l, l.children]);
  warm.matrixWorldAutoUpdate = false; warm.fog = scene.fog; warm.environment = scene.environment;
  eye.matrixWorldAutoUpdate = false; eye.matrixWorld.copy(camera.matrixWorld); eye.matrixWorldInverse.copy(camera.matrixWorldInverse);
  const viewport = renderer.getViewport(new THREE.Vector4()), scissor = renderer.getScissor(new THREE.Vector4()), test = renderer.getScissorTest(), autoClear = renderer.autoClear;
  try {
    for (const o of objects) {
      const g = o.geometry, r = g?.drawRange; saved.push([o, o.children, o.visible, o.frustumCulled, o.onBeforeRender, o.onAfterRender, g, r?.start, r?.count]);
      o.children = []; o.visible = true; o.frustumCulled = false; o.onBeforeRender = o.onAfterRender = noop;
      if (g && !Array.isArray(o.material)) g.setDrawRange(0, Math.max(1, Math.min(3, r.count)));
    }
    for (const [l] of lit) l.children = [];
    warm.children = [...lights, ...objects];
    renderer.setViewport(0, 0, 1, 1); renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true); renderer.autoClear = false;
    if (target) renderer.setRenderTarget(target);
    renderer.render(warm, eye);
  } finally {
    if (target) renderer.setRenderTarget(null);
    for (const [o, children, visible, cull, before, after, g, start, count] of saved.reverse()) { o.children = children; o.visible = visible; o.frustumCulled = cull; o.onBeforeRender = before; o.onAfterRender = after; if (g) g.setDrawRange(start, count); }
    for (const [l, children] of lit) l.children = children;
    warm.children = []; renderer.setViewport(viewport); renderer.setScissor(scissor); renderer.setScissorTest(test); renderer.autoClear = autoClear;
  }
}

// come sopra, per effetti nascosti che si preparano da soli: tutto cio' che si disegna sotto le radici, a gruppi di 4
export async function firstDrawAll(renderer, scene, camera, roots, pause) {
  const objects = new Set(), lights = [];
  for (const root of roots.filter(Boolean)) root.traverse((o) => { if ((o.isMesh || o.isPoints || o.isSprite) && camera.layers.test(o.layers)) objects.add(o); });
  scene.traverseVisible((o) => { if (o.isLight && camera.layers.test(o.layers)) lights.push(o); });
  const list = [...objects];
  for (let i = 0; i < list.length; i += 4) { await pause(); firstDraw(renderer, scene, camera, list.slice(i, i + 4), lights); }
}
