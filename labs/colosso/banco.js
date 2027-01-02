// BANCO DI PROVA DEL COLOSSO. Non e' una copia: carica la scena vera del gioco (js/events/realm-quartiere.js con js/events/fire-colossus.js) e ne comanda il tempo.
// T = secondi dallo scoppio (negativi: la terra che trema prima). Tornare indietro = ricominciare e correre fin li', muti. ?t=6.6 parte fermo a quell'istante, ?q=low|mid|high, ?ui=0.
import * as THREE from 'three';
import { createRealmQuartiere } from '../../js/events/realm-quartiere.js';
import { WAIT } from '../../js/events/fire-colossus.js';
import { DISTRICT } from '../../js/world/district-door.js';
import { createPlayer } from '../../js/player/player.js';
import { createAudio } from '../../js/audio/audio.js';
import { QUALITY, chooseQuality, createAdaptiveResolution } from '../../js/render/quality.js';

const $ = (id) => document.getElementById(id), q = new URLSearchParams(location.search), { clamp } = THREE.MathUtils;
const START = -4, END = 18, HERE = { x: 34, z: 0 }, MID = new THREE.Vector3(52.7, 6.4, -1.3);
const PHASES = [[-4, 'Prima', 'La terra trema'], [0, 'Scoppio', 'La casa esplode'], [2.1, 'Prima presa', 'Si aggrappa alla casa accanto'], [4.9, 'Si appoggia', 'Si tira su sul muro rimasto'], [7.0, 'Si drizza', 'Il muro cede, lui si srotola'], [9.2, 'Ruggito', 'Il petto si apre'], [13.2, 'Si protende', 'Ti viene addosso'], [15.8, 'Vampata', 'Il fuoco corre per la via']];
const fail = (e) => { console.error(e); $('attesa').hidden = false; $('attesa').style.opacity = 1; $('stato').textContent = 'Non si è caricato. Controlla la connessione e ricarica la pagina.'; };

// ------------------------------------------------ come nel gioco: stessa qualita', stessa risoluzione che si adatta
let saved = q.get('q'); try { saved ??= localStorage.getItem('ng_quality'); } catch (_) {}
const QUAL = chooseQuality(saved, { touch: navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches, memory: navigator.deviceMemory, cores: navigator.hardwareConcurrency }), QC = QUALITY[QUAL];
const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: QC.aa && devicePixelRatio < 2, powerPreference: QUAL === 'low' ? 'default' : 'high-performance', alpha: false });
const pr0 = Math.min(devicePixelRatio || 1, QC.pr), adaptive = createAdaptiveResolution(pr0); let pr = pr0; renderer.setPixelRatio(pr); renderer.toneMapping = THREE.ACESFilmicToneMapping;
const eye = new THREE.PerspectiveCamera(68, 1, .05, 60), orbit = new THREE.PerspectiveCamera(68, 1, .05, 90);
const size = () => { renderer.setSize(innerWidth, innerHeight, false); for (const c of [eye, orbit]) { c.aspect = innerWidth / innerHeight; c.fov = c.aspect < .8 ? 68 : 58; c.updateProjectionMatrix(); } }; addEventListener('resize', size); size();

// ------------------------------------------------ audio vero del gioco, muto mentre si salta nel tempo
const sound = createAudio(); let mute = false, hear = false;
const audio = { bus: () => (mute ? null : sound.bus()), swell: (...a) => { if (!mute) sound.swell(...a); }, scare: () => { if (!mute) sound.scare(); } };
const drag = { x: 0, y: 0 }, controls = { consumeLook: () => { const l = { ...drag }; drag.x = drag.y = 0; return l; }, axes: () => ({ x: 0, y: 0 }) };
const player = createPlayer(eye, controls, null);

const K = { fiamme: 1, fumo: 1, lava: 1, luce: 1, vista: 1 }, NAMES = { fiamme: 'Fiamme', fumo: 'Fumo', lava: 'Lava', luce: 'Luce attorno', vista: 'Luminosità' };
let realm, C, E, step, T = START, play = true, slow = false, hold = null, free = false, alone = false, ended = 0, clock = 0;

