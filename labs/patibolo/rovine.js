// Il quartiere bruciato, a est della piazza: arco crollato, case sventrate, chiesa e torre in rovina, carri e botti arsi.
// buildRovine(B) mette tutto in un builder del kit e segna in B.fires dove bruciano le fiamme.
import * as THREE from 'three';
import { rng } from './kit.js';

const V3 = THREE.Vector3, { PI } = Math;

// dove non si passa, oltre alla piazza: [x0, x1, z0, z1]
export const SOLIDS = [[19.9, 21.1, -30, -1.7], [19.9, 21.1, 1.7, 30], [21, 34, -40, -3.1], [21, 34, 3.1, 40], [34, 90, -40, -9.6], [34, 90, 9.6, 40], [49.4, 90, -40, 40],
  [27.2, 29.8, 1.3, 3.1], [40.3, 42.9, .4, 2.8], [42.4, 45, -5.8, -3.8]];

// ------------------------------------------------------------------ pezzi
export const fire = (B, x, y, z, w, h) => (B.fires ??= []).push({ p: B.world(x, y, z), w, h });

// cumulo di macerie: terra, pietre, tavole arse e braci
export function rubble(B, x, z, rx, rz, h, seed, embers = 6) {
  const r = rng(seed * 131 + 7), on = (u, v) => h * Math.max(0, 1 - u * u - v * v);
  const g = new THREE.SphereGeometry(1, 14, 5, 0, PI * 2, 0, PI / 2), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const k = 1 + Math.sin(p.getX(i) * 9 + seed) * Math.cos(p.getZ(i) * 11) * .22; p.setXYZ(i, p.getX(i) * rx * k, p.getY(i) * h * k * .85, p.getZ(i) * rz * k); uv.setXY(i, p.getX(i) / 2.4, p.getZ(i) / 2.4); }
  g.computeVertexNormals(); B.shape('maceria', g, x, 0, z);
  const spot = () => { const a = r() * PI * 2, d = Math.sqrt(r()) * .95; return [Math.cos(a) * d, Math.sin(a) * d]; };
  for (let i = 0; i < rx * rz * 11; i++) { const [u, v] = spot(), s = .1 + r() * r() * .42; B.box(r() < .8 ? 'maceria' : 'pietra_b', s * 1.3, s * .7, s, x + u * rx, on(u, v) * .85 + s * .2, z + v * rz, { rx: r() - .5, ry: r() * PI, rz: r() - .5 }); }
  for (let i = 0; i < rx * rz * 1.6; i++) { const [u, v] = spot(), a = r() * PI, l = .6 + r() * 1.2, y = on(u, v) * .85 + .08; B.strut([x + u * rx, y, z + v * rz], [x + u * rx + Math.cos(a) * l, y + (r() - .35) * .5, z + v * rz + Math.sin(a) * l], .07 + r() * .08, 'carbone'); }
  for (let i = 0; i < embers; i++) { const [u, v] = spot(), s = .09 + r() * .2; B.box('brace', s * 1.4, s * .4, s, x + u * rx, on(u, v) * .85 + .06, z + v * rz, { rx: (r() - .5) * .6, ry: r() * PI, rz: (r() - .5) * .6 }); }
}

