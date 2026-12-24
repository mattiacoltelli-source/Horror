import { createBakedLighting } from '../world/baked-lighting.js';
// STANZA — L'OBITORIO: sala piastrellata con una sedia da visita con cinghie e un tavolo di strumenti.
// Nessuna meccanica nuova: atmosfera. Quando ti avvicini alla sedia la luce sfarfalla e, tra un guizzo e l'altro, qualcuno è in fondo alla sala.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';
import { buildRoom } from '../world/rooms.js';
import { entryDoor } from '../world/decor.js';
import { burnDecals, patchDecals } from '../world/blood.js';
import { unseenMover } from './ambient.js';
import { redLight, redHaze } from '../world/redlight.js';
import { createMorgueCoro } from './morgue-coro.js';
import { addExtras, pedestal } from '../world/extra.js';
import { createWornTableTop } from '../world/worn-steel.js';
import { addContactShadow } from '../world/contact-shadows.js';
import { addAtmosphere } from '../world/atmos.js';
import { sealLampDiffuser } from '../world/lamp-diffuser.js';
import { createMorgueSeep } from '../world/morgue-seep.js';

export const MORGUE = { z0: -500, w: 9, l: 15, h: 3.0 };
// il tunnel: la parete sinistra della sala continua oltre il fondo, stessa piastrella e stesso pavimento, senza porta
export const TUNNEL = { w: 2.3, l: 39 };   // cosi' lungo che la fine si perde nel buio

