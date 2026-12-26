// Arredi scolpiti del campanile: campana rovinata, altare, statua senza testa, nicchia, basamenti e macerie. Tutto 3D, unito per materiale da belfry.js.
import * as THREE from 'three';

const V2 = (r, y) => new THREE.Vector2(r, y);
const hash = (a, b = 0) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
// sposta i vertici di un solido indicizzato e ricalcola le normali
const warp = (g, f) => { const p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); f(v, i); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };

export function propMaterials(mats) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  // bronzo consunto: verderame a chiazze, colature, ruggine, graffi e la crepa
  const bronzeTex = paint(1024, 512, (g, w, h) => {
    g.fillStyle = '#4a3b26'; g.fillRect(0, 0, w, h);
    const blot = (n, color, r0, r1, sy, seed) => { for (let i = 0; i < n; i++) { const x = hash(i, seed) * w, y = hash(i, seed + 1) * h, r = r0 + hash(i, seed + 2) * (r1 - r0); g.fillStyle = color; for (let k = 0; k < 14; k++) { g.beginPath(); g.ellipse(x + (hash(i * 31 + k, seed) - .5) * r * 2.4, y + (hash(i * 17 + k, seed) - .5) * r * 2.4 * sy, r * (.2 + hash(k, i) * .6), r * (.2 + hash(i, k) * .6) * sy, 0, 0, 7); g.fill(); } } };
    blot(70, 'rgba(24,19,14,.16)', 16, 60, 1, 3); blot(55, 'rgba(62,104,86,.13)', 12, 48, 1.3, 11); blot(34, 'rgba(118,158,134,.10)', 6, 24, 1.5, 19); blot(46, 'rgba(112,54,24,.13)', 6, 30, 1.6, 27);
    for (let i = 0; i < 170; i++) { const x = hash(i, 41) * w, y = hash(i, 42) * h * .8, len = 20 + hash(i, 43) * 190, gr = g.createLinearGradient(0, y, 0, y + len), c = i % 3 ? '103,150,126' : i % 2 ? '14,11,9' : '120,62,28'; gr.addColorStop(0, `rgba(${c},.42)`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x, y, 1 + hash(i, 44) * 7, len); }
    g.lineWidth = 1; for (let i = 0; i < 420; i++) { const x = hash(i, 51) * w, y = hash(i, 52) * h; g.strokeStyle = i % 4 ? 'rgba(12,9,7,.5)' : 'rgba(176,146,96,.45)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (hash(i, 53) - .5) * 40, y + (hash(i, 54) - .5) * 16); g.stroke(); }
    for (let i = 0; i < 2600; i++) { g.fillStyle = i % 3 ? 'rgba(10,8,6,.55)' : 'rgba(150,170,140,.3)'; g.fillRect(hash(i, 61) * w, hash(i, 62) * h, 2, 2); }
    g.fillStyle = 'rgba(150,130,88,.4)'; g.font = 'bold 34px serif'; g.fillText('✠ VOX MEA CUNCTORUM SIT TERROR DAEMONIORUM ✠ ANNO DOMINI', 20, h * .36, w - 40);
    g.strokeStyle = '#070504'; const crack = (x, y, n, lw, seed) => { g.lineWidth = lw; g.beginPath(); g.moveTo(x, y); for (let i = 0; i < n; i++) { x += (hash(i, seed) - .5) * 40; y -= 14 + hash(i, seed + 1) * 20; g.lineTo(x, y); if (i % 3 === 1 && lw > 2) { crack(x, y, 4, lw * .35, seed + i * 7); g.lineWidth = lw; g.beginPath(); g.moveTo(x, y); } } g.stroke(); };
    for (const u of [.12, .62]) crack(u * w, h, 12, 7, u * 90); crack(.36 * w, h * .7, 6, 3, 8); crack(.85 * w, h * .5, 7, 3, 15);
  });
  const cloth = paint(256, 256, (g, w, h) => {
    g.fillStyle = '#6f6655'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) { const big = i < 3; g.fillStyle = i % 9 ? 'rgba(38,29,18,.09)' : 'rgba(66,16,10,.13)'; const cx = big ? w * (.25 + i * .24) : hash(i % 23, 71) * w + (hash(i, 73) - .5) * 70, cy = big ? h * .62 : hash(i % 23, 72) * h + (hash(i, 74) - .5) * 90; g.fillRect(cx, cy, 2 + hash(i, 73) * 9, 2 + hash(i, 74) * 13); }
    for (let x = 0; x < w; x += 3) { g.fillStyle = `rgba(30,24,16,${hash(x, 75) * .14})`; g.fillRect(x, 0, 1, h); g.fillRect(0, x, w, 1); }
    // orlo strappato (trasparente) in fondo
    g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 6) g.lineTo(x, h - 8 - Math.pow(hash(x, 76), 3) * 90); g.lineTo(w, h); g.fill();
    for (let i = 0; i < 12; i++) { g.beginPath(); g.ellipse(hash(i, 77) * w, h * (.45 + hash(i, 78) * .45), 2 + hash(i, 79) * 7, 3 + hash(i, 80) * 12, hash(i, 81), 0, 7); g.fill(); }
  });
  // pietra vecchia: grana, chiazze di sporco e muschio, colature, scheggiature e venature
  const stoneTex = paint(512, 512, (g, w, h) => {
    g.fillStyle = '#8f897e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { const v = hash(i, 90); g.fillStyle = v > .5 ? `rgba(205,198,184,${hash(i, 91) * .35})` : `rgba(30,26,22,${hash(i, 91) * .45})`; const r = 1 + Math.pow(hash(i, 92), 4) * 6; g.fillRect(hash(i, 93) * w, hash(i, 94) * h, r, r * (.5 + hash(i, 95))); }
    for (let i = 0; i < 90; i++) { g.fillStyle = i % 5 ? 'rgba(34,28,20,.13)' : 'rgba(48,62,36,.2)'; g.beginPath(); g.ellipse(hash(i, 96) * w, hash(i, 97) * h, 8 + hash(i, 98) * 50, 6 + hash(i, 99) * 36, hash(i, 100) * 3, 0, 7); g.fill(); }
    for (let i = 0; i < 46; i++) { const x = hash(i, 101) * w, y = hash(i, 102) * h, len = 30 + hash(i, 103) * 170, gr = g.createLinearGradient(0, y, 0, y + len); gr.addColorStop(0, 'rgba(22,18,14,.4)'); gr.addColorStop(1, 'rgba(22,18,14,0)'); g.fillStyle = gr; g.fillRect(x, y, 2 + hash(i, 104) * 8, len); }
    g.strokeStyle = 'rgba(22,17,13,.8)'; for (let i = 0; i < 16; i++) { let x = hash(i, 105) * w, y = hash(i, 106) * h; g.lineWidth = .8 + hash(i, 107) * 1.6; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 9; k++) { x += (hash(i * 13 + k, 108) - .5) * 34; y += hash(i * 17 + k, 109) * 24; g.lineTo(x, y); } g.stroke(); }
  });
  stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping;
  const s = { map: stoneTex, bumpMap: stoneTex, bumpScale: 2.5 };
  return {
    bell: std({ map: bronzeTex, color: 0xffffff, roughness: .62, metalness: .45, emissive: 0x0d0b08, bumpMap: bronzeTex, bumpScale: 3, side: THREE.DoubleSide }),
    carved: std({ ...s, color: 0x8f8b84, roughness: .92 }),
    marble: std({ ...s, color: 0xb9b6ae, roughness: .7 }),
    shade: std({ ...s, color: 0x3a3632, roughness: 1 }),
    linen: std({ map: cloth, roughness: 1, alphaTest: .5, side: THREE.DoubleSide }),
    soot: std({ color: 0x161210, roughness: .6 }),
  };
}

