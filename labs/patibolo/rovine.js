// Il quartiere bruciato, a est della piazza: case annerite ancora in piedi, qualche rudere, chiesa e torre in rovina, carri e botti arsi.
// buildRovine(B) mette tutto in un builder del kit e segna in B.fires dove bruciano le fiamme.
import * as THREE from 'three';
import { rng } from './kit.js';

const V3 = THREE.Vector3, { PI } = Math;

// dove non si passa, oltre alla piazza: [x0, x1, z0, z1]
export const SOLIDS = [[19.9, 21.1, -30, -1.7], [19.9, 21.1, 1.7, 30], [21, 34, -40, -3.1], [21, 34, 3.1, 40], [34, 56, -40, -9.6], [34, 56, 9.6, 40],
  [49.7, 56, -40, 2.1], [49.7, 56, 4.9, 40], [56, 90, -40, -10], [56, 90, 12, 40], [60.1, 90, -40, 40],
  [27.3, 29.9, 1.3, 3.1], [35.5, 38.2, -5.0, -3.0],
  [41.1, 45.8, -4.4, 2.4], [39.6, 41.1, -3.7, -2.1],   // il patibolo bruciato e la sua scala
  [21.9, 22.9, -2.8, -1.8], [39.1, 40.1, -4.9, -3.9], [35.2, 37.4, 4.2, 5.8], [36, 36.8, -6.6, -5.8]];

// ------------------------------------------------------------------ pezzi
export const fire = (B, x, y, z, w, h) => (B.fires ??= []).push({ p: B.world(x, y, z), w, h });
// solo fumo, senza fiamma
export const smoke = (B, x, y, z, w = 1.2) => (B.fires ??= []).push({ p: B.world(x, y, z), w, h: 1.5, smoke: true });

// cumulo di macerie: terra, pietre, tavole arse e braci
export function rubble(B, x, z, rx, rz, h, seed, embers = 0) {
  const r = rng(seed * 131 + 7), on = (u, v) => h * Math.max(0, 1 - u * u - v * v);
  const g = new THREE.SphereGeometry(1, 14, 5, 0, PI * 2, 0, PI / 2), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const k = 1 + Math.sin(p.getX(i) * 9 + seed) * Math.cos(p.getZ(i) * 11) * .22; p.setXYZ(i, p.getX(i) * rx * k, p.getY(i) * h * k * .85, p.getZ(i) * rz * k); uv.setXY(i, p.getX(i) / 2.4, p.getZ(i) / 2.4); }
  g.computeVertexNormals(); B.shape('maceria', g, x, 0, z);
  const spot = () => { const a = r() * PI * 2, d = Math.sqrt(r()) * .95; return [Math.cos(a) * d, Math.sin(a) * d]; };
  for (let i = 0; i < rx * rz * 11; i++) { const [u, v] = spot(), s = .1 + r() * r() * .42; B.box(r() < .8 ? 'maceria' : 'pietra_b', s * 1.3, s * .7, s, x + u * rx, on(u, v) * .85 + s * .2, z + v * rz, { rx: r() - .5, ry: r() * PI, rz: r() - .5 }); }
  for (let i = 0; i < rx * rz * 1.6; i++) { const [u, v] = spot(), a = r() * PI, l = .6 + r() * 1.2, y = on(u, v) * .85 + .08; B.strut([x + u * rx, y, z + v * rz], [x + u * rx + Math.cos(a) * l, y + (r() - .35) * .5, z + v * rz + Math.sin(a) * l], .07 + r() * .08, 'carbone'); }
  for (let i = 0; i < embers; i++) { const [u, v] = spot(), s = .09 + r() * .2; B.box('brace', s * 1.4, s * .4, s, x + u * rx, on(u, v) * .85 + .06, z + v * rz, { rx: (r() - .5) * .6, ry: r() * PI, rz: (r() - .5) * .6 }); }
}

// un cratere: anello di macerie basse attorno a un buco, piu' alto dietro. E' cio' che resta della casa da cui esce il colosso
export function crater(B, x, z) {
  for (let i = 0; i < 11; i++) { const a = i / 11 * PI * 2, back = Math.cos(a) > .2, d = 3.5 + (i % 3) * .3; rubble(B, x + Math.cos(a) * d * .82, z + Math.sin(a) * d * 1.06, 1.5 + (i % 2) * .3, 1.4 + (i % 3) * .2, back ? 1.7 : .75 + (i % 3) * .22, 200 + i, 7); }
  rubble(B, x, z, 3.6, 4.2, .55, 230, 40);
  B.burnt(() => { const r = rng(733); for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2 + r() * .3, d = 3.2 + r() * 1.3, l = 1.2 + r() * 1.9, out = .35 + r() * .8, px = x + Math.cos(a) * d * .85, pz = z + Math.sin(a) * d; B.strut([px, .2, pz], [px + Math.cos(a) * l * out, .5 + l * (1 - out * .7), pz + Math.sin(a) * l * out], .11 + r() * .08, 'carbone'); } });   // travi spezzate, aperte verso fuori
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
    rubble(B, (r() - .5) * w * .3, -d * .52, w * .42, d * .36, 1.1 + r() * .7, seed, 3);
    if (front) rubble(B, side * -w * .24, .35, w * .24, .7, .42, seed + 9);
  });
  if (burning) { for (let i = 0; i < 2; i++) fire(B, (i ? 1 : -1) * w * .2, 1.3, -d * .5, 1.9, 3.6 + r()); }
  else smoke(B, 0, .4, -d * .5);
}

// casa ancora in piedi: annerita, tetto sfondato, fuoco dietro le finestre
export function scorched(B, { seed = 1, w = 6, d = 5, floors = 2, roof = 'gable', holes = .34, burning = false, sides = [1, -1], chimney = true, closed = false } = {}) {
  const r = rng(seed * 53 + 9), top = 2.9 + floors * 2.55, front = .32 * floors;
  B.scorched(() => B.house({ w, d, floors, roof, seed, sides, chimney, holes, lit: burning ? .6 : .16, door: r() - .5, walk: .9 }), closed ? { porta: 'porta_arsa', buia: 'sbarrata' } : burning ? undefined : { porta: 'vuota' });
  // il fuoco esce dal tetto sfondato solo dove la casa brucia ancora; altrove resta il fumo
  if (burning) { fire(B, -w * .2, top + .1, front - 1.2, 1.6, 2.6); fire(B, w * .2, top + .6, -d * .5, 1.8, 2.9); }
  else smoke(B, (r() - .5) * w * .4, top + .4, -d * .4);
  rubble(B, (r() - .5) * w * .5, .9, w * .2, .55, .3, seed + 5);
}

