import { createBakedLighting } from './world/baked-lighting.js';
import * as THREE from 'three';
import { P, PKEY, stopWhispers, whisperLine } from './personal.js';
import { createGazeDirector } from './gaze-director.js';
import { ENDINGS, CODA } from './narrative-copy.js';
import { createNarration } from './narration.js';
import { createNarrativeDirector } from './narrative-director.js';
import { GLTFLoader } from '../vendor/three/loaders/GLTFLoader.js';
import { makeMaterials, setAnisotropy, materialsReady } from './world/materials.js';
import { createVotiveNiche } from './world/architectural-reliquaries.js';
import { tunnelMaterials, lampReflections } from './world/tunnel-stone.js';
import { buildTunnel, LAMPS, W, Z_END, H0, SIDE_DOORS } from './world/tunnel.js';
import { ORGAN } from './world/organ-door.js';
import { createOrgan } from './events/organ.js';
import { DISTRICT } from './world/district-door.js';
import { createArchVeil } from './world/arch-veil.js';
import { createRealmPortal } from './events/realm-portal.js';
import { createRealmQuartiere } from './events/realm-quartiere.js';
import { createAbisso } from './events/abisso.js';
import { createSideFold } from './events/side-fold.js';
import { createLights } from './world/lights.js';
import { createControls } from './player/controls.js';
import { createPlayer } from './player/player.js';
import { createAudio } from './audio/audio.js';
import { createRats } from './events/rats.js';
import { createInstability } from './ui/instability.js';
import { createRgbShift } from './ui/rgbshift.js';
import { createScreenRipples } from './ui/screen-ripples.js';
import { createGlassEvent } from './events/glass.js';
import { createDoorEvent } from './events/door.js';
import { createScare } from './events/scare.js';
import { createEclisseDuello } from './events/eclisse-duello.js';
import { createEclissePass } from './ui/eclisse-pass.js';
import { createBladeCut } from './ui/blade-cut.js';
import { createHall } from './events/hall.js';
import { createChapelEpilogue } from './events/chapel-epilogue.js';
import { createCellar } from './events/cellar.js';
import { createTower } from './events/tower.js';
import { breakTunnel } from './world/tunnel-breaks.js';
import { createTunnelHands } from './world/tunnel-hands.js';
import { createDrainPresence } from './events/drain-presence.js';
import { createFlowDrain } from './events/drain-presence-flow.js';
import { createBreath } from './world/breath.js';
import { createSpaceFall } from './events/space.js';
import { createStory } from './story.js';
import { createDust } from './world/dust.js';
import { createTunnelMist } from './world/tunnel-mist.js';
import { createBoiaOpening, START } from './events/boia-opening.js';
import { decorTunnel, decorReady } from './world/decor.js';
import { createWarehouse } from './events/warehouse.js';
import { sharedCelestial } from './world/shared-celestial.js';
import { createMorgue } from './events/morgue.js';
import { createImpossibleChapel } from './events/chapel.js';
import { createAssetManager, cloneAssetModel } from './asset-manager.js';
import { decorateRoom } from './world/room-details.js';
import { createWard } from './events/ward.js';
import { createAmbient } from './events/ambient.js';
import { firstDraw } from './render/first-draw.js';
import { createNotes, createNoteState } from './events/notes.js';
import { createCombat } from './events/combat.js';
import { QUALITY as QD, chooseQuality, createAdaptiveResolution } from './render/quality.js';
import { updateVisibleWorldMatrices, createScenePreparation } from './render/scene.js';

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);

// ---------- renderer ----------
const canvas = $('gl');
// QUALITA' GRAFICA: alta / media / bassa. Scelta dal menu iniziale e ricordata sul telefono; se manca, si sceglie da soli dalla potenza dichiarata del dispositivo (memoria, core).
// Se i frame calano durante la partita il gioco abbassa da solo la risoluzione (solo per quella partita).
const QK = 'ng_quality';
let QUAL; try { QUAL = localStorage.getItem(QK); } catch (_) {}
QUAL = chooseQuality(QUAL, { touch: navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches, memory: navigator.deviceMemory, cores: navigator.hardwareConcurrency });
globalThis.__quality = QUAL; if (QUAL === 'low') globalThis.__lowQ = true;   // bassa: niente arredo modulare (tubi, cavi, recinzioni), specchio piu' piccolo
const QC = QD[QUAL];
const renderer = new THREE.WebGLRenderer({ canvas, antialias: QC.aa && devicePixelRatio < 2, powerPreference: QUAL === 'low' ? 'default' : 'high-performance', alpha: false });
// Shader diagnostics force driver synchronization; retain them in visual QA.
renderer.debug.checkShaderErrors = q.has('debug');
let pr = Math.min(devicePixelRatio || 1, QC.pr);
renderer.setPixelRatio(pr);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;
setAnisotropy(Math.min(QC.an, renderer.capabilities.getMaxAnisotropy()));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.FogExp2(0x030405, 0.085);
const camera = new THREE.PerspectiveCamera(68, 9 / 16, 0.05, 60);
const gaze = createGazeDirector(camera);
const adaptiveResolution = createAdaptiveResolution(pr);
const assets = createAssetManager({ scene, loadingManager: THREE.DefaultLoadingManager });
const prepareRaw = createScenePreparation(renderer, scene, camera, { firstDraw });
const prepareScene = options => assets.protect(() => prepareRaw(options));

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = camera.userData.baseFov = w / h < 0.8 ? 68 : 58;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ---------- mondo ----------
const mats = makeMaterials();
const tunnelMats = tunnelMaterials(mats), tunnelG = buildTunnel(tunnelMats); scene.add(tunnelG);
tunnelG.userData.breaks = breakTunnel({ group: tunnelG, material: tunnelMats.plasterBreak, wallMaterial: tunnelMats.brick, W, H0, low: QUAL === 'low' }); decorTunnel(tunnelG);
const votiveNiche=createVotiveNiche({parent:tunnelG,low:QUAL==='low'});
const tunnelMist = createTunnelMist({ lamps: LAMPS, reduced: matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, lowQuality: QUAL === 'low' }); tunnelG.add(tunnelMist.mesh);

// riflessi: panorama scurito come environment (leggero, solo per metallo/umido)
const environmentReady = new Promise(resolve => new THREE.TextureLoader().load('assets/tex/bath_bg.jpg', (t) => {
  t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromEquirectangular(t).texture; scene.environmentIntensity = 0.18;
  pm.dispose();
  resolve();
}, undefined, () => resolve()));

const lights = createLights(scene, camera);
const tunnelBake=lights.registerBaked(createBakedLighting({root:tunnelG,bounds:[-W,W,Z_END,3],height:H0+W,lamps:LAMPS.map(z=>[0,2.95,z]),color:0xaec8ff,strength:.34}));tunnelBake.install(tunnelG);tunnelG.userData.bakedLighting=tunnelBake.status;
LAMPS.forEach((z,i)=>lampReflections.uTnLamp.value[i].set(0,2.95,z));lampReflections.uTnLevel.value=tunnelBake.levels.value;lampReflections.uTnTint.value=tunnelBake.tint.value;   // le pozze specchiano le lampade
const dust = createDust(camera);
const audio = createAudio();
const controls = createControls();
const player = createPlayer(camera, controls, audio);
let presenza = null;   // prova: qualcosa ti segue nel tunnel, solo con ?presenza=1
if (new URLSearchParams(location.search).get('presenza') === '1') import('./events/presenza.js').then(m => { presenza = m.createPresenza({ scene, camera, player, audio }); }).catch(e => console.warn('presenza', e));
const rats = createRats({ camera, player, audio });
const instab = createInstability(audio);
const rgbShift = createRgbShift(renderer);
const bladeCutPass = createBladeCut(renderer);   // il fendente finale: solo in quei decimi di secondo
const eclissePass = createEclissePass(renderer);   // il filtro del duello a tempo fermo: solo mentre dura
const screenRipples = createScreenRipples(renderer);   // onde d'acqua sullo schermo (disegno del Pac-Man): costa solo mentre ci sono onde vive