// campana: profilo con spessore, labbro sbeccato, ammaccature e uno squarcio a cuneo
export function bell({ put, m }, y, z) {
  const prof = [[1.0, .02], [1.13, .0], [1.14, .09], [1.02, .2], [.82, .52], [.68, .98], [.61, 1.36], [.52, 1.62], [.3, 1.75], [.0, 1.79]].map(([r, h]) => V2(r, h));
  const g = new THREE.LatheGeometry(prof, 96);
  warp(g, (v) => {
    const a = Math.atan2(v.x, v.z), low = Math.max(0, 1 - v.y / .45);
    const dent = 1 + (hash(Math.round(a * 6), Math.round(v.y * 6)) - .5) * .035 + Math.sin(a * 3 + v.y * 5) * .012;
    const chip = Math.pow(hash(Math.round(a * 15), 9), 6) * .2 + Math.max(0, 1 - Math.abs(a - 2.3) / .28) * .24 + Math.max(0, 1 - Math.abs(a + 1.1) / .16) * .14;
    v.x *= dent; v.z *= dent; v.y += chip * low;
  });
  // squarcio: tolgo i triangoli dentro un cuneo seghettato rivolto verso l'ingresso
  const n = g.toNonIndexed(), p = n.attributes.position, uv = n.attributes.uv, nr = n.attributes.normal, P = [], U = [], N = [];
  for (let i = 0; i < p.count; i += 3) {
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const a = Math.atan2(cx, cz), jag = Math.sin(cy * 19) * .06 + Math.sin(cy * 41) * .03;
    if (cy < 1.0 && Math.abs(a - .5 - jag) < .15 * (1 - cy / 1.0) + .006) continue;
    for (let k = i; k < i + 3; k++) { P.push(p.getX(k), p.getY(k), p.getZ(k)); U.push(uv.getX(k), uv.getY(k)); N.push(nr.getX(k), nr.getY(k), nr.getZ(k)); }
  }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  put(m.bell, out, 0, y, z);
  for (const [r, h] of [[.86, .42], [.63, 1.28]]) put(m.bell, new THREE.TorusGeometry(r, .022, 5, 48), 0, y + h, z, Math.PI / 2);
}

