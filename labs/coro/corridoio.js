// Il corridoio stretto: piastrelle, intonaco che si stacca, tubi, mani dal muro, lampade che saltano. In fondo, nella luce rossa, il nido; in mezzo, il Coro.
// Ti respinge e basta. Al terzo tentativo se ne va nel buio e si passa.
import * as THREE from 'three';
import { createMostro } from '../../js/world/coro-mostro.js';
import { createCoro } from './coro.js';
import { createWallHands, scatterHands } from '../../js/world/wall-hands.js';

const q = new URLSearchParams(location.search), low = q.get('q') === 'low', manual = q.has('manual'), A = '../../assets/';
const $ = (id) => document.getElementById(id), canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const dpr = Math.min(devicePixelRatio || 1, q.has('dpr') ? +q.get('dpr') : 1.4);
renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;   // le ombre un fotogramma si' e uno no
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x020102); scene.fog = new THREE.FogExp2(0x040203, .085);
const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, .05, 40); camera.rotation.order = 'YXZ';

const W = 1.15, H = 2.6, Z0 = 9, Z1 = -9, LEN = Z0 - Z1;
const tl = new THREE.TextureLoader(), tex = (n, rx, ry, srgb) => { const t = tl.load(A + 'tex/' + n + '.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
const surface = (n, rx, ry, color, extra = {}) => new THREE.MeshStandardMaterial({ map: tex(n + '_c', rx, ry, true), normalMap: tex(n + '_n', rx, ry), color, roughness: .9, vertexColors: true, ...extra });
const wallMat = surface('plaster', LEN / 2.4, H / 2.4, 0x8d867c), floorMat = surface('wfloor', 1.6, LEN / 1.45, 0x6e6a66, { roughness: .42 }), ceilMat = surface('wceil', 1, LEN / 2.3, 0x4a453e);
// pareti: sporco che sale dal pavimento e cola dal soffitto, cotto nei vertici
const noise = (x, y) => Math.sin(x * 2.7 + Math.sin(y * 3.1) * 2) * Math.sin(y * 4.3 + x) * .5 + .5;
function panel(w, h, mat, shade) {
  const g = new THREE.PlaneGeometry(w, h, Math.ceil(w * 7), Math.ceil(h * 7)), P = g.attributes.position, c = [];
  for (let i = 0; i < P.count; i++) { const k = shade(P.getX(i), P.getY(i)); c.push(k, k * .97, k * .93); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m); return m;
}
const wallShade = (x, y) => { const h = y + H / 2; return Math.min(1, .25 + h * .9) * (1 - .45 * Math.max(0, h - 1.7) * noise(x * 1.7, .3)) * (.75 + .25 * noise(x, h)); };
const left = panel(LEN, H, wallMat, wallShade); left.position.set(-W, H / 2, (Z0 + Z1) / 2); left.rotation.y = Math.PI / 2;
const right = panel(LEN, H, wallMat, wallShade); right.position.set(W, H / 2, (Z0 + Z1) / 2); right.rotation.y = -Math.PI / 2;
const edge = (x) => .35 + .65 * Math.min(1, (W - Math.abs(x)) * 2.2);
const floor = panel(W * 2, LEN, floorMat, (x, y) => edge(x) * (.7 + .3 * noise(x * 2, y))); floor.rotation.x = -Math.PI / 2; floor.position.z = (Z0 + Z1) / 2;
const ceil = panel(W * 2, LEN, ceilMat, (x) => edge(x)); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, (Z0 + Z1) / 2);
for (const z of [Z0, Z1]) { const e = panel(W * 2, H, wallMat, (x, y) => wallShade(x, y) * .6); e.position.set(0, H / 2, z); if (z === Z0) e.rotation.y = Math.PI; }

const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
const dark = new THREE.MeshStandardMaterial({ map: tex('rust_c', 1, 3, true), color: 0x3a302a, roughness: .7, metalness: .35 });
for (let z = 6.5; z > -8; z -= 3.4) { box(.09, H, .14, dark, -W + .045, H / 2, z); box(.09, H, .14, dark, W - .045, H / 2, z); box(W * 2, .10, .14, dark, 0, H - .05, z); }
for (const [x, y, r] of [[-W + .14, H - .16, .055], [-W + .28, H - .10, .03], [W - .16, H - .13, .045]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r, LEN, 10), dark); p.rotation.x = Math.PI / 2; p.position.set(x, y, 0); p.castShadow = true; scene.add(p); }
for (const [x, z, r] of [[.3, 3.4, .45], [-.45, -1.2, .6], [.5, -3, .4]]) { const p = new THREE.Mesh(new THREE.CircleGeometry(r, 28), new THREE.MeshStandardMaterial({ color: 0x0c0202, roughness: .08, metalness: .2, transparent: true, opacity: .86 })); p.rotation.x = -Math.PI / 2; p.scale.set(1, 1.6, 1); p.position.set(x, .004, z); p.receiveShadow = true; scene.add(p); }

