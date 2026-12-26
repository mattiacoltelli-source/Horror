// Le mani in prima persona: fotografie ritagliate (assets/tex/mani), incollate davanti alla camera. Pistola, accetta e sfera dell'onda (?mani=0 torna alle armi 3D).
// Ogni foto e' agganciata al suo angolo in basso a destra, dove entra il braccio; la manica continua oltre l'angolo, cosi' ruotando non si vede il taglio.
import * as THREE from 'three';

// full: immagine intera; base: la foto originale dentro l'immagine (il suo angolo in basso a destra e' il perno); key: punto che serve (bocca della canna, palmo)
const DEF = {
  pistola: { full: [711, 1237], base: [451, 857], key: [135, 25], rear: [278, 207] },   // polso piegato; key: bocca della canna, rear: coda del carrello
  accetta: { full: [918, 1414], base: [658, 1034] },
  katana: { full: [905, 1358], base: [666, 998] },   // la katana di suor Agnese, strappata a tempo fermo
  coppa: { full: [926, 1171], base: [666, 791], key: [292, 339] },   // centro del palmo
  spinta: { full: [953, 1222], base: [693, 842], key: [299, 330] },
};
const D = .4, Z = new THREE.Vector3(0, 0, 1);

export function createHands(camera, names) {
  const loader = new THREE.TextureLoader(), loads = [], all = {}, lost = new Set();
  for (const n of names) {
    const { full: [fw, fh], base: [bw, bh], key = [0, 0], rear = key } = DEF[n];
    let map; loads.push(new Promise((done) => { map = loader.load(`./assets/tex/mani/${n}.webp`, done, undefined, () => { lost.add(n); done(); }); }));
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const g = new THREE.PlaneGeometry(fw / bw, fh / bw).translate(fw / bw / 2 - 1, bh / bw - fh / bw / 2, 0);   // 1 = larghezza della foto originale
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    m.name = 'mano-' + n; m.visible = false; m.frustumCulled = false; m.renderOrder = 10; camera.add(m);
    all[n] = { m, key: new THREE.Vector3((key[0] - bw) / bw, (bh - key[1]) / bw, 0), barrel: Math.atan2(rear[1] - key[1], key[0] - rear[0]) };
  }
  const half = () => { const hh = D * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2); return [hh * camera.aspect, hh]; }, size = (w, hw, hh) => Math.min(w * 2 * hw, w * 1.1 * hh), v = new THREE.Vector3();
  const H = {
    ready: Promise.all(loads), roots: Object.values(all).map((a) => a.m),
    ok: () => lost.size === 0,   // se una foto non arriva si resta alle armi di prima
    // la bocca della canna in (mx,my) sullo schermo e la linea della canna che passa per il centro, cioe' per il mirino; dx,dy,rot: oscillazione e rinculo
    aim(n, { mx, my, w, dx = 0, dy = 0, rot = 0, light, warm }) {
      const a = all[n], [hw, hh] = half(), turn = Math.atan2(-my * hh, -mx * hw) - a.barrel;
      v.copy(a.key).multiplyScalar(size(w, hw, hh)).applyAxisAngle(Z, turn);
      H.show(n, { x: mx - v.x / hw + dx, y: my - v.y / hh + dy, w, rot: turn + rot, light, warm });
    },
    // x,y: dove sta il perno sullo schermo (-1..1); w: larghezza della foto rispetto allo schermo; light: quanta luce la prende; warm: riflesso caldo
    show(n, { x = 1, y = -1, w = .8, rot = 0, light = .2, warm = 0 } = {}) {
      const m = all[n].m, [hw, hh] = half();
      m.visible = !lost.has(n); m.position.set(x * hw, y * hh, -D); m.scale.setScalar(size(w, hw, hh)); m.rotation.z = rot;
      m.material.color.setRGB(light * (1 + warm * .45), light * (1 + warm * .15), light * (1 - warm * .2));
    },
    // il punto chiave nello spazio della camera (dopo show)
    point(n, out) { const { m, key } = all[n]; return out.copy(key).multiplyScalar(m.scale.x).applyAxisAngle(Z, m.rotation.z).add(m.position); },
    hide(n) { for (const k in all) if (!n || k === n) all[k].m.visible = false; },
  };
  return H;
}
