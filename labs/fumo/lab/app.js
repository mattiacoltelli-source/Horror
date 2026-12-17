// Logica del laboratorio: stato, ciclo di rendering, creature (B = in modifica, A = riferimento nel confronto), preset, importazione/esportazione.
import * as THREE from 'three';
import { Stage, QUALITY, ENV_DEFAULTS, defaultScene } from './stage.js';
import { CREATURE_TYPES } from './creatures.js';
import { defaultsOf, normalizeParams, serializeConfig, parseConfig } from '../../../js/events/creature-config.js';
import { listPresets, loadStore, saveStore, uid, applyMotion, paramsFor, BUILTIN, MOTION_PRESETS } from './presets.js';
import { applyCreatureConfig, tuneHallCrowd, hallCrowdCreateOptions } from '../../../js/events/creature-tuning.js';
import { createSmokeVortex } from '../../../js/events/smoke-vortex.js';
import { createHallPortal } from '../../../js/events/hall-portal.js';
import { createFlowDrain } from '../../../js/events/drain-presence-flow.js';

const clone = (o) => JSON.parse(JSON.stringify(o));

export class LabApp {
  constructor(canvas, query) {
    this.q = query; this.canvas = canvas; this.listeners = new Set();
    this.store = loadStore();
    const saved = this.store.state || {};
    const want = query.get('c') || saved.creature;
    this.creatureId = CREATURE_TYPES[want] ? want : 'flow-smoke'; if (query.get('c') && saved.creature !== this.creatureId) { this.store.state = { ...saved, creature: this.creatureId }; saveStore(this.store); } this.type = CREATURE_TYPES[this.creatureId]; this.schema = this.type.schema;
    this.params = defaultsOf(this.schema); this.presetId = 'orig'; this.baseId = 'orig'; this.dirty = false;
    // ogni creatura ricorda la propria scena (ambiente, luci, nebbia); la prima volta parte dall'ambiente adatto
    const sv = saved.scenes?.[this.creatureId] || (this.creatureId === 'flow-smoke' ? saved.scene : null) || null;
    const dflt = (env) => this.freshScene(env);
    const base = dflt(sv && this.type.envs.includes(sv.env) ? sv.env : this.type.envs[0]);
    this.scene = { ...base, ...(sv && this.type.envs.includes(sv.env) ? sv : {}) };
    for (const k of ['fog', 'hemi', 'torch', 'side', 'back']) this.scene[k] = { ...base[k], ...((sv && this.type.envs.includes(sv.env) ? sv[k] : null) || {}) };
    this.quality = QUALITY[saved.quality] ? saved.quality : 'medium'; this.adaptive = saved.adaptive !== false;
    this.play = true; this.speed = 1; this.auto = query.get('auto') !== '0'; this.depthTint = false;
    this.ab = { on: false, source: 'orig', snap: null };
    if (query.get('q') === 'low') this.quality = 'low'; else if (QUALITY[query.get('q')]) this.quality = query.get('q');
    // ripristino dell'ultima configurazione di lavoro
    const last = saved.creatures?.[this.creatureId];
    if (last) { this.params = normalizeParams(this.schema, last.params).params; this.presetId = last.presetId || 'orig'; this.baseId = last.baseId || this.presetId; this.dirty = !!last.dirty; this.importedName = last.importedName || ''; }
    this._applyUnified();
    if (query.get('rage') === '1') { this.params['look.rage.manual'] = true; this.params['look.rage.value'] = 1; }
    this.B = null; this.A = null; this.loading = true; this.hold = 0; this.goneT = 0; this.clock = 0;
    this.stage = new Stage(canvas, { onContextLost: () => this._lost(true), onContextRestored: () => this._lost(false) });
    this.stage.adaptive = this.adaptive; this.stage.quality = this.quality;
    if (this.type.view) this.stage.setViewDef(this.type.view);
    if (query.get('d')) this.stage.rig.goal.dist = this.stage.rig.dist = +query.get('d');
    this.stage.applySettings(this.scene);
    this.lightsTmp = []; this.lastT = performance.now(); this.statsT = 0; this.raf = 0; this._running = false;
  }
  freshScene(env = this.type.envs[0]) { return { env, ...clone(ENV_DEFAULTS[env]), customBg: false, grid: true, depthTint: false }; }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(type, data) { for (const fn of this.listeners) fn(type, data); }

