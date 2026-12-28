// L'ARENA: banco di prova di tutti i personaggi (i quattro combattenti e le creature di creature.js) nella cattedrale in rovina del gioco. Non fa parte del gioco.
// Duello: due che combattono da soli, chi vince resta e ne entra un altro. Tutti e quattro: mischia. Comando io: le mosse a pulsante contro un avversario.
// ?modo=duello|mischia|prova · ?a=boia&b=agnese · ?buio=1 · ?seed=7 · ?fermo=1 (il tempo lo manda avanti window.__arena.step)
import * as THREE from 'three';
import { ROSTER, load } from './lottatori.js';
import { createFight } from './duello.js';
import { createSounds, createSparks } from './effetti.js';
import { createCathedral, CATHEDRAL } from '../../js/world/cathedral.js';
import { buildRoom } from '../../js/world/rooms.js';
import { createCandles } from '../../js/world/candles.js';

const q = new URLSearchParams(location.search), $ = (id) => document.getElementById(id), { clamp, lerp } = THREE.MathUtils;
const IDS = Object.keys(ROSTER), valid = (id, d) => (IDS.includes(id) ? id : d);
let random = Math.random; if (q.has('seed')) { let s = +q.get('seed') * 7919 + 13; random = () => (s = (s * 16807) % 2147483647) / 2147483647; }

// ---- scena
const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: devicePixelRatio < 2, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), DARK = 0x07080a; scene.background = new THREE.Color(DARK); scene.fog = new THREE.FogExp2(CATHEDRAL.haze, .02);
const camera = new THREE.PerspectiveCamera(48, 1, .08, 70); scene.add(camera);
new THREE.TextureLoader().load('assets/tex/bath_bg.jpg', (t) => { t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(t).texture; scene.environmentIntensity = .5; pm.dispose(); t.dispose(); });
const hemi = new THREE.HemisphereLight(0xa9b8da, 0x2f261e, 1.35); scene.add(hemi);
const moon = new THREE.DirectionalLight(0xd6e0ff, 3.1); moon.castShadow = true; moon.shadow.mapSize.set(1024, 1024); Object.assign(moon.shadow.camera, { left: -4.2, right: 4.2, top: 4.2, bottom: -4.2, near: 1, far: 16 }); moon.shadow.bias = -.0006; moon.shadow.normalBias = .025; scene.add(moon, moon.target);
const back = new THREE.DirectionalLight(0x9db4ff, 1.5); scene.add(back, back.target);
const front = new THREE.DirectionalLight(0xffeedd, .85); scene.add(front, front.target);   // un filo di luce da chi guarda: i personaggi si devono leggere
const fire = [[-3.6, 2.4], [3.6, -2.2]].map(([x, z]) => { const l = new THREE.PointLight(0xff9a4c, 15, 11, 1.7); l.position.set(x, 1.1, z); scene.add(l); return l; });

const nave = new THREE.Group(), empty = new THREE.Group(); scene.add(nave, empty); let candles = null, hall = null;
{ const m = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.MeshStandardMaterial({ color: 0x24252a, roughness: .8 })); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; empty.add(m); }
const buildNave = () => {
  if (hall) return hall.ready; hall = createCathedral({ z0: 20, mats: {}, lowQuality: true });
  const room = buildRoom(hall.materials, { z0: 20, w: CATHEDRAL.width, l: 40, h: CATHEDRAL.h, wall: 'cwall', floor: 'cfloor', ceil: 'cceil', ceilingShade: .3, dark: 1, openEnd: true, seed: 11 });
  room.group.traverse((o) => { if (o.isMesh) o.receiveShadow = true; }); nave.add(room.group, hall.group);
  const spots = []; for (const [cx, cz] of [[-3.7, 2.5], [3.7, -2.3], [-3.8, -3.4], [3.8, 3.6]]) for (let i = 0; i < 4; i++) { const a = i * 1.7 + cx; spots.push([cx + Math.cos(a) * .2 * (1 + i * .3), 0, cz + Math.sin(a) * .2 * (1 + i * .3), .1 + (i * 7 % 5) * .045]); }
  candles = createCandles(nave, spots); return hall.ready;
};
let dark = q.has('buio');
const setPlace = async (d) => { dark = d; if (!d) await buildNave(); nave.visible = !dark; empty.visible = dark; $('luogo').textContent = dark ? 'Cattedrale' : 'Buio'; };