async function load() {
  realm = await createRealmQuartiere({ renderer, stone: new THREE.MeshStandardMaterial(), door: DISTRICT.door, audio, player, low: QUAL === 'low' });
  E = realm.colosso; C = E?.body; if (!C?.ok) throw new Error('colosso assente');
  if (realm.boia) { realm.boia.group.visible = false; realm.boia.update = () => {}; }   // qui il boia se n'e' gia' andato
  // i ritocchi si applicano un attimo prima del disegno, sopra i valori della regia
  const draw = C.update; C.update = (dt, cam, h) => { if (dt > 0) { C.fires *= K.fiamme; C.blaze *= K.fiamme; C.smoke *= K.fumo; C.set({ gain: C.U.uGain.value * K.lava }); } draw(dt, cam, h); };
  // il tempo lo decide il banco: la scena chiama il colosso, il colosso riceve l'ora di qui
  step = E.update; E.update = () => {};
  // 'da solo' = si guarda con un occhio che non vede il villaggio (le luci restano, quindi nessuno shader cambia)
  const keep = new Set(); realm.town.casa.fallen.traverse((o) => keep.add(o)); E.crollo.group.traverse((o) => keep.add(o));
  realm.scene.traverse((o) => { if (!(o.isMesh || o.isSprite || o.isLine || o.isPoints)) return; let p = o, town = false; while (p) { town ||= p === realm.town.group; p = p.parent; } const ground = o.geometry?.parameters?.width === 130, sky = o.geometry?.parameters?.radius === 100; if (town && !keep.has(o) && !ground && !sky) o.layers.set(3); });
  for (const c of [eye, orbit]) c.layers.enable(3);
  restart(); realm.update(.02, eye, eye); realm.warm(true); eye.updateMatrixWorld(true); renderer.compile(realm.scene, eye); renderer.render(realm.scene, eye); realm.warm(false);
}

// ------------------------------------------------ il tempo
function restart() {
  E.reset(); T = START; ended = 0; player.pos.set(HERE.x, 1.62, HERE.z); player.yaw = -Math.PI / 2; player.pitch = .12; player.shake = 0; player.frozen = false; C.group.rotation.y = -Math.PI / 2;
  const f = $('colossofade'); if (f) { f.style.transition = 'none'; f.style.opacity = 0; }
}
function advance(dt) {
  if (E.state === 'attesa') { T = Math.min(0, T + dt); step(dt, eye, true, WAIT + T); } else { if (hold !== null) E.t = hold - dt; step(dt, eye, true, WAIT); T = E.t; }
  // la sua luce sul villaggio: il riverbero e la lampada presa in prestito, rifatti dalla regia a ogni passo
  realm.town.glow *= K.luce; for (const o of realm.town.group.children) if (o.isPointLight && (o.distance === 40 || o.distance === 17)) o.intensity *= K.luce;
  player.update(dt, clock);
}
function seek(t) {
  mute = true; if (stale || t < T || E.expelled || E.state === 'attesa') restart(); const h = hold; hold = null;
  if (t <= 0) { T = t; advance(.001); } else { T = Math.max(T, -.001); while (E.state === 'attesa') advance(.01); while (E.t < t - .001) advance(Math.min(.07, t - E.t)); }
  stale = false; player.shake = 0; navigator.vibrate?.(0); mute = false; hold = h === null ? null : Math.max(.001, T); adaptive.reset();
}