export function createMorgue({ scene, mats, player, camera, audio, lights, instab, say, hall, story, flags = {}, actBtn, gaze }) {
  const M = { group: new THREE.Group(), state: 'idle', t: 0, near: null };
  M.group.visible = false; scene.add(M.group);
  const { z0, w, l, h } = MORGUE, zFar = z0 - l;
  const tx = -w / 2 + TUNNEL.w / 2, twall = -w / 2 + TUNNEL.w, zEnd = zFar - TUNNEL.l;   // centro, parete destra e fondo del tunnel
  const seepLook=gaze?.probe({target:new THREE.Vector3(-4.205,1.95,z0-6.6),maxDistance:7.2,radius:.2,occluders:[M.group]});
  M.seep = new URLSearchParams(location.search).get('colature') === '0' ? null : createMorgueSeep({group:M.group,z:z0-6.6,wallNear:z0-.16,wallFar:zFar+.16,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches});
  M.prepare = () => Promise.all([M.seep?.ready, M.lampReady, M.baked?.ready, M.coro?.ready]).then(ready=>{seepLook?.prepare();return ready;});
  const room = buildRoom(mats, { z0, w, l, h, wall: 'stone', floor: 'mfloor', ceil: 'mceil', ceilingShade:.15, dark: 0.5, seed: 57, door: { w: 2, h: 2.6 }, exit: { x: tx, w: TUNNEL.w, h } });   // vano d'ingresso aperto (si arriva dal reparto senza dissolvenza) e, in fondo a sinistra, la bocca del tunnel)
  M.group.add(room.group);
  const tunnel = buildRoom(mats, { cx: tx, z0: zFar, w: TUNNEL.w, l: TUNNEL.l, h, wall: 'stone', floor: 'mfloor', ceil: 'mceil', ceilingShade: .15, dark: 0.45, seed: 71, door: { w: TUNNEL.w, h } });
  M.group.add(tunnel.group); patchDecals(M.group, [{ img: 'assets/tex/pt_plaster.webp', p: [-4.21, 2.0, z0 - 12.3], wall: '+x', w: 2.0, h: 1.4 }, { img: 'assets/tex/pt_stain.webp', p: [4.21, 2.0, z0 - 11.8], wall: '-x', w: 1.9, h: 1.4, rot: 0.03 }]);   // pareti verdi sopra le piastrelle: intonaco caduto e macchie
 burnDecals(M.group, [{ k: 'wall', p: [-4.21, 1.1, z0 - 2.2], wall: '+x', w: 2.4, h: 2.0, a: 0.32 }, { k: 'wall', p: [4.21, 1.0, z0 - 0.9], wall: '-x', w: 1.6, h: 1.8, a: 0.28, flip: true }]);   // poche bruciature vicino all'ingresso (il fuoco e' partito piu' lontano)
  M.bounds = [room.bounds[0], room.bounds[1], zEnd + 1.4, z0 - 0.6];   // fin dentro il tunnel: i muri li tiene update()
  const loader = new GLTFLoader();
  const load = (u) => new Promise((res) => loader.load(u, (g) => res(g.scene), undefined, () => res(null)));

  // pareti piastrellate: 5 moduli da 3 m per lato, 3 per le pareti di testa (la faccia con le piastrelle guarda dentro la sala)
  (async () => {
    const src = await load('assets/models/mg_wall.glb'); if (!src) return;
    const b0 = new THREE.Box3().setFromObject(src), sz = b0.getSize(new THREE.Vector3()), c0 = b0.getCenter(new THREE.Vector3());
    src.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.color.setScalar(0.5); } });   // piu' cupo
    const put = (x, z, ry, plain = false) => { const o = src.clone(true), g = new THREE.Group(); o.position.set(-c0.x, -b0.min.y, -c0.z); g.add(o); g.position.set(x, 0, z); g.rotation.y = ry; M.group.add(g); if(!plain&&x<0&&ry===Math.PI/2)M.seep?.attachWall(g); M.baked.install(g); };
    const t = sz.z / 2 - 0.02;
    for (let i = 0; i < 5; i++) { const z = z0 - 1.5 - i * 3; put(-w / 2 + t, z, Math.PI / 2); put(w / 2 - t, z, -Math.PI / 2); }
    for (let i = 0; i < 3; i++) put(twall + 1.5 + i * 3, zFar + t, 0);   // parete di testa: dalla bocca del tunnel in poi (l'ultimo modulo sconfina dietro il muro destro)
    for (let i = 0; i < TUNNEL.l / 3; i++) { const z = zFar - 1.5 - i * 3; put(-w / 2 + t, z, Math.PI / 2, true); put(twall - t, z + (i ? 0 : sz.z - .02), -Math.PI / 2, true); }   // il primo di destra avanza di uno spessore: chiude l'angolo
    put(tx, zEnd + t, 0);
    for (const sx of [-1, 1]) { put(sx * 2.45, z0 - t, Math.PI); put(sx * 4.35, z0 - t + 0.02, Math.PI); }   // parete d'ingresso con il varco della porta da cui sei arrivato
  })();

  // sedia da visita al centro della sala, con la lampada sopra
  const place = (o, x, y, z, ry, s = 1) => { o.scale.setScalar(s); o.position.set(x, y, z); o.rotation.y = ry; M.group.add(o); };
  const chairZ = z0 - 8;
  load('assets/models/mg_chair.glb').then((o) => { if (!o) return; const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()); o.position.sub(new THREE.Vector3(c.x, b.min.y, c.z)); const g = new THREE.Group(); g.add(o); g.position.set(0.2, 0, chairZ); g.rotation.y = -0.15; M.group.add(g); M.chair = g; });
  // tavolo in acciaio con gli strumenti, contro il muro destro
  const steel = new THREE.MeshStandardMaterial({ color: 0x667066, metalness: 0.6, roughness: 0.76 });
  const tbl = new THREE.Group(); tbl.position.set(w / 2 - 0.9, 0, z0 - 5);
  tbl.name='tavolo-strumenti'; tbl.add(createWornTableTop());
  for (const [dx, dz] of [[-0.3, -0.7], [0.3, -0.7], [-0.3, 0.7], [0.3, 0.7]]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.9, 0.04), steel); leg.position.set(dx, 0.45, dz); tbl.add(leg); }
  M.group.add(tbl);
  for (const [dx,dz] of [[-.3,-.7],[.3,-.7],[-.3,.7],[.3,.7]]) addContactShadow(M.group,{x:tbl.position.x+dx,z:tbl.position.z+dz,w:.13,d:.13,strength:.32});
  addContactShadow(M.group,{x:.2,z:chairZ,w:.72,d:.95,angle:-.15,strength:.29});
  addExtras(M.group, [['x_micro', 0.46, w / 2 - 0.86, 0.92, z0 - 4.5, -Math.PI / 2 - 0.18], ['x_watch', 0.13, w / 2 - 1.1, 0.92, z0 - 5.66, 0.47, 1, -Math.PI / 2], ['x_screen', 1.7, -w / 2 + 0.5, 0, z0 - 3.4, Math.PI / 2], ['x_basket', 0.32, -w / 2 + 0.7, 0, z0 - 9.5, 0.4, 0.12]]);
  // Disposizione sfalsata, con angoli diversi; la sega resta lontana dal microscopio.
  const toolSpots = [[-0.17, 0.015, 0.48], [0.22, 0.065, -0.62], [0.025, -0.32, 1.30]];
  ['mg_tool1', 'mg_tool3', 'mg_tool4'].forEach((n, i) => load(`assets/models/${n}.glb`).then((o) => { if (!o) return; const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()); o.position.sub(new THREE.Vector3(c.x, b.min.y, c.z)); const g = new THREE.Group(); g.name = 'utensile-tavolo-' + n; g.add(o); const [tx, tz, ry] = toolSpots[i]; g.position.set(tx, 0.92, tz); g.rotation.y = ry; tbl.add(g); if (i === 1) M.tool = g; else { const size=b.getSize(new THREE.Vector3()); addContactShadow(tbl,{x:tx,y:.92,z:tz,w:Math.max(.025,size.x*.8),d:Math.max(.025,size.z*.8),angle:ry,strength:.22}); } }));
  // lampada sospesa sopra la sedia
  const lampPos = [[0, 2.8, chairZ]];
  M.baked=createBakedLighting({root:M.group,bounds:[-w/2,w/2,zFar,z0],height:h,lamps:lampPos,color:0xb8e8c8,strength:.36,occluders:[[.2-.45,0,chairZ-.5,.2+.45,1.25,chairZ+.5],[w/2-1.25,0,z0-5.8,w/2-.55,.9,z0-4.2]]});M.baked.install(room.group);M.baked.install(tunnel.group);lights.registerBaked?.(M.baked);   // una sola lampada, sopra la sedia: gli angoli restano bui
  M.lampReady = load('assets/models/hlamp.glb').then((o) => {
    if (!o) return;
    sealLampDiffuser(o);
    for (const [x, , z] of lampPos) { const c = o.clone(true); c.name = 'lampada-obitorio'; c.position.set(x, h, z); M.group.add(c); }
  });
  addAtmosphere(M.group, { xl: -w / 2, xr: w / 2, z0, z1: zFar, h, seed: 11, lamps: lampPos, shaft: 0xcfe8dc, shaftOpacity: 0.09, stains: 6, puddles: 4, wallInset: 0.3, stainColor: 0x070a06 });
  M.puddles = M.group.children.filter((c) => c.userData.wetPatch);   // la regia della lampada controlla anche le zone umide
  M.cones = M.group.children.filter((c) => c.isMesh && c.geometry.type === 'CylinderGeometry' && c.material.isShaderMaterial);   // i fasci di luce sotto la lampada: spenti finche' non entri dal reparto
  // DUE VIE in fondo: a sinistra il tunnel nella luce rossa (e chi lo occupa), a destra una porta chiusa da cui si sente un respiro.
  const doors = []; M.doors = doors;
  { const cap = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.95), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false })); cap.position.set(2.2, 1.5, zFar + 0.36); M.group.add(cap); }
  // destra: porta di legno chiusa (non vedi niente, senti il respiro)
  load('assets/models/door.glb').then((m) => { if (!m) return; const g = new THREE.Group(); g.position.set(2.2, 0, zFar + 0.42); const c = m.clone(true); c.rotation.y = Math.PI;
    const L = c.getObjectByName('large_castle_door_left'), R = c.getObjectByName('large_castle_door_right'); L?.rotation.set(0, 0, 0); R?.rotation.set(0, 0, 0); g.add(c); M.group.add(g);
    doors.push({ sx: 1, set: (o) => { if (L) L.rotation.y = o; if (R) R.rotation.y = -o; }, open: 0, target: 0 }); });
  // sinistra: nessuna porta. In fondo al tunnel una lampada rossa lo mette in controluce
  const glowRed = redLight(M.group, { x: -w / 2 + .34, y: 2.3, z: zFar - 15.5, dir: -1, size: 2.6 });
  const haze = redHaze(M.group, { x: tx, y: 1.1, z: zFar - 17, w: TUNNEL.w * 1.6, h: 3.2 });   // dietro di lui: la sagoma si staglia anche da lontano
  // oltre, sempre piu' fioche: il tunnel continua e la fine non si vede
  const farRed = [[zFar - 22, -1, .5], [zFar - 29, 1, .3]].map(([z, dir, dim]) => redLight(M.group, { x: dir < 0 ? -w / 2 + .34 : twall - .34, y: 2.3, z, dir, size: 1.8, dim }));
  M.coro = createMorgueCoro({ group: M.group, player, audio, lights, x: tx, zMouth: zFar, width: TUNNEL.w - .5, wall: twall });   // tra le piastrelle restano 1,8 m
  // impronte di piedi nudi, rosso scuro e bagnate: dalla sedia alla porta in fondo; compaiono solo dopo lo sfarfallio
  const tl = new THREE.TextureLoader(), fL = tl.load('assets/tex/foot_l.png'), fR = tl.load('assets/tex/foot_r.png'); fL.colorSpace = fR.colorSpace = THREE.SRGBColorSpace; const prints = new THREE.Group(); prints.visible = false; M.group.add(prints);
  for (let i = 0, zz = chairZ - 1.2; zz > zFar + 1.6; i++, zz -= 0.62) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.27), new THREE.MeshLambertMaterial({ map: i % 2 ? fR : fL, color: new THREE.Color(0.055, 0.006, 0.004), transparent: true, opacity: 0.8 - Math.min(0.4, i * 0.03), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.rotation.set(-Math.PI / 2, 0, Math.sin(i * 1.7) * 0.18); m.position.set(0.2 + Math.sin(i * 0.5) * 0.35 + (i % 2 ? 0.1 : -0.1), 0.012, zz); prints.add(m);
  }
  // la sedia, quando non la guardi, si gira un po' verso di te (come la sedia a rotelle della torre): al massimo 3 volte
  const chairMove = unseenMover({ camera, getObj: () => M.chair, max: 3, gap: 7, move: (n) => { M.chair.rotation.y += 0.3; audio.squeak?.(0.5, M.chair.position.clone()); } });
  M.entry = entryDoor(M.group, z0);   // la porta si è chiusa alle tue spalle (dal reparto invece la soglia e' aperta: vedi enter)
  const back = new THREE.Mesh(new THREE.PlaneGeometry(2.1, h), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false })); back.position.set(0, h / 2, z0 + 0.06); back.rotation.y = Math.PI; M.group.add(back); M.back = back;
  const shade = hall.silhouette(5); shade.visible = false; M.group.add(shade);

  M.enter = (seamless = false) => {
    seepLook?.reset();
    M.seep?.reset();
    M.trig = chairZ + 3.5 + Math.random() * 2; M.variant = flags.turned ? 'near' : (Math.random() < 0.5 ? 'far' : 'breath');   // l'evento cambia a ogni partita e in base a cosa hai scelto
    M.group.position.z = 0; M.group.visible = true; M.state = 'walk'; M.t = 0; M.leaving = false; prints.visible = false; M.fall = null; M.dropped = false; M.near = null; M.br = 0; doors.forEach((d) => { d.open = 0; d.target = 0; d.set(0); });
    M.cones.forEach((c) => (c.visible = true)); M.puddles.forEach((c) => (c.visible = true));
    if (M.back) M.back.visible = !seamless; if (M.entry) M.entry.visible = !seamless;   // dal reparto la soglia e' aperta: niente tappo nero
    if (!seamless) { player.box = M.bounds; player.pos.set(0, 1.62, z0 - 1.4); player.yaw = 0; player.pitch = 0; player.frozen = false; }   // arrivando dal reparto non si sposta il giocatore
    lights.setLamps(lampPos, 1.9, 0xb8e8c8); { const red = lights.addLamp(tx, 2.4, zFar - 14.5, 0xff2414); red.base = 1.2; } M.coro.enter(); lights.grade({ fog: 0x030a06, hemi: [0x2a5a40, 0x08100a, 0.42], density: 0.042, over: seamless ? 1.3 : 0 }); audio.duck(1, 1.5); instab.set(0.1, 6);
  };
  M.leave = () => { M.coro.leave(); M.seep?.reset(); M.group.visible = false; if (actBtn) actBtn.classList.add('hidden'); };
  M.open = () => { if (!M.near) return; const d = M.near; d.target = 1.5; M.near = null; audio.squeak?.(0.9, new THREE.Vector3(d.sx * 2.2, 1, zFar + 1)); if (actBtn) actBtn.classList.add('hidden'); };
  M.update = (dt) => {
    if (!M.group.visible) return; const P = player.pos; M.t += dt;
    { const dx = P.x - 0.2, dz = P.z - chairZ, d = Math.hypot(dx, dz), R = 1.15; if (d < R) { P.x = 0.2 + dx / Math.max(d, 0.01) * R; P.z = chairZ + dz / Math.max(d, 0.01) * R; }   // la sedia è un ostacolo
      const tx = w / 2 - 0.9; if (Math.abs(P.x - tx) < 0.75 && Math.abs(P.z - (z0 - 5)) < 1.1) P.x = tx - 0.75; }   // il tavolo anche
    // lo strumento cade dal tavolo quando gli dai le spalle
    if (M.tool && !M.dropped) { const tp = M.tool.getWorldPosition(new THREE.Vector3()), dx = tp.x - P.x, dz = tp.z - P.z, dd = Math.hypot(dx, dz), f = player.forward;
      if (dd < 3 && dd > 1.2 && (f.x * dx + f.z * dz) / dd < -0.25) { M.dropped = true; M.group.attach(M.tool); M.fall = { vy: 0.4, vx: (Math.random() - 0.5) * 0.4, spin: 6 + Math.random() * 4 }; } }
    if (M.fall && M.tool) { const F = M.fall, o = M.tool; F.vy -= 9.8 * dt; o.position.y += F.vy * dt; o.position.x -= 0.25 * dt; o.rotation.x += F.spin * dt * (o.position.y > 0.03 ? 1 : 0); if (o.position.y <= 0.02) { o.position.y = 0.02; M.fall = null; o.rotation.x = 0; audio.tinkle?.(); } }
    if (M.state === 'walk' && P.z < M.trig && !M.seep?.active) {
      M.state = 'beat'; M.bt = 0; lights.lamp(0, 'flicker', 1.1); audio.lightOn?.(); instab.push(0.6, 5);
      if (M.variant === 'breath') audio.breath?.(); else audio.whisper?.(1.6, 0.1);
      if (M.variant === 'near') shade.position.set(-1.5, 0, chairZ - 3.2); else shade.position.set(0.4, 0, zFar + 2.2);   // se ti sei girato nella sala della folla, ti sta vicino; altrimenti in fondo o solo il respiro
      shade.rotation.y = 0; shade.visible = false;   // niente sagoma d'ombra in obitorio (stanza troppo piccola e illuminata): resta solo il suono
    }
    if (M.state === 'beat') { M.bt += dt; shade.visible = false; if (M.bt > 0.5) prints.visible = true;   // nel buio tra un guizzo e l'altro ci sono le impronte
      if (M.bt > 1.3) { M.state = 'after'; shade.visible = false; } }
    // Looking at the inscription must work before the random chair threshold
    // too. The narrative track pauses/resumes a current line during the seep.
    const seepAllowed=(M.state==='walk'||M.state==='after')&&!M.leaving&&story?.current()==='morgue'&&!story?.busy();
    M.seep?.update(dt, P, player.forward, seepAllowed&&(!seepLook||M.seep?.state!=='idle'||seepLook.test(dt,true)));
    chairMove(dt, M.state === 'after'&&!M.seep?.active);
    glowRed.update(dt); farRed.forEach((r) => r.update(dt)); haze.material.opacity = .5 * glowRed.level; M.coro.update(dt);
    // le due porte si aprono con APRI (anche tutte e due): puoi guardare dentro; scegli attraversandone una
    { const fw = M.fw ??= new THREE.Vector3(); fw.set(player.forward.x, 0, player.forward.z).normalize(); let best = null, bd = 9;
      for (const d of doors) { if (d.target > 0) continue; const dx = d.sx * 2.2 - P.x, dz = zFar + 0.45 - P.z, dd = Math.hypot(dx, dz); if (dd < 2.7 && (fw.x * dx + fw.z * dz) / dd > 0.6 && dd < bd) { best = d; bd = dd; } }
      if (best !== M.near) { M.near = best; if (actBtn) { actBtn.textContent = 'APRI'; actBtn.classList.toggle('hidden', !best); } } }
    for (const d of doors) if (d.open < d.target) { d.open = Math.min(d.target, d.open + dt * 1.1); d.set(d.open); }
    // muri del fondo: la bocca del tunnel e' aperta, dentro si resta fra le sue pareti, a destra si passa solo da una porta aperta
    if (!M.leaving && P.x > twall - .55) {
      if (P.z < zFar + .3 && P.x < twall + .2) P.x = twall - .55;
      else { const gap = doors.some((d) => d.open > 1.3 && Math.abs(P.x - d.sx * 2.2) < 0.85);
        if (!gap) P.z = Math.max(P.z, zFar + .5 + 1.8 * THREE.MathUtils.smoothstep(P.x, -.5, 1.0)); }
    }
    if (!M.coro.mostro) P.z = Math.max(P.z, zFar + .5);   // finche' non c'e' lui, il tunnel non si percorre
    if (!M.leaving) for (const d of doors) if (d.open > 1.3 && P.z < zFar + 1.9 && Math.abs(P.x - d.sx * 2.2) < 0.85) { M.leaving = true; flags.door = M.coro.pushed ? 'red' : 'breath' /* chi ci ha provato porta con se' la luce rossa */; setTimeout(() => story.goto('warehouse'), 500); }
    // il respiro dietro la porta di destra, quando ti avvicini
    if (!M.leaving && M.state === 'after' && Math.hypot(P.x - 2.2, P.z - (zFar + 0.4)) < 5.5) { M.br = (M.br ?? 0) - dt; if (M.br <= 0) { M.br = (doors[0]?.sx === 1 ? doors[0] : doors[1])?.open > 0.5 ? 3 + Math.random() * 1.5 : 5 + Math.random() * 2; audio.breath?.(); } }
  };
  return M;
}