// ---- combattimento
const sparks = createSparks(scene), sound = createSounds(); let freeze = 0, shake = 0, slowFor = 0, slow = false, mode = '', duo = [valid(q.get('a'), 'boia'), valid(q.get('b'), 'agnese')], round = 0, after = 0, fighting = false, attack = false;
const voice = (text, hold = 2.2) => { $('voce').textContent = text; $('voce').classList.add('si'); clearTimeout(voice.t); if (hold) voice.t = setTimeout(() => $('voce').classList.remove('si'), hold * 1000); };
const fight = createFight({ random, say(what, e) {
  if (what === 'parte') { const at = e.k.hits[0] - (e.k.dash || 0); sound.swing(Math.max(0, at - .16) / (slow ? .3 : 1), e.k.dmg > 18); }
  if (what === 'para') { sparks.metal(e.at, e.hard ? 34 : 22); sound.clang(e.hard); freeze = e.hard ? .07 : .045; shake = e.hard ? .05 : .025; }
  if (what === 'colpo') { sparks.blood(e.at, e.from, e.hard ? 26 : 16); sound.thud(e.hard); freeze = e.hard ? .09 : .06; shake = e.hard ? .07 : .04; }
  if (what === 'vuoto' && e.wave) shake = .04;
  if (what === 'cade') { slowFor = .9; bars(); }
} });
const scoped = new Set(), actor = (i) => fight.actors[i];
async function begin(next = mode) {
  const my = ++round; mode = next; fighting = false; after = 0;
  const all = mode === 'mischia' || mode === 'sfilata', cast = all ? IDS : duo; for (const b of document.querySelectorAll('[data-modo]')) b.setAttribute('aria-pressed', b.dataset.modo === mode);
  $('nemico').hidden = $('mosse').hidden = mode !== 'prova'; $('capo').hidden = mode === 'prova'; $('vite').hidden = all;
  if (cast.some((id) => !scoped.has(id))) voice('Entrano nell\'arena', 0);
  const missing = [];
  let men; try { men = await Promise.all(cast.map((id) => load(id).catch((e) => { if (!all) throw e; console.error(e); missing.push(ROSTER[id].name); return null; }))); men = men.filter(Boolean); if (!dark) await buildNave(); } catch (e) { console.error(e); voice('Non riesco a caricare i personaggi. Controlla la connessione e ricarica la pagina.', 0); return; }
  if (my !== round) return; cast.forEach((id) => { if (!missing.includes(ROSTER[id].name)) scoped.add(id); });
  for (const id of scoped) { const f = await load(id); if (men.includes(f)) scene.add(f.body); else f.body.removeFromParent(); }
  if (mode !== 'prova') for (const f of men) if (f.tall > .01) f.avatar(false);   // il gigante resta a chi comanda a mano
  // in diagonale rispetto alla navata: sullo schermo alto del telefono ci stanno tutti e due
  // in tanti: file da quattro, i primi davanti
  const place = all ? men.map((_, i) => [[-2.85, -.95, .95, 2.85][i % 4], 4.6 - Math.floor(i / 4) * 2.9]) : [[-1.15, 1.6], [1.15, -1.6]];
  fight.set(men.map((fighter, i) => { const [x, z] = place[i], o = place[i ^ 1] || [0, 0]; return { fighter, x, z, yaw: mode === 'sfilata' ? 0 : Math.atan2(o[0] - x, o[1] - z) }; }));
  fight.player = mode === 'prova' ? actor(0) : null; fight.immortal = mode === 'prova'; setFoe(); if (mode === 'prova') moves();
  view.line = null; bars(true); fighting = true; await compile(); voice(missing.length ? `Non caricati: ${missing.join(', ')}` : mode === 'sfilata' ? 'Tutti in fila' : mode === 'mischia' ? 'Tutti contro tutti' : mode === 'prova' ? ROSTER[duo[0]].name : `${ROSTER[duo[0]].name}  ·  ${ROSTER[duo[1]].name}`, 1.8);
}
const compile = () => renderer.compileAsync?.(scene, camera).catch(() => {});
const setFoe = () => { fight.passive = mode === 'prova' && !attack ? actor(1) : null; $('nemico').textContent = attack ? 'Ti attacca' : 'Si difende'; $('nemico').setAttribute('aria-pressed', attack); };

