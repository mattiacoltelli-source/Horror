// SALA DELLA FOLLA — IL PAC-MAN (solo versione Alice, ?per=alice). Ripresa cinematografica, senza disegnare.
// Quando le figure di fumo sono arrivate tutte, il tempo della sala si ferma (hall-portal.js: A.holding) e parte la sequenza:
//  1) form    : di fianco al giocatore si addensa un Pac-Man di roccia carbonizzata (di profilo, la bocca verso la folla); la camera si gira a guardarlo
//  2) enter   : il giocatore "si trasforma": la camera entra nel Pac-Man (lampo rosso al passaggio), il corpo si gonfia attorno a lei
//  3) open    : dall'interno la bocca si apre piano: le mascelle coi denti ai bordi dello schermo, la sala nel mezzo
//  4) feed    : le figure vengono risucchiate dalla bocca, scie di fumo che si avvitano verso di te
//  5) swallow : le mascelle si chiudono di colpo, buio
//  6) exit    : la camera torna dov'era, il Pac-Man si dissolve. Il tempo della sala riparte.
// La camera e' guidata da player.motionOwner (come la cinematica della cappella). Nessuna luce in piu' nella scena.
import * as THREE from 'three';
import { createPacmanDemon } from '../world/pacman-demon.js';
import { createPacmanSmoke } from './pacman-smoke.js';

const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ss = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const sss = (x) => { x = clamp(x, 0, 1); return x * x * x * (x * (6 * x - 15) + 10); };   // partenza e arrivo dolcissimi
export const PACMAN_TIMING = { beat: .8, form: 3.8, enter: 2.8, open: 2.4, swallow: 1.4, exit: 2.2 };
const MOUTH = { closed: .045, wide: .5 };
const R_FORM = .7, R_IN = 2.0, DIST_FORM = 3.2;