// mucchio di travi crollate che ancora ardono
export function beamPile(B, x, z, seed, flame = true) {
  const r = rng(seed * 41 + 2);
  B.burnt(() => {
    // dove c'e' la fiamma le travi sono ancora rosse nelle crepe
    for (let i = 0; i < 7; i++) { const a = r() * PI, l = 1.1 + r() * 1.5, cx = x + (r() - .5) * .9, cz = z + (r() - .5) * .9, y = .09 + i * .05; B.strut([cx - Math.cos(a) * l / 2, y, cz - Math.sin(a) * l / 2], [cx + Math.cos(a) * l / 2, y + r() * .35, cz + Math.sin(a) * l / 2], .11 + r() * .09, flame && i < 4 ? 'ardente' : 'carbone'); }
    B.strut([x + (r() - .5) * .8, .05, z + (r() - .5) * .8], [x + (r() - .5) * 1.2, 1.3 + r() * .9, z + (r() - .5) * 1.2], .17, 'carbone');
  });
  rubble(B, x, z, 1.0, .9, .2, seed + 3, flame ? 4 : 0);
  if (flame) {
    // letto di braci sotto le travi
    const g = new THREE.SphereGeometry(1, 16, 5, 0, PI * 2, 0, PI / 2), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const k = 1 + Math.sin(p.getX(i) * 8 + seed) * Math.cos(p.getZ(i) * 9) * .25; p.setXYZ(i, p.getX(i) * .85 * k, p.getY(i) * .3, p.getZ(i) * .72 * k); uv.setXY(i, p.getX(i) / .9, p.getZ(i) / .9); }
    g.computeVertexNormals(); B.shape('brace', g, x, .02, z);
    fire(B, x, .12, z, .9, 1.1 + r() * .5);
  }
}

// cerchione di una ruota: la venatura corre lungo il cerchio
function rim(B, radius, tube, sides, steps, arc = PI * 2) {
  const g = new THREE.TorusGeometry(radius, tube, sides, steps, arc), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * tube * 2 * PI / 1.3, uv.getX(i) * radius * arc / 1.3);
  B.shape('legno_carro', g);
}

export function slatCart(B, x, z, turn = 0) {
  B.at(x, 0, z, turn, () => B.burnt(() => {
    B.place(0, .72, 0, 0, 0, -.13, () => {
      for (let i = 0; i < 5; i++) B.box('legno_carro', i === 3 ? 1.6 : 2.3, .08, .22, i === 3 ? -.35 : 0, 0, -.48 + i * .24);
      for (const s of [-1, 1]) {
        for (let k = 0; k < 7; k++) if (!(s > 0 && k === 4)) B.box('legno_carro', .09, k % 3 === 2 ? .3 : .55, .06, -1.05 + k * .35, k % 3 === 2 ? .15 : .28, s * .6);
        B.box('legno_carro', s > 0 ? 1.3 : 2.3, .09, .08, s > 0 ? -.5 : 0, .55, s * .6); B.box('legno_carro', 2.3, .1, .08, 0, .1, s * .6);
        B.strut([1.1, -.02, s * .45], [2.5, -.5, s * .4], .1, 'legno_carro');
      }
      B.box('legno_carro', .08, .5, 1.2, -1.15, .25, 0);
    });
    for (const s of [-1, 1]) B.at(-.3, .62, s * .76, 0, () => {
      rim(B, .6, .065, 6, 24); for (let k = 0; k < 10; k++) { const a = k / 10 * PI * 2; B.strut([0, 0, 0], [Math.cos(a) * .58, Math.sin(a) * .58, 0], .055, 'legno_carro'); }
      const hub = new THREE.CylinderGeometry(.11, .11, .18, 8); hub.rotateX(PI / 2); B.shape('ferro', hub);
    });
  }));
  B.at(x, 0, z, turn, () => { rubble(B, .2, 0, 1.2, .8, .16, 71); smoke(B, .1, .2, .1, .4); });
}

export function brazier(B, x, z) {
  B.at(x, 0, z, 0, () => {
    const lathe = (pts) => new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), 14);
    B.shape('ferro', lathe([[0, 0], [.32, 0], [.3, .08], [.1, .16], [.07, .5], [.13, .62], [.3, .68], [.34, .74], [0, .74]]));
    for (const [y, rad] of [[.78, .34], [.98, .43], [1.18, .47]]) { const t = new THREE.TorusGeometry(rad, .022, 5, 28); t.rotateX(PI / 2); B.shape('ferro', t, 0, y, 0); }
    for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2, c = Math.cos(a), s = Math.sin(a); B.strut([c * .3, .74, s * .3], [c * .45, 1.06, s * .45], .035, 'ferro'); B.strut([c * .45, 1.06, s * .45], [c * .48, 1.34, s * .48], .035, 'ferro'); }
    const coals = new THREE.SphereGeometry(.4, 14, 6, 0, PI * 2, 0, PI / 2); coals.scale(1, .45, 1); B.shape('brace', coals, 0, .88, 0);
    for (let i = 0; i < 6; i++) { const a = i * 1.9; B.strut([Math.cos(a) * .3, .95, Math.sin(a) * .3], [Math.cos(a + 2.6) * .2, 1.14, Math.sin(a + 2.6) * .2], .08, 'ardente'); }
    fire(B, 0, .98, 0, .6, 1.15);
  });
}

