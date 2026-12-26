// Muratura vera della torre: pietre una per una blocchi grandi e lisci a corsi regolari, fughe sottili (semplice come pavimento e soffitto), resti d'intonaco spesso solo sotto i dipinti,
// pilastri a blocchi con gli spigoli mangiati e arco a conci. Geometria statica calcolata una volta, a fette; una mesh per parete, cosi' quelle fuori vista non si disegnano.
import * as THREE from 'three';
import { limePlaster } from './lime-plaster.js';
import { Soup, runSliced, noise, sm, H, nrm, faceN, contours, thin, area, inside } from './ruined-pillars.js';

// facce di blocchi interi dentro assets/tex/stone_c.jpg (px su 1024): ogni pietra 3D ne usa una, girata a caso
const RECTS = [[8, 45, 270, 188], [289, 45, 543, 188], [563, 45, 977, 188], [8, 205, 389, 383], [408, 205, 655, 383], [115, 399, 557, 606], [580, 399, 1016, 606], [389, 623, 823, 737], [25, 754, 266, 909], [324, 754, 1008, 909]]
  .map(([a, b, c, d]) => [(a + 6) / 1024, (c - 6) / 1024, 1 - (d - 5) / 1024, 1 - (b + 5) / 1024]);

// una pietra: P = 8 punti del contorno (angolo, mezzo lato, ...) come [a, y, profondita' del bordo], faccia a profondita' d
// far: pietra lontana dall'occhio, 4 angoli e faccia piana (10 triangoli invece di 24)
function stone(S, F, P, d, key, shade, inset = .024, far = false) {
  if (far) P = [P[0], P[2], P[4], P[6]]; const n8 = P.length;
  const h = (k) => H(key, k * 13 + 1, k + 5), ca = P.reduce((s, p) => s + p[0], 0) / n8, cy = P.reduce((s, p) => s + p[1], 0) / n8;
  let a0 = 1e9, a1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of P) { a0 = Math.min(a0, p[0]); a1 = Math.max(a1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const R = RECTS[Math.floor(h(1) * RECTS.length) % RECTS.length], fu = h(2) > .5, fv = h(3) > .5, uv = (a, y) => { let s = (a - a0) / (a1 - a0), t = (y - y0) / (y1 - y0); if (fu) s = 1 - s; if (fv) t = 1 - t; return [R[0] + (R[1] - R[0]) * s, R[2] + (R[3] - R[2]) * t]; };
  const tint = 1 + .04 * (h(4) - .5), C = (k) => [shade * k * tint, shade * k, shade * k / tint], at = (a, y, z) => [F.o[0] + F.r[0] * a - F.n[0] * z, y, F.o[2] + F.r[2] * a - F.n[2] * z];
  const N = (a, y, t) => { const l = Math.hypot(a - ca, y - cy) || 1, x = (a - ca) / l * t, v = (y - cy) / l * t; return nrm(F.n[0] + F.r[0] * x, v, F.n[2] + F.r[2] * x); };
  const outer = P.map(([a, y, z]) => ({ p: at(a, y, z), n: N(a, y, 1.5), u: uv(a, y), c: C(z > .035 ? .58 : .85) }));
  const inner = P.map(([a, y], i) => { const l = Math.hypot(a - ca, y - cy) || 1, k = Math.min(.45, inset * (.7 + .8 * h(20 + i)) * (i % 2 || far ? 1 : 1.35) / l), x = a + (ca - a) * k, v = y + (cy - y) * k; return { p: at(x, v, d + .007 * (h(30 + i) - .5)), n: N(x, v, .34 + .3 * h(40 + i)), u: uv(x, v), c: C(.86 + .12 * h(50 + i)) }; });
  const mx = ca + (h(5) - .5) * (a1 - a0) * .3, my = cy + (h(6) - .5) * (y1 - y0) * .3, m = { p: at(mx, my, Math.max(.001, d - .004 - .012 * h(7))), n: N(mx + .001, my, .1), u: uv(mx, my), c: C(1.04) };
  const T = (A, B, Q) => S.smooth(A, B, Q, F.n);
  if (far) { T(inner[0], inner[1], inner[2]); T(inner[0], inner[2], inner[3]); }
  for (let i = 0; i < n8; i++) { const j = (i + 1) % n8; if (!far) T(m, inner[i], inner[j]); T(inner[i], outer[i], outer[j]); T(inner[i], outer[j], inner[j]); }
}
const ring = (a0, a1, y0, y1, z, key) => {   // contorno di una pietra da muro: angoli smussati e lati storti
  const h = (k) => H(key, k * 7 + 2, k + 9), w = a1 - a0, v = y1 - y0, c = Math.min(w, v), k = (i) => c * (.012 + .085 * h(i)), j = (i, s) => (h(i) - .5) * s, am = (a0 + a1) / 2, ym = (y0 + y1) / 2;
  return [[a0 + k(1), y0 + k(2) * .6, z], [am + j(9, w * .4), y0 + j(10, .016), z], [a1 - k(3), y0 + k(4) * .6, z], [a1 + j(11, .016), ym + j(12, v * .3), z], [a1 - k(5), y1 - k(6) * .6, z], [am + j(13, w * .4), y1 + j(14, .016), z], [a0 + k(7), y1 - k(8) * .6, z], [a0 + j(15, .016), ym + j(16, v * .3), z]];
};

// walls: [{ name, o:[x,0,z] (angolo a=0), r:[..] (verso di a), n:[..] (verso la stanza), len, holes:[[a0,a1,yTop]], plaster:[[a,y,w,h]], lime: chiarezza della calce al posto dell'intonaco annerito (muro lungo x), text:[a,y,w,h]: qui sotto la finitura chiara resiste }]
export function createStoneWalls({ mats, walls, pillars = [], h, dark = 1, tile = [2.3, 2.3], coarse = false, seed = 3, farY = 3.3 }) {
  const group = new THREE.Group(), K = coarse ? 1.35 : 1; group.name = 'muratura-torre'; group.userData.triangles = 0;
  const course = [0]; for (let i = 0; course[i] < h - .01; i++) { let y = course[i] + (.42 + .18 * H(i, seed, 1)) * K; if (h - y < .2) y = h; course.push(y); }
  const tone = (y) => .8 * dark * (.52 + .48 * y / h) * (.7 + .3 * sm(0, .7, y));
  function* wall(F, wi) {
    const S = new Soup(), Q = new Soup(), sd = seed * 7 + wi * 31.7;
    const keep = (a, y) => { let m = 0; for (const [pa, py, w, v] of F.plaster || []) m = Math.max(m, 1 - sm(-.1, .55, Math.max(Math.abs(a - pa) - w / 2, Math.abs(y - py) - v / 2))); return (noise(a * .75 + sd, y * .6 + sd, 3.5) - .5) * 1.25 + (noise(a * 2.7 + sd, y * 2.7, 9.5) - .5) * .5 + (noise(a * 9 + sd, y * 9, 1.5) - .5) * .2 - .62 + m * .92 - .3 * Math.exp(-y / .4); };
    const hole = (a, y) => (F.holes || []).some(([p, q, t]) => a > p - .02 && a < q + .02 && y < t + .02);
    for (let r = 0; r < course.length - 1; r++) {
      yield;
      let a = -.05 - .4 * H(r, wi, 40), y0 = course[r], y1 = course[r + 1], n = 0;
      while (a < F.len + .05) {
        const key = r * 97 + wi * 1013 + n * 7 + seed, len = (.72 + .58 * H(key, 2, 2)) * K; let p = Math.max(-.05, a), q = a + len; if (F.len + .05 - q < .25) q = F.len + .05; a = q; n++;
        let b0 = y0; let parts = [[p, q]]; for (const [ha, hb, t] of F.holes || []) if (y0 < t) { if (y1 - t > .13 && p > ha - .05 && q < hb + .05) b0 = t; else parts = parts.flatMap(([u, v]) => v <= ha || u >= hb ? [[u, v]] : [[u, ha], [hb, v]].filter(([x, z]) => z - x > .12)); }
        for (const [u, v] of parts) {
          const cells = (y1 - b0 > .5 && v - u < .85 * K && H(key, 5, 5) > .8) ? [[b0, b0 + (y1 - b0) * (.4 + .2 * H(key, 6, 6))], null] : [[b0, y1]]; if (cells[1] === null) cells[1] = [cells[0][1], y1];
          cells.forEach(([c0, c1], ci) => {
            if ([[u, c0], [v, c0], [u, c1], [v, c1], [(u + v) / 2, (c0 + c1) / 2], [(u + v) / 2, c1], [(u + v) / 2, c0]].every(([x, y]) => keep(x, y) > .06 && !hole(x, y))) return;   // tutta sotto l'intonaco
            const k2 = key + ci * 5001, ym = (c0 + c1) / 2, g = .003 + .004 * H(k2, 7, 7), d = .008 + .020 * H(k2, 9, 9), am = (u + v) / 2, sh = F.lime ? 1 + .75 * sm(-.42, .02, keep(am, ym)) * (.55 + .9 * H(k2, 12, 12)) : .55 + .45 * sm(.10, -.16, keep(am, ym));   // attorno alla calce le pietre restano imbiancate, non annerite
            stone(S, F, ring(u + g, v - g, c0 + g, c1 - g, .072, k2), d, k2, tone(ym) * (.83 + .32 * H(k2, 10, 10)) * sh, .017, c0 > farY);
          });
        }
      }
    }
    // intonaco rimasto: lastre a filo del muro, bordo rotto spesso 4 cm
    const cell = .1, nx = Math.round(F.len / cell), ny = Math.round(h / cell), W = nx + 3, V = new Float32Array(W * (ny + 3)).fill(-1);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const a = i / nx * F.len, y = j / ny * h; V[(j + 1) * W + i + 1] = hole(a, y) ? -.4 : keep(a, y) || 1e-6; }
    const hs = (k, s) => H(k, wi + 3, s), at = (a, y, z) => [F.o[0] + F.r[0] * a - F.n[0] * z, y, F.o[2] + F.r[2] * a - F.n[2] * z], uv = (a, y) => [a / tile[0] + wi * .37, y / tile[1]];
    yield; const L = contours(V, nx + 2, ny + 2, (gi, gj, key) => { const i = Math.min(nx, Math.max(0, gi - 1)), j = Math.min(ny, Math.max(0, gj - 1)), flat = gj < 1 || gj > ny + 1 || gi < 1 || gi > nx + 1; const p = new THREE.Vector2(i / nx * F.len + (flat ? 0 : (hs(key, 1) - .5) * .06), j / ny * h + (flat ? 0 : (hs(key, 2) - .5) * .06)); p.flat = flat; return p; });
    const outs = L.filter((l) => area(l) > .02).map((l) => thin(l, .018)), inn = L.filter((l) => area(l) < -.02).map((l) => thin(l, .018)), col = (p, k) => { const g = F.lime ? F.lime * k : tone(p.y) * .62 * k; return [g, g * .95, g * .88]; };
    for (const O of outs) {
      const hh = inn.filter((q) => inside(q[0], O)), all = [O, ...hh].flat();
      for (const t of THREE.ShapeUtils.triangulateShape(O, hh)) { const [A, B, C] = t.map((q) => all[q]); Q.tri(at(A.x, A.y, .001), at(B.x, B.y, .001), at(C.x, C.y, .001), F.n, uv(A.x, A.y), uv(B.x, B.y), uv(C.x, C.y), col(A, 1), col(B, 1), col(C, 1)); }
      for (const loop of [O, ...hh]) for (let i = 0; i < loop.length; i++) { const A = loop[i], B = loop[(i + 1) % loop.length]; if (A.flat && B.flat) continue; const dx = B.x - A.x, dy = B.y - A.y, l = Math.hypot(dx, dy) || 1, sx = dy / l * .012, sy = -dx / l * .012, M = nrm(F.r[0] * dy, -dx, F.r[2] * dy), P = [at(A.x, A.y, .001), at(B.x, B.y, .001), at(B.x + sx, B.y + sy, .045), at(A.x + sx, A.y + sy, .045)];
        Q.quad(P, faceN(P[0], P[1], P[2], M), [uv(A.x, A.y), uv(B.x, B.y), uv(B.x + .05, B.y + .05), uv(A.x + .05, A.y + .05)], [col(A, 1.35), col(B, 1.35), col(B, .4), col(A, .4)]); }
    }
    yield; group.add(S.mesh(mats.tstone, 'pietre-' + F.name)); yield; if (Q.p.length) group.add(Q.mesh(F.lime ? limePlaster(mats.plaster, [F.o[0], 0, F.len, h], (x, y) => { const a = x - F.o[0], v = keep(a, y), [ta, ty, tw, th] = F.text; return v + .26 * sm(.0, .1, v) * (1 - sm(0, .45, Math.max(Math.abs(a - ta) - tw / 2, Math.abs(y - ty) - th / 2))); }) : mats.tplaster, 'intonaco-' + F.name)); group.userData.triangles += (S.p.length + Q.p.length) / 9;
  }
  function* columns() {   // blocchi squadrati: i corsi girano attorno al pilastro e gli spigoli combaciano, scheggiati
    const r = .45;
    for (let pi = 0; pi < pillars.length; pi++) {
      yield; const [px, pz] = pillars[pi], S = new Soup();
      const ys = [0]; for (let i = 0; ys[i] < h - .01; i++) { let y = ys[i] + .34 + .16 * H(i, pi, 60); if (h - y < .25) y = h; ys.push(y); }
      [[0, 1, 1, 0], [1, 0, 0, -1], [0, -1, -1, 0], [-1, 0, 0, 1]].forEach(([fx, fz, rx, rz], f) => {
        if (fx === Math.sign(px)) return; const F = { o: [px + fx * r, 0, pz + fz * r], r: [rx, 0, rz], n: [fx, 0, fz] };
        for (let c = 0; c < ys.length - 1; c++) {
          const y0 = ys[c] + .006, y1 = ys[c + 1] - .006, ym = (y0 + y1) / 2, e = (k) => .010 + .055 * Math.pow(H(c * 5 + (k & 3), pi + 11, 61), 3), eL = e(f), eR = e(f + 1), cut = (f + c) % 2 ? [] : [(H(c, pi * 5 + f, 62) - .5) * .4], xs = [-r, ...cut, r];
          for (let s = 0; s < xs.length - 1; s++) {
            const L = s === 0, R = s === xs.length - 2, key = 7001 + pi * 911 + c * 37 + f * 5 + s, a0 = L ? -r : xs[s] + .006, a1 = R ? r : xs[s + 1] - .006, A = (left, m) => left ? (L ? [-r + eL + (m ? 0 : .022), eL + (m ? 0 : .022)] : [a0, .05]) : (R ? [r - eR - (m ? 0 : .022), eR + (m ? 0 : .022)] : [a1, .05]), am = (a0 + a1) / 2;
            const [p0, z0] = A(true, false), [pm, zm] = A(true, true), [q0, w0] = A(false, false), [qm, wm] = A(false, true);
            stone(S, F, [[p0, y0, z0], [am, y0, .05], [q0, y0, w0], [qm, ym, wm], [q0, y1, w0], [am, y1, .05], [p0, y1, z0], [pm, ym, zm]], .002 + .004 * H(key, 1, 63), key, tone(ym) * .62 * (.9 + .2 * H(key, 2, 64)), .03, ys[c] > 3.3);
          }
        }
        const b = r - .055, q = (a, y) => [px + fx * b + rx * a, y, pz + fz * b + rz * a], k = [.05, .05, .05]; S.quad([q(-b, 0), q(b, 0), q(b, h), q(-b, h)], F.n, [[.6, .5], [.7, .5], [.7, .56], [.6, .56]], [k, k, k, k]);
      });
      group.add(S.mesh(mats.tstone, 'pietre-pilastro')); group.userData.triangles += S.p.length / 9;
    }
  }
  group.userData.ready = runSliced((function* () { for (let i = 0; i < walls.length; i++) yield* wall(walls[i], i); yield* columns(); })());
  return group;
}