// muro di pietra sbrecciato lungo x (colonne di altezza diversa), con porta e finestre vuote
function wall(B, w, r, { keep = () => false, door = null, windows = [], max = 3.6 } = {}) {
  const n = Math.max(3, Math.round(w / .5)), cw = w / n; let h = max * .8;
  const block = (x, y0, y1) => { if (y1 - y0 > .08) B.box('pietra_b', cw + .006, y1 - y0, .42, x, (y0 + y1) / 2, 0, { off: [x / 2.4, (y0 + y1) / 4.8] }); };
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + .5) * cw, held = keep(x), edge = i === 0 || i === n - 1;
    h = THREE.MathUtils.clamp(h + (r() - .5) * 1.3, .7, max);
    const top = held ? 2.9 : edge ? Math.max(h, 2.4) : h;
    if (door !== null && Math.abs(x - door) < .66) block(x, 2.45, top);
    else if (windows.some((q) => Math.abs(x - q) < .5)) { block(x, 0, 1.05); block(x, 2.3, top); }
    else block(x, 0, top);
    if (!held) for (let k = 0; k < 2; k++) { const s = .14 + r() * .24; B.box('pietra_b', s * 1.2, s * .6, s, x + (r() - .5) * cw, top + s * .16, (r() - .5) * .25, { ry: r() * PI, rz: (r() - .5) * .7 }); }
  }
}

// lastra d'intonaco rimasta appesa, con l'orlo strappato
function shard(B, x0, y0, w, h, z, r) {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(w, 0); s.lineTo(w, h * (.3 + r() * .7));
  for (let i = 1; i <= 3; i++) s.lineTo(w * (1 - i / 4) + (r() - .5) * w * .15, h * (.25 + r() * .7));
  s.lineTo(0, h * (.4 + r() * .6)); s.closePath();
  const g = new THREE.ShapeGeometry(s), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + x0) / 3.2, (uv.getY(i) + y0) / 3.2);
  B.shape('intonaco_b', g, x0, y0, z);
}