// botte e casse che bruciano dall'alto
export function burningStack(B, x, z, turn = 0) {
  B.at(x, 0, z, turn, () => {
    B.burnt(() => { B.barrel(-.62, 0, .1, 1.05); B.crate(.25, 0, -.15, .8, .2); B.crate(.3, .8, -.18, .6, -.35); B.crate(.45, 0, .62, .45, .6); });
    // in cima solo schegge carbonizzate (niente piastre di brace: a fiamme spente non si capivano)
    const r = rng(59);
    for (const [px, y, pz, s] of [[-.62, .95, .1, .42], [.3, 1.4, -.18, .45], [.45, .46, .62, .28]]) {
      const at = (h) => [px + (r() - .5) * s, y + h, pz + (r() - .5) * s];
      for (let i = 0; i < 6; i++) B.strut(at(0), at(r() * .07), .025 + r() * .025, 'carbone');
      fire(B, px, y, pz, s * 1.1, s * 2);
    }
    rubble(B, 0, .1, 1.2, .9, .12, 83);
  });
}

// il patibolo dopo il rogo: mezzo palco ancora su, l'altra meta' sfondata a terra, un montante spezzato e la trave della forca
// caduta di traverso. Misure del patibolo della piazza (6,2 x 4,6 m, palco a 1,2), davanti verso +z, il crollo verso +x
export function burntGallows(B, x, z, turn = 0) {
  B.at(x, 0, z, turn, () => {
    const W = 6.2, D = 4.6, H = 1.2, r = rng(131), CUT = .35;   // fin dove il palco ha retto
    const wood = 'legno_bruciato';
    // assi rimaste, con le teste spezzate a lunghezze diverse (qualcuna manca)
    for (let i = 0; i < 17; i++) {
      const zz = -D / 2 + .14 + i * .27, end = CUT + (r() - .5) * 1.5;
      if (i === 6 || i === 11) { B.box(wood, .9, .09, .24, -W / 2 + .5, H - .06, zz); continue; }
      B.box(wood, end + W / 2, .09, .25, (end - W / 2) / 2, H - .06, zz, { ry: (r() - .5) * .015 });
      B.box('carbone', .12 + r() * .16, .095, .2, end + .05, H - .065 - r() * .03, zz + (r() - .5) * .05, { rz: -r() * .4 });
    }
    // la meta' crollata: assi che scendono dal taglio fino a terra, sbilenche
    for (let i = 0; i < 15; i++) {
      if (i % 5 === 3) continue;
      const zz = -D / 2 + .2 + i * .3, x0 = CUT + .1 + r() * .5, y0 = H - .15 - r() * .35, x1 = 2.6 + r() * 1.1, y1 = .06 + r() * .18, zz1 = zz + (r() - .5) * .7;
      const len = Math.hypot(x1 - x0, y1 - y0, zz1 - zz), a = Math.atan2(y1 - y0, x1 - x0);
      B.box(i % 4 === 1 ? 'ardente' : wood, len, .08, .23, (x0 + x1) / 2, (y0 + y1) / 2, (zz + zz1) / 2, { rz: a, ry: -Math.atan2(zz1 - zz, x1 - x0) });
    }
    // telaio e gambe: dal lato crollato restano monconi
    for (const s of [-1, 1]) B.box(wood, W / 2 + CUT - s * .25, .2, .16, (CUT - s * .25 - W / 2) / 2, H - .2, s * (D / 2 - .06));
    B.box(wood, .16, .2, D, -(W / 2 - .06), H - .2, 0);
    B.strut([CUT, H - .25, D / 2 - .06], [2.9, .12, D / 2 + .25], .17, wood); B.strut([CUT + .4, H - .2, -D / 2 + .06], [3.2, .5, -D / 2 - .2], .15, 'carbone');
    const xs = [-W / 2 + .18, -W / 6, W / 6, W / 2 - .18];
    for (const zz of [-D / 2 + .18, 0, D / 2 - .18]) xs.forEach((px, i) => {
      const h = i < 3 ? H - .1 : .25 + r() * .55, lean = i < 3 ? 0 : (r() - .5) * .25;
      B.strut([px, 0, zz], [px + lean, h, zz + lean * .6], .2, wood);
      if (i === 3) for (let k = 0; k < 3; k++) B.strut([px + lean, h - .05, zz], [px + lean + (r() - .5) * .14, h + .1 + r() * .22, zz + (r() - .5) * .14], .06, 'carbone');
    });
    for (const zz of [-D / 2 + .18, D / 2 - .18]) for (let i = 0; i < 2; i++) { B.strut([xs[i], .1, zz], [xs[i + 1], H - .28, zz], .11, wood); if (!(zz > 0 && i === 1)) B.strut([xs[i + 1], .1, zz], [xs[i], H - .28, zz], .11, wood); }
    // forca: il montante di sinistra regge ancora, con quel che resta della trave; quello di destra e' spezzato
    const L = -2.05, R = 2.05, top = H + 3.55;
    B.box(wood, .27, 3.55, .27, L, H + 1.775, -.55);
    B.strut([L, H, .62], [L, H + 1.25, -.5], .17, wood); B.strut([L, H, -1.72], [L, H + 1.25, -.6], .17, wood); B.strut([L + .95, H + .02, -.55], [L, H + 1.05, -.55], .15, wood);
    B.strut([-2.45, top + .03, -.55], [-.55, top + .03, -.55], .25, wood); B.strut([L, H + 2.65, -.55], [L + .85, H + 3.42, -.55], .15, wood);
    for (let k = 0; k < 4; k++) B.strut([-.6, top + .03 + (k - 1.5) * .06, -.55], [-.3 + r() * .25, top + (k - 1.5) * .11 - r() * .12, -.55 + (r() - .5) * .16], .07, 'carbone');
    for (let k = 0; k < 4; k++) B.box('corda', .31, .045, .31, L, H + 3.05 + k * .06, -.55);
    B.strut([R, 0, -.55], [R + .06, H + 1.0, -.55], .27, wood);
    for (let k = 0; k < 5; k++) B.strut([R + .05 + (r() - .5) * .14, H + .95, -.55 + (r() - .5) * .14], [R + (r() - .5) * .3, H + 1.25 + r() * .6, -.55 + (r() - .5) * .3], .06 + r() * .03, 'carbone');
    // la trave caduta: un capo appoggiato al palco, l'altro a terra oltre le assi
    B.strut([.15, H + .12, -.4], [3.55, .42, .9], .25, wood); B.strut([2.4, .72, .46], [3.7, .36, .96], .26, 'ardente');
    B.strut([2.2, 1.9, -1.25], [3.4, .1, -1.6], .24, 'carbone');   // il moncone del montante, a terra
    (B.nooses ??= []).push({ p: B.world(-1.05, top - .1, -.55), len: 1.5, turn });
    // il bando ancora inchiodato al montante
    B.card('bando', .4, .55, L, H + 1.75, -.4);
    // croste di carbone sul legno rimasto in piedi
    for (let i = 0; i < 14; i++) B.box('carbone', .2 + r() * .5, .012, .12 + r() * .12, -W / 2 + .4 + r() * 2.8, H - .012, -D / 2 + .2 + r() * (D - .4), { ry: (r() - .5) * .5 });
    for (const [px, y, h] of [[L, H + .5, .9], [L, H + 2.3, .55], [R + .03, H + .45, .7]]) B.box('carbone', .285, h, .285, px, y, -.55);
    // quel che resta della scala
    const sx = -1.6;
    for (let i = 0; i < 6; i++) { if (i === 2 || i === 4) continue; const y = H - (i + 1) * H / 7; B.box(wood, i > 3 ? .7 : 1.35, .09, .36, sx - (i > 3 ? .3 : 0), y, D / 2 + .16 + i * .3, { rz: i === 3 ? .16 : 0 }); }
    B.strut([sx - .72, H - .08, D / 2], [sx - .72, .08, D / 2 + 2.0], .15, wood); B.strut([sx + .72, H - .08, D / 2], [sx + .72, .55, D / 2 + .75], .15, wood);
    // braci sotto il crollo, cenere e macerie attorno
    for (let i = 0; i < 26; i++) { const s = .08 + r() * .2; B.box('brace', s * 1.5, s * .35, s, .7 + r() * 2.4, .05 + r() * .08, -D / 2 + r() * D, { ry: r() * PI, rz: (r() - .5) * .5 }); }
    rubble(B, 1.9, -.2, 1.7, 1.9, .34, 141, 7); rubble(B, -.6, .3, 1.4, 1.3, .14, 143, 3); rubble(B, 3.2, 1.3, .9, .9, .22, 147);
    fire(B, 1.7, .1, -.4, 1.0, 1.1); fire(B, 3.0, .45, .8, .5, 1.0);
  });
}

