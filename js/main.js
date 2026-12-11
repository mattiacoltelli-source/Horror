import * as THREE from 'three';
import { P, PKEY, stopWhispers, whisperLine } from './personal.js';
import { createGazeDirector } from './gaze-director.js';
import { ENDINGS } from './narrative-copy.js';
import { createNarration } from './narration.js';
import { createNarrativeDirector } from './narrative-director.js';
import { GLTFLoader } from '../vendor/three/loaders/GLTFLoader.js';
import { makeMaterials, setAnisotropy, materialsReady } from './world/materials.js';
import { buildTunnel, LAMPS, W, Z_END, H0 } from './world/tunnel.js';
import { createSideFold } from './events/side-fold.js';
import { createLights } from './world/lights.js';
import { createControls } from './player/controls.js';
import { createPlayer } from './player/player.js';
import { createAudio } from './audio/audio.js';
import { createRats } from './events/rats.js';
import { createInstability } from './ui/instability.js';
import { createRgbShift } from './ui/rgbshift.js';
import { createGlassEvent } from './events/glass.js';
import { createDoorEvent } from './events/door.js';
import { createScare } from './events/scare.js';
import { createHall } from './events/hall.js';
import { createDawn } from './events/dawn.js';
import { createChapelEpilogue } from './events/chapel-epilogue.js';
import { createCellar } from './events/cellar.js';
import { createTower } from './events/tower.js';
import { createDrainPresence } from './events/drain-presence.js';
import { addInfernalMural, weatherMuralEdges } from './world/painted-mural.js';
import { createBreath } from './world/breath.js';
import { createSpaceFall } from './events/space.js';
import { createStory } from './story.js';
import { createDust } from './world/dust.js';
import { decorTunnel, decorReady } from './world/decor.js';
import { createWarehouse } from './events/warehouse.js';
import { createMorgue } from './events/morgue.js';
import { createWard } from './events/ward.js';
import { createAmbient } from './events/ambient.js';
import { createNotes } from './events/notes.js';
import { createMorgueWall } from './world/morgue-wall.js';
import { writingDecals } from './world/blood.js';
import { bloodText } from './world/bloodfont.js';
import { RIBS } from './world/tunnel.js';
import { W as TUNNEL_W } from './world/tunnel.js';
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
const prepareScene = createScenePreparation(renderer, scene, camera);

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
const tunnelG = buildTunnel(mats); scene.add(tunnelG); decorTunnel(tunnelG);

// riflessi: panorama scurito come environment (leggero, solo per metallo/umido)
const environmentReady = new Promise(resolve => new THREE.TextureLoader().load('assets/tex/bath_bg.jpg', (t) => {
  t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromEquirectangular(t).texture; scene.environmentIntensity = 0.18;
  pm.dispose();
  resolve();
}, undefined, () => resolve()));

const lights = createLights(scene, camera);
const dust = createDust(camera);
const audio = createAudio();
const controls = createControls();
const player = createPlayer(camera, controls, audio);
const rats = createRats({ camera, player, audio });
const instab = createInstability(audio);
const rgbShift = createRgbShift(renderer);

// ---------- oggetti di scena ----------
const gl = new GLTFLoader();
const initialResources = [];
function normalize(obj, h) {
  const b = new THREE.Box3().setFromObject(obj), s = h / (b.max.y - b.min.y);
  obj.scale.multiplyScalar(s); b.setFromObject(obj);
  const c = b.getCenter(new THREE.Vector3()); obj.position.sub(new THREE.Vector3(c.x, b.min.y, c.z));
  const g = new THREE.Group(); g.add(obj); return g;
}
function place(url, h, x, y, z, ry, cb) {
  initialResources.push(new Promise(resolve => gl.load(url, (g) => {
    const o = normalize(g.scene, h); o.position.set(x, y, z); o.rotation.y = ry;
    o.traverse((m) => { if (m.isMesh) { m.material.envMapIntensity = 0.6; } });
    scene.add(o); cb?.(o);
    resolve();
  }, undefined, (e) => { console.warn(url, e); resolve(); })));
}
// lampade a gabbia appese alla volta
LAMPS.forEach((z, i) => place('assets/models/lamp.glb', 0.32, 0, H0 + W - 0.62, z, 0, (o) => {
  const emis = []; o.traverse((m) => { if (m.isMesh && m.material.emissive) { m.material = m.material.clone(); m.material.emissive.set(0xcfe0ff); emis.push(m.material); } });
  o.userData.setGlow = (l) => emis.forEach((m) => (m.emissiveIntensity = 2.4 * l));
  lights.lamps[i].mesh = o;
  // cavo
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.5, 5), new THREE.MeshBasicMaterial({ color: 0x050505 }));
  cord.position.set(0, H0 + W - 0.2, z); scene.add(cord);
}));
place('assets/models/slamp2.glb', 0.9, 1.15, 1.55, -18.4, -Math.PI / 2); place('assets/models/slamp2.glb', 0.9, 1.15, 1.55, -43, -Math.PI / 2);
place('assets/models/can.glb', 0.12, -0.7, 0, -4.5, 0.6);
place('assets/models/can.glb', 0.12, 0.55, 0, -29, 2.1);
place('assets/models/tank.glb', 0.55, -W + 0.3, 0, -36, 0.3);
place('assets/models/rim.glb', 0.5, 0.75, 0, -41, 1.2);
place('assets/models/cam.glb', 0.3, -W + 0.12, 2.0, -12, Math.PI - 0.55);   // punta avanti nel corridoio, leggermente verso il centro: guarda alle spalle chi l'ha appena superata

