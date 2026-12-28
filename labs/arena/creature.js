// Le creature del gioco in arena: ognuna tiene il suo modello, le mosse sono del corpo intero (avanza, si carica e scatta, incassa, cade).
// CREATURE = le voci della rosa, LOAD_CREATURE = come si costruiscono; la forma e' quella che chiede lottatori.js.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { clamp, smoothstep, lerp } = THREE.MathUtils;
const root = () => new URL('../../assets/', import.meta.url).href;

// size: ingombro a terra (metri). reach: quanto lontano arriva il colpo. walk/run: metri al secondo
const entry = (name, size, hp, dmg, o = {}) => ({ name, size, hp, walk: 'walk', run: 'run', parry: ['parry', .3], hurt: 'hit', death: 'death', win: 'win', far: 3.2, creature: true,
  attacks: { attack: { hits: [.8], at: [0, size + .75], dmg, end: 1.5 } }, ...o });
export const CREATURE = {
  sorella: entry('La Sorella', .5, 90, 14),
  sagoma: entry('La Creatura del vetro', .6, 100, 16),
  fantasma: entry('Il Fantasma del tunnel', .6, 80, 12),
  infermiera: entry('L\'Infermiera', .45, 80, 11),
  pacman: entry('Il Pac-Man', 1.0, 140, 22),
  demone: entry('Il Pac-Man demoniaco', .9, 120, 18),
  coro: entry('Il Coro delle mani', 1.15, 150, 20),
  occhio: entry('L\'Occhio', .8, 110, 15),
  entita: entry('L\'Entità cosmica', .9, 170, 24),
  angelo: entry('L\'Angelo', .9, 160, 20),
  mani: entry('Le Mani del muro', 1.1, 130, 16),
  abisso: entry('L\'Essere dell\'Abisso', 1.2, 180, 24),
};

const DUR = { idle: 0, walk: 0, run: 0, attack: 1.5, parry: .9, hit: .8, death: 2.4, win: 1.6 };
const LABEL = { idle: 'Fermo', walk: 'Avanza', run: 'Corsa', attack: 'Attacco', parry: 'Si scherma', hit: 'Colpo subito', death: 'Caduta', win: 'Esulta' };
const bump = (t, a, b) => smoothstep(t, a, (a + b) / 2) * (1 - smoothstep(t, (a + b) / 2, b));

// fig: il modello, coi piedi in y = 0 e rivolto a +Z. h: altezza; tick(dt, s) lo anima; fall: 'tip' cade in avanti, 'sink' sprofonda rimpicciolendo
function puppet(id, fig, { h = 1.8, float = 0, speed = [1, 2.2], fall = 'tip', tick = null, clips = null } = {}) {
  const c = CREATURE[id], body = new THREE.Group(), pivot = new THREE.Group(); body.name = id; body.add(pivot); pivot.add(fig);
  body.traverse((m) => { if (m.isMesh && !m.material?.transparent && m.material?.blending !== THREE.AdditiveBlending) m.castShadow = true; });
  let move = 'idle', t = 0, clock = Math.random() * 9;
  const moves = Object.fromEntries(Object.keys(DUR).map((k) => [k, { label: LABEL[k], dur: DUR[k] }]));
  return { ...c, id, body, moves, tall: 0, avatar: null,
    get move() { return move; }, get t() { return t; },
    play(n) { if (!moves[n]) n = 'idle'; move = n; t = 0; pivot.scale.setScalar(1); clips?.(n); },
    speed: (loco) => speed[loco === 'run' ? 1 : 0],
    update(dt, camera, back) {
      t += dt; clock += dt; if (DUR[move] && move !== 'death' && t > DUR[move]) this.play('idle');
      const going = move === 'walk' || move === 'run', fast = move === 'run' ? 1.7 : 1;
      let y = float * (1 + .25 * Math.sin(clock * 1.7)) + (going && !float ? Math.abs(Math.sin(clock * 5 * fast)) * .05 : 0), z = 0, rx = going ? .06 * fast : 0, rz = going ? Math.sin(clock * 5 * fast) * .035 : Math.sin(clock * .9) * .012, k = 1;
      if (move === 'attack') { z = -.3 * bump(t, 0, .9) + .85 * bump(t, .55, 1.3); rx = -.16 * bump(t, 0, .8) + .3 * bump(t, .6, 1.3); }
      if (move === 'parry') { z = -.14 * bump(t, 0, .7); rx = -.1 * bump(t, 0, .7); }
      if (move === 'hit') { z = -.28 * bump(t, 0, .7); rx = -.2 * bump(t, 0, .6); rz = Math.sin(t * 40) * .06 * (1 - t / DUR.hit); }
      if (move === 'win') y += Math.abs(Math.sin(t * 6)) * .16 * (1 - t / DUR.win);
      if (move === 'death') { const u = smoothstep(t, .15, 1.9);
        if (fall === 'tip') { rx = -Math.PI / 2 * u * u; y = lerp(y, .14, u); z = 0; } else { k = 1 - .92 * u; y = lerp(y, 0, u); rz = u * 1.1; } }
      pivot.position.set(0, y, z); pivot.rotation.set(rx, 0, rz); pivot.scale.setScalar(k);
      tick?.(dt, { move, t, clock, camera, back, going, k: move === 'attack' ? bump(t, .3, 1.4) : 0 });
    },
    weapon: (k, out) => body.localToWorld(out.set(0, h * .55 + float, c.size * (.3 + .7 * k))),
    spot: (out) => body.localToWorld(out.set(0, h * .6 + float, 0)),
    feet: () => [0, 0, 0, 0] };
}