// basamento in pietra lavorata: zoccolo, cornici, fusto con specchiature scavate
export function plinth({ box, put, meterUv, m }, h, w, mat = m.carved) {
  const slab = (s, th, y) => box(mat, s, th, s, 0, y + th / 2, 0);
  slab(w * 1.3, h * .09, 0); slab(w * 1.14, h * .06, h * .09); slab(w, h * .68, h * .15); slab(w * 1.16, h * .06, h * .83); slab(w * 1.3, h * .07, h * .89); slab(w * 1.16, h * .04, h * .96);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, d = w / 2 + .002, at = (x, y) => [Math.cos(a) * x + Math.sin(a) * d, y, -Math.sin(a) * x + Math.cos(a) * d];
    put(m.shade, new THREE.PlaneGeometry(w * .62, h * .46), ...at(0, h * .49), 0, a, 0);
    for (const s of [-1, 1]) { box(mat, w * .08, h * .52, .035, ...at(s * w * .34, h * .49), 0, a, 0); box(mat, w * .76, h * .035, .035, ...at(0, h * .49 + s * h * .25), 0, a, 0); }
  }
}

// statua velata senza testa: panneggio a pieghe, braccia raccolte, collo spezzato
export function statue(K) {
  const { put, m } = K; plinth(K, .86, .5);
  const body = new THREE.LatheGeometry([[.0, .0], [.3, .0], [.29, .06], [.245, .3], [.215, .62], [.19, .84], [.215, 1.02], [.25, 1.18], [.235, 1.27], [.12, 1.34], [.085, 1.42], [.0, 1.4]].map(([r, y]) => V2(r, y)), 72);
  warp(body, (v) => {
    const a = Math.atan2(v.x, v.z), skirt = 1 - THREE.MathUtils.smoothstep(v.y, .55, 1.15);
    const fold = 1 + (Math.sin(a * 11 + v.y * 3) * .11 + Math.sin(a * 23 - v.y * 7) * .045) * skirt + Math.sin(a * 7 + v.y * 14) * .035 * (1 - skirt);
    v.x *= fold; v.z *= fold * .74;
    if (v.y > 1.36) v.y += (hash(Math.round(a * 5), 3) - .5) * .07;   // frattura del collo
  });
  put(m.marble, body, 0, .86, 0);
  const tube = (pts, r) => put(m.marble, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 18, r, 9), 0, .86, 0);
  for (const s of [-1, 1]) { tube([[s * .22, 1.2, 0], [s * .275, .95, .03], [s * .17, .86, .17], [s * .02, .99, .2]], .058); put(m.marble, new THREE.SphereGeometry(.082, 14, 10), s * .2, .86 + 1.19, 0); put(m.marble, new THREE.SphereGeometry(.04, 10, 8), s * .022, .86 + 1.01, .205); }
  // manto che scende dalle spalle e stola in diagonale
  tube([[-.19, 1.24, .07], [-.02, 1.08, .19], [.13, .78, .17], [.19, .34, .2], [.2, .04, .24]], .032);
  tube([[.19, 1.25, -.06], [0, 1.14, -.19], [-.14, .7, -.19], [-.18, .05, -.24]], .045);
}

