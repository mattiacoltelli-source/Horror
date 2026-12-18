// Sporco sul pavimento della cappella, solo per la cinematica: le lastre sono uguali e a griglia, e dall'alto si vede.
// Un'unica tavola trasparente con macchie, ombre ai muri e crepe disegnate su canvas (nessun file, nessun shader nuovo).
import * as THREE from 'three';

const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function createFloorGrime({ x0 = -22, x1 = 22, z0 = -872, z1 = -800, y = .045, hole = null, low = false, seed = 7 } = {}) {
  const W = x1 - x0, L = z1 - z0, PX = low ? 6 : 10;            // pixel per metro
  const cw = Math.round(W * PX), ch = Math.round(L * PX), r = rng(seed);
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const g = cv.getContext('2d');
  const px = (x) => (x - x0) * PX, pz = (z) => (z - z0) * PX;   // la riga 0 del canvas e' z0 (la tavola ruotata mostra il lato alto verso -z)
  const blot = (x, yy, rad, a, rgb) => { const gr = g.createRadialGradient(x, yy, 0, x, yy, rad); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(.55, `rgba(${rgb},${a * .45})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(x - rad, yy - rad, rad * 2, rad * 2); };
  // 1) ombre ai bordi: i muri e gli angoli sporcano di piu'
  for (const [x, yy, w, h] of [[0, 0, cw, 5 * PX], [0, ch - 5 * PX, cw, 5 * PX]]) { const gr = g.createLinearGradient(0, yy, 0, yy + (yy ? h : h)); const top = !yy; gr.addColorStop(top ? 0 : 1, 'rgba(4,3,3,.6)'); gr.addColorStop(top ? 1 : 0, 'rgba(6,5,4,0)'); g.fillStyle = gr; g.fillRect(x, yy, w, h); }
  for (const left of [true, false]) { const gr = g.createLinearGradient(left ? 0 : cw, 0, left ? 6 * PX : cw - 6 * PX, 0); gr.addColorStop(0, 'rgba(4,3,3,.55)'); gr.addColorStop(1, 'rgba(6,5,4,0)'); g.fillStyle = gr; g.fillRect(left ? 0 : cw - 6 * PX, 0, 6 * PX, ch); }
  // 2) chiazze grandi e basse: rompono la ripetizione delle lastre (le lastre sono 5,5 x 4,5 m)
  for (let i = 0; i < 46; i++) blot(r() * cw, r() * ch, (3 + r() * 9) * PX, .12 + r() * .3, r() < .8 ? '6,5,4' : '26,10,7');
  // 3) macchie piu' piccole e scure (umidita', fuliggine)
  for (let i = 0; i < 150; i++) blot(r() * cw, r() * ch, (.5 + r() * 2.2) * PX, .14 + r() * .3, '4,3,3');
  // 4) crepe: camminate casuali che si biforcano, ben visibili da lontano ma sottili
  g.lineCap = 'round'; g.lineJoin = 'round';
  const crack = (x, yy, ang, len, w, a) => {
    g.strokeStyle = `rgba(2,2,2,${a})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, yy);
    for (let s = 0; s < len; s++) { ang += (r() - .5) * .7; x += Math.cos(ang) * PX * .45; yy += Math.sin(ang) * PX * .45; g.lineTo(x, yy); if (r() < .035 && w > .9) { g.stroke(); crack(x, yy, ang + (r() < .5 ? -1 : 1) * (.5 + r() * .6), len * .4 | 0, w * .65, a * .85); g.strokeStyle = `rgba(2,2,2,${a})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, yy); } }
    g.stroke();
  };
  for (let i = 0; i < 24; i++) crack(r() * cw, r() * ch, r() * Math.PI * 2, 40 + r() * 90 | 0, (.8 + r() * 1.4) * PX / 8, .5 + r() * .3);
  // 5) il sigillo (e quello che brilla intorno) resta pulito
  if (hole) { const x = px(hole.x), yy = pz(hole.z), rad = hole.r * PX; g.globalCompositeOperation = 'destination-out'; const gr = g.createRadialGradient(x, yy, rad * .55, x, yy, rad); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, yy - rad, rad * 2, rad * 2); g.globalCompositeOperation = 'source-over'; }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = low ? 2 : 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, opacity: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W, L), mat); mesh.rotation.x = -Math.PI / 2; mesh.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  mesh.name = 'cappella-sporco-pavimento'; mesh.renderOrder = 2; mesh.frustumCulled = false;
  return { mesh, set opacity(v) { mat.opacity = v; mesh.visible = v > .004; }, get opacity() { return mat.opacity; }, dispose() { tex.dispose(); mat.dispose(); mesh.geometry.dispose(); } };
}