// ---------- oggetti di scena ----------
const gl = new GLTFLoader();
const initialResources = [];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let tunnelHands = null;   // le mani nella parete sotto la seconda lampada
initialResources.push(createTunnelHands({ tunnel: tunnelG, bricks: tunnelG.children.find(o => o.isMesh && o.material.map === tunnelMats.brick.map).material, lamp: () => lights.lamps[1], low: QUAL === 'low' }).then(h => { tunnelHands = h; }).catch(error => console.warn('Tunnel hands unavailable', error)));
let opening = null;   // il Boia ad aspettarti in apertura, solo quando si comincia dall'inizio (?boia=0 lo spegne)
{ const p = new URLSearchParams(location.search); if (!p.get('start') && p.get('boia') !== '0') { const o = createBoiaOpening({ scene, player, lights, audio }); initialResources.push(o.ready.then(() => { opening = o; }).catch(error => { o.hide(); console.warn('Boia opening unavailable', error); })); } }
function normalize(obj, h) {
  const b = new THREE.Box3().setFromObject(obj), s = h / (b.max.y - b.min.y);
  obj.scale.multiplyScalar(s); b.setFromObject(obj);
  const c = b.getCenter(new THREE.Vector3()); obj.position.sub(new THREE.Vector3(c.x, b.min.y, c.z));
  const g = new THREE.Group(); g.add(obj); return g;
}
function place(url, h, x, y, z, ry, cb) {
  const source=assets.cached(url,()=>new Promise((resolve,reject)=>gl.load(url,g=>resolve(g.scene),undefined,reject)));
  initialResources.push(source.then(model=>{
    // These static props share geometry/textures. Each lamp still clones its
    // emissive material below, so its independent animation remains intact.
    const o=normalize(cloneAssetModel(model),h);o.position.set(x,y,z);o.rotation.y=ry;
    o.traverse(m=>{if(m.isMesh)m.material.envMapIntensity=.6;});scene.add(o);cb?.(o);
  }).catch(error=>console.warn(url,error)));
}
// lampade a gabbia appese alla volta
LAMPS.forEach((z, i) => place('assets/models/lamp.glb', 0.32, 0, H0 + W - 0.62, z, 0, (o) => {
  const emis = []; o.traverse((m) => { if (m.isMesh && m.material.emissive) { m.material = m.material.clone(); m.material.emissive.set(0xcfe0ff); emis.push(m.material); } });
  o.userData.setGlow = (l) => emis.forEach((m) => (m.emissiveIntensity = 2.4 * l));
  lights.lamps[i].mesh = o;
  // le catenelle del modello arrivano fino alla volta: si allunga solo la sospensione (il corpo resta dov'e', gli attacchi salgono interi)
  o.updateMatrixWorld(true);
  const manca = H0 + Math.sqrt(W * W - 0.125 * 0.125) + 0.005 - new THREE.Box3().setFromObject(o).max.y;
  o.traverse((m) => {
    if (!m.isMesh) return;
    m.geometry = m.geometry.clone(); m.geometry.computeBoundingBox();
    const p = m.geometry.attributes.position, { min, max } = m.geometry.boundingBox, h = max.y - min.y;
    const corpo = min.y + 0.2 * h, attacchi = max.y - 0.05 * h, su = manca / m.getWorldScale(new THREE.Vector3()).y;
    for (let j = 0; j < p.count; j++) { const y = p.getY(j); if (y > corpo) p.setY(j, y + su * Math.min(1, (y - corpo) / (attacchi - corpo))); }
    m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere();
  });
}));
place('assets/models/slamp2.glb', 0.9, 1.15, 1.55, -18.4, -Math.PI / 2); place('assets/models/slamp2.glb', 0.9, 1.15, 1.55, -43, -Math.PI / 2);
place('assets/models/can.glb', 0.12, -0.7, 0, -4.5, 0.6);
place('assets/models/can.glb', 0.12, 0.55, 0, -29, 2.1);
place('assets/models/tank.glb', 0.55, -W + 0.3, 0, -36, 0.3);
place('assets/models/rim.glb', 0.5, 0.75, 0, -41, 1.2);
place('assets/models/cam.glb', 0.3, -W + 0.12, 2.0, -12, Math.PI - 0.55);   // punta avanti nel corridoio, leggermente verso il centro: guarda alle spalle chi l'ha appena superata

// ---------- evento ----------
const glassEvent = createGlassEvent({ scene, renderer, camera, player, audio, lights, instab });
const drainOptions = { scene, tunnel: tunnelG, player, lights, audio, glass: glassEvent,
  isActive: () => story?.current() === 'tunnel' && !story.busy() && tunnelG.visible && !dawn?.active,
  reduced: matchMedia('(prefers-reduced-motion: reduce)').matches };
// Il fumo si muove nel tunnel (materia viva). ?fumo=orig o "riduci movimento": la versione precedente, ferma alla grata.
const drainPresence = new URLSearchParams(location.search).get('fumo') === 'orig' || drainOptions.reduced
  ? createDrainPresence(drainOptions) : createFlowDrain({ ...drainOptions, lowQuality: QUAL === 'low' });
// Approved in Laya; the exact same flow now applies to every version.
const drainFlowReady = import('./events/drain-presence-laya.js')
  .then(({refineLayaDrain})=>refineLayaDrain(drainPresence))
  .catch(error=>console.warn('Smoke flow unavailable; keeping the original effect',error));
// Aspetto del mostro del tunnel scelto nel Creature Lab (js/events/creature-saved.js). ?mostro=orig: l'aspetto originale. Solo il fumo "materia viva" (la versione ferma non ha le patch).
const drainTuneReady = drainPresence.engine === 'flow-2' && q.get('mostro') !== 'orig'
  ? drainFlowReady.then(() => Promise.all([import('./events/creature-tuning.js'), import('./events/creature-saved.js')]))
    .then(([t, c]) => t.applyCreatureConfig(drainPresence, c.TUNNEL_MONSTER))
    .then(r => { if (!r.ok) console.warn('Tunnel monster config rejected; keeping the original', r.error); })
    .catch(error => console.warn('Tunnel monster config unavailable; keeping the original', error))
  : Promise.resolve();
// Corpo di fumo volumetrico (ray marching): nel tunnel resta spento (l'utente preferisce il fumo di prima); ?fumo=volume per provarlo.
const drainVolumeReady = q.get('fumo') === 'volume'
  ? drainTuneReady.then(() => import('./events/smoke-volume.js')).then((m) => m.installSmokeVolume(drainPresence, { low: QUAL === 'low' }))
    .catch((error) => console.warn('Volumetric smoke unavailable; keeping the current smoke', error))
  : drainTuneReady;
