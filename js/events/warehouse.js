import { createBakedLighting } from '../world/baked-lighting.js';
import { createHybridEscape } from './hybrid-escape.js';
import { escapeWallOpenings } from '../world/hybrid-escape-art.js';
// STANZA 3 — IL MAGAZZINO BRUCIATO: lunga sala di scaffali e pilastri. In fondo, su un carrello, una pistola e un caricatore.
// Prenderla cambia l'atmosfera: la luce se ne va, passi pesanti si avvicinano da dietro, poi si apre la porta d'uscita.
import * as THREE from 'three';
import { aged } from '../world/aged.js';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';
import { buildRoom } from '../world/rooms.js';
import { kitMesh, kitObject } from '../world/props.js';
import { decorWarehouse } from '../world/decor.js';
import { unseenMover } from './ambient.js';
import { createTv } from './tv.js';
import { TOWER } from './tower.js';
import { createSorella } from './sorella.js';
import { redLight, doorGlow } from '../world/redlight.js';
import { addExtras, pedestal } from '../world/extra.js';
import { addAtmosphere } from '../world/atmos.js';
import { addObjectContactShadow } from '../world/contact-shadows.js';
import { createWarehouseBridge } from './warehouse-bridge.js';
import { createAftermathPause } from '../narrative-pacing.js';
import { createScenePreparation } from '../render/scene.js';
import { firstDraw } from '../render/first-draw.js';
import { finishWeaponMetal } from '../world/weapon-metal.js';
import { placeCartDisplay } from '../world/cart-display.js';
import { sealLampDiffuser } from '../world/lamp-diffuser.js';
import { createStorehouse, storehouseMaterials } from '../world/storehouse.js';

export const WH = { z0: -400, w: 12, l: 36, h: 6.5 };

