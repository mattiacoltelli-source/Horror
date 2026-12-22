// Pilastri rovinati veri, a strati: mattoni uno per uno, intonaco grezzo (2,5 cm) e mano di finitura, staccati a pezzi con bordi spessi; spigoli mangiati e detriti ai piedi.
// Geometria statica calcolata una volta, a fette (non blocca il fotogramma): due mesh per coppia di pilastri, cosi' quelle fuori vista non si disegnano. Nessuna luce o texture in piu'.
import * as THREE from 'three';
import { yieldPreparation } from '../render/scene.js';

const CORE = .412, COATS = [{ out: .437, bias: 0, tone: [.78, .72, .63] }, { out: .446, bias: -.115, tone: [1, 1, 1] }], CELL = .056, COURSE = .08;
// rettangoli (px su 2048x1024) di mattoni interi dentro assets/tex/brick_c.jpg: ogni mattone 3D ne usa uno
const RECTS = [[1, 718, 840], [2, 126, 240], [2, 380, 492], [2, 1524, 1636], [3, 1334, 1456], [4, 880, 996], [4, 1262, 1384], [6, 998, 1118], [6, 1254, 1362], [7, 1426, 1524], [8, 482, 594], [8, 1240, 1352], [8, 1492, 1610], [10, 226, 344], [10, 494, 608], [10, 1364, 1484], [12, 344, 464], [12, 1208, 1328], [12, 1752, 1864], [14, 382, 492], [14, 1034, 1142], [14, 1286, 1398]]
  .map(([r, a, b]) => [(a + 7) / 2048, (b - 7) / 2048, 1 - (r * 64 + 55) / 1024, 1 - (r * 64 + 12) / 1024]);
const NT = (() => { const t = new Float32Array(4096); let s = 1291; for (let i = 0; i < 4096; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; t[i] = s / 4294967296; } return t; })();
export const H = (x, y, z) => NT[(Math.imul(x, 73) + Math.imul(y, 179) + Math.imul(z, 283) + Math.imul(x ^ y, 31)) & 4095];
export function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let a = x - X, b = y - Y, c = z - Z; a *= a * (3 - 2 * a); b *= b * (3 - 2 * b); c *= c * (3 - 2 * c);
  const l = (p, q, t) => p + (q - p) * t;
  return l(l(l(H(X, Y, Z), H(X + 1, Y, Z), a), l(H(X, Y + 1, Z), H(X + 1, Y + 1, Z), a), b), l(l(H(X, Y, Z + 1), H(X + 1, Y, Z + 1), a), l(H(X, Y + 1, Z + 1), H(X + 1, Y + 1, Z + 1), a), b), c);
}
export const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export class Soup {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  tri(a, b, c, n, ua, ub, uc, ca, cb, cc) {   // verso corretto rispetto alla normale
    const x1 = b[0] - a[0], y1 = b[1] - a[1], z1 = b[2] - a[2], x2 = c[0] - a[0], y2 = c[1] - a[1], z2 = c[2] - a[2];
    if ((y1 * z2 - z1 * y2) * n[0] + (z1 * x2 - x1 * z2) * n[1] + (x1 * y2 - y1 * x2) * n[2] < 0) { [b, c] = [c, b]; [ub, uc] = [uc, ub]; [cb, cc] = [cc, cb]; }
    this.p.push(...a, ...b, ...c); this.n.push(...n, ...n, ...n); this.u.push(...ua, ...ub, ...uc); this.c.push(...ca, ...cb, ...cc);
  }
  quad(P, n, U, C) { this.tri(P[0], P[1], P[2], n, U[0], U[1], U[2], C[0], C[1], C[2]); this.tri(P[0], P[2], P[3], n, U[0], U[2], U[3], C[0], C[2], C[3]); }
  smooth(A, B, C, n) {   // vertici {p,n,u,c} con normali proprie; n decide solo il verso
    const a = A.p, b = B.p, c = C.p, x1 = b[0] - a[0], y1 = b[1] - a[1], z1 = b[2] - a[2], x2 = c[0] - a[0], y2 = c[1] - a[1], z2 = c[2] - a[2];
    if ((y1 * z2 - z1 * y2) * n[0] + (z1 * x2 - x1 * z2) * n[1] + (x1 * y2 - y1 * x2) * n[2] < 0) [B, C] = [C, B];
    for (const v of [A, B, C]) { this.p.push(...v.p); this.n.push(...v.n); this.u.push(...v.u); this.c.push(...v.c); }
  }
  mesh(material, name) {
    const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
    const m = new THREE.Mesh(g, material); m.name = name; return m;
  }
}
export const nrm = (a, b, c) => { const l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l]; };
export const faceN = (A, B, C, out) => { const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], n = nrm(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]); return n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? n.map((x) => -x) : n; };

