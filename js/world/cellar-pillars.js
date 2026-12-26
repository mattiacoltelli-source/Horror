// Pilastri in pietra della cantina (plinto, fusto smussato, capitello) e arconi ribassati sul soffitto.
// Geometria statica: una mesh per fila, cosi' quelle fuori vista non si disegnano. Stesso ingombro dei vecchi pilastri.
import * as THREE from 'three';
import { Soup, faceN } from './ruined-pillars.js';

const SPRING = 3.72, RISE = .42, DEPTH = .5;   // imposta e freccia dell'arco, profondita' lungo il corridoio

// anelli dal basso: [quota, semilato, smusso]
const PROFILE = [[0, .47, .03], [.3, .47, .03], [.36, .43, .04], [.44, .39, .09], [3.3, .39, .09], [3.34, .43, .09], [3.42, .43, .09], [3.46, .39, .07], [3.56, .45, .05], [3.6, .47, .02], [SPRING, .47, .02]];
const ring = (x, z, y, a, c) => [[-a + c, a], [a - c, a], [a, a - c], [a, -a + c], [a - c, -a], [-a + c, -a], [-a, -a + c], [-a, a - c]].map(([u, v]) => [x + u, y, z + v]);

export function createCellarPillars({ material, pillars, h, cx = 0, dark = 1, tile }) {
  const group = new THREE.Group(); group.name = 'pilastri-cantina';
  const [tu, tv] = tile;
  const rows = new Map(); for (const [x, z] of pillars) (rows.get(z) || rows.set(z, []).get(z)).push(x);
  for (const [z, xs] of rows) {
    const S = new Soup();
    // umido in basso, ombra verso il soffitto
    const tone = (y, k = 1) => { const g = .6 * dark * k * (.66 + .34 * Math.min(1, y / 1.1)) * (1 - .3 * Math.max(0, (y - 2.6) / (h - 2.6))); return [g, g, g]; };
    const quad = (P, n, U, k) => S.quad(P, n, U, P.map((p) => tone(p[1], k)));
    for (const x of xs) {
      for (let i = 0; i < PROFILE.length - 1; i++) {
        const A = ring(x, z, ...PROFILE[i]), B = ring(x, z, ...PROFILE[i + 1]);
        let along = 0;
        for (let f = 0; f < 8; f++) {
          const g = (f + 1) % 8, len = Math.hypot(A[g][0] - A[f][0], A[g][2] - A[f][2]);
          const P = [A[f], A[g], B[g], B[f]], out = [(A[f][0] + A[g][0]) / 2 - x, 0, (A[f][2] + A[g][2]) / 2 - z];
          if (PROFILE[i][1] !== PROFILE[i + 1][1]) out[1] = PROFILE[i][1] > PROFILE[i + 1][1] ? .5 : -.5;
          const u0 = along / tu + x * .13 + z * .29, u1 = u0 + len / tu;
          quad(P, faceN(P[0], P[1], P[2], out), [[u0, P[0][1] / tv], [u1, P[1][1] / tv], [u1, P[2][1] / tv], [u0, P[3][1] / tv]]);
          along += len;
        }
      }
    }
    // arcone: intradosso curvo tra i due capitelli e due fronti piene fino al soffitto
    const half = Math.max(...xs.map((x) => Math.abs(x - cx))) - .47, edge = half + .94, N = 20, zf = z + DEPTH / 2, zb = z - DEPTH / 2;
    const arch = (x) => { const t = (x - cx) / half; return Math.abs(t) >= 1 ? SPRING : SPRING + RISE * Math.sqrt(1 - t * t); };
    const xsArc = [cx - edge, ...Array.from({ length: N + 1 }, (_, i) => cx - half * Math.cos(Math.PI * i / N)), cx + edge];
    for (let i = 0; i < xsArc.length - 1; i++) {
      const a = xsArc[i], b = xsArc[i + 1], ya = arch(a), yb = arch(b);
      for (const [zz, nz] of [[zf, 1], [zb, -1]]) quad([[a, ya, zz], [b, yb, zz], [b, h, zz], [a, h, zz]], [0, 0, nz], [[a / tu, ya / tv], [b / tu, yb / tv], [b / tu, h / tv], [a / tu, h / tv]], .9);
      const P = [[a, ya, zf], [b, yb, zf], [b, yb, zb], [a, ya, zb]];
      quad(P, faceN(P[0], P[1], P[2], [0, -1, 0]), [[a / tu, zf / tv], [b / tu, zf / tv], [b / tu, zb / tv], [a / tu, zb / tv]], 1.15);
    }
    group.add(S.mesh(material, 'pilastri-arco'));
  }
  return group;
}
