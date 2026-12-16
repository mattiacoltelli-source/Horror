// Palco 3D del laboratorio: renderer, camera orbitale (touch e mouse), ambienti, luci, vista singola o A/B, risoluzione adattiva,
// distorsione dell'aria (post-processing opzionale) e gestione della perdita del contesto WebGL. Non conosce nessuna creatura in particolare.
import * as THREE from 'three';
import { getNoiseTexture } from '../../../js/events/drain-presence-flow.js';

const TAU = Math.PI * 2;
export const QUALITY = {   // tetto del pixel ratio e livello della creatura
  low: { label: 'BASSA', pr: 1, creature: 'low' },
  medium: { label: 'MEDIA', pr: 1.5, creature: 'full' },
  high: { label: 'ALTA', pr: 2, creature: 'full' },
};
export const ENV_DEFAULTS = {
  tunnel: { bg: '#000000', fog: { on: true, density: .085, color: '#030405' }, hemi: { on: true, intensity: .55, color: '#8c97a8' }, torch: { on: true, intensity: 8, color: '#ffe2b8' }, side: { on: false, intensity: 14, color: '#8fb4ff', angle: 80, height: 1.8, dist: 3.2 }, back: { on: false, intensity: 16, color: '#ff5a2a', angle: 180, height: 1.8, dist: 3.5 } },
  black: { bg: '#000000', fog: { on: false, density: .06, color: '#000000' }, hemi: { on: false, intensity: .3, color: '#8c97a8' }, torch: { on: false, intensity: 8, color: '#ffe2b8' }, side: { on: false, intensity: 14, color: '#8fb4ff', angle: 80, height: 1.8, dist: 3.2 }, back: { on: false, intensity: 16, color: '#ff5a2a', angle: 180, height: 1.8, dist: 3.5 } },
  neutral: { bg: '#7f868d', fog: { on: false, density: .03, color: '#7f868d' }, hemi: { on: true, intensity: 1.6, color: '#ffffff' }, torch: { on: false, intensity: 8, color: '#ffffff' }, side: { on: false, intensity: 14, color: '#ffffff', angle: 80, height: 1.8, dist: 3.2 }, back: { on: false, intensity: 16, color: '#ffffff', angle: 180, height: 1.8, dist: 3.5 } },
};
ENV_DEFAULTS.hall = { bg: '#000000', fog: { on: true, density: .034, color: '#040506' }, hemi: { on: true, intensity: .22, color: '#6a7488' }, torch: { on: false, intensity: 8, color: '#ffe2b8' }, side: { on: false, intensity: 14, color: '#8fb4ff', angle: 80, height: 2.2, dist: 5 }, back: { on: false, intensity: 14, color: '#ff8a5a', angle: 180, height: 2.2, dist: 5 } };
export const defaultScene = () => ({ env: 'tunnel', ...JSON.parse(JSON.stringify(ENV_DEFAULTS.tunnel)), customBg: false, grid: true, depthTint: false });