// ---- pannelli
const plates = [];
function bars(fresh = false) {
  if (fresh) { plates.length = 0; $('vite').replaceChildren(...fight.actors.map((a, i) => { const b = document.createElement('button'), bar = document.createElement('i'), in_ = document.createElement('b'), s = document.createElement('small'); b.className = 'vita'; b.append(a.f.name, bar, s); bar.append(in_); bar.hidden = mode === 'prova'; s.textContent = mode === 'mischia' ? '' : 'cambia'; if (mode !== 'mischia') b.onclick = () => choose(i); plates.push([b, in_]); return b; })); }
  fight.actors.forEach((a, i) => { plates[i][1].style.transform = `scaleX(${(a.life / a.f.hp).toFixed(3)})`; plates[i][0].classList.toggle('morto', a.dead); });
}
function choose(i) {
  const box = $('scelta').firstElementChild, p = document.createElement('p'); p.textContent = mode === 'prova' && !i ? 'Chi comandi?' : mode === 'prova' ? 'Contro chi?' : 'Chi combatte?';
  box.replaceChildren(p, ...IDS.map((id) => { const b = document.createElement('button'); b.textContent = ROSTER[id].name; b.setAttribute('aria-pressed', duo[i] === id); b.onclick = () => { if (duo[1 - i] === id) duo[1 - i] = duo[i]; duo[i] = id; $('scelta').hidden = true; begin(); }; return b; }));
  $('scelta').hidden = false; box.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
}
$('scelta').onclick = (e) => { if (e.target === $('scelta')) $('scelta').hidden = true; }; addEventListener('keydown', (e) => { if (e.key === 'Escape') $('scelta').hidden = true; });
let moveButtons = {};
function moves() {   // prima i colpi, poi il resto
  const f = actor(0).f, names = [...Object.keys(f.attacks), ...Object.keys(f.moves).filter((n) => !f.attacks[n])]; moveButtons = {};
  const list = names.map((n) => { const b = document.createElement('button'); b.textContent = f.moves[n].label; b.onclick = () => { const a = actor(0); if (a.dead) return; if (!f.attacks[n] || !fight.order(a, actor(1), n)) fight.perform(a, n); }; moveButtons[n] = b; return b; });
  if (f.avatar) { const b = document.createElement('button'); b.textContent = 'Avatar'; b.onclick = async () => { b.textContent = 'Avatar…'; const on = await f.avatar().catch((e) => { console.error(e); return 0; }); b.textContent = 'Avatar'; b.setAttribute('aria-pressed', !!on); compile(); }; b.setAttribute('aria-pressed', f.tall > .5); list.splice(names.indexOf('summon') + 1, 0, b); }
  $('mosse').replaceChildren(...list); $('mosse').scrollLeft = 0; resize();
}
for (const b of document.querySelectorAll('[data-modo]')) b.onclick = () => begin(b.dataset.modo);
$('lento').onclick = () => { slow = !slow; $('lento').setAttribute('aria-pressed', slow); };
$('nemico').onclick = () => { attack = !attack; setFoe(); };
$('luogo').onclick = async () => { await setPlace(!dark); compile(); };
$('suono').onclick = () => { $('suono').setAttribute('aria-pressed', sound.toggle()); };
$('capo').onclick = () => begin();
addEventListener('pointerdown', () => sound.unlock());

