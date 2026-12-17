// Preset: iniziali (sempre presenti, non modificabili) e dell'utente (salvati solo nel browser, localStorage). Un preset e' un insieme di sovrascritture dei valori
// di default dello schema: cosi' i preset restano validi anche quando si aggiungono parametri nuovi.
import { defaultsOf, normalizeParams } from '../../../js/events/creature-config.js';

const KEY = 'ng_creature_lab_v1';

export const BUILTIN = {
  'flow-smoke': [
    { id: 'orig', name: 'Smoke Original', over: {} },
    { id: 'dense', name: 'Dense Black Smoke', over: { 'smoke.density': 1.9, 'smoke.opacity': 1.15, 'smoke.mass': 1.15, 'smoke.puffSize': 1.3, 'smoke.turbulence': .8, 'smoke.speed': .8, 'look.main': '#3a3e44', 'look.dense': '#0a0b0d', 'look.light': .55, 'look.contrast': 1.3, 'fx.veins.intensity': .6, 'look.eyes.intensity': .9, 'fx.trails.amount': 1.3 } },
    { id: 'blue', name: 'Blue Abyss', over: { 'look.main': '#4a7fb8', 'look.second': '#1b3a6b', 'look.secondMix': .5, 'look.dense': '#05101f', 'look.light': 1.1, 'fx.veins.color': '#2f7bff', 'look.eyes.color': '#3fa0ff', 'smoke.density': 1.15, 'smoke.opacity': .9, 'smoke.speed': .7, 'anim.float.on': true, 'anim.breath.on': true, 'anim.breath.amp': .12, 'fx.volumetric.on': true, 'fx.volumetric.intensity': 1 } },
    { id: 'purple', name: 'Purple Entity', over: { 'look.main': '#8a5ab8', 'look.second': '#3a1a5c', 'look.secondMix': .45, 'look.dense': '#12061f', 'fx.veins.color': '#b34dff', 'look.eyes.color': '#d27dff', 'anim.twist.on': true, 'anim.twist.amp': .45, 'anim.pulse.on': true, 'fx.embers.on': true, 'fx.embers.color': '#c77dff', 'fx.embers.count': 90, 'smoke.vortex': 1.4 } },
    { id: 'aggr', name: 'Aggressive Smoke', over: { 'anim.aggr.on': true, 'anim.aggr.amp': .85, 'anim.irregular.on': true, 'anim.irregular.amp': .7, 'smoke.turbulence': 1.8, 'smoke.vortex': 1.7, 'smoke.speed': 1.6, 'smoke.emission': 1.6, 'fx.trails.amount': 1.4, 'fx.veins.intensity': 1.6, 'fx.veins.sectors': 1.7, 'fx.veins.pulse': 2, 'look.rage.manual': true, 'look.rage.value': 1, 'look.eyes.intensity': 1.4, 'look.eyes.rate': 1.8, 'look.eyes.always': true } },
    { id: 'dissolving', name: 'Dissolving Entity', over: { 'anim.dissolve.on': true, 'anim.dissolve.amount': .9, 'anim.dissolve.period': 12, 'anim.disint.on': true, 'anim.disint.amount': .5, 'anim.detach.amount': 2, 'smoke.opacity': .8, 'fx.cavities.on': true, 'fx.cavities.amount': .6, 'look.main': '#9aa6ad', 'fx.embers.on': true, 'fx.embers.count': 160, 'fx.embers.speed': .8 } },
    { id: 'minimal', name: 'Minimal Whisper', over: { 'smoke.density': .7, 'smoke.opacity': .75, 'smoke.count': 55, 'fx.veins.on': false, 'fx.cracks.on': false, 'fx.streaks.on': false, 'fx.trails.on': false } },
  ],
  'smoke-vortex': [
    { id: 'orig', name: 'Tornado Originale', over: {} },
    { id: 'dense', name: 'Tornado Fitto', over: { 'smoke.density': 1.5, 'smoke.opacity': 1.25, 'smoke.puffSize': 1.2, 'smoke.turbulence': 1.3, 'look.veins.intensity': 1.4, 'look.eyes.intensity': 1.2 } },
    { id: 'ghost', name: 'Spettrale', over: { 'smoke.opacity': .6, 'smoke.density': .8, 'smoke.count': 70, 'look.light': 1.3, 'look.veins.intensity': .5, 'anim.spin': 2.2 } },
    { id: 'tunnel', name: 'Qualità tunnel (prova)', over: { 'smoke.density': 1.6, 'smoke.opacity': 1.2, 'smoke.puffSize': 1.1, 'smoke.turbulence': 1.4, 'look.veins.intensity': 1.38, 'look.veins.glow': 1.12, 'look.veins.color': '#990000', 'look.veins.mix': 1, 'look.eyes.color': '#990000', 'look.eyes.mix': 1, 'look.cracks.color': '#990000', 'look.cracks.mix': 1 } },
  ],
  'hall-crowd': [
    { id: 'orig', name: 'Folla Originale', over: {} },
    { id: 'dense', name: 'Folla Fitta', over: { 'smoke.density': 1.5, 'smoke.opacity': 1.15, 'smoke.puffSize': 1.2, 'smoke.turbulence': 1.3, 'look.light': .8, 'look.veins.intensity': 1.4, 'look.eyes.intensity': 1.3 } },
    { id: 'tunnel', name: 'Qualità tunnel (prova)', over: { 'smoke.density': 1.6, 'smoke.opacity': 1.2, 'smoke.puffSize': 1.1, 'smoke.variety': 1.4, 'smoke.turbulence': 1.5, 'smoke.turbSpeed': 1.2, 'smoke.inner': 1.5, 'look.light': .7, 'look.veins.intensity': 1.8, 'look.veins.color': '#ff6a3c', 'look.veins.mix': .7, 'look.eyes.intensity': 1.5, 'look.eyes.size': 1.25, 'anim.sway': 1.3, 'anim.rage': .3 } },
    { id: 'night', name: 'Notte Blu', over: { 'look.smoke.color': '#3f5f95', 'look.smoke.mix': .65, 'look.veins.color': '#3f8cff', 'look.veins.mix': .9, 'look.eyes.color': '#8fd0ff', 'look.eyes.mix': .9, 'look.light': 1.3, 'smoke.opacity': .9 } },
    { id: 'ember', name: 'Brace', over: { 'look.smoke.color': '#2a2018', 'look.smoke.mix': .6, 'look.veins.intensity': 2.2, 'look.veins.color': '#ff7a1a', 'look.veins.mix': 1, 'look.eyes.color': '#ffb02a', 'look.eyes.mix': 1, 'look.eyes.intensity': 1.4, 'anim.rage': .7 } },
    { id: 'ghosts', name: 'Spettri', over: { 'smoke.opacity': .55, 'smoke.density': .8, 'smoke.count': 70, 'look.smoke.color': '#9aa6b0', 'look.smoke.mix': .8, 'look.veins.intensity': .3, 'look.eyes.size': 1.4, 'anim.rate': .7, 'anim.sway': 1.6, 'anim.swayRate': .6 } },
    { id: 'horde', name: 'Orda Ostile', over: { 'smoke.width': 1.25, 'smoke.height': 1.2, 'smoke.turbulence': 1.8, 'smoke.turbSpeed': 1.5, 'anim.rate': 1.8, 'anim.sway': 2, 'anim.swayRate': 1.6, 'anim.rage': 1, 'look.eyes.intensity': 1.6, 'look.veins.intensity': 1.6 } },
  ],
};