// contorni chiusi (marching squares) di V>0 su una griglia gia' bordata di valori negativi
export function contours(V, nx, ny, at) {
  const next = new Map(), pt = new Map(), W = nx + 1, id = (i, j) => j * W + i;
  const edge = (i, j, k, l) => { const a = id(i, j), b = id(k, l), key = Math.min(a, b) * 2 + (j === l ? 0 : 1); if (!pt.has(key)) { const t = V[a] / (V[a] - V[b]); pt.set(key, at(i + (k - i) * t, j + (l - j) * t, key)); } return key; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = V[id(i, j)] > 0, b = V[id(i + 1, j)] > 0, c = V[id(i + 1, j + 1)] > 0, d = V[id(i, j + 1)] > 0, s = a | b << 1 | c << 2 | d << 3; if (!s || s === 15) continue;
    const S = () => edge(i, j, i + 1, j), E = () => edge(i + 1, j, i + 1, j + 1), N = () => edge(i, j + 1, i + 1, j + 1), O = () => edge(i, j, i, j + 1);
    const link = (p, q) => next.set(p, q);
    if (s === 1) link(S(), O()); else if (s === 2) link(E(), S()); else if (s === 3) link(E(), O()); else if (s === 4) link(N(), E()); else if (s === 5) { link(S(), O()); link(N(), E()); }
    else if (s === 6) link(N(), S()); else if (s === 7) link(N(), O()); else if (s === 8) link(O(), N()); else if (s === 9) link(S(), N()); else if (s === 10) { link(E(), S()); link(O(), N()); }
    else if (s === 11) link(E(), N()); else if (s === 12) link(O(), E()); else if (s === 13) link(S(), E()); else if (s === 14) link(O(), S());
  }
  const loops = [], seen = new Set();
  for (const k0 of next.keys()) { if (seen.has(k0)) continue; const L = []; let k = k0; while (k !== undefined && !seen.has(k)) { seen.add(k); L.push(pt.get(k)); k = next.get(k); } if (L.length > 2) loops.push(L); }
  return loops;
}
export const thin = (L, eps) => {   // toglie i punti quasi allineati (non quelli sugli spigoli, condivisi con lo smusso)
  const O = [L[0]]; for (let i = 1; i < L.length; i++) { const a = O[O.length - 1], p = L[i], b = L[(i + 1) % L.length], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1; if (p.side || p.flat || Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / l > eps || Math.hypot(p.x - a.x, p.y - a.y) > eps * 22) O.push(p); }
  return O.length > 2 ? O : L;
};
export const area = (L) => { let s = 0; for (let i = 0, j = L.length - 1; i < L.length; j = i++) s += L[j].x * L[i].y - L[i].x * L[j].y; return s / 2; };
export const inside = (p, L) => { let c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) if ((L[i].y > p.y) !== (L[j].y > p.y) && p.x < (L[j].x - L[i].x) * (p.y - L[i].y) / (L[j].y - L[i].y) + L[i].x) c = !c; return c; };

// esegue un calcolo a fette di circa 3 ms
export async function runSliced(work) { let t = performance.now(); while (!work.next().done) if (performance.now() - t > 3) { await yieldPreparation(); t = performance.now(); } }

