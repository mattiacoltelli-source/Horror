// Registro delle creature del laboratorio. Ogni tipo espone la stessa interfaccia, cosi' il laboratorio non dipende da createFlowDrain:
//
//   type = { id, label, schema, create(ctx, params), envs, view, motion, ui }   ctx = { scene, renderer, camera, lowQuality }
//   instance = {
//     objects[]            oggetti Three.js che appartengono alla creatura (per mostrarla/nasconderla in A/B)
//     ready                Promise: la creatura e' pronta (shader compilati, risorse caricate)
//     position             {x, z}: dove si trova adesso (la camera la segue)
//     update(dt, params, env)   aggiorna logica e uniform; env = { lights, depthTint, time }
//     actions              { name: () => void } azioni esposte alla UI (dissolve = azione principale, restart = ricomincia senza ricostruire)
//     autoStep(dt)         (facoltativo) ciclo automatico: ricomincia da sola quando ha finito
//     status()             { phase, particles, ... } per il pannello informazioni
//     report(params)       cosa e' stato applicato e cosa no
//     dispose()            rilascia geometrie, materiali e texture proprie
//   }
//
// Per aggiungere un'altra creatura (fantasma, ombra, energia...) basta registrare un nuovo tipo con il proprio schema in js/events/creature-config.js.
import * as THREE from 'three';
import { createFlowDrain } from '../../../js/events/drain-presence-flow.js';
import { upgradeTunnelEyes } from '../../../js/events/portal-eyes.js';
import { createHallPortal } from '../../../js/events/hall-portal.js';
import { createSmokeVortex } from '../../../js/events/smoke-vortex.js';
import { tuneFlowDrain, tuneHallCrowd, tuneSmokeVortex, hallCrowdCreateOptions } from '../../../js/events/creature-tuning.js';
import { FLOW_SMOKE_SCHEMA, HALL_CROWD_SCHEMA, SMOKE_VORTEX_SCHEMA } from '../../../js/events/creature-config.js';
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


// Folla della sala: createHallPortal() del gioco cosi' com'e', con il giocatore logico fermo all'ingresso della sala (come nel gioco, dove la camera e' li').
// Posa fissa: la sequenza resta ferma a t = 17 s (invasione in corso: tutte le figure sono fuori dal portale, schierate nella sala, con gli occhi accesi) e il tempo oscilla appena (±0,06 s) per tenere vivo il respiro del fumo senza spostare le figure.
const HALL_PLAYER_Z = -51, HALL_SKIP_T = 12.3, POSE_T = 17;
function createHallCrowd({ scene, renderer, camera, lowQuality, pose: pose0 = true }, params = {}) {
  const group = new THREE.Group(); group.name = 'folla-sala-laboratorio'; scene.add(group);
  const player = { position: new THREE.Vector3(.1, 1.62, HALL_PLAYER_Z) };
  const A = createHallPortal({ scene, group, audio: null, lights: null, lowQuality, look: hallCrowdCreateOptions(params) });
  let tuner = null, disposed = false, doneT = 0, pose = !!pose0, clock = 0;
  const begin = () => { A.enable(); A.start(); doneT = 0; };
  const ready = (async () => {
    tuner = tuneHallCrowd(A);
    try { await A.prepare(renderer, camera); } catch (e) { console.warn('prepare', e); }
    if (!disposed) { begin(); if (pose) self.advance(POSE_T); }
    return true;
  })();
  const step = (dt) => { A.update(dt, player); };
  const self = {
    id: 'hall-crowd', hall: A, objects: [group], ready,
    position: { x: 0, z: -72 },
    get tuner() { return tuner; },
    get gone() { return A.done; },
    update(dt, P) {
      if (disposed || !tuner) return;
      if (pose && !A.done) { clock += dt; A.forceTime(POSE_T + .06 * Math.sin(clock * .48)); }
      step(dt); tuner.update(dt, P);
    },
    get pose() { return pose; },
    setPose(v) { v = !!v; if (v === pose) return; pose = v; if (v) { begin(); self.advance(POSE_T); } },
    // avanza la simulazione senza disegnare (serve a saltare alle fasi successive)
    advance(t, dt = .05) { if (!A.live || A.done) begin(); let n = 0; while (A.t < t && !A.done && n++ < 1200) step(dt); },
    actions: { dissolve: () => { pose = false; self.advance(HALL_SKIP_T); }, restart: () => { pose = false; begin(); } },
    autoStep(dt) { if (!A.done) { doneT = 0; return false; } doneT += dt; return doneT > 1.5; },   // true = la sequenza e' finita: il laboratorio torna alla posa fissa
    status() { return { phase: pose ? 'posa fissa' : A.phase + ' · ' + A.t.toFixed(1) + ' s', formed: Math.min(1, A.open ?? 0), dissolved: A.invading ? 1 : 0, particles: A.metrics.instances, lowQuality }; },
    report: (P) => tuner ? tuner.report(P) : { applied: [], unsupported: [], errors: ['non pronto'] },
    get capabilities() { return tuner?.capabilities; },
    dispose() {
      if (disposed) return; disposed = true;
      tuner?.dispose(); A.dispose(); group.parent?.remove(group); disposeTree(group);
    },
  };
  return self;
}