// trave portante rimasta in piedi, con le crepe accese e le fiamme che salgono
export function burningPost(B, x, z, turn = 0) {
  B.at(x, 0, z, turn, () => {
    B.box('ardente', .26, 3.3, .26, 0, 1.65, 0);
    B.strut([-.9, 3.3, 0], [1.3, 3.22, 0], .24, 'ardente'); B.strut([.1, 2.15, 0], [1.0, 3.2, 0], .17, 'ardente');
    B.burnt(() => { B.strut([-.2, 3.36, .05], [-1.1, 2.6, .25], .12); });
    for (const [px, y, w, h] of [[.02, .05, .55, 1.0], [.12, 1.35, .28, .75], [-.1, 2.3, .26, .65], [.75, 3.25, .4, .7], [-.55, 3.35, .3, .55]]) fire(B, px, y, .14, w, h);
    rubble(B, 0, 0, .7, .6, .16, 87, 3);
  });
}

export function burntCart(B, x, z, turn = 0, burning = false) {
  B.at(x, 0, z, turn, () => B.burnt(() => {
    B.place(0, .5, 0, 0, 0, -.16, () => {
      for (const [i, len] of [[0, 2], [1, 1.5], [3, 1.85], [4, 1.1]]) B.box('legno_carro', len, .08, .2, (len - 2) / 2, 0, -.46 + i * .23, { ry: (i - 2) * .02 });
      B.box('legno_carro', 1.3, .3, .07, -.3, .2, -.56); B.box('legno_carro', .07, .34, 1.1, -.98, .18, 0, { rz: .1 });
      for (const s of [-1, 1]) B.strut([-1, -.06, s * .45], [1.9, -.12, s * .42], .09, 'legno_carro');
    });
    // una ruota in piedi, l'altra a terra
    const wheel = (spokes) => { rim(B, .55, .065, 5, 20, spokes === 8 ? PI * 2 : PI * 1.55); for (let k = 0; k < spokes; k++) { const a = k / 8 * PI * 2; B.strut([0, 0, 0], [Math.cos(a) * .53, Math.sin(a) * .53, 0], .055, 'legno_carro'); } const hub = new THREE.CylinderGeometry(.1, .1, .16, 8); hub.rotateX(PI / 2); B.shape('ferro', hub); };
    B.at(-.3, .56, -.72, 0, () => wheel(8));
    B.place(.5, .09, 1.05, PI / 2, .4, 0, () => wheel(5));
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
  }));
}

