// UN CROLLO VERO: prende un gruppo gia' pronto (una casa del kit, un pezzo per materiale), lo divide in cio' che resta in piedi e in frammenti rigidi, e li fa cadere.
// createCrollo(group, { keep(x,y,z), when(x,y,z) -> secondi, push(x,y,z,v), heap(x,z), cell }) -> { show(v), at(t), group }. Stessi materiali: nessuno shader nuovo, due disegni per materiale.
// I frammenti si muovono sul processore, solo finche' cadono. Il moto dipende solo dal tempo.
import * as THREE from 'three';

const V3 = THREE.Vector3;
export function createCrollo(src, { keep, when, push, heap, cell = 1.35, edge = .85, seed = 71 }) {
  let sd = seed; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const group = new THREE.Group(), stay = new THREE.Group(), parts = [], frags = new Map(), jit = new Map(); group.add(stay); group.visible = false;
  // a quale frammento appartiene un punto: celle irregolari (il seme piu' vicino)
  const seedOf = (i, j, k) => { const key = i + ',' + j + ',' + k; let s = jit.get(key); if (!s) jit.set(key, s = [(i + .15 + rnd() * .7) * cell, (j + .15 + rnd() * .7) * cell, (k + .15 + rnd() * .7) * cell, key]); return s; };
  const cellOf = (x, y, z) => { const a = Math.floor(x / cell), b = Math.floor(y / cell), c = Math.floor(z / cell); let best = 1e9, id = ''; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const s = seedOf(a + i, b + j, c + k), d = (s[0] - x) ** 2 + (s[1] - y) ** 2 + (s[2] - z) ** 2; if (d < best) { best = d; id = s[3]; } } return id; };
  src.updateMatrixWorld(true);
  src.traverse((o) => {
    if (!o.isMesh) return; const G = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, names = Object.keys(G.attributes), sizes = names.map((n) => G.attributes[n].itemSize), pi = names.indexOf('position'), ni = names.indexOf('normal'), n = G.attributes.position.count;
    const vert = (i) => names.map((k) => { const a = G.attributes[k], v = []; for (let c = 0; c < a.itemSize; c++) v.push(a.array[i * a.itemSize + c]); return v; }), mid = (a, b) => a.map((u, i) => u.map((x, c) => (x + b[i][c]) / 2)), len = (a, b) => Math.hypot(a[pi][0] - b[pi][0], a[pi][1] - b[pi][1], a[pi][2] - b[pi][2]);
    // triangoli in gruppi: i pezzi piccoli (travi, lastre) restano interi; i muri si dividono in schegge
    const pieces = []; let cur = null, seen = null;
    const split = (a, b, c, out) => { const x = len(a, b), y = len(b, c), z = len(c, a), m = Math.max(x, y, z); if (m < edge) { out.push([a, b, c]); return; } if (m === x) { const d = mid(a, b); split(a, d, c, out); split(d, b, c, out); } else if (m === y) { const d = mid(b, c); split(a, b, d, out); split(a, d, c, out); } else { const d = mid(c, a); split(a, b, d, out); split(d, b, c, out); } };
    for (let i = 0; i < n; i += 3) {
      const t = [vert(i), vert(i + 1), vert(i + 2)], area = len(t[0], t[1]) * len(t[1], t[2]);
      if (area > 2.2) { const out = []; split(...t, out); for (const q of out) pieces.push({ tris: [q, [q[0], q[2], q[1]].map((v) => v.map((u, k) => (k === ni ? u.map((x) => -x) : u)))] }); cur = null; continue; }   // con il rovescio: dentro si vedono i muri
      const keys = t.map((v) => v[pi].map((x) => x.toFixed(2)).join()); if (cur && cur.tris.length < 60 && keys.some((k) => seen.has(k))) cur.tris.push(t); else { cur = { tris: [t] }; seen = new Set(); pieces.push(cur); } for (const k of keys) seen.add(k);
    }
    const bins = { stay: [], move: [] };
    for (const p of pieces) { let x = 0, y = 0, z = 0; for (const t of p.tris) for (const v of t) { x += v[pi][0]; y += v[pi][1]; z += v[pi][2]; } const m = p.tris.length * 3; x /= m; y /= m; z /= m; if (keep(x, y, z)) bins.stay.push(p); else { const id = cellOf(x, y, z); let f = frags.get(id); if (!f) frags.set(id, f = { c: new V3(), n: 0 }); f.c.x += x * m; f.c.y += y * m; f.c.z += z * m; f.n += m; p.id = id; bins.move.push(p); } }
    for (const which of ['stay', 'move']) {
      const list = bins[which]; if (!list.length) continue; if (which === 'move') list.sort((a, b) => (a.id < b.id ? -1 : 1)); const count = list.reduce((s, p) => s + p.tris.length * 3, 0), arr = sizes.map((s) => new Float32Array(count * s)), runs = []; let k = 0;
      for (const p of list) { if (which === 'move') { const last = runs[runs.length - 1]; if (last?.id === p.id) last.n += p.tris.length * 3; else runs.push({ id: p.id, from: k, n: p.tris.length * 3 }); } for (const t of p.tris) for (const v of t) { v.forEach((u, a) => arr[a].set(u, k * sizes[a])); k++; } }
      const g = new THREE.BufferGeometry(); names.forEach((name, i) => g.setAttribute(name, new THREE.BufferAttribute(arr[i], sizes[i]))); g.boundingSphere = new THREE.Sphere(new V3(), 1e4);
      const m = new THREE.Mesh(g, o.material); m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.renderOrder = o.renderOrder; (which === 'stay' ? stay : group).add(m);
      if (which === 'move') { for (const a of [g.attributes.position, g.attributes.normal]) a?.setUsage(THREE.DynamicDrawUsage); parts.push({ g, runs, p0: arr[pi].slice(), n0: ni >= 0 ? arr[ni].slice() : null }); }
    }
  });
  for (const f of frags.values()) {
    f.c.divideScalar(f.n); const { x, y, z } = f.c; f.t0 = when(x, y, z) + rnd() * .10; f.v = push(x, y, z, new V3(), rnd); f.axis = new V3(rnd() - .5, (rnd() - .5) * .5, rnd() - .5).normalize(); f.spin = (rnd() - .5) * 3.6; f.m = new THREE.Matrix4(); f.state = -1;
    const land = (T) => heap(x + f.v.x * T, z + f.v.z * T) * (.35 + .65 * rnd()); f.floor = Math.min(y, land(1)); const h = y - f.floor; f.T = (f.v.y + Math.sqrt(f.v.y * f.v.y + 2 * 9.8 * h)) / 9.8;
  }
  const Q = new THREE.Quaternion(), P = new V3(), I = new THREE.Matrix4();
  // stato: 0 ferma al suo posto, 1 in volo, 2 a terra
  const at = (t) => {
    let moved = false; for (const f of frags.values()) {
      const u = t - f.t0, s = u <= 0 ? 0 : u < f.T + .35 ? 1 : 2; f.dirty = s === 1 || s !== f.state; if (!f.dirty) continue; f.state = s; moved = true; if (s === 0) { f.m.identity(); continue; }
      const k = Math.min(u, f.T), b = u > f.T ? Math.sin(Math.min(1, (u - f.T) / .35) * Math.PI) * .09 : 0;   // un piccolo rimbalzo, poi fermo
      P.set(f.c.x + f.v.x * k, f.c.y + f.v.y * k - 4.9 * k * k + b, f.c.z + f.v.z * k); Q.setFromAxisAngle(f.axis, f.spin * k); f.m.makeRotationFromQuaternion(Q).setPosition(P).multiply(I.makeTranslation(-f.c.x, -f.c.y, -f.c.z));
    }
    if (moved) for (const { g, runs, p0, n0 } of parts) {
      const p = g.attributes.position, q = g.attributes.normal; let lo = Infinity, hi = 0;
      for (const r of runs) { const f = frags.get(r.id); if (!f.dirty) continue; lo = Math.min(lo, r.from); hi = Math.max(hi, r.from + r.n); const e = f.m.elements; for (let i = r.from * 3, end = (r.from + r.n) * 3; i < end; i += 3) { const x = p0[i], y = p0[i + 1], z = p0[i + 2]; p.array[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; p.array[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; p.array[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; if (n0) { const a = n0[i], b = n0[i + 1], c = n0[i + 2]; q.array[i] = e[0] * a + e[4] * b + e[8] * c; q.array[i + 1] = e[1] * a + e[5] * b + e[9] * c; q.array[i + 2] = e[2] * a + e[6] * b + e[10] * c; } } }
      if (hi) for (const a of [p, q]) if (a) { a.addUpdateRange(lo * 3, (hi - lo) * 3); a.needsUpdate = true; }   // alla scheda grafica solo il tratto cambiato
    }
  };
  return { group, stay, at, frags: frags.size, verts: parts.reduce((s, p) => s + p.p0.length / 3, 0), show(v) { group.visible = v; src.visible = !v; } };
}