  // ---------- creature ----------
  async rebuild() {
    this.loading = true; this.emit('loading', true);
    this.B?.dispose(); this.A?.dispose(); this.B = this.A = null;
    const lowQuality = QUALITY[this.quality].creature === 'low', ctx = { scene: this.stage.scene, renderer: this.stage.renderer, camera: this.stage.camera, lowQuality };
    ctx.pose = this.auto;
    const B = this.type.create(ctx, this.params), A = this.ab.on ? this.type.create(ctx, this.paramsA()) : null;
    this._builtKey = this._rkey();
    await Promise.all([B.ready, A?.ready]);
    if (this._disposed) { B.dispose(); A?.dispose(); return; }
    this.B = B; this.A = A; this.loading = false; this.hold = 0; this.goneT = 0; this.emit('loading', false); this.emit('creature');
  }
  restart() {   // le creature che sanno ricominciare da sole (la folla) non vengono ricostruite
    if (!this.loading && this.B?.actions.restart && (!this.A || this.A.actions.restart)) { if (this.B.setPose) this._setAuto(false); this.B.actions.restart(); this.A?.actions.restart(); this.hold = 0; return Promise.resolve(); }
    return this.rebuild();
  }
  // i parametri con rebuild:true (es. il seme della folla) si applicano solo alla creazione: se cambiano, ricostruisco (con un attimo di pausa, cosi' uno slider non ricostruisce a ogni pixel)
  _rkey() { const ids = this.schema.filter((p) => p.rebuild).map((p) => p.id); return !ids.length ? '' : ids.map((i) => this.params[i]).join(',') + (this.ab.on ? '|' + ids.map((i) => this.paramsA()[i]).join(',') : ''); }
  _checkRebuild() {
    if (this._rkey() === this._builtKey) return;
    clearTimeout(this._rt); this._rt = setTimeout(() => { if (this._disposed) return; if (this.loading) return this._checkRebuild(); if (this._rkey() !== this._builtKey) this.rebuild(); }, 350);
  }
  _setAuto(v) { if (this.auto !== v) { this.auto = v; this.emit('auto'); } }
  dissolve() { if (this.B?.setPose) this._setAuto(false); this.B?.actions.dissolve(); this.A?.actions.dissolve(); }

