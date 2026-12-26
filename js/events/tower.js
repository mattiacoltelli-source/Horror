import { createBakedLighting } from '../world/baked-lighting.js';
// STANZA 3 — LA TORRE: calma apparente (stufa, mobili, sedia a rotelle) e la porta d'uscita. Qui si decide il finale:
//   ti sei girato nella sala → B; altrimenti A. Il portale della cripta
//   conserva il percorso alternativo della lama, con lo stesso epilogo.
import * as THREE from 'three';
import { addRoundLamps } from '../world/round-lamps.js';
import { aged } from '../world/aged.js';
import { patchDecals, burnDecals } from '../world/blood.js';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';
import { buildRoom } from '../world/rooms.js';
import { decorTower } from '../world/decor.js';
import { addExtras, pedestal, turnToward } from '../world/extra.js';
import { unseenMover } from './ambient.js';
import { addAtmosphere } from '../world/atmos.js';
import { createBedroom } from '../world/bedroom.js';
import { createLightBlade } from './lightblade.js';
import { P } from '../personal.js';
import { createStoneWalls } from '../world/stone-walls.js';
import { ENDINGS, agneseEnding } from '../narrative-copy.js';
import { addObjectContactShadow } from '../world/contact-shadows.js';

export const TOWER = { z0: -300, w: 14, l: 18, h: 8.5 };
const TEXT = ENDINGS;
const BLADE_TEXT = ENDINGS.BLADE;
export function createTower({ scene, mats, player, camera, audio, lights, instab, say, flags, scare, finish, warm, flash, actBtn, combat }) {
  const T = { group: new THREE.Group(), opened: false, near: false };
  T.group.visible = false; scene.add(T.group);
  const blade = T.blade = createLightBlade({ group: T.group, camera, player, audio, say, warm, finish, z0: TOWER.z0, text: BLADE_TEXT });   // finale alternativo dal portale della cripta
  const room = buildRoom(mats, { z0: TOWER.z0, w: TOWER.w, l: TOWER.l, h: TOWER.h, wall: 'tstone', wallInset: 0.075, wallShade: 0.2, floor: 'floorA', ceil: 'brick', pillarEvery: 6, pillar: 'none', dark: 0.95, seed: 31, door: { w: 2, h: 2.6 }, sideDoor: { side: 1, z: TOWER.z0 - 6.6, w: 2.0, h: 3.1 } });
  {   // muri di pietra veri; l'intonaco resta dove ci sono i dipinti (room-details.js) e la scritta
    const hw = TOWER.w / 2, z = TOWER.z0, L = TOWER.l;
    for (const o of room.group.children) if (o.material === mats.tstone) o.renderOrder = 1;   // il fondo delle fughe si disegna dopo le pietre: dove e' coperto non costa nulla
    room.group.add(T.stones = createStoneWalls({ mats, h: TOWER.h, dark: 0.95, coarse: globalThis.__quality === 'low', pillars: room.pillars, walls: [
      { name: 'sinistra', o: [-hw, 0, z], r: [0, 0, -1], n: [1, 0, 0], len: L, plaster: [[12.6, 4.9, 2.6, 2.9], [6.85, 4.6, 4.0, 1.5]] },
      { name: 'destra', o: [hw, 0, z], r: [0, 0, -1], n: [-1, 0, 0], len: L, holes: [[5.6, 7.6, 3.1]], plaster: [[6.35, 5.2, 3.5, 2.7], [12.6, 3.2, 2.7, 2.9]] },
      { name: 'ingresso', o: [-hw, 0, z], r: [1, 0, 0], n: [0, 0, -1], len: TOWER.w, holes: [[hw - 1, hw + 1, 2.6]], lime: .8, text: [hw, 4.3, 3.7, 1.25], plaster: [[hw, 4.25, 3.9, 1.9], [hw - 1.5, 6.3, 2.2, 2.4], [hw + 2.5, 5.0, 1.2, 1.5], [hw - 2.7, 3.7, .8, 1.3], [hw - 5.3, 6.9, 1.9, 2.4], [hw + 5.0, 7.2, 2.4, 1.7], [hw + 4.4, 2.5, .7, 1.1], [hw - 4.6, 2.0, .5, .8], [hw + 1.9, 8.2, 1.4, .6]] },
      { name: 'fondo', o: [-hw, 0, z - L], r: [1, 0, 0], n: [0, 0, 1], len: TOWER.w, plaster: [[hw - 3, 3.6, 3.1, 1.6], [hw + 2.5, 3.6, 2.2, 2.2]] }] }));
  }
  T.group.add(room.group); const bedroom = createBedroom({ group: T.group, mats, slot: flash, zc: TOWER.z0 - 6.6 }); T.entry = decorTower(T.group, TOWER.z0); T.bounds = [room.bounds[0], room.bounds[1], TOWER.z0 - TOWER.l + 1.6, TOWER.z0 - 0.6];
  const zFar = TOWER.z0 - TOWER.l, loader = new GLTFLoader(), pending = [];
  const lampPos = [[0, 5.4, TOWER.z0 - 7], [0, 5.4, TOWER.z0 - 13]];
  T.baked=createBakedLighting({root:T.group,bounds:[-TOWER.w/2,TOWER.w/2,TOWER.z0-TOWER.l,TOWER.z0],height:TOWER.h,lamps:lampPos,color:0xffd4a0,occluders:room.pillars.map(([x,z])=>[x-.45,0,z-.45,x+.45,TOWER.h,z+.45])});T.baked.install(room.group);lights.registerBaked?.(T.baked);
  const fixtures = addRoundLamps(T.group, lampPos, TOWER.h);
  const stovePos = new THREE.Vector3(-2.4, 0, TOWER.z0 - 6.5);

  patchDecals(T.group, [{ img: 'assets/tex/pt_gravel.webp', p: [-2.2, 0.012, TOWER.z0 - 8], wall: 'floor', w: 3.4, h: 3.0, rot: 0.3 }, { img: 'assets/tex/pt_layers.webp', p: [3.2, 0.012, TOWER.z0 - 13], wall: 'floor', w: 3.0, h: 2.6, rot: -0.4 }, { img: 'assets/tex/pt_layers.webp', p: [0, 8.49, TOWER.z0 - 7], wall: 'ceil', w: 5, h: 3.4, rot: 0.2, a: 0.5, tint: 0.28 }, { img: 'assets/tex/pt_stain.webp', p: [0, 8.49, TOWER.z0 - 13], wall: 'ceil', w: 3.6, h: 2.6, rot: -0.3, a: 0.45, tint: 0.28 }]);   // torre: cemento grezzo sul pavimento e soffitto macchiato
  burnDecals(T.group, [{ k: 'wall', p: [6.99, 1.3, TOWER.z0 - 16], wall: '-x', w: 2.2, h: 2.4, a: 0.3 }, { k: 'floor', p: [4.5, 0.012, TOWER.z0 - 5.5], w: 1.4, h: 1.2, rot: 0.5, a: 0.4 }]);   // pochi segni di fuoco
  const prop = (url, h, x, z, ry, cb) => pending.push(new Promise(resolve => loader.load(url, (g) => { const o = g.scene; const b = new THREE.Box3().setFromObject(o); o.scale.multiplyScalar(h / (b.max.y - b.min.y)); b.setFromObject(o); const c = b.getCenter(new THREE.Vector3()); o.position.sub(new THREE.Vector3(c.x - x, b.min.y, c.z - z)); o.rotation.y = ry; if (/cabinet|shelf|stool|chair|cart/.test(url)) aged(o, 0.75); T.group.add(o); addObjectContactShadow(cb?o:T.group,o,{floorParent:T.group,strength:h<.2?.16:.23}); cb?.(o); resolve(); }, undefined, () => resolve())));
  prop('assets/models/stove.glb', 0.9, stovePos.x, stovePos.z, 0.4);
  prop('assets/models/stool.glb', 0.46, -1.0, TOWER.z0 - 6.9, 2.4);
  prop('assets/models/cabinet.glb', 1.15, 6.3, TOWER.z0 - 9, -Math.PI / 2);
  prop('assets/models/shelf.glb', 2.0, -6.4, TOWER.z0 - 12, Math.PI / 2);
  prop('assets/models/can.glb', 0.12, 2.8, TOWER.z0 - 4, 0.9);
  prop('assets/models/chair.glb', 1.0, 2.2, TOWER.z0 - 10.5, Math.PI, (o) => { T.chair = o; });
  pedestal(T.group, -6.1, TOWER.z0 - 15.5);
  // Reposition two existing stains below the valve and wall wiring: wear has a
  // physical source and reaches eye level without filling the combat floor.
  addAtmosphere(T.group, { xl: -TOWER.w / 2, xr: TOWER.w / 2, z0: TOWER.z0, z1: TOWER.z0 - TOWER.l, h: TOWER.h, seed: 31, lamps: lampPos, shaft: 0xffd9a8, shaftOpacity: 0.075, stains: 10, puddles: 5, stainColor: 0x0c0603, stainSources: { 2: { z: TOWER.z0 - 8, top: 5.45, height: 3.8 }, 3: { z: TOWER.z0 - 4.5, top: 3.05, height: 2.6 } } });
  addExtras(T.group, [['x_clock', 2.3, -6.6, 0, TOWER.z0 - 4.5, Math.PI / 2], ['x_lion', 0.44, 6.3, 1.15, TOWER.z0 - 9, -Math.PI / 2], ['x_bust', 0.52, -6.1, 0.95, TOWER.z0 - 15.5, Math.PI / 2 + 0.4, 1, 0, (g) => { T.bust = g; }]]);

  // porta d'uscita con bagliore sotto
  const door = new THREE.Group(); door.position.set(0, 0, zFar + 0.15); T.group.add(door);
  let L = null, R = null;
  pending.push(new Promise(resolve => loader.load('assets/models/door.glb', (g) => { const m = g.scene; L = m.getObjectByName('large_castle_door_left'); R = m.getObjectByName('large_castle_door_right'); L?.rotation.set(0, 0, 0); R?.rotation.set(0, 0, 0); m.rotation.y = Math.PI; door.add(m); resolve(); }, undefined, () => resolve())));
  pending.push(T.stones.userData.ready.then(() => T.baked.install(T.stones)));
  T.ready = Promise.all(pending);
  T.prepare = async () => { await T.baked.ready; await T.ready; return flags.bladeEnding ? blade.prepare() : combat?.prepare?.(); };
  { // l'oltre-porta è buio: sagoma ad arco nera davanti al muro, dietro i battenti (si vede solo oscurità, mai il muro)
    const sh = new THREE.Shape(); sh.moveTo(-0.95, 0); sh.lineTo(0.95, 0); sh.lineTo(0.95, 1.92); sh.absarc(0, 1.92, 0.95, 0, Math.PI, false); sh.lineTo(-0.95, 0);
    const cap = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    cap.position.set(0, 0, zFar + 0.05); cap.rotation.y = 0; T.group.add(cap);
  }

  // luce che filtra sotto la porta: ventaglio morbido sul pavimento che sfuma su tutti i lati + sottile riga luminosa nella fessura
  const lc = document.createElement('canvas'); lc.width = 256; lc.height = 128; const lg = lc.getContext('2d');
  const img = lg.createImageData(256, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 256; x++) {
    const u = (x - 128) / 128, v = y / 127;                                   // v=0 sotto la porta, v=1 lontano da essa
    const fan = Math.max(0, 1 - Math.hypot(u * (0.55 + v * 0.9), v * 1.05));    // si allarga allontanandosi
    const a = Math.pow(fan, 1.7) * Math.min(1, v * 14) * (1 - Math.pow(Math.abs(u), 3));
    const i = (y * 256 + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.max(0, Math.min(255, a * 255));
  }
  lg.putImageData(img, 0, 0);
  const leak = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.8), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(lc), color: new THREE.Color(0.55, 0.66, 0.6), transparent: true, opacity: 0.5, fog: false, depthWrite: false }));
  leak.rotation.x = -Math.PI / 2; leak.rotation.z = Math.PI; leak.position.set(0, 0.015, zFar + 0.95); leak.visible = false;   // tolto: sembrava finto; resta la sola fessura
  const gap = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.012), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.6, 1.5), toneMapped: false, fog: false, transparent: true, opacity: 0.22 }));
  gap.position.set(0, 0.012, zFar + 0.17); T.group.add(gap);
  const white = new THREE.Mesh(new THREE.PlaneGeometry(4, 4.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 2, 1.95), toneMapped: false, fog: false, transparent: true, opacity: 0 }));
  white.position.set(0, 2.1, zFar - 0.4); T.group.add(white);

  T.onPreview = () => { bedroom.update(0); if (T.entry) T.entry.visible = false; lights.addLamp(0, 5.4, TOWER.z0 - 7 + T.pdz, 0xffd4a0); };   // dal magazzino la soglia e' aperta finche' non entri
  T.enter = (seamless = false) => {
    st = 'idle'; T.fightDelay = -1; T.fightSaid = false;
    if (combat?.active || combat?.starting) combat.hideAll(); scare?.abort?.();
    blade.abort(); T.bladeT = 0; if (flags.bladeEnding) blade.load(); else flags.bladeEnding = false;
    T.group.visible = true; T.opened = false; player.box = T.bounds; if (T.entry) T.entry.visible = true; if (seamless) audio.doorBang?.(new THREE.Vector3(0, 1.3, TOWER.z0 + 0.5), 0.8); else { player.pos.set(0.3, 1.62, TOWER.z0 - 1.6); player.yaw = 0; player.pitch = 0; player.frozen = false; }   // seamless: la porta si chiude alle tue spalle
    lights.setLamps(lampPos, 2.4, 0xffd4a0); fixtures.forEach((fixture, i) => { lights.lamps[i].mesh = fixture; }); lights.grade({ fog: 0x0a0503, hemi: [0x6a3e22, 0x120804, 0.42] }); scene.fog.density = 0.04; audio.duck(1, 1.5); instab.set(0.05, 6);
    warm.position.set(stovePos.x + 0.1, 1.0, stovePos.z + 0.2); warm.intensity = 36;
  };
  T.leave = () => { bedroom.light.release(); T.fightDelay = -1; st = 'idle'; if (combat?.active || combat?.starting) combat.hideAll(); scare?.abort?.(); blade.abort(); T.group.visible = false; warm.intensity = 0; };

  const dv = new THREE.Vector3(), fw = new THREE.Vector3(), ep = new THREE.Vector3(); let wt = 0, open = 0, st = 'idle';
  const bustMove = unseenMover({ camera, getObj: () => T.bust, max: 3, gap: 7, move: (n) => { turnToward(T.bust, player.pos, n); audio.shuffle?.(0.5, 0.22); } });
  T.update = (dt, time) => {
    if (T.preview) return;
    if (!T.group.visible) return;
    // The existing 1.1/1.6-second cues follow the game clock, so a pause or
    // leaving the tower cannot start a hidden fight behind another scene.
    if (st === 'fight' && T.fightDelay >= 0) {
      T.fightDelay += dt;
      if (!T.fightSaid && T.fightDelay >= 1.1) { T.fightSaid = true; say('girati' + (P ? ' ' + P.name : '') + '.', 3200, 'urgent'); }
      if (T.fightDelay >= 1.6) {
        T.fightDelay = -1;
        combat.begin('ahead', agneseEnding(flags.turned ? TEXT.B : TEXT.A, flags), new THREE.Vector3(0, 0, TOWER.z0 - 1), flags.noGun ? 9.2 : (flags.turned ? 16 : 21) + ((flags.notes ?? 0) >= 1 ? 6 : 0), null, !!flags.noGun);
      }
    }
    bedroom.update(dt);
    if (st === 'idle') bustMove(dt);
    wt += dt; warm.intensity = (36 + Math.sin(time * 9) * 3 + Math.sin(time * 23) * 1.6) * (st === 'idle' ? 1 : st === 'opening' ? 0.5 : 0.04);
    // CARROZZINA: quando non la guardi si gira verso di te; quando la guardi (dopo averla persa di vista) può avanzare di ~40 cm
    // piano, per circa un secondo, e si blocca con un cigolio. Al massimo 3 volte, con pause: resta un dubbio, non uno scherzo.
    if (T.chair) {
      const C = T.chair; T.chY ??= C.position.y; ep.set(C.position.x, 1, C.position.z).project(camera); const inView = ep.z < 1 && Math.abs(ep.x) < 0.6 && Math.abs(ep.y) < 0.9;
      const dxp = player.pos.x - C.position.x, dzp = player.pos.z - C.position.z, dist = Math.hypot(dxp, dzp);
      if (!inView) { T.chUnseen = (T.chUnseen || 0) + dt; const a = Math.atan2(dxp, dzp); C.rotation.y += Math.atan2(Math.sin(a - C.rotation.y), Math.cos(a - C.rotation.y)) * Math.min(1, dt * 0.5); }
      else if (!T.chMove && (T.chUnseen || 0) > 4 && (T.chCount || 0) < 3 && dist > 2.6 && dist < 11) { T.chMove = 1; T.chT = 0; T.chCount = (T.chCount || 0) + 1; T.chUnseen = 0; T.chFrom = C.position.clone(); T.chDir = new THREE.Vector3(dxp, 0, dzp).normalize(); }
      if (inView) T.chSeenT = (T.chSeenT || 0) + dt; else T.chSeenT = 0;
      if (T.chMove) {
        T.chT += dt; const k = Math.min(1, T.chT / 1.1), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        C.position.copy(T.chFrom).addScaledVector(T.chDir, 0.42 * e); C.position.y = T.chY + Math.sin(T.chT * 38) * 0.003 * (1 - k);
        if (k >= 1) { T.chMove = 0; C.position.y = T.chY; audio.squeak(0.6, C.position); }
      }
    }
    // pulsante contestuale vicino alla porta
    dv.set(0 - player.pos.x, 0, zFar - player.pos.z); const dd = dv.length(); dv.normalize(); fw.set(player.forward.x, 0, player.forward.z).normalize();
    const near = dd < 3.2 && fw.dot(dv) > 0.6 && st === 'idle'; if (near !== T.near) { T.near = near; actBtn.textContent = 'APRI'; actBtn.classList.toggle('hidden', !near); }
    // arrivo dal portale: dopo la dissolvenza compare la lama e poi la suora
    if (flags.bladeEnding && !blade.active && st === 'idle') { T.bladeT = (T.bladeT || 0) + dt; if (T.bladeT > 3) { flags.bladeEnding = false; st = 'blade'; T.near = false; T.opened = true; actBtn.classList.add('hidden'); blade.start(); } }
    if (blade.active) blade.update(dt);
  };

  // APRI: il finale dipende dalle scelte
  T.open = () => {
    if (T.opened || !T.group.visible || T.preview) return; T.opened = true; T.near = false; actBtn.classList.add('hidden');
    // (il vecchio finale segreto dello specchio non c'è più: la suora arriva sempre, qualunque cosa tu abbia guardato)
    // la porta è chiusa a chiave: dietro di te, nel buio, qualcosa entra nella stanza. Devi girarti.
    T.fightDelay = 0; T.fightSaid = false;
    st = 'fight'; actBtn.classList.add('hidden'); audio.doorBang(new THREE.Vector3(0, 1.4, zFar), 0.7); player.addShake(0.5); lights.lamp(0, 'off'); lights.lamp(1, 'off'); audio.duck(0.15, 0.2);
  };
  return T;
}
