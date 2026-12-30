// Intonaco caduto nel primo tunnel: il muro e' tagliato davvero lungo il contorno della foto (tunnel-break-data.js) e dietro c'e' la pietra, incassata fino a 9 cm, con il bordo spesso
// dell'intonaco e le fessure che partono dagli angoli. Tutto pronto prima di cominciare; una mesh per rottura, quelle fuori vista non si disegnano. Nessuna luce in piu'.
import * as THREE from 'three';
import { BREAK } from './tunnel-break-data.js';
import { rock } from './wall-hands.js';
import { DISTRICT } from './district-door.js';
import { Soup, H, faceN } from './ruined-pillars.js';

const { center: [CX, CY], box: [X0, Y0, SIDE], radii } = BREAK, A = radii.length, DEPTH = Uint8Array.from(atob(BREAK.depth), (c) => c.charCodeAt(0)), PX = 1.55 / 1024, FACETS = 28;
const lerp = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const cm = (px, py) => { const x = Math.min(62.99, Math.max(0, (px - X0) / SIDE * 64 - .5)), y = Math.min(62.99, Math.max(0, (py - Y0) / SIDE * 64 - .5)), i = x | 0, j = y | 0, a = x - i, b = y - j, d = (p, q) => DEPTH[q * 64 + p] / 255 * .07; return lerp(lerp(d(i, j), d(i + 1, j), a), lerp(d(i, j + 1), d(i + 1, j + 1), a), b); };

// z: posizione lungo il tunnel; s: metri lungo la parete dal pavimento di sinistra (0..2,1 muro, poi volta, poi muro destro); k: grandezza; flip: specchiata; cracks: angoli (giri) da cui parte una fessura
const BREAKS = [
  { z: -3.75, s: 3.45, k: .95, cracks: [.04, .47, .72] },              // volta, davanti a chi entra
  { z: -6.62, s: 7.62, k: .84, flip: true, cracks: [.30, .55] },       // destra, dopo la porta
  { z: -12.72, s: .90, k: .92, cracks: [.24, .52, .80] },              // sinistra, tra la scritta e le mani
  { z: -11.6, s: 5.55, k: 1.15, flip: true, cracks: [.02, .33, .60] }, // volta
  { z: -27.6, s: 3.75, k: 1.2, cracks: [.02, .40, .75] },              // volta
  { z: -35.2, s: .92, k: 1.0, flip: true, cracks: [.08, .45] },        // sinistra
  { z: -33.1, s: 7.6, k: .92, cracks: [.22, .50] },                    // destra
  { z: -40.4, s: 7.55, k: .84, flip: true, cracks: [.28, .62] },       // destra
  { z: -42.3, s: 4.9, k: 1.1, cracks: [.12, .56, .82] },               // volta
];