  // ---------- parametri ----------
  setParam(id, v) { this.params[id] = v; this._touch(); this._checkRebuild(); }
  setParams(p, { presetId, baseId, dirty = false } = {}) {
    this.params = normalizeParams(this.schema, p).params; this._applyUnified();
    if (presetId !== undefined) this.presetId = presetId; if (baseId !== undefined) this.baseId = baseId;
    this.dirty = dirty; this._persist(); this.emit('params'); this._checkRebuild();
  }
  // Colore unico: un solo colore per occhi, crepe degli occhi e capillari, valido per tutte le creature e ricordato tra una sessione e l'altra.
  // Si riscrive nei parametri ogni volta che se ne caricano di nuovi (preset, azzera, cambio creatura, importazione).
  unified() { const u = this.store.state?.unified; return { on: !!u?.on, color: /^#[0-9a-f]{6}$/i.test(u?.color) ? u.color.toLowerCase() : '#ed5614' }; }
  _applyUnified() {
    const u = this.unified(); if (!u.on) return false;
    const has = (id) => this.schema.some((p) => p.id === id);
    for (const id of ['look.eyes.color', 'look.veins.color', 'fx.veins.color', 'look.cracks.color', 'fx.cracks.color']) if (has(id)) this.params[id] = u.color;
    for (const id of ['look.eyes.mix', 'look.veins.mix', 'look.cracks.mix', 'fx.cracks.mix']) if (has(id)) this.params[id] = 1;
    return true;
  }
  setUnified(patch) {
    this.store.state = { ...this.store.state, unified: { ...this.unified(), ...patch } };
    if (this._applyUnified()) { this._touch(); this.emit('params'); }
    this._persist(); this.emit('unified');
  }
  _touch() { if (!this.dirty) { this.dirty = true; this.emit('dirty'); } this._persistSoon(); }
  presets() { return listPresets(this.creatureId, this.schema, this.store); }
  presetById(id) { return this.presets().find((p) => p.id === id); }
  loadPreset(id) { const p = this.presetById(id); if (!p) return false; this.setParams(p.params, { presetId: id, baseId: id, dirty: false }); return true; }
  resetToInitial() { return this.loadPreset('orig'); }
  // azzera tutto: parametri (preset iniziale), scena (ambiente, luci, nebbia), vista della camera, e la creatura riparte. I preset salvati dall'utente non si toccano.
  resetAll() {
    this.loadPreset('orig');
    this.scene = this.freshScene(); this.stage.applySettings(this.scene); this.stage.setViewDef(this.type.view || {});
    this._persist(); this.emit('scene'); this.emit('reset'); return this.restart();
  }
  resetToBase() { return this.loadPreset(this.baseId) || this.resetToInitial(); }
  currentName() { return this.presetId === 'imported' ? (this.importedName || 'Importato') : (this.presetById(this.presetId)?.name || 'Senza nome'); }
  saveCurrent() {   // sovrascrive il preset dell'utente attivo
    const p = this.presetById(this.presetId); if (!p || p.builtin) return false;
    this.store.user[this.creatureId][this.presetId] = { name: p.name, params: clone(this.params) }; this.dirty = false; this._persist(); this.emit('presets'); return true;
  }
  saveAs(name) {
    const id = uid(); (this.store.user[this.creatureId] ||= {})[id] = { name: name.trim() || 'Preset', params: clone(this.params) };
    this.presetId = id; this.baseId = id; this.dirty = false; this._persist(); this.emit('presets'); return id;
  }
  duplicate(id) {
    const p = this.presetById(id); if (!p) return null; const nid = uid();
    (this.store.user[this.creatureId] ||= {})[nid] = { name: p.name + ' (copia)', params: clone(p.params) }; this._persist(); this.emit('presets'); return nid;
  }
  rename(id, name) { const u = this.store.user[this.creatureId]?.[id]; if (!u || !name.trim()) return false; u.name = name.trim(); this._persist(); this.emit('presets'); return true; }
  remove(id) {
    const u = this.store.user[this.creatureId]; if (!u?.[id]) return false; delete u[id];
    if (this.ab.source === id) this.ab.source = 'orig';
    if (this.presetId === id) { this.presetId = 'orig'; this.baseId = 'orig'; this.dirty = true; }
    this._persist(); this.emit('presets'); return true;
  }
  motionTable() { return this.type.motion || MOTION_PRESETS; }
  motion(key) { this.params = applyMotion(this.schema, this.params, key, this.motionTable()); this._touch(); this.emit('params'); }

  // ---------- esportazione / importazione ----------
  exportDoc(params = this.params) { return serializeConfig(this.creatureId, this.schema, params, this.currentName()); }
  exportText() { return JSON.stringify(this.exportDoc(), null, 2); }
  importText(text) {
    const r = parseConfig(text); if (!r.ok) return r;
    if (r.creature !== this.creatureId) {   // JSON di un'altra creatura: lo salvo come configurazione di lavoro di quella e passo a lei
      const st = this.store.state ||= {}; (st.creatures ||= {})[r.creature] = { params: r.params, presetId: 'imported', baseId: 'orig', dirty: true, importedName: r.name };
      this.persistOk = saveStore(this.store); r.switching = true; this.switchTo(r.creature, 300); return r;
    }
    this.setParams(r.params, { presetId: 'imported', baseId: 'orig', dirty: true }); this.importedName = r.name;
    return r;
  }
  // cambio creatura: ricarico la pagina con ?c=<id> (UI, schema, vista e scena si rigenerano da zero: piu' robusto che rimontare tutto a caldo)
  switchTo(id, delay = 0) {
    if (!CREATURE_TYPES[id] || id === this.creatureId) return false;
    this._persist(); this.store.state.creature = id; saveStore(this.store); this._running = false;
    const u = new URL(location.href); u.searchParams.set('c', id); u.searchParams.delete('d');
    setTimeout(() => { location.href = u.toString(); }, delay); return true;
  }
  // verifica l'adapter usato dal gioco su una creatura nuova (non mostrata): applica la configurazione e restituisce il rapporto
  async verifyGameAdapter() {
    if (this.creatureId === 'hall-crowd') {
      const scene = new THREE.Scene(), group = new THREE.Group(); scene.add(group);
      const A = createHallPortal({ scene, group, lowQuality: true, look: hallCrowdCreateOptions(this.params) });
      try { return await applyCreatureConfig(A, this.exportDoc()); } finally { A.release?.(); group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); scene.remove(group); }
    }
    if (this.creatureId === 'smoke-vortex') {
      const scene = new THREE.Scene(), A = createSmokeVortex({ scene, lowQuality: true, size: 2, params: { rotK: 3 } });
      try { return await applyCreatureConfig(A, this.exportDoc()); } finally { A.dispose(); }
    }
    const scene = new THREE.Scene(), player = { pos: new THREE.Vector3(.3, 1.62, -21), forward: new THREE.Vector3(0, 0, -1) };
    const d = createFlowDrain({ scene, tunnel: null, player, lights: { lamps: [0, 0, 0, 1], lamp() {} }, audio: {}, glass: { done: true }, lowQuality: true });
    try {
      const { upgradeTunnelEyes } = await import('../../../js/events/portal-eyes.js'); upgradeTunnelEyes(d);
      return await applyCreatureConfig(d, this.exportDoc());
    } finally { d.group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); d.grate?.geometry.dispose(); d.grate?.material.dispose(); scene.remove(d.group); }
  }