// casa sventrata: facciata in z = 0 verso +z, profonda d
export function ruin(B, { w = 6, d = 5, seed = 1, floors = 2, roof = true, chimney = true, burning = false, front = true } = {}) {
  const r = rng(seed * 71 + 3);
  // quanto resta del primo piano: un lato della facciata
  const side = r() < .5 ? -1 : 1, span = w * (.45 + r() * .3), a = side < 0 ? -w / 2 : w / 2 - span, b = a + span;
  const door = side < 0 ? w * .28 : -w * .28;
  B.burnt(() => {
    B.at(0, 0, -.22, 0, () => wall(B, w, r, { keep: (x) => x >= a && x <= b, door, windows: [-door * .55, door < 0 ? w * .36 : -w * .36] }));
    B.at(0, 0, -d + .2, 0, () => wall(B, w, r, { max: 4.6, windows: [w * .2] }));
    for (const s of [-1, 1]) B.at(s * (w / 2 - .21), 0, -d / 2, PI / 2, () => wall(B, d - .8, r, { max: s === side ? 4.4 : 2.8, windows: [0] }));
    // porta divelta appoggiata al muro
    B.place(door + .35, 1.02, .2, -.2, .25, .09, () => B.card('porta', 1.1, 2.1, 0, 0, 0));

    // scheletro a graticcio bruciato
    B.box('trave', span + .2, .24, .28, (a + b) / 2, 2.92, -.1);
    const bays = Math.max(2, Math.round(span / 1.2)), bw = span / bays;
    for (let f = 0; f < floors - 1 || (f === 0 && floors > 0); f++) {
      const y = 3 + f * 2.4, tops = [];
      for (let i = 0; i <= bays; i++) { const x = a + i * bw, th = f === floors - 2 || floors === 1 ? y + .8 + r() * 1.7 : y + 2.35; tops.push(th); B.strut([x, y, -.1], [x + (r() - .5) * .16, th, -.1 + (r() - .5) * .14], .15); }
      for (let i = 0; i < bays; i++) {
        const x = a + i * bw, low = Math.min(tops[i], tops[i + 1]) - y;
        if (r() < .5) B.strut([x + .06, y + .05, -.1], [x + bw - .06, y + low * (.6 + r() * .4), -.1], .09);
        if (r() < .6 && low > 1.9) B.box('trave', bw, .11, .11, x + bw / 2, y + 1.05, -.1);
        if (r() < .55) shard(B, x + .05, y + .1, bw - .1, Math.min(low, 2.1) * .85, -.19, r);
        if (low > 2.2 && r() < .6) B.box('trave', bw + .1, .18, .16, x + bw / 2, y + 2.3, -.1);
      }
    }
    // solai sfondati: travi che pendono verso l'interno
    for (let i = 0; i <= bays; i++) { const x = a + i * bw, fall = r(); B.strut([x, 2.9, -.15], [x + (r() - .5) * .5, fall < .55 ? 2.8 : .5 + r(), -d * (.45 + r() * .5)], .14); }
    // resti del tetto: due capriate e qualche lastra
    if (roof && floors > 1) {
      const y = 5.3, m = (a + b) / 2, hh = span * .55;
      for (const z of [-.15, -d * .55]) { B.strut([a, y, z], [m, y + hh, z], .15); if (z < -1 || r() < .6) B.strut([b, y, z], [m, y + hh, z], .15); B.strut([a, y, z], [b, y - r() * .5, z], .13); }
      B.strut([m, y + hh, .1], [m, y + hh - r() * .6, -d * .8], .14);
      for (const x of [a, b]) B.strut([x, y, -.15], [x, y - r() * .4, -d * .55], .13);
      for (let i = 0; i < 4; i++) { const u = r() * .8 + .1, z = -.4 - r() * d * .45; B.box('ardesia', .7 + r() * .7, .07, .6 + r() * .6, a + (m - a) * u, y + hh * u + .08, z, { rz: Math.atan2(hh, m - a), swap: true }); }
    }
    if (chimney) B.chimney((r() < .5 ? -1 : 1) * w * .26, 0, -d + .55, 5.2 + r() * 2.6);
    // travi crollate in diagonale
    for (let i = 0; i < 3; i++) { const x = (r() - .5) * w * .8; B.strut([x, 2 + r() * 2, -d + .5 + r() * 2], [x + (r() - .5) * 3, .15, front ? .2 + r() * .9 : -1], .16 + r() * .08); }
    rubble(B, (r() - .5) * w * .3, -d * .52, w * .42, d * .36, 1.1 + r() * .7, seed, 9);
    if (front) rubble(B, side * -w * .24, .35, w * .24, .7, .42, seed + 9, 4);
  });
  if (burning) { for (let i = 0; i < 3; i++) fire(B, (i - 1) * w * .27, 1.2 + r() * .6, -d * .45 - r(), 2.2, 3.6 + r() * 1.8); fire(B, -w * .2, 2.95, -.45, 1.2, 2.2); fire(B, w * .15, 3.1, -d * .3, 1.8, 3.2); fire(B, door, .1, -.6, 1.0, 1.9); fire(B, a + span * .5, 5.2, -d * .35, 1.3, 2.1); }
  else { fire(B, (r() - .5) * w * .5, .35, -d * .5, .7, .8); }
}

export function burntCart(B, x, z, turn = 0, burning = false) {
  B.at(x, 0, z, turn, () => B.burnt(() => {
    B.place(0, .5, 0, 0, 0, -.16, () => {
      for (const [i, len] of [[0, 2], [1, 1.5], [3, 1.85], [4, 1.1]]) B.box('assi', len, .08, .2, (len - 2) / 2, 0, -.46 + i * .23, { ry: (i - 2) * .02 });
      B.box('assi', 1.3, .3, .07, -.3, .2, -.56); B.box('assi', .07, .34, 1.1, -.98, .18, 0, { rz: .1 });
      for (const s of [-1, 1]) B.strut([-1, -.06, s * .45], [1.9, -.12, s * .42], .09, 'carbone');
    });
    // una ruota in piedi, l'altra a terra
    const wheel = (spokes) => { B.shape('trave', new THREE.TorusGeometry(.55, .065, 5, 20, spokes === 8 ? PI * 2 : PI * 1.55)); for (let k = 0; k < spokes; k++) { const a = k / 8 * PI * 2; B.strut([0, 0, 0], [Math.cos(a) * .53, Math.sin(a) * .53, 0], .055); } const hub = new THREE.CylinderGeometry(.1, .1, .16, 8); hub.rotateX(PI / 2); B.shape('ferro', hub); };
    B.at(-.3, .56, -.72, 0, () => wheel(8));
    B.place(.5, .09, 1.05, PI / 2, .4, 0, () => wheel(5));
    for (let i = 0; i < 5; i++) B.box('brace', .16, .05, .12, -.7 + i * .34, .05, Math.sin(i * 7) * .4, { ry: i });
  }));
  if (burning) B.at(x, 0, z, turn, () => { fire(B, -.4, .5, 0, .9, 1.2); fire(B, .3, .25, .2, .7, .8); });
}

