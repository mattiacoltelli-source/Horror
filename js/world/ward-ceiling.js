// Controsoffitto del reparto: pannelli da ~57-67 cm, ognuno pescato da una griglia di 16 (assets/tex/wceil_*), girato a caso.
// Qualcuno e' imbarcato, qualcuno manca, due penzolano da un lato; dai buchi scendono cavi. Tutto in 2 mesh (pannelli, cavi).
import * as THREE from 'three';

const GRID = 4, INTACT = [0, 2, 5, 7, 8, 15, 13], STAINED = [1, 3, 4, 10, 11, 12, 14], HOLES = [6, 9];

export function createWardCeiling({ w, l, h, z0, lamps = [] }) {
  const group = new THREE.Group(); group.name = 'soffitto-reparto';
  let seed = 4127; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const nx = Math.round(w / .62), nz = Math.round(l / .62), sx = w / nx, sz = l / nz, Y = h - .02;
  const pos = [], uv = [], cables = [];
  const nearLamp = (x, z) => lamps.some(([lx, , lz]) => Math.hypot(lx - x, lz - z) < .95);
  // griglia n x n con quota f(u,v); (u,v) in 0..1 sul pannello
  const panel = (point, cell, turn, n = 1) => {
    const at = (u, v) => { let a = u, b = v; for (let k = 0; k < turn; k++) [a, b] = [b, 1 - a]; return [(cell % GRID + a) / GRID, 1 - (Math.floor(cell / GRID) + b) / GRID]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [a / n, b / n]);
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...point(...q[k])); uv.push(...at(...q[k])); }
    }
  };
  const missing = new Set();
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = -w / 2 + i * sx, z = z0 - j * sz, cx = x + sx / 2, cz = z - sz / 2, turn = Math.floor(rnd() * 4), r = rnd(), pick = rnd(), lit = nearLamp(cx, cz);
    const flat = (u, v) => [x + u * sx, Y, z - v * sz];
    const alone = ![[-1, 0], [0, -1], [-1, -1], [1, -1], [-2, 0], [0, -2]].some(([a, b]) => missing.has((i + a) + ',' + (j + b)));
    if (r < .085 && !lit && alone) {
      missing.add(i + ',' + j); panel(flat, HOLES[Math.floor(pick * 2)], turn % 2 * 2);
      const d0 = z0 - cz, free = d0 < 3.6 || (d0 > 12.5 && d0 < 13.3) || d0 > 16;   // lontano da data, frase, disegni e porte
      const hang = (i === 0 || i === nx - 1) && free ? rnd() : 1;   // solo contro il muro: in mezzo si cammina
      if (hang < .8) { const side = i ? 1 : -1, a = 1.2, ex = i ? x : x + sx;   // cerniera sul lato interno: il bordo del soffitto e' coperto dal rivestimento del muro
         panel((u, v) => { const d = u * sx; return [ex + side * (.03 + d * Math.cos(a)), Y - .01 - d * Math.sin(a), z - v * sz]; }, STAINED[Math.floor(pick * STAINED.length)], 0, 1); }
      const count = 1 + Math.floor(rnd() * 2.4); for (let c = 0; c < count; c++) {
        const ax = x + sx * (.2 + .6 * rnd()), az = z - sz * (.2 + .6 * rnd()), drop = .14 + rnd() * .34, bx = ax + (rnd() - .5) * .3, bz = az + (rnd() - .5) * .3;
        const back = rnd() < .45;   // cavo ad ansa oppure tagliato
        cables.push(new THREE.CatmullRomCurve3(back ? [new THREE.Vector3(ax, Y + .02, az), new THREE.Vector3((ax + bx) / 2, Y - drop * .8, (az + bz) / 2), new THREE.Vector3(bx, Y + .02, bz)] : [new THREE.Vector3(ax, Y + .02, az), new THREE.Vector3(ax + .02, Y - drop * .5, az), new THREE.Vector3(ax + (bx - ax) * .25, Y - drop, az + (bz - az) * .25)]));
      }
    } else if (r < .24 && !lit) {   // imbarcato dall'umidita'
      const sag = .025 + rnd() * .045; panel((u, v) => [x + u * sx, Y - sag * Math.sin(Math.PI * u) * Math.sin(Math.PI * v), z - v * sz], STAINED[Math.floor(pick * STAINED.length)], turn, 4);
    } else { const set = r < .52 ? STAINED : INTACT; panel(flat, set[Math.floor(pick * set.length)], turn); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) > 0) { n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); } }
  const loader = new THREE.TextureLoader(), tex = (s, srgb) => { const t = loader.load(`assets/tex/wceil_${s}.jpg`); t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const orm = tex('orm'), mat = new THREE.MeshStandardMaterial({ map: tex('c', true), normalMap: tex('n'), aoMap: orm, roughness: .9, metalness: 0, color: new THREE.Color(.68, .69, .66), side: THREE.DoubleSide });
  const panels = new THREE.Mesh(g, mat); panels.name = 'pannelli-controsoffitto'; group.add(panels);
  if (cables.length) {
    const tubes = cables.map((c) => new THREE.TubeGeometry(c, 7, .006, 4, false).toNonIndexed()), cp = [], cn = [];
    for (const t of tubes) { cp.push(...t.attributes.position.array); cn.push(...t.attributes.normal.array); t.dispose(); }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setAttribute('normal', new THREE.Float32BufferAttribute(cn, 3));
    const wires = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: 0x0c0b0a, roughness: .7, metalness: 0 })); wires.name = 'cavi-controsoffitto'; group.add(wires);
  }
  return group;
}