// Arco a conci attorno a un varco: riquadro largo 2*W e alto top, luce di raggio R con imposta a y=spring. F: piano frontale (a=0 al centro); deep: sporgenza dal muro
export function createStoneArch({ material, F, R = 1, W = 1.3, spring = 2.1, top = 3.3, deep = .3, shade = .3 }) {
  const S = new Soup(), at = (a, y, z) => [F.o[0] + F.r[0] * a - F.n[0] * z, y, F.o[2] + F.r[2] * a - F.n[2] * z]; let key = 9001;
  const block = (I0, I1, O0, O1, Om, Im) => {   // I: lato interno (verso il varco), O: lato esterno
    key += 11; const e = .010 + .035 * Math.pow(H(key, 3, 70), 3), ca = (I0[0] + I1[0] + O0[0] + O1[0]) / 4, cy = (I0[1] + I1[1] + O0[1] + O1[1]) / 4, g = shade * (.7 + .55 * H(key, 4, 71)), pull = (p, k) => { const l = Math.hypot(p[0] - ca, p[1] - cy) || 1; return [p[0] + (ca - p[0]) / l * k, p[1] + (cy - p[1]) / l * k]; };
    const a = pull(I0, .008), b = pull(I1, .008), c = pull(O1, .008), d = pull(O0, .008), mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    stone(S, F, [[...a, e + .02], [...Im, e], [...b, e + .02], [...mid(b, c), .05], [...c, e + .02], [...Om, e], [...d, e + .02], [...mid(d, a), .05]], .003, key, g, .03);
    const R0 = RECTS[key % RECTS.length], q = (p, u, z0) => { const P = [at(p[0], p[1], z0), at(u[0], u[1], z0), at(u[0], u[1], deep), at(p[0], p[1], deep)], ox = p[0] + u[0] - 2 * ca, oy = p[1] + u[1] - 2 * cy; S.quad(P, faceN(P[0], P[1], P[2], [F.r[0] * ox, oy, F.r[2] * ox]), [[R0[0], R0[2]], [R0[1], R0[2]], [R0[1], R0[3]], [R0[0], R0[3]]], [g * .8, g * .8, g * .45, g * .45].map((k) => [k, k * .97, k * .93])); };
    q(a, Im, e); q(Im, b, e); q(d, Om, e); q(Om, c, e);
  };
  for (const s of [-1, 1]) { const n = 6; for (let i = 0; i < n; i++) { const y0 = i / n * spring, y1 = (i + 1) / n * spring; block([s * R, y0], [s * R, y1], [s * W, y0], [s * W, y1], [s * W, (y0 + y1) / 2], [s * R, (y0 + y1) / 2]); } }
  const edge = (t) => { const c = Math.cos(t), v = Math.sin(t), k = Math.min(W / Math.max(1e-6, Math.abs(c)), (top - spring) / Math.max(1e-6, v)); return [c * k, spring + v * k]; }, n = 9, corner = Math.atan2(top - spring, W);
  for (let i = 0; i < n; i++) { const t0 = i / n * Math.PI, t1 = (i + 1) / n * Math.PI, tm = (t0 + t1) / 2, I = (t) => [Math.cos(t) * R, spring + Math.sin(t) * R], c = [corner, Math.PI - corner].find((t) => t > t0 && t < t1); block(I(t0), I(t1), edge(t0), edge(t1), edge(c ?? tm), I(tm)); }
  const m = S.mesh(material, 'arco-a-conci'); m.userData.triangles = S.p.length / 9; return m;
}