// botte mezza arsa: doghe rimaste su un lato, cerchi caduti
export function burntBarrel(B, x, y, z, s = 1, turn = 0, seed = 1) {
  const r = rng(seed * 17 + 1);
  B.at(x, y, z, turn, () => B.burnt(() => {
    const pts = [[.27, 0], [.33, .18], [.36, .45], [.33, .72], [.27, .9]].map(([a, b]) => new THREE.Vector2(a * s, b * s));
    const g = new THREE.LatheGeometry(pts, 18, 0, PI * 1.45), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), cut = (.55 + .3 * Math.sin(a * 5 + seed) + .15 * Math.sin(a * 13)) * s; if (p.getY(i) > cut) p.setY(i, cut); uv.setXY(i, uv.getX(i) * 1.6, p.getY(i) * .8); }
    g.computeVertexNormals(); B.shape('trave', g);
    for (const [h, rad] of [[.08, .31], [.36, .362]]) { const t = new THREE.TorusGeometry(rad * s, .016 * s, 4, 18); t.rotateX(PI / 2); B.shape('ferro', t, 0, h * s, 0); }
    const loose = new THREE.TorusGeometry(.33 * s, .016 * s, 4, 18); loose.rotateX(PI / 2 - .12); B.shape('ferro', loose, .5 * s, .04, .25 * s);
    for (let i = 0; i < 4; i++) B.box('trave', .09 * s, .03, .7 * s, (r() - .5) * 1.1, .03 + i * .012, .35 + r() * .5, { ry: r() * PI });
    for (let i = 0; i < 4; i++) B.box('brace', .13 * s, .06, .1 * s, (r() - .5) * .4, .05, (r() - .5) * .4, { ry: r() * PI });
  }));
}

export function fallenBell(B, x, z, turn = 0) {
  B.at(x, 0, z, turn, () => {
    B.place(0, .66, 0, 0, 0, 1.78, () => {
      const pts = [[.0, .62], [.3, .6], [.44, .45], [.5, .1], [.56, -.25], [.66, -.48], [.82, -.62], [.78, -.66], [.62, -.54]].map(([a, b]) => new THREE.Vector2(a, b));
      B.shape('bronzo', new THREE.LatheGeometry(pts, 22));
      for (const h of [.38, -.42]) { const t = new THREE.TorusGeometry(h > 0 ? .47 : .65, .025, 5, 24); t.rotateX(PI / 2); B.shape('bronzo', t, 0, h, 0); }
      B.shape('ferro', new THREE.TorusGeometry(.14, .04, 5, 14), 0, .72, 0);
    });
    B.burnt(() => { B.box('trave', 2.6, .3, .32, -.9, .2, -.75, { ry: .5 }); B.strut([-1.9, .1, .4], [.2, 1.25, -.5], .22); });
    rubble(B, -.3, .1, 1.5, 1.2, .22, 5, 7);
  });
}