// la campana caduta: ha spessore, l'interno e' buio, nel labbro c'e' una breccia e da li' risale una crepa. Angoli del tornio (0 = +z)
const BREACH = 2.2;   // in alto, dal lato del sagrato da cui si guarda
const turnTo = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const BELL_OUT = [[0, .62], [.3, .6], [.44, .45], [.5, .1], [.56, -.25], [.66, -.48], [.82, -.62]], BELL_IN = [[.7, -.62], [.57, -.47], [.47, -.24], [.41, .1], [.36, .42], [.25, .52], [0, .545]];
const breakAt = (a) => { const da = Math.abs(turnTo(a, BREACH)); return da < .8 ? -.66 + .78 * (1 - da / .8) ** .7 + .075 * Math.sin(a * 19) + .05 * Math.sin(a * 47 + 1) : -9; };
const radiusAt = (line, y) => { for (let i = 1; i < line.length; i++) { const [a, b] = line[i - 1], [c, d] = line[i]; if ((y - b) * (y - d) <= 0 && d !== b) return a + (c - a) * (y - b) / (d - b); } return line[line.length - 1][0]; };
function tinted(g, shade) { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.fill(typeof shade === 'function' ? shade(i) : shade, i * 3, i * 3 + 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
// toglie i triangoli della crepa (e, per i cerchi, della breccia) e ammacca quello che resta
function bellMetal(g, ring = false) {
  const flat = g.index ? g.toNonIndexed() : g, names = ['position', 'uv', 'color'], from = names.map((n) => flat.attributes[n]), kept = names.map(() => []);
  const p = from[0];
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, a = Math.atan2(x, z);
    const split = turnTo(a, BREACH + .14 + Math.sin(y * 13) * .07 + Math.sin(y * 34) * .035);
    if ((ring && y < breakAt(a)) || (y < .3 && Math.abs(split) < .045 * Math.min(1, (.3 - y) * 1.6))) continue;
    from.forEach((at, n) => { for (let k = i; k < i + 3; k++) for (let c = 0; c < at.itemSize; c++) kept[n].push(at.array[k * at.itemSize + c]); });
  }
  const pos = kept[0];
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2], a = Math.atan2(x, z);
    const dent = .13 * Math.exp(-(turnTo(a, 3.5) ** 2 / .12 + (y + .2) ** 2 / .035)) + .09 * Math.exp(-(turnTo(a, 1.1) ** 2 / .07 + (y - .22) ** 2 / .02));
    const k = 1 + .022 * Math.sin(a * 3 + y * 7) + .014 * Math.sin(a * 9 - y * 17) - dent; pos[i] = x * k; pos[i + 2] = z * k;
  }
  const out = new THREE.BufferGeometry(); names.forEach((n, k) => out.setAttribute(n, new THREE.Float32BufferAttribute(kept[k], from[k].itemSize))); out.computeVertexNormals(); return out;
}
function bellShell() {
  const pts = [], inner = [], step = (line, dark) => line.forEach(([a, b], i) => { if (!i) { pts.push(new THREE.Vector2(a, b)); inner.push(dark); return; } const [c, d] = line[i - 1], n = Math.max(2, Math.ceil(Math.hypot(a - c, b - d) / .04)); for (let k = 1; k <= n; k++) { pts.push(new THREE.Vector2(c + (a - c) * k / n, d + (b - d) * k / n)); inner.push(dark); } });
  step(BELL_OUT, false); pts.push(new THREE.Vector2(.78, -.67)); inner.push(false); step(BELL_IN, true);
  const g = new THREE.LatheGeometry(pts, 96), p = g.attributes.position;
  // nella breccia il labbro (fuori e dentro) si ritira fino all'orlo spezzato: resta la sezione, con il suo spessore
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getX(i), p.getZ(i)), edge = breakAt(a), j = i % pts.length;
    if (p.getY(i) >= edge || Math.hypot(p.getX(i), p.getZ(i)) < .3) continue;
    const r = radiusAt(inner[j] ? BELL_IN : BELL_OUT, edge); p.setXYZ(i, Math.sin(a) * r, edge, Math.cos(a) * r);
  }
  return bellMetal(tinted(g, (i) => (inner[i % pts.length] ? .34 : 1)));
}

export function fallenBell(B, x, z, turn = 0) {
  B.at(x, 0, z, turn, () => {
    B.place(0, .66, 0, 0, 0, 1.78, () => {
      B.shape('bronzo', bellShell());
      for (const h of [.38, -.42]) { const t = new THREE.TorusGeometry(h > 0 ? .47 : .65, .025, 6, 96); t.rotateX(PI / 2); t.translate(0, h, 0); B.shape('bronzo', bellMetal(tinted(t, 1), true)); }
      B.shape('ferro', new THREE.TorusGeometry(.14, .04, 5, 14), 0, .72, 0);
    });
    B.burnt(() => { B.box('trave', 2.6, .3, .32, -.9, .2, -.75, { ry: .5 }); B.strut([-1.9, .1, .4], [.2, 1.25, -.5], .22); });
    // i pezzi del labbro saltati via, coricati fra le macerie
    for (const [px, pz, a, arc] of [[1.15, -.35, .4, .42], [1.55, .1, 2.2, .3], [.55, -.85, 4.1, .24]]) B.place(px, .09, pz, PI / 2 + .12, a, 0, () => {
      const lip = new THREE.LatheGeometry([[.6, .1], [.7, -.04], [.82, -.13], [.76, -.16], [.66, -.07], [.56, .07], [.6, .1]].map(([u, v]) => new THREE.Vector2(u, v)), 7, -arc / 2, arc); lip.translate(0, 0, -.68); B.shape('bronzo', tinted(lip, .8));
    });
    rubble(B, -.95, .1, .95, 1.0, .2, 5);
  });
}

// muro alto con archi e finestre, l'orlo sbrecciato: profilo nel piano xy, spesso t
function stoneWall(B, outline, holes, t) {
  const s = new THREE.Shape(); outline.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath();
  // i vani devono girare al contrario del profilo, o il bordo interno resta rovesciato (invisibile) e ci si vede attraverso
  const way = (pts) => THREE.ShapeUtils.isClockWise(pts), out = way(s.getPoints());
  s.holes = holes.map((h) => { const pts = h.getPoints(10); return way(pts) === out ? new THREE.Path(pts.reverse()) : h; });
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
  rubble(B, 3, .9, 1.3, .9, .7, 21); rubble(B, -3.1, 1, 1.1, .8, .45, 22);
  B.sconce(-2.1, 2.3, .55, .7);
}