  // ---------- confronto A/B ----------
  async setAB(on) {
    this.ab.on = !!on; if (on && !this.ab.snap) this.ab.snap = clone(this.defaultsA());
    await this.rebuild(); this.emit('ab');
  }
  defaultsA() { return this.presetById(this.ab.source)?.params || defaultsOf(this.schema); }
  paramsA() { return this.ab.source === 'snap' ? this.ab.snap : (this.presetById(this.ab.source)?.params || defaultsOf(this.schema)); }
  setSnapshot() { this.ab.snap = clone(this.params); this.ab.source = 'snap'; this.emit('ab'); this._checkRebuild(); }
  setSourceA(id) { this.ab.source = id; this.emit('ab'); this._checkRebuild(); }

  // ---------- scena e qualita' ----------
  setEnv(env) {
    const keep = { customBg: this.scene.customBg, grid: this.scene.grid };
    this.scene = { env, ...clone(ENV_DEFAULTS[env]), ...keep }; if (!this.scene.customBg) this.scene.bg = ENV_DEFAULTS[env].bg;
    this.stage.applySettings(this.scene); this._persist(); this.emit('scene');
  }
  sceneChanged() { this.stage.applySettings(this.scene); this._persistSoon(); }
  async setQuality(q) {
    this.quality = q; this.stage.adapt = 1; this.stage.setQuality(q); this._persist(); this.emit('quality');
    await this.rebuild();
  }
  setAdaptive(on) { this.adaptive = on; this.stage.adaptive = on; this.stage.adapt = 1; this.stage._applySize(); this._persist(); }

  _persistSoon() { clearTimeout(this._pt); this._pt = setTimeout(() => this._persist(), 400); }
  _persist() {
    clearTimeout(this._pt);
    this.store.state = { creature: this.creatureId, scene: this.creatureId === 'flow-smoke' ? this.scene : this.store.state?.scene, scenes: { ...(this.store.state?.scenes || {}), [this.creatureId]: this.scene }, unified: this.store.state?.unified, quality: this.quality, adaptive: this.adaptive, creatures: { ...(this.store.state?.creatures || {}), [this.creatureId]: { params: this.params, presetId: this.presetId, baseId: this.baseId, dirty: this.dirty, importedName: this.importedName || '' } } };
    this.persistOk = saveStore(this.store);
  }
  _lost(v) {
    // Il renderer di Three ricrea da solo le risorse GPU al ripristino (le carica di nuovo al primo disegno): qui basta mettere in pausa il rendering e avvisare.
    this.emit('lost', v);
  }

