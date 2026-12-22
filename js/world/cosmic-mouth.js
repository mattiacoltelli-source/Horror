// LA BOCCA DEL PASSAGGIO VISTA DAL PIANETA: chi si gira indietro vede un costone di roccia con l'apertura ad arco (e non il retro del tunnel),
// e i muretti che escono dalla roccia rotti a corsi di mattoni. Tutto statico: una mesh di roccia col materiale del terreno e una di mattoni.
import * as THREE from 'three';

const hash = (a, b) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
const build = (pos, col, uv, nor) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals(); g.computeBoundingSphere(); return g; };

// Costone: anelli che partono dal profilo dell'arco e si allargano fino alla cresta. Deve restare piu' alto del tunnel (circa 3,2 m) su tutta la larghezza.
export function createCosmicCliff({ material, x, z, radius, spring, uvScale }) {
  const JN = 9, AN = 44, K = JN * 2 + AN, RN = 32, WIDE = 40, crest = (dz) => 4.3 + 2.3 * noise(dz * 0.21 + 3, 1.7) + 1.1 * noise(dz * 0.8 + 9, 4.1) + 0.05 * Math.abs(dz);
  const P = [];
  for (let k = 0; k <= K; k++) { let iz, iy, oz, oy;
    if (k <= JN) { iz = -radius; iy = spring * k / JN; oz = -WIDE; oy = -0.6 + (crest(oz) + 0.6) * k / JN; }
    else if (k >= K - JN) { const q = (K - k) / JN; iz = radius; iy = spring * q; oz = WIDE; oy = -0.6 + (crest(oz) + 0.6) * q; }
    else { const q = (k - JN) / AN, a = Math.PI * (1 - q), u = q * 2 - 1; iz = radius * Math.cos(a); iy = spring + radius * Math.sin(a); oz = Math.sign(u) * Math.pow(Math.abs(u), 2.1) * WIDE; oy = crest(oz); }
    for (let r = 0; r <= RN; r++) { const s = Math.pow(r / RN, k <= JN || k >= K - JN ? 2.6 : 1.9); let pz = iz + (oz - iz) * s, py = iy + (oy - iy) * s;
      if ((k === 0 || k === K) && r) py = Math.min(py, -0.45);
      const d = Math.hypot(pz - iz, py - iy), rock = smooth(0.46, 1.35, d);
      if (r && r < RN && rock > 0) { pz += (hash(k, r) - 0.5) * 0.24 * rock; if (k && k < K) py += (hash(r + 40, k) - 0.5) * 0.24 * rock; }
      const ledge = noise(pz * 0.35 + 20, py * 1.5), bulk = noise(pz * 0.5 + 7, py * 0.45 + 2), grain = noise(pz * 2.3, py * 2.6 + 5), crack = 1 - smooth(0.02, 0.15, Math.abs(noise(pz * 0.85 + 31, py * 0.55 + pz * 0.2) - 0.5));
      const px = x + 0.03 + rock * (0.5 + 1.15 * bulk + 0.7 * ledge + 0.62 * grain - 0.55 * crack) - 0.3 * Math.max(0, py - 1.6) * rock;
      P.push([px, py, pz, d, crack * rock]); } }
  const pos = [], col = [], uv = [], at = (k, r) => P[k * (RN + 1) + r];
  const tri = (a, b, c) => { const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), up = Math.abs(ny) > Math.max(Math.abs(nx), Math.abs(nz)), side = !up && Math.abs(nz) > Math.abs(nx);
    for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); uv.push(side || up ? p[0] / uvScale[0] : p[2] / uvScale[0], up ? p[2] / uvScale[1] : p[1] / uvScale[1]);
      const far = 1 - 0.72 * smooth(5, 26, Math.abs(p[2] - z)), foot = 0.55 + 0.45 * smooth(-0.1, 1.1, p[1]), rim = (0.05 + 0.95 * smooth(0.3, 1.5, p[3])) * (1 - 0.6 * (p[4] || 0)), top = 1 - 0.35 * smooth(2.8, 6, p[1]), v = 0.33 * far * foot * rim * top * (0.8 + 0.3 * noise(p[2] * 0.9 + 4, p[1] * 0.9)); col.push(v * 0.98, v, v * 1.05); } };
  for (const p of P) p[2] += z;
  for (let k = 0; k < K; k++) for (let r = 0; r < RN; r++) { const a = at(k, r), b = at(k + 1, r), c = at(k, r + 1), d = at(k + 1, r + 1); if (hash(k, r + 9) < 0.5) { tri(a, c, b); tri(b, c, d); } else { tri(a, d, b); tri(a, c, d); } }
  // striscia di terreno sotto il bordo del pavimento: chiude la fessura fra il gradino e la prima riga del terreno
  { const w = radius + 0.14, q = (px, dz) => [px, -0.02, z + dz, 9]; const s = [q(x - 0.9, -w), q(x + 0.01, -w), q(x - 0.9, w), q(x + 0.01, w)], n0 = col.length; tri(s[0], s[2], s[1]); tri(s[1], s[2], s[3]); for (let i = n0; i < col.length; i++) col[i] = 0.4; }
  const m = new THREE.Mesh(build(pos, col, uv), material); m.name = 'cosmo-costone'; return m;
}