// luci: poche. Torcia in mano (ombre), due lampade a soffitto che saltano, rosso in fondo, un taglio dall'alto sul mostro (ombre)
scene.add(new THREE.HemisphereLight(0x4a5260, 0x0e0907, .22));
const torch = new THREE.SpotLight(0xffe9cc, 6, 11, .50, .75, 1.3); torch.castShadow = true; torch.shadow.mapSize.set(low ? 512 : 1024, low ? 512 : 1024); torch.shadow.bias = -.003; scene.add(torch, torch.target);
const lamp = (z, i) => { const l = new THREE.PointLight(0xd8e4c8, i, 6.5, 1.7); l.position.set(0, H - .22, z); scene.add(l); const b = box(.34, .07, .13, new THREE.MeshBasicMaterial({ color: 0xdfe8cf }), 0, H - .08, z); b.castShadow = false; return { l, b, base: i, level: 1, seed: z }; };
const lamps = [lamp(5.2, 5.5), lamp(1.6, 4.5)];
const top = new THREE.SpotLight(0xcfd8ff, 10, 6, .72, .6, 1.5); top.castShadow = true; top.shadow.mapSize.set(low ? 512 : 1024, low ? 512 : 1024); top.shadow.bias = -.003; scene.add(top, top.target);
const red = new THREE.PointLight(0xff1a0c, 14, 9, 1.8); red.position.set(0, 1.9, -7.2); scene.add(red);
const under = new THREE.PointLight(0xff2a14, 1.6, 2.6, 2); scene.add(under);

const player = { z: 7.6, x: 0, yaw: 0, pitch: -.04, walk: false, bob: 0 };
let T = 0, mostro, wallHands = [], fail = 0, state = 'idle', st = 0, next = 3.5, creepZ = -1.6, mz = -1.6, vz = 0, moved = false, calm = false, lastStep = 0, lunge = 0, anger = 0, dim = 1, push = null, won = false;

// --- suoni (dopo il primo tocco)
let ac = null, buf = {}, drone = null;
async function sound() {
  if (ac) return; ac = new AudioContext();
  const load = async (n) => { try { buf[n] = await ac.decodeAudioData(await (await fetch('../presenza/' + n + '.mp3')).arrayBuffer()); } catch { /* si gioca lo stesso, in silenzio */ } };
  ['sussurro', 'orecchio', 'legno0', 'legno1', 'legno2', ...Array.from({ length: 8 }, (_, i) => 'passo' + i)].forEach(load);
  drone = ac.createGain(); drone.gain.value = .05; drone.connect(ac.destination);
  for (const f of [41, 43.5, 61.7]) { const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(drone); o.start(); }
}
const play = (n, vol = .6, rate = 1, pan = 0) => { if (!ac || !buf[n]) return; const s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner(); s.buffer = buf[n]; s.playbackRate.value = rate; g.gain.value = vol; p.pan.value = pan; s.connect(g).connect(p).connect(ac.destination); s.start(); };

const say = (t, ms = 2600) => { $('msg').textContent = t; $('msg').style.opacity = 1; clearTimeout(say.t); if (ms) say.t = setTimeout(() => ($('msg').style.opacity = 0), ms); };