// Preset di movimento: toccano solo i parametri 'anim.*' (prima li riportano tutti al valore iniziale)
export const MOTION_PRESETS = {
  calm: { name: 'Calmo', over: { 'anim.float.on': true, 'anim.float.amp': .1, 'anim.float.rate': .35, 'anim.breath.on': true, 'anim.breath.amp': .08, 'anim.breath.rate': .15 } },
  restless: { name: 'Irrequieto', over: { 'anim.irregular.on': true, 'anim.irregular.amp': .8, 'anim.parts.on': true, 'anim.parts.head': .14, 'anim.parts.torso': .08, 'anim.parts.legs': .1, 'anim.parts.rate': 1.1, 'anim.float.on': true, 'anim.float.amp': .06, 'anim.float.rate': .9 } },
  aggressive: { name: 'Aggressivo', over: { 'anim.aggr.on': true, 'anim.aggr.amp': .85, 'anim.irregular.on': true, 'anim.irregular.amp': .6, 'anim.pulse.on': true, 'anim.pulse.amp': .06, 'anim.pulse.rate': 2.4, 'anim.detach.amount': 2, 'anim.detach.rate': 2 } },
  breaking: { name: 'Disgregante', over: { 'anim.disint.on': true, 'anim.disint.amount': .75, 'anim.disint.period': 8, 'anim.detach.amount': 2.4, 'anim.twist.on': true, 'anim.twist.amp': .4 } },
  breath: { name: 'Respiro', over: { 'anim.pulse.on': true, 'anim.pulse.amp': .05, 'anim.pulse.rate': .9, 'anim.breath.on': true, 'anim.breath.amp': .2, 'anim.breath.rate': .2 } },
  ghost: { name: 'Spettrale', over: { 'anim.float.on': true, 'anim.float.amp': .2, 'anim.float.rate': .3, 'anim.dissolve.on': true, 'anim.dissolve.amount': .55, 'anim.dissolve.period': 18, 'anim.twist.on': true, 'anim.twist.amp': .3, 'anim.twist.rate': .15 } },
};

export const paramsFor = (schema, over) => ({ ...defaultsOf(schema), ...over });
export function applyMotion(schema, params, key, table = MOTION_PRESETS) {
  const d = defaultsOf(schema), next = { ...params };
  for (const id of Object.keys(d)) if (id.startsWith('anim.')) next[id] = d[id];
  return Object.assign(next, table[key].over);
}

// ---- archivio locale (nessun servizio esterno) ----
export function loadStore() {
  try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && typeof o === 'object') return { user: o.user || {}, state: o.state || {} }; } catch { /* storage non disponibile o corrotto: si riparte pulito */ }
  return { user: {}, state: {} };
}
export function saveStore(store) {
  try { localStorage.setItem(KEY, JSON.stringify(store)); return true; } catch { return false; }
}
export const uid = () => 'u' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
export function listPresets(creature, schema, store) {
  const built = (BUILTIN[creature] || []).map((p) => ({ id: p.id, name: p.name, builtin: true, params: paramsFor(schema, p.over) }));
  const mine = Object.entries(store.user[creature] || {}).map(([id, p]) => ({ id, name: p.name, builtin: false, params: normalizeParams(schema, p.params).params }));
  return [...built, ...mine];
}