// il muro e' fatto di pannelli (3 m lungo il tunnel, una faccia di volta o tutto il piedritto): quelli toccati da un buco si rifanno con il buco dentro, gli stessi vertici sul bordo e le stesse uv e tinte.
// polys: contorni chiusi [a, s]; nodes: quote s dove la parete cambia faccia
function cutWall(mesh, unroll, at, polys, nodes) {
  const g = mesh.geometry, names = Object.keys(g.attributes), P = g.attributes.position, n = P.count / 3, v = new THREE.Vector3(), key = (a, s) => Math.round(a * 1e3) + ',' + Math.round(s * 1e3), gone = new Uint8Array(n), add = names.map(() => []);
  const tris = Array.from({ length: n }, (_, t) => { let a = 0, s = 0, d = 0; const c = [0, 1, 2].map((k) => { unroll(v.fromBufferAttribute(P, t * 3 + k)); a += v.x / 3; s += v.y / 3; d = Math.max(d, Math.abs(v.z)); return key(v.x, v.y); }); return { a, s, d, c }; });
  for (const poly of polys) {
    const A = poly.map((p) => p[0]), Q = poly.map((p) => p[1]), a0 = Math.floor((Math.min(...A) + 3) / 3) * 3 - 3, a1 = Math.ceil((Math.max(...A) + 3) / 3) * 3 - 3, lines = []; for (let a = a0; a < a1 + .1; a += 3) lines.push(a);
    const i0 = nodes.findLastIndex((s) => s < Math.min(...Q)), i1 = nodes.findIndex((s) => s > Math.max(...Q)), rows = nodes.slice(i0, i1 + 1), s0 = rows[0], s1 = rows.at(-1), corner = new Map();
    tris.forEach((o, t) => { if (o.d > .004 || o.a < a0 || o.a > a1 || o.s < s0 || o.s > s1) return; gone[t] = 1; o.c.forEach((k, q) => corner.set(k, t * 3 + q)); });
    const value = (a, s, i) => { const x = Math.min(lines.length - 2, Math.max(0, Math.floor((a - a0) / 3 + 1e-6))), y = i, u = (a - lines[x]) / 3, w = (s - rows[y]) / (rows[y + 1] - rows[y]), C = [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]].map(([p, q]) => corner.get(key(lines[p], rows[q]))), W = [(1 - u) * (1 - w), u * (1 - w), (1 - u) * w, u * w]; return names.map((nm) => { if (nm === 'position') return at([a, s, 0]); const b = g.attributes[nm]; return Array.from({ length: b.itemSize }, (_, k) => C.reduce((m, c, q) => m + W[q] * b.getComponent(c, k), 0)); }); };
    const rim = [...lines.map((a) => [a, s0]), ...rows.slice(1, -1).map((s) => [a1, s]), ...[...lines].reverse().map((a) => [a, s1]), ...rows.slice(1, -1).reverse().map((s) => [a0, s])].map((p) => new THREE.Vector2(...p)), hole = poly.map((p) => new THREE.Vector2(...p)), all = [...rim, ...hole];
    for (const T of THREE.ShapeUtils.triangulateShape(rim, [hole])) for (let i = 0; i < rows.length - 1; i++) {   // ogni triangolo si divide sulle pieghe della volta
      let p = T.map((k) => [all[k].x, all[k].y]); for (const [lim, sg] of [[rows[i], 1], [rows[i + 1], -1]]) { const o = []; p.forEach((c, k) => { const d = p[(k + 1) % p.length], x = (c[1] - lim) * sg, y = (d[1] - lim) * sg; if (x >= -1e-9) o.push(c); if ((x > 1e-9 && y < -1e-9) || (x < -1e-9 && y > 1e-9)) { const q = c[1] < d[1] ? [c, d] : [d, c], m = (lim - q[0][1]) / (q[1][1] - q[0][1]); o.push([lerp(q[0][0], q[1][0], m), lim]); } }); p = o; if (p.length < 3) break; }
      if (p.length < 3) continue; const V = p.map(([a, s]) => value(a, s, i)), pi = names.indexOf('position'), ni = names.indexOf('normal');
      for (let k = 1; k < V.length - 1; k++) { let t = [V[0], V[k], V[k + 1]]; const [x, y, z] = t.map((q) => q[pi]), e = [0, 1, 2].map((q) => y[q] - x[q]), f = [0, 1, 2].map((q) => z[q] - x[q]), c = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], N = t[0][ni]; if (Math.hypot(...c) < 1e-9) continue; if (c[0] * N[0] + c[1] * N[1] + c[2] * N[2] < 0) t = [t[0], t[2], t[1]]; for (const q of t) q.forEach((x, m) => add[m].push(...x)); }
    }
  }
  const keep = []; for (let t = 0; t < n; t++) if (!gone[t]) keep.push(t); const out = new THREE.BufferGeometry();
  names.forEach((k, m) => { const b = g.attributes[k], z = b.itemSize * 3, q = new Float32Array(keep.length * z + add[m].length); keep.forEach((t, i) => q.set(b.array.subarray(t * z, t * z + z), i * z)); q.set(add[m], keep.length * z); out.setAttribute(k, new THREE.BufferAttribute(q, b.itemSize)); });
  mesh.geometry = out; out.computeBoundingSphere(); g.dispose();
}