function update(dt) {
  T += dt; st += dt;
  const dist = player.z - mz - 1.05;
  // lampade: tremano sempre; ogni tanto saltano del tutto
  for (const L of lamps) { const f = Math.sin(T * 23 + L.seed) * Math.sin(T * 7.3 + L.seed * 2); L.level = f > .62 ? .12 : .85 + .15 * Math.sin(T * 41 + L.seed); }
  if (state === 'idle' && !won) {
    next -= dt;
    // nella luce avanza a tratti: qualche passo, poi si ferma ad ascoltare
    const reachZ = Math.min(1.8, player.z - 2.7); if (T % 3.8 < 2.6 && reachZ > creepZ) creepZ = Math.min(reachZ, creepZ + dt * .30);
    if (next <= 0 && !calm) { state = 'dark'; st = 0; moved = false; play('legno' + Math.floor(Math.random() * 3), .7, .8 + Math.random() * .3, Math.random() - .5); }
    if (dist < 1.25) { state = 'lunge'; st = 0; fail++; push = { from: player.z, to: Math.min(7.6, player.z + 3.2) }; play('orecchio', .9); play('legno1', 1, .6); navigator.vibrate?.([60, 40, 160]); }
  } else if (state === 'dark') {
    // salta la luce, lui avanza; quando torna e' piu' vicino
    const len = .75 + fail * .12; dim = st < .08 ? .15 : st < .14 ? .8 : st < len ? 0 : 1;
    if (st > len * .5 && !moved) { moved = true; creepZ = Math.max(creepZ, Math.min(creepZ + .55, 1.8, player.z - 2.7)); mz = creepZ; vz = 0; mostro.plant(mz); if (dist < 4) play('sussurro', .55, .85); }
    if (st >= len) { state = 'idle'; st = 0; dim = 1; next = 2.6 + Math.random() * 2.6 - fail * .4; }
  } else if (state === 'lunge') {
    lunge = st < .18 ? st / .18 : Math.max(0, 1 - (st - .55) / .7);
    const k = Math.min(1, Math.max(0, (st - .16) / .55)); player.z = push.from + (push.to - push.from) * (1 - (1 - k) ** 3);
    $('veil').style.opacity = st < .14 ? 0 : Math.max(0, .8 - (st - .14));
    camera.rotation.z = Math.sin(st * 38) * .05 * Math.max(0, 1 - st);
    dim = st > .2 && st < .5 && Math.sin(st * 90) > 0 ? .15 : 1;
    if (st > 1.5) { state = 'idle'; st = 0; lunge = 0; dim = 1; creepZ = -1.6 + fail * .2; next = 2.2; if (fail >= 3) { state = 'leave'; st = 0; } else say(fail === 1 ? 'non ti fanno passare' : 'ti vogliono indietro'); }
  } else if (state === 'leave') {
    // tutto si spegne; quando torna la luce il corridoio e' vuoto
    dim = st < .5 ? 1 - st * 2 : st < 2.6 ? 0 : Math.min(1, (st - 2.6) * 1.5);
    if (st > .6 && mostro.group.visible) { mostro.group.visible = false; play('sussurro', .8, .6); play('legno2', .8, .5); }
    if (st > 3.3) { state = 'gone'; dim = 1; say('…se n\'è andato. per ora', 3200); }
  }
  if (state !== 'lunge') camera.rotation.z = 0;
  vz += (THREE.MathUtils.clamp((creepZ - mz) * 3, -.8, .8) - vz) * Math.min(1, dt * 5); mz += vz * dt;   // parte e si ferma senza scatti, anche all'indietro
  anger += ((mostro.group.visible ? THREE.MathUtils.clamp((3.4 - dist) / 2, 0, 1) : 0) - anger) * Math.min(1, dt * 3);
  if (player.walk && state !== 'lunge' && state !== 'leave' && !won) { player.z -= dt * 1.25; player.bob += dt * 7.5; }
  if (state === 'gone' && player.z < -5.4 && !won) { won = true; say('sei passato', 0); $('again').style.display = 'block'; }
  player.z = Math.max(-5.6, player.z);

  const bob = Math.sin(player.bob) * .028;
  camera.position.set(player.x + Math.sin(player.bob * .5) * .02, 1.6 + bob, player.z); camera.rotation.y = player.yaw; camera.rotation.x = player.pitch;
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  torch.position.copy(camera.position).add(new THREE.Vector3(.22, -.25, 0)); torch.target.position.copy(camera.position).addScaledVector(fwd, 4).add(new THREE.Vector3(Math.sin(T * 1.7) * .05, Math.sin(T * 2.3) * .04, 0));
  const dead = dim === 0;
  torch.intensity = 6 * (dead ? .03 : state === 'dark' ? .3 : 1);
  for (const L of lamps) { L.l.intensity = L.base * L.level * dim; L.b.material.color.setScalar(.04 + .9 * L.level * dim); }
  red.intensity = 14 * (.82 + .18 * Math.sin(T * 1.9)) * (dim * .9 + .1);
  top.position.set(-.35, H - .05, mz + 1.5); top.target.position.set(0, .9, mz); top.intensity = mostro.group.visible ? 10 * dim * (.7 + .3 * lamps[1].level) : 0;
  under.position.set(.5, .35, mz - 1.2); under.intensity = mostro.group.visible ? 1.6 * dim : 0;
  mostro.update(T, dt, { z: mz, anger, lunge });
  for (const h of wallHands) h.update(T, camera.position, false, camera);
}
let tick = 0;
const render = () => { renderer.shadowMap.needsUpdate = manual || tick++ % 2 === 0; renderer.render(scene, camera); };