// Mostro del tunnel: occhi di fuoco, fratture e fumo cinematografico approvati nella versione Alice, ora uguali in tutte le versioni
import('./events/portal-eyes.js').then(m => m.upgradeTunnelEyes(drainPresence)).catch(error => console.warn('Fire eyes unavailable; keeping the original eyes', error));
// Sala della folla: il portale con le creature di fumo (approvato in Alice) vale per tutte le versioni; ?sala=orig o "riduci movimento" restano sull'evento originale.
const hallPortalOn = q.get('sala') !== 'orig' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
let hallPortalModule = null, hallPacmanModule = null, hallEclipseModule = null, hallCombatModule = null;
const hallEclipseOn = hallPortalOn && q.get('pacman') !== '0' && q.get('eclissi') !== '0';   // il soffitto si apre e il Pac-Man e' un'eclissi nel cielo (approvato in Alice, ora in tutte le versioni; ?eclissi=0: la sequenza precedente)
const hallPacmanOn = hallPortalOn && q.get('pacman') !== '0';   // Pac-Man da disegnare nella sala della folla (approvato in Alice, ora in tutte le versioni; ?pacman=0 lo spegne)
const hallCombatOn = hallEclipseOn && q.get('lotta') !== '0';   // prima del Pac-Man, tre colpi da schivare con il dito (tutte le versioni; ?lotta=0 lo spegne)
// Aspetto della folla scelto nel Creature Lab (js/events/creature-saved.js, HALL_CROWD). ?mostro=orig: aspetto originale. I moduli si caricano prima, cosi' l'applicazione e' sincrona e avviene prima di prepare().
let hallTune = null;
// La nube con gli occhi al posto delle figure nella sala: per ora solo Alice (?nube=0 le figure di prima, ?nube=1 per provarla altrove).
let hallCloudModule = null;
const hallCloudReady = hallPortalOn && (PKEY === 'alice' ? q.get('nube') !== '0' : q.get('nube') === '1')
  ? import('./events/hall-cloud.js').then((m) => { hallCloudModule = m; }).catch((error) => console.warn('Hall cloud unavailable; keeping the figures', error))
  : Promise.resolve();
const hallTuneReady = hallPortalOn && q.get('mostro') !== 'orig'
  ? Promise.all([import('./events/creature-tuning.js'), import('./events/creature-config.js'), import('./events/creature-saved.js')]).then(([t, c, s]) => { hallTune = { t, cfg: c.parseConfig(s.HALL_CROWD) }; }).catch(error => console.warn('Hall crowd look unavailable; keeping the default look', error))
  : Promise.resolve();
const hallPortalReady = hallPortalOn ? Promise.all([hallCombatOn ? import('./events/hall-combat.js').then(m => { hallCombatModule = m; }).catch(error => console.warn('Hall combat not loaded', error)) : null, import('./events/hall-portal.js').then(m => { hallPortalModule = m; }), hallTuneReady, hallCloudReady, hallEclipseOn ? import('./events/hall-eclipse.js').then(m => { hallEclipseModule = m; }).catch(error => console.warn('Eclissi non disponibile', error)) : null, hallPacmanOn ? import('./events/hall-pacman.js').then(m => { hallPacmanModule = m; }).catch(error => console.warn('Pac-Man unavailable; hall continues without it', error)) : null]).then(() => {}).catch(error => console.warn('Hall portal unavailable; keeping the original hall', error)) : Promise.resolve();
// porta laterale del tunnel + passaggio che si piega (?porta=0 la spegne; i varchi restano chiusi dai tamponi)
const sideFold = createSideFold({ scene, tunnel: tunnelG, mats, wall: tunnelMats.brick, ashlar: tunnelMats.stone, player, camera, audio, lights, instab, gaze, getSpace: () => space, say: (...a) => say(...a) });
if (new URLSearchParams(location.search).get('porta') === '0') { sideFold.enabled = false; sideFold.group.visible = false; player.constrainMove = null; tunnelG.userData.plugs[0].visible = true; }
// il budello organico nella parete sinistra (per ora solo Alice, ?budello=1 per provarlo): si aggancia al movimento dopo la porta della piega
const organ = ORGAN.on ? createOrgan({ scene, tunnel: tunnelG, player, camera, audio, lights, instab, low: QUAL === 'low', onExit: () => drainPresence.reset?.(), vision: () => abisso }) : null;
let abisso = null;
// la porta sul quartiere bruciato (parete sinistra, subito dopo l'ingresso)
// il secondo arco del primo tunnel: un portale sul quartiere bruciato (per ora solo Alice)
const realm = DISTRICT.on ? createRealmPortal({ renderer, scene, tunnel: tunnelG, mats: { stone: mats.stone, brick: tunnelMats.brick, floorA: tunnelMats.floorA }, player, camera, audio, door: DISTRICT.door,
  load: () => createRealmQuartiere({ renderer, stone: mats.stone, door: DISTRICT.door, audio, player, low: QUAL === 'low' }) }) : null;
// i veli dei due archi: di la' ci sono altri mondi, e si deve capire gia' da lontano (?veli=0 li toglie)
const veils = q.get('veli') === '0' ? [] : [
  sideFold.enabled && { on: () => sideFold.group.visible && !['dark', 'exit', 'done'].includes(sideFold.state), draw: (a) => sideFold.portrait(renderer, a), veil: createArchVeil({ renderer, scene, door: SIDE_DOORS[0], tint: 0xff6a1f, picture: false, seed: 3, arch: sideFold.arch, lining: sideFold.lining }) },
  realm && { on: () => realm.group.visible && !realm.sealed, draw: (a) => realm.portrait(a), veil: createArchVeil({ renderer, scene, door: DISTRICT.door, tint: 0x4f8fd0, picture: false, seed: 11, alphabet: 1, arch: realm.arch, lining: realm.lining }) },
].filter(Boolean);
function updateVeils(dt) { for (const { veil, on } of veils) veil.update(dt, tunnelG.visible && on(), camera.position, realm?.inside ? null : player.pos); }