export function breakTunnel({ group, material, wallMaterial, W, H0, low = false }) {
  const mesh = group.children.find((o) => o.isMesh && o.material === wallMaterial), arc = Math.PI * W, L = 2 * H0 + arc, V = THREE.Vector3;
  // parete srotolata: a = -z, s = metri lungo la parete, d = profondita' nel muro (la volta e' a facce piane, come la mesh)
  const node = (i) => { const t = Math.PI - i / FACETS * Math.PI; return [W * Math.cos(t), H0 + W * Math.sin(t)]; };
  const at = ([a, s, d]) => { if (s <= H0) return [-W - d, s, -a]; if (s >= H0 + arc) return [W + d, L - s, -a]; const q = (s - H0) / arc * FACETS, i = Math.min(FACETS - 1, q | 0), [x0, y0] = node(i), [x1, y1] = node(i + 1), l = Math.hypot(x1 - x0, y1 - y0); return [lerp(x0, x1, q - i) - (y1 - y0) / l * d, lerp(y0, y1, q - i) + (x1 - x0) / l * d, -a]; };
  const unroll = (v) => { const { x, y, z } = v; if (y <= H0 + 1e-5) return x < 0 ? v.set(-z, y, x + W) : v.set(-z, L - y, W - x); const r = Math.hypot(x, y - H0); return v.set(-z, H0 + (Math.PI - Math.atan2(y - H0, x)) / Math.PI * arc, W - r); };
  const inward = (s) => { const p = at([0, s, 0]), q = at([0, s, .01]); return [(p[0] - q[0]) * 100, (p[1] - q[1]) * 100, 0]; };
  const cuts = [], soups = [], nodes = [0, ...Array.from({ length: FACETS + 1 }, (_, i) => H0 + arc * i / FACETS), L], step = low ? 2 : 1, N = A / step, RINGS = low ? [1, .97, .90, .78, .62, .42, .2] : [1, .985, .94, .86, .75, .62, .48, .33, .17];
  for (const [bi, b] of BREAKS.entries()) {
    if (DISTRICT.on && b.z === -6.62) continue;   // li' c'e' il secondo arco
    const c = [-b.z, b.s], up = b.s < H0 ? 1 : b.s > H0 + arc ? -1 : 0, h = (i, j) => H(bi * 31 + 7, i, j), S = new Soup(), tone = up ? .92 : .78;
    // foto -> parete: a destra si guarda dall'altra parte, quindi si specchia da se'; il contorno cambia un po' ogni volta
    const mx = (b.flip ? -1 : 1), my = up || 1, ph = h(1, 1) * 6.28, wob = (t) => 1 + .13 * Math.sin(2 * t + ph) + .08 * Math.sin(3 * t + ph * 1.7);
    const vert = (i, f) => { const t = i * step / A * Math.PI * 2, r = radii[i * step] * f, x = Math.cos(t) * r, y = Math.sin(t) * r, w = PX * b.k * wob(t), px = CX + x, py = CY - y, d = f === 1 ? 0 : cm(px, py) * 1.65; return { a: c[0] + mx * x * w, s: c[1] + my * y * w, d, x, y, f, u: [(px - X0) / SIDE, 1 - (py - Y0) / SIDE] }; };
    const rings = RINGS.map((f) => Array.from({ length: N }, (_, i) => vert(i, f))), mid = vert(0, .0001), out = inward(b.s);
    const shade = (v) => { const deep = sm(0, .08, v.d), roof = up ? sm(.62, 1, v.f) * Math.max(0, v.y / (Math.hypot(v.x, v.y) + 1e-6)) : 0; const g = tone * (1 - .46 * deep) * (1 - .72 * roof * sm(.004, .03, v.d)); return [g, g, g]; };   // la luce viene dall'alto: il bordo alto fa ombra sulla pietra
    const pt = (v) => ({ p: at([v.a, v.s, v.d]), n: [0, 0, 0], u: v.u, c: shade(v) }), P = rings.map((r) => r.map(pt)), M = pt(mid), faces = [];
    for (let r = 0; r < P.length - 1; r++) for (let i = 0; i < N; i++) { const j = (i + 1) % N; faces.push([P[r][i], P[r][j], P[r + 1][j]], [P[r][i], P[r + 1][j], P[r + 1][i]]); } for (let i = 0; i < N; i++) faces.push([P[P.length - 1][i], P[P.length - 1][(i + 1) % N], M]);
    const e1 = new V(), e2 = new V(), nn = new V();   // normali morbide
    for (const f of faces) { e1.set(...f[1].p).sub(e2.set(...f[0].p)); nn.set(...f[2].p).sub(e2); e1.cross(nn); if (e1.x * out[0] + e1.y * out[1] < 0) e1.negate(); for (const v of f) { v.n[0] += e1.x; v.n[1] += e1.y; v.n[2] += e1.z; } }
    for (const v of [...P.flat(), M]) { const l = Math.hypot(...v.n) || 1; v.n = v.n.map((x) => x / l); }
    for (const f of faces) S.smooth(f[0], f[1], f[2], out);
    const R0 = rings[0].map((v) => [v.a, v.s]), mouths = new Map(), smin = (up === 1 ? 0 : up ? H0 + arc : H0) + .04, smax = (up === 1 ? H0 : up ? L : H0 + arc) - .04;
    // fessure vere: solco a V tagliato nell'intonaco, sempre piu' stretto
    b.cracks.forEach((turn, k) => {
      const i = Math.round(turn * N) % N, v = rings[0][i]; let dir = Math.atan2(v.s - c[1], v.a - c[0]), p = R0[i]; const n = low ? 6 : 9, w0 = .0085 + .005 * h(k, 2), pts = []; let last = dir;
      for (let q = 0; q <= n; q++) { pts.push({ p, w: q === n ? .0006 : w0 * (1 - q / n) ** .8 * (.75 + .5 * h(k * 9 + q, 3)) }); const l = (.022 + .058 * h(k * 9 + q, 4) ** 1.5) * (low ? 1.9 : 1.3), t = lerp(last, dir + (h(k * 9 + q, 5) - .5) * 2.1, .72); last = t; dir += (h(k * 9 + q, 6) - .5) * .5; p = [p[0] + Math.cos(t) * l, p[1] + Math.sin(t) * l]; }
      const E = pts.map((o, q) => { const a = pts[Math.max(0, q - 1)].p, z = pts[Math.min(n, q + 1)].p, l = Math.hypot(z[0] - a[0], z[1] - a[1]), x = -(z[1] - a[1]) / l, y = (z[0] - a[0]) / l; return [[o.p[0] + x * o.w, o.p[1] + y * o.w], [o.p[0] - x * o.w, o.p[1] - y * o.w], o]; });
      const end = Math.max(1, E.findIndex(([l, r]) => Math.min(l[1], r[1]) < smin || Math.max(l[1], r[1]) > smax) - 1 + (E.every(([l, r]) => Math.min(l[1], r[1]) >= smin && Math.max(l[1], r[1]) <= smax) ? n + 2 : 0));   // la fessura resta sulla sua parete
      const before = R0[(i + N - 1) % N], after = R0[(i + 1) % N], on = (q) => { const l = Math.hypot(q[0] - p0[0], q[1] - p0[1]); return [lerp(p0[0], q[0], E[0][2].w / l), lerp(p0[1], q[1], E[0][2].w / l)]; }, p0 = R0[i], side = (after[0] - before[0]) * (E[1][0][0] - E[1][1][0]) + (after[1] - before[1]) * (E[1][0][1] - E[1][1][1]) > 0 ? 0 : 1;   // quale bordo della fessura guarda il vertice dopo
      E[0][side] = on(after); E[0][1 - side] = on(before); mouths.set(i, [...E.slice(0, end).map((o) => o[1 - side]), E[end][2].p, ...E.slice(0, end).reverse().map((o) => o[side])]);
      for (let q = 0; q < end; q++) {
        let [l0, r0, o0] = E[q], [l1, r1, o1] = E[q + 1]; if (q === end - 1) { l1 = r1 = o1.p; o1 = { p: o1.p, w: 0 }; }
        const m = [(o0.p[0] + o1.p[0]) / 2, (o0.p[1] + o1.p[1]) / 2], deep = (o) => (o.w ? Math.min(.035, .004 + o.w * 3.2) : 0), uv = (g) => [(g[0] - c[0]) * .6 + .5, .06 + ((g[1] - c[1]) * .6 % .05)], top = [.30, .30, .30].map((x) => x * tone), bot = [.02, .02, .02], nw = inward(m[1]);
        for (const [g0, g1] of [[l0, l1], [r0, r1]]) { const Q = [at([...g0, 0]), at([...g1, 0]), at([...o1.p, deep(o1)]), at([...o0.p, deep(o0)])]; S.quad(Q, faceN(Q[0], Q[1], Q[3], nw), [uv(g0), uv(g1), uv(o1.p), uv(o0.p)], [top, top, bot, bot]); }
      }
    });
    cuts.push(R0.flatMap((q, i) => mouths.get(i) || [q]));
    if (up) for (let k = 0; k < (low ? 5 : 9); k++) { const R = .008 + .034 * h(k, 11) ** 2.2, a = c[0] + (h(k, 12) - .5) * 1.1, d = -(.05 + .30 * h(k, 13) ** 1.5), sd = Math.sign(c[1] - L / 2); rock(S, ([a, y, z]) => [sd * (W - z), y, -a], ([a, y, z]) => [-sd * z, y, -a], [a, R * .35, -d], R, bi * 57 + k * 13, .62, .5, .8); }   // calcinacci a terra
    soups.push(S);
  }
  const t0 = performance.now(); cutWall(mesh, unroll, at, cuts, nodes);
  const made = soups.map((S, i) => { const m = S.mesh(material, 'intonaco-caduto-' + i); m.matrixAutoUpdate = false; group.add(m); return m; });
  return { meshes: made, ms: performance.now() - t0, cuts };
}