// muro alto con archi e finestre, l'orlo sbrecciato: profilo nel piano xy, spesso t
function stoneWall(B, outline, holes, t) {
  const s = new THREE.Shape(); outline.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath();
  s.holes = holes;
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 10 }), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2.4, uv.getY(i) / 2.4);
  g.translate(0, 0, -t); B.shape('pietra_b', g);
}
// vano ad arco acuto: largo w, imposta a `spring`, punta ad `apex`
const arch = (x, y, w, spring, apex) => { const p = new THREE.Path(); p.moveTo(x - w / 2, y); p.lineTo(x - w / 2, spring); p.quadraticCurveTo(x - w / 2, apex - (apex - spring) * .25, x, apex); p.quadraticCurveTo(x + w / 2, apex - (apex - spring) * .25, x + w / 2, spring); p.lineTo(x + w / 2, y); p.closePath(); return p; };

// l'arco crollato fra la piazza e il quartiere (facciata verso +z, passaggio largo 3,4)
export function gate(B) {
  const s = new THREE.Shape();
  [[-4.4, 0], [-4.4, 4.2], [-3.6, 5.4], [-2.6, 4.7], [-1.7, 5.9], [-.5, 4.8], [.3, 5.1], [.9, 4.0], [1.9, 4.6], [2.7, 3.3], [3.5, 3.7], [4.4, 2.6], [4.4, 0], [1.7, 0], [1.7, 2.5], [1.2, 3.4], [0, 4.1], [-1.2, 3.4], [-1.7, 2.5], [-1.7, 0]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: .9, bevelEnabled: false }), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2.4, uv.getY(i) / 2.4);
  g.translate(0, 0, -.45); B.shape('pietra_b', g);
  for (const x of [-2.1, 2.1]) { B.box('maceria', .6, 2.6, 1.15, x, 1.3, 0); B.box('pietra_b', .8, .25, 1.3, x, 2.65, 0); }
  B.burnt(() => { B.place(-1.25, 1.55, .15, 0, .9, .05, () => { B.box('assi', 1.3, 3, .1, 0, 0, 0, { swap: true }); for (const y of [-.9, .7]) B.box('ferro', 1.35, .1, .13, 0, y, 0); }); B.strut([3.9, .2, 1.5], [1.6, 3.6, .5], .24); });
  rubble(B, 3, .9, 1.3, .9, .7, 21, 6); rubble(B, -3.1, 1, 1.1, .8, .45, 22, 3);
  B.sconce(-2.1, 2.3, .55, .7);
}