// grana della pellicola (leggerissima, generata una volta)
try {
  const nc = document.createElement('canvas'); nc.width = nc.height = 128; const nx = nc.getContext('2d'), im = nx.createImageData(128, 128);
  for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  nx.putImageData(im, 0, 0); $('grain').style.backgroundImage = `url(${nc.toDataURL('image/png')})`;
} catch (_) {}
// ---------- flusso ----------
let chapel = null, space = null, breath = null, dawn = null, doorEvent = null, scare = null, hall = null, cellar = null, tower = null, story = null, wh = null, morgue = null, ward = null, ambient = null, notes = null, combat = null;
const flags = { turned: false, mirror: false, door: null, notes: 0, filmKey: false, filmDoorOpen: false };
notes=createNoteState(flags);
// CHECKPOINT: a ogni stanza si salva dove sei e le scelte fatte. Dalla schermata iniziale puoi ripartire da lì.
const CK = 'ng_ckpt', CK_ST = { cellar: 'cantina', ward: 'reparto', morgue: 'obitorio', warehouse: 'magazzino', tower: 'torre' }, CK_NAME = { cellar: 'dalla cantina', ward: 'dal reparto', morgue: "dall'obitorio", warehouse: 'dal magazzino', tower: 'dalla torre' };
// Il salvataggio tiene anche uno snapshot per ogni stanza raggiunta (ng_rooms): dal menu iniziale riparti da una qualsiasi delle stanze gia' superate, con le scelte fatte fino a li'.
const CK_ORDER = ['cellar', 'ward', 'morgue', 'warehouse', 'tower'], RK = 'ng_rooms';
const loadRooms = () => { try {
  const rooms = JSON.parse(localStorage.getItem(RK) || '{}') || {};
  // Compatibilita' anche con i salvataggi che avevano solo l'ultimo checkpoint.
  try { const last = JSON.parse(localStorage.getItem(CK) || 'null'); if (CK_ST[last?.room] && !rooms[last.room]) rooms[last.room] = last; } catch (_) {}
  // Prima del checkpoint del reparto: all'ingresso dell'obitorio scelte e note
  // sono ancora quelle del corridoio, che non contiene note o scelte nuove.
  if (!rooms.ward && rooms.morgue?.room === 'morgue') rooms.ward = { ...rooms.morgue, room: 'ward' };
  return rooms;
} catch (_) { return {}; } };
const loadCkpt = (room) => { try { if (room) { const c = loadRooms()[room]; return c && CK_ST[c.room] ? c : null; } const c = JSON.parse(localStorage.getItem(CK) || 'null'); return c && CK_ST[c.room] ? c : null; } catch (_) { return null; } };
function saveCkpt(room) { if (!CK_ST[room] || q.get('onda') === 'eclisse' || q.get('mani') === '1') return;   /* prove: non toccano i salvataggi */ try { const snap = { room, turned: !!flags.turned, door: flags.door || null, weapon: flags.weapon || null, noGun: !!flags.noGun, notes: [...(notes?.found || [])] }; localStorage.setItem(CK, JSON.stringify(snap)); const r = loadRooms(); r[room] = snap; localStorage.setItem(RK, JSON.stringify(r)); } catch (_) {} }
let restoreCk = false, restoreRoom = null, startOverride;
{ const last = loadCkpt(), b = document.getElementById('ckpt'), menu = document.getElementById('cmenu');
  if (b && menu) {
    const rooms = loadRooms(); if (last?.room && !rooms[last.room]) rooms[last.room] = last;
    const options = [{ room: null, label: 'tunnel (inizio)', start: null }, { room: 'hall', label: 'sala della folla', start: 'porta' },
      ...CK_ORDER.map(room => ({ room, label: room === 'cellar' ? 'cantina e cripta' : CK_ST[room], start: CK_ST[room] })),
      {room:'chapel',label:'cappella impossibile',start:'cappella'}];
    const initial = options.find(option => option.start === q.get('start')) || options[0];
    const setOpen = (v) => {
      menu.classList.toggle('hidden', !v); b.setAttribute('aria-expanded', String(v));
      if (v) { document.getElementById('qmenu')?.classList.add('hidden'); document.getElementById('quality')?.setAttribute('aria-expanded', 'false');
        const selected = menu.querySelector('[aria-checked="true"]') || menu.firstElementChild;
        selected?.focus({ preventScroll: true }); selected?.scrollIntoView({ block: 'nearest' }); }
    };
    const select = (option) => {
      restoreCk = CK_ORDER.includes(option.room); restoreRoom = restoreCk ? option.room : null; startOverride = option.start;
      b.textContent = 'ambiente: ' + option.label + ' ▾';
      for (const item of menu.children) item.setAttribute('aria-checked', String(item.dataset.room === (option.room || '')));
      setOpen(false); b.focus();
    };
    b.textContent = 'ambiente: ' + initial.label + ' ▾'; b.disabled = false; b.classList.remove('hidden');
    b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false');
    for (const option of options) {
      const item = document.createElement('button'); item.type = 'button';
      item.dataset.room = option.room || ''; item.setAttribute('role', 'menuitemradio'); item.setAttribute('aria-checked', String(option === initial));
      item.textContent = option.label + (rooms[option.room] ? ' · salvato' : '');
      item.addEventListener('click', (e) => { e.stopPropagation(); select(option); }); menu.appendChild(item);
    }
    menu.addEventListener('keydown', (e) => {
      const items = [...menu.children], i = items.indexOf(document.activeElement); let next;
      if (e.key === 'ArrowDown') next = (i + 1) % items.length;
      if (e.key === 'ArrowUp') next = (i - 1 + items.length) % items.length;
      if (e.key === 'Home') next = 0; if (e.key === 'End') next = items.length - 1;
      if (next !== undefined) { e.preventDefault(); items[next].focus(); }
    });
    b.addEventListener('click', (e) => { e.stopPropagation(); setOpen(menu.classList.contains('hidden')); });
    document.getElementById('quality')?.addEventListener('click', () => setOpen(false));
    document.addEventListener('click', () => setOpen(false));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
    if(q.get('stanze')==='1'){select(initial);setOpen(true);const url=new URL(location.href);url.searchParams.delete('stanze');history.replaceState(null,'',url);}
  } }

const warm = new THREE.PointLight(0xff9a50, 0, 15, 1.7); scene.add(warm);
const flash = new THREE.PointLight(0xffd9a0, 0, 28, 1.6); scene.add(flash);   // lampo dello sparo
let state = 'loading', last = 0, time = 0, paused = false, ended = false;
let started = false, entering = false;
const hint = $('subtitle');
let narrativeDirector;
const say = createNarration({ element: hint, blocked: () => narrativeDirector?.quiet() || false });
narrativeDirector = createNarrativeDirector({
  read: () => ({ organ, story, sideFold, ward, cellar, tower, wh, morgue, space, combat, scare, dawn, doorEvent, glassEvent, drainPresence, player, flags, ended, paused }), audio, say, speak: whisperLine,
});
if (organ && q.get('abisso') !== '0') abisso = createAbisso({ renderer, camera, player, audio, say, low: QUAL === 'low' });   // in fondo al budello (?abisso=0 lo spegne)
function narrativeStep(dt) { if(chapel?.occupied)return; narrativeDirector.update(dt); say.update(dt); if (!dawn?.active && !ended && !organ?.busy) story?.update(dt); }

// COME SI GIOCA: due anelli con un puntino che si trascina, uno per metà schermo; ognuno sparisce quando tocchi quella metà (o dopo 14 s)
function showHowto() {
  const h = $('howto'); if (!h) return; h.classList.remove('hidden'); requestAnimationFrame(() => h.classList.add('on'));
  const used = { l: false, r: false }, hide = (k) => { if (used[k]) return; used[k] = true; h.querySelector('.ht.' + k)?.classList.add('gone'); if (used.l && used.r) setTimeout(() => h.classList.add('hidden'), 900); };
  const onDown = (e) => { if (e.clientX < innerWidth * 0.5) setTimeout(() => hide('l'), 500); else setTimeout(() => hide('r'), 500); };
  addEventListener('pointerdown', onDown); setTimeout(() => { hide('l'); hide('r'); removeEventListener('pointerdown', onDown); }, 14000);
}