// ---------- evento ----------
const glassEvent = createGlassEvent({ scene, renderer, camera, player, audio, lights, instab });
const drainPresence = createDrainPresence({ scene, tunnel: tunnelG, player, lights, audio, glass: glassEvent,
  isActive: () => story?.current() === 'tunnel' && !story.busy() && tunnelG.visible && !dawn?.active,
  reduced: matchMedia('(prefers-reduced-motion: reduce)').matches });
// Approved in Laya; the exact same flow now applies to every version.
const drainFlowReady = import('./events/drain-presence-laya.js')
  .then(({refineLayaDrain})=>refineLayaDrain(drainPresence))
  .catch(error=>console.warn('Smoke flow unavailable; keeping the original effect',error));
// porta laterale del tunnel + passaggio che si piega (?porta=0 la spegne; i varchi restano chiusi dai tamponi)
const sideFold = createSideFold({ scene, tunnel: tunnelG, mats, player, camera, audio, lights, instab, gaze, getSpace: () => space, say: (...a) => say(...a) });
if (new URLSearchParams(location.search).get('porta') === '0') { sideFold.enabled = false; sideFold.group.visible = false; player.constrainMove = null; tunnelG.userData.plugs[0].visible = true; }

// grana della pellicola (leggerissima, generata una volta)
try {
  const nc = document.createElement('canvas'); nc.width = nc.height = 128; const nx = nc.getContext('2d'), im = nx.createImageData(128, 128);
  for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  nx.putImageData(im, 0, 0); $('grain').style.backgroundImage = `url(${nc.toDataURL('image/png')})`;
} catch (_) {}
// ---------- flusso ----------
let space = null, breath = null, dawn = null, doorEvent = null, scare = null, hall = null, cellar = null, tower = null, story = null, wh = null, morgue = null, ward = null, ambient = null, notes = null, combat = null;
const flags = { turned: false, mirror: false, door: null, notes: 0, filmKey: false, filmDoorOpen: false };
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
function saveCkpt(room) { if (!CK_ST[room]) return; try { const snap = { room, turned: !!flags.turned, door: flags.door || null, weapon: flags.weapon || null, noGun: !!flags.noGun, notes: [...(notes?.found || [])] }; localStorage.setItem(CK, JSON.stringify(snap)); const r = loadRooms(); r[room] = snap; localStorage.setItem(RK, JSON.stringify(r)); } catch (_) {} }
let restoreCk = false, restoreRoom = null, startOverride;
{ const last = loadCkpt(), b = document.getElementById('ckpt'), menu = document.getElementById('cmenu');
  if (b && menu) {
    const rooms = loadRooms(); if (last?.room && !rooms[last.room]) rooms[last.room] = last;
    const options = [{ room: null, label: 'tunnel (inizio)', start: null }, { room: 'hall', label: 'sala della folla', start: 'porta' },
      ...CK_ORDER.map(room => ({ room, label: room === 'cellar' ? 'cantina e cripta' : CK_ST[room], start: CK_ST[room] })),
      ...(!PKEY?[{room:'chapel',label:'cappella impossibile',start:'cappella'}]:[])];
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
  } }

const warm = new THREE.PointLight(0xff9a50, 0, 15, 1.7); scene.add(warm);
const flash = new THREE.PointLight(0xffd9a0, 0, 28, 1.6); scene.add(flash);   // lampo dello sparo
let state = 'loading', last = 0, time = 0, paused = false, ended = false;
let started = false, entering = false;
const hint = $('subtitle');
let narrativeDirector;
const say = createNarration({ element: hint, blocked: () => narrativeDirector?.quiet() || false });
narrativeDirector = createNarrativeDirector({
  read: () => ({ story, sideFold, ward, cellar, tower, wh, morgue, space, combat, scare, dawn, doorEvent, glassEvent, drainPresence, player, flags, ended, paused }), audio, say, speak: whisperLine,
});
function narrativeStep(dt) { if(ward?.chapel?.occupied)return; narrativeDirector.update(dt); say.update(dt); if (!dawn?.active && !ended) story?.update(dt); }

// COME SI GIOCA: due anelli con un puntino che si trascina, uno per metà schermo; ognuno sparisce quando tocchi quella metà (o dopo 14 s)
function showHowto() {
  const h = $('howto'); if (!h) return; h.classList.remove('hidden'); requestAnimationFrame(() => h.classList.add('on'));
  const used = { l: false, r: false }, hide = (k) => { if (used[k]) return; used[k] = true; h.querySelector('.ht.' + k)?.classList.add('gone'); if (used.l && used.r) setTimeout(() => h.classList.add('hidden'), 900); };
  const onDown = (e) => { if (e.clientX < innerWidth * 0.5) setTimeout(() => hide('l'), 500); else setTimeout(() => hide('r'), 500); };
  addEventListener('pointerdown', onDown); setTimeout(() => { hide('l'); hide('r'); removeEventListener('pointerdown', onDown); }, 14000);
}

