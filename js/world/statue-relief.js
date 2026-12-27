// Statue vere da un'immagine: la sagoma dipinta gonfiata a tutto tondo (davanti e dietro) con la mappa del volume
// preparata a parte (assets/tex/statue/NOME_d.png: R = faccia davanti, G = dietro, B = sagoma). Niente modelli da scaricare.
import * as THREE from 'three';

const BASE = 'assets/tex/statue/', ZMAX = .30, DW = 128, DH = 256;

// texture + volume; la forma (aspect, campioni) arriva in ready. Se il file manca, ready si risolve con null e la statua non si vede.
export function loadStatue(name) {
  let done; const ready = new Promise((r) => { done = r; });
  const map = new THREE.TextureLoader().load(BASE + name + '.webp', () => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = DW; c.height = DH;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
      done({ aspect: map.image.width / map.image.height, data: g.getImageData(0, 0, DW, DH).data });
    };
    img.onerror = () => done(null); img.src = BASE + name + '_d.png';
  }, undefined, () => done(null));
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return { map, ready };
}

// altezza h, base in y = 0, faccia verso +z. Il dietro ha meta' dettaglio ed e' piu' scuro.
export function statueGeometry({ aspect, data }, h, cols = 40, rows = 92) {
  const P = [], U = [], C = [], I = [], w = h * aspect;
  const at = (u, v, ch) => {
    const x = Math.min(DW - 1.001, Math.max(0, u * (DW - 1))), y = Math.min(DH - 1.001, Math.max(0, v * (DH - 1))), i = x | 0, j = y | 0, fx = x - i, fy = y - j;
    const p = (a, b) => data[(b * DW + a) * 4 + ch];
    return (p(i, j) * (1 - fx) + p(i + 1, j) * fx) * (1 - fy) + (p(i, j + 1) * (1 - fx) + p(i + 1, j + 1) * fx) * fy;
  };
  const face = (nx, ny, ch, shade, flip) => {
    const base = P.length / 3, du = .5 / nx, dv = .5 / ny;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx, v = j / ny;
      let z = at(u, v, ch) * 2; for (const [a, b] of [[du, 0], [-du, 0], [0, dv], [0, -dv]]) z += at(u + a, v + b, ch); z /= 6;   // toglie i gradini
      P.push((u - .5) * w, (1 - v) * h, (z / 255 - .5) * 2 * ZMAX * h); U.push(u, 1 - v); C.push(shade, shade, shade);
    }
    const solid = (i, j) => at(i / nx, j / ny, 2) > 40;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (!(solid(i, j) || solid(i + 1, j) || solid(i, j + 1) || solid(i + 1, j + 1) || solid(i + .5, j + .5))) continue;
      const a = base + j * (nx + 1) + i, b = a + nx + 1, c = a + 1, d = b + 1;
      if (flip) I.push(a, c, b, c, d, b); else I.push(a, b, c, c, b, d);
    }
  };
  face(cols, rows, 0, 1, false);
  face(Math.ceil(cols / 2), Math.ceil(rows / 2), 1, .55, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I); g.computeVertexNormals();
  return g;
}

export const statueMaterial = (map, { glow = .04, tint = 0xffffff } = {}) =>
  new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: new THREE.Color(glow, glow, glow), color: tint, alphaTest: .5, vertexColors: true });
