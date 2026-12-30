// Tunnel a volta in mattoni: geometria procedurale, 1 mesh per materiale (poche draw call).
import * as THREE from 'three';
import { TILES } from './materials.js';
import { ORGAN } from './organ-door.js';
import { DISTRICT } from './district-door.js';
import { stoneRib } from './tunnel-stone.js';

export const W = 1.4;          // semi-larghezza
export const H0 = 2.1;         // altezza dei piedritti
export const Z_START = 3;
export const Z_END = -50;   // accorciato di un segmento (6 m): era -56
export const GLASS = { z0: -21, z1: -24, y0: 0.15, y1: 2.05, x: 1.62 };
export const DOOR = { w: 2.0, h: 2.93 };
export const RIBS = [-2, -8, -14, -19.5, -25.5, -31.5, -38, -44];
export const LAMPS = [-6, -17.5, -33, -41];
// porte laterali del tunnel (evento della piega): a destra l'ingresso, a sinistra l'uscita (chiusa da un tampone di muro finche' non serve)
export const SIDE_DOORS = [{ side: 1, z: -4.5, w: 1.4, h: 2.08, spring: 1.38 }, { side: -1, z: -40.2, w: 1.4, h: 2.08, spring: 1.38 }, { side: 1, z: -12.9, w: 1.4, h: 2.08, spring: 1.38 }];

if (ORGAN.on) SIDE_DOORS.push(ORGAN.door);   // il varco del budello (quarto varco: i primi tre restano quelli dell'evento della piega)
if (DISTRICT.on) { SIDE_DOORS[0].z = DISTRICT.planetZ; DISTRICT.door.index = SIDE_DOORS.push(DISTRICT.door) - 1; }   // il secondo arco, sul quartiere bruciato (in coda: gli indici di prima non cambiano)

export class Builder {
  constructor() { this.m = {}; }
  bucket(k) { return this.m[k] ??= { p: [], n: [], u: [], c: [] }; }
  // quad con normale desiderata n (corregge il verso di avvolgimento)
  quad(key, P, UV, C, N) {
    const b = this.bucket(key);
    const A = new THREE.Vector3(...P[0]), B = new THREE.Vector3(...P[1]), Cc = new THREE.Vector3(...P[2]);
    const fn = B.clone().sub(A).cross(Cc.clone().sub(A));
    const want = Array.isArray(N[0]) ? new THREE.Vector3(...N[0]) : new THREE.Vector3(...N);
    const idx = fn.dot(want) >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const i of idx) {
      b.p.push(...P[i]);
      const nn = Array.isArray(N[0]) ? N[i] : N;
      b.n.push(...nn);
      b.u.push(...UV[i]);
      b.c.push(...C[i]);
    }
  }
  build(mats) {
    const g = new THREE.Group();
    for (const [k, d] of Object.entries(this.m)) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(d.u, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(d.c, 3));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mats[k]);
      mesh.matrixAutoUpdate = false;
      g.add(mesh);
    }
    return g;
  }
}

export const gray = (v) => [v, v, v];