export function createHallPacman({ group, camera, player, controls, audio, say, lowQuality = false, timing = {} }) {
  const T = { ...PACMAN_TIMING, ...timing };
  const G = { state: 'idle', t: 0, stats: { fed: 0 }, T };
  const demon = createPacmanDemon({ lowQuality }); group.add(demon.group); G.demon = demon;
  const smoke = createPacmanSmoke({ lowQuality }); group.add(smoke.points); G.smoke = smoke;
  let A = null, snd = null, fx = null, owner = null, saved = null, feedDur = 0;
  const UP = new THREE.Vector3(0, 1, 0), E0 = new THREE.Vector3(), Q0 = new THREE.Quaternion(), FH = new THREE.Vector3(), RT = new THREE.Vector3();
  const XA0 = new THREE.Vector3(), PF = new THREE.Vector3(), EIN = new THREE.Vector3(), M = new THREE.Vector3(), FR = new THREE.Vector3(), D0 = new THREE.Vector3();
  const xA = new THREE.Vector3(), yA = new THREE.Vector3(), zA = new THREE.Vector3(), mb = new THREE.Matrix4(), qD = new THREE.Quaternion(), qEx = new THREE.Quaternion(), qRoll = new THREE.Quaternion();
  const camPos = new THREE.Vector3(), camQ = new THREE.Quaternion(), look = new THREE.Vector3(), tmp = new THREE.Vector3(), eye = new THREE.Vector3(), srcs = [];
  let camFov = 68, shake = 0, roll = 0, inside = false;

  // ---- effetti a schermo: vignetta rossa e nero (un solo div, nessuna immagine)
  function makeFx() {
    if (fx) return fx;
    const root = document.createElement('div'); root.id = 'pacman-fx'; root.setAttribute('aria-hidden', 'true'); root.style.cssText = 'position:fixed;inset:0;z-index:2;pointer-events:none;opacity:0';
    const vig = document.createElement('div'), flash = document.createElement('div'), black = document.createElement('div');
    vig.style.cssText = 'position:absolute;inset:0;opacity:0;background:radial-gradient(ellipse at 50% 50%,rgba(40,0,0,0) 34%,rgba(60,0,4,.5) 68%,rgba(8,0,0,.92) 100%)';
    flash.style.cssText = 'position:absolute;inset:0;opacity:0;background:radial-gradient(circle at 50% 50%,#ff6a3a 0%,#b3140c 48%,#2a0204 100%)';
    black.style.cssText = 'position:absolute;inset:0;opacity:0;background:#000';
    root.append(vig, flash, black); document.body.appendChild(root); fx = { root, vig, flash, black }; return fx;
  }
  const setFx = (v, f, b) => { const x = makeFx(); x.root.style.opacity = (v > .002 || f > .002 || b > .002) ? 1 : 0; x.vig.style.opacity = v.toFixed(3); x.flash.style.opacity = f.toFixed(3); x.black.style.opacity = b.toFixed(3); };

  // ---- regia della camera: la posa si calcola in update(), la applica il proprietario del movimento
  function applyPose() {
    camera.position.copy(camPos); camera.quaternion.copy(camQ); if (roll) camera.quaternion.multiply(qRoll.setFromAxisAngle(new THREE.Vector3(0, 0, -1), roll));
    if (shake > .001) { camera.position.x += (Math.random() - .5) * .03 * shake; camera.position.y += (Math.random() - .5) * .03 * shake; }
    player.forward?.set(0, 0, -1).applyQuaternion(camera.quaternion);
    if (Math.abs(camera.fov - camFov) > .01) { camera.fov = camFov; camera.updateProjectionMatrix(); }
  }
  const aim = (from, to, out) => { mb.lookAt(from, to, UP); return out.setFromRotationMatrix(mb); };
  const setBasis = () => { zA.crossVectors(xA, UP).normalize(); yA.crossVectors(zA, xA).normalize(); mb.makeBasis(xA, yA, zA); demon.group.quaternion.setFromRotationMatrix(mb); };

  G.onHold = (portalApi) => {
    A = portalApi; G.state = 'form'; G.t = 0; G.stats = { fed: 0 }; inside = false; shake = 0; roll = 0;
    E0.copy(camera.position); Q0.copy(camera.quaternion); camera.getWorldDirection(FH); FH.y = 0; if (FH.lengthSq() < 1e-6) FH.set(0, 0, -1); FH.normalize(); RT.crossVectors(FH, UP).normalize();
    // di fianco a destra e un po' avanti; se a destra c'e' la parete (sala stretta) si usa la sinistra
    PF.copy(E0).addScaledVector(RT, DIST_FORM * .72).addScaledVector(FH, DIST_FORM * .72); PF.y = E0.y + .1;
    EIN.copy(E0).addScaledVector(FH, .5);   // la camera sta sul vertice della bocca: le due mascelle si vedono di taglio, ai bordi dello schermo, coi denti verso il centro
    XA0.copy(FH).multiplyScalar(Math.cos(.62)).addScaledVector(RT, -Math.sin(.62)).normalize();
    M.copy(EIN).addScaledVector(FH, .55); M.y = EIN.y - .05; FR.copy(EIN).addScaledVector(FH, 6); FR.y = EIN.y + .3;
    D0.copy(PF).sub(E0).normalize();
    xA.copy(XA0); setBasis(); demon.group.position.copy(PF); demon.group.scale.setScalar(.01); demon.group.visible = true; demon.setFade(0); demon.setMouth(MOUTH.closed); demon.uniforms.uInside.value = 0;
    saved = { frozen: player.frozen, yaw: player.yaw, pitch: player.pitch, fov: camera.fov, near: camera.near, lookOnly: controls?.lookOnly ?? false, owner: player.motionOwner ?? null };
    player.frozen = true; player.speedNow = 0; controls?.reset?.(); if (controls) controls.lookOnly = true;
    camPos.copy(E0); camQ.copy(Q0); camFov = camera.fov;
    owner = { updatePlayer() { if (G.state !== 'idle' && G.state !== 'done') applyPose(); } }; player.motionOwner = owner;
    snd = audio?.pacman?.([PF.x, PF.y, PF.z]) || null; audio?.swell?.(3.6, .5); makeFx(); setFx(0, 0, 0);
  };

  G.update = (dt, cameraRef, portalApi) => {
    if (G.state === 'idle' || G.state === 'done') return;
    A = portalApi; G.t += dt; demon.update(dt); const t = G.t; shake = Math.max(0, shake - dt * 1.4);
    if (G.state === 'form') {
      const u = clamp((t - T.beat) / (T.form - T.beat), 0, 1), e = sss(u);
      demon.setFade(clamp(u * 1.5, 0, 1)); demon.group.scale.setScalar(R_FORM * lerp(.3, 1, e) * (1 + .04 * Math.sin(Math.PI * clamp(u * 1.2, 0, 1))));
      demon.group.position.copy(PF); demon.group.position.y += .06 * Math.sin(t * 1.3); demon.setMouth(MOUTH.closed + .012 * Math.sin(t * 2.3) + .1 * ss((u - .6) / .4)); demon.uniforms.uPulse.value = .5 + .5 * Math.sin(t * 3.1);
      // la camera si gira piano verso il punto in cui si forma
      look.copy(E0).addScaledVector(tmp.copy(FH).lerp(D0, ss(t / 1.8) * .92).normalize(), 10);
      camPos.copy(E0); aim(camPos, look, camQ); camFov = 68; setFx(.35 * ss(t / 2), 0, 0);
      snd?.drive(.03, 0, .2 + .6 * ss(u));
      if (t >= T.form) { G.state = 'enter'; G.t = 0; audio?.heartbeat?.(.9); shake = .6; }
    } else if (G.state === 'enter') {
      const u = clamp(t / T.enter, 0, 1), e = sss(u), c = ss(clamp(u * 1.25, 0, 1));
      camPos.lerpVectors(E0, EIN, ss(u)); demon.group.position.lerpVectors(PF, camPos, e); demon.group.scale.setScalar(lerp(R_FORM, R_IN, e)); demon.setFade(1); xA.lerpVectors(XA0, FH, e).normalize(); setBasis();
      look.copy(camPos).addScaledVector(tmp.copy(D0).lerp(FH, c).normalize(), 10); aim(camPos, look, camQ);
      camFov = 68 + 9 * Math.sin(Math.PI * clamp(u * 1.1, 0, 1)); roll = .07 * Math.sin(u * 8) * (1 - u);
      // lampo rosso mentre la camera attraversa il guscio, poi si e' dentro
      const peak = Math.sin(Math.PI * clamp((u - .38) / .34, 0, 1)); setFx(.35 + .35 * ss(u), .95 * Math.pow(peak, 1.4), 0);
      if (!inside && u > .55) { inside = true; demon.uniforms.uInside.value = 1; }
      demon.uniforms.uSuck.value = .1 * ss(u); demon.uniforms.uPulse.value = .5 + .5 * Math.sin(t * 6); shake = Math.max(shake, .35 * peak);
      snd?.drive(.05, 0, .7 + .3 * u);
      if (t >= T.enter) { G.state = 'open'; G.t = 0; roll = 0; }
    } else if (G.state === 'open') {
      const u = clamp(t / T.open, 0, 1);
      demon.group.position.copy(camPos); demon.group.scale.setScalar(R_IN); demon.setMouth(lerp(MOUTH.closed, MOUTH.wide, sss(u)));
      look.copy(camPos).addScaledVector(FH, 10); aim(camPos, look, camQ); camFov = lerp(68, 72, ss(u)); setFx(.7, 0, 0);
      demon.uniforms.uSuck.value = .2 + .3 * ss(u); demon.uniforms.uPulse.value = .5 + .5 * Math.sin(t * 3.4); snd?.drive(sss(u), .1 * u, 1);
      if (t >= T.open) {
        tmp.copy(camera.position); const r = A.absorb({ mouth: [M.x, M.y, M.z], front: [FR.x, FR.y, FR.z], seconds: 4.8 }); feedDur = r.duration; G.stats.fed = r.count; G.state = 'feed'; G.t = 0;
        shake = .8; audio?.heartbeat?.(1);
      }
    } else if (G.state === 'feed') {
      const u = clamp(t / Math.max(.5, feedDur), 0, 1), chew = .5 + .5 * Math.sin(t * 2.2), s = demon.uniforms.uSuck;
      demon.setMouth(MOUTH.wide * (.92 + .08 * chew) + .02 * Math.sin(t * .9)); s.value = lerp(.5, 1, ss(u * 2.4)) * (1 - ss((u - .86) / .14) * .8);
      demon.uniforms.uPulse.value = .5 + .5 * Math.sin(t * 5.3); 
      camPos.copy(EIN).addScaledVector(FH, .12 + .4 * ss(u)); demon.group.position.copy(camPos); look.copy(camPos).addScaledVector(FH, 10); aim(camPos, look, camQ);
      camFov = 72 + 5 * s.value * (.6 + .4 * Math.sin(t * 7)); shake = Math.max(shake, .25 * s.value); setFx(.7 + .2 * s.value, 0, 0);
      srcs.length = 0; for (const c of A.debug.C) if (!c.dead && c.vis > .02) srcs.push(c.pos);
      smoke.spawn(dt, (lowQuality ? 70 : 140) * s.value * (1 - ss((u - .8) / .2)), srcs, [camPos.x + FH.x * .55, camPos.y - .05, camPos.z + FH.z * .55], [FR.x, FR.y, FR.z]);
      snd?.drive(1, s.value, 1);
      if (t >= feedDur + .3) { G.state = 'swallow'; G.t = 0; G.mouth0 = demon.mouth; G.closed = false; }
    } else if (G.state === 'swallow') {
      const u = clamp(t / T.swallow, 0, 1);
      demon.setMouth(lerp(G.mouth0, MOUTH.closed, sss(u))); demon.uniforms.uSuck.value = 1 - ss(u * 1.5); camPos.copy(EIN).addScaledVector(FH, .52 + .1 * ss(u)); demon.group.position.copy(camPos); look.copy(camPos).addScaledVector(FH, 10); aim(camPos, look, camQ);
      camFov = lerp(72, 66, ss(u)); setFx(.9, 0, ss((u - .8) / .2)); snd?.drive(1 - u, 0, 1 - .4 * u);
      if (!G.closed && u >= .8) { G.closed = true; snd?.close?.(); shake = 1; }
      if (t >= T.swallow) { G.state = 'exit'; G.t = 0; qEx.copy(camQ); }
    } else if (G.state === 'exit') {
      const u = clamp(t / T.exit, 0, 1), e = ss(u);
      camPos.lerpVectors(tmp.copy(EIN).addScaledVector(FH, .62), E0, e); camQ.copy(qEx).slerp(Q0, e); camFov = lerp(66, saved.fov, e);
      demon.setFade(1 - ss(clamp(u * 1.4, 0, 1))); demon.setMouth(MOUTH.closed); setFx(.9 * (1 - e), 0, 1 - ss(u * 1.6)); snd?.drive(0, 0, 1 - u);
      if (t >= T.exit) G.finish();
    }
    smoke.update(dt, camera);
  };

  G.finish = () => {
    demon.group.visible = false; demon.setFade(0); demon.uniforms.uInside.value = 0; smoke.clear(); snd?.stop?.(1.4); snd = null; setFx(0, 0, 0); roll = 0;
    if (saved) { camera.fov = saved.fov; camera.near = saved.near; camera.updateProjectionMatrix(); player.yaw = saved.yaw; player.pitch = saved.pitch; if (controls) controls.lookOnly = saved.lookOnly; controls?.reset?.(); player.frozen = saved.frozen; if (player.motionOwner === owner) player.motionOwner = saved.owner; }
    G.state = 'done'; A?.endHold?.();
  };
  G.reset = () => { demon.group.visible = false; demon.setFade(0); demon.uniforms.uInside.value = 0; smoke.clear(); G.state = 'idle'; G.t = 0; G.closed = false; if (fx) setFx(0, 0, 0); };
  G.release = () => {
    if (G.state !== 'idle' && G.state !== 'done' && saved) { snd?.stop?.(.6); snd = null; camera.fov = saved.fov; camera.updateProjectionMatrix(); player.yaw = saved.yaw; player.pitch = saved.pitch; if (controls) controls.lookOnly = saved.lookOnly; controls?.reset?.(); player.frozen = saved.frozen; if (player.motionOwner === owner) player.motionOwner = saved.owner; }
    demon.group.visible = false; smoke.clear(); if (fx) setFx(0, 0, 0); G.state = G.state === 'done' ? 'done' : 'idle';
  };
  G.prepare = async (renderer, camera_, scene) => {
    const was = demon.group.visible; demon.group.visible = true; demon.setFade(1); demon.group.scale.setScalar(.01); demon.group.position.set(0, -50, 0); smoke.points.visible = true;
    try { await demon.ready; if (demon.texture.image) renderer.initTexture?.(demon.texture); await (renderer.compileAsync ? renderer.compileAsync(group, camera_, scene) : renderer.compile(group, camera_, scene)); } finally { demon.group.visible = was; demon.setFade(0); smoke.points.visible = false; }
  };
  G.dispose = () => { G.release(); demon.dispose(); smoke.dispose(); group.remove(demon.group); group.remove(smoke.points); fx?.root.remove(); fx = null; };
  return G;
}