const gltf = (file) => new GLTFLoader().loadAsync(root() + 'models/' + file);
// un modello animato (Idle / Walk / Lunge o Run): porta i piedi a terra, lo scala all'altezza voluta e segue le mosse con le sue clip
async function actorFrom(id, file, height, dress) {
  const g = await gltf(file), m = g.scene; await dress?.(m); m.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  const mixer = new THREE.AnimationMixer(m), act = Object.fromEntries(g.animations.map((a) => [a.name, mixer.clipAction(a)])); act.Idle?.play(); mixer.update(.02);
  const box = new THREE.Box3().setFromObject(m, true), s = height / (box.max.y - box.min.y), fig = new THREE.Group(); m.position.y = -box.min.y; fig.add(m); fig.scale.setScalar(s);
  let cur = act.Idle;
  return puppet(id, fig, { h: height, tick: (dt, s_) => mixer.update(s_.back ? -dt : s_.move === 'death' ? 0 : dt),
    clips: (n) => { const next = act[{ walk: 'Walk', run: act.Run ? 'Run' : 'Walk', attack: act.Lunge ? 'Lunge' : 'Run' }[n] || 'Idle']; if (!next || next === cur) return; next.reset().play(); cur?.crossFadeTo(next, .18, false); cur = next; } });
}

