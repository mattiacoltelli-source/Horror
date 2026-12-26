// IL CAMPANILE: la torre come vano di campana. Legno, ballatoi e scala rotta lungo i muri, campana appesa, finestre gotiche, altare e candele.
// Tutto statico e unito per materiale (una draw call ciascuno); il pavimento resta libero per il combattimento. Nessuna luce in piu'.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

export function createBelfry({ group, mats, z0, w, l, h, lamps }) {
  const root = new THREE.Group(); root.name = 'campanile'; group.add(root);
  const hw = w / 2, Z = (d) => z0 - d, bins = new Map(), dummy = new THREE.Object3D();
  const loader = new THREE.TextureLoader(), pending = [];
  const load = (url) => { let done; pending.push(new Promise((r) => { done = r; })); const t = loader.load(url, done, undefined, done); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const std = (color, roughness = 1, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const wood = std(0xb7aa9a, .9, 0, { map: mats.bplank.map, normalMap: mats.bplank.normalMap });
  const stone = std(0x77736e, .95, 0, { map: mats.stone.map, normalMap: mats.stone.normalMap });
  const iron = std(0x1c1a19, .55, .6), bronze = std(0x4d6a55, .48, .65, { side: THREE.DoubleSide }), rope = std(0x4a3f2e), wax = std(0xcbb98f, .7, 0, { emissive: 0x2a1c0c });
  const flameM = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.9, .75), toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });

  // UV in metri, cosi' venature e conci hanno la stessa scala su travi e tavole
  const meterUv = (g, k = 2.2) => { const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); const a = ax >= ay && ax >= az ? p.getZ(i) : p.getX(i), b = ay > ax && ay >= az ? p.getZ(i) : p.getY(i); uv.setXY(i, a / k + .13, b / k + .29); } return g; };
  const put = (mat, g, x, y, z, rx = 0, ry = 0, rz = 0) => { dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); const q = g.index ? g.toNonIndexed() : g; q.applyMatrix4(dummy.matrix); (bins.get(mat) || bins.set(mat, []).get(mat)).push(q); };
  const box = (mat, sx, sy, sz, x, y, z, rx, ry, rz) => put(mat, meterUv(new THREE.BoxGeometry(sx, sy, sz)), x, y, z, rx, ry, rz);
  const cyl = (mat, r0, r1, len, x, y, z, seg = 8, rx, ry, rz) => put(mat, new THREE.CylinderGeometry(r0, r1, len, seg), x, y, z, rx, ry, rz);
  const beam = (a, b, t = .2, mat = wood) => { const d = b.clone().sub(a), len = d.length(); dummy.position.copy(a).addScaledVector(d, .5); dummy.quaternion.setFromUnitVectors(V(1, 0, 0), d.normalize()); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); const g = meterUv(new THREE.BoxGeometry(len, t, t)).toNonIndexed(); g.applyMatrix4(dummy.matrix); (bins.get(mat) || bins.set(mat, []).get(mat)).push(g); };
  const candle = (x, y, z, ht = .22, mat = flameM) => { cyl(wax, .028, .034, ht, x, y + ht / 2, z, 7); put(mat, new THREE.OctahedronGeometry(1, 1).scale(.033, .085, .033), x, y + ht + .085, z); };

  // ── tetto: travi a raggiera dal colmo ai muri e tre catene di legno ──
  const zc = Z(10), crown = V(0, h - .12, zc);
  for (const [x, d] of [[-hw, 1], [-hw, 6], [-hw, 10], [-hw, 14], [-hw, 17], [hw, 1], [hw, 6], [hw, 10], [hw, 14], [hw, 17], [0, .2], [0, l - .2]]) { beam(crown, V(x * .97, h - 1.9, Z(d)), .24); beam(V(x * .97, h - 1.9, Z(d)), V(x * .97, h - 3.4, Z(d)), .18); }
  for (const d of [4, 10, 16]) beam(V(-hw, h - 1.35, Z(d)), V(hw, h - 1.35, Z(d)), d === 10 ? .42 : .26);
  cyl(wood, .34, .34, .5, 0, h - .25, zc, 8);

  // ── campana di bronzo col suo giogo, catene e corda ──
  const by = h - 4.2;   // bocca della campana
  const prof = [[1.1, 0], [1.13, .08], [.98, .22], [.8, .55], [.66, 1.0], [.6, 1.38], [.5, 1.62], [.26, 1.74], [0, 1.78]].map(([r, y]) => new THREE.Vector2(r, y));
  put(bronze, new THREE.LatheGeometry(prof, 32), 0, by, zc);
  for (const [r, y] of [[1.12, .06], [.86, .42], [.61, 1.3]]) put(bronze, new THREE.TorusGeometry(r, .026, 5, 32), 0, by + y, zc, Math.PI / 2);
  cyl(iron, .035, .035, 1.3, 0, by + .5, zc); put(iron, new THREE.SphereGeometry(.13, 10, 8), 0, by - .14, zc);
  box(wood, 1.9, .34, .42, 0, by + 2.0, zc); for (const x of [-.34, .34]) box(iron, .09, .62, .46, x, by + 1.86, zc);
  const chain = (x, y0, y1, z) => { for (let y = y0, i = 0; y < y1; y += .13, i++) put(iron, new THREE.TorusGeometry(.065, .017, 4, 8), x, y, z, 0, i % 2 ? Math.PI / 2 : 0, 0); };
  for (const x of [-.82, .82]) chain(x, by + 2.2, h - 1.4, zc);
  chain(-3.3, 6.2, h - 1.4, Z(4)); chain(3.6, 5.6, h - 1.4, Z(16));
  cyl(rope, .028, .028, by + 1.9 - 2.7, 1.02, (by + 1.9 + 2.7) / 2, zc, 6); cyl(rope, .045, .02, .26, 1.02, 2.58, zc, 6);
  const swag = (a, b, sag) => put(rope, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, a.clone().lerp(b, .5).add(V(0, -sag, 0)), b), 14, .022, 5), 0, 0, 0);

  // ── ballatoi: tavole, ringhiera e saette al muro ──
  const gallery = (side, d0, d1, y, depth = 1.15) => {
    const xw = side * hw, xo = side * (hw - depth), len = d1 - d0;
    for (let i = 0; i < 4; i++) box(wood, depth / 4 - .025, .07, len - (i % 3) * .14, side * (hw - depth / 8 - i * depth / 4), y - (i === 2 ? .012 : 0), Z((d0 + d1) / 2));
    box(wood, .14, .2, len, xo, y - .12, Z((d0 + d1) / 2));
    for (let d = d0 + .1, i = 0; d <= d1; d += .55, i++) { if (i % 7 === 5) continue; box(wood, .07, .9, .07, xo, y + .48, Z(d)); }
    for (let d = d0; d < d1 - .2; d += 2) { box(wood, .12, 1.05, .12, xo, y + .52, Z(d + .1)); box(wood, depth, .16, .16, side * (hw - depth / 2), y - .2, Z(d + .1)); beam(V(xw, y - 1.35, Z(d + .1)), V(xo, y - .24, Z(d + .1)), .13); }
    beam(V(xo, y + .95, Z(d0)), V(xo, y + .95, Z(d1)), .11);
    swag(V(xo - side * .08, y + .9, Z(d0 + .6)), V(xo - side * .08, y + .9, Z(d0 + 2.6)), .75);
  };
  gallery(-1, 9, 17.6, 4.2); gallery(1, .6, 9, 5.3);
  // ballatoio di fondo, sopra i due affreschi
  for (let i = 0; i < 4; i++) box(wood, w - 2.3, .07, .25, 0, 5.7, Z(l - .14 - i * .27));
  box(wood, w - 2.3, .2, .14, 0, 5.58, Z(l - 1.08)); beam(V(-hw + 1.15, 6.65, Z(l - 1.08)), V(hw - 1.15, 6.65, Z(l - 1.08)), .11);
  for (let x = -hw + 1.3; x < hw - 1.2; x += .55) box(wood, .07, .9, .07, x, 6.18, Z(l - 1.08));
  for (const x of [-4.6, -1.7, 1.7, 4.6]) beam(V(x, 4.55, Z(l)), V(x, 5.55, Z(l - 1.0)), .13);
  // ── scale di legno lungo i muri (quella di destra e' spezzata: non arriva a terra) ──
  const stair = (side, dLow, yLow, dHigh, yHigh, width = 1.05) => {
    const n = Math.round((yHigh - yLow) / .24), dz = (dHigh - dLow) / n, x = side * (hw - width / 2 - .02), xo = side * (hw - width - .02);
    for (let i = 0; i < n; i++) { const y = yLow + (i + 1) * (yHigh - yLow) / n, d = dLow + (i + .5) * dz; if (i % 9 !== 6) box(wood, width, .06, Math.abs(dz) * .94, x, y, Z(d), 0, 0, i % 5 === 2 ? .025 : 0); }
    beam(V(xo, yLow - .1, Z(dLow)), V(xo, yHigh - .1, Z(dHigh)), .17);
    for (let i = 1; i < n; i += 3) { const k = i / n, y = yLow + (yHigh - yLow) * k, d = dLow + (dHigh - dLow) * k; box(wood, .065, .92, .065, xo, y + .5, Z(d)); }
    beam(V(xo, yLow + .98, Z(dLow)), V(xo, yHigh + .9, Z(dHigh)), .09);
  };
  stair(-1, 9, 4.2, 3, 7.4); stair(1, 16.6, 2.2, 9, 5.3);
  for (let i = 0; i < 3; i++) box(wood, 1.0, .06, .3, hw - .7 - i * .12, .05 + i * .07, Z(16.9 + i * .35), 0, i * .7 - .5, i * .12);

  // ── finestre gotiche: cielo freddo dietro il vetro, cornice di pietra ──
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 320; const g = cv.getContext('2d');
  const arch = (c, x0, x1, spring, top) => { c.beginPath(); c.moveTo(x0, 320); c.lineTo(x0, spring); c.quadraticCurveTo(x0, top + 24, (x0 + x1) / 2, top); c.quadraticCurveTo(x1, top + 24, x1, spring); c.lineTo(x1, 320); c.closePath(); };
  arch(g, 0, 128, 110, 0); g.clip(); g.fillStyle = '#121419'; g.fillRect(0, 0, 128, 320);
  const sky = g.createLinearGradient(0, 0, 0, 320); sky.addColorStop(0, '#d5e2ee'); sky.addColorStop(.55, '#8fa2b8'); sky.addColorStop(1, '#4a596c'); g.fillStyle = sky;
  arch(g, 12, 60, 140, 80); g.fill(); arch(g, 68, 116, 140, 80); g.fill(); g.beginPath(); for (const [x, y] of [[64, 36], [48, 54], [80, 54], [64, 68]]) { g.moveTo(x + 14, y); g.arc(x, y, 14, 0, 7); } g.fill();
  g.strokeStyle = '#15171c'; g.lineWidth = 3; for (let y = 160; y < 320; y += 44) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); }
  const winTex = new THREE.CanvasTexture(cv); winTex.colorSpace = THREE.SRGBColorSpace;
  const glass = new THREE.MeshBasicMaterial({ map: winTex, color: new THREE.Color(.95, 1, 1.08), alphaTest: .5, toneMapped: false });
  const win = (x, y, d, ry, ht = 2.4) => {
    const wd = ht * .4, out = V(Math.sin(ry), 0, Math.cos(ry)), side = V(Math.cos(ry), 0, -Math.sin(ry)), at = (a, yy, o) => V(x, yy, Z(d)).addScaledVector(side, a).addScaledVector(out, o);
    const p = at(0, y, .03); put(glass, new THREE.PlaneGeometry(wd, ht), p.x, p.y, p.z, 0, ry, 0);
    const t = .17, spr = y + ht / 2 - ht * .34, apex = y + ht / 2;
    for (const s of [-1, 1]) { beam(at(s * (wd / 2 + .05), y - ht / 2, .09), at(s * (wd / 2 + .05), spr, .09), t, stone); beam(at(s * (wd / 2 + .05), spr, .09), at(s * wd * .34, spr + ht * .22, .09), t, stone); beam(at(s * wd * .34, spr + ht * .22, .09), at(0, apex + .06, .09), t, stone); }
    const sill = at(0, y - ht / 2 - .06, .13); box(stone, wd + .5, .14, .3, sill.x, sill.y, sill.z, 0, ry, 0);
  };
  win(-hw, 6.6, 13, Math.PI / 2, 2.8); win(-hw, 7.9, 6, Math.PI / 2); win(hw, 7.7, 13.2, -Math.PI / 2, 2.8); win(hw, 7.6, 4.2, -Math.PI / 2);
  for (const x of [-4.6, 0, 4.6]) win(x, x ? 7.8 : 8.2, l, 0, x ? 2.2 : 2.5);

  // ── fonte battesimale ──
  const fx = hw - .65, fz = Z(11.2);
  put(stone, new THREE.LatheGeometry([[0, 0], [.38, 0], [.38, .1], [.24, .18], [.14, .3], [.13, .66], [.24, .74], [.46, .98], [.46, 1.1], [.36, 1.1], [.28, .94], [0, .9]].map(([r, y]) => new THREE.Vector2(r, y)), 8), fx, 0, fz);

  // ── panca rotta, assi e macerie nell'angolo in fondo a sinistra ──
  box(wood, .5, .07, 1.7, -5.9, .34, Z(16.6), 0, .5, .2); box(wood, .08, .7, 1.7, -6.15, .6, Z(16.5), 0, .5, -.12); box(wood, .5, .4, .08, -5.65, .2, Z(16), 0, .5, 0);
  box(wood, .16, .05, 1.9, -5.1, .06, Z(16.9), 0, -.9, .03); box(wood, .14, .05, 1.3, -6.0, .5, Z(15.6), .3, 1.3, 0);
  for (let i = 0; i < 16; i++) { const r = .07 + (i * 37 % 11) / 80; put(stone, meterUv(new THREE.DodecahedronGeometry(r, 0)), -6.4 + (i * 53 % 17) / 12, r * .6, Z(15.4 + (i * 29 % 23) / 10), i, i * 2.1, 0); }

  // ── candelabro a terra (la sua luce calda e' quella della vecchia stufa) e bracci a muro ──
  const cx = -2.4, cz = Z(6.5);
  cyl(iron, .022, .03, 1.35, cx, .72, cz); cyl(iron, .09, .12, .05, cx, .06, cz);
  for (let i = 0; i < 3; i++) { const a = i * 2.094; beam(V(cx, .26, cz), V(cx + Math.cos(a) * .3, .02, cz + Math.sin(a) * .3), .035, iron); }
  for (const [r, y, n] of [[.24, 1.28, 6], [.13, 1.5, 3]]) { put(iron, new THREE.TorusGeometry(r, .016, 5, 20), cx, y, cz, Math.PI / 2); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r * 9; beam(V(cx, y, cz), V(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r), .02, iron); candle(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, .13 + (i % 3) * .035); } }
  candle(cx, 1.54, cz, .2);
  for (const [side, d] of [[-1, 2.6], [1, 2.4], [-1, 13.5], [1, 14.6]]) { const x = side * (hw - .2); box(iron, .04, .46, .12, side * (hw - .03), 2.25, Z(d)); beam(V(side * hw, 2.14, Z(d)), V(x, 2.2, Z(d)), .03, iron); cyl(iron, .09, .05, .035, x, 2.22, Z(d)); candle(x, 2.23, Z(d)); }

  // ── nicchia con la santa senza testa (ritaglio dal disegno), coi ceri sotto ──
  const card = (url, wd, ht, lum) => new THREE.Mesh(new THREE.PlaneGeometry(wd, ht), new THREE.MeshBasicMaterial({ map: load(url), color: new THREE.Color(lum, lum, lum), alphaTest: .5 }));
  const niche = card('assets/tex/belfry_niche.webp', 1.1, 1.1 * 229 / 127, .55); niche.position.set(-hw + .04, 5.45, Z(11.5)); niche.rotation.y = Math.PI / 2; root.add(niche);
  for (const dz of [-.42, -.2, .34]) candle(-hw + .2, 4.24, Z(11.5 + dz), .16 + Math.abs(dz) * .3);
  const statue = card('assets/tex/belfry_statue.webp', 2.5 * 119 / 298, 2.5, .34); statue.position.set(hw - .8, 1.25, Z(17.1)); root.add(statue);

  // ── altare contro il muro sinistro (ritaglio dal disegno, con un basamento vero) ──
  const altar = card('assets/tex/belfry_altar.webp', 3.0, 3.0 * 240 / 375, .5); altar.position.set(-hw + .62, .96, Z(8.4)); altar.rotation.y = Math.PI / 2; root.add(altar);

  // ── le due lampade della stanza: corone di ferro con i ceri, appese dove stavano i paralumi ──
  const fixtures = lamps.map(([x, y, z]) => {
    const f = new THREE.Group(); f.position.set(x, y, z); f.name = 'corona-di-ceri'; root.add(f);
    const fm = flameM.clone(), keep = new Map(bins); bins.clear();
    put(iron, new THREE.TorusGeometry(.5, .028, 6, 28), 0, 0, 0, Math.PI / 2);
    for (let i = 0; i < 8; i++) candle(Math.cos(i * .785) * .5, .02, Math.sin(i * .785) * .5, .12 + (i % 3) * .03, fm);
    for (let i = 0; i < 3; i++) beam(V(Math.cos(i * 2.094) * .5, 0, Math.sin(i * 2.094) * .5), V(0, .8, 0), .018, iron);
    chain(0, .8, h - .2 - y, 0); flush(f); for (const [m, list] of keep) bins.set(m, list);
    f.userData.setGlow = (level) => { fm.opacity = Math.min(1, level); };
    return f;
  });

  function flush(parent) {
    for (const [mat, list] of bins) {
      const geo = new THREE.BufferGeometry();
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) { const out = new Float32Array(list.reduce((n, q) => n + q.attributes[name].array.length, 0)); let at = 0; for (const q of list) { out.set(q.attributes[name].array, at); at += q.attributes[name].array.length; } geo.setAttribute(name, new THREE.BufferAttribute(out, size)); }
      list.forEach((q) => q.dispose()); parent.add(new THREE.Mesh(geo, mat));
    }
    bins.clear();
  }
  flush(root);
  root.userData.ready = Promise.all(pending);
  return { group: root, fixtures, ready: root.userData.ready, update: (t) => { flameM.opacity = .88 + Math.sin(t * 11) * .07 + Math.sin(t * 27) * .05; } };
}