// nicchia di legno gotica con la santa in piccolo (profonda, non dipinta)
export function niche({ box, put, beam, m, wood }) {
  box(m.soot, .86, 1.3, .04, 0, .65, .02);
  for (const s of [-1, 1]) { box(wood, .1, 1.3, .28, s * .47, .65, .14); beam(new THREE.Vector3(s * .5, 1.28, .26), new THREE.Vector3(0, 1.86, .26), .1, wood); beam(new THREE.Vector3(s * .42, 1.0, .25), new THREE.Vector3(0, 1.45, .25), .06, wood); put(wood, new THREE.ConeGeometry(.055, .34, 6), s * .47, 1.52, .26); box(wood, .08, .2, .2, s * .36, -.14, .1, .6); }
  box(wood, 1.14, .12, .42, 0, -.02, .2); box(wood, .96, .07, .32, 0, -.11, .15); box(wood, 1.04, .07, .32, 0, 1.29, .15);
  put(wood, new THREE.ConeGeometry(.05, .26, 6), 0, 1.97, .24);
  const saint = new THREE.LatheGeometry([[.0, 0], [.17, 0], [.13, .2], [.1, .45], [.085, .58], [.12, .7], [.11, .76], [.04, .81], [.0, .8]].map(([r, y]) => V2(r, y)), 28);
  put(m.marble, warp(saint, (v) => { const a = Math.atan2(v.x, v.z), f = 1 + Math.sin(a * 9 + v.y * 6) * .1; v.x *= f; v.z *= f * .7; }), 0, .06, .18);
}