const ROOM_WINDOW={tunnel:['tunnel','hall'],cellar:['cellar','space','ward','morgue','warehouse','combat'],ward:['ward','morgue','warehouse','combat'],morgue:['ward','morgue','warehouse','combat'],warehouse:['warehouse','tower','combat','chapel'],tower:['tower','combat','chapel'],chapel:['chapel']};
function roomChanged(name){saveCkpt(name);assets.keep(ROOM_WINDOW[name]||[name]);}
function ensureCombat(){
  if(combat)return combat;
  const sceneBefore=new Set(scene.children),cameraBefore=new Set(camera.children);
  const eclisse = q.get('eclisse') !== '0' ? createEclisseDuello({ scene, camera, player, audio, lights, say }) : null;   // duello a tempo fermo: la sua maschera si apre (?eclisse=0 lo spegne)
  scare = createScare({ scene, camera, player, audio, lights, instab, say, eclisse, finish: (m, f) => (dawn ? dawn.start(m) : finish(m, f)) });
  combat = createCombat({ scene, camera, player, audio, lights, instab, say, flash, scare, lowQuality: QUAL === 'low', ui: { aimAll: (b) => { controls.aimAll = b; if (b) { controls.move.x = controls.move.y = 0; $('stick').style.opacity = 0; } }, label: (t) => ($('fire').textContent = t), cool: (b) => $('fire').classList.toggle('cool', b), show: (b) => { $('fire').classList.toggle('hidden', !b); $('dot').classList.toggle('hidden', !b); } } });
  combat.assetRoots=[...scene.children.filter(o=>!sceneBefore.has(o)),...camera.children.filter(o=>!cameraBefore.has(o))];
  combat.actBtn=$('act');return combat;
}
function tuneHallAlice(A) {
  if (!hallTune?.cfg.ok) return A;
  try { const tuner = hallTune.t.tuneHallCrowd(A); tuner.apply(hallTune.cfg.params); A.tuner = tuner; A.tuneParams = hallTune.cfg.params; }
  catch (error) { console.warn('Hall crowd look not applied', error); }
  return A;
}
function detail(id,value){decorateRoom(id,value.group,{mats,rats,room:value});return value;}
assets.register('combat',ensureCombat);
assets.register('hall',()=>{hall = createHall({ scene, mats, lights, cathedral: q.get('cattedrale') !== '0', alice: hallPortalModule ? (o) => { const A = tuneHallAlice(hallPortalModule.createHallPortal({ ...o, audio, lowQuality: QUAL === 'low', ...(hallEclipseModule ? { ceil: 40 } : {}), figures: q.get('figure') !== '0', ghost: .4, vfx: q.get('vfx') !== '0' })); if (hallEclipseModule) { let gate = hallEclipseModule.createHallEclipse({ group: o.group, camera, player, controls, audio, say, lowQuality: QUAL === 'low', softVanish: q.get('svani') !== '0' }); if (hallCombatModule) gate = hallCombatModule.chainCombat(hallCombatModule.createHallCombat({ group: o.group, camera, player, controls, bus: () => audio.bus(), lowQuality: QUAL === 'low', stand: (x) => new THREE.Vector3(x, player.pos.y, Z_END - 2.2) }), gate); A.arm(gate); } else if (hallPacmanModule) { const G = hallPacmanModule.createHallPacman({ group: o.group, camera, player, controls, audio, say, lowQuality: QUAL === 'low' }); if (PKEY === 'alice' && q.get('ombra') !== '0') G.retune({ ...hallPacmanModule.PACMAN_SHADOW }); A.arm(G); } if (hallCloudModule) hallCloudModule.installHallCloud(A, { group: o.group, low: QUAL === 'low' }); return A; } : null }); return detail('hall',hall);});
assets.register('space',()=>{space = createSpaceFall({ renderer, camera, player, audio, say }); space.assetRoots=[space.scene];space.invalidate=()=>{space.prepared=space.compiled=false;};return space;});
assets.register('cellar',()=>{
  space=assets.get('space');cellar = createCellar({ scene, mats, player, camera, renderer, audio, lights, instab, say, hall, flags, story, flash, warm, space, gaze, actBtn: $('act'), onSave: () => saveCkpt('cellar') });
  const found=[...notes.found];notes=createNotes({camera,player,audio,story,say,instab,flags,def:{room:'cellar',parent:cellar.group,p:[3.97,1.5,-207],ry:-Math.PI/2}});notes.restore(found);
  return detail('cellar',cellar);
});
assets.register('ward',()=>{ward = createWard({ scene, mats, player, camera, audio, lights, instab, say, renderer, gaze, planetSky:sharedCelestial(),soleLight:warm, prepare: prepareScene, getCellar: () => cellar, getMorgue: () => assets.get('morgue'), get story() { return story; },getChapel:()=>chapel,actBtn:$('act'),fade:$('fade'),subtitle:hint,stopVoices:stopWhispers }); return ward;});
assets.register('morgue',()=>{morgue = createMorgue({ scene, mats, player, camera, audio, lights, instab, say, hall, story, flags, gaze, actBtn: $('act') }); return detail('morgue',morgue);});
assets.register('warehouse',()=>{assets.get('combat');wh = createWarehouse({ scene, mats, player, camera, controls, audio, lights, renderer, instab, say, hall, combat, story, flags, gaze, actBtn: $('act'),onEscapeDeath:()=>story.goto('warehouse',true) /* si ricomincia subito dall'ingresso del magazzino, senza schermata di fine */ }); return detail('warehouse',wh);});
assets.register('tower',()=>{assets.get('combat');tower = createTower({ scene, mats, player, camera, audio, lights, instab, say, flags, scare, finish: (m, f, l) => (dawn ? dawn.start(m) : finish(m, f, l)), warm, flash, actBtn: $('act'), combat }); return detail('tower',tower);});
assets.register('chapel',()=>{
  chapel=createImpossibleChapel({scene,mats,player,camera,controls,audio,lights,story,prepare:prepareScene,renderer,actBtn:$('act'),fade:$('fade'),subtitle:hint,stopVoices:stopWhispers,getCellar:()=>cellar,planetSky:sharedCelestial(),soleLight:warm,vortex:true,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches});
  chapel.assetRoots=[chapel.ascent.realm];return chapel;
});
// Costruire una stanza blocca il telefono per 200-300 ms: si fa al buio, alla fine del caricamento precedente, non mentre si cammina (le soglie in streamStep restano come riserva).
function buildAhead(name){if((name==='cellar'||name==='ward'||name==='morgue')&&!wh)assets.get('warehouse');}
function prepareStory(options){
  if(tower?.group.visible){bladeCutPass.prepare();if(!flags.bladeEnding)eclissePass.prepare();}
  return prepareScene(options);
}
async function prepareEnding(){await assets.load('chapel');await chapel.prepare();}
let streamClock=0;
function streamStep(dt){
  const current=story?.current();
  // Fetch/decode ahead, but keep driver uploads and shader warmup under the
  // existing opaque room transition. A single upload can block a mobile driver
  // for seconds; yielding between textures cannot make that call interruptible.
  if(!story?.busy()&&!ended){
    if(current==='tunnel'&&player.pos.z<-18&&!cellar){assets.keep([...ROOM_WINDOW.tunnel,...ROOM_WINDOW.cellar]);void assets.prefetch('cellar');}
    if(current==='morgue'&&player.pos.z<-505&&!wh)void assets.prefetch('warehouse');
  }
  streamClock+=dt;if(streamClock>1){streamClock=0;void assets.trim();}
}