// la chiesa: facciata squarciata e torre aperta dal fuoco (facciata in z = 0 verso +z)
export function church(B, { tall = 0, closed = false } = {}) {
  const rose = new THREE.Path(); rose.absarc(0, 7.1, 1.55, 0, PI * 2, true);
  stoneWall(B, [[-6, 0], [-6, 8.4], [-4.6, 8.9], [-3.6, 9.9], [-2.6, 9.4], [-1.8, 11.6], [-.7, 10.7], [.2, 12.4], [.9, 9.9], [1.7, 9.3], [2.6, 9.9], [3.4, 7.6], [4.5, 7.9], [5.1, 6.0], [6, 5.6], [6, 0]],
    [arch(0, .05, 2.8, 2.7, 4.6), rose, arch(-3.8, 2.1, 1.05, 4.1, 5.3), arch(3.8, 2.1, 1.05, 3.9, 5.0)], .8);
  for (let k = 0; k < 5; k++) { const a = k * PI / 4 + .2; const l = k === 3 ? .7 : 1.55; B.strut([-Math.cos(a) * l, 7.1 - Math.sin(a) * l, -.11], [Math.cos(a) * 1.55, 7.1 + Math.sin(a) * 1.55, -.11], .12, 'pietra_b'); }
  for (const [x, h] of [[-6, 7.6], [-2.2, 6.4], [2.2, 5.2], [6, 4.4]]) { B.box('pietra_b', .75, h, .7, x, h / 2, .32); B.box('maceria', .95, .3, .9, x, h * .55, .34); const cap = new THREE.ConeGeometry(.55, .8, 4); cap.rotateY(PI / 4); B.shape('pietra_b', cap, x, h + .4, .32); }
  for (let i = 0; i < 3; i++) B.box('maceria', 4.4 - i * .7, .16, 1.7 - i * .45, 0, .08 + i * .16, 1.1 - i * .2);
  if (closed) portals(B);
  // navata: muri laterali rimasti a meta'
  const r = rng(91);
  for (const s of [-1, 1]) B.at(s * 5.8, 0, -4.5, PI / 2, () => wall(B, 8, r, { max: 5.5, windows: [-2, 1.5] }));
  B.burnt(() => { for (let i = 0; i < 7; i++) { const x = -5 + r() * 10, z = -1.5 - r() * 6; B.strut([x, 1 + r() * 4, z], [x + (r() - .5) * 5, .2, z + (r() - .5) * 3], .2 + r() * .12); } });
  rubble(B, 0, -4, 4.6, 3, 1.7, 33, 5);
  // torre a sinistra
  B.at(-8.7, 0, -1, 0, () => tower(B, 10 + tall));
}

// il portone e le vetrate della facciata, per quando non si deve vedere attraverso
function portals(B) {
  const fill = (mat, path, z, uvAt) => { const g = new THREE.ShapeGeometry(new THREE.Shape(path.getPoints(14))), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, ...uvAt(p.getX(i), p.getY(i))); B.shape(mat, g, 0, 0, z); };
  const lead = (x0, y0, w, h) => (x, y) => [.16 + ((x - x0) / w) * .27, .16 + ((y - y0) / h) * .68];
  fill('porta_arsa', arch(0, .02, 3.3, 2.75, 4.95), -.16, (x, y) => [(x + 1.4) / 1.4, y / 4.6]);
  B.box('trave', .16, 4.4, .12, 0, 2.2, -.12);
  for (const [x, apex] of [[-3.8, 5.3], [3.8, 5.0]]) { fill('sbarrata', arch(x, 1.9, 1.45, apex - 1.1, apex + .3), -.14, lead(x - .73, 1.9, 1.45, apex - 1.6)); B.box('pietra', .1, apex - 2.3, .14, x, (2.1 + apex - .2) / 2, -.08); B.box('pietra', 1.05, .09, .14, x, 3.2, -.08); }
  const glass = new THREE.CircleGeometry(1.85, 28), uv = glass.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, .16 + uv.getX(i) * .27, .16 + uv.getY(i) * .68);
  B.shape('sbarrata', glass, 0, 7.1, -.2);
  B.shape('pietra', new THREE.TorusGeometry(1.62, .15, 6, 32), 0, 7.1, -.02); B.shape('pietra', new THREE.TorusGeometry(.5, .08, 5, 18), 0, 7.1, -.1);
}

// cornice ad arco sopra un vano: segue la stessa curva di arch()
function hood(B, x, w, spring, apex, z = .03) {
  const c = apex - (apex - spring) * .25;
  for (const q of [-1, 1]) {
    let prev = [x + q * (w / 2 + .09), spring - .25, z];
    for (let i = 0; i <= 5; i++) { const t = i / 5, k = (1 - t) * (1 - t) + 2 * (1 - t) * t, p = [x + q * (w / 2 + .09) * k, spring * (1 - t) * (1 - t) + c * 2 * (1 - t) * t + apex * t * t + .09, z]; B.strut(prev, p, .2, 'pietra'); prev = p; }
  }
}

// traforo di una bifora: colonnina, traversa e occhio
function tracery(B, x, w, sill, spring, z = -.18) {
  B.box('pietra', .13, spring - sill, .16, x, (sill + spring) / 2, z);
  B.box('pietra', w, .11, .16, x, spring, z);
  B.shape('pietra', new THREE.TorusGeometry(w * .2, .055, 4, 14), x, spring + w * .27, z);
  B.box('pietra', w + .3, .16, .34, x, sill - .08, -.02);
}

// pinnacolo d'angolo (spezzato: resta il moncone)
function pinnacle(B, x, y, z, broken = false) {
  B.box('pietra_b', .62, broken ? .8 : 1.5, .62, x, y + (broken ? .4 : .75), z);
  if (broken) { B.box('pietra_b', .34, .3, .5, x + .1, y + .9, z, { ry: .5, rz: .35 }); return; }
  B.box('pietra', .8, .14, .8, x, y + 1.55, z);
  const cone = new THREE.ConeGeometry(.46, 2.3, 4); cone.rotateY(PI / 4); B.shape('pietra_b', cone, x, y + 2.75, z);
  B.box('pietra', .24, .12, .24, x, y + 3.6, z); B.box('pietra', .09, .42, .09, x, y + 4.05, z);
}

