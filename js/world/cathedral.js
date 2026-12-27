// Sala della folla come cattedrale in rovina (tutte le versioni; ?cattedrale=0 torna ai mattoni).
// L'architettura e' DIPINTA (campata del fianco, volta, parete di fondo, con rilievo e luce gia' dentro); il 3D da' solo la
// profondita': archi forati con la navatella in ombra dietro, mezze colonne sui piloni, volta curva a crociera.
// Quando il soffitto si apre (Pac-Man) la volta crolla a blocchi e la parete di fondo perde la cima (setOpen).
import * as THREE from 'three';
import { wetFloor } from './wet-floor.js';

export const CATHEDRAL = { width: 15.6, h: 13.4, wallH: 10.86, halfW: 6, bay: 4, bays: 10, spring: 10.7, apex: 13.1, xBound: 5.15, haze: 0x151b29, hazeDensity: .024 };
const C = CATHEDRAL;
const BASE = 'assets/tex/cattedrale/';
// campata.webp = ritaglio [100..614] x [22..1303] del dipinto: assi dei piloni a x 142 e 614, pavimento a y 1303
const PU = (x) => (x - 100) / 514, PV = (y) => (1303 - y) / 1281;

export function createCathedral({ z0, mats, lowQuality = false }) {
  const group = new THREE.Group(); group.name = 'cattedrale';
  const loads = [], loader = new THREE.TextureLoader();
  const tex = (name, srgb = true, repeat = false) => {
    let done; loads.push(new Promise((r) => { done = r; }));
    const t = loader.load(BASE + name + '.webp', done, undefined, done);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  };
  const bayC = tex('campata'), vaultC = tex('volta'), endC = tex('fondo');
  const wallC = tex('muro', true, true), wallN = tex('muro_n', false, true), floorC = tex('pavimento', true, true), floorN = tex('pavimento_n', false, true);

  // foschia azzurrina in profondita' (al posto della nebbia nera della scena); fall = la volta che crolla; cut = la cima del fondo
  const uni = { uHaze: { value: new THREE.Color(C.haze).convertLinearToSRGB() }, uDens: { value: C.hazeDensity }, uCut: { value: 100 }, uOpen: { value: 0 }, uMoon: { value: new THREE.Color(0x5a6890) } };
  const atmo = (m, { haze = .9, moon = 0, fall = false, cut = false, door = false } = {}) => {
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.fog = false;
    m.onBeforeCompile = function (sh, renderer) {
      prev.call(this, sh, renderer);
      Object.assign(sh.uniforms, uni);
      sh.vertexShader = 'varying vec3 vCW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vCW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'varying vec3 vCW;\nuniform vec3 uHaze; uniform vec3 uMoon; uniform float uDens; uniform float uCut; uniform float uOpen;\n' + sh.fragmentShader
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          ${moon ? `totalEmissiveRadiance += diffuseColor.rgb * uMoon * ${moon.toFixed(2)} * mix(.55, 1.0, smoothstep(0., 1.3, vCW.y));` : ''}`)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          ${fall ? `if (uOpen > .001) { vec2 cell = floor(vCW.xz * 1.1); float n = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
            float d = clamp(length(vec2(vCW.x / 7.0, (vCW.z - ${(z0 - 20).toFixed(1)}) / 20.0)), 0., 1.); if (n * .45 + d * .55 < uOpen * 1.5 - .06) discard; }` : ''}
          ${door ? 'if (abs(vCW.x) < 1.22 && vCW.y < 3.0) discard;' : ''}
          ${cut ? 'if (vCW.y > uCut + .45 * sin(vCW.x * 2.3) + .2 * sin(vCW.x * 7.1)) discard;' : ''}
          float hzD = distance(vCW, cameraPosition) * uDens;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, (1.0 - exp(-hzD * hzD)) * ${haze.toFixed(2)});`);
    };
    m.customProgramCacheKey = () => `${key}|catt2-${haze}-${moon}-${fall}-${cut}-${door}`;
    return m;
  };
  // dipinto: la luce e' gia' nell'immagine (emissiva), torcia e candele la scaldano un poco (diffusa)
  const painted = (map, { glow = .8, lit = .55, ...o } = {}) => {
    const m = new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: new THREE.Color(glow, glow, glow), color: new THREE.Color(lit, lit, lit), side: THREE.DoubleSide });
    if (map === bayC) m.alphaTest = .5;
    return atmo(m, o);
  };

  // pavimento, muri delle navatelle, parete d'ingresso: li costruisce buildRoom con questi materiali
  const stone = (color, moon) => { const m = new THREE.MeshLambertMaterial({ map: wallC, normalMap: wallN, color, vertexColors: true }); m.normalScale.set(1.3, 1.3); return atmo(m, { moon }); };
  const floorMat = new THREE.MeshStandardMaterial({ map: floorC, normalMap: floorN, roughness: .55, vertexColors: true, color: 0xffffff });
  floorMat.normalScale.set(1.4, 1.4);
  const materials = { ...mats, cwall: stone(0x8d8a86, .55), cfloor: atmo(wetFloor(floorMat), { moon: 1.9 }), cceil: stone(0x55555c, .2) };

  // ---------- geometria: tutto cio' che ha lo stesso materiale finisce in un solo mesh ----------
  const merge = (list) => {
    const P = [], N = [], U = [];
    for (const src of list) { const g = src.index ? src.toNonIndexed() : src; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); U.push(...g.attributes.uv.array); if (g !== src) g.dispose(); src.dispose(); }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    out.computeBoundingSphere(); return out;
  };
  const add = (list, mat) => { const m = new THREE.Mesh(merge(list), mat); group.add(m); return m; };
  // rettangolo di texture [u0..u1] x [v0..v1] su una geometria con uv 0..1
  const uvRect = (g, u0, u1, v0, v1) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u0 + u.getX(i) * (u1 - u0), v0 + u.getY(i) * (v1 - v0)); return g; };

  // ---------- fianchi: la campata dipinta ripetuta, due strati (il secondo, in ombra, da' spessore agli archi) ----------
  const piers = Array.from({ length: C.bays + 1 }, (_, k) => z0 - C.bay * k), bays = Array.from({ length: C.bays }, (_, k) => z0 - C.bay * (k + .5));
  const front = [], back = [];
  for (const sx of [-1, 1]) for (const z of bays) {
    const plane = (x) => uvRect(new THREE.PlaneGeometry(C.bay, C.wallH), PU(142), PU(614), 0, 1).rotateY(-sx * Math.PI / 2).translate(sx * x, C.wallH / 2, z);
    front.push(plane(5.95)); back.push(plane(6.34));
  }
  add(front, painted(bayC, { glow: .78 })); add(back, painted(bayC, { glow: .2, lit: .18 }));
  // mezze colonne sui piloni (coprono le giunture tra una campata e l'altra) con base e capitelli, presi dallo stesso dipinto
  const shafts = [];
  for (const sx of [-1, 1]) for (const z of piers) {
    const col = (rt, rb, y0, y1, px0, px1, py0, py1) => shafts.push(uvRect(new THREE.CylinderGeometry(rt, rb, y1 - y0, 10, 1, true, sx < 0 ? 0 : Math.PI, Math.PI), PU(px0), PU(px1), PV(py1), PV(py0)).translate(sx * 5.95, (y0 + y1) / 2, z));
    col(.27, .27, .4, 7.6, 108, 176, 420, 1240);
    col(.36, .42, 0, .4, 96, 190, 1248, 1302);
    col(.4, .3, 7.55, 7.95, 96, 190, 392, 420);
    col(.17, .2, 7.95, 10.2, 110, 172, 245, 390);
  }
  add(shafts, painted(bayC, { glow: .82 }));
  // nelle navatelle, dietro gli archi: le nicchie con le statue (ritagliate dalla parete di fondo), nella penombra
  const niches = [];
  for (const sx of [-1, 1]) bays.forEach((z, i) => {
    const left = (i + (sx > 0 ? 1 : 0)) % 2;
    niches.push(uvRect(new THREE.PlaneGeometry(3.6, 4.6), left ? 0 : 808 / 1024, left ? 216 / 1024 : 1, 1 - 800 / 1024, 1 - 525 / 1024).rotateY(-sx * Math.PI / 2).translate(sx * 7.7, 2.3, z));
  });
  add(niches, painted(endC, { glow: .55, lit: .3 }));

  // ---------- volta a crociera: cinque campate da 8 m, curve, con il soffitto dipinto visto da sotto ----------
  const prof = (t) => (Math.sqrt(1.6 * 1.6 - (t + .45) * (t + .45)) - Math.sqrt(1.6 * 1.6 - 1.45 * 1.45)) / (Math.sqrt(1.6 * 1.6 - .45 * .45) - Math.sqrt(1.6 * 1.6 - 1.45 * 1.45));
  const vault = [];
  for (let k = 0; k < 5; k++) {
    const g = new THREE.PlaneGeometry(12, 8, 24, 16), p = g.attributes.position;
    g.rotateX(Math.PI / 2);
    for (let i = 0; i < p.count; i++) {
      const x = Math.min(1, Math.abs(p.getX(i)) / 6), z = Math.min(1, Math.abs(p.getZ(i)) / 4);
      const h = Math.max(prof(x), prof(z) * (1 - Math.pow(x, 8)));   // le due botti si incrociano: lo spigolo cade sui costoloni dipinti
      p.setY(i, C.spring + (C.apex - C.spring) * h);
    }
    g.computeVertexNormals(); vault.push(g.translate(0, 0, z0 - 4 - 8 * k));
  }
  add(vault, painted(vaultC, { glow: .62, lit: .25, haze: .8, fall: true }));

  // ---------- parete di fondo ----------
  const end = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), painted(endC, { glow: .95, lit: .35, haze: .55, cut: true }));
  end.position.set(0, 6, z0 - 39.93); group.add(end);
  // anche alle spalle: la stessa vetrata attorno al portone d'ingresso
  const entry = new THREE.Mesh(new THREE.PlaneGeometry(12, 12).rotateY(Math.PI), painted(endC, { glow: .7, lit: .35, haze: .7, cut: true, door: true }));
  entry.position.set(0, 6, z0 - .04); group.add(entry);
  // il buio che chiude: sopra il fondo e in testa alle navatelle
  const night = atmo(new THREE.MeshBasicMaterial({ color: 0x07090d, side: THREE.DoubleSide }), { haze: .5, cut: true });
  const dark = [new THREE.PlaneGeometry(12, 1.6).translate(0, 12.75, z0 - 39.94)];
  for (const sx of [-1, 1]) dark.push(new THREE.PlaneGeometry(1.9, C.h).translate(sx * 6.92, C.h / 2, z0 - 39.9));
  add(dark, night);

  // macerie vere lungo i muri
  let sd = 19; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const rubble = [];
  for (let i = 0, n = lowQuality ? 30 : 70; i < n; i++) {
    const sx = rnd() < .5 ? -1 : 1, z = z0 - 3 - rnd() * 36, x = sx * (5.9 - Math.pow(rnd(), 2) * 1.3), s = .06 + Math.pow(rnd(), 2.4) * .28;
    const g = new THREE.BoxGeometry(s * (1 + rnd()), s * (.5 + rnd() * .6), s * (1 + rnd() * .7)); uvRect(g, 0, s * .7, 0, s * .7);
    g.rotateX((rnd() - .5) * .9); g.rotateY(rnd() * 6.3); g.rotateZ((rnd() - .5) * .9); rubble.push(g.translate(x, s * .28, z));
  }
  add(rubble, atmo(new THREE.MeshLambertMaterial({ map: wallC, color: 0x8d8a86 }), { moon: .6 }));

  // ---------- fasci di luna dai finestroni, lumi sull'altare ----------
  const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  if (!lowQuality) {
    const beam = paint(64, 128, (g, w, h) => {
      const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(160,185,225,.9)'); v.addColorStop(.7, 'rgba(130,155,200,.25)'); v.addColorStop(1, 'rgba(120,140,190,0)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'destination-in'; const x = g.createLinearGradient(0, 0, w, 0); x.addColorStop(0, 'rgba(0,0,0,0)'); x.addColorStop(.5, '#000'); x.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = x; g.fillRect(0, 0, w, h);
    });
    const rays = [2, 5, 8].map((k) => new THREE.PlaneGeometry(1.7, 10).rotateZ(.72).translate(-2.3, 5.7, bays[k]));
    add(rays, new THREE.MeshBasicMaterial({ map: beam, transparent: true, opacity: .075, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  }
  const ember = paint(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 1, 32, 32, 30); r.addColorStop(0, 'rgba(255,190,140,1)'); r.addColorStop(.2, 'rgba(255,80,40,.6)'); r.addColorStop(1, 'rgba(160,10,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const embers = [[450, 868], [574, 872]].map(([px, py]) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ember, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: .7 })); s.scale.setScalar(.75); s.position.set((px / 1024 - .5) * 12, (1 - py / 1024) * 12, z0 - 39.8); group.add(s); return s; });

  // candelabri di ferro al posto dei lampioni (la luce e il bagliore li mette la sala, nello stesso punto)
  const candelabra = (anchors) => {
    const iron = [], wax = [];
    for (const [x, y, z] of anchors) {
      const c = (rt, rb, y0, y1, ox = 0, list = iron) => list.push(new THREE.CylinderGeometry(rt, rb, y1 - y0, 7, 1, true).translate(x + ox, (y0 + y1) / 2, z));
      c(.1, .34, 0, .16); c(.045, .07, .16, y - .34); for (const k of [.9, 1.9, 2.8]) c(.09, .09, k, k + .07);
      iron.push(new THREE.BoxGeometry(.62, .05, .05).translate(x, y - .34, z));
      for (const ox of [-.29, 0, .29]) { const h = ox ? y - .12 : y; c(.075, .04, h - .24, h - .2, ox); c(.035, .04, h - .2, h - .02, ox, wax); }
    }
    add(iron, atmo(new THREE.MeshLambertMaterial({ color: 0x17151a }))); add(wax, new THREE.MeshBasicMaterial({ color: 0xb99f76, fog: false }));
  };

  let t = 0;
  const update = (dt) => {
    t += dt;
    embers.forEach((e, i) => { e.material.opacity = (end.visible ? .55 : 0) + .2 * Math.sin(t * 3.1 + i * 2) * Math.sin(t * 1.7 + i); });
  };
  // 0 = chiusa; salendo, la volta si sgretola dal centro e il fondo perde la cima
  const setOpen = (k) => {
    uni.uOpen.value = k;
    const s = Math.max(0, Math.min(1, k / .7)); uni.uCut.value = k < .002 ? 100 : 13.6 - s * s * (3 - 2 * s) * 5.2;
  };

  return { group, materials, ready: Promise.all(loads), candelabra, update, setOpen };
}
