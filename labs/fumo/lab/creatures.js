// Registro delle creature del laboratorio. Ogni tipo espone la stessa interfaccia, cosi' il laboratorio non dipende da createFlowDrain:
//
//   type = { id, label, schema, create(ctx) }            ctx = { scene, renderer, camera, lowQuality }
//   instance = {
//     objects[]            oggetti Three.js che appartengono alla creatura (per mostrarla/nasconderla in A/B)
//     ready                Promise: la creatura e' pronta (shader compilati, risorse caricate)
//     position             {x, z}: dove si trova adesso (la camera la segue)
//     update(dt, params, env)   aggiorna logica e uniform; env = { lights, depthTint, time }
//     actions              { name: () => void } azioni esposte alla UI (es. dissolvi)
//     status()             { phase, particles, ... } per il pannello informazioni
//     report(params)       cosa e' stato applicato e cosa no
//     dispose()            rilascia geometrie, materiali e texture proprie
//   }
//
// Per aggiungere un'altra creatura (fantasma, ombra, energia...) basta registrare un nuovo tipo con il proprio schema in js/events/creature-config.js.
import * as THREE from 'three';
import { createFlowDrain } from '../../../js/events/drain-presence-flow.js';
import { upgradeTunnelEyes } from '../../../js/events/portal-eyes.js';
import { tuneFlowDrain } from '../../../js/events/creature-tuning.js';
import { FLOW_SMOKE_SCHEMA } from '../../../js/events/creature-config.js';
import { createEmbers } from './embers.js';

const disposeTree = (root) => {
  root.traverse((o) => {
    o.geometry?.dispose?.();
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) { if (o.isSprite) m.map?.dispose?.(); m.dispose?.(); }   // le texture condivise (rumore, nebbia, occhi) restano: le possiedono i moduli del gioco
  });
};

function createFlowSmoke({ scene, renderer, camera, lowQuality }) {
  const player = { pos: new THREE.Vector3(.3, 1.62, -21), forward: new THREE.Vector3(0, 0, -1) };   // giocatore logico: lontano e fermo
  const drain = createFlowDrain({ scene, tunnel: null, player, lights: { lamps: [0, 0, 0, 1], lamp() {} }, audio: {}, glass: { done: true }, lowQuality });
  upgradeTunnelEyes(drain);
  const origin = { x: drain.group.position.x, z: drain.group.position.z };
  const embers = createEmbers(drain.group), local = new THREE.Vector3();
  let tuner = null, disposed = false;
  const ready = (async () => {
    tuner = await tuneFlowDrain(drain);
    try { await drain.prepare(renderer, camera); } catch (e) { console.warn('prepare', e); }
    return true;
  })();
  const self = {
    id: 'flow-smoke', drain, objects: [drain.group, drain.grate], ready,
    get position() { return drain.pos; },
    get tuner() { return tuner; },
    get gone() { return drain.state === 'gone'; },
    update(dt, P, env) {
      if (disposed || !tuner) return;
      drain.update(dt); tuner.update(dt, P, env);
      local.set(drain.pos.x - origin.x, 0, drain.pos.z - origin.z);
      embers.update(P, tuner.clock, local, drain.formed * (1 - drain.dissolved), env.pixelRatio || 1);
    },
    actions: { dissolve: () => { player.pos.z = drain.pos.z + 7; } },   // il giocatore si avvicina: parte la dissoluzione vera del gioco
    setApproachable: () => {},
    status() {
      const cloud = drain.group.getObjectByName('fumo-istanzato');
      return { phase: `${drain.state} / ${drain.phase}`, formed: drain.formed, dissolved: drain.dissolved, particles: cloud?.geometry.instanceCount ?? 0, lowQuality };
    },
    report: (P) => tuner ? tuner.report(P) : { applied: [], unsupported: [], errors: ['non pronto'] },
    get capabilities() { return tuner?.capabilities; },
    dispose() {
      if (disposed) return; disposed = true;
      embers.dispose(); tuner?.dispose();
      for (const o of [drain.group, drain.grate]) { o.parent?.remove(o); disposeTree(o); }
    },
  };
  return self;
}

export const CREATURE_TYPES = {
  'flow-smoke': { id: 'flow-smoke', label: 'Mostro di fumo (tunnel)', schema: FLOW_SMOKE_SCHEMA, create: createFlowSmoke },
};