// la torre campanaria: `bell` e' la quota del piano delle campane
export function tower(B, bell = 16) {
  const W = 5.6, T = .45, H = W / 2, top = bell + 7, r = rng(53);
  const lancets = [-1.05, 1.05], mid = [bell - 5.6, bell - 2.8, bell - 1.2], win = [bell + 1.1, bell + 4.6, bell + 6];
  // una faccia: bifore del campanile, finestrone sotto, portale se c'e' posto
  const face = (w, outline, door, extra = []) => {
    const holes = [...lancets.map((x) => arch(x, win[0], 1.3, win[1], win[2])), arch(0, mid[0], 1.8, mid[1], mid[2])];
    if (door && mid[0] > 3.4) holes.push(arch(0, .05, 1.6, 2.1, 3));
    holes.push(...extra);
    stoneWall(B, outline || [[-w / 2, 0], [-w / 2, top], [w / 2, top], [w / 2, 0]], holes, T);
    for (const x of lancets) { hood(B, x, 1.3, win[1], win[2]); tracery(B, x, 1.3, win[0], win[1]); }
    hood(B, 0, 1.8, mid[1], mid[2]); tracery(B, 0, 1.8, mid[0], mid[1]);
  };
  const inner = W - T * 2 + .02;
  face(W, [[-H, 0], [-H, top + 7.6], [-2.45, top + 6.3], [-2.05, top + 7], [-1.55, top + 5.2], [-1.05, top + 5.6], [-.6, top + 2.6], [-.1, top + 3], [.35, top], [H, top], [H, 0]], true, [arch(-1.75, top + 1, .85, top + 3.1, top + 4.3)]);
  hood(B, -1.75, .85, top + 3.1, top + 4.3); tracery(B, -1.75, .85, top + 1, top + 3.1);
  B.at(H, 0, -H, PI / 2, () => face(inner, null));
  B.at(-H + T, 0, -H, PI / 2, () => face(inner, null));
  B.at(-H + T, 0, -1.3, PI / 2, () => { stoneWall(B, [[-1.3, top], [-1.3, top + 6.6], [-.5, top + 5], [.1, top + 5.4], [.7, top + 2.8], [1.2, top + 3.1], [1.6, top], [1.6, top - .1]], [arch(-.45, top + 1.3, .6, top + 2.8, top + 3.6)], T); });
  // dietro: merlatura crollata
  B.at(0, 0, -W + T, 0, () => stoneWall(B, [[-H, 0], [-H, top + 1.6], [-1.6, top + .4], [-.8, top + 2.4], [0, top + .2], [1.1, top - .6], [H, top - 2.2], [H, 0]],
    lancets.map((x) => arch(x, win[0], 1.3, win[1], win[2])), T));
  // marcapiani e cornicione con le mensole
  const ring = (y, h, out, back = true) => {
    B.box('pietra', W + out * 2, h, out + .12, 0, y, out / 2 - .06);
    if (back) B.box('pietra', W + out * 2, h, out + .12, 0, y, -W - out / 2 + .06);
    for (const q of [-1, 1]) B.box('pietra', out + .12, h, W, q * (H + out / 2 - .06), y, -H);
  };
  ring(mid[0] - .7, .24, .16); ring(bell + .15, .28, .2); ring(top - .1, .24, .22, false); ring(top + .18, .22, .36, false);
  for (let x = -H + .55; x <= H - .5; x += .62) { B.box('pietra_b', .2, .34, .26, x, top - .36, .1); B.box('pietra_b', .26, .34, .2, H + .1, top - .36, -H + x); }
  // parapetto merlato, con i vuoti dei merli caduti
  for (const [ox, oz, turn] of [[0, .08, 0], [H + .08, -H, PI / 2], [-H - .08, -H, PI / 2]]) B.at(ox, 0, oz, turn, () => {
    B.box('pietra_b', turn === 0 ? H : W, .55, .3, turn === 0 ? H / 2 : 0, top + .56, 0);
    for (let x = -H + .75; x <= H - .7; x += .94) if (!(turn === 0 && x < .5) && r() > .24) { const h = .5 + r() * .25; B.box('pietra_b', .52, h, .3, x, top + .83 + h / 2, 0); B.box('pietra', .62, .1, .4, x, top + .86 + h, 0); }
  });
  // contrafforti a riseghe sui quattro angoli, coi pinnacoli
  for (const [x, z, state] of [[-H, 0, 3], [H, 0, 0], [H, -W, 1], [-H, -W, 0]]) {
    let y = 0;
    for (const [to, size] of [[mid[0] - .7, 1.15], [bell + .15, .95], [top + .2, .76]]) {
      if (to <= y) continue;
      B.box('pietra_b', size, to - y, size, x, (y + to) / 2, z);
      const cap = new THREE.ConeGeometry(size * .72, .55, 4); cap.rotateY(PI / 4); B.shape('pietra', cap, x, to + .2, z);
      y = to;
    }
    if (state < 2) pinnacle(B, x, top + .3, z, state === 1);
    // il contrafforte del moncone sale ancora, spezzato in cima
    if (state === 3) { B.box('pietra_b', .66, 6.2, .66, x, top + 3.3, z); B.box('pietra', .82, .16, .82, x, top + 3.4, z); B.box('pietra_b', .4, .9, .5, x - .08, top + 6.8, z, { rz: .2, ry: .4 }); }
  }
  // quel che resta del tetto: travi nere contro il cielo
  B.burnt(() => { for (const [a, b] of [[[-H + .4, top + .3, -.5], [-.5, top + 3.6, -H + .4]], [[H - .4, top + .3, -.6], [.9, top + 2.2, -H + .5]], [[H - .5, top + .3, -W + .6], [-.2, top + 3.1, -H - .3]], [[-.5, top + 3.6, -H + .4], [.9, top + 3, -H]], [[-H, top + .5, -H], [H, top + .9, -H - .4]]]) B.strut(a, b, .2, 'carbone'); });
  B.box('vuota', W - T * 2, .1, W - T * 2, 0, bell, -H);
  fire(B, .7, bell + .1, -H, 1.5, 2.6); fire(B, -.3, 8, -H, 2.0, 3.0); fire(B, 0, .2, -2, 2.4, 3);
  smoke(B, -.8, top + 1, -H - .6, 2);
}