// la chiesa: facciata squarciata e torre aperta dal fuoco (facciata in z = 0 verso +z)
export function church(B) {
  const rose = new THREE.Path(); rose.absarc(0, 7.1, 1.55, 0, PI * 2, true);
  stoneWall(B, [[-6, 0], [-6, 8.4], [-4.6, 8.9], [-3.6, 9.9], [-2.6, 9.4], [-1.8, 11.6], [-.7, 10.7], [.2, 12.4], [.9, 9.9], [1.7, 9.3], [2.6, 9.9], [3.4, 7.6], [4.5, 7.9], [5.1, 6.0], [6, 5.6], [6, 0]],
    [arch(0, .05, 2.8, 2.7, 4.6), rose, arch(-3.8, 2.1, 1.05, 4.1, 5.3), arch(3.8, 2.1, 1.05, 3.9, 5.0)], .8);
  for (let k = 0; k < 5; k++) { const a = k * PI / 4 + .2; const l = k === 3 ? .7 : 1.55; B.strut([-Math.cos(a) * l, 7.1 - Math.sin(a) * l, -.4], [Math.cos(a) * 1.55, 7.1 + Math.sin(a) * 1.55, -.4], .12, 'pietra_b'); }
  for (const [x, h] of [[-6, 7.6], [-2.2, 6.4], [2.2, 5.2], [6, 4.4]]) { B.box('pietra_b', .75, h, .7, x, h / 2, .32); B.box('maceria', .95, .3, .9, x, h * .55, .34); const cap = new THREE.ConeGeometry(.55, .8, 4); cap.rotateY(PI / 4); B.shape('pietra_b', cap, x, h + .4, .32); }
  for (let i = 0; i < 3; i++) B.box('maceria', 4.4 - i * .7, .16, 1.7 - i * .45, 0, .08 + i * .16, 1.1 - i * .2);
  // navata: muri laterali rimasti a meta'
  const r = rng(91);
  for (const s of [-1, 1]) B.at(s * 5.8, 0, -4.5, PI / 2, () => wall(B, 8, r, { max: 5.5, windows: [-2, 1.5] }));
  B.burnt(() => { for (let i = 0; i < 7; i++) { const x = -5 + r() * 10, z = -1.5 - r() * 6; B.strut([x, 1 + r() * 4, z], [x + (r() - .5) * 5, .2, z + (r() - .5) * 3], .2 + r() * .12); } });
  rubble(B, 0, -4, 4.6, 3, 1.7, 33, 26);
  // torre a sinistra
  B.at(-8.4, 0, -1, 0, () => {
    const W = 4.4, face = (h, jag) => stoneWall(B, [[-W / 2, 0], [-W / 2, h], [-W * .25, h + jag], [-W * .05, h - 1.1], [W * .2, h + jag * .4], [W / 2, h - 1.6], [W / 2, 0]], [arch(0, 3.6, 1.1, 5.4, 6.5), arch(0, 8.2, 1.3, Math.min(10.2, h - 2.4), Math.min(11.4, h - 1.3))], .45);
    face(15.2, 1.4);
    B.at(0, 0, -W + .45, 0, () => face(12.6, .9));
    for (const s of [-1, 1]) B.at(s * (W / 2 - .02) + (s < 0 ? .45 : 0), 0, -W / 2, PI / 2, () => face(s < 0 ? 14 : 11.2, 1.2));
    for (const y of [3.3, 7.7]) B.box('maceria', W + .3, .22, .3, 0, y, .1);
    fire(B, 0, 3.4, -2.2, 2.6, 3.6); fire(B, -.3, 8, -2.2, 2.2, 3.2); fire(B, .4, 12.2, -2.4, 1.6, 2.6); fire(B, 0, .2, -2, 2.4, 3);
  });
}