async function enter() {
  whisperLine.prepare();
  if (entering || started) return; entering = true;
  const desiredStart = startOverride === undefined ? q.get('start') : startOverride;
  const requestedStart = PKEY&&desiredStart==='cappella'?null:desiredStart;
  $('ckpt').disabled = true;
  scare ??= createScare({ scene, camera, player, audio, lights, instab, finish: (m, f) => (dawn ? dawn.start(m) : finish(m, f)) });
  hall ??= createHall({ scene, mats, lights });
  story ??= createStory({ scene, camera, controls, player, audio, hall, getCellar: () => cellar, getTower: () => tower, getWh: () => wh, getMorgue: () => morgue, getWard: () => ward, say, lights, instab, prepare: prepareScene, onRoom: (name) => saveCkpt(name) });
  combat ??= createCombat({ scene, camera, player, audio, lights, instab, say, flash, scare, ui: { aimAll: (b) => { controls.aimAll = b; if (b) { controls.move.x = controls.move.y = 0; $('stick').style.opacity = 0; } }, label: (t) => ($('fire').textContent = t), cool: (b) => $('fire').classList.toggle('cool', b), show: (b) => { $('fire').classList.toggle('hidden', !b); $('dot').classList.toggle('hidden', !b); } } });
  ward ??= createWard({ scene, mats, player, camera, audio, lights, instab, say, renderer, gaze, planetSky:sideFold.landscape,soleLight:warm, prepare: prepareScene, getCellar: () => cellar, getMorgue: () => morgue, get story() { return story; },actBtn:$('act'),fade:$('fade'),subtitle:hint,stopVoices:stopWhispers });
  morgue ??= createMorgue({ scene, mats, player, camera, audio, lights, instab, say, hall, story, flags, gaze, actBtn: $('act') });
  ambient ??= createAmbient({ player, audio, story, combat });
  wh ??= createWarehouse({ scene, mats, player, camera, audio, lights, renderer, instab, say, hall, combat, story, flags, gaze, actBtn: $('act') });
  space ??= createSpaceFall({ renderer, camera, player, audio, say });
  cellar ??= createCellar({ scene, mats, player, camera, renderer, audio, lights, instab, say, hall, flags, story, flash, warm, space, gaze, actBtn: $('act'), onSave: () => saveCkpt('cellar') });
  tower ??= createTower({ scene, mats, player, camera, audio, lights, instab, say, flags, scare, finish: (m, f, l) => (dawn ? dawn.start(m) : finish(m, f, l)), warm, actBtn: $('act'), combat });
  const endingStart=()=>{combat?.hideAll();tower?.leave();say.reset();audio.stopMotif?.();stopWhispers();$('act').classList.add('hidden');$('stick').style.opacity='';};
  dawn ??= ward.chapel
    ? createChapelEpilogue({chapel:ward.chapel,story,camera,player,audio,lights,instab,finish,onStart:endingStart})
    : createDawn({scene,camera,player,audio,lights,instab,say,finish,onStart:()=>{combat?.hideAll();say.reset();audio.stopMotif?.();stopWhispers();},hall});
  // topi: vicino ai muri e alle cose, scappano di scatto quando ti avvicini (una volta sola ciascuno)
  if (!window.__ratsDone) { window.__ratsDone = true;
    rats.add(scene, { x: 1.0, z: -9.5, ry: 0.4, hide: [[1.12, -10.4], [1.2, -18.3]] });                                                  // tunnel, lungo il muro destro
    rats.add(cellar.group, { x: 2.2, z: -204.5, ry: 2.2, hide: [[3.6, -205.6], [3.75, -208]] });                                         // cantina, vicino ai rottami
    rats.add(cellar.group, { x: -2.4, z: -215.0, ry: 0.9, hide: [[-3.7, -218], [-3.65, -222.8]] });                                      // cantina, lato dello specchio
    rats.add(morgue.group, { x: -3.95, z: -509.5, ry: -1.9, hide: [[-4.05, -511.6], [-4.05, -513.9]] });                                   // obitorio, contro il muro sinistro
    rats.add(morgue.group, { x: 3.95, z: -509.8, ry: 1.9, hide: [[4.05, -511.4], [4.1, -513.2]] });                                        // obitorio, contro il muro destro
    rats.add(wh.group, { x: -2.6, z: -416.0, ry: 5.0, hide: [[-5.0, -417.2], [-5.4, -421]] });                                           // magazzino, sotto uno scaffale
    rats.add(wh.group, { x: 2.8, z: -420.0, ry: 1.0, hide: [[5.0, -421.5], [5.3, -424.4]] });
    rats.add(wh.group, { x: -1.2, z: -428.0, ry: 3.3, hide: [[-4.2, -430.5], [-5.2, -431.4]] });
    rats.add(tower.group, { x: -2.6, z: -309.0, ry: 2.6, hide: [[-6.0, -309.6], [-6.4, -312]] });                                        // torre, vicino alla stufa
  }
  combat.actBtn = $('act');
  const WZ = -400, CZ = -200, MZ = -500, TZ = -300;   // z0 delle stanze (vedi i moduli)
  notes ??= createNotes({ camera, player, audio, story, say, instab, flags,
    def: { room: 'cellar', parent: cellar.group, p: [3.97, 1.5, CZ - 7], ry: -Math.PI / 2 },
  });
  // Disegno in cantina; l'obitorio aggiornato e' comune a tutte le versioni.
  // Letto d'ospedale con le sue texture, nel magazzino contro il muro destro
  if (!window.__bed) { window.__bed = true; gl.load('assets/models/hs_bed.glb', (g) => { const o = g.scene, b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3()), long = Math.max(sz.x, sz.z), k = 2.0 / long; o.scale.setScalar(k); b.setFromObject(o); const c = b.getCenter(new THREE.Vector3()); o.position.sub(new THREE.Vector3(c.x, b.min.y, c.z));
      o.traverse((m) => { if (m.isMesh) { m.material.color?.multiplyScalar(0.42).lerp(new THREE.Color(0.3, 0.22, 0.17), 0.15); m.material.roughness = Math.max(0.6, m.material.roughness ?? 0.7); } });
      const h = new THREE.Group(); h.add(o); h.position.set(-5.3, 0, WZ - 12.6); h.rotation.y = (sz.x > sz.z ? Math.PI / 2 : 0) + 0.03; wh.group.add(h); window.__bedObj = h; }); }
  if (!window.__pics) { window.__pics = true;
    writingDecals(cellar.group, [{ img: 'assets/tex/pic_drawing.jpg', aspect: 1.004, p: [3.96, 1.5, CZ - 4.5], wall: '-x', w: 0.9, rot: 0.04, a: 1, plain: true }]);
    // quadri e foto inquietanti (Gemini), uguali in tutte le versioni: ad altezza sguardo, su tratti di muro liberi (aspect = larghezza/altezza dell'immagine)
    const pic = (n, asp, x, y, z, wall, w, rot) => ({ img: 'assets/tex/pic_' + n + '.webp', aspect: asp, p: [x, y, z], wall, w, rot, a: 1, plain: true });
    // GRUPPI (stesso criterio in tutte le versioni): cantina = i due disegni dei bambini vicini; obitorio parete destra = anatomia, uomo a carboncino, famiglia + murale largo;
    // magazzino = corridoio, finestra e santo vicini, sopra il letto
    writingDecals(cellar.group, [pic('drawing2', 1.442, 3.96, 1.5, CZ - 5.9, '-x', 1.0, -0.03)]);
    // Le tre immagini passano vicino all'ingresso; la composizione occupa il tratto piu' avanti.
    const morguePhotoShift = 4;
    writingDecals(morgue.group, [pic('anatomy', 0.755, 4.22, 1.5, MZ - 5.8 + morguePhotoShift, '-x', 0.6, 0.02), pic('charcoal', 0.756, 4.22, 1.5, MZ - 7.0 + morguePhotoShift, '-x', 0.55, -0.02), pic('family', 1.287, 4.22, 1.5, MZ - 8.4 + morguePhotoShift, '-x', 0.75, 0.02)]);
    // MURALES GIGANTI (affreschi scrostati), uno per ambiente grande, a riempire una campata intera tra due pilastri (sempre uguali in tutte le versioni)
    addInfernalMural(scene);   // dipinto infernale: stessa campata, intero sotto l'imposta della volta
    writingDecals(wh.group, [{ ...pic('mural_corridor', 1.2959, -5.96, 3.0, WZ - 18.6, '+x', 4.7, 0), rot: 0, a: 0.94 }]);              // magazzino, parete sinistra
    writingDecals(wh.group, [{ img: 'assets/tex/pic_burn_figure.webp', aspect: 0.4879, p: [5.96, 0.93, WZ - 19.4], wall: '-x', w: 0.89, rot: 0, a: 1, plain: true }]);   // magazzino (dove e' partito il fuoco): una sagoma umana bruciata sul muro, una sola in tutto il gioco
    writingDecals(wh.group, [{ ...pic('mural_demon', 1.1765, 5.94, 3.2, WZ - 12.6, '-x', 4.7, 0), rot: 0, a: 0.94 }]);              // magazzino, parete destra (di fronte al gruppo sopra il letto)
    writingDecals(hall.group, [{ ...pic('mural_ritual', 1.8534, 5.97, 2.6, -56.95, '-x', 4.7, 0), rot: 0, a: 0.94, glow: 0.14 }]);              // sala della folla: un solo murale (rito, sbiadito e usurato): vedi la scritta, poi la prima colonna, poi il murale
    // Torre: due murali ai lati della porta in fondo (gli ultimi che vedi) e tre in alto sui muri lunghi, sopra la stufa. Magazzino: due in alto (sopra scaffali e tubi).
    writingDecals(tower.group, [{ ...pic('mural_angel', 1.808, -3.0, 3.6, TZ - 17.97, '+z', 3.6, 0), rot: 0, a: 0.94, glow: 1.0 }]).forEach(weatherMuralEdges);   // torre, in fondo: a sinistra della porta gli angeli (angelico), a destra il trono con la folla in ginocchio (malefico)
    writingDecals(tower.group, [{ ...pic('mural_throne', 1.012, 2.5, 3.6, TZ - 17.97, '+z', 2.6, 0), rot: 0, a: 0.8, glow: 0.08 },
      { ...pic('mural_inferno', 0.9049, -6.94, 4.6, TZ - 12.6, '+x', 3.07, 0), rot: 0, a: 0.94, glow: 0.2 }, { ...pic('mural_eyes', 2.368, -6.94, 5.0, TZ - 6.6, '+x', 4.7, 0), rot: 0, a: 0.94, glow: 0.2 }, { ...pic('mural_faces', 1.2526, 6.94, 5.0, TZ - 6.6, '-x', 4.2, 0), rot: 0, a: 0.94, glow: 0.2 }]).forEach(weatherMuralEdges);
    writingDecals(cellar.group, [{ ...pic('mural_angels', 1.0, -3.94, 2.2, CZ - 5.5, '+x', 3.0, 0), rot: 0, a: 0.94, glow: 0.2 }]);   // cantina, parete sinistra prima dello specchio: gli angeli senza volto
    // cantina: la parete in fondo e' un murale intero attorno alla porta d'uscita (il vano della porta e' trasparente nel disegno)
    writingDecals(cellar.group, [{ ...pic('mural_door', 1.8018, 0, 2.22, CZ - 23.985, '+z', 8.0, 0), rot: 0, a: 0.96, glow: 0.16 }]);
    writingDecals(wh.group, [{ ...pic('mural_fire', 1.2373, -5.94, 4.4, WZ - 24.6, '+x', 3.2, 0), rot: 0, a: 0.94, glow: 0.2 }]);
    writingDecals(wh.group, [{ ...pic('mural_skull', 1.0, 5.94, 3.4, WZ - 24.6, '-x', 2.8, 0), rot: 0, a: 0.94, glow: 0.2 }]);              // magazzino, parete destra
    writingDecals(tower.group, [{ ...pic('mural_nun', 0.9340, 6.94, 3.2, TZ - 12.6, '-x', 3.2, 0), rot: 0, a: 0.94 }]).forEach(weatherMuralEdges);       // torre, parete destra
    writingDecals(wh.group, [pic('corridor', 1.369, -5.96, 1.5, WZ - 11.4, '+x', 0.85, 0.02), pic('window', 1.233, -5.96, 1.5, WZ - 12.55, '+x', 0.85, -0.02), pic('saint', 0.789, -5.96, 1.5, WZ - 13.65, '+x', 0.62, 0.02)])
    createMorgueWall(morgue.group, mats, { x: 4.255, z: MZ - 8.4 });
  }
  // SCRITTE DI SANGUE per le versioni personalizzate (frasi con il suo nome; per Yana anche in ucraino), grandi sui muri
  const WRI = {}[PKEY]
    || (P ? null : { t1: ['std_t1', 2.6, 3.1], t3: ['std_t3', 2.361, 3.3], c2: ['std_c2', 1.36, 2.4], w4: ['std_w4', 2.552, 5.0], o: ['std_o', 2.902, 4.6], h: ['std_h', 1.774, 2.65], m: ['std_m', 2.174, 3.7] });   // versione standard: immagini di sangue (Gemini), senza nome
  // chiunque altro: stesse posizioni, frasi scritte al volo con il font di sangue (js/world/bloodfont.js); [testo, _, larghezza massima]
  const GN = P ? P.name.toUpperCase() : '', GF = P?.f !== false;
  // altezza (m) delle scritte al volo in ogni punto: le frasi nuove (la larghezza segue il testo ed e' comunque limitata allo spazio libero, vedi fit)
  const HGT = { t1: 1.2, t3: 1.3, c2: 1.8, w4: 1.5, o: 1.15, h: 1.6, m: 1.5 };   // altezza massima della scritta (lettere come quelle di Yana: ~35% piu' grandi di prima), larghezza = testo, limitata allo spazio libero
  // versione standard: stesse scritte, senza nome (generiche); le altre: con il nome
  const GT = P ? { t1: GN + ',\nTI HANNO VISTO', t3: 'NON È LA TUA\nFACCIA, ' + GN, c2: GN + ',\nGIRATI', w4: 'NON SEI ' + (GF ? 'SOLA' : 'SOLO') + ',\n' + GN, o: GN + ',\nQUI TI HANNO ' + (GF ? 'LEGATA' : 'LEGATO'), h: 'TI STAVANO\nASPETTANDO,\n' + GN, m: 'NON C\'È VIA\nD\'USCITA, ' + GN }
    : { t1: 'NON\nFERMARTI', t3: 'NON È LA TUA\nFACCIA', c2: 'DIETRO\nDI TE', w4: 'NON SEI\nSOLO', o: 'QUI TI HANNO\nLEGATO', h: 'TI STAVANO\nASPETTANDO', m: 'NON C\'È\nUSCITA' };
  if (PKEY === 'yana') { GT.c2 = 'ОБЕРНИСЬ,\nЯНО'; GT.h = 'ТЕБЕ\nЧЕКАЛИ,\nЯНО'; GT.m = 'НЕМАЄ\nВИХОДУ, ЯНО'; }   // Yana e' ucraina: alcune frasi in ucraino (lettere cirilliche vere)
  const WR = WRI || Object.fromEntries(Object.entries(GT).map(([k, t]) => [k, [t, 0, HGT[k] * (P ? 1.35 : 1) * bloodText(t).aspect]]));   // chiunque altro (e la versione standard): stesse posizioni, frasi scritte al volo con il font di sangue (js/world/bloodfont.js)
  { const T1 = P ? GN + ',\nMORIRAI QUI' : 'MORIRAI\nQUI'; WR.t1 = [T1, 0, HGT.t1 * (P ? 1.35 : 1.15) * bloodText(T1).aspect]; }   // prima scritta del tunnel, per tutte le versioni (nome o no): lettere vere di sangue
  const spec = (k) => (WRI && k !== 't1') ? { img: 'assets/tex/wr_' + WR[k][0] + '.png', aspect: WR[k][1] } : { text: WR[k][0], aspect: bloodText(WR[k][0]).aspect };
  if (WR && !window.__writ) { window.__writ = true;
    // CRITERIO: ogni scritta sta al CENTRO dello spazio libero tra due elementi fissi (costoloni del tunnel, pilastri della cantina) e la sua larghezza e' limitata allo spazio, cosi' niente la taglia
    const fit = (a, b, k, thick, maxW) => ({ z: (a + b) / 2, w: Math.min(maxW ?? WR[k][2], Math.abs(a - b) - thick - 0.5) });
    const t1 = fit(RIBS[1], RIBS[2], 't1', 0.5), t3 = fit(RIBS[4], RIBS[5], 't3', 0.5), c2 = fit(CZ - 13, CZ - 18, 'c2', 0.9);   // tunnel: prima e dopo il vetro; cantina: dopo lo specchio
    { const gem = false;   // frasi generate (standard e nomi): stessa dimensione di prima, ma piu' in basso: la cima della scritta sta sotto il tubo sottile (1,62 m) e le colature scendono fino a terra
      const ty = (w, k) => (gem && k !== 't1' ? 1.0 : 1.5 - (w / spec(k).aspect) / 2);
      writingDecals(scene, [{ ...spec('t1'), p: [-1.38, ty(t1.w, 't1'), t1.z], wall: '+x', w: t1.w }, { ...spec('t3'), p: [-1.38, ty(t3.w, 't3'), t3.z], wall: '+x', w: t3.w }]); }
    writingDecals(cellar.group, [{ ...spec('c2'), p: [-3.96, 1.7, c2.z], wall: '+x', w: c2.w }]);
    // obitorio: muro sinistro (parte verde, sopra le piastrelle), al centro della sala
    const morgueWriting = writingDecals(morgue.group, [{ ...spec('o'), p: [-4.22, 2.1, MZ - 6.6], wall: '+x', w: Math.min(WR.o[2], 6.0) }])[0];
    morgue.seep?.attachWriting(morgueWriting);
    // sala dei mostri: sui due muri laterali, tra la porta chiusa e il primo pilastro (e' li' che guardi mentre ti giri); stesso centro, larghezza limitata allo spazio
    { const hz = Z_END - 0.35, hs = fit(hz, hz - 3.15, 'h', 0, WR.h[2] + 1); writingDecals(hall.group, [{ ...spec('h'), p: [-5.99, 1.7, hs.z], wall: '+x', w: hs.w }, { ...spec('h'), p: [5.99, 1.7, hs.z], wall: '-x', w: hs.w }]); }
    // magazzino: muro sinistro, tra due pilastri (sotto la lampada a muro, lontano dagli scaffali)
    { const ws = fit(WZ - 21.6, WZ - 27.6, 'm', 0.9, WR.m[2]); writingDecals(wh.group, [{ ...spec('m'), p: [-5.96, 1.6, ws.z], wall: '+x', w: ws.w }]); }
    // simbolo (occhio) a sangue, riempitivo: 3 volte lungo il percorso, in punti vuoti (tunnel muro destro, cantina muro sinistro, magazzino muro destro)
    { const sg = 'assets/tex/wr_sigil.png', A = 0.844, tz = -36.6;   // muro destro (dopo la porta laterale, prima del costolone a -38), tra due costoloni, lontano da lampade e cavi
      writingDecals(scene, [{ img: sg, aspect: A, p: [1.38, 1.45, tz], wall: '-x', w: 1.1 }]);
      writingDecals(cellar.group, [{ img: sg, aspect: A, p: [-3.96, 1.6, CZ - 20.5], wall: '+x', w: 1.6 }]);
      writingDecals(wh.group, [{ img: sg, aspect: A, p: [5.96, 1.9, WZ - 6.6], wall: '-x', w: 1.7 }]); }
    // tre simboli di sangue (casa, occhio che piange, faccia triste): uno nel tunnel, uno nel corridoio del reparto, uno nell'obitorio
    writingDecals(scene, [{ img: 'assets/tex/sym_house.png', aspect: 0.9042, dry: true, p: [-1.38, 1.1, -7.0], wall: '+x', w: 0.62, rot: -0.04 }]);
    writingDecals(morgue.group, [{ img: 'assets/tex/sym_face.png', aspect: 1.0278, dry: true, p: [-4.22, 1.7, MZ - 10.5], wall: '+x', w: 0.8, rot: 0.03 }]);
    // solo Laya: scritte in thailandese, col sangue, sulla parete destra del primo corridoio (tra due costoloni, a destra del tubo)
    if (PKEY === 'laya') writingDecals(scene, [{ img: 'assets/tex/wr_thai.webp', aspect: 2.2928, dry: true, p: [1.375, 1.0, -42.45], wall: '-x', w: 2.7 }]);   // muro destro, tra le ultime due costole (lontano dal simbolo e dalla mano a z -34.8)
    // solo Elisa: scherzo, sul muro destro del tunnel tra due costoloni
    if (PKEY === 'elisa') { const pz = -42.4, T = 'PAGLIACCINA\nSEXY', ta = bloodText(T).aspect; writingDecals(scene, [{ text: T, aspect: ta, p: [1.38, 1.6, pz], wall: '-x', w: Math.min(0.75 * ta, 2.2) }]); }
    // solo Yana: frase piccola e bassa, quasi nascosta, sul muro destro del tunnel (poco in vista)
    if (PKEY === 'yana') { const T = 'Я ТЕБЕ\nБАЧУ', ta = bloodText(T).aspect; writingDecals(scene, [{ text: T, aspect: ta, p: [1.38, 1.4, -42.4], wall: '-x', w: Math.min(0.7 * ta, 1.7) }]); }   // Yana: frase ucraina piccola («io ti vedo») con le lettere vere
    const towerSpec = spec('w4');
    const towerWidth = Math.min(4.2, towerSpec.aspect * 2.4);   // grande ma intera nella vista verticale quando ci si gira; anche i nomi restano sopra la porta
    const towerMessage = writingDecals(tower.group, [{ ...towerSpec, p: [0, 4.3, TZ - 0.05], wall: '-z', w: towerWidth }])[0];
    towerMessage.name = 'scritta-torre-non-sei-solo';
  }
  doorEvent ??= createDoorEvent({ scene, player, audio, lights, instab, say, camera, hall, onHallDone: (turned) => { flags.turned = turned; story.goto('cellar', true); } });
  $('enter').disabled = true;
  endMsgs();
  try { await audio.start(); audio.heartbeat?.(); navigator.vibrate?.(30); } catch (_) {}
  try { const el = document.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el, { navigationUI: 'hide' })?.catch?.(() => {}); } catch (_) {}
  try { await screen.orientation?.lock?.('portrait'); } catch (_) {}
  if (q.get('allunga') === '1') { breath = createBreath({ scene, audio, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches }); breath.refresh(); setTimeout(() => breath?.refresh(), 3000); }   // allungamento del tunnel: spento di default, solo con ?allunga=1 (provato e scartato)
  // Finish existing startup resources before taking shader/light snapshots.
  await Promise.all([environmentReady, materialsReady(), decorReady(tunnelG), doorEvent.ready, space.ready, ...initialResources]);
  if (sideFold.enabled) await sideFold.prepare(renderer);   // texture GPU e shader del paesaggio pronti prima di lasciare il menu
  await drainFlowReady;
  await drainPresence.prepare(renderer, camera);
  // Every entry route, including a direct tower/checkpoint start, has the final
  // chapel decoded and warmed before play. Death never starts a loading phase.
  await ward.chapel?.prepare();
  await hall.prepare(renderer, camera, [dust.pts]);
  if (!restoreCk && (!requestedStart || requestedStart === 'porta')) await prepareScene();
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
    if (ck) notes.restore(ck.notes);
    if (st === 'epilogo'||st==='cappella') { glassEvent.state = 'done'; glassEvent.done = true; doorEvent.state = 'over'; dawn.start(q.get('turned') === '1' ? ENDINGS.B : ENDINGS.A); }
    if (st === 'reparto') { glassEvent.state = 'done'; glassEvent.done = true; doorEvent.state = 'over';story.goto('ward'); }
    if (st === 'cantina' || st === 'torre' || st === 'magazzino' || st === 'obitorio') { glassEvent.state = 'done'; glassEvent.done = true; doorEvent.state = 'over'; if (st === 'torre' && flags.weapon === 'axe') combat.giveAxe(); story.goto(st === 'cantina' ? 'cellar' : st === 'obitorio' ? 'morgue' : st === 'magazzino' ? 'warehouse' : 'tower'); if (st === 'cantina' && q.get('specchio')) setTimeout(() => { player.pos.set(-1.3, 1.62, -210); player.yaw = Math.PI / 2; player.pitch = 0.02; }, 4500); } }   // ?start=cantina&specchio=1: direttamente davanti allo specchio

  controls.enabled = !story.busy(); started = true; state = 'play';
  if (!story.busy()) $('fade').style.opacity = 0;
  setTimeout(() => {if(!ward?.chapel?.finale)instab.show();}, 4000);
  if (!requestedStart && !restoreCk) setTimeout(showHowto, 1800);
  if (!requestedStart && !restoreCk) {
    story.schedule(13.5, () => story.tell('tunnel'));
    story.schedule(9.5, () => say(P ? P.name + '. non guardare dietro, dicevano.' : 'non guardare dietro, dicevano.', 4200));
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

function finish(msg, fast = false, light = false) {
  if (ended) return; ended = true; controls.enabled = false; instab.hide(); say.reset(); audio.stopMotif?.(); stopWhispers();
  $('endtext').innerText = msg || 'fine';
  const n = /^non ti sei girat/.test(msg || '') ? 1 : /^ti sei girat/.test(msg || '') ? 2 : 0;
  $('endsub').textContent = (n ? `finale ${n} di 2` : '');
  setTimeout(() => audio.duck(0, 1.5), 400);
  $('fade').style.background = light ? '#dfe8e2' : '#000'; $('fade').style.transition = fast ? 'opacity .25s' : 'opacity 3s'; $('fade').style.opacity = 1;
  setTimeout(() => $('end').classList.remove('hidden'), fast ? 1800 : 3200);
}
$('again').addEventListener('click', () => location.reload());
$('act').addEventListener('click', () => { if (paused || state !== 'play') return; if(ward?.chapel?.near)ward.chapel.act();else if (cellar?.shrine.near) cellar.shrine.act(); else if (cellar?.keypad?.near) cellar.keypad.act(); else if (cellar?.portalNear) cellar.enterPortal(); else if (wh && wh.nearGate) wh.openGate(); else if (wh && wh.near) wh.take(); else if (tower && tower.near) tower.open(); else if (morgue && morgue.near) morgue.open(); else if (combat && combat.canLower) combat.lower(); });
addEventListener('keydown',e=>{if(e.code==='KeyE'&&!e.repeat&&!paused&&state==='play'&&ward?.chapel?.near)ward.chapel.act();});
$('fire').addEventListener('pointerdown', (e) => { e.preventDefault(); if (!paused && state === 'play') combat?.fire(); });
addEventListener('keydown', (e) => { if (e.code === 'Space' && !paused && state === 'play') combat?.fire(); if (e.code === 'KeyE' && !e.repeat && !paused && state === 'play' && cellar?.shrine.near) cellar.shrine.act(); if (e.code === 'KeyE' && !e.repeat && !paused && state === 'play' && cellar?.keypad?.near) cellar.keypad.act(); if (e.code === 'KeyE' && !e.repeat && !paused && state === 'play' && cellar?.portalNear) cellar.enterPortal(); });

function tick(dt, hallDt = dt) {
  const chapel=ward?.chapel;
  if(chapel?.occupied){
    chapel.update(dt,time);time+=dt;player.update(dt,time);audio.setListener(camera);lights.update(dt,time,player.pos.z,player.pos.x);if(chapel.finale)instab.hide();else instab.update(dt);return;
  }
  doorEvent?.update(hallDt);
  scare?.update(dt);
  hall?.update(hallDt, camera);
  dust.update(dt, time);
  dawn?.update(dt);
  cellar?.update(dt);
  tower?.update(dt, time);
  wh?.update(dt); morgue?.update(dt); ward?.update(dt); ambient?.update(dt); notes?.update(dt); rats.update(dt);
  combat?.update(dt, time);
  time += dt;
  player.update(dt, time);
  cellar?.drawWindow?.();
  sideFold.update(dt); sideFold.applyCamera();
  breath?.update(dt, player.pos.z);
  if (ward?.bend?.active) ward.bend.applyCamera(dt);   // ?piega=1: la camera segue il reparto piegato
  audio.setListener(camera);
  drainPresence.update(dt);
  lights.update(hall?.active ? hallDt : dt, time, player.pos.z, player.pos.x);
  glassEvent.update(dt, time);
  narrativeStep(dt);
  instab.update(dt);
  if (doorEvent?.ended) finish();
}

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.max(0, (now - last) / 1000), dt = Math.min(0.05, elapsed); last = now;
  if (paused || state === 'loading') { if (state === 'loading') { updateVisibleWorldMatrices(scene); renderer.render(scene, camera); } return; }
  if (story?.preparing?.()) return;   // sotto il nero, GPU dedicata alla preparazione; niente eventi o misure FPS falsate
  // caduta nello spazio (dopo il portale): scena a parte, si guarda intorno ma non ci si muove
  if (space?.active) { time += dt; player.update(dt, time); space.update(dt); narrativeStep(dt); audio.setListener(camera); space.render(); space.perf(elapsed); return; }
  // La regia della sala usa il tempo reale; movimento e collisioni mantengono il passo limitato.
  if (!(window.__g && window.__g.hold)) tick(dt, elapsed);
  updateVisibleWorldMatrices(scene);
  if(!ward?.chapel?.occupied)glassEvent.preRender();
  rgbShift.update(dt); rgbShift.render(scene, camera);

  // Le attese di caricamento/dissolvenza non misurano la fluidita' della partita.
  if (story?.busy() || ended || (ward?.chapel?.occupied&&ward.chapel.state!=='inside'&&ward.chapel.state!=='ascending')) { adaptiveResolution.reset(); return; }
  const adjustment = adaptiveResolution.sample(elapsed);
  // setPixelRatio ridimensiona gia' il buffer: non riallocarlo una seconda volta.
  if (adjustment?.ratio) { pr = adjustment.ratio; renderer.setPixelRatio(pr); }
  if (adjustment?.trim && !globalThis.__lowQ) { globalThis.__lowQ = true; scene.traverse((o) => { if (o.userData.decor) o.visible = false; }); }
}
requestAnimationFrame((n) => { last = n; frame(n); });

// debug/test: ?debug=1 espone il gioco e permette di saltare avanti
if (q.has('debug')) {
  window.__g = { sideFold, drainPresence, get space() { return space; }, get breath() { return breath; }, rats, say, get notes() { return notes; }, get dawn() { return dawn; }, flags, get combat() { return combat; }, get wh() { return wh; }, get morgue() { return morgue; }, get ward() { return ward; }, get story() { return story; }, get cellar() { return cellar; }, get tower() { return tower; }, get hall() { return hall; }, get scare() { return scare; }, get door() { return doorEvent; }, THREE, scene, camera, player, glassEvent, lights, instab, audio, renderer, enter,
    sim(sec, dt = 0.05) { for (let t = 0; t < sec; t += dt) tick(dt); },
    tp(z, yaw = 0) { player.pos.set(0.1, 1.62, z); player.yaw = yaw; player.pitch = 0; } };
  window.__g.gaze=gaze;
  Object.defineProperty(window.__g,'chapel',{get:()=>ward?.chapel});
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
          out.cellar=cellar;out.ward=ward;out.morgue=morgue;out.wh=wh;out.tower=tower;out.space=space;out.combat=combat;out.scare=scare;out.dawn=dawn;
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