// Muretti in rovina: celle larghe mezzo mattone e alte a corsi interi, su due file di spessore; restano solo le facce scoperte.
export function createRuinedWalls({ material, x0, x1, z, half, thick, height, brickUv }) {
  const [bu, bv] = brickUv, STEP = bu / 16, ROW = bv / 16, BASE = -0.3, N = Math.round((x1 - x0) / STEP), pos = [], nor = [], col = [], uv = [];
  const quad = (p, n, u, shade) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); nor.push(...n); uv.push(...u[i]); const v = shade * (0.6 + 0.4 * smooth(-0.1, 0.5, p[i][1])); col.push(v, v, v); } };
  const box = (cx, cy, cz, l, h, w, a, shade, sd) => { const c = Math.cos(a), s = Math.sin(a), R = (dx, dy, dz) => [cx + dx * c + dz * s, cy + dy, cz - dx * s + dz * c], u0 = hash(sd, 1), v0 = Math.floor(hash(sd, 2) * 8) / 8 + 0.0625;
    const face = (p, n, l0) => quad(p.map((q) => R(...q)), [n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c], [[u0, v0], [u0 + l0 / bu, v0], [u0 + l0 / bu, v0 + 0.055], [u0, v0 + 0.055]], shade), L = l / 2, H = h / 2, W = w / 2;
    face([[-L, H, W], [L, H, W], [L, H, -W], [-L, H, -W]], [0, 1, 0], l); face([[-L, -H, W], [L, -H, W], [L, H, W], [-L, H, W]], [0, 0, 1], l); face([[L, -H, -W], [-L, -H, -W], [-L, H, -W], [L, H, -W]], [0, 0, -1], l); face([[L, -H, W], [L, -H, -W], [L, H, -W], [L, H, W]], [1, 0, 0], w); face([[-L, -H, -W], [-L, -H, W], [-L, H, W], [-L, H, -W]], [-1, 0, 0], w); };
  for (const j of [-1, 1]) {
    const H = (i, leaf) => { if (i < 0) return height; if (i >= N) return BASE; const t = i / N, brick = Math.floor((i + leaf) / 2), env = 1 - 0.18 * smooth(0, 0.14, t) - 0.74 * smooth(0.14, 0.95, t), rag = ((noise(i * 0.07 + j * 17, 3) - 0.5) * 0.7 + (noise(i * 0.24 + j * 11, 8) - 0.5) * 0.5) * smooth(0, 0.12, t) + (hash(brick + j * 31, leaf + 5) - 0.5) * 0.17 * smooth(0, 0.05, t);
      return Math.max(-ROW, Math.min(height, Math.round(height * (env + rag * (0.45 + 0.55 * env)) / ROW - leaf * hash(brick, j + 8) * 2) * ROW)); };
    const zAt = (l) => z + j * (half + thick * l / 2);
    for (let i = 0; i < N; i++) for (let leaf = 0; leaf < 2; leaf++) { const h = H(i, leaf), xa = x0 + i * STEP, xb = xa + STEP, za = Math.min(zAt(leaf), zAt(leaf + 1)), zb = Math.max(zAt(leaf), zAt(leaf + 1)), tone = 0.7 + 0.14 * hash(i >> 1, leaf + j * 3);
      quad([[xa, h, zb], [xb, h, zb], [xb, h, za], [xa, h, za]], [0, 1, 0], [[xa / bu, 0.07], [xb / bu, 0.07], [xb / bu, 0.18], [xa / bu, 0.18]], tone * 1.1);
      const wallX = (zz, dir, lo) => { if (h > lo) { const p = [[xa, lo, zz], [xb, lo, zz], [xb, h, zz], [xa, h, zz]]; quad(dir > 0 ? p : [p[1], p[0], p[3], p[2]], [0, 0, dir], (dir > 0 ? p : [p[1], p[0], p[3], p[2]]).map((q) => [q[0] / bu, q[1] / bv]), tone); } };
      wallX(zAt(leaf), -j, leaf ? H(i, 0) : BASE); wallX(zAt(leaf + 1), j, leaf ? BASE : H(i, 1));
      for (const [xx, dir, lo] of [[xa, -1, H(i - 1, leaf)], [xb, 1, H(i + 1, leaf)]]) if (h > lo) { const p = dir > 0 ? [[xx, lo, zb], [xx, lo, za], [xx, h, za], [xx, h, zb]] : [[xx, lo, za], [xx, lo, zb], [xx, h, zb], [xx, h, za]]; quad(p, [dir, 0, 0], p.map((q) => [q[2] / bu, q[1] / bv]), tone * 0.62); } }
    // mattoni caduti ai piedi, solo all'esterno dei muretti
    for (let q = 0; q < 14; q++) { const r = (n) => hash(q * 7 + n, j + 21), bx = x0 + 1.2 + r(1) * (x1 - x0 - 1); box(bx, 0.015 + r(2) * 0.02, z + j * (half + thick + 0.12 + r(3) * 0.5), 0.23 * (0.6 + r(4) * 0.4), 0.065, 0.11, r(5) * 6.28, 0.6 + r(6) * 0.15, q); }
  }
  const m = new THREE.Mesh(build(pos, col, uv, nor), material); m.name = 'cosmo-muretti-rotti'; return m;
}