const HAZE_FRAG = `uniform sampler2D tScene, uNoise; uniform vec2 uCenter; uniform float uTime, uRadius, uStr, uAspect; varying vec2 vUv;
  void main() {
    vec2 d = vUv - uCenter; d.x *= uAspect; float r = length(d) / max(uRadius, 1e-3);
    float m = (1.0 - smoothstep(.25, 1.0, r)) * uStr;
    vec2 n1 = texture2D(uNoise, vUv * vec2(2.2, 1.4) * vec2(1.0, 1.0 / uAspect) + vec2(uTime * .02, -uTime * .16)).gb - .5;
    vec2 n2 = texture2D(uNoise, vUv * vec2(5.5, 3.5) * vec2(1.0, 1.0 / uAspect) + vec2(-uTime * .03, -uTime * .28)).rg - .5;
    vec2 off = (n1 * .8 + n2 * .45) * m * .06 * vec2(1.0 / uAspect, 1.0);   // il calore sale e deforma lo sfondo attorno al corpo
    gl_FragColor = vec4(texture2D(tScene, vUv + off).rgb, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class Stage {
  constructor(canvas, { onContextLost = () => {}, onContextRestored = () => {} } = {}) {
    this.canvas = canvas; this.onContextLost = onContextLost; this.onContextRestored = onContextRestored;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    const r = this.renderer;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15; r.outputColorSpace = THREE.SRGBColorSpace; r.autoClear = true;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(68, 1, .05, 90); this.camera.rotation.order = 'YXZ';
    this.quality = 'medium'; this.adaptive = true; this.adapt = 1; this.width = 1; this.height = 1; this.lost = false;
    this.rig = { yaw: 0, pitch: .08, dist: 3.8, pan: new THREE.Vector3(), goal: { yaw: 0, pitch: .08, dist: 3.8, pan: new THREE.Vector3() }, close: false, panScale: 1 };
    this.target = new THREE.Vector3(.3, 1.25, -45); this.viewDef = { dist: 3.8, pitch: .08, ty: 1.25, panLimit: 1, close: { dist: 1.7, panY: .62, pitch: .04 }, maxDist: 40 };
    this.settings = defaultScene(); this.fps = 0; this.frameMs = 16; this._acc = 0; this._n = 0; this._lastAdapt = 0;
    this.lights = {
      hemi: new THREE.HemisphereLight(0xffffff, 0x222428, 1), torch: new THREE.PointLight(0xffffff, 1, 14, 1.6),
      side: new THREE.PointLight(0xffffff, 1, 16, 1.4), back: new THREE.PointLight(0xffffff, 1, 16, 1.4),
    };
    for (const l of Object.values(this.lights)) this.scene.add(l);
    this.env = new THREE.Group(); this.scene.add(this.env); this._buildEnvironments();
    this.haze = null;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.onContextLost(); });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.haze = null; this.onContextRestored(); });
    this._bindPointer(); this.applySettings(this.settings);
  }

  // ---------- ambienti ----------
  _buildEnvironments() {
    const mk = (name) => { const g = new THREE.Group(); g.name = name; g.visible = false; this.env.add(g); return g; };
    this.tunnelGroup = mk('tunnel'); this.neutralGroup = mk('neutro'); this.hallGroup = mk('sala');
    const wall = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: .92 }), floorMat = new THREE.MeshStandardMaterial({ color: 0x0f1012, roughness: .8 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 120), floorMat); floor.rotation.x = -Math.PI / 2; floor.position.set(.3, 0, -20); this.tunnelGroup.add(floor);
    for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(120, 3.4), wall); w.rotation.y = -s * Math.PI / 2; w.position.set(.3 + s * 1.6, 1.7, -20); this.tunnelGroup.add(w); }
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 120), wall); ceil.rotation.x = Math.PI / 2; ceil.position.set(.3, 3.4, -20); this.tunnelGroup.add(ceil);
    // neutro: pavimento chiaro, griglia da 1 m, anelli di distanza e righello verticale: servono a leggere volume e profondita' senza farsi ingannare dalle luci
    const nf = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0x9aa1a8, roughness: 1 })); nf.rotation.x = -Math.PI / 2; nf.position.set(.3, -.002, -20); this.neutralGroup.add(nf);
    this.grid = new THREE.GridHelper(120, 120, 0x4a5058, 0x6d747b); this.grid.position.set(.3, 0, -20); this.grid.material.transparent = true; this.grid.material.opacity = .55; this.neutralGroup.add(this.grid);
    this.rings = new THREE.Group(); const ringMat = new THREE.LineBasicMaterial({ color: 0x2c3036, transparent: true, opacity: .8 });
    for (let k = 1; k <= 5; k++) { const pts = []; for (let i = 0; i <= 64; i++) pts.push(new THREE.Vector3(Math.cos(i / 64 * TAU) * k, .003, Math.sin(i / 64 * TAU) * k)); this.rings.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ringMat)); }
    const rulerPts = []; for (let i = 0; i <= 10; i++) { const y = i * .25; rulerPts.push(new THREE.Vector3(0, y, 0), new THREE.Vector3(i % 2 ? .12 : .22, y, 0)); } rulerPts.push(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 2.5, 0));
    this.ruler = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(rulerPts), new THREE.LineBasicMaterial({ color: 0x1d2024 })); this.ruler.position.set(1.4, 0, 0); this.rings.add(this.ruler);
    this.neutralGroup.add(this.rings);
    // sala della folla: stesse misure del gioco (x ±5.5, y 0..5.6, z da -50 a -92), pareti scure e le tre lampade calde
    const hm = new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: .92 }), pl = (w, h, x, y, z, rx, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), hm); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); this.hallGroup.add(m); };
    pl(11.2, 44, 0, 0, -70, -Math.PI / 2, 0); pl(11.2, 44, 0, 5.6, -70, Math.PI / 2, 0); pl(44, 5.6, -5.6, 2.8, -70, 0, Math.PI / 2); pl(44, 5.6, 5.6, 2.8, -70, 0, -Math.PI / 2); pl(11.2, 5.6, 0, 2.8, -92, 0, 0);
    for (const [x, z] of [[-3.4, -61.5], [3.6, -86.5], [-3.6, -86]]) { const l = new THREE.PointLight(0xffc27a, 5, 14, 2); l.position.set(x, 3.4, z); this.hallGroup.add(l); }
  }

  applySettings(s) {
    this.settings = s; const e = s.env;
    this.tunnelGroup.visible = e === 'tunnel'; this.neutralGroup.visible = e === 'neutral'; this.hallGroup.visible = e === 'hall';
    this.grid.visible = this.rings.visible = !!s.grid;
    this.scene.background = new THREE.Color(s.customBg || e === 'neutral' || e === 'black' ? s.bg : '#000000');
    if (e === 'tunnel' && !s.customBg) this.scene.background.set('#000000');
    if (s.fog.on) { this.scene.fog = this.scene.fog?.isFogExp2 ? this.scene.fog : new THREE.FogExp2(0, 0); this.scene.fog.density = s.fog.density; this.scene.fog.color.set(s.fog.color); } else this.scene.fog = null;
    const L = this.lights;
    L.hemi.visible = s.hemi.on; L.hemi.intensity = s.hemi.intensity; L.hemi.color.set(s.hemi.color); L.hemi.groundColor.set(s.hemi.color).multiplyScalar(.25);
    L.torch.visible = s.torch.on; L.torch.intensity = s.torch.intensity; L.torch.color.set(s.torch.color);
    for (const k of ['side', 'back']) { L[k].visible = s[k].on; L[k].intensity = s[k].intensity; L[k].color.set(s[k].color); }
    this._fogDirty = true;
  }

  // luci per il fumo (ShaderMaterial: ignora le luci di Three): direzione dal centro della creatura e colore premoltiplicato
  smokeLights(center, out) {
    out.length = 0; const s = this.settings, add = (pos, color, k) => { const d = new THREE.Vector3().subVectors(pos, center).normalize(); const c = new THREE.Color(color); out.push({ dir: d, color: new THREE.Vector3(c.r * k, c.g * k, c.b * k) }); };
    if (s.torch.on) add(this.camera.position, s.torch.color, Math.min(1.5, s.torch.intensity / 14));
    for (const k of ['side', 'back']) if (s[k].on) add(this.lights[k].position, s[k].color, Math.min(1.5, s[k].intensity / 18));
    return out;
  }

  // ---------- camera ----------
  setView(name) {
    const g = this.rig.goal, cur = this.rig; this.rig.close = false;
    const yaw = { front: 0, side: Math.PI / 2, back: Math.PI, top: cur.goal.yaw }[name] ?? 0;
    g.yaw = cur.goal.yaw + Math.atan2(Math.sin(yaw - cur.goal.yaw), Math.cos(yaw - cur.goal.yaw));
    g.pitch = name === 'top' ? 1.5 : this.viewDef.pitch; g.pan.set(0, 0, 0);
    if (name === 'top') { this._distBefore ??= g.dist; g.dist = Math.max(g.dist, this.viewDef.dist * 1.8); } else if (this._distBefore) { g.dist = this._distBefore; this._distBefore = null; }
  }
  // vista predefinita della creatura corrente: { dist, pitch, ty (altezza del punto guardato), panLimit, close: { dist, panY, pitch } }
  setViewDef(v) { this.viewDef = { dist: 3.8, pitch: .08, ty: 1.25, panLimit: 1, close: { dist: 1.7, panY: .62, pitch: .04 }, maxDist: 40, ...v }; this._distBefore = null; this.rig.close = false; const g = this.rig.goal, d = this.viewDef; g.yaw = 0; g.pitch = d.pitch; g.dist = d.dist; g.pan.set(0, 0, 0); this.rig.yaw = 0; this.rig.pitch = d.pitch; this.rig.dist = d.dist; this.rig.pan.set(0, 0, 0); }
  resetView() { const g = this.rig.goal, d = this.viewDef; this.rig.close = false; g.yaw = this.rig.yaw + Math.atan2(Math.sin(-this.rig.yaw), Math.cos(-this.rig.yaw)); g.pitch = d.pitch; g.dist = d.dist; g.pan.set(0, 0, 0); }
  toggleClose() {
    const g = this.rig.goal; this.rig.close = !this.rig.close;
    const d = this.viewDef;
    if (this.rig.close) { g.dist = d.close.dist; g.pan.set(0, d.close.panY, d.close.panZ || 0); g.pitch = d.close.pitch; } else { g.dist = d.dist; g.pan.set(0, 0, 0); g.pitch = d.pitch; }
    return this.rig.close;
  }
  zoom(k) { const g = this.rig.goal; g.dist = Math.min(this.viewDef.maxDist, Math.max(.6, g.dist * k)); }
  _bindPointer() {
    const c = this.canvas, ptrs = new Map(); let pinch = 0, mid = null;
    const dist2 = () => { const [a, b] = [...ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    const mid2 = () => { const [a, b] = [...ptrs.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
    const pan = (dx, dy) => {
      const g = this.rig.goal, cam = this.camera, k = g.dist * .0016 * (this.rig.panScale || 1);
      const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
      g.pan.addScaledVector(right, -dx * k).addScaledVector(up, dy * k);
      const L = this.viewDef.panLimit; g.pan.x = Math.max(-6 * L, Math.min(6 * L, g.pan.x)); g.pan.y = Math.max(-1.2 * L, Math.min(4 * L, g.pan.y)); g.pan.z = Math.max(-8 * L, Math.min(8 * L, g.pan.z));
    };
    c.addEventListener('pointerdown', (e) => { try { c.setPointerCapture?.(e.pointerId); } catch { /* il puntatore e' gia' finito */ } ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button, shift: e.shiftKey }); if (ptrs.size === 2) { pinch = dist2(); mid = mid2(); } });
    c.addEventListener('pointermove', (e) => {
      const p = ptrs.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      const g = this.rig.goal;
      if (ptrs.size === 1) {
        if (p.b === 2 || p.b === 1 || p.shift) pan(dx, dy);
        else { g.yaw -= dx * .0065; g.pitch = Math.max(-.5, Math.min(1.5, g.pitch + dy * .005)); this.rig.close = false; }
      } else if (ptrs.size === 2) {
        const d = dist2(), m = mid2(); if (pinch > 0) g.dist = Math.min(this.viewDef.maxDist, Math.max(.6, g.dist * pinch / Math.max(20, d))); pinch = d; pan(m.x - mid.x, m.y - mid.y); mid = m;
      }
    });
    const up = (e) => { ptrs.delete(e.pointerId); pinch = 0; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * .0012)); }, { passive: false });
  }
  _updateCamera(dt) {
    const r = this.rig, g = r.goal, k = 1 - Math.exp(-dt * 12);
    r.yaw += (g.yaw - r.yaw) * k; r.pitch += (g.pitch - r.pitch) * k; r.dist += (g.dist - r.dist) * k; r.pan.lerp(g.pan, k);
    const t = this.target, cp = Math.cos(r.pitch);
    this.camera.position.set(t.x + r.pan.x + Math.sin(r.yaw) * cp * r.dist, t.y + r.pan.y + Math.sin(r.pitch) * r.dist, t.z + r.pan.z + Math.cos(r.yaw) * cp * r.dist);
    this.camera.lookAt(t.x + r.pan.x, t.y + r.pan.y, t.z + r.pan.z); this.camera.updateMatrixWorld(true);
    const s = this.settings;   // luci che dipendono dalla creatura: laterale e posteriore girano attorno a lei; la torcia segue la camera
    this.lights.torch.position.copy(this.camera.position);
    for (const key of ['side', 'back']) { const l = s[key], a = l.angle * Math.PI / 180; this.lights[key].position.set(t.x + Math.sin(a) * l.dist, l.height, t.z + Math.cos(a) * l.dist); }
    this.neutralGroup.visible && (this.rings.position.set(t.x, 0, t.z));
  }

  // ---------- dimensioni e qualita' ----------
  setQuality(q) { this.quality = q; this._applySize(); }
  _applySize() {
    const cap = QUALITY[this.quality].pr, dpr = Math.min(window.devicePixelRatio || 1, cap), pr = Math.max(.5, dpr * (this.adaptive ? this.adapt : 1));
    this.renderer.setPixelRatio(pr); this.renderer.setSize(this.width, this.height, false); this.pixelRatio = pr;
  }
  resize(w, h) { this.width = Math.max(1, Math.floor(w)); this.height = Math.max(1, Math.floor(h)); this.canvas.style.width = this.width + 'px'; this.canvas.style.height = this.height + 'px'; this._applySize(); }
  _trackFps(dt, now) {
    this._acc += dt; this._n++;
    if (this._acc >= .5) {
      this.frameMs = this._acc / this._n * 1000; this.fps = this._n / this._acc; this._acc = 0; this._n = 0;
      if (this.adaptive && !this.lost && now - this._lastAdapt > 1500) {   // risoluzione adattiva: scende in fretta, risale piano
        if (this.fps < 40 && this.adapt > .55) { this.adapt = Math.max(.55, this.adapt - .1); this._lastAdapt = now; this._applySize(); }
        else if (this.fps > 57 && this.adapt < 1) { this.adapt = Math.min(1, this.adapt + .05); this._lastAdapt = now; this._applySize(); }
      }
    }
  }

  // ---------- rendering ----------
  // views: [{ x, y, w, h, show: () => void }] in pixel CSS; show() rende visibile solo la creatura di quella vista
  render(dt, now, followPos, views) {
    if (this.lost) return;
    this._trackFps(dt, now);
    this.target.set(followPos.x, this.viewDef.ty, followPos.z); this._updateCamera(dt);
    const r = this.renderer, multi = this._multi = views.length > 1;
    r.setScissorTest(multi); r.setClearColor(this.scene.background, 1);
    for (const v of views) {
      v.show?.();
      const y = this.height - v.y - v.h; r.setViewport(v.x, y, v.w, v.h); if (multi) r.setScissor(v.x, y, v.w, v.h);
      this.camera.aspect = v.w / v.h; this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld(true);
      if (v.haze && v.haze.on) this._renderHaze(v, now); else r.render(this.scene, this.camera);
    }
    r.setScissorTest(false);
  }
  _renderHaze(v, now) {
    const r = this.renderer, H = this.haze || (this.haze = this._makeHaze()), pr = this.pixelRatio * .8, w = Math.max(8, Math.round(v.w * pr)), h = Math.max(8, Math.round(v.h * pr));
    if (H.rt.width !== w || H.rt.height !== h) H.rt.setSize(w, h);
    const cur = r.getRenderTarget(); r.setRenderTarget(H.rt); r.setScissorTest(false); r.clear(); r.render(this.scene, this.camera); r.setRenderTarget(cur);
    const c = new THREE.Vector3(v.haze.x, 1.15, v.haze.z).project(this.camera), fov = Math.tan(this.camera.fov * Math.PI / 360), dist = this.camera.position.distanceTo(new THREE.Vector3(v.haze.x, 1.15, v.haze.z));
    const u = H.mat.uniforms; u.uCenter.value.set(c.x * .5 + .5, c.y * .5 + .5); u.uAspect.value = v.w / v.h; u.uTime.value = now / 1000;
    u.uRadius.value = (v.haze.radius * .9 / (Math.max(.3, dist) * fov)) * .5; u.uStr.value = v.haze.strength; u.tScene.value = H.rt.texture;
    r.setScissorTest(this._multi ?? false);
    r.render(H.scene, H.cam);
  }
  _makeHaze() {
    const rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const mat = new THREE.ShaderMaterial({ uniforms: { tScene: { value: null }, uNoise: { value: getNoiseTexture() }, uCenter: { value: new THREE.Vector2(.5, .5) }, uTime: { value: 0 }, uRadius: { value: .3 }, uStr: { value: .5 }, uAspect: { value: 1 } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: HAZE_FRAG });
    const scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; scene.add(quad);
    return { rt, mat, scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad };
  }
  stats() { const i = this.renderer.info; return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs?.length ?? 0 }; }
  dispose() {
    this.haze?.rt.dispose(); this.haze?.mat.dispose(); this.haze?.quad.geometry.dispose();
    this.env.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); this.renderer.dispose();
  }
}