// ---- camera: da sola tiene in campo chi combatte; col dito ci si gira attorno
const view = { yaw: 0, el: .13, zoom: 1, line: null, at: new THREE.Vector3(0, 1, 0), dist: 7, az: 0 }, touch = new Map(); let gap = 0; const cv = $('gl');
cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); touch.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; };
cv.onpointerup = cv.onpointercancel = (e) => { touch.delete(e.pointerId); gap = 0; };
cv.onpointermove = (e) => { const l = touch.get(e.pointerId); if (!l) return; const dx = e.clientX - l[0], dy = e.clientY - l[1]; touch.set(e.pointerId, [e.clientX, e.clientY]);
  if (touch.size === 1) { view.yaw -= dx * .008; view.el = clamp(view.el + dy * .004, -.05, 1.2); } else { const [a, b] = [...touch.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) view.zoom = clamp(view.zoom * gap / d, .35, 1.8); gap = d; } };
cv.onwheel = (e) => { view.zoom = clamp(view.zoom * (1 + e.deltaY * .001), .35, 1.8); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), aim = new THREE.Vector3(); let clock = 0;
function shoot(dt) {
  const all = fight.actors, up = all.filter((a) => !a.dead); let show = mode === 'sfilata' ? all : mode === 'mischia' ? (up.length ? up : all) : fight.over && fight.winner ? [fight.winner] : all; if (mode === 'prova' && all[0]?.roam) show = [all[0]];
  if (!show.length) return; aim.set(0, 0, 0); for (const a of show) aim.addScaledVector(a.body.position, 1 / show.length);
  // l'angolo segue piano la linea fra i due: di tre quarti sul telefono, piu' di lato su uno schermo largo
  if (show.length === 2) { const [a, b] = show, y = Math.atan2(a.body.position.x - b.body.position.x, a.body.position.z - b.body.position.z); view.line = view.line == null ? y : view.line + clamp(wrap(y - view.line), -.5 * dt, .5 * dt); }
  const tall = camera.aspect < .8, many = (mode === 'mischia' || mode === 'sfilata') && show.length > 2, off = tall ? .82 : 1.1, k = dt ? 1 - Math.exp(-dt * 2.4) : 1;
  const giant = Math.max(0, ...all.map((a) => a.f.tall || 0)), big = giant > .5 ? all.find((a) => a.f.tall) : null;
  if (big) aim.lerp(big.body.position, .75 * giant);   // con l'avatar si guarda lui, dalla parte dell'avversario
  const base = mode === 'sfilata' ? 0 : big && show.length === 2 && all[0] === big ? (view.line ?? 0) + Math.PI - .75 : many ? Math.sin(clock * .11) * .3 : (view.line ?? 0) + off + Math.sin(clock * .16) * .24;
  view.az += wrap(base - view.az) * (dt ? 1 - Math.exp(-dt * 1.2) : 1); const az = view.az + view.yaw, half = Math.tan(camera.fov * Math.PI / 360);
  // quanto deve stare lontana perche' ci stiano tutti, armi comprese: chi e' piu' vicino alla camera ne chiede di piu'
  let want = Math.max(1.75 / half, giant * 9.5);
  for (const a of show) { const x = a.body.position.x - aim.x, z = a.body.position.z - aim.z; const near = x * Math.sin(az) + z * Math.cos(az); want = Math.max(want, 1.3 / half + near, (Math.abs(x * Math.cos(az) - z * Math.sin(az)) + (show.length === 1 ? 1 : .72)) / (half * camera.aspect) + near); }
  want *= view.zoom; const el = view.el + (many ? .14 : 0);
  view.dist += (clamp(want, 1.6, many ? 19 : 12) - view.dist) * k; view.at.lerp(aim.setY(lerp(1.02, 2.3, giant)), k);
  camera.position.set(view.at.x + Math.sin(az) * Math.cos(el) * view.dist, Math.max(.22, view.at.y + Math.sin(el) * view.dist), view.at.z + Math.cos(az) * Math.cos(el) * view.dist);
  if (!dark) { camera.position.x = clamp(camera.position.x, -4.9, 4.9); camera.position.z = clamp(camera.position.z, -17, 18); }
  if (shake > .001) { camera.position.x += Math.sin(clock * 91) * shake; camera.position.y += Math.sin(clock * 77 + 1) * shake; shake *= Math.exp(-dt * 9); } camera.lookAt(view.at);
  // la luna segue lo scontro, il controluce resta sempre dietro di loro rispetto a chi guarda
  moon.target.position.copy(view.at).setY(0); moon.position.set(view.at.x - 3.2, 8, view.at.z + 4.2); front.target.position.copy(view.at); front.position.copy(camera.position).setY(view.at.y + 2); back.target.position.copy(view.at); back.position.set(view.at.x - Math.sin(az - .5) * 5, 4.4, view.at.z - Math.cos(az - .5) * 5);
}