(async () => {
  mostro = await createMostro({ base: A, low, halfWidth: W }); scene.add(mostro.group); mostro.plant(mz); mostro.update(0, 0, { z: mz });
  // ogni mano che tocca terra fa rumore, piu' forte se e' vicina
  mostro.onStep = (l) => { if (!mostro.group.visible || T - lastStep < .09) return; lastStep = T; play('passo' + Math.floor(Math.random() * 8), .5 / (1 + Math.max(0, player.z - mz - 1) * .35), .5 + Math.random() * .22, THREE.MathUtils.clamp(l.home.x * .7, -1, 1)); };
  // il nido in fondo: la massa di mani di prima, contro la luce rossa
  const nest = await createCoro({ low: true }); nest.group.position.set(.05, -.05, -7.9); nest.group.scale.set(1.05, .98, .7); scene.add(nest.group);
  // mani dai muri, lungo il cammino
  try {
    for (const [side, z0, z1, seed] of [[-1, 5.4, 2.4, 3], [1, 3.2, .4, 9]]) {
      const wall = side < 0 ? left : right, o = [side * W, 0, side < 0 ? Z0 : Z1], r = [0, 0, side < 0 ? -1 : 1];
      const a = (z) => side < 0 ? Z0 - z : z - Z1;
      const hands = scatterHands({ area: [Math.min(a(z0), a(z1)), Math.max(a(z0), a(z1)), .5, 1.7], count: low ? 4 : 6, seed, minGap: .46, poses: ['protesa', 'artiglio', 'tesa', 'aggrappata', 'pendente'] });
      for (const h of hands) if (!['aggrappata', 'pendente'].includes(h.pose)) h.life = 'vigile';
      scene.updateMatrixWorld(true);
      wallHands.push(await createWallHands({ parent: scene, wall: { mesh: wall, o, r, n: [-side, 0, 0] }, hands, material: wallMat, base: A, floor: 0, pale: 1.1, cold: .6, low }));
    }
  } catch (e) { console.error('mani del muro', e); }
  renderer.compile(scene, camera);
  say('tieni premuto AVANTI · trascina per guardare', 4200);
  window.__c = { player, gait: mostro.gait, set calm(v) { calm = v; }, stats: mostro.stats, step(sec, dt = 1 / 30) { for (let t = 0; t < sec; t += dt) update(dt); render(); }, get state() { return state; }, get fail() { return fail; }, get mz() { return mz; }, info: () => renderer.info.render };
  if (manual) { window.__c.step(.1); return; }
  let last = performance.now(), slow = 0, frames = 0, ratio = dpr;
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(.05, (now - last) / 1000); slow += now - last; last = now; frames++;
    if (frames === 60) { if (slow / 60 > 24 && ratio > .85) renderer.setPixelRatio(ratio *= .85); slow = 0; frames = 0; }   // se arranca, abbassa la risoluzione
    update(dt); render();
  });
})().catch((e) => { say('errore: ' + e.message, 0); console.error(e); });

const go = $('go'), walk = (on) => { player.walk = on; if (on) sound(); };
go.addEventListener('pointerdown', (e) => { e.preventDefault(); go.setPointerCapture(e.pointerId); walk(true); });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) go.addEventListener(t, () => walk(false));
let drag = null;
canvas.addEventListener('pointerdown', (e) => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; sound(); });
addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return; player.yaw = THREE.MathUtils.clamp(player.yaw - (e.clientX - drag.x) * .004, -1.4, 1.4); player.pitch = THREE.MathUtils.clamp(player.pitch - (e.clientY - drag.y) * .003, -.7, .6); drag.x = e.clientX; drag.y = e.clientY; });
addEventListener('pointerup', (e) => { if (drag?.id === e.pointerId) drag = null; });
addEventListener('keydown', (e) => { if (e.key === 'w' || e.key === 'ArrowUp') walk(true); }); addEventListener('keyup', (e) => { if (e.key === 'w' || e.key === 'ArrowUp') walk(false); });
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
$('again').onclick = () => location.reload();