export function buildTunnel(mats) {
  const B = new Builder();
  const [bu, bv] = TILES.tmuro;
  // la texture gira intorno al tunnel senza stacchi: base sinistra v=0, colmo v=1, base destra v=2; lungo il tunnel e' continua (nessuna giunta tra i pannelli)
  const vMuro = (side, y) => side < 0 ? y / bv : (2 * H0 + Math.PI * W - y) / bv, tono = (z, s) => .84 + .10 * Math.sin(z * .37 + s * 2.1) + .06 * Math.sin(z * .91 + s);

  // colore vertice: umidità (più scuro in basso e sotto la volta) + variazione per pannello
  const wallCol = (y, k) => {
    const damp = 0.55 + 0.45 * Math.min(1, y / 1.4);
    const top = y > 2.9 ? 0.75 : 1;
    return gray(k * damp * top);
  };

  // pannello di muro verticale su x = ±W
  function wallPanel(side, z0, z1, y0, y1, key = 'brick') {
    const x = side * W;
    const U = (z) => -z / bu, V = (y) => vMuro(side, y), k0 = tono(z0, side), k1 = tono(z1, side);
    B.quad(key,
      [[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]],
      [[U(z0), V(y0)], [U(z1), V(y0)], [U(z1), V(y1)], [U(z0), V(y1)]],
      [wallCol(y0, k0), wallCol(y0, k1), wallCol(y1, k1), wallCol(y1, k0)],
      [-side, 0, 0]);
  }

  // PAVIMENTO
  const [fu, fv] = TILES.tlastre;   // largo quanto il tunnel: il fango della texture sta lungo i muri
  for (let z = Z_START; z > Z_END; z -= 3) {
    const z1 = Math.max(z - 3, Z_END), c = gray(0.62);
    B.quad('floorA',
      [[-W, 0, z], [W, 0, z], [W, 0, z1], [-W, 0, z1]],
      [[0, -z / fv], [1, -z / fv], [1, -z1 / fv], [0, -z1 / fv]],
      [c, c, c, c], [0, 1, 0]);
  }

  // pannello con varco: stessi parametri casuali e stesse UV del pannello pieno; il "tampone" (BP) riempie il varco con la stessa texture (si toglie/si mette quando serve)
  const BP = SIDE_DOORS.map(() => new Builder());
  // i varchi di un pannello (anche piu' d'uno, anche a cavallo di due pannelli): muro pieno fra l'uno e l'altro, sopra ognuno il pezzo fino all'imposta della volta
  function wallPanelDoor(side, z0, z1, doors) {   // varco ad arco: rettangolo fino alla linea d'imposta, poi mezzo cerchio di raggio w/2
    const x = side * W, U = (z) => -z / bu, V = (y) => vMuro(side, y);
    const q = (Bd, za, zb, ya0, yb0, ya1, yb1) => { Bd.quad('brick', [[x, ya0, za], [x, yb0, zb], [x, yb1, zb], [x, ya1, za]], [[U(za), V(ya0)], [U(zb), V(yb0)], [U(zb), V(yb1)], [U(za), V(ya1)]], [wallCol(ya0, tono(za, side)), wallCol(yb0, tono(zb, side)), wallCol(yb1, tono(zb, side)), wallCol(ya1, tono(za, side))], [-side, 0, 0]); };
    let from = z0;
    for (const d of [...doors].sort((p, r) => r.z - p.z)) {
      const rad = d.w / 2, a = d.z + rad, b = d.z - rad, top = (z) => d.spring + Math.sqrt(Math.max(0, rad * rad - (z - d.z) * (z - d.z)));
      if (from > a) q(B, from, a, 0, 0, H0, H0);
      const N = 16; for (let i = 0; i < N; i++) { const at = (k) => d.z + rad * Math.cos(Math.PI * k / N), za = Math.min(z0, at(i)), zb = Math.max(z1, at(i + 1));   // passi uguali lungo l'arco: a passi uguali in larghezza, all'imposta il muro sporgeva nel vano
        if (za - zb < 1e-6) continue; q(B, za, zb, top(za), top(zb), H0, H0); q(BP[SIDE_DOORS.indexOf(d)], za, zb, 0, 0, top(za), top(zb)); }
      from = Math.min(from, b);
    }
    if (from > z1) q(B, from, z1, 0, 0, H0, H0);
  }
  const doorsAt = (side, z, z1) => SIDE_DOORS.filter((d) => d.side === side && d.z - d.w / 2 < z && d.z + d.w / 2 > z1);
  // MURI
  for (let z = Z_START; z > Z_END; z -= 3) {
    const z1 = Math.max(z - 3, Z_END);
    { const d = doorsAt(-1, z, z1); if (d.length) wallPanelDoor(-1, z, z1, d); else wallPanel(-1, z, z1, 0, H0); }
    { const d = doorsAt(1, z, z1); if (d.length) { wallPanelDoor(1, z, z1, d); continue; } }
    if (Math.abs(z - GLASS.z0) < 0.01) {
      // apertura sul muro destro: fascia bassa, architrave, spalle
      wallPanel(1, z, z1, 0, GLASS.y0);
      wallPanel(1, z, z1, GLASS.y1, H0);
    } else wallPanel(1, z, z1, 0, H0);
  }

  // VOLTA (archi lisci), uv continue con i muri
  const SEG = 28, R = W;
  for (let z = Z_START; z > Z_END; z -= 3) {
    const z1 = Math.max(z - 3, Z_END);
    const k = (zz, i) => gray((1 - .20 * Math.min(1, Math.min(i, SEG - i) / 6)) * tono(zz, 2 * i / SEG - 1) * (1 - .22 * Math.sin(Math.PI * i / SEG)));
    for (let i = 0; i < SEG; i++) {
      const a0 = Math.PI - (i / SEG) * Math.PI, a1 = Math.PI - ((i + 1) / SEG) * Math.PI;
      const p = (a) => [R * Math.cos(a), H0 + R * Math.sin(a)];
      const [x0, y0] = p(a0), [x1, y1] = p(a1);
      const s0 = (H0 + (i / SEG) * Math.PI * R) / bv, s1 = (H0 + ((i + 1) / SEG) * Math.PI * R) / bv;
      const n = (a) => [-Math.cos(a), -Math.sin(a), 0];
      const U = (zz) => -zz / bu;
      B.quad('brick',
        [[x0, y0, z], [x1, y1, z], [x1, y1, z1], [x0, y0, z1]],
        [[U(z), s0], [U(z), s1], [U(z1), s1], [U(z1), s0]],
        [k(z, i), k(z, i + 1), k(z1, i + 1), k(z1, i)],
        [n(a0), n(a1), n(a1), n(a0)]);
    }
  }

  // ARCHI: conci di pietra veri, nello stesso ingombro dei costoloni di prima (sporgenza 22 cm, spessore 50)
  const far = new Builder();   // meta' lontana in una mesh a parte: quando e' fuori vista non si disegna
  for (const zc of RIBS) stoneRib(zc > -23 ? B : far, zc, { R, D: .22, T: .5, H0 });

  // SPALLE dell'apertura (profondità del muro 0.3 m verso la stanza)
  const dep = GLASS.x - W;
  const sides = [[GLASS.z0, -1], [GLASS.z1, 1]];
  for (const [zz, nz] of sides)
    B.quad('brick', [[W, GLASS.y0, zz], [GLASS.x, GLASS.y0, zz], [GLASS.x, GLASS.y1, zz], [W, GLASS.y1, zz]],
      [[0, GLASS.y0 / bv], [dep / bu, GLASS.y0 / bv], [dep / bu, GLASS.y1 / bv], [0, GLASS.y1 / bv]],
      [gray(.5), gray(.5), gray(.5), gray(.5)], [0, 0, nz]);
  for (const [yy, ny] of [[GLASS.y0, 1], [GLASS.y1, -1]])
    B.quad('brick', [[W, yy, GLASS.z0], [GLASS.x, yy, GLASS.z0], [GLASS.x, yy, GLASS.z1], [W, yy, GLASS.z1]],
      [[0, 0], [dep / bu, 0], [dep / bu, 3 / bv], [0, 3 / bv]], [gray(.5), gray(.5), gray(.5), gray(.5)], [0, ny, 0]);
  // muro sopra l'apertura oltre il piedritto (H0..volta) è gestito dalla volta: l'arco chiude sopra.

  // pavimento della stanza buia oltre il portone (si vede solo con la torcia)
  {
    const c = gray(0.42), x = 1.0;
    B.quad('floorA', [[-x, 0, Z_END], [x, 0, Z_END], [x, -.015, Z_END - .36], [-x, -.015, Z_END - .36]],
      [[(W - x) / fu, -Z_END / fv], [(W + x) / fu, -Z_END / fv], [(W + x) / fu, (-Z_END + .36) / fv], [(W - x) / fu, (-Z_END + .36) / fv]], [c, c, c, c], [0, 1, 0]);
    B.quad('floorA', [[-x, -.015, Z_END - .36], [x, -.015, Z_END - .36], [x, -.015, Z_END - 6], [-x, -.015, Z_END - 6]],   // poco sotto quello della sala: non devono contendersi gli stessi pixel

      [[(W - x) / fu, (-Z_END + .36) / fv], [(W + x) / fu, (-Z_END + .36) / fv], [(W + x) / fu, (-Z_END + 6) / fv], [(W - x) / fu, (-Z_END + 6) / fv]], [c, c, c, c], [0, 1, 0]);
  }

  // Pareti di testa: strisce verticali che seguono la volta; in fondo c'è il vano del portone (vuoto nero dietro)
  const topAt = (x) => H0 + Math.sqrt(Math.max(0, R * R - x * x));
  const N = 28;
  for (const [zz, nz] of [[Z_END, 1], [Z_START, -1]]) {
    for (let i = 0; i < N; i++) {
      const x0 = -W + (2 * W * i) / N, x1 = -W + (2 * W * (i + 1)) / N;
      const inDoor = zz === Z_END && Math.abs((x0 + x1) / 2) < DOOR.w / 2;
      // il vano segue la curva ad arco del portone (sopra restano mattoni)
      const dt = (x) => (inDoor ? DOOR.h - 0.38 + 0.38 * Math.sqrt(Math.max(0, 1 - (x / (DOOR.w / 2)) ** 2)) : 0);
      const yb0 = dt(x0), yb1 = dt(x1), yb = Math.min(yb0, yb1);
      const t0 = Math.max(yb0, topAt(x0)), t1 = Math.max(yb1, topAt(x1));
      if (t0 - yb0 < 0.001 && t1 - yb1 < 0.001) continue;
      const k = 0.4 + 0.1 * (i % 3);
      B.quad('brick', [[x0, yb0, zz], [x1, yb1, zz], [x1, t1, zz], [x0, t0, zz]],
        [[x0 / bu + 0.3, yb0 / bv], [x1 / bu + 0.3, yb1 / bv], [x1 / bu + 0.3, t1 / bv], [x0 / bu + 0.3, t0 / bv]],
        [gray(k), gray(k), gray(k * 1.1), gray(k * 1.1)], [0, 0, nz]);
    }
  }
  // spalle del vano (profondità 0.35)
  for (const s2 of [-1, 1]) {
    const x = s2 * DOOR.w / 2;
    B.quad('brick', [[x, 0, Z_END], [x, 0, Z_END - 0.35], [x, DOOR.h, Z_END - 0.35], [x, DOOR.h, Z_END]],
      [[0, 0], [0.35 / bu, 0], [0.35 / bu, DOOR.h / bv], [0, DOOR.h / bv]], [gray(.2), gray(.2), gray(.2), gray(.2)], [-s2, 0, 0]);
  }

  const g = B.build(mats); g.add(...far.build(mats).children);
  g.userData.plugs = {};
  SIDE_DOORS.forEach((d, i) => { const pg = BP[i].build(mats); pg.visible = i !== 0; g.add(pg); g.userData.plugs[i] = pg; });   // tamponi dei varchi (indice come in SIDE_DOORS): il primo a destra e' aperto, gli altri sono chiusi finche' non compaiono
  return g;
}
