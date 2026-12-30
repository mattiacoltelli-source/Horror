// Gli oggetti che non sono file .glb: li costruisce il codice del gioco. Ogni voce: [id, nome, modulo, come si crea(modulo, ctx) -> Object3D | {group}]
import * as THREE from 'three';

// un pezzo del kit del villaggio (labs/patibolo): aspetta le texture prima di mostrarlo
async function villaggio(m, c, pezzo, opzioni) { const kit = m.createKit(); c.group.add(kit.piece(pezzo, opzioni)); await kit.ready; }

// un pezzo del quartiere bruciato, con le sue fiamme se ne ha
async function rudere(m, c, pezzo, opzioni) {
  const [{ createKit }, { createFuoco }] = await Promise.all([import('../patibolo/kit.js'), import('../patibolo/fuoco.js')]);
  const kit = createKit(), g = m.piece(kit, pezzo, opzioni); c.group.add(g); await kit.ready;
  const f = createFuoco(g.userData.fires, { kit }); c.group.add(f.group);
  return { update: (dt, t, camera) => { kit.tick(t); f.update(t, camera); } };
}

export const CODICE = [
  ['rosario', 'Rosario spezzato', 'world/rosary.js', (m, c) => m.createBrokenRosary(c.group, { x: 0, y: 0, z: 0 })],
  ['quadro-elettrico', 'Quadro elettrico', 'world/electrical-panel.js', (m, c) => m.createElectricalPanel(c.group, c.mats(), { x: 0, y: 1.4, z: 0 })],
  ['ascensore', 'Ascensore', 'world/elevator.js', (m, c) => m.createElevator({ group: c.group, mats: c.mats(), x: 0, z: 0 })],
  ['scolo', 'Grata di scolo', 'world/drain-grate.js', (m) => m.createDrainGrate()],
  ['leggio', 'Leggio rituale', 'world/ritual-lectern.js', (m, c) => m.createRitualLectern({ parent: c.group, stoneMap: c.tex('assets/tex/stone_c.jpg') })],
  ['statua-cappella', 'Statua della cappella', 'world/chapel-statue.js', (m, c) => m.createChapelStatue({ parent: c.group })],
  ['confessionale', 'Confessionale murato', 'world/architectural-reliquaries.js', (m, c) => m.createSealedConfessional({ parent: c.group })],
  ['nicchia', 'Nicchia votiva', 'world/architectural-reliquaries.js', (m, c) => m.createVotiveNiche({ parent: c.group })],
  ['sigillo', 'Sigillo proibito', 'world/forbidden-seal.js', (m, c) => m.createForbiddenSeal({ parent: c.group, position: [0, 1.4, 0], rotationY: 0 })],
  ['finestra', 'Finestra maledetta', 'world/cursed-window.js', (m, c) => m.createCursedWindow({ parent: c.group, stoneMaterial: c.stone() })],
  ['cornice-porta', 'Telaio di porta arrugginito', 'world/rusted-door-frame.js', (m, c) => m.createRustedDoorFrame({ width: 1.4, height: 2.4, material: c.mats().rust })],
  ['specchio', 'Cornice di specchio', 'world/mirror-frame.js', (m) => m.createMirrorFrame({ hx: .7, hy: 1 })],
  ['radiografia', 'Radiografia al muro', 'world/radiograph.js', (m, c) => m.createRadiograph(c.group, c.mats(), { x: 0, y: 1.4, z: 0, rotationY: 0 })],
  ['rilievo-mani', 'Rilievo: mani sigillate', 'world/sculpted-relief.js', (m, c) => m.createSculptedRelief({ parent: c.group, name: 'sealed-hands', x: 0, y: 1, z: 0 })],
  ['rilievo-lamento', 'Rilievo: il lamento', 'world/sculpted-relief.js', (m, c) => m.createSculptedRelief({ parent: c.group, name: 'sculpted-wailing', x: 0, y: 1, z: 0 })],
  ...['angelo', 'santo', 'senzatesta', 'suora'].map((n) => ['statua-' + n, 'Statua: ' + ({ angelo: 'angelo', santo: 'santo', senzatesta: 'senza testa', suora: 'suora' })[n], 'world/statue-relief.js', async (m) => { const s = m.loadStatue(n), d = await s.ready; return new THREE.Mesh(m.statueGeometry(d, 2), m.statueMaterial(s.map, { glow: .2 })); }]),
  ['occhio', 'Occhio che guarda', 'world/watching-eye.js', (m) => m.createEye({ R: .55 })],
  ['creatura-vetro', 'Creatura del vetro', 'world/glass-creature.js', (m) => m.createGlassCreature()],
  ['coro', 'Mostro del coro', 'world/coro-mostro.js', (m) => m.createMostro({ base: 'assets/' })],
  ['angelo-caduto', 'Angelo caduto', 'world/fallen-angel.js', (m, c) => {
    const r = m.createFallenAngel({ parent: c.group, position: [0, 0, 0], height: 3 });
    return { ...r, update: (dt, t, camera) => { if (r.phase === 'gone') r.reset(); r.update(dt, camera); } }; }],
  ['pacman', 'Pac-Man (la bestia)', 'world/pacman-beast.js', async (m, c) => {
    const r = await m.createPacmanBeast({ parent: c.group }); r.group.visible = true; r.U.uShow && (r.U.uShow.value = 1);
    return { ...r, update: (dt, t) => { r.U.uTime && (r.U.uTime.value = t); r.U.uJaw && (r.U.uJaw.value = .28 + .22 * Math.sin(t * 1.4)); } }; }],
  ['demone-pacman', 'Demone del Pac-Man', 'world/pacman-demon.js', async (m) => {
    const d = m.createPacmanDemon(); await d.ready; d.setFade(1); d.group.visible = true;
    return { group: d.group, update: (dt, t) => { d.setMouth(.3 + .22 * Math.sin(t * 1.4)); d.update(dt); } }; }],
  ['entita', 'Entità cosmica', 'world/cosmic-entity.js', async (m, c) => {
    const E = m.createCosmicEntity({ parent: c.group, base: 'assets/' }); await E.ready; E.setVisible(true); E.show(1, true);
    return { group: c.group, update: (dt, t, camera) => E.update(dt, camera, innerHeight) }; }],
  ['rose', 'Rosoni della cappella', 'world/chapel-roses.js', (m, c) => {
    const r = m.createChapelRoses({ parent: c.group, stoneMaterial: c.stone() });
    // ce ne sono due, uno per parete, a 44 m: si mostra solo quello di sinistra (e senza la luce colorata a terra)
    for (const o of c.group.children) {
      if (o.name === 'cappella-rosone-1' || o.name.includes('rosone-1')) o.visible = false;
      else if (o.name === 'cappella-trafori-rosoni') { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = g.attributes.position;
        for (const [n, at] of Object.entries(g.attributes)) { const out = []; for (let i = 0; i < p.count; i += 3) if (p.getX(i) < 0) for (let k = i; k < i + 3; k++) for (let j = 0; j < at.itemSize; j++) out.push(at.array[k * at.itemSize + j]);
          g.userData[n] = new at.array.constructor(out); }
        for (const [n, at] of Object.entries(g.attributes)) g.setAttribute(n, new at.constructor(g.userData[n], at.itemSize)); g.computeBoundingBox(); g.computeBoundingSphere(); o.geometry = g; }
      else if (o.name !== 'cappella-rosone-0') o.visible = false;
    }
    return r; }],
  ['portale', 'Portale a terra', 'world/portal.js', (m, c) => { const P = m.createPortal({ group: c.group, x: 0, z: 0 }); P.openIt(); return { group: c.group, update: (dt, t) => P.update(dt, t) }; }],
  ['patibolo', 'Patibolo con cappi', 'labs/patibolo/kit.js', (m, c) => villaggio(m, c, 'patibolo')],
  ['casa-graticcio', 'Casa a graticcio (tetto a punta)', 'labs/patibolo/kit.js', (m, c) => villaggio(m, c, 'casa', { w: 6, floors: 3, roof: 'gable', seed: 7, sides: [1, -1], lamp: 1 })],
  ['casa-lunga', 'Casa a graticcio (con abbaino)', 'labs/patibolo/kit.js', (m, c) => villaggio(m, c, 'casa', { w: 6.4, floors: 2, roof: 'side', seed: 11, awning: true, sides: [1, -1] })],
  ['lampione', 'Lampione di legno', 'labs/patibolo/kit.js', (m, c) => villaggio(m, c, 'lampione')],
  ['carro', 'Carro', 'labs/patibolo/kit.js', (m, c) => villaggio(m, c, 'carro')],
  ['botte', 'Botte', 'labs/patibolo/kit.js', (m, c) => villaggio(m, c, 'botte')],
  ['cassa', 'Cassa', 'labs/patibolo/kit.js', (m, c) => villaggio(m, c, 'cassa')],
  ['stendardo', 'Stendardo strappato', 'labs/patibolo/kit.js', (m, c) => villaggio(m, c, 'stendardo')],
  ['insegna-corvo', 'Insegna del corvo', 'labs/patibolo/kit.js', (m, c) => villaggio(m, c, 'insegna')],
  ['bando', 'Bando di condanna', 'labs/patibolo/kit.js', (m, c) => villaggio(m, c, 'bando')],
  ['patibolo-bruciato', 'Patibolo bruciato, mezzo crollato', 'labs/patibolo/rovine.js', (m, c) => rudere(m, c, 'patibolo-bruciato')],
  ['casa-rovina', 'Casa sventrata', 'labs/patibolo/rovine.js', (m, c) => rudere(m, c, 'casa', { seed: 2 })],
  ['casa-bruciata', 'Casa bruciata ancora in piedi', 'labs/patibolo/rovine.js', (m, c) => rudere(m, c, 'casa-in-piedi', { seed: 5, burning: true })],
  ['travi-ardenti', 'Travi che ardono', 'labs/patibolo/rovine.js', (m, c) => rudere(m, c, 'travi')],
  ['carro-sponde', 'Carro a sponde bruciato', 'labs/patibolo/rovine.js', (m, c) => rudere(m, c, 'carro-listelli')],
  ['braciere', 'Braciere di ferro', 'labs/patibolo/rovine.js', (m, c) => rudere(m, c, 'braciere')],
  ['catasta-in-fiamme', 'Botte e casse in fiamme', 'labs/patibolo/rovine.js', (m, c) => rudere(m, c, 'catasta')],
  ['trave-portante', 'Trave portante in fiamme', 'labs/patibolo/rovine.js', (m, c) => rudere(m, c, 'trave-portante')],
  ['casa-in-fiamme', 'Casa in fiamme', 'labs/patibolo/rovine.js', (m, c) => rudere(m, c, 'casa', { seed: 5, burning: true })],
  ['chiesa-rovina', 'Chiesa e torre in rovina', 'labs/patibolo/rovine.js', (m, c) => rudere(m, c, 'chiesa')],
  ['torre-rovina', 'Torre campanaria in rovina', 'labs/patibolo/rovine.js', (m, c) => rudere(m, c, 'torre')],
  ['arco-crollato', 'Arco crollato', 'labs/patibolo/rovine.js', (m, c) => rudere(m, c, 'arco')],
  ['campana-caduta', 'Campana caduta', 'labs/patibolo/rovine.js', (m, c) => rudere(m, c, 'campana')],
  ['carro-bruciato', 'Carro bruciato', 'labs/patibolo/rovine.js', (m, c) => rudere(m, c, 'carro')],
  ['botte-bruciata', 'Botte bruciata', 'labs/patibolo/rovine.js', (m, c) => rudere(m, c, 'botte')],
  ['macerie', 'Cumulo di macerie', 'labs/patibolo/rovine.js', (m, c) => rudere(m, c, 'macerie')],
];

// costruisce una voce e torna { object, tick(t, dt) }
export async function costruisci(voce, shared) {
  const [, , file, make] = voce, m = await import((file.startsWith('labs/') ? '../../' : '../../js/') + file), group = new THREE.Group();
  const ctx = { group, mats: () => shared.mats ??= shared.makeMaterials(), tex: (u) => { const t = new THREE.TextureLoader().load(u); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; },
    stone: () => shared.stone ??= new THREE.MeshStandardMaterial({ map: ctx.tex('assets/tex/stone_c.jpg'), roughness: .95 }) };
  let r = await make(m, ctx);
  if (r?.ready?.then) await r.ready;
  for (const o of [r, r?.group, r?.object, r?.mesh, r?.root]) if (o?.isObject3D && o !== group && !o.parent) group.add(o);
  const tick = (t, dt, camera) => { try { if (voce[0] === 'occhio') r.update(dt, { clock: t, camera }); else r?.update?.(dt, t, camera); } catch (_) {} };
  return { object: group, tick };
}
