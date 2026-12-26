// Materiali PBR dai set di texture in assets/tex (color sRGB, normal GL, ORM = AO/Rough/Metal).
import * as THREE from 'three';
import { wetFloor } from './wet-floor.js';
import { sootWall } from './soot-wall.js';

const loader = new THREE.TextureLoader();
const pendingImages = [];
export const materialsReady = () => Promise.all(pendingImages);
let aniso = 4;
export function setAnisotropy(n) { aniso = n; }

function tex(url, srgb) {
  let done;
  pendingImages.push(new Promise(resolve => { done = resolve; }));
  const t = loader.load(url, done, undefined, done);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// tile = dimensioni in metri di una ripetizione della texture (U, V)
export const TILES = {
  brick: [2.1, 1.05],
  stone: [1.8, 1.8],
  floorA: [1.6, 1.6],
  cwall: [2.2, 2.2],
  cpillar: [1.8, 1.8],
  cfloor: [2.4, 2.4],
  cceil: [2.8, 2.8],
  floorB: [1.6, 1.6],
  rust: [1.2, 1.2],
  mfloor: [1.9, 1.9],
  plaster: [2.3, 2.3],
  mceil: [3.1, 3.1],
  tstone: [3.0, 3.0],
  hfloor: [1.6, 1.6],
<<<<<<< Updated upstream
  bwall: [3.8, 3.8],
  bplank: [2.4, 2.4],
=======
  cwall: [4.4, 4.4],
  cfloor: [5, 5],
  cceil: [4.4, 4.4],
>>>>>>> Stashed changes
};

export function makeMaterials(base = 'assets/tex/') {
  const m = {};
  const set = (name, opts = {}) => {
    const mat = new THREE.MeshStandardMaterial({
      map: tex(`${base}${name}_c.jpg`, true),
      normalMap: tex(`${base}${name}_n.jpg`, false),
      roughnessMap: tex(`${base}${name}_orm.jpg`, false),
      aoMap: opts.noAO ? null : tex(`${base}${name}_orm.jpg`, false),
      metalnessMap: opts.metal ? tex(`${base}${name}_orm.jpg`, false) : null,
      roughness: opts.wet ?? 1,
      metalness: opts.metal ? 1 : 0,
      vertexColors: true,
      color: opts.tint ?? 0xffffff,
    });
    mat.normalScale.set(opts.nrm ?? 1.1, opts.nrm ?? 1.1);
    return mat;
  };
  m.brick = set('brick', { tint: 0xb9b2aa });
  m.stone = set('stone', { tint: 0x8c867f, nrm: 1.6 });
  m.floorA = set('floorA', { tint: 0xc0bcb4, nrm: 1.3, wet: 0.72 });
  // cantina: muro, pilastri, pavimento e soffitto propri (tools/make_cellar_textures.py); il resto del gioco non cambia
  m.cwall = set('cellar_wall', { tint: 0xe0d8d2, nrm: 1.3 });
  m.cpillar = set('cellar_pillar', { tint: 0xc4bdb6, nrm: 1.2 });
  m.cfloor = set('cellar_floor', { tint: 0xffffff, nrm: 1.2, wet: 0.74 });
  m.cceil = set('cellar_ceil', { tint: 0xe8e2da, nrm: 1.3 });
  m.floorB = set('floorB', { tint: 0xb8b2a8, nrm: 1.3, wet: 0.72 });
  m.rust = set('rust', { metal: true, noAO: true, tint: 0xd0c8c0, nrm: 1.0 });
  m.mfloor = wetFloor(set('wfloor', { tint: 0xe8ece2, nrm: 1.2 }));   // reparto e obitorio: piastrelle rotte, sporco e pozze
  m.plaster = set('plaster', { tint: 0xa8a49e, nrm: 1.3 });   // cantina (pilastri, arco): intonaco scrostato
  m.mceil = m.plaster.clone(); m.mceil.normalScale.set(.45, .45);   // soffitto dell'obitorio: stesso intonaco, rilievo piu' piatto
  m.tstone = m.stone.clone(); m.tstone.color.setHex(0xa3988a).multiplyScalar(2); m.tstone.normalScale.set(1.5, 1.5); sootWall(m.tstone);   // torre: la stessa pietra liscia dei soffitti, annerita (texture condivise); x2 = circa +50% di chiarezza a schermo
  m.tplaster = sootWall(m.plaster.clone());   // torre: intonaco rimasto sulle pietre
  const plain = (name, tint, nrm) => { const mat = new THREE.MeshStandardMaterial({ map: tex(`${base}${name}_c.jpg`, true), normalMap: tex(`${base}${name}_n.jpg`, false), roughness: .92, vertexColors: true, color: tint }); mat.normalScale.set(nrm, nrm); return mat; };
  m.bwall = plain('belfry_wall', 0xffffff, 1.2); m.bwall.color.setRGB(1.75, 1.85, 2.05);   // campanile: conci con le vene nere
  m.bplank = plain('belfry_planks', 0xffffff, 1); m.bplank.color.setRGB(1.35, 1.35, 1.4);   // campanile: assi chiodate (pavimento e tetto)
  m.hfloor = wetFloor(m.floorB.clone());   // sala della folla: stesso pavimento, con sporco e pozze (texture condivise)
  return m;
}