async function enter() {
  whisperLine.prepare();
  if (entering || started) return; entering = true;
  const desiredStart = startOverride === undefined ? q.get('start') : startOverride;
  const requestedStart = desiredStart;
  $('ckpt').disabled = true;
  await hallPortalReady;
  hall=assets.get('hall');
  story ??= createStory({scene,camera,controls,player,audio,hall,getCellar:()=>assets.get('cellar'),getTower:()=>assets.get('tower'),getWh:()=>assets.get('warehouse'),getMorgue:()=>assets.get('morgue'),getWard:()=>assets.get('ward'),say,lights,instab,prepare:prepareStory,assets,prepareEnding,onRoom:roomChanged,buildAhead});
  ambient ??= createAmbient({player,audio,story,combat:{get active(){return combat?.active;}}});
  const endingStart=()=>{combat?.hideAll();tower?.leave();say.reset();audio.stopMotif?.();stopWhispers();$('act').classList.add('hidden');$('stick').style.opacity='';};
  dawn ??= createChapelEpilogue({getChapel:()=>chapel,story,camera,player,audio,lights,instab,finish,onStart:endingStart});
  const tunnelRoots=scene.children.filter(o=>!o.isLight&&o!==camera&&o!==hall.group);
  doorEvent ??= createDoorEvent({scene,player,audio,lights,instab,say,camera,hall,portal:hall.alice||null,onHallDone:turned=>{flags.turned=turned;story.goto('cellar',true);}});
  tunnelRoots.push(...scene.children.filter(o=>!o.isLight&&o!==camera&&o!==hall.group&&!tunnelRoots.includes(o)));
  assets.register('tunnel',()=>({group:tunnelG,assetRoots:tunnelRoots}));assets.get('tunnel');decorateRoom('tunnel',scene,{mats,rats});
  // Tunnel artwork is added to the legacy scene root; include those exact roots
  // in its ownership so they retire with the tunnel, not as permanent resources.
  tunnelRoots.push(...scene.children.filter(o=>!o.isLight&&o!==camera&&o!==hall.group&&!tunnelRoots.includes(o)));
  assets.keep(ROOM_WINDOW.tunnel);
  $('enter').disabled = true;
  endMsgs();
  try { await audio.start(); audio.heartbeat?.(); navigator.vibrate?.(30); } catch (_) {}
  try { const el = document.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el, { navigationUI: 'hide' })?.catch?.(() => {}); } catch (_) {}
  try { await screen.orientation?.lock?.('portrait'); } catch (_) {}
  if (q.get('allunga') === '1') { breath = createBreath({ scene, audio, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches }); breath.refresh(); setTimeout(() => breath?.refresh(), 3000); }   // allungamento del tunnel: spento di default, solo con ?allunga=1 (provato e scartato)
  // Finish existing startup resources before taking shader/light snapshots.
  await Promise.all([environmentReady, materialsReady(), decorReady(tunnelG), votiveNiche.ready, doorEvent.ready, tunnelBake.ready, tunnelMats.ready, ...initialResources]);
  if (sideFold.enabled) await sideFold.prepare(renderer);   // texture GPU e shader del paesaggio pronti prima di lasciare il menu
  await realm?.prepare();
  for (const { veil, draw } of veils) veil.shoot(draw);
  const fresh = !requestedStart && !restoreCk; if (fresh) player.pos.z = START; else { opening?.hide(); opening = null; }
  await drainFlowReady;
  await Promise.race([drainVolumeReady, new Promise(r => setTimeout(r, 6000))]);   // se gli occhi non si caricano si parte comunque con l'aspetto originale
  await drainPresence.prepare(renderer, camera);
  await assets.settled();
  // Include late GLTF attachments and the tunnel rat after their callbacks.
  tunnelRoots.push(...scene.children.filter(o=>!o.isLight&&o!==camera&&o!==hall.group&&!tunnelRoots.includes(o)));
  const behind = !restoreCk && (!requestedStart || requestedStart === 'porta' || requestedStart === 'piega') ? await doorEvent.prepareNun() : [];   // chi trovi se ti giri nella sala
  await hall.prepare(renderer, camera, [dust.pts, ...behind]);
  rgbShift.prepare(); screenRipples.prepare();
  if (organ) await organ.prepare(renderer);
  if (abisso) await abisso.prepare();
  if (!restoreCk && (!requestedStart || requestedStart === 'porta')) await prepareScene();
  if(!restoreCk&&(!requestedStart||requestedStart==='porta'||requestedStart==='piega')&&!cellar){assets.keep([...ROOM_WINDOW.tunnel,...ROOM_WINDOW.cellar]);assets.get('cellar');}
  if(requestedStart==='epilogo'||requestedStart==='cappella')await prepareEnding();
  $('intro').classList.add('hidden');
  // I programmi e le texture della stanza vengono preparati durante il
  // caricamento o la dissolvenza, senza accendere tutte le stanze durante il gioco.
  // ?start=porta → salta il tunnel e parte a ~8 m dal portone (per provare solo la parte finale)
  if (requestedStart === 'piega') { glassEvent.state = 'done'; glassEvent.done = true; player.pos.set(0.1, 1.62, 0.5); }
  if (requestedStart === 'porta') { glassEvent.state = 'done'; glassEvent.done = true; player.pos.set(0.1, 1.62, Z_END + 10); }
  // scorciatoie di prova: ?start=cantina | torre  (&turned=1 / &mirror=1 per simulare le scelte)
  { const ck = restoreCk ? loadCkpt(restoreRoom) : null, st = ck ? CK_ST[ck.room] : requestedStart; flags.turned = ck ? ck.turned : q.get('turned') === '1'; flags.mirror = q.get('mirror') === '1'; flags.noGun = ck ? ck.noGun : q.get('nogun') === '1'; flags.weapon = ck ? ck.weapon : (q.get('weapon') === 'axe' ? 'axe' : null); flags.door = ck ? ck.door : (q.get('door') === 'red' ? 'red' : q.get('door') === 'breath' ? 'breath' : null);
    // Chiave e pannello ripartono da zero a ogni visita; ignora i campi dei vecchi checkpoint.
    flags.filmKey = false; flags.filmDoorOpen = false;
    if (st === 'torre' && q.get('onda') === 'eclisse') flags.bladeEnding = true;   // prova: dritti al finale dell'onda
    if (ck) notes.restore(ck.notes);
    if (st === 'epilogo'||st==='cappella') { glassEvent.state = 'done'; glassEvent.done = true; doorEvent.state = 'over'; dawn.start(q.get('turned') === '1' ? ENDINGS.B : ENDINGS.A); }
    if (st === 'reparto') { glassEvent.state = 'done'; glassEvent.done = true; doorEvent.state = 'over';story.goto('ward'); }
    if (st === 'cantina' || st === 'torre' || st === 'magazzino' || st === 'obitorio') { glassEvent.state = 'done'; glassEvent.done = true; doorEvent.state = 'over'; if (st === 'torre' && flags.weapon === 'axe') ensureCombat().giveAxe(); else if (st === 'torre' && q.get('mani') === '1') ensureCombat().give();   /* prova mani: pistola in mano da subito */ story.goto(st === 'cantina' ? 'cellar' : st === 'obitorio' ? 'morgue' : st === 'magazzino' ? 'warehouse' : 'tower'); if (st === 'cantina' && q.get('specchio')) setTimeout(() => { player.pos.set(-1.3, 1.62, -210); player.yaw = Math.PI / 2; player.pitch = 0.02; }, 4500); } }   // ?start=cantina&specchio=1: direttamente davanti allo specchio

  controls.enabled = !story.busy(); started = true; state = 'play';
  if (!story.busy()) $('fade').style.opacity = 0;
  setTimeout(() => {if(!chapel?.finale)instab.show();}, 4000);
  opening?.begin(); if (fresh) setTimeout(showHowto, opening ? 9500 : 1800);   // prima si guarda lui, poi le istruzioni
  if (!requestedStart && !restoreCk) {
    story.schedule(13.5, () => story.tell('tunnel'));
    story.schedule(9.5, () => say(P ? P.name + '. non girarti, diceva.' : 'non girarti, diceva.', 4200));
  }
  last = performance.now();
}
$('enter').addEventListener('click', enter);
// il pulsante dice cosa sta succedendo: "caricamento…" finche' e' spento, poi "entra nel gioco"
{ const en = $('enter'), lab = () => { en.textContent = en.disabled ? 'CARICAMENTO…' : 'ENTRA NEL GIOCO'; }; new MutationObserver(lab).observe(en, { attributes: true, attributeFilter: ['disabled'] }); lab(); }