export const LOAD_CREATURE = {
  async sorella() { const { dressSorella } = await import('../../js/events/sorella-look.js'); return actorFrom('sorella', 'sorella.glb', 1.75, dressSorella); },

  // la creatura dietro il vetro (la stessa del gioco): e' piatta, resta girata verso chi guarda
  async sagoma() {
    const { createGlassCreature } = await import('../../js/world/glass-creature.js'), C = createGlassCreature(), fig = new THREE.Group(); fig.add(C.group);
    if (!(await C.ready)) throw new Error('creatura non caricata');
    return puppet('sagoma', fig, { h: 2.4, speed: [.9, 2], tick: (dt, s) => { const b = fig.parent.parent;
      if (s.camera) fig.rotation.y = Math.atan2(s.camera.position.x - b.position.x, s.camera.position.z - b.position.z) - b.rotation.y;
      C.update(dt, { time: s.clock, walking: s.going, staring: s.move === 'win', pressing: s.move === 'attack', light: .75, eyes: s.k }); } });
  },

  async fantasma() {
    const { createDrainPresence } = await import('../../js/events/drain-presence.js'), stub = new THREE.Group();
    const D = createDrainPresence({ scene: stub, tunnel: null, player: { pos: V(0, 1.6, 9), forward: V(0, 0, -1) }, lights: { lamp() {} }, audio: {}, glass: { done: true } });
    const fig = D.group; fig.removeFromParent(); fig.position.set(0, 0, 0); fig.visible = true;
    const cloud = fig.getObjectByName('fumo-istanzato'), eyes = fig.getObjectByName('occhi-nel-fumo'), U = cloud.material.uniforms;
    return puppet('fantasma', fig, { h: 2, fall: 'sink', tick: (dt, s) => { U.uTime.value = s.clock; U.uForm.value = 1; U.uDissolve.value = s.move === 'death' ? smoothstep(s.t, .1, 2.2) : 0;
      eyes.material.opacity = (.6 + .18 * Math.sin(s.clock * .83) + .2 * s.k) * (1 - U.uDissolve.value); } });
  },

  async infermiera() {
    const m = (await gltf('c_nurse.glb')).scene, box = new THREE.Box3().setFromObject(m), s = 1.72 / (box.max.y - box.min.y), fig = new THREE.Group();
    m.position.y = -box.min.y; fig.add(m); fig.scale.setScalar(s); return puppet('infermiera', fig, { h: 1.72, speed: [.8, 1.8] });
  },

  async pacman() {
    const { createPacmanBeast } = await import('../../js/world/pacman-beast.js'), fig = new THREE.Group(), B = await createPacmanBeast({ parent: fig, base: root() });
    B.group.visible = true; B.group.position.y = 1;
    return puppet('pacman', fig, { h: 2, fall: 'sink', float: .18, tick: (dt, s) => { B.U.uTime.value = s.clock; B.U.uJaw.value = clamp(.14 + .1 * Math.sin(s.clock * 1.6) + 1.1 * s.k + (s.going ? .25 * Math.abs(Math.sin(s.clock * 6)) : 0), 0, 1); B.U.uGlow.value = .25 + .5 * s.k; B.U.uTongue.value = .5 + .5 * Math.sin(s.clock * 2); } });
  },

  async demone() {
    const { createPacmanDemon } = await import('../../js/world/pacman-demon.js'), d = createPacmanDemon({}); await d.ready; d.setFade(1); d.group.visible = true;
    const fig = new THREE.Group(); d.group.position.y = .9; d.group.scale.setScalar(.85 / (d.radius || 1)); d.group.rotation.y = -Math.PI / 2; fig.add(d.group);
    return puppet('demone', fig, { h: 1.8, fall: 'sink', float: .22, speed: [1.2, 2.6], tick: (dt, s) => { d.update(dt); d.setMouth(clamp(.22 + .18 * Math.sin(s.clock * 2.2) + .45 * s.k + (s.going ? .2 * Math.abs(Math.sin(s.clock * 7)) : 0), .03, .85)); } });
  },

  async coro() {
    const { createMostro } = await import('../../js/world/coro-mostro.js'), M = await createMostro({ base: root(), low: true }), fig = new THREE.Group(); fig.add(M.group);
    let walked = 0;   // la creatura cammina da se' lungo z: la figura la riporta indietro, resta il passo delle braccia
    return puppet('coro', fig, { h: 2.2, fall: 'sink', speed: [.7, 1.4], tick: (dt, s) => { if (s.going) walked += dt * (s.back ? -.7 : s.move === 'run' ? 1.4 : .7); M.update(s.clock, dt, { z: walked, anger: s.move === 'attack' || s.move === 'hit' ? 1 : 0, lunge: s.k }); fig.position.z = -walked; } });
  },

  // una lastra di muro che striscia, con le braccia che escono dalle brecce
  async mani() {
    const { createWallHands, scatterHands } = await import('../../js/world/wall-hands.js'), fig = new THREE.Group(), W = 2.1, H = 2.4;
    const stone = new THREE.MeshStandardMaterial({ color: 0x4a443d, roughness: .95, vertexColors: true });
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(W, H, 8, 9).translate(0, H / 2, 0), stone); slab.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(slab.geometry.attributes.position.count * 3).fill(1), 3)); fig.add(slab);
    const backside = new THREE.Mesh(new THREE.BoxGeometry(W, H, .3).translate(0, H / 2, -.4), new THREE.MeshStandardMaterial({ color: 0x3a352f, roughness: .95 })); fig.add(backside);
    const set = await createWallHands({ parent: fig, wall: { mesh: slab, o: [-W / 2, 0, 0], r: [1, 0, 0], n: [0, 0, 1] }, hands: scatterHands({ area: [.3, W - .3, .45, H - .35], count: 8, seed: 3, minGap: .48 }), material: stone.clone(), base: root(), low: true });
    return puppet('mani', fig, { h: H, speed: [.6, 1.2], tick: (dt, s) => { if (s.camera) set.update(s.clock, s.camera.position, false, s.camera); } });
  },

  async entita() {
    const { createCosmicEntity } = await import('../../js/world/cosmic-entity.js'), fig = new THREE.Group(), E = createCosmicEntity({ parent: fig, base: root() });
    if (!(await E.ready)) throw new Error('entita non caricata'); E.setVisible(true); E.set('quiete'); E.snap(); E.show(1, true);
    const tent = E.roots[1]; tent.matrixAutoUpdate = false;   // i tentacoli sono scritti in coordinate del mondo: si annulla lo spostamento di chi li porta
    let pose = 'quiete';
    return puppet('entita', fig, { h: 2.5, fall: 'sink', float: .12, speed: [.9, 1.8], tick: (dt, s) => {
      const want = s.move === 'attack' ? 'apre' : s.move === 'hit' || s.move === 'death' ? 'raccolto' : 'quiete'; if (want !== pose) E.set(pose = want, 4); E.power(s.k);
      if (!s.camera) return; fig.updateWorldMatrix(true, false); tent.matrix.copy(fig.matrixWorld).invert(); tent.matrixWorldNeedsUpdate = true; E.update(dt, s.camera, innerHeight); } });
  },

  async angelo() {
    const { createAngelFlight } = await import('../../js/world/angel-flight.js'), fig = new THREE.Group(), H = 3, A = createAngelFlight({ parent: fig, position: [0, 0, 0], height: H, base: root(), still: true });
    await A.ready;
    const eye = new THREE.PerspectiveCamera(); eye.position.set(0, 1.6, 8); eye.updateMatrixWorld();   // la posa in volo, ali aperte, della sua ultima visione
    if (!A.vision(fig, V(0, H * .55, 0), eye)) throw new Error('angelo non caricato');
    return puppet('angelo', fig, { h: 2.6, fall: 'sink', float: .15, speed: [.9, 1.8] });
  },

  // il mostro nello spazio dopo la bocca del budello: la scena non si tocca, se ne prende l'essere e gli si fa scorrere il suo tempo
  async abisso() {
    const { createAbisso } = await import('../../js/events/abisso.js'), eye = new THREE.PerspectiveCamera(68, 1);
    const A = createAbisso({ renderer: { initTexture() {}, compile() {}, getPixelRatio: () => 1, setPixelRatio() {}, render() {} }, camera: eye, player: {}, audio: {}, say() {}, low: true });
    await A.prepare(); if (!A.start(() => {})) throw new Error('abisso non caricato');
    const being = A.scene.getObjectByName('essere-cosmico'), fig = new THREE.Group(), S = .052; fig.add(being);
    const hole = being.getObjectByName('essere-tentacolo').material.uniforms.uHole.value;
    // il suo tempo: a 9.6 s ha gli occhi aperti; a 11.7 i tentacoli si allungano verso chi guarda
    const at = (t) => { A.t = t; A.update(0); being.position.set(0, 1.8 / S, 0); being.rotation.set(0, 0, 0); being.scale.setScalar(1); being.updateWorldMatrix(true, false); hole.set(0, 0, 4).applyMatrix4(being.matrixWorld); };
    at(9.6); fig.scale.setScalar(S);
    const r = puppet('abisso', fig, { h: 2.8, fall: 'sink', float: .1, speed: [.9, 1.8], tick: (dt, s) => { const b = fig.parent.parent;   // e' dipinto su un piano: resta girato verso chi guarda
      if (s.camera) fig.rotation.y = Math.atan2(s.camera.position.x - b.position.x, s.camera.position.z - b.position.z) - b.rotation.y; fig.updateWorldMatrix(true, false); at(9.6 + Math.sin(s.clock * .5) * .7 + 2.1 * s.k); } });
    r.body.traverse((m) => { m.castShadow = false; });   // ritagli piatti: l'ombra sarebbe un quadrato
    return r;
  },

  // l'occhio in 3D (lo stesso della torre)
  async occhio() {
    const { createEye } = await import('../../js/world/watching-eye.js'), E = await createEye({ R: .55 }), fig = new THREE.Group(); E.group.position.y = 1.35; fig.add(E.group);
    const r = puppet('occhio', fig, { h: 2.2, fall: 'sink', float: .25, speed: [1.1, 2.4], tick: (dt, s) => E.update(dt, s) });
    return r;
  },
};