  // ---------- ciclo ----------
  start() { if (this._running) return; this._running = true; this.lastT = performance.now(); const f = (now) => { if (!this._running) return; this.raf = requestAnimationFrame(f); this.frame(now); }; this.raf = requestAnimationFrame(f); }
  layout() {
    const W = this.stage.width, H = this.stage.height, ab = this.ab.on && this.A;
    if (!ab) return [{ x: 0, y: 0, w: W, h: H, role: 'B' }];
    return H > W ? [{ x: 0, y: 0, w: W, h: Math.floor(H / 2) - 1, role: 'A' }, { x: 0, y: Math.floor(H / 2) + 1, w: W, h: H - Math.floor(H / 2) - 1, role: 'B' }]
      : [{ x: 0, y: 0, w: Math.floor(W / 2) - 1, h: H, role: 'A' }, { x: Math.floor(W / 2) + 1, y: 0, w: W - Math.floor(W / 2) - 1, h: H, role: 'B' }];
  }
  frame(now) {
    const dt = Math.min(.05, (now - this.lastT) / 1000); this.lastT = now;
    const B = this.B, A = this.A, st = this.stage;
    if (!B || this.loading || st.lost) { st.render(dt, now, this.type.target || { x: .3, z: -45 }, []); return; }
    const sdt = this.play ? dt * this.speed : 0, center = new THREE.Vector3(B.position.x, 1.2, B.position.z);
    const env = { lights: st.smokeLights(center, this.lightsTmp), depthTint: this.scene.depthTint, pixelRatio: st.pixelRatio, time: this.clock };
    this.clock += sdt;
    B.update(sdt, this.params, env); if (A) A.update(sdt, this.paramsA(), env);
    if (B.setPose) {   // la folla: «auto» = posa fissa (tutte le figure fuori e ferme); spento = sequenza, a fine corsa si torna alla posa
      B.setPose(this.auto); A?.setPose(this.auto);
      if (!this.auto && this.play && B.autoStep(sdt)) this._setAuto(true);
    }
    else if (this.auto && this.play) {   // ciclo automatico: forma -> tiene ~12 s -> dissolve -> riparte
      const s = B.drain?.state;
      if (s === 'formed') { this.hold += sdt; if (this.hold > 12) { this.dissolve(); this.hold = 0; } } else this.hold = 0;
      if (s === 'gone') { this.goneT += sdt; if (this.goneT > 2 && !this._restarting) { this._restarting = true; this.restart().finally(() => { this._restarting = false; }); } } else this.goneT = 0;
    }
    const views = this.layout().map((v) => {
      const inst = v.role === 'A' ? A : B, P = v.role === 'A' ? this.paramsA() : this.params;
      return { ...v, show: () => { for (const i of [A, B]) if (i) for (const o of i.objects) o.visible = i === inst ? true : false; },
        haze: P['fx.haze.on'] && this.quality !== 'low' ? { on: true, x: inst.position.x, z: inst.position.z, radius: P['fx.haze.radius'], strength: P['fx.haze.strength'] } : null };
    });
    st.render(dt, now, B.position, views);
    if (now - this.statsT > 500) { this.statsT = now; this.emit('stats', this.statsNow()); }
  }
  statsNow() {
    const st = this.stage, s = st.stats(), c = this.B?.status() || {};
    return { fps: st.fps, ms: st.frameMs, quality: QUALITY[this.quality].label, pixelRatio: st.pixelRatio, w: Math.round(st.width * st.pixelRatio), h: Math.round(st.height * st.pixelRatio), adapt: st.adapt, ...s, ...c };
  }
  dispose() { this._disposed = true; this._running = false; cancelAnimationFrame(this.raf); this.B?.dispose(); this.A?.dispose(); this.stage.dispose(); }
}
export { BUILTIN, paramsFor };