// altare: zoccolo, specchiature ad arco scavate, colonnine, mensa sporgente, tovaglia a pieghe strappata, crocifisso caduto
export function altar({ box, cyl, put, meterUv, candle, m, wood }) {
  box(m.carved, 2.75, .1, 1.0, 0, .05, 0); box(m.carved, 2.55, .1, .88, 0, .15, 0);
  box(m.shade, 2.3, .72, .6, 0, .56, -.02);
  const face = new THREE.Shape(); face.moveTo(-1.18, 0); face.lineTo(1.18, 0); face.lineTo(1.18, .72); face.lineTo(-1.18, .72); face.closePath();
  for (const x of [-.76, 0, .76]) { const o = new THREE.Path(); o.moveTo(x - .24, .09); o.lineTo(x - .24, .42); o.quadraticCurveTo(x - .22, .58, x, .66); o.quadraticCurveTo(x + .22, .58, x + .24, .42); o.lineTo(x + .24, .09); o.closePath(); face.holes.push(o); }
  put(m.carved, meterUv(new THREE.ExtrudeGeometry(face, { depth: .09, bevelEnabled: true, bevelSize: .018, bevelThickness: .018, bevelSegments: 1 }), 1.3), 0, .2, .3);
  for (const x of [-.76, 0, .76]) { put(m.carved, new THREE.TorusGeometry(.11, .022, 6, 20), x, .56, .32); box(m.marble, .04, .34, .035, x, .48, .31); box(m.marble, .2, .04, .035, x, .55, .31); }
  for (const x of [-1.14, -.38, .38, 1.14]) { cyl(m.marble, .055, .065, .6, x, .54, .42, 12); for (const [y, r] of [[.23, .09], [.29, .075], [.85, .075], [.9, .095]]) cyl(m.marble, r, r, .05, x, y, .42, 12); }
  for (const s of [-1, 1]) box(m.carved, .12, .72, .78, s * 1.18, .56, 0);
  box(m.carved, 2.55, .07, .92, 0, .955, 0); box(m.marble, 2.74, .1, 1.04, 0, 1.04, 0);
  // tovaglia: stesa sul piano e caduta davanti, con pieghe
  const top = new THREE.PlaneGeometry(1.25, 1.02, 40, 12); top.rotateX(-Math.PI / 2);
  put(m.linen, warp(top, (v) => { v.y = .006 + Math.abs(Math.sin(v.x * 17 + v.z * 4)) * .016; }), .12, 1.092, .005);
  const uv = top.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, .5 + uv.getY(i) * .5);
  const drop = new THREE.PlaneGeometry(1.25, .66, 48, 10);
  put(m.linen, warp(drop, (v) => { const k = .5 - v.y / .66; v.z = Math.sin(v.x * 19) * .045 * k + Math.sin(v.x * 7 + 1) * .03 * k; v.y -= Math.sin(v.x * 5) * .05 * k; }), .12, .765, .54);
  // ceri colati, neri e di cera, e crocifisso di legno rovesciato
  for (const [x, z, h, black] of [[-1.15, .12, .3, 1], [-.98, -.18, .46, 0], [-.82, .2, .18, 0], [.92, -.14, .5, 1], [1.12, .16, .34, 0], [1.22, -.26, .22, 0]]) {
    cyl(black ? m.soot : m.marble, .055, .085, .05, x, 1.115, z, 9); candle(x, 1.11, z, h);
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + x, len = .06 + hash(i, x) * .14; cyl(black ? m.soot : m.marble, .012, .016, len, x + Math.cos(a) * .034, 1.11 + h - len / 2, z + Math.sin(a) * .034, 5); }
  }
  box(wood, .62, .045, .07, -.1, 1.14, .06, 0, .42, .03); box(wood, .07, .05, .3, .02, 1.145, .02, 0, .42, 0);
  cyl(m.soot, .018, .018, .2, -.1, 1.18, .06, 6, 0, .42, Math.PI / 2);
  box(wood, .34, .07, .26, -.52, 1.13, .05, 0, -.35, 0); box(m.linen, .3, .025, .23, -.52, 1.17, .05, 0, -.35, 0);
}

// sassi e conci caduti: forme irregolari, non solidi regolari
export function rock({ put, meterUv, m }, x, y, z, r, seed) {
  const g = new THREE.BoxGeometry(r * 2, r * 1.3, r * 1.6, 3, 3, 3);
  warp(g, (v) => { const k = Math.round(v.x * 31) + Math.round(v.y * 57) * 3 + Math.round(v.z * 43) * 7; v.multiplyScalar(.72 + hash(k, seed) * .45); });
  put(m.carved, meterUv(g, 1.1), x, y, z, (hash(seed, 1) - .5) * .7, seed * 1.9, (hash(seed, 2) - .5) * .7);
}