// ------------------------------------------------------------------ il quartiere
// apart = un secondo builder per la casa in fondo alla piazzetta (quella che il colosso distrugge): resta un pezzo a se', e il vicolo accanto e' ostruito
export function buildRovine(B, { far = true, closed = false, apart = null, beside = null } = {}) {
  // il passaggio dalla piazza, in fondo alla via di destra
  B.at(20.5, 0, 0, -PI / 2, () => gate(B));
  rubble(B, 17.6, -1.9, 1.4, .8, .35, 41); rubble(B, 18.8, 2.1, 1.2, .7, .3, 42);
  // la via: case ancora in piedi ai lati, qualcuna crollata
  const house = (x, z, turn, o, T = B) => T.at(x, 0, z, turn, () => (o.ruin ? ruin(T, o) : scorched(T, { closed, ...o })));
  house(25.2, -3.6, 0, { seed: 2, w: 6.4, roof: 'side' });
  house(25.2, 3.6, PI, { seed: 8, w: 6.4, ruin: true });
  house(32, -3.7, 0, { seed: 5, w: 6.4, floors: 2, burning: true });
  house(32, 3.7, PI, { seed: 4, w: 6.4, floors: 2, roof: 'side' });
  // la piazzetta: ruderi ai lati, tre case di fronte e il vicolo per la chiesa
  house(34.6, -7.2, PI / 2, { seed: 12, w: 5.2, d: 4.4, ruin: true, front: false });
  house(34.6, 7.2, PI / 2, { seed: 15, w: 5.2, d: 4.4, floors: 1, ruin: true, front: false });
  house(38.6, -10, 0, { seed: 17, w: 6.8, roof: 'side' });
  house(45.8, -10.2, 0, { seed: 21, w: 6.8, ruin: true });
  house(38.6, 10, PI, { seed: 23, w: 6.8, ruin: true });
  house(45.8, 10.1, PI, { seed: 27, w: 6.8, burning: true });
  house(50.4, -7.2, -PI / 2, { seed: 31, w: 5.4, holes: .42, sides: [1] }, beside ?? B);
  house(50.4, -1.3, -PI / 2, { seed: 34, w: 6.0, roof: 'side', burning: true, sides: [] }, apart ?? B);
  if (apart) { beamPile(B, 50.9, 2.7, 101, false); beamPile(B, 50.7, 4.1, 102, false); beamPile(B, 52.2, 3.4, 103, false); burntCart(B, 51.6, 3.3, 1.2); rubble(B, 51.2, 3.4, 1.5, 1.6, .8, 104); }
  house(50.4, 7.8, -PI / 2, { seed: 38, w: 5.6, burning: false, sides: [-1] });
  B.at(61.5, 0, 2, -PI / 2, () => church(B, { tall: 6, closed }));
  // carri, botti, casse, la campana caduta dalla torre
  slatCart(B, 36.8, -4.0, 2.6);
  burntGallows(B, 43.4, -1.3, -PI / 2);
  burntCart(B, 28.6, 2.0, .25, true); burntCart(B, 41.6, -7.3, -2.3);
  burntBarrel(B, 23.6, 0, -2.3, 1, .4, 1); burntBarrel(B, 24.4, 0, -2.55, .85, 2.2, 2); burntBarrel(B, 30.4, 0, -2.3, 1, 4, 3); burntBarrel(B, 36.6, 0, 5.8, 1.05, 1, 4); burntBarrel(B, 47.8, 0, 5.6, 1, 3, 5); burntBarrel(B, 48.2, 0, -5.2, .9, 5, 6);
  B.burnt(() => { B.crate(23.3, 0, 2.2, .75, .5); B.crate(24.2, 0, 2.45, .55, -.3); B.crate(48.6, 0, -4.2, .8, .8); });
  fallenBell(B, 57.4, 6.8, .5);
  brazier(B, 22.4, -2.3); brazier(B, 39.6, -4.4);
  burningStack(B, 36.3, 4.9, -.4);
  burningPost(B, 36.4, -6.2, .7);
  for (const [x, z, seed, flame] of [[23.8, 2.5, 51, true], [28, -2.5, 52, false], [30.8, -2.4, 59, true], [31.4, 2.5, 60, false], [33.8, 2.9, 53, true], [34.6, -3.6, 54, true], [46.5, 5.4, 55, true], [44.6, -6.6, 56, false], [39, 4.6, 57, false], [56.4, -3, 58, true]]) beamPile(B, x, z, seed, flame);
  // detriti sparsi sulla strada, piu' fitti lungo i lati
  { const q = rng(77); B.burnt(() => {
    for (let i = 0; i < 620; i++) { const x = 19 + q() * 30.5, half = x < 34 ? 2.7 : 9, z = (q() < .5 ? -1 : 1) * half * Math.pow(q(), q() < .75 ? .3 : 1), s = .04 + q() * q() * .17; B.box(q() < .62 ? 'maceria' : 'trave', s * (1 + q() * 2.6), s * .4, s, x, s * .16, z, { ry: q() * PI, rz: (q() - .5) * .5 }); }
  }); }
  // lontano: altri ruderi che ancora bruciano. Sono fondali piatti: reggono solo visti da lontano; far = false dove si puo' camminare fin li'
  const r = rng(61);
  for (const [x, z, h] of !far ? [] : [[72, -16, 9], [76, 6, 12], [68, 20, 7], [60, -24, 8], [44, -24, 9], [30, -19, 7], [32, 20, 8], [52, 23, 10]]) {
    B.at(x, 0, z, Math.atan2(40 - x, -z), () => { B.burnt(() => { stoneWall(B, [[-3, 0], [-3, h * .8], [-1.6, h], [-.4, h * .62], [1, h * .86], [2, h * .55], [3, h * .68], [3, 0]], [arch(-1.4, h * .3, 1, h * .5, h * .62), arch(1.3, h * .2, 1, h * .38, h * .5)], .5); B.chimney(r() < .5 ? -3.4 : 3.4, 0, -1, h + 1.5); }); if (z > 0) fire(B, 0, .5, -1.6, 3, h * .6); else smoke(B, 0, h * .5, -1.6, 3); });
  }
}

// un pezzo da solo, per il catalogo o per un altro gioco
export function piece(kit, name, opts) {
  const B = kit.builder();
  if (name === 'casa') ruin(B, opts); else if (name === 'casa-in-piedi') scorched(B, opts); else if (name === 'travi') beamPile(B, 0, 0, 5); else if (name === 'braciere') brazier(B, 0, 0); else if (name === 'catasta') burningStack(B, 0, 0); else if (name === 'trave-portante') burningPost(B, 0, 0); else if (name === 'carro-listelli') slatCart(B, 0, 0); else if (name === 'carro') burntCart(B, 0, 0); else if (name === 'botte') burntBarrel(B, 0, 0, 0);
  else if (name === 'campana') fallenBell(B, 0, 0); else if (name === 'arco') gate(B); else if (name === 'patibolo-bruciato') burntGallows(B, 0, 0); else if (name === 'chiesa') church(B); else if (name === 'torre') tower(B); else if (name === 'macerie') rubble(B, 0, 0, 2, 1.6, .7, 3, 8);
  const group = B.finish(); group.userData.fires = B.fires || [];
  for (const q of B.nooses || []) { const n = kit.noose(q.len, true); n.position.copy(q.p); n.rotation.y = q.turn; group.add(n); }
  return group;
}