// i messaggi della schermata iniziale restano almeno ~7 secondi (anche se il caricamento finisce prima): il pulsante si accende subito, i messaggi continuano
const endMsgs = () => { window.__loadMsgStop?.(); $('loadmsg').textContent = ''; };
THREE.DefaultLoadingManager.onLoad = () => { if (!entering && !started) $('enter').disabled = false; setTimeout(endMsgs, Math.max(0, 7000 - performance.now())); };
$('enter').disabled = true;
setTimeout(() => { if (!entering && !started) { $('enter').disabled = false; endMsgs(); } }, 9000);

function setPaused(p) {
  if (!started || ended) return;
  paused = p; $('pause').classList.toggle('hidden', !p); if (p) stopWhispers();
  controls.enabled = !p; adaptiveResolution.reset(); p ? audio.suspend() : (audio.resume(), (last = performance.now()));
}
document.addEventListener('visibilitychange', () => document.hidden && setPaused(true));
$('resume').addEventListener('click', () => setPaused(false));
{ const qb = $('quality'), qm = $('qmenu'); if (qb && qm) {
  const NAMES = { high: 'alta', mid: 'media', low: 'bassa' };
  qb.textContent = 'qualità: ' + NAMES[QUAL] + ' ▾';
  const setOpen = (v) => { qm.classList.toggle('hidden', !v); qb.setAttribute('aria-expanded', v ? 'true' : 'false'); };
  qb.addEventListener('click', (e) => { e.stopPropagation(); setOpen(qm.classList.contains('hidden')); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
  qm.querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b.dataset.q === QUAL); b.addEventListener('click', (e) => { e.stopPropagation(); setOpen(false); if (b.dataset.q === QUAL) return; try { localStorage.setItem(QK, b.dataset.q); } catch (_) {} location.reload(); }); });   // si ricarica: l'antialiasing si decide all'avvio
  document.addEventListener('click', () => setOpen(false));
} }
// il telefono puo' togliere la GPU all'app (memoria bassa, schermo bloccato): invece di restare nero/bloccato, mette in pausa e riprende quando il contesto torna
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setPaused(true); });
canvas.addEventListener('webglcontextrestored', () => { last = performance.now(); });

let restartRoom=null;
function finish(msg, fast = false, light = false, room = null) {
  if (ended) return; ended = true; controls.enabled = false; instab.hide(); say.reset(); audio.stopMotif?.(); stopWhispers();
  $('endtext').innerText = msg || 'fine';
  restartRoom=room;$('again').textContent=room?'SCEGLI STANZA':'RIPROVA';
  const n = /^non ti sei girat/.test(msg || '') ? 1 : /^ti sei girat/.test(msg || '') ? 2 : 0;
  $('endsub').textContent = (n ? `finale ${n} di 2` : '');
  // coda del registro: solo nei due finali standard, una riga alla volta; RIPROVA ricompare dopo l'ultima
  const coda = $('endcoda'), again = $('again'); coda.replaceChildren(); again.classList.remove('wait');
  if (n) {
    again.classList.add('wait');
    CODA.forEach((line, i) => { const sp = document.createElement('span'); sp.textContent = line; sp.style.display = 'block'; coda.append(sp); setTimeout(() => sp.classList.add('on'), (fast ? 2400 : 3800) + i * 2300); });
    setTimeout(() => again.classList.remove('wait'), (fast ? 2400 : 3800) + CODA.length * 2300 + 800);
  }
  setTimeout(() => audio.duck(0, 1.5), 400);
  $('fade').style.background = light ? '#dfe8e2' : '#000'; $('fade').style.transition = fast ? 'opacity .25s' : 'opacity 3s'; $('fade').style.opacity = 1;
  setTimeout(() => $('end').classList.remove('hidden'), fast ? 1800 : 3200);
}
$('again').addEventListener('click', () => {if(!restartRoom){location.reload();return;}const url=new URL(location.href);url.searchParams.set('start',restartRoom);url.searchParams.set('stanze','1');location.assign(url.href);});
$('act').addEventListener('click', () => { if (paused || state !== 'play') return; if(chapel?.near)chapel.act();else if (cellar?.shrine.near) cellar.shrine.act(); else if (cellar?.keypad?.near) cellar.keypad.act(); else if (cellar?.portalNear) cellar.enterPortal(); else if (wh && wh.nearGate) wh.openGate(); else if (wh && wh.near) wh.take(); else if (tower && tower.near) tower.open(); else if (morgue && morgue.near) morgue.open(); else if (combat && combat.canLower) combat.lower(); });
addEventListener('keydown',e=>{if(e.code==='KeyE'&&!e.repeat&&!paused&&state==='play'&&chapel?.near)chapel.act();});
$('fire').addEventListener('pointerdown', (e) => { e.preventDefault(); if (!paused && state === 'play') combat?.fire(); });
addEventListener('keydown', (e) => { if (e.code === 'Space' && !paused && state === 'play') combat?.fire(); if (e.code === 'KeyE' && !e.repeat && !paused && state === 'play' && cellar?.shrine.near) cellar.shrine.act(); if (e.code === 'KeyE' && !e.repeat && !paused && state === 'play' && cellar?.keypad?.near) cellar.keypad.act(); if (e.code === 'KeyE' && !e.repeat && !paused && state === 'play' && cellar?.portalNear) cellar.enterPortal(); });

function tick(dt, hallDt = dt) {
  if(chapel?.occupied){
    streamStep(dt);chapel.update(dt,time);time+=dt;player.update(dt,time);audio.setListener(camera);lights.update(dt,time,player.pos.z,player.pos.x);if(chapel.finale)instab.hide();else instab.update(dt);return;
  }
  streamStep(dt);
  doorEvent?.update(hallDt);
  scare?.update(dt);
  hall?.update(hallDt, camera);
  dust.update(dt, time); tunnelMist.update(dt, time); if (tunnelG.visible && player.pos.z > -32) tunnelHands?.update(time, camera.position, reducedMotion, player.pos.z > -18.5 ? camera : null);   // davanti allo specchio si disegnano tutte: il riflesso le vede anche se la camera no
  dawn?.update(dt);
  cellar?.update(dt);
  tower?.update(dt, time);
  wh?.update(dt); morgue?.update(dt); ward?.update(dt); ambient?.update(dt); notes?.update(dt); rats.update(dt);
  combat?.update(dt, time);
  time += dt;
  player.update(dt, time, hallDt);
  cellar?.drawWindow?.();
  sideFold.update(dt); sideFold.applyCamera();
  organ?.update(dt);
  realm?.update(dt, state === 'play' && tunnelG.visible && !organ?.busy);
  if (realm?.inside) return;   // appena passato l'arco: il tunnel non deve andare avanti con le coordinate di la'
  breath?.update(dt, player.pos.z);
  if (ward?.bend?.active) ward.bend.applyCamera(dt);   // ?piega=1: la camera segue il reparto piegato
  audio.setListener(camera);
  opening?.update(dt, tunnelG.visible && !organ?.busy);
  presenza?.update(dt, state === 'play' && !organ?.busy && tunnelG.visible && player.pos.z > Z_END + 1 && player.pos.z < -2);
  if (!organ?.busy) drainPresence.update(dt);   // dentro il budello il fumo del tombino aspetta
  drainPresence.tuner?.update(dt, drainPresence.tuneParams);
  lights.update(hall?.active ? hallDt : dt, time, player.pos.z, player.pos.x);
  glassEvent.update(dt, time);
  narrativeStep(dt);
  instab.update(dt);
  if (doorEvent?.ended) finish();
}

