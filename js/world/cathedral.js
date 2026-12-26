// Sala della folla come cattedrale in rovina (tutte le versioni; ?cattedrale=0 torna ai mattoni): navata gotica vera (piloni a fascio, archi a sesto
// acuto, triforio, finestroni, volta a costoloni), statue e rovine scontornate, abside dipinto in fondo.
// Muri e pavimento li costruisce sempre buildRoom: qui si danno i suoi materiali (cwall, cfloor, cceil) e tutto il resto.
// Le volte stanno in un gruppo a parte: quando il soffitto si apre (Pac-Man) volano via con lui (setOpen).
import * as THREE from 'three';
import { wetFloor } from './wet-floor.js';

export const CATHEDRAL = { h: 11.4, xBound: 4.75, pierX: 5.55, bay: 6, moon: 0x8496bd, haze: 0x1b2232, hazeDensity: .024 };
const C = CATHEDRAL;
const BASE = 'assets/tex/cattedrale/', ATLAS = [1344, 756];
// rettangoli (in pixel) del foglio delle rovine
const CUT = {
  bishop: [135, 38, 232, 285], angel: [420, 40, 552, 285], seated: [752, 58, 884, 285], saint: [1110, 72, 1212, 285],
  broken: [524, 245, 636, 507], stump: [760, 345, 856, 507], column: [983, 235, 1077, 507],
  arch1: [57, 522, 331, 724], arch2: [369, 521, 652, 724], fallen: [694, 566, 995, 728], cloister: [1030, 537, 1283, 722],
};