// Tornado della cappella: createSmokeVortex() del gioco com'e' (grandezza 2 e giri 3, come in chiesa), con il giocatore logico fermo davanti.
// Posa fissa: il tornado ti ha gia' inghiottito (fase "engulf": figure con corpo e vene, occhi accesi, vortice largo attorno a te) e continua a girare senza fine.
// Sequenza: ricomincia da capo (si forma, vaga, silenzio, carica, ti avvolge); Rilascio: la colonna si richiude sul sigillo e, finita, si torna alla posa.
const VORTEX_PLAYER = { x: .1, y: 1.62, z: 6 };
function createVortexLab({ scene, renderer, camera, lowQuality, pose: pose0 = true }) {
  const player = { position: new THREE.Vector3(VORTEX_PLAYER.x, VORTEX_PLAYER.y, VORTEX_PLAYER.z) };
  const A = createSmokeVortex({ scene, lowQuality, palette: 'abisso', size: 2, params: { rotK: 3 } });
  let tuner = null, disposed = false, doneT = 0, pose = !!pose0;
  const begin = () => { A.reset(player); doneT = 0; };
  const toEngulf = () => {   // salta alle fasi successive e lascia girare 4 s: raggio, spin e occhi arrivano a regime
    begin(); for (let n = 0; n < 6 && A.phase !== 'engulf'; n++) A.skip(player);
    for (let i = 0; i < 80; i++) A.update(.05, player);
  };
  const ready = (async () => {
    tuner = tuneSmokeVortex(A);
    try { await A.prepare(renderer, camera); } catch (e) { console.warn('prepare', e); }
    if (!disposed) { begin(); if (pose) toEngulf(); }
    return true;
  })();
  const self = {
    id: 'smoke-vortex', vortex: A, objects: [A.group], ready,
    get position() { return A.C; },
    get tuner() { return tuner; },
    get gone() { return A.done; },
    update(dt, P) {
      if (disposed || !tuner) return;
      A.update(dt, player); tuner.update(dt, P);
    },
    get pose() { return pose; },
    setPose(v) { v = !!v; if (v === pose) return; pose = v; if (v) toEngulf(); },
    actions: { dissolve: () => { pose = false; for (let n = 0; n < 6 && A.phase !== 'release' && A.phase !== 'done'; n++) A.skip(player); }, restart: () => { pose = false; begin(); } },
    autoStep(dt) { if (!A.done) { doneT = 0; return false; } doneT += dt; return doneT > 1.5; },   // true = il rilascio e' finito: si torna alla posa
    status() { return { phase: pose ? 'posa fissa · inghiottito' : A.phase + ' · ' + A.t.toFixed(1) + ' s', formed: Math.min(1, A.eng ?? 0), dissolved: A.done ? 1 : 0, particles: A.debug.mesh.geometry.instanceCount, lowQuality }; },
    report: (P) => tuner ? tuner.report(P) : { applied: [], unsupported: [], errors: ['non pronto'] },
    get capabilities() { return tuner?.capabilities; },
    dispose() {
      if (disposed) return; disposed = true;
      tuner?.dispose(); A.dispose();
    },
  };
  return self;
}

const MOTION_VORTEX = {
  calm: { name: 'Lento', over: { 'anim.spin': 1.6, 'anim.rise': .6 } },
  game: { name: 'Come in chiesa', over: { 'anim.spin': 3, 'anim.rise': 1 } },
  fast: { name: 'Veloce', over: { 'anim.spin': 4.2, 'anim.rise': 1.7 } },
  frenzy: { name: 'Furia', over: { 'anim.spin': 5, 'anim.rise': 2.6 } },
};

const MOTION_HALL = {
  calm: { name: 'Calma', over: { 'anim.rate': .6, 'anim.sway': .7, 'anim.swayRate': .7, 'anim.rage': 0 } },
  restless: { name: 'Irrequieta', over: { 'anim.rate': 1.3, 'anim.sway': 1.4, 'anim.swayRate': 1.3, 'anim.rage': .35 } },
  hostile: { name: 'Ostile', over: { 'anim.rate': 1.6, 'anim.sway': 1.7, 'anim.swayRate': 1.5, 'anim.rage': .8 } },
  frenzy: { name: 'Furia', over: { 'anim.rate': 2.2, 'anim.sway': 2.2, 'anim.swayRate': 2, 'anim.rage': 1 } },
};

export const CREATURE_TYPES = {
  'flow-smoke': { id: 'flow-smoke', label: 'Mostro di fumo (tunnel)', schema: FLOW_SMOKE_SCHEMA, create: createFlowSmoke, envs: ['tunnel', 'black', 'neutral'], view: null, motion: null,
    ui: { dissolve: 'Dissolvi', auto: 'Ciclo auto', tabs: ['smoke', 'anim', 'look', 'fx'] } },
  'hall-crowd': { id: 'hall-crowd', label: 'Folla della sala', schema: HALL_CROWD_SCHEMA, create: createHallCrowd, envs: ['hall', 'black'], target: { x: 0, z: -72 },
    view: { dist: 21, pitch: -.018, ty: 2, panLimit: 4, maxDist: 60, close: { dist: 12, panY: -.2, panZ: -1, pitch: 0 } }, motion: MOTION_HALL,
    ui: { dissolve: 'Invasione', auto: 'Posa fissa', restart: 'Sequenza', tabs: ['smoke', 'anim', 'look', 'fx'] } },
  'smoke-vortex': { id: 'smoke-vortex', label: 'Tornado di fumo (cappella)', schema: SMOKE_VORTEX_SCHEMA, create: createVortexLab, envs: ['black', 'hall', 'neutral'], target: { x: VORTEX_PLAYER.x, z: VORTEX_PLAYER.z },
    view: { dist: 30, pitch: .06, ty: 7, panLimit: 4, maxDist: 80, close: { dist: 1.5, panY: -5.4, panZ: 0, pitch: .1 } }, motion: MOTION_VORTEX,
    ui: { dissolve: 'Rilascio', auto: 'Posa fissa', restart: 'Sequenza', tabs: ['smoke', 'anim', 'look', 'fx'] } },
};