// ------------------------------------------------------------------ il quartiere
export function buildRovine(B) {
  // il passaggio dalla piazza, in fondo alla via di destra
  B.at(20.5, 0, 0, -PI / 2, () => gate(B));
  rubble(B, 17.6, -1.9, 1.4, .8, .35, 41, 2); rubble(B, 18.8, 2.1, 1.2, .7, .3, 42, 2);
  // la via: case sventrate sui due lati
  const houses = [
    [25.2, -3.5, 0, { w: 6.6, seed: 2, floors: 2 }], [32, -3.7, 0, { w: 6.6, seed: 5, floors: 2, burning: true }],
    [25.2, 3.5, PI, { w: 6.6, seed: 8, floors: 2 }], [32, 3.6, PI, { w: 6.6, seed: 4, floors: 1 }],
    // la piazza della chiesa
    [34.6, -7, PI / 2, { w: 5.4, seed: 12, floors: 2, d: 4.4, front: false }], [34.6, 7, PI / 2, { w: 5.4, seed: 15, floors: 1, d: 4.4, front: false }],
    [38.6, -10, 0, { w: 6.8, seed: 17, floors: 2 }], [45.8, -10.2, 0, { w: 6.8, seed: 21, floors: 2 }],
    [38.6, 10, PI, { w: 6.8, seed: 23, floors: 2 }], [45.8, 10.1, PI, { w: 6.8, seed: 27, floors: 2, burning: true }],
  ];
  for (const [x, z, turn, o] of houses) B.at(x, 0, z, turn, () => ruin(B, o));
  B.at(52.2, 0, 0, -PI / 2, () => church(B));
  // carri, botti e casse arsi
  burntCart(B, 28.5, 2.05, .25, true); burntCart(B, 43.7, -4.8, 2.3); burntCart(B, 37, 6.6, -.7);
  burntBarrel(B, 23.6, 0, -3.1, 1, .4, 1); burntBarrel(B, 24.4, 0, -3.35, .85, 2.2, 2); burntBarrel(B, 30.4, 0, -2.9, 1, 4, 3); burntBarrel(B, 36.6, 0, -5.8, 1.05, 1, 4); burntBarrel(B, 46.8, 0, 5.2, 1, 3, 5); burntBarrel(B, 39.4, 0, 8.1, .9, 5, 6);
  B.burnt(() => { B.crate(23.3, 0, 3.05, .75, .5); B.crate(24.2, 0, 3.3, .55, -.3); B.crate(47.6, 0, -6.4, .8, .8); });
  fallenBell(B, 41.6, 1.6, .5);
  for (const [x, z, rx, rz, h, s] of [[22.6, 2.9, 1, .8, .5, 51], [27, -3, 1.6, .8, .5, 52], [33.5, 3, 1.4, 1, .6, 53], [35.4, -3.6, 1, 1.4, .55, 54], [48.2, 3.4, 1.5, 1.2, .7, 55], [42, -8.2, 2.2, .9, .6, 56], [36, 2.6, .8, .8, .3, 57]]) rubble(B, x, z, rx, rz, h, s, 5);
  { const q = rng(77); B.burnt(() => {
    for (let i = 0; i < 520; i++) { const x = 19 + q() * 30, half = x < 34 ? 3.3 : 9, z = (q() - .5) * 2 * half * (q() < .5 ? 1 : .55), s = .04 + q() * q() * .17; B.box(q() < .72 ? 'maceria' : 'trave', s * (1 + q() * 2), s * .4, s, x, s * .16, z, { ry: q() * PI, rz: (q() - .5) * .5 }); }
    for (let i = 0; i < 46; i++) { const x = 21 + q() * 27, z = (q() - .5) * (x < 34 ? 6 : 17); B.box('brace', .05 + q() * .08, .025, .04 + q() * .06, x, .02, z, { ry: q() * PI }); }
  }); }
  fire(B, 35.3, .3, -3.6, .9, 1.1); fire(B, 48.2, .4, 3.4, 1.1, 1.5); fire(B, 27.2, .25, -3, .8, .9);
  // lontano: altri ruderi che ancora bruciano
  const r = rng(61);
  for (const [x, z, h] of [[62, -13, 9], [66, 4, 12], [60, 14, 7], [58, -22, 8], [44, -24, 9], [30, -19, 7], [32, 20, 8], [52, 21, 10]]) {
    B.at(x, 0, z, Math.atan2(40 - x, -z), () => { B.burnt(() => { stoneWall(B, [[-3, 0], [-3, h * .8], [-1.6, h], [-.4, h * .62], [1, h * .86], [2, h * .55], [3, h * .68], [3, 0]], [arch(-1.4, h * .3, 1, h * .5, h * .62), arch(1.3, h * .2, 1, h * .38, h * .5)], .5); B.chimney(r() < .5 ? -3.4 : 3.4, 0, -1, h + 1.5); }); fire(B, 0, .5, -1.6, 4, h * .7); });
  }
}

// un pezzo da solo, per il catalogo o per un altro gioco
export function piece(kit, name, opts) {
  const B = kit.builder();
  if (name === 'casa') ruin(B, opts); else if (name === 'carro') burntCart(B, 0, 0); else if (name === 'botte') burntBarrel(B, 0, 0, 0);
  else if (name === 'campana') fallenBell(B, 0, 0); else if (name === 'arco') gate(B); else if (name === 'chiesa') church(B); else if (name === 'macerie') rubble(B, 0, 0, 2, 1.6, .7, 3, 8);
  const group = B.finish(); group.userData.fires = B.fires || []; return group;
}