// ------------------------------------------------ viste
let az = -Math.PI / 2 + .1, el = -.04, dist = 15.5; const at = new THREE.Vector3();
function view() {
  if (!free) return eye;
  const d = dist * (orbit.aspect < .8 ? 1 : .8); at.set(MID.x + Math.sin(az) * Math.cos(el) * d, Math.max(.5, MID.y + Math.sin(el) * d), MID.z + Math.cos(az) * Math.cos(el) * d); orbit.position.copy(at); orbit.lookAt(MID); return orbit;
}
let want = null, stale = false, next = 0, samples = [], shown = 0;
function frame(dt, real) {
  if (next) { pr = next; next = 0; renderer.setPixelRatio(pr); }   // prima del disegno, senza lampo nero
  if (want !== null) { seek(want); want = null; }
  const d = play ? dt * (slow ? .25 : 1) : 0; clock += d;
  if (d > 0) { if (E.expelled) { ended += dt; if (ended > 1.1) restart(); } else advance(d); } else player.update(0, clock);
  eye.updateMatrixWorld(true); realm.update(d, eye, eye); if (alone) realm.scene.fog.density *= .4;
  const cam = view(); cam.updateMatrixWorld(true); if (hear) sound.setListener(eye);
  renderer.toneMappingExposure = realm.exposure * K.vista; renderer.render(realm.scene, cam);
  // fluidita' vera, come la misura il gioco
  if (real > 0 && real < 1) { samples.push(real); shown += real; const a = adaptive.sample(real); if (a?.ratio) next = a.ratio; }
  if (shown > .5) { const s = samples.reduce((x, y) => x + y, 0); $('peso').textContent = `${Math.round(samples.length / s)} fps, punta ${Math.round(Math.max(...samples) * 1000)} ms`; $('nitido').textContent = pr < pr0 ? `nitidezza ${Math.round(pr / pr0 * 100)}%` : ''; samples = []; shown = 0; }
  if (!line.held) line.value = T; line.style.setProperty('--k', `${clamp((T - START) / (END - START), 0, 1) * 100}%`);
  $('tempo').textContent = `${T.toFixed(1).replace('.', ',')} s`; const i = PHASES.findLastIndex(([t]) => T >= t - .02); if (i !== now) { now = i; $('fase').textContent = PHASES[i]?.[2] ?? ''; buttons.forEach((b, k) => b.setAttribute('aria-pressed', k === i)); if (i >= 0) { const b = buttons[i]; $('fasi').scrollTo({ left: b.offsetLeft - $('fasi').clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' }); } }
}

// ------------------------------------------------ comandi
const line = $('linea'); let now = -2; line.min = START; line.max = END;
const press = (id, v) => $(id).setAttribute('aria-pressed', v), running = (v) => { play = v; $('ferma').textContent = v ? 'Ferma' : 'Riprendi'; };
const jump = (t) => { if (hold !== null) hold = Math.max(.001, t); want = clamp(t, START, END - .2); };
const buttons = PHASES.map(([t, name]) => { const b = document.createElement('button'); b.textContent = name; b.onclick = () => jump(t); $('fasi').append(b); if (t > START) { const m = document.createElement('i'); m.style.left = `calc(9px + (100% - 18px) * ${(t - START) / (END - START)})`; $('miccia').append(m); } return b; });
line.oninput = () => { line.held = true; jump(+line.value); }; line.onchange = line.onpointerup = () => { line.held = false; };
$('ferma').onclick = () => running(!play);
$('lento').onclick = () => { slow = !slow; press('lento', slow); };
// il mostro continua a bruciare e a respirare, ma la scena non va avanti
$('resta').onclick = () => { hold = hold === null ? Math.max(.001, T) : null; if (hold !== null && E.state === 'attesa') want = .5, hold = .5; press('resta', hold !== null); if (hold !== null) running(true); };
$('capo').onclick = () => { hold = null; press('resta', false); want = START; running(true); };
$('giro').onclick = () => { free = !free; press('giro', free); };
$('solo').onclick = () => { alone = !alone; press('solo', alone); for (const c of [eye, orbit]) alone ? c.layers.disable(3) : c.layers.enable(3); };
$('suono').onclick = async () => { hear = !hear; press('suono', hear); if (!hear) { sound.suspend(); return; } await sound.start(); sound.duck(.08, 1); realm.enter(); };
$('apri').onclick = () => { const v = $('ritocchi').hidden; $('ritocchi').hidden = !v; press('apri', v); };
const redo = () => { if (!play) { stale = true; want = T; } };   // da fermo si rifa' lo stesso istante con i valori nuovi
const sliders = Object.keys(K).map((k) => { const l = document.createElement('label'), s = document.createElement('input'), o = document.createElement('output'); s.type = 'range'; s.min = 0; s.max = 2; s.step = .05; l.append(NAMES[k], s, o); $('cursori').append(l); const set = (v) => { K[k] = v; s.value = v; o.textContent = `${Math.round(v * 100)}%`; }; set(1); s.oninput = () => { set(+s.value); redo(); }; return set; });
$('azzera').onclick = () => { sliders.forEach((s) => s(1)); redo(); };
$('copia').onclick = async () => { const text = `Colosso: ${Object.keys(K).map((k) => `${NAMES[k].toLowerCase()} ${Math.round(K[k] * 100)}%`).join(', ')}`; try { await navigator.clipboard.writeText(text); $('copia').textContent = 'Copiati'; } catch (_) { prompt('Copia i valori', text); } setTimeout(() => { $('copia').textContent = 'Copia valori'; }, 1500); };
const cv = $('gl'), touch = new Map(); let gap = 0, moved = 0;
cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); touch.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; if (touch.size === 1) moved = 0; else moved = 99; };
cv.onpointerup = (e) => { touch.delete(e.pointerId); gap = 0; if (moved < 8 && !touch.size) document.body.classList.toggle('nascosto'); }; cv.onpointercancel = (e) => { touch.delete(e.pointerId); gap = 0; };
cv.onpointermove = (e) => { const last = touch.get(e.pointerId); if (!last) return; const dx = e.clientX - last[0], dy = e.clientY - last[1]; touch.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
  if (touch.size > 1) { const [a, b] = [...touch.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) dist = clamp(dist * gap / d, 4, 30); gap = d; } else if (free) { az -= dx * .007; el = clamp(el + dy * .004, -.33, 1.2); } else { drag.x += dx; drag.y += dy; } };
cv.onwheel = (e) => { dist = clamp(dist * (1 + e.deltaY * .001), 4, 30); };
addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); running(!play); } });
document.addEventListener('visibilitychange', () => { adaptive.reset(); if (hear) document.hidden ? sound.suspend() : sound.resume(); });

load().then(() => {
  if (q.has('t')) { running(false); want = clamp(+q.get('t'), START, END - .2); } if (q.get('ui') === '0') document.body.classList.add('nascosto');
  window.__c = { E, C, K, realm, renderer, eye, orbit, seek, get T() { return T; } };
  let last = 0; renderer.setAnimationLoop((n) => { const real = last ? (n - last) / 1000 : 0; last = n; frame(Math.min(.05, real), real); });
  $('attesa').style.opacity = 0; setTimeout(() => { $('attesa').hidden = true; }, 500); window.ok = true;
}).catch(fail);
