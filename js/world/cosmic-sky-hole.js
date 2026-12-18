// Un buco nero lontanissimo nel cielo del pianeta: presagio di quello della Cappella Impossibile.
// Una sola placca statica (una piccola texture disegnata una volta su canvas, nessuna lente, nessun calcolo per fotogramma).
// Stessa silhouette di quello grande: ombra nera, anello sottile, disco inclinato con la coda lunga e sottile ai lati.
import * as THREE from 'three';

export const COSMIC_HOLE = { azimuth: 24, elevation: 13, width: 9, height: 4.5 };   // gradi di cielo / unita' a raggio 42 (circa 12 gradi di larghezza: l'ombra ne copre meno di uno)

function paint(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); if (!x) return null;
  const k = w / 256, cx = w / 2, cy = h / 2, rs = 10.5 * k;   // raggio dell'ombra
  x.clearRect(0, 0, w, h);
  // alone caldo appena percepibile
  let g = x.createRadialGradient(cx, cy, rs * .8, cx, cy, rs * 5.5);
  g.addColorStop(0, 'rgba(255,150,70,.16)'); g.addColorStop(.5, 'rgba(200,90,35,.05)'); g.addColorStop(1, 'rgba(160,60,20,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.save(); x.translate(cx, cy); x.rotate(-.11);   // il disco e' leggermente inclinato, come visto dalla cappella
  // anello fotonico e disco "piegato" sopra e sotto l'ombra: archi sottili e caldi
  for (const [rr, lw, a] of [[1.12, 2 * k, .42], [1.34, 3.4 * k, .14]]) {
    x.beginPath(); x.arc(0, 0, rs * rr, 0, Math.PI * 2); x.lineWidth = lw; x.strokeStyle = 'rgba(255,196,120,' + a + ')'; x.stroke();
  }
  // ombra: nera e opaca, copre le stelle dietro
  g = x.createRadialGradient(0, 0, rs * .9, 0, 0, rs * 1.03); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.beginPath(); x.arc(0, 0, rs * 1.03, 0, Math.PI * 2); x.fill();
  // disco visto quasi di taglio: ellisse molto schiacciata, bianco-oro dentro, arancio poi ruggine verso le punte
  const L = w * .46;
  x.save(); x.scale(1, .07);
  g = x.createRadialGradient(0, 0, rs * .9, 0, 0, L);
  g.addColorStop(0, 'rgba(255,220,165,.8)'); g.addColorStop(.12, 'rgba(255,165,78,.72)'); g.addColorStop(.38, 'rgba(225,95,30,.45)'); g.addColorStop(.7, 'rgba(120,40,12,.2)'); g.addColorStop(1, 'rgba(80,25,8,0)');
  x.fillStyle = g; x.beginPath(); x.arc(0, 0, L, 0, Math.PI * 2); x.fill();
  x.restore();
  // filo luminoso al centro del disco, piu' vivo a sinistra (Doppler)
  g = x.createLinearGradient(-L, 0, L, 0); g.addColorStop(0, 'rgba(255,170,90,0)'); g.addColorStop(.3, 'rgba(255,190,110,.5)'); g.addColorStop(.5, 'rgba(255,220,165,.7)'); g.addColorStop(.7, 'rgba(255,170,95,.3)'); g.addColorStop(1, 'rgba(255,150,80,0)');
  x.fillStyle = g; x.fillRect(-L, -.8 * k, L * 2, 1.6 * k);
  x.restore();
  return c;
}

export function createCosmicSkyHole({ lowQuality = false } = {}) {
  if (typeof document === 'undefined') return null;
  const canvas = paint(lowQuality ? 128 : 256, lowQuality ? 64 : 128); if (!canvas) return null;
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = false; map.minFilter = map.magFilter = THREE.LinearFilter; map.needsUpdate = true;
  const { azimuth, elevation, width, height } = COSMIC_HOLE, az = azimuth * Math.PI / 180, el = elevation * Math.PI / 180;
  const radial = new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)), right = new THREE.Vector3(-Math.sin(az), 0, Math.cos(az)), up = new THREE.Vector3().crossVectors(right, radial);
  const pos = [], uv = [], col = [];
  for (const [sx, sy, u, v] of [[-1, -1, 0, 0], [1, -1, 1, 0], [-1, 1, 0, 1], [1, 1, 1, 1]]) {
    const p = radial.clone().multiplyScalar(42).addScaledVector(right, sx * width / 2).addScaledVector(up, sy * height / 2);
    pos.push(p.x, p.y, p.z); uv.push(u, v); col.push(1, 1, 1);
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geometry.setIndex([0, 1, 2, 1, 3, 2]); geometry.computeBoundingSphere();
  // stesse opzioni della placca dei pianeti: stesso programma shader, nessuna compilazione in piu'
  const material = new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: true, opacity: 1, alphaTest: .003, depthWrite: false, depthTest: true, fog: false, toneMapped: false });
  const mesh = new THREE.Mesh(geometry, material); mesh.name = 'cosmo-buco-nero-lontano'; mesh.renderOrder = -8; mesh.frustumCulled = false;
  mesh.userData.texture = map;
  return mesh;
}