export function createWarehouse({ scene, mats, player, camera, controls, audio, lights, renderer, instab, say, hall, combat, story, flags = {}, actBtn, gaze, onEscapeDeath }) {
  const W = { group: new THREE.Group(), taken: false, state: 'idle', t: 0, near: false };
  const aftermath = createAftermathPause();
  Object.defineProperty(W, 'afterBridgeQuiet', { get: () => aftermath.active });
  W.group.visible = false; scene.add(W.group);
  const cinematic=!!controls&&new URLSearchParams(location.search).get('fuga')!=='0'&&new URLSearchParams(location.search).get('ponte')!=='0',openings=cinematic?escapeWallOpenings(WH.z0,!!globalThis.__lowQ):[];
  const skin = storehouseMaterials(mats);
  const room = buildRoom(skin, { z0: WH.z0, w: WH.w, l: WH.l, h: WH.h, wall: 'muro', floor: 'cemento', ceil: 'stone', pillarEvery: 6, pillar: 'none', dark: 0.8, seed: 41, separateCeiling:cinematic, exit: { w: 2, h: 2.6 },sideDoors:openings });
  W.group.add(room.group);
  const store = W.store = createStorehouse({ group: W.group, skin, z0: WH.z0 });
  const bridge=W.bridge=new URLSearchParams(location.search).get('ponte')==='0'?null:createWarehouseBridge({group:W.group,room,mats:skin,player,audio,renderer,scene,camera,gaze,z0:WH.z0,width:WH.w,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,narrationBusy:()=>performance.now()<(say?.noteUntil||0),escape:cinematic});
  const escape=W.escape=cinematic?createHybridEscape({group:W.group,scene,structure:room.group,mats:skin,bridge,player,controls,camera,audio,z0:WH.z0,onDeath:onEscapeDeath,wallPanels:openings.map(o=>room.sidePanels[o.panel]),ceiling:room.ceiling,renderer,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches}):null;
  if(escape)bridge.onTrigger=()=>escape.start();
  const prepareHidden=createScenePreparation(renderer,scene,camera,{firstDraw});
  W.prepare=async()=>{
    await W.baked.ready;
    await bridge?.prepare();W.baked.install(room.group);store.meshes.forEach((m)=>W.baked.install(m));if(escape){W.baked.install(escape.art.wallRoot);W.baked.install(escape.art.ceiling.root);W.baked.install(escape.group);}
    await sorella.load();
    const combatRoots=await combat?.prepare?.()||[];
    W.preparationRoots=[sorella.model,...sorella.sp,...combatRoots];
    await prepareHidden({roots:W.preparationRoots});
    if(escape)await escape.prepare(prepareHidden);
  };
  const entry = decorWarehouse(W.group, WH.z0); W.bounds = [-3.75, 3.75, WH.z0 - WH.l + 1.5, WH.z0 - 0.6];   // ai lati ci si ferma davanti alla rete e alle scaffalature
  const zFar = WH.z0 - WH.l, loader = new GLTFLoader();
  const prop = (url, h, x, y, z, ry, cb) => loader.load(url, (g) => { const o = g.scene; const b = new THREE.Box3().setFromObject(o); o.scale.multiplyScalar(h / (b.max.y - b.min.y)); b.setFromObject(o); const c = b.getCenter(new THREE.Vector3()); o.position.sub(new THREE.Vector3(c.x - x, b.min.y - y, c.z - z)); o.rotation.y = ry; o.userData.supportHeight=y; if (/rack|stool|cart|shelf|chair|rim|can|tank|bin/.test(url)) aged(o, 0.9, /rack|cart|rim|can|tank|bin/.test(url) ? 0.85 : 0); W.group.add(o); cb?.(o); if(y<.02)addObjectContactShadow(cb?o:W.group,o,{floorParent:W.group,floorY:y,strength:h<.2?.16:.23}); });

  // cestini e rottami tra le scaffalature (world/storehouse.js)
  prop('assets/models/bin.glb', 0.9, -4.2, 0, WH.z0 - 9.0 + 0.7, 0.4); prop('assets/models/bin.glb', 0.9, 4.4, 0, WH.z0 - 22.4, 1.9); prop('assets/models/tank.glb', 0.55, -4.6, 0, WH.z0 - 28, 0.3);
  prop('assets/models/rim.glb', 0.5, 3.4, 0, WH.z0 - 12, 0.7); prop('assets/models/can.glb', 0.12, -2.1, 0, WH.z0 - 15, 1.1); prop('assets/models/stool.glb', 0.46, 1.8, 0, WH.z0 - 7.5, 0.2, (o) => { W.stool = o; });
  const tv = createTv({ camera, audio });
  const sorella = createSorella({ group: W.group, camera, player, audio, lights, instab, say, zMin: WH.z0 - 27.5, zMax: WH.z0 - 1.5 }); W.sorella = sorella;
  addExtras(W.group, [['x_spray', 0.24, -3.0, 0, WH.z0 - 26, 0.9, 0.12], ['x_gnome', 0.6, 4.5, 0, WH.z0 - 16.3, -2.2, 0.07], ['x_tv', 0.42, -3.6, 0, WH.z0 - 9.5, 0.5, 0.4, 0, (g) => tv.attach(g)], ['x_basket', 0.3, 4.4, 0, WH.z0 - 27, 1.2, 0.12], ['bin', 0.85, 3.9, 0, WH.z0 - 7.0, 0.6, 0.35], ['stove', 0.95, 4.3, 0, WH.z0 - 17.5, 2.2, 0.4], ['rim', 0.55, 3.3, 0, WH.z0 - 15.4, 1.1, 0.5], ['stool', 0.46, -3.0, 0, WH.z0 - 22.4, 0.5, 0.5], ['tank', 0.6, -4.3, 0, WH.z0 - 20.0, 0.3, 0.5], ['can', 0.12, 0.6, 0, WH.z0 - 10.5, 1.0, 0.5], ['can', 0.12, -1.8, 0, WH.z0 - 17.5, 2.0, 0.5]]);
  // lo sgabello, quando non lo guardi, si sposta verso il centro della sala (al massimo 2 volte)
  const stoolMove = unseenMover({ camera, getObj: () => W.stool, max: 2, gap: 8, move: () => { W.stool.position.x -= 0.5; W.stool.position.z -= 0.45; W.stool.rotation.y += 0.7; audio.squeak?.(0.4, W.stool.position.clone()); } });
  // il carrello con la pistola e le munizioni
  const cartZ = WH.z0 - 26.5;
  prop('assets/models/cart.glb', 0.97, 0, 0, cartZ, Math.PI / 2);
  let pistol = null, ammo = null, axe = null;
  // selettore: due pulsanti ben visibili (PISTOLA / ASCIA) quando sei vicino al carrello; scegli tu, non dipende da dove guardi
  const pickEl = document.getElementById('pick'); pickEl?.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => W.take(b.dataset.w)));
  // l'ascia, appoggiata sul carrello dall'altra parte: pistola O ascia (ne prendi una)
  loader.load('assets/models/axe.glb', ({ scene: o }) => { finishWeaponMetal(o); placeCartDisplay(o, { length: .70, x: -.17, z: cartZ - .02, roll: Math.PI / 2, yaw: Math.PI / 2 + .12 }); o.name = 'ascia-carrello'; W.group.add(o); axe = o; });
  loader.load('assets/models/pistol.glb', ({ scene: o }) => { o.traverse((m) => { if (m.isMesh && /(_b$|magazine_empty|bullet)/.test(m.name)) m.visible = false; }); finishWeaponMetal(o); placeCartDisplay(o, { length: .30, x: .12, z: cartZ + .20, pitch: -Math.PI / 2, yaw: .45 }); o.name = 'pistola-carrello'; W.group.add(o); pistol = o; });
  loader.load('assets/models/ammo.glb', ({ scene: o }) => { placeCartDisplay(o, { height: .24, x: .13, z: cartZ - .32, yaw: .3 }); o.name = 'munizioni-carrello'; W.group.add(o); ammo = o; });
  // lampada sopra il carrello (è l'unica luce forte della sala)
  const lampPos = [[0, 5.0, WH.z0 - 6], [0, 5.0, WH.z0 - 16], [0, 5.0, cartZ], [5.5, 3.9, WH.z0 - 22]];   // l'ultima: faro con sensore di movimento
  W.baked=createBakedLighting({root:W.group,bounds:[-WH.w/2,WH.w/2,WH.z0-WH.l,WH.z0],height:WH.h,lamps:lampPos,color:0xffd3a0,strength:.75});store.lamps(lampPos,W.baked);lights.registerBaked?.(W.baked);
  loader.load('assets/models/hlamp.glb', (g) => { sealLampDiffuser(g.scene); for (const [x, , z] of lampPos.slice(0, 3)) { const o = g.scene.clone(true); o.name = 'lampada-magazzino'; o.position.set(x, WH.h, z); W.group.add(o); escape?.art.ceiling.attachFixture(o); } });
  addAtmosphere(W.group, { xl: -WH.w / 2, xr: WH.w / 2, z0: WH.z0, z1: WH.z0 - WH.l, h: WH.h, seed: 21, lamps: lampPos.slice(0, 3), shaft: 0xffd9a0, shaftOpacity: 0.07, stains: 10, puddles: 0, stainColor: 0x120a04 });
  // faro di sicurezza con sensore (si accende da solo quando passi, poi si spegne)
  let sec = null; const secMats = [];
  loader.load('assets/models/seclight.glb', (g) => { sec = g.scene; sec.position.set(5.85, 4.1, WH.z0 - 22); sec.rotation.y = Math.PI / 2; sec.traverse((m) => { if (m.isMesh && m.material.emissive) { m.material = m.material.clone(); m.material.emissive.set(0xdfe8d8); m.material.emissiveIntensity = 0; secMats.push(m.material); } }); W.group.add(sec); });
  // lampade a muro industriali lungo le pareti
  [[-5.85, -8, Math.PI / 2], [5.85, -18, -Math.PI / 2], [-5.85, -24, Math.PI / 2], [5.85, -31, -Math.PI / 2]].forEach(([x, dz, ry]) => prop('assets/models/wlamp.glb', 0.43, x, 2.7, WH.z0 + dz, ry));
  // porta d'uscita
  // soglia: copre i ~25 cm tra il pavimento di questa stanza e quello della successiva (altrimenti si vede il vuoto)
  { const sl = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.02, 0.7), new THREE.MeshStandardMaterial({ color: 0x2c2a28, roughness: 0.95, metalness: 0 })); sl.position.set(0, 0.0, zFar - 0.05); W.group.add(sl); }
  const door = new THREE.Group(); door.position.set(0, 0, zFar + 0.15); W.group.add(door); let L = null, R = null;
  loader.load('assets/models/door.glb', (g) => { const m = g.scene; L = m.getObjectByName('large_castle_door_left'); R = m.getObjectByName('large_castle_door_right'); L?.rotation.set(0, 0, 0); R?.rotation.set(0, 0, 0); m.rotation.y = Math.PI; door.add(m); });
  { // l'oltre-porta è buio: sagoma ad arco nera davanti al muro, dietro i battenti (si vede solo oscurità, mai il muro)
    const sh = new THREE.Shape(); sh.moveTo(-0.95, 0); sh.lineTo(0.95, 0); sh.lineTo(0.95, 1.92); sh.absarc(0, 1.92, 0.95, 0, Math.PI, false); sh.lineTo(-0.95, 0);
    const cap = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    cap.position.set(0, 0, zFar + 0.05); cap.rotation.y = 0; W.group.add(cap); W.cap = cap;
  }

  // cancello a rete con chiavistello: sbarra la sala prima della porta; si sblocca quando hai preso la pistola
  const gz = zFar + 6.5, gate = new THREE.Group(); gate.position.set(0, 0, gz); W.group.add(gate); let leaf = null;
  W.box = [W.bounds[0], W.bounds[1], gz + 0.5, W.bounds[3]];
  (async () => {
    const frame = await kitObject('fence', 'Cylinder184'); if (frame) { frame.position.set(0, 1.26, 0); aged(frame, 0.55, 0.9, 'rust_ov2'); gate.add(frame); }
    const lf = await kitObject('fence', 'Cylinder140');
    if (lf) { aged(lf, 0.55, 0.9, 'rust_ov2'); leaf = new THREE.Group(); leaf.position.set(-0.45, 0, 0); lf.position.set(0.47, 0.93, 0); leaf.add(lf); gate.add(leaf);
      const parts = await Promise.all(['gate_latch_01_frame', 'gate_latch_01_latch', 'gate_latch_01_hook'].map(() => null)); }
    new GLTFLoader().load('assets/models/gate.glb', (g) => { const o = g.scene; o.scale.setScalar(1.7); o.position.set(0.9, 0.95, 0.05); (leaf || gate).add(o); });
    // recinzione CONTINUA dai bordi del cancello fino ai muri laterali (nessun varco): pannelli da 1.91 m che partono esattamente dal telaio (±0.955)
    const side = []; for (const sx of [-1, 1]) { for (let x = 0.955 + 0.955; x < 6.4; x += 1.91) side.push({ n: 'Plane020', p: [sx * x, 1.19, 0], r: [0, 0, 0] }); for (let x = 0.955; x < 6.1; x += 1.91) side.push({ n: 'post', p: [sx * x, 1.26, 0], r: [0, 0, 0] }); }
    const m = await kitMesh('fence', side); if (m) { m.position.z = gz; m.traverse((o) => { o.userData.decor = true; }); W.group.add(m); }
  })();
  // porta ROSSA (scelta nell'obitorio): luce d'emergenza rossa, due lampade rosse alle pareti; porta del RESPIRO: luce fredda normale, ma ogni tanto un respiro dietro di te
  const reds = [redLight(W.group, { x: WH.w / 2 - 0.1, y: 2.9, z: WH.z0 - 11, dir: 1 }), redLight(W.group, { x: -WH.w / 2 + 0.1, y: 2.9, z: WH.z0 - 27, dir: -1 })]; reds.forEach((r) => (r.root.visible = false));
  // entrando dal CANCELLO ROSSO, alle spalle trovi il cancello (non la porta di legno): chiuso, con il chiavistello e un po' di rosso dietro
  const gateIn = new THREE.Group(); gateIn.position.set(0, 0, WH.z0 - 0.22); gateIn.rotation.y = Math.PI; gateIn.visible = false; W.group.add(gateIn);
  { const back = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 2.95), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false })); back.position.set(0, 1.5, -0.09); gateIn.add(back); }
  const inGlow = doorGlow(gateIn, { x: 0, z: -0.06, w: 2.2, h: 2.8 });
  (async () => {
    const fr = await kitObject('fence', 'Cylinder184'); if (fr) { fr.position.set(0, 1.26, 0); gateIn.add(fr); }
    const lf2 = await kitObject('fence', 'Cylinder140'); let lf3 = null; if (lf2) { lf3 = new THREE.Group(); lf3.position.set(-0.45, 0, 0); lf2.position.set(0.47, 0.93, 0); lf3.add(lf2); gateIn.add(lf3); }
    new GLTFLoader().load('assets/models/gate.glb', (g) => { const o = g.scene; o.scale.setScalar(1.7); o.position.set(0.9, 0.95, 0.05); (lf3 || gateIn).add(o); });
  })();
  let gateT = 0;
  const shade = hall.silhouette(5); shade.visible = false; W.group.add(shade); W.shade = shade;

  W.enter = () => {
    aftermath.reset();
    W.gone = false; W.prev = false; if (W.bx) { W.bounds[0] = W.bx[0]; W.bounds[1] = W.bx[1]; } W.bounds[2] = WH.z0 - WH.l + 1.5; if (W.cap) W.cap.visible = true; W.group.position.z = 0; tv.reset(); sorella.reset(); sorella.load(); W.group.visible = true; W.taken = false; W.state = 'walk'; W.t = 0; W.beat = false; gateT = 0; if (leaf) leaf.rotation.y = 0;
    player.box = W.box; player.pos.set(0.3, 1.62, WH.z0 - 1.6); player.yaw = 0; player.pitch = 0; player.frozen = false;
    const red = flags.door === 'red'; lights.setLamps(lampPos, red ? 1.7 : 2.7, red ? 0xff5a44 : 0xffd3a0); lights.grade(red ? { fog: 0x0c0302, hemi: [0x9a3a28, 0x240c08, 0.8] } : { fog: 0x0d0e0d, hemi: [0x9c9a92, 0x2a2822, 1.5] }); reds.forEach((r) => (r.root.visible = red)); W.nearGate = false; W.hinted = false; flags.noGun = false; flags.weapon = null; W.red = red; entry.visible = !red; gateIn.visible = red; W.br = 6 + Math.random() * 4; W.brN = 0; lights.lamp(3, 'off'); W.sec = 0; scene.fog.density = 0.032; audio.duck(1, 1.5); instab.set(0.08, 6);
    escape?.reset();bridge?.reset();
  };
  W.leave = () => { aftermath.reset();escape?.cancel();bridge?.leave();W.group.visible=false; };

  const dv = new THREE.Vector3(), fw = new THREE.Vector3(), tmp = new THREE.Vector3(); let steps = 0, stepT = 0, doorT = 0; const STEPS = flags.turned ? 5.6 : 7.4;   // chi si e' girato ha meno tempo prima che arrivi
  W.update = (dt) => {
    bridge?.update(dt,W.group.visible&&!W.gone&&W.state==='walk'&&!combat?.active);
    escape?.update(W.group.visible&&!W.gone&&W.state==='walk'&&!combat?.active);
    aftermath.update(dt, bridge, W.group.visible&&!W.gone&&W.state==='walk'&&!combat?.active);
    if (!W.group.visible || W.gone) return; store.update(dt); const P = player.pos; W.t += dt;
    const calm = aftermath.active, readyForCues = !calm&&(!bridge||bridge.done);
    tv.update(dt, !combat?.active&&readyForCues); sorella.update(dt, !combat?.active&&readyForCues);
    // faro con sensore: passi nel suo raggio e si accende con un tonfo; qualcuno è già lì, fermo, nella luce. Poi si spegne.
    // l'ombra con la campana sta vicino al muro destro, di fronte al murale con le fiamme, a guardarlo
    if (W.sec === 0 && W.state === 'walk' && !combat?.active && P.z < WH.z0 - 12 && readyForCues) { W.sec = 1; W.secT = 0; lights.lamp(3, 'flicker', 0.5); shade.position.set(flags.turned ? 4.4 : 4.8, 0, WH.z0 - 24.4); shade.rotation.y = Math.PI / 2; shade.visible = true; audio.lightOn(); audio.whisper(1.6, 0.12); instab.push(0.7, 5); player.addShake(0.15); }
    if (W.sec === 1) { W.secT += dt; secMats.forEach((m) => (m.emissiveIntensity = 2.2 * (lights.lamps[3]?.level ?? 0)));
      if (W.secT > 0.55 && W.secT < 0.6) lights.lamp(3, 'on');
      if ((W.secT > 4.2 || P.z < WH.z0 - 19) && W.secT > 1.2) { W.sec = 2; shade.visible = false; lights.lamp(3, 'off'); audio.lightOn(); secMats.forEach((m) => (m.emissiveIntensity = 0)); } }
    stoolMove(dt, W.state === 'walk'&&!bridge?.busy&&!calm);
    if (W.red) { reds.forEach((r) => r.update(dt)); inGlow.update(dt); }
    else if (W.state === 'walk' && W.brN < 4 && !bridge?.busy&&!calm) { W.br -= dt; if (W.br <= 0) { W.br = 11 + Math.random() * 6; W.brN++; audio.breath?.(); } }   // il respiro dietro la porta scelta ti ha seguito
    // pulsante PRENDI vicino al carrello
    dv.set(0 - P.x, 0, cartZ - P.z); const dd = dv.length(); dv.normalize(); fw.set(player.forward.x, 0, player.forward.z).normalize();
    const near = !W.taken && W.state !== 'open' && dd < 2.1 && fw.dot(dv) > 0.5; if (near !== W.near) { W.near = near; pickEl?.classList.toggle('hidden', !near); }
    if (near && !W.hinted && !calm) { W.hinted = true; say('la pistola o l\'ascia. ne prendi una sola.', 5200); }
    if (W.state === 'taken') {
      // al buio: passi pesanti da dietro, sempre più vicini; poi la porta si apre
      steps += dt; stepT -= dt;
      if (stepT <= 0 && steps < STEPS) { stepT = 1.15; const k = steps / STEPS; fw.set(player.forward.x, 0, player.forward.z); const back = tmp.set(P.x, 0, P.z).addScaledVector(fw, -(15 - 10 * k)); audio.heavyStep(back, 0.6 + 0.5 * k); player.addShake(0.08 * k); }
      if (steps > STEPS + 0.2 && W.state === 'taken') { W.state = 'ready'; doorT = 0; lights.lamp(2, 'on'); lights.lamp(0, 'off'); lights.lamp(1, 'off'); }   // il cancello ora si apre con APRI
    }
    if (W.state === 'ready' || W.state === 'taken' || (W.state === 'walk' && !W.taken)) {   // vicino al cancello (APRI subito anche mentre i passi si avvicinano: non devi aspettare): APRI (come le altre porte); anche senza aver preso la pistola
      const ng = Math.abs(P.x) < 2.2 && P.z - gz < 2.6 && P.z - gz > -3;   // APRI compare solo quando sei attaccato al cancello (2,6 m), senza guardare in una direzione precisa
       if (ng !== W.nearGate) {   // il pulsante APRI compare appena ti avvicini, senza ritardo
         W.nearGate = ng; actBtn.textContent = 'APRI'; actBtn.style.bottom = ng ? 'calc(env(safe-area-inset-bottom,0px) + 44%)' : ''; actBtn.classList.toggle('hidden', !ng); }   // sopra PISTOLA/ASCIA: mai coperto (senza :has, per i browser vecchi)
    }
    if (W.state === 'open') { if (gateT === 0) { audio.clatter(); audio.sfx?.('fire_swoosh', { level: 0.5, fade: 0.1 }); player.box = W.bounds; } gateT += dt; if (leaf) leaf.rotation.y = -Math.min(1.7, gateT * 1.1); doorT += dt; const a = Math.min(1.5, doorT * 0.5); if (L) L.rotation.y = a; if (R) R.rotation.y = -a; }
    // uscita senza stacco: con la porta aperta si vede la torre oltre il varco; attraversata la soglia sei dentro
    if (W.state === 'open' && P.z < zFar + 9 && !W.leaving && !W.prev) { W.prev = true; if (W.cap) W.cap.visible = false; W.bx = [W.bounds[0], W.bounds[1]]; story.preview('tower', zFar - TOWER.z0); }
    if (W.prev && !W.leaving) { const B = W.bounds; if (P.z < zFar + 1.5) { B[0] = -0.8; B[1] = 0.8; B[2] = zFar - 3; } else { B[0] = W.bx[0]; B[1] = W.bx[1]; B[2] = Math.abs(P.x) < 0.75 ? zFar - 3 : zFar + 1.5; } }   // corridoio del varco continuo da 1,5 m prima della soglia: il limite non cambia mai sotto i piedi (prima, a x tra 0,75 e 0,8 il muro scattava e ti rimandava indietro)   // si passa solo dal varco
    if (W.prev && P.z < zFar - 0.7 && !W.leaving) { W.leaving = true; story.cross('warehouse', 'tower', zFar - TOWER.z0); }
  };

  const _fv = new THREE.Vector3(), _a = new THREE.Vector3(), _b2 = new THREE.Vector3();
  const pickWeapon = () => { if (!(pistol && axe)) return 'pistol'; _fv.set(player.forward.x, 0, player.forward.z).normalize(); pistol.getWorldPosition(_a); axe.getWorldPosition(_b2); _a.sub(player.pos).setY(0).normalize(); _b2.sub(player.pos).setY(0).normalize(); return _fv.dot(_b2) > _fv.dot(_a) ? 'axe' : 'pistol'; };
  W.openGate = () => {
    if (W.state !== 'ready' && W.state !== 'taken' && !(W.state === 'walk' && !W.taken)) return;
    aftermath.cancel();
    if (W.state === 'taken') { lights.lamp(2, 'on'); lights.lamp(0, 'off'); lights.lamp(1, 'off'); }   // aperto prima della fine dei passi: la luce del varco si accende subito
    if (!W.taken) { flags.noGun = true; lights.lamp(2, 'on'); lights.lamp(0, 'off'); lights.lamp(1, 'off'); audio.heavyStep?.(new THREE.Vector3(0, 0, WH.z0 - 6), 0.9); }   // senza pistola: vai oltre, e lei ti aspetta
    W.state = 'open'; W.nearGate = false; actBtn.style.bottom = ''; actBtn.classList.add('hidden');
  };
  W.take = (choice) => {
    if (W.taken || W.state === 'open') return; W.taken = true; W.near = false; actBtn.classList.add('hidden'); pickEl?.classList.add('hidden'); W.leaving = false;
    aftermath.cancel();
    const pick = choice || pickWeapon();   // quella che hai toccato (selettore PISTOLA / ASCIA)
    sorella.ambush(); flags.weapon = pick; if (pistol) pistol.visible = false; if (ammo) ammo.visible = false; if (axe) axe.visible = false; if (pick === 'axe') combat.giveAxe(); else combat.give(); audio.clatter(); instab.set(0.9, 12);
    // la luce se ne va; ti accorgi che non sei solo
    lights.lamp(0, 'off'); lights.lamp(1, 'off'); lights.lamp(2, 'flicker', 2.5); audio.duck(0.05, 0.4); steps = 0; stepT = 2.0; W.state = 'taken';
    setTimeout(() => { if (W.state === 'taken') lights.lamp(2, 'off'); }, 2500);
  };
  return W;
}