function drawTunnel(dt) {
  updateVeils(dt); updateVisibleWorldMatrices(scene);
  if(!chapel?.occupied)glassEvent.preRender();
  realm?.begin(dt);
  rgbShift.update(dt); if (!bladeCutPass.render(scene, camera) && !eclissePass.render(scene, camera) && !screenRipples.render(scene, camera)) rgbShift.render(scene, camera);
  realm?.end();
}
// incroci lo sguardo col boia sul patibolo mentre quello del tunnel sta ancora trascinando la spada: il rumore smette, e lui con lui. E' lo stesso
const heard = new THREE.Vector3();
function sameOne() { if (realm?.realm?.seen && opening?.dragging) opening.hide(); }

let nextRatio = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (nextRatio && !paused) { pr = nextRatio; nextRatio = 0; renderer.setPixelRatio(pr); }
  const elapsed = Math.max(0, (now - last) / 1000), dt = Math.min(0.05, elapsed); last = now;
  if (paused || state === 'loading') { if (state === 'loading') { updateVisibleWorldMatrices(scene); renderer.render(scene, camera); } return; }
  if (story?.preparing?.()) { adaptiveResolution.reset(); return; }   // exclude shader preparation from FPS decisions
  // oltre il secondo arco: un altro mondo; il tunnel (e il suo racconto) aspetta
  if (realm?.inside) {
    time += dt; player.update(dt, time); realm.update(dt); audio.setListener(camera); say.update(dt);
    // il boia del tunnel intanto continua: la sua spada si sente arrivare dall'arco, alle spalle
    for (const { veil } of veils) veil.tick(dt);
    if (realm.inside) { opening?.update(dt, true, realm.behind(heard)); sameOne(); realm.render(dt); } else drawTunnel(dt);
    const a = adaptiveResolution.sample(elapsed); if (a?.ratio) nextRatio = a.ratio; return;
  }
  // l'Abisso (dal budello): scena a parte come la caduta nello spazio
  if (abisso?.active) { time += dt; player.update(dt, time); abisso.update(dt); say.update(dt); abisso.render(); adaptiveResolution.reset(); return; }
  // caduta nello spazio (dopo il portale): scena a parte, si guarda intorno ma non ci si muove
  if (space?.active) {
    if(!tower){assets.keep(['space','cellar','tower','combat','chapel']);void assets.prefetch('tower');}
    time += dt; player.update(dt, time); space.update(dt); narrativeStep(dt); audio.setListener(camera); space.render(); adaptiveResolution.reset(); space.perf(assets.isPreparing()?0:elapsed); return; }
  // La regia della sala usa il tempo reale; movimento e collisioni mantengono il passo limitato.
  if (!(window.__g && window.__g.hold)) tick(dt, elapsed);
  if (realm?.inside) realm.render(dt); else drawTunnel(dt);
  sameOne();

  // Le attese di caricamento/dissolvenza non misurano la fluidita' della partita.
  if (story?.busy() || assets.isPreparing() || ended || (chapel?.occupied&&chapel.state!=='inside'&&chapel.state!=='ascending')) { adaptiveResolution.reset(); return; }
  const adjustment = adaptiveResolution.sample(elapsed);
  // setPixelRatio ridimensiona gia' il buffer: non riallocarlo una seconda volta.
  if (adjustment?.ratio) nextRatio = adjustment.ratio;   // cambiare misura cancella l'immagine: si fa prima del prossimo disegno, senza lampo nero
  if (adjustment?.trim && !globalThis.__lowQ) { globalThis.__lowQ = true; scene.traverse((o) => { if (o.userData.decor) o.visible = false; }); }
}
requestAnimationFrame((n) => { last = n; frame(n); });

// debug/test: ?debug=1 espone il gioco e permette di saltare avanti
if (q.has('debug')) {
  window.__g = { realm, get abisso() { return abisso; }, organ, get presenza() { return presenza; }, get opening() { return opening; }, get tunnelHands() { return tunnelHands; }, sideFold, drainPresence, get space() { return space; }, get breath() { return breath; }, rats, say, get notes() { return notes; }, get dawn() { return dawn; }, flags, get combat() { return combat; }, get wh() { return wh; }, get morgue() { return morgue; }, get ward() { return ward; }, get story() { return story; }, get cellar() { return cellar; }, get tower() { return tower; }, get hall() { return hall; }, cutPass: bladeCutPass, get scare() { return scare; }, get door() { return doorEvent; }, THREE, scene, camera, player, glassEvent, lights, instab, audio, renderer, enter,
    sim(sec, dt = 0.05) { for (let t = 0; t < sec; t += dt) tick(dt); },
    tp(z, yaw = 0) { player.pos.set(0.1, 1.62, z); player.yaw = yaw; player.pitch = 0; } };
  window.__g.gaze=gaze;
  window.__g.bakedTunnel=tunnelBake;
  window.__g.adaptive=adaptiveResolution;
  Object.defineProperty(window.__g,'chapel',{get:()=>chapel});
  window.__g.assets=assets;
  window.__g.prepareRoom=async id=>{if(id==='chapel'){await prepareEnding();return chapel;}return assets.load(id);};
}

// Diagnostics are lazy: OFF installs only this menu listener, no monitor,
// observer, timer, renderer wrapper, overlay, or diagnostic storage access.
{
  const button = $('perf-toggle'), help = $('perf-help');
  let enabled = false, activation = 0;
  function display(loading = false, error = false) {
    if (button) { button.disabled = false; button.setAttribute('aria-pressed', String(enabled)); button.textContent = 'registra prestazioni · ' + (loading ? 'avvio…' : enabled ? 'ON' : 'OFF'); }
    if (help) { help.hidden = !enabled && !error; help.textContent = error ? 'Registrazione non disponibile. Puoi riprovare.' : 'Al termine: Report → Esporta JSON. Puoi allegare il file a ChatGPT.'; }
  }
  function reflectURL() {
    if (enabled) q.set('perf', '1'); else q.delete('perf');
    try { const url = new URL(location.href); if (enabled) url.searchParams.set('perf', '1'); else url.searchParams.delete('perf'); history.replaceState(history.state, '', url.href); } catch (_) {}
  }
  function setEnabled(value, fromButton = false) {
    if (started || entering || ended) return;
    enabled = value; const request = ++activation;
    if (fromButton) reflectURL();
    if (!enabled) { window.__horrorPerf?.dispose(); delete window.__horrorPerf; display(); return; }
    display(true);
    import('./perf/monitor.js').then(({ createHorrorPerformanceMonitor }) => {
      if (request !== activation || !enabled) return;
      window.__horrorPerf = createHorrorPerformanceMonitor({ renderer, manager: THREE.DefaultLoadingManager,
        read(out) {
          out.started=started;out.entering=entering;out.paused=paused;out.ended=ended;out.quality=QUAL;out.trimmed=!!globalThis.__lowQ&&QUAL!=='low';
          out.story=story;out.player=player;out.glassEvent=glassEvent;out.drainPresence=drainPresence;out.hall=hall;out.sideFold=sideFold;
          out.chapel=chapel;out.cellar=cellar;out.ward=ward;out.morgue=morgue;out.wh=wh;out.tower=tower;out.space=space;out.combat=combat;out.scare=scare;out.dawn=dawn;
        }
      });
      display();
    }).catch(() => {
      if (request !== activation) return;
      enabled = false; reflectURL(); display(false, true);
    });
  }
  button?.addEventListener('click', () => setEnabled(!enabled, true));
  if (q.get('perf') === '1') setEnabled(true); else display();
}