let ratio = Math.min(devicePixelRatio || 1, 1.75), heavy = 0;
function resize() { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < .8 ? 50 : 38; camera.setViewOffset(innerWidth, innerHeight, 0, ($('ui').offsetHeight - 40) * .32, innerWidth, innerHeight); camera.updateProjectionMatrix(); }
addEventListener('resize', resize);
function step(real) {
  let dt = real * (slow ? .3 : 1); if (slowFor > 0) { slowFor -= real; dt *= .35; } if (freeze > 0) { freeze -= real; dt = 0; }
  clock += real; if (fighting && dt > 0 && mode === 'sfilata') { for (const a of fight.actors) { a.f.update(dt, camera); a.body.updateMatrixWorld(true); } }
  else if (fighting && dt > 0) {
    fight.update(dt, camera); bars();
    if (mode === 'prova') for (const [n, b] of Object.entries(moveButtons)) b.setAttribute('aria-pressed', actor(0).f.move === n);
    if (fight.over && mode !== 'prova') { after += dt; if (after > 1.4 && after - dt <= 1.4) voice(fight.winner ? `Vince ${fight.winner.f.name}` : 'Nessuno in piedi', 3);
      if (after > 7) { if (mode === 'duello' && fight.winner) { const w = fight.actors.indexOf(fight.winner), lost = duo[1 - w], at = IDS.indexOf(lost); let n = at; do n = (n + 1) % IDS.length; while (IDS[n] === duo[w]); duo[1 - w] = IDS[n]; } begin(); } }
  }
  sparks.update(dt); shoot(dt || 1e-4); hall?.update(real); candles?.update(clock); fire.forEach((l, i) => { l.intensity = 14 + 2.2 * Math.sin(clock * 9.1 + i * 2) * Math.sin(clock * 5.3 + i); });
}
window.__arena = { fight, view, THREE, scene, camera, renderer, duo, begin, setPlace, step(dt, n = 1) { for (let i = 0; i < n; i++) step(dt); renderer.render(scene, camera); }, get mode() { return mode; } };
resize(); view.az = .4; await setPlace(dark).catch(() => {}); await begin(['duello', 'mischia', 'prova', 'sfilata'].includes(q.get('modo')) ? q.get('modo') : 'duello'); shoot(0); window.ok = true;
if (!q.has('fermo')) {
  let last = performance.now(); renderer.setAnimationLoop((now) => { const ms = now - last; last = now; step(Math.min(.05, ms / 1000)); renderer.render(scene, camera);
    if (ms > 30 && ms < 200) { if (++heavy > 50 && ratio > 1) { ratio = Math.max(1, ratio - .25); heavy = 0; resize(); } } else heavy = Math.max(0, heavy - .5); });
  // gli altri si preparano mentre i primi due combattono
  setTimeout(() => IDS.filter((id) => !ROSTER[id].creature).reduce((p, id) => p.then(() => load(id)).then(() => new Promise((r) => setTimeout(r, 400))), Promise.resolve()).catch(() => {}), 4000);
}