export function createCathedral({ z0, mats, lowQuality = false }) {
  const group = new THREE.Group(); group.name = 'cattedrale';
  const crown = new THREE.Group(); group.add(crown);
  const loads = [], loader = new THREE.TextureLoader();
  const tex = (name, srgb = true, repeat = true) => {
    let done; loads.push(new Promise((r) => { done = r; }));
    const t = loader.load(BASE + name + '.webp', done, undefined, done);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  };
  const wallC = tex('muro'), wallN = tex('muro_n', false), floorC = tex('pavimento'), floorN = tex('pavimento_n', false), atlas = tex('rovine', true, false), apseC = tex('abside', true, false);

  // luce di luna "cotta" (cresce salendo, si spegne al piede dei muri) + foschia azzurrina in profondita': niente luci in piu'
  const uni = { uMoon: { value: new THREE.Color(C.moon) }, uHaze: { value: new THREE.Color(C.haze).convertLinearToSRGB() }, uDens: { value: C.hazeDensity }, uCut: { value: 100 } };
  const atmo = (m, { moon = 1, haze = 1, cut = false } = {}) => {
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.fog = false;
    m.onBeforeCompile = function (sh, renderer) {
      prev.call(this, sh, renderer);
      Object.assign(sh.uniforms, uni);
      sh.vertexShader = 'varying vec3 vCW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vCW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'varying vec3 vCW;\nuniform vec3 uMoon; uniform vec3 uHaze; uniform float uDens; uniform float uCut;\n' + sh.fragmentShader
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += diffuseColor.rgb * uMoon * ${moon.toFixed(2)} * mix(.55, 1.55, smoothstep(.2, 9.5, vCW.y)) * mix(.55, 1.0, smoothstep(0., 1.3, vCW.y));`)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          ${cut ? `if (vCW.y > uCut + .5 * sin(vCW.x * 2.3) + .25 * sin(vCW.x * 7.1)) discard;
          gl_FragColor.rgb *= (1.0 - .93 * smoothstep(6.2, 11.0, vCW.y)) * (1.0 - .6 * smoothstep(3.6, 6.0, abs(vCW.x)));   // il dipinto si perde nel buio: niente bordi` : ''}
          float hzD = distance(vCW, cameraPosition) * uDens;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, (1.0 - exp(-hzD * hzD)) * ${haze.toFixed(2)});`);
    };
    m.customProgramCacheKey = () => `${key}|catt-${moon}-${haze}-${cut}`;
    return m;
  };
  const stone = (extra = {}, o) => { const m = new THREE.MeshLambertMaterial({ map: wallC, normalMap: wallN, ...extra }); m.normalScale.set(1.3, 1.3); return atmo(m, o); };
  const floorMat = new THREE.MeshStandardMaterial({ map: floorC, normalMap: floorN, roughness: .55, vertexColors: true, color: 0xffffff });
  floorMat.normalScale.set(1.4, 1.4);
  const materials = { ...mats, cwall: stone({ vertexColors: true, color: 0xbdb8b0 }), cfloor: atmo(wetFloor(floorMat), { moon: 1.5 }), cceil: stone({ vertexColors: true, color: 0x8a8a90 }, { moon: .5 }) };
  const trim = stone({ color: 0x9c9890 }), trimDark = stone({ color: 0x6d6b68 }, { moon: .8 });

  // ---------- geometria: tutto cio' che ha lo stesso materiale finisce in un solo mesh ----------
  const merge = (list) => {
    const P = [], N = [], U = [];
    for (const src of list) { const g = src.index ? src.toNonIndexed() : src; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); U.push(...g.attributes.uv.array); if (g !== src) g.dispose(); src.dispose(); }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    out.computeBoundingSphere(); return out;
  };
  const add = (list, mat, parent = group) => { const m = new THREE.Mesh(merge(list), mat); parent.add(m); return m; };
  const uvScale = (g, su, sv) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * su, u.getY(i) * sv); return g; };
  const M = 4.4;   // metri per ripetizione della pietra
  const cyl = (rt, rb, y0, y1, x, z, seg = 10) => uvScale(new THREE.CylinderGeometry(rt, rb, y1 - y0, seg, 1, true), 2 * Math.PI * rb / M, (y1 - y0) / M).translate(x, (y0 + y1) / 2, z);
  const box = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d), u = g.attributes.uv, S = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; for (let i = 0; i < u.count; i++) { const s = S[i / 4 | 0]; u.setXY(i, u.getX(i) * s[0] / M, u.getY(i) * s[1] / M); } return g.translate(x, y, z); };
  // arco a sesto acuto come corona estrusa: semiluce a, imposta a y=spring, freccia h, spessore t, profondita' d
  const archShape = (a, h, t) => {
    const c = (h * h - a * a) / (2 * a), R = a + c, out = new THREE.Shape(), top = (r) => Math.acos(c / r), n = 12;
    const arc = (r, side, from, to) => { for (let i = 0; i <= n; i++) { const q = from + (to - from) * i / n; out.lineTo(side * (-c + r * Math.cos(q)), r * Math.sin(q)); } };
    out.moveTo(a + t, 0); arc(R + t, 1, 0, top(R + t)); arc(R + t, -1, top(R + t), 0); out.lineTo(-a, 0); arc(R, -1, 0, top(R)); arc(R, 1, top(R), 0); out.lineTo(a + t, 0);
    return out;
  };
  const arch = (a, h, t, d, spring) => uvScale(new THREE.ExtrudeGeometry(archShape(a, h, t), { depth: d, bevelEnabled: false, curveSegments: 8 }), 1 / M, 1 / M).translate(0, spring, -d / 2);
  const alongZ = (g, x, z) => g.rotateY(Math.PI / 2).translate(x, 0, z);

  const pierZ = Array.from({ length: 7 }, (_, k) => z0 - 3.6 - C.bay * k), bays = Array.from({ length: 6 }, (_, k) => (pierZ[k] + pierZ[k + 1]) / 2);
  const solid = [], dark = [];
  for (const z of pierZ) for (const sx of [-1, 1]) {
    const x = sx * C.pierX;
    solid.push(cyl(.56, .62, 0, .36, x, z, 8), cyl(.46, .54, .36, .56, x, z, 8), cyl(.3, .3, .56, 8.5, x, z, 10));
    for (const [ox, oz] of [[.32, 0], [-.32, 0], [0, .32], [0, -.32]]) solid.push(cyl(.11, .11, .5, 8.5, x + ox, z + oz, 7));
    for (const y of [3.6, 8.5]) solid.push(cyl(.6, .42, y - .34, y, x, z, 8), cyl(.62, .62, y, y + .12, x, z, 8));
    solid.push(cyl(.16, .16, 2.2, 2.34, x, z, 8));
  }
  for (const sx of [-1, 1]) {
    const x = sx * C.pierX;
    for (const z of bays) {
      solid.push(alongZ(arch(2.62, 2.85, .4, .5, 3.6), x, z));
      dark.push(alongZ(arch(2.4, 2.62, .16, .34, 3.6), sx * (C.pierX + .06), z));
      // triforio: tre archetti su colonnine, con il buio dietro
      for (const k of [-1, 0, 1]) solid.push(alongZ(arch(.62, .78, .16, .3, 7.45), sx * 5.82, z + k * 1.5));
      for (const k of [-1.5, -.5, .5, 1.5]) solid.push(cyl(.07, .07, 6.86, 7.45, sx * 5.78, z + k * 1.5, 6));
      // cornice del finestrone
      solid.push(alongZ(arch(.78, 1.15, .2, .22, 9.6), sx * 5.92, z), box(.22, 1.1, .2, sx * 5.92, 9.06, z - .88), box(.22, 1.1, .2, sx * 5.92, 9.06, z + .88), box(.4, .16, 2.0, sx * 5.86, 8.6, z));
    }
    // marcapiani per tutta la navata
    solid.push(box(.5, .22, 40, sx * 5.8, 6.74, z0 - 20), box(.3, .12, 40, sx * 5.88, 8.38, z0 - 20));
  }
  // macerie vere lungo i muri
  let sd = 19; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0, n = lowQuality ? 45 : 110; i < n; i++) {
    const sx = rnd() < .5 ? -1 : 1, z = z0 - 3 - rnd() * 36, x = sx * (5.9 - Math.pow(rnd(), 1.8) * 1.7), s = .07 + Math.pow(rnd(), 2.4) * .34;
    const g = new THREE.BoxGeometry(s * (1 + rnd()), s * (.5 + rnd() * .6), s * (1 + rnd() * .7)); uvScale(g, s / M * 3, s / M * 3);
    g.rotateX((rnd() - .5) * .9); g.rotateY(rnd() * 6.3); g.rotateZ((rnd() - .5) * .9); dark.push(g.translate(x, s * .28, z));
  }
  // plinti delle statue
  const STATUE = [['angel', -1, 1], ['bishop', 1, 2], ['saint', -1, 3], ['seated', 1, 4], ['bishop', -1, 5], ['angel', 1, 6]];
  for (const [, sx, k] of STATUE) solid.push(box(.78, .16, .9, sx * 4.92, .08, pierZ[k]), box(.62, .56, .74, sx * 4.92, .44, pierZ[k]), box(.76, .12, .88, sx * 4.92, .78, pierZ[k]));
  add(solid, trim); add(dark, trimDark);

  // ---------- volta a costoloni (vola via quando il soffitto si apre) ----------
  const vaultY = (u) => 8.55 + 2.75 * (.62 * (1 - (1 - u) * (1 - u)) + .38 * u);   // u: 0 all'imposta, 1 in chiave (a punta)
  const ribCurve = (z1, z2) => { const P = []; for (let i = 0; i <= 16; i++) { const t = i / 16, s = t * 2 - 1, u = 1 - Math.abs(s); P.push(new THREE.Vector3(s * C.pierX, vaultY(u), z1 + (z2 - z1) * t)); } return new THREE.CatmullRomCurve3(P, false, 'catmullrom', .1); };
  const rib = (z1, z2, r) => { const c = ribCurve(z1, z2); return uvScale(new THREE.TubeGeometry(c, 32, r, 6, false), c.getLength() / M, .3); };
  for (let k = 0; k < pierZ.length; k++) {
    const list = [rib(pierZ[k], pierZ[k], .19)];
    if (k < pierZ.length - 1) list.push(rib(pierZ[k], pierZ[k + 1], .09), rib(pierZ[k + 1], pierZ[k], .09));
    add(list, trim, crown);
  }

  // ---------- finestroni con la luce di luna + due fasci obliqui ----------
  const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const glass = paint(128, 192, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#8fa6c6'); gr.addColorStop(.55, '#465a7c'); gr.addColorStop(1, '#141c2c'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(8,12,22,${rnd() * .35})`; g.fillRect(rnd() * w, rnd() * h, 4 + rnd() * 14, 4 + rnd() * 14); }
    g.strokeStyle = '#07090e'; g.lineWidth = 3; for (let x = -h; x < w + h; x += 22) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + h, h); g.moveTo(x, 0); g.lineTo(x - h, h); g.stroke(); }
    g.lineWidth = 9; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h * .56); g.lineTo(w, h * .56); g.stroke();
    g.fillStyle = '#05070b'; g.beginPath(); g.moveTo(w * .08, h); g.lineTo(w * .3, h * .7); g.lineTo(w * .22, h * .86); g.lineTo(w * .46, h); g.fill();   // un vetro sfondato
  });
  const windows = [];
  for (const sx of [-1, 1]) for (const z of bays) {
    const s = new THREE.Shape(), a = .76, c = (1.17 * 1.17 - a * a) / (2 * a), R = a + c, q = Math.acos(c / R);
    s.moveTo(-a, 8.68); s.lineTo(a, 8.68); for (let i = 0; i <= 8; i++) s.lineTo(-c + R * Math.cos(q * i / 8), 9.6 + R * Math.sin(q * i / 8)); for (let i = 8; i >= 0; i--) s.lineTo(c - R * Math.cos(q * i / 8), 9.6 + R * Math.sin(q * i / 8));
    const g = new THREE.ShapeGeometry(s), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) + a) / (2 * a), (u.getY(i) - 8.68) / 2.1);
    windows.push(g.rotateY(-sx * Math.PI / 2).translate(sx * 5.97, 0, z));
  }
  add(windows, atmo(new THREE.MeshBasicMaterial({ map: glass, color: 0xb6c4dc }), { moon: 0, haze: .7 }));
  if (!lowQuality) {
    const beam = paint(64, 128, (g, w, h) => {
      const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(160,185,225,.9)'); v.addColorStop(.7, 'rgba(130,155,200,.25)'); v.addColorStop(1, 'rgba(120,140,190,0)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'destination-in'; const x = g.createLinearGradient(0, 0, w, 0); x.addColorStop(0, 'rgba(0,0,0,0)'); x.addColorStop(.5, '#000'); x.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = x; g.fillRect(0, 0, w, h);
    });
    const rays = [];
    for (const k of [1, 3, 5]) { const g = new THREE.PlaneGeometry(1.9, 10.5); g.rotateZ(.72); g.translate(-2.1, 6.0, bays[k]); rays.push(g); }
    add(rays, new THREE.MeshBasicMaterial({ map: beam, transparent: true, opacity: .11, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  }

  // ---------- rovine e statue scontornate ----------
  const cutMat = atmo(new THREE.MeshLambertMaterial({ map: atlas, alphaTest: .5, color: 0xb4b2ae, side: THREE.DoubleSide }), { moon: 1.5 });
  const quad = (name, height) => {
    const [x0, y0, x1, y1] = CUT[name], w = height * (x1 - x0) / (y1 - y0), g = new THREE.PlaneGeometry(w, height), u = g.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, (x0 + u.getX(i) * (x1 - x0)) / ATLAS[0], 1 - (y1 - u.getY(i) * (y1 - y0)) / ATLAS[1]);
    g.translate(0, height / 2, 0); return g;
  };
  // archi in rovina appoggiati al muro, sotto le arcate: cappelle laterali
  const reliefs = [];
  ['arch2', 'arch1', 'cloister', 'arch2', 'arch1', 'arch2'].forEach((n, i) => {
    reliefs.push(quad(n, n === 'cloister' ? 2.9 : 3.3).rotateY(Math.PI / 2).translate(-5.95, 0, bays[i]));
    reliefs.push(quad(['cloister', 'arch2', 'arch2', 'arch1', 'arch2', 'cloister'][i], 3.2).rotateY(-Math.PI / 2).translate(5.95, 0, bays[i]));
  });
  add(reliefs, cutMat);
  // statue e colonne spezzate: si voltano piano verso chi passa (poco: restano appoggiate al loro posto)
  const turning = [];
  const stand = (name, height, x, y, z, limit) => {
    const m = new THREE.Mesh(quad(name, height), cutMat); m.position.set(x, y, z);
    const face = Math.atan2(-Math.sign(x), .55); m.rotation.y = face; group.add(m); turning.push({ m, face, limit }); return m;
  };
  for (const [name, sx, k] of STATUE) stand(name, name === 'seated' ? 2.05 : 2.35, sx * 4.92, .82, pierZ[k], .85);
  stand('stump', 1.35, 4.95, 0, bays[0] - 1.2, .6); stand('broken', 2.6, -5.0, 0, bays[2] + 1.5, .5);
  stand('column', 3.1, 5.05, 0, bays[4] - .6, .5); stand('stump', 1.1, -4.9, 0, bays[5] - 1.4, .6); stand('fallen', 1.5, -4.4, 0, bays[3] - 1.6, .35);

  // ---------- abside in fondo: il dipinto d'insieme allunga la navata; due lumi rossi ----------
  const apse = new THREE.Mesh(new THREE.PlaneGeometry(12, C.h), atmo(new THREE.MeshBasicMaterial({ map: apseC, color: 0xc6cbd6 }), { moon: 0, haze: .42, cut: true }));
  apse.position.set(0, C.h / 2, z0 - 39.96); group.add(apse);
  const ember = paint(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 1, 32, 32, 30); r.addColorStop(0, 'rgba(255,200,150,1)'); r.addColorStop(.2, 'rgba(255,80,40,.7)'); r.addColorStop(1, 'rgba(160,10,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const embers = [[-2.1, 2.1], [2.1, 2.1]].map(([x, y]) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ember, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: .8 })); s.scale.setScalar(1.1); s.position.set(x, y, z0 - 39.6); group.add(s); return s; });

  // candelabri di ferro al posto dei lampioni (la luce e il bagliore li mette la sala, nello stesso punto)
  const candelabra = (anchors) => {
    const iron = [], wax = [];
    for (const [x, y, z] of anchors) {
      const c = (rt, rb, y0, y1, ox = 0, list = iron) => list.push(cyl(rt, rb, y0, y1, x + ox, z, 7));
      c(.1, .34, 0, .16); c(.045, .07, .16, y - .34); for (const k of [.9, 1.9, 2.8]) c(.09, .09, k, k + .07);
      iron.push(box(.62, .05, .05, x, y - .34, z));
      for (const ox of [-.29, 0, .29]) { const h = ox ? y - .12 : y; c(.075, .04, h - .24, h - .2, ox); c(.035, .04, h - .2, h - .02, ox, wax); }
    }
    add(iron, atmo(new THREE.MeshLambertMaterial({ color: 0x17151a }))); add(wax, new THREE.MeshBasicMaterial({ color: 0xb99f76, fog: false }));
  };

  let t = 0;
  const update = (dt, camera) => {
    t += dt;
    for (const s of turning) {
      const want = Math.atan2(camera.position.x - s.m.position.x, camera.position.z - s.m.getWorldPosition(wp).z);
      const d = Math.max(-s.limit, Math.min(s.limit, Math.atan2(Math.sin(want - s.face), Math.cos(want - s.face))));
      s.m.rotation.y += (s.face + d - s.m.rotation.y) * Math.min(1, dt * 1.6);
    }
    embers.forEach((e, i) => { e.material.opacity = .65 + .2 * Math.sin(t * 3.1 + i * 2) * Math.sin(t * 1.7 + i); });
  };
  const wp = new THREE.Vector3();
  // 0 = chiusa; salendo, le volte si staccano a una a una (prima quelle di mezzo) e l'abside perde la cima
  const setOpen = (k) => {
    crown.children.forEach((c, i) => {
      const u = Math.max(0, Math.min(1, (k - (.06 + .07 * Math.abs(i - 3))) / .34)), e = u * u;
      c.position.y = e * (14 + 2 * (i % 3)); c.visible = u < .98;
    });
    const s = Math.max(0, Math.min(1, k / .7)); uni.uCut.value = k < .002 ? 100 : C.h - s * s * (3 - 2 * s) * 4.6;
  };

  return { group, materials, ready: Promise.all(loads), candelabra, update, setOpen };
}