// pillars: [[x, z], ...]; h: altezza; dark: come buildRoom; tile: misura della texture dell'intonaco. Ritorna subito il gruppo; userData.ready quando le mesh ci sono
export function createRuinedPillars({ mats, pillars, h, cx = 0, dark = 1, tile = [2.3, 2.3] }) {
  const group = new THREE.Group(), base = .45 * dark; group.name = 'pilastri-rovinati'; group.userData.triangles = 0;
  function* one([px, pz], pi, plaster, brick) {
    const wall = Math.sign(px - cx) || 1, sd = pi * 17.3 + 5, hash = (i, k = 0) => H(i, pi * 7 + 3, k + 11);
    // quanto intonaco resta in un punto della superficie (>0: c'e'). Cade prima dagli spigoli, dal piede e a chiazze larghe; bordo frastagliato
    const keep = (x, y, z) => {
      const d = Math.min(Math.abs(Math.abs(x) - .45), Math.abs(Math.abs(z) - .45)), corner = Math.exp(-((d / .13) ** 2)) * (Math.abs(x) > .3 && Math.abs(z) > .3 ? 1 : 0);
      return (noise(x * 2.1 + sd, y * 1.25 + sd, z * 2.1) - .5) * 1.15 + (noise(x * 5.3, y * 4.6 + sd, z * 5.3 + sd) - .5) * .55 + (noise(x * 17 + sd, y * 17, z * 17) - .5) * .2
        + .17 - corner * (.05 + .42 * noise(x * 2 + sd, y * 1.7, z * 2 + 9)) - .42 * Math.exp(-y / .28) - .1 * Math.exp(-(h - y) / .2);
    };
    const chip = (k, j, c) => .007 + .009 * c + .034 * Math.pow(hash(j * 3 + k * 101, 5), 3) + .012 * noise(j * .31 + k * 9, sd, 2);   // smusso irregolare dello spigolo, uguale per le due facce che si toccano
    const F = [[0, 1, 1, 0], [1, 0, 0, -1], [0, -1, -1, 0], [-1, 0, 0, 1]];                                                          // normale (x,z), destra (x,z)
    const nx = Math.round(.9 / CELL), ny = Math.round(h / CELL), W = nx + 3, tone = (y, k) => base * k * (.62 + .38 * sm(0, 1.1, y)) * (.86 + .14 * sm(h, h - .6, y));   // umido in basso, ombra al soffitto
    const shown = F.map(([fx]) => fx !== wall);
    const V = F.map(([fx, fz, rx, rz], f) => { if (!shown[f]) return null; const v = new Float32Array(W * (ny + 3)).fill(-1); for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const a = i / nx * .9 - .45, y = j / ny * h; v[(j + 1) * W + i + 1] = keep(fx * .45 + rx * a, y, fz * .45 + rz * a) || 1e-6; } return v; });
    for (let c = 0; c < COATS.length; c++) {
      const K = COATS[c];
      const under = c ? COATS[0].out - .003 : CORE - .012, uo = [hash(1) + c * .37, hash(2) + c * .21];
      const cross = (v, i, j) => { const a = v[(j + 1) * W + i], b = v[(j + 2) * W + i]; return a > 0 && b > 0 ? [0, 1] : a > 0 ? [0, a / (a - b)] : b > 0 ? [a / (a - b), 1] : null; };
      const vv = V.map((v) => v && v.map((q) => (q === -1 ? -1 : q + K.bias)));
      for (let f = 0; f < 4; f++) {
        yield; const [fx, fz, rx, rz] = F[f], v = vv[f]; if (!v) continue; const n = [fx, 0, fz];
        const pos = (a, y, o) => [px + fx * o + rx * a, y, pz + fz * o + rz * a], uv = (a, y) => [(a + f * .9) / tile[0] + uo[0], y / tile[1] + uo[1]];
        const L = contours(v, nx + 2, ny + 2, (gi, gj, key) => {
          const i = Math.min(nx, Math.max(0, gi - 1)), j = Math.min(ny, Math.max(0, gj - 1)), side = i === 0 ? -1 : i === nx ? 1 : 0, flat = gj < 1 || gj > ny + 1;
          let a = i / nx * 2 - 1, y = j / ny * h;
          if (side) { const j0 = Math.floor(j), t = j - j0, k = side < 0 ? f : (f + 1) % 4; a = side * (K.out - (chip(k, j0, c) * (1 - t) + chip(k, Math.min(ny, j0 + 1), c) * t)); }
          else { a = a * K.out + (hash(key, 1) - .5) * .022; if (!flat) y += (hash(key, 2) - .5) * .022; }
          const p = new THREE.Vector2(a, y); p.side = side; p.flat = flat; return p;
        });
        const outer = L.filter((l) => area(l) > .003).map((l) => thin(l, .009)), holes = L.filter((l) => area(l) < -.003).map((l) => thin(l, .009));
        for (const O of outer) {
          const hs = holes.filter((q) => inside(q[0], O)), all = [O, ...hs].flat(), col = (p) => { const g = tone(p.y, .9 + .2 * noise(p.x * 3 + sd, p.y * 2, f * 5)); return K.tone.map((t) => t * g); };
          for (const T of THREE.ShapeUtils.triangulateShape(O, hs)) { const [A, B, C] = T.map((q) => all[q]); plaster.tri(pos(A.x, A.y, K.out), pos(B.x, B.y, K.out), pos(C.x, C.y, K.out), n, uv(A.x, A.y), uv(B.x, B.y), uv(C.x, C.y), col(A), col(B), col(C)); }
          for (const loop of [O, ...hs]) for (let i = 0; i < loop.length; i++) {   // spessore del bordo rotto: frattura chiara in alto, ombra dove tocca lo strato sotto
            const A = loop[i], B = loop[(i + 1) % loop.length]; if ((A.flat && B.flat) || (A.side && A.side === B.side && shown[(f + (A.side < 0 ? 3 : 1)) % 4])) continue;
            const dx = B.x - A.x, dy = B.y - A.y, m = nrm(rx * dy, -dx, rz * dy), lit = (p, k) => { const g = tone(p.y, k); return [g * 1.02, g * .95, g * .85]; }, tl = (K.out - under) * 1.2, slope = .35 * (K.out - under), sx = dy / (Math.hypot(dx, dy) || 1) * slope, sy = -dx / (Math.hypot(dx, dy) || 1) * slope;
            const P = [pos(A.x, A.y, K.out), pos(B.x, B.y, K.out), pos(B.x + sx, B.y + sy, under), pos(A.x + sx, A.y + sy, under)];
            plaster.quad(P, faceN(P[0], P[1], P[2], m), [uv(A.x, A.y), uv(B.x, B.y), uv(B.x + tl, B.y + tl), uv(A.x + tl, A.y + tl)], [lit(A, 1.12), lit(B, 1.12), lit(B, .34), lit(A, .34)]);
          }
        }
        // smusso tra questa faccia e la successiva (a destra)
        const g = (f + 1) % 4; if (!vv[g]) continue; const [gx, gz, qx, qz] = F[g];
        for (let j = 0; j < ny; j++) {
          const s = cross(v, nx + 1, j); if (!s) continue;
          const at = (t) => { const e = chip(g, j, c) * (1 - t) + chip(g, j + 1, c) * t, y = (j + t) / ny * h; return [pos(K.out - e, y, K.out), [px + gx * K.out - qx * (K.out - e), y, pz + gz * K.out - qz * (K.out - e)], y, e]; };
          const [a, b, y0, e0] = at(s[0]), [d, q, y1, e1] = at(s[1]), k = (y, e) => { const w = tone(y, .95 + 9 * e); return [w, w * .96, w * .88]; };
          plaster.quad([a, b, q, d], faceN(a, b, q, [fx + gx, 0, fz + gz]), [uv(K.out, y0), uv(K.out + .02, y0), uv(K.out + .02, y1), uv(K.out, y1)], [k(y0, e0), k(y0, e0), k(y1, e1), k(y1, e1)]);
        }
      }
    }
    // malta dietro i mattoni: piano arretrato, solo tra una fila e l'altra si vede
    const mr = CORE - .024, mortar = (y) => { const g = tone(y, .42); return [g, g * .95, g * .87]; };
    F.forEach(([fx, fz, rx, rz], f) => { if (!shown[f]) return; const q = (a, y) => [px + fx * mr + rx * a, y, pz + fz * mr + rz * a], t = (a, y) => [a / 1.1 + f * .3 + hash(4), y / 1.1]; for (let j = 0; j < 4; j++) { const y0 = h * j / 4, y1 = h * (j + 1) / 4; plaster.quad([q(-mr, y0), q(mr, y0), q(mr, y1), q(-mr, y1)], [fx, 0, fz], [t(-mr, y0), t(mr, y0), t(mr, y1), t(-mr, y1)], [mortar(y0), mortar(y0), mortar(y1), mortar(y1)]); } });
    // mattoni: file sfalsate, solo dove l'intonaco e' caduto. Quelli d'angolo mostrano due facce e perdono lo spigolo
    const D = .1, gap = .011;
    for (let r = 0; r * COURSE < h - .02; r++) for (let f = 0; f < 4; f++) {
      if (!f && r % 4 === 3) yield; if (!shown[f]) continue; const [fx, fz, rx, rz] = F[f], own = (f + r) % 2 === 0, w = own ? CORE : CORE - D, cuts = own ? [-w, -w + .2, -w + .41, w - .41, w - .2, w] : [-w, -w + .1, -w + .205, 0, w - .205, w - .1, w].filter((_, i) => (r >> 1) % 2 ? i !== 1 && i !== 5 : i !== 2 && i !== 4);
      for (let b = 0; b < cuts.length - 1; b++) {
        const a0 = cuts[b] + (own && b === 0 ? 0 : gap / 2), a1 = cuts[b + 1] - (own && b === cuts.length - 2 ? 0 : gap / 2), y0 = r * COURSE + gap / 2, y1 = Math.min(h, (r + 1) * COURSE - gap / 2), ym = (y0 + y1) / 2, k = r * 40 + f * 8 + b;
        const K = [a0, (a0 + a1) / 2, a1].map((a) => keep(fx * .45 + rx * a * 1.09, ym, fz * .45 + rz * a * 1.09)); if (Math.min(...K) > .07) continue;
        const cl = own && b === 0, cr = own && b === cuts.length - 2, j = (q, s = .006) => (hash(k * 9 + q, 6) - .5) * s, out = CORE + j(1, .014) - (hash(k, 9) > .9 ? .008 : 0), broken = (q) => .004 + .05 * Math.pow(hash(k * 5 + q, 7), 4);
        const fl = [cl ? broken(0) : 0, cl ? broken(1) : 0], fr = [cr ? broken(2) : 0, cr ? broken(3) : 0];   // spigolo consumato (basso, alto)
        const P = (a, y, o) => [px + fx * o + rx * a, y, pz + fz * o + rz * a], R = RECTS[Math.floor(hash(k, 8) * RECTS.length) % RECTS.length], fu = hash(k, 10) > .5, U = (s, t) => [R[0] + (R[1] - R[0]) * (fu ? 1 - s : s), R[2] + (R[3] - R[2]) * t];
        const kk = tone(ym, .46 + .40 * hash(k, 3)), C = (q) => { const g = kk * (.34 + .66 * sm(.05, -.16, q)); return [g * .93, g, g * 1.02]; }, c0 = C(K[0]), c1 = C(K[2]), dk = c0.map((x) => x * .55), dl = c1.map((x) => x * .55), e = .006;
        const A = P(a0 + fl[0] + e, y0 + e + j(2), out), B = P(a1 - fr[0] - e, y0 + e + j(3), out), Q = P(a1 - fr[1] - e, y1 - e + j(4), out), E = P(a0 + fl[1] + e, y1 - e + j(5), out), back = CORE - .03;
        const S = [P(a0, y0, out - .008), P(a1, y0, out - .008), P(a1, y1, out - .008), P(a0, y1, out - .008)], Z = [P(a0, y0, back), P(a1, y0, back), P(a1, y1, back), P(a0, y1, back)];
        const f0 = [fx, 0, fz], left = [-rx, 0, -rz], right = [rx, 0, rz], up = [0, 1, 0], dn = [0, -1, 0], mix = (m, o) => nrm(m[0] + o[0], m[1] + o[1], m[2] + o[2]);
        if (cl) { S[0] = P(a0, y0, out - fl[0] - .004); S[3] = P(a0, y1, out - fl[1] - .004); } if (cr) { S[1] = P(a1, y0, out - fr[0] - .004); S[2] = P(a1, y1, out - fr[1] - .004); }
        brick.quad([A, B, Q, E], faceN(A, B, Q, f0), [U(0, 0), U(1, 0), U(1, 1), U(0, 1)], [c0, c1, c1, c0]);
        const low = ym < 1.8, near = ym < 2.7;   // si disegna solo cio' che l'occhio (1,62 m) puo' vedere: sopra niente facce superiori, in basso niente facce inferiori
        if (low) brick.quad([E, Q, S[2], S[3]], mix(f0, up), [U(0, 1), U(1, 1), U(1, .9), U(0, .9)], [c0, c1, c1, c0]); if (ym > 1) brick.quad([A, B, S[1], S[0]], mix(f0, dn), [U(0, 0), U(1, 0), U(1, .1), U(0, .1)], [c0, c1, dl, dk]);
        if (near || cl) brick.quad([A, E, S[3], S[0]], mix(f0, left), [U(0, 0), U(0, 1), U(.1, 1), U(.1, 0)], [c0, c0, c0, c0]); if (near || cr) brick.quad([B, Q, S[2], S[1]], mix(f0, right), [U(1, 0), U(1, 1), U(.9, 1), U(.9, 0)], [c1, c1, c1, c1]);
        if (low) brick.quad([S[3], S[2], Z[2], Z[3]], up, [U(0, .9), U(1, .9), U(1, .7), U(0, .7)], [c0, c1, dl, dk]);
        const end = (s0, s3, ai, nn, q) => { const b0 = P(ai, y0, CORE - D * 1.95), b3 = P(ai, y1, CORE - D * 1.95); brick.quad([s0, b0, b3, s3], nn, [U(0, 0), U(.95, 0), U(.95, 1), U(0, 1)], [q, q, q, q]); };
        if (cl) end(S[0], S[3], a0, left, c0); if (cr) end(S[1], S[2], a1, right, c1);
      }
    }
    // detriti ai piedi: scaglie d'intonaco e mezzi mattoni, solo dal lato visibile
    for (let i = 0; i < 15; i++) {
      const f = [0, 1, 2, 3].filter((q) => shown[q])[Math.floor(hash(i, 20) * 3)], [fx, fz, rx, rz] = F[f], a = (hash(i, 21) - .5) * 1.05, o = .47 + .17 * Math.pow(hash(i, 22), 1.6), isB = hash(i, 23) > .72, s = isB ? .05 + .03 * hash(i, 24) : .018 + .05 * Math.pow(hash(i, 24), 2), t = isB ? .055 : .012 + .012 * hash(i, 25), yaw = hash(i, 26) * 6.28, tilt = (hash(i, 27) - .5) * .5;
      const m = 5, top = [], bot = []; for (let q = 0; q < m; q++) { const an = yaw + q / m * 6.283, rr = s * (.65 + .6 * hash(i * 9 + q, 28)), X = Math.cos(an) * rr, Zz = Math.sin(an) * rr; const cxp = px + fx * o + rx * a, cz = pz + fz * o + rz * a; bot.push([cxp + X * 1.08, .002, cz + Zz * 1.08]); top.push([cxp + X, t + Math.max(0, X * tilt + s * .2), cz + Zz]); }
      const S = isB ? brick : plaster, R = RECTS[i % RECTS.length], w = (P) => isB ? [R[0] + (R[1] - R[0]) * (.5 + (P[0] - px - fx * o - rx * a) * 5), R[2] + (R[3] - R[2]) * (.5 + (P[2] - pz - fz * o - rz * a) * 6)] : [P[0] / tile[0] + i * .13, P[2] / tile[1] + P[1] * 2], g = base * (.55 + .45 * hash(i, 29)), ct = isB ? [g, g * .95, g * .92] : [g * 1.15, g * 1.08, g * .98], cb = ct.map((x) => x * .4);
      for (let q = 1; q < m - 1; q++) S.tri(top[0], top[q], top[q + 1], faceN(top[0], top[q], top[q + 1], [0, 1, 0]), w(top[0]), w(top[q]), w(top[q + 1]), ct, ct, ct);
      for (let q = 0; q < m; q++) { const k = (q + 1) % m, mid = [(top[q][0] + top[k][0]) / 2 - px - fx * o - rx * a, .001, (top[q][2] + top[k][2]) / 2 - pz - fz * o - rz * a]; S.quad([bot[q], bot[k], top[k], top[q]], faceN(bot[q], bot[k], top[k], mid), [w(bot[q]), w(bot[k]), w(top[k]), w(top[q])], [cb, cb, ct, ct]); }
    }
  }
  group.userData.ready = runSliced((function* () {
    const rows = new Map(); pillars.forEach((p, i) => (rows.get(p[1]) || rows.set(p[1], []).get(p[1])).push([p, i]));
    for (const row of rows.values()) {
      const plaster = new Soup(), brick = new Soup(); for (const [p, i] of row) { yield* one(p, i, plaster, brick); yield; }
      group.add(plaster.mesh(mats.plaster, 'pilastri-intonaco')); yield; group.add(brick.mesh(mats.brick, 'pilastri-mattoni')); yield;
      group.userData.triangles += (plaster.p.length + brick.p.length) / 9;
    }
  })());
  return group;
}
