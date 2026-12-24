// SALA DELLA FOLLA — IL PAC-MAN (tutte le versioni col portale; ?pacman=0 lo spegne). Prima si disegna il Pac-Man (sigillo di luce), poi ripresa cinematografica.
// Quando le figure di fumo sono arrivate tutte, il tempo della sala si ferma (hall-portal.js: A.holding) e parte la sequenza (senza entrare nel mostro):
//  0) draw    : appena le figure sono arrivate compare subito il tracciato di luce di un Pac-Man (cerchio con uno spicchio in meno): va disegnato col dito (pacman-sigil.js), con onde d'acqua di luce
//  1) form    : (a disegno compiuto) di fianco al giocatore (a destra, un po' avanti) si addensa un Pac-Man di roccia carbonizzata, di profilo, la bocca rivolta verso la sala; la camera si gira a guardarlo
//  2) open    : la bocca si apre molto piano, il corpo pulsa, la camera si avvicina appena
//  3) feed    : le figure si sciolgono in fumo e vengono risucchiate dentro la bocca: scie che si avvitano a imbuto, la gola si accende, il corpo vibra
//  4) swallow : la bocca si chiude di scatto (colpo di camera), poi un ghigno
//  5) vanish  : il Pac-Man si dissolve, la camera torna dov'era. Il tempo della sala riparte.
// La camera e' guidata da player.motionOwner (come la cinematica della cappella). Nessuna luce in piu' nella scena.
import * as THREE from 'three';
import { firstDrawAll } from '../render/first-draw.js';
import { yieldPreparation } from '../render/scene.js';
import { createPacmanDemon } from '../world/pacman-demon.js';
import { createPacmanSmoke } from './pacman-smoke.js';
import { createPacmanAura } from '../world/pacman-aura.js';
import { createPacmanSigil } from './pacman-sigil.js';
import { createSmokePuffs } from '../world/smoke-puffs.js';
import { PORTAL } from './hall-portal.js';

const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ss = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const sss = (x) => { x = clamp(x, 0, 1); return x * x * x * (x * (6 * x - 15) + 10); };   // partenza e arrivo dolcissimi
export const PACMAN_TIMING = { beat: .8, form: 3.8, open: 3.8, swallow: 1.3, grin: 1.2, vanish: 2.8 };
// valori regolabili (laboratorio: labs/pacman/): posizione a destra/avanti/altezza rispetto a chi guarda, raggio, rotazione della bocca, sguardo verso di lui, campo visivo (largo: il mostro vicino e di lato sta nell'inquadratura), imbuto, trasparenza fumi, vortice, alone, occhio, durata del risucchio
export const PACMAN_TUNE = { side: 4, fwd: 9, up: .9, r: 1.16, mouthYaw: .65, look: .16, fov: 100, funnel: .6, smokeAlpha: .55, vortex: 1.2, aura: .96, eye: .7, feed: 8.4, wispRate: 1.45, wispTurns: 1.5, wispSize: 1.65, vTurns: 2.15, vSize: 1, vLen: 1.7, vSpeed: 1, crackGlow: .4, crackHue: .04, crackAmt: 1, burnGlow: .6, vDur: 3.4, vSpots: 1, fil: 1, filLen: 1.4, filThin: 1, filDark: .35, haze: .3 };
// PENOMBRA (versione Alice; ?ombra=0 la spegne. Laboratorio: ?ombra=1): in alto, lontano dietro la folla, quasi nero controluce, bocca in giu' che li risucchia verso l'alto; entra ed esce lentamente nel fumo.
export const PACMAN_SHADOW = { ombra: 1, side: 0, fwd: 18, up: 3.15, r: 1.1, mouthYaw: 1.65, mouthPitch: .55, look: 0, lookUp: 1.15, fov: 58, halo: 1, eye: .45, crackGlow: .05, burnGlow: .5, smokeAlpha: .45, aura: .7, vDur: 6 };
const SHADOW_FORM = 6;
const MOUTH = { closed: .045, wide: .84 };

export function createHallPacman({ group, camera, player, controls, audio, say, lowQuality = false, timing = {} }) {
  const T = { ...PACMAN_TIMING, ...timing }, Tn = { ...PACMAN_TUNE };
  const RM = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;   // riduci movimento: niente sfarfallio, niente scosse, camera ferma
  const G = { state: 'idle', t: 0, stats: { fed: 0 }, T, tune: Tn };
  const demon = createPacmanDemon({ lowQuality }); group.add(demon.group); G.demon = demon;
  const smoke = createPacmanSmoke({ lowQuality }); group.add(smoke.points); G.smoke = smoke;
  const aura = createPacmanAura({ lowQuality }); group.add(aura.points); G.aura = aura;
  const sigil = createPacmanSigil({ audio }); G.sigil = sigil;
  let puffs = null, A = null, snd = null, fx = null, owner = null, saved = null, feedDur = 0;
  const UP = new THREE.Vector3(0, 1, 0), E0 = new THREE.Vector3(), Q0 = new THREE.Quaternion(), FH = new THREE.Vector3(), RT = new THREE.Vector3();
  const PF = new THREE.Vector3(), XA = new THREE.Vector3(), M = new THREE.Vector3(), FR = new THREE.Vector3();
  const xA = new THREE.Vector3(), yA = new THREE.Vector3(), zA = new THREE.Vector3(), mb = new THREE.Matrix4(), qEx = new THREE.Quaternion(), qRoll = new THREE.Quaternion();
  const LK = new THREE.Vector3(), QL = new THREE.Quaternion(), camPos = new THREE.Vector3(), camQ = new THREE.Quaternion(), look = new THREE.Vector3(), tmp = new THREE.Vector3(), srcs = [], wts = [], ROLL = new THREE.Vector3(0, 0, -1);
  let camFov = 68, shake = 0, roll = 0;

  // ---- vignetta scura (un solo div, nessuna immagine)
  function makeFx() {
    if (fx) return fx;
    const root = document.createElement('div'); root.id = 'pacman-fx'; root.setAttribute('aria-hidden', 'true'); root.style.cssText = 'position:fixed;inset:0;z-index:2;pointer-events:none;opacity:0;background:radial-gradient(ellipse at 50% 50%,rgba(0,0,0,0) 40%,rgba(14,0,2,.5) 72%,rgba(4,0,0,.88) 100%)';
    document.body.appendChild(root); fx = { root }; return fx;
  }
  const setFx = (v) => { makeFx().root.style.opacity = v.toFixed(3); };

  // ---- regia della camera: la posa si calcola in update(), la applica il proprietario del movimento
  function applyPose() {
    camera.position.copy(camPos); camera.quaternion.copy(camQ); if (roll) camera.quaternion.multiply(qRoll.setFromAxisAngle(ROLL, roll));
    if (shake > .001 && !RM) { camera.position.x += (Math.random() - .5) * .04 * shake; camera.position.y += (Math.random() - .5) * .04 * shake; }
    player.forward?.set(0, 0, -1).applyQuaternion(camera.quaternion);
    if (Math.abs(camera.fov - camFov) > .01) { camera.fov = camFov; camera.updateProjectionMatrix(); }
  }
  const aim = (from, to, out) => { mb.lookAt(from, to, UP); return out.setFromRotationMatrix(mb); };
  const setBasis = () => { zA.crossVectors(xA, UP).normalize(); yA.crossVectors(zA, xA).normalize(); mb.makeBasis(xA, yA, zA); demon.group.quaternion.setFromRotationMatrix(mb); };

  const applyLook = () => { smoke.alphaMul = Tn.smokeAlpha; smoke.turns = Tn.wispTurns; smoke.sizeMul = Tn.wispSize; Object.assign(aura.look, { alpha: Tn.aura, vortex: Tn.vortex, turns: Tn.vTurns, size: Tn.vSize, len: Tn.vLen, speed: Tn.vSpeed }); demon.uniforms.uEye.value = Tn.eye; demon.setCracks({ glow: Tn.crackGlow, hue: Tn.crackHue, amt: Tn.crackAmt, burn: Tn.burnGlow }); demon.uniforms.uSpotK.value = Tn.vSpots; Object.assign(aura.look, { haze: Tn.haze, fil: Tn.fil, filLen: Tn.filLen, filThin: Tn.filThin, filDark: Tn.filDark }); T.vanish = Tn.vDur;
    const o = !!Tn.ombra, tint = (part, k) => demon.setTint(part, k, k, k);
    tint('body', o ? .16 : 1); tint('flesh', o ? .4 : 1); tint('tooth', o ? .22 : 1); tint('eye', o ? .8 : 1); demon.uniforms.uRim.value = o ? 1 : 0; if (o) demon.setCorner(0); else if (halo) demon.setCorner(1);   // controluce: niente buco all'angolo della bocca, ci si vedrebbe attraverso T.form = o ? SHADOW_FORM : (timing.form ?? PACMAN_TIMING.form);
    if (o && !halo) makeHalo();
    if (o && !puffs) puffs = createSmokePuffs({ parent: group, count: lowQuality ? 30 : 46, reduced: RM }); };
  // bagliore freddo e debole alle spalle: la sagoma si staglia anche dove il portale non arriva
  let halo = null;
  const makeHalo = () => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'), rg = g.createRadialGradient(64, 64, 6, 64, 64, 64);
    rg.addColorStop(0, 'rgba(255,255,255,.9)'); rg.addColorStop(.4, 'rgba(255,255,255,.5)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), color: new THREE.Color(.075, .06, .11), transparent: true, opacity: 0, depthWrite: false, fog: false })); halo.name = 'bagliore'; halo.visible = false; group.add(halo);
  };
  const updateHalo = () => {
    if (!halo) return;
    const U = demon.uniforms;
    const on = Tn.ombra && demon.group.visible ? Tn.halo * U.uReveal.value * U.uFade.value * (1 - U.uDissolve.value) : 0;
    halo.visible = on > .001; if (!halo.visible) return;
    halo.material.opacity = Math.min(1, on); halo.scale.set(Tn.r * 6, Tn.r * 2.6, 1); halo.position.copy(PF).sub(camera.position).normalize().multiplyScalar(Tn.r * 1.2).add(PF); halo.position.y -= Tn.r * .5;   // schiacciato: non deve toccare il soffitto
  };
  // volute nate dentro il disco del corpo, rivolte a chi guarda
  const puffAt = new THREE.Vector3(), toEye = new THREE.Vector3(), sideV = new THREE.Vector3(), upV = new THREE.Vector3();
  const burst = (spread, opacity) => {
    toEye.copy(camera.position).sub(PF).normalize(); sideV.crossVectors(UP, toEye).normalize(); upV.crossVectors(toEye, sideV);
    puffs?.burst((i, rnd) => { const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * .72 * Tn.r; return puffAt.copy(PF).addScaledVector(sideV, Math.cos(a) * d).addScaledVector(upV, Math.sin(a) * d).addScaledVector(toEye, Tn.r * 1.05); }, Tn.r * 1.1, spread, opacity);
  };
  // posizione del mostro e della camera rispetto a chi guarda (ricalcolabile dal laboratorio mentre la scena gira)
  function layout() {
    // alla destra del giocatore e un po' avanti (l'inquadratura resta dritta sulla sala: a destra il mostro, di profilo, al centro le figure e il portale); la bocca guarda a sinistra, verso la sala
    PF.copy(E0).addScaledVector(RT, Tn.side).addScaledVector(FH, Tn.fwd); PF.y = E0.y + Tn.up;
    if (Tn.ombra) PF.z = Math.max(PF.z, PORTAL.z + 5);   // mai contro (o oltre) il portale, anche se chi guarda e' avanzato
    XA.copy(RT).multiplyScalar(-Math.sin(Tn.mouthYaw)).addScaledVector(FH, Math.cos(Tn.mouthYaw)).normalize();
    if (Tn.mouthPitch) XA.multiplyScalar(Math.cos(Tn.mouthPitch)).addScaledVector(UP, -Math.sin(Tn.mouthPitch));
    M.copy(PF).addScaledVector(XA, -Tn.r * .25);   // oltre il vertice della bocca: le scie spariscono dietro il corpo, dentro di lui
    LK.copy(E0).addScaledVector(tmp.copy(FH).addScaledVector(RT, Tn.look).normalize(), 10); LK.y = E0.y + (Tn.lookUp ?? .3); aim(E0, LK, QL);
    FR.copy(PF).addScaledVector(XA, Tn.r * 2.6); if (!Tn.mouthPitch) FR.y = PF.y + .1;
    xA.copy(XA); setBasis(); smoke.setFunnel([XA.x, XA.y, XA.z], Tn.r * Tn.funnel); applyLook();
  }
  G.retune = (o) => { if (o) Object.assign(Tn, o); if (G.state !== 'idle' && G.state !== 'done') layout(); else { applyLook(); } };

  const spL = Array.from({ length: 6 }, () => new THREE.Vector3(0, 1, 0)), spG = [0, 0, 0, 0, 0, 0];
  // punti che bruciano: sei direzioni sul lato che si vede dalla camera (le ultime possono stare ovunque), accese una dopo l'altra
  const pickSpots = () => {
    const toCam = tmp.copy(camera.position).sub(demon.group.position).normalize(), tc = toCam.clone();
    for (let i = 0; i < 6; i++) { for (let k = 0; k < 24; k++) { spL[i].set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize(); if (spL[i].clone().applyQuaternion(demon.group.quaternion).dot(tc) > (i < 4 ? .15 : -.3)) break; } spG[i] = 0; }
    aura.spots = [];
  };
  G.onHold = (portalApi) => {
    A = portalApi; G.state = 'draw'; G.t = 0; G.kicked = false; G.hush = 0; demon.uniforms.uReveal.value = 0; G.stats = { fed: 0 }; shake = 0; roll = 0;
    E0.copy(camera.position); Q0.copy(camera.quaternion); FH.set(PORTAL.x - E0.x, 0, PORTAL.z - E0.z); if (FH.lengthSq() < 1e-6) FH.set(0, 0, -1); FH.normalize(); RT.crossVectors(FH, UP).normalize();   // si guarda verso il portale
    layout(); demon.group.position.copy(PF); demon.group.scale.setScalar(.01); demon.group.visible = false; demon.setFade(0); demon.setMouth(MOUTH.closed);
    saved = { frozen: player.frozen, yaw: player.yaw, pitch: player.pitch, fov: camera.fov, near: camera.near, lookOnly: controls?.lookOnly ?? false, owner: player.motionOwner ?? null };
    player.frozen = true; player.speedNow = 0; controls?.reset?.(); if (controls) controls.lookOnly = true;
    camPos.copy(E0); camQ.copy(Q0); camFov = camera.fov;
    owner = { updatePlayer() { if (G.state !== 'idle' && G.state !== 'done') applyPose(); } }; player.motionOwner = owner;
    makeFx(); setFx(0); sigil.start(() => G.beginForm());   // il tracciato e' subito li': nessuna attesa
    say?.('disegna la bocca del muro. è così che lo chiami.', 6500);   // spiega il gesto: il Pac-Man esce solo se lo si disegna
  };
  // disegno compiuto: il Pac-Man comincia a formarsi di fianco
  G.beginForm = () => {
    if (G.state !== 'draw') return;
    G.state = 'form'; G.t = 0; demon.group.visible = true; demon.group.scale.setScalar(.01);
    if (Tn.ombra) burst(T.form * .55, 1.4);
    snd = audio?.pacman?.([PF.x, PF.y, PF.z]) || null; audio?.swell?.(3.6, .5);
  };

  G.update = (dt, cameraRef, portalApi) => {
    if (G.hush > 0) { G.hush -= dt; if (G.hush <= 0) { G.hush = 0; A?.endHold?.(); } }   // il silenzio dopo la scomparsa: la sala vuota prima che il tempo riparta
    if (G.state === 'idle' || G.state === 'done') return;
    A = portalApi; G.t += dt; demon.update(dt); sigil.update(dt); const t = G.t; shake = Math.max(0, shake - dt * 1.5);
    if (G.state === 'draw') {
      camPos.copy(E0); camQ.copy(Q0); camFov = saved ? saved.fov : camFov; setFx(.28 * ss(t / .6));   // camera ferma, scena sospesa: si guarda e si disegna
    } else if (G.state === 'form') {
      const u = clamp((t - T.beat) / (T.form - T.beat), 0, 1), e = sss(u);
      demon.setFade(clamp(u * 1.5, 0, 1)); demon.group.scale.setScalar(Tn.r * lerp(.3, 1, e) * (1 + .04 * Math.sin(Math.PI * clamp(u * 1.2, 0, 1))));
      // in penombra non cresce: affiora a chiazze dal fumo, a grandezza piena
      if (Tn.ombra) { demon.setFade(u > 0 ? 1 : 0); demon.group.scale.setScalar(Tn.r); demon.setDissolve(1 - ss(u)); }
      demon.group.position.copy(PF); demon.group.position.y += .05 * Math.sin(t * 1.3); demon.setMouth(MOUTH.closed + .012 * Math.sin(t * 2.3) + .08 * ss((u - .6) / .4)); demon.uniforms.uPulse.value = .5 + .5 * Math.sin(t * 3.1);
      // la luce sfarfalla e cede, compare una sagoma buia, poi si materializza e solo alla fine si accendono gli occhi
      const fl = RM ? 0 : t < 1.5 ? (Math.sin(t * 41) + Math.sin(t * 23 + 1) > .5 ? 1 : 0) * ss(t / .15) * (1 - ss((t - 1.1) / .4)) : 0;
      A.dim = fl * .95; A.litBoost = .22 * ss(t / T.form); demon.uniforms.uReveal.value = ss((u - .22) / .62);
      if (!G.kicked && t >= T.beat) { G.kicked = true; A.kick = Math.max(A.kick, .7); }
      camPos.copy(E0).addScaledVector(FH, (RM ? 0 : .25) * ss(t / T.form)); camQ.copy(Q0).slerp(QL, ss(t / 1.6)); camFov = lerp(saved.fov, Tn.fov, ss(t / 1.6)); setFx(.4 * ss(t / 2) + .3 * fl);
      snd?.drive(.03, 0, .2 + .6 * ss(u));
      if (t >= T.form) { G.state = 'open'; G.t = 0; audio?.heartbeat?.(.8); shake = .4; G.mouth0 = demon.mouth; }
    } else if (G.state === 'open') {
      const u = clamp(t / T.open, 0, 1), e = sss(u);
      demon.setDissolve(0); demon.setMouth(lerp(G.mouth0, MOUTH.wide, e)); demon.uniforms.uSuck.value = .3 * ss(u); demon.uniforms.uPulse.value = .5 + .5 * Math.sin(t * 3.4 + u * 4);
      demon.group.position.copy(PF); demon.group.position.y += .05 * Math.sin(t * 1.3); demon.group.scale.setScalar(Tn.r * (1 + .03 * Math.sin(t * 3.1) * u));
      camPos.copy(E0).addScaledVector(FH, RM ? 0 : .25 + .15 * ss(u)); camQ.copy(QL); camFov = Tn.fov; setFx(.45); demon.uniforms.uReveal.value = 1;
      snd?.drive(e, .15 * u, 1); shake = Math.max(shake, .12 * u);
      if (t >= T.open) {
        const r = A.absorb({ mouth: [M.x, M.y, M.z], front: [FR.x, FR.y, FR.z], seconds: Tn.feed }); feedDur = r.duration; G.stats.fed = r.count; G.state = 'feed'; G.t = 0;
        shake = .7; audio?.heartbeat?.(1);
      }
    } else if (G.state === 'feed') {
      const u = clamp(t / Math.max(.5, feedDur), 0, 1), chew = .5 + .5 * Math.sin(t * 2.2), s = demon.uniforms.uSuck;
      demon.setMouth(MOUTH.wide * (.94 + .06 * chew) + .02 * Math.sin(t * .9)); s.value = lerp(.3, 1, ss(u * 2.4)) * (1 - ss((u - .86) / .14) * .8);
      demon.uniforms.uPulse.value = .5 + .5 * Math.sin(t * 5.3); demon.group.position.copy(PF); demon.group.position.y += .05 * Math.sin(t * 1.3); demon.group.position.x += (Math.random() - .5) * .02 * s.value;
      demon.group.scale.setScalar(Tn.r * (1 + .035 * Math.sin(t * 4.4) * s.value));
      camPos.copy(E0).addScaledVector(FH, RM ? 0 : .4 + .25 * u); camQ.copy(QL); camFov = Tn.fov - 2 * s.value * (.5 + .5 * Math.sin(t * 6)); shake = Math.max(shake, .15 * s.value); setFx(.45 + .2 * s.value);
      // il fumo nasce DAL CORPO delle creature che stanno venendo risucchiate, nel momento esatto in cui la loro figura si scioglie (stesso orologio, stessa finestra c.suck): niente fumo da chi non e' ancora toccato
      srcs.length = 0; wts.length = 0; const now = A.t + A.held;
      for (const c of A.debug.C) {
        const sk = c.suck; if (!sk || c.dead || now < sk.t0) continue;
        const k = clamp((now - sk.t0) / sk.T, 0, 1); if (k >= 1) continue;
        srcs.push(c.pos); wts.push((.25 + Math.sin(Math.PI * Math.min(1, k * 1.15))) * (1 - ss((k - .8) / .2) * .7) * (.7 + .5 * (c.sx || 1)));
      }
      smoke.spawn(dt, (lowQuality ? 26 : 46) * Tn.wispRate * s.value, srcs, [M.x, M.y, M.z], [FR.x, FR.y, FR.z], wts);
      snd?.drive(1, s.value, 1);
      if (t >= feedDur + .3) { G.state = 'swallow'; G.t = 0; G.mouth0 = demon.mouth; G.closed = false; }
    } else if (G.state === 'swallow') {
      const u = clamp(t / T.swallow, 0, 1);
      demon.setMouth(lerp(G.mouth0, MOUTH.closed, sss(u))); demon.uniforms.uSuck.value = 1 - ss(u * 1.5); snd?.drive(1 - u, 0, 1 - .4 * u);
      if (!G.closed && u >= .9) { G.closed = true; snd?.close?.(); shake = 1; audio?.heartbeat?.(1); A.kick = 1; }   // morso netto: il portale risponde con un impulso
      if (t >= T.swallow) { G.state = 'grin'; G.t = 0; }
    } else if (G.state === 'grin') {
      demon.setMouth(MOUTH.closed + .02 + .012 * Math.sin(t * 2)); demon.uniforms.uPulse.value = .5 + .5 * Math.sin(t * 2.4); snd?.drive(0, 0, .5); setFx(.45 + .4 * Math.max(0, 1 - t / .35));
      if (t >= T.grin) { G.state = 'vanish'; G.t = 0; qEx.copy(camQ); G.cam0 = camPos.clone(); G.fov0 = camFov; pickSpots(); if (Tn.ombra) burst(T.vanish * .6, 1.8); }
    } else if (G.state === 'vanish') {
      const u = clamp(t / T.vanish, 0, 1), e = ss(u);
      demon.setFade(1); demon.setDissolve(clamp((u - .08) / .84, 0, 1)); demon.group.scale.setScalar(Tn.r * lerp(1, 1.04, e)); setFx(.45 * (1 - e)); snd?.drive(0, 0, 1 - u); A.litBoost = .22 * (1 - e);
      for (let i = 0; i < 6; i++) { spG[i] = ss((u - .01 - i * .06) / .22); const s = aura.spots[i] ?? (aura.spots[i] = { x: 0, y: 1, z: 0, g: 0 }); tmp.copy(spL[i]).applyQuaternion(demon.group.quaternion); s.x = tmp.x; s.y = tmp.y; s.z = tmp.z; s.g = spG[i]; }
      demon.setSpots(spL, spG, Tn.vSpots);
      const ec = ss((u - .3) / .7); camPos.lerpVectors(G.cam0, E0, ec); camQ.copy(qEx).slerp(Q0, ec); camFov = lerp(G.fov0, saved.fov, ec);
      if (t >= T.vanish && (aura.count === 0 || t >= T.vanish + 1.6)) G.finish();
    }
    // fumo nero che trasuda dal corpo: lieve a riposo, piu' fitto mentre risucchia
    if (demon.group.visible && G.state !== 'idle' && G.state !== 'done') { aura.points.visible = true; aura.update(dt, camera, demon.group.position, demon.group.scale.x, (G.state === 'vanish' ? 0 : .55 + .6 * demon.uniforms.uSuck.value) * Math.min(1, demon.uniforms.uFade.value + .001), XA, M, G.state === 'open' || G.state === 'feed' || G.state === 'swallow' ? demon.uniforms.uSuck.value : 0, G.state === 'vanish' ? clamp(G.t / T.vanish * 1.2, 0, 1) : 0); }
    smoke.update(dt, camera); puffs?.update(dt, camera); updateHalo();
  };

  // banco di prova: salta dritto allo svanimento (il Pac-Man e' gia' li', bocca chiusa)
  G.testVanish = (portalApi) => {
    G.reset(); if (portalApi) portalApi.gateDone = true; G.onHold(portalApi); sigil.stop(); demon.group.visible = true;
    demon.setFade(1); demon.uniforms.uReveal.value = 1; demon.group.scale.setScalar(Tn.r); demon.setMouth(MOUTH.closed + .02);
    camPos.copy(E0).addScaledVector(FH, RM ? 0 : .65); camQ.copy(QL); camFov = Tn.fov; G.state = 'grin'; G.t = T.grin; applyPose();
  };
  G.finish = () => {
    demon.group.visible = false; demon.setFade(0); demon.setDissolve(0); demon.setSpots([], spG); smoke.clear(); aura.clear(); puffs?.clear(); if (halo) halo.visible = false; snd?.stop?.(1.4); snd = null; setFx(0); roll = 0;
    if (saved) { camera.fov = saved.fov; camera.near = saved.near; camera.updateProjectionMatrix(); player.yaw = saved.yaw; player.pitch = saved.pitch; if (controls) controls.lookOnly = saved.lookOnly; controls?.reset?.(); player.frozen = saved.frozen; if (player.motionOwner === owner) player.motionOwner = saved.owner; }
    G.state = 'done'; if (A) { A.dim = 0; A.litBoost = 0; } G.hush = .9;
  };
  G.reset = () => { sigil.stop(); G.hush = 0; if (A) { A.dim = 0; A.litBoost = 0; } demon.group.visible = false; demon.setFade(0); demon.setDissolve(0); demon.setSpots([], spG); smoke.clear(); aura.clear(); puffs?.clear(); if (halo) halo.visible = false; G.state = 'idle'; G.t = 0; G.closed = false; if (fx) setFx(0); };
  G.release = () => {
    sigil.stop();
    if (G.state !== 'idle' && G.state !== 'done' && saved) { snd?.stop?.(.6); snd = null; camera.fov = saved.fov; camera.updateProjectionMatrix(); player.yaw = saved.yaw; player.pitch = saved.pitch; if (controls) controls.lookOnly = saved.lookOnly; controls?.reset?.(); player.frozen = saved.frozen; if (player.motionOwner === owner) player.motionOwner = saved.owner; }
    G.hush = 0; if (A) { A.dim = 0; A.litBoost = 0; }
    demon.group.visible = false; smoke.clear(); aura.clear(); puffs?.clear(); if (halo) halo.visible = false; if (fx) setFx(0); G.state = G.state === 'done' ? 'done' : 'idle';
  };
  G.prepare = async (renderer, camera_, scene) => {
    const was = demon.group.visible; demon.group.visible = true; demon.setFade(1); demon.group.scale.setScalar(.01); demon.group.position.set(0, -50, 0); smoke.points.visible = true; aura.points.visible = true; if (puffs) { puffs.bake(renderer); puffs.mesh.visible = true; }
    try { await demon.ready; if (demon.texture.image) renderer.initTexture?.(demon.texture); await (renderer.compileAsync ? renderer.compileAsync(group, camera_, scene) : renderer.compile(group, camera_, scene)); await firstDrawAll(renderer, scene, camera_, [demon.group, smoke.points, aura.points, ...(puffs ? [puffs.mesh] : [])], yieldPreparation); } finally { demon.group.visible = was; demon.setFade(0); smoke.points.visible = false; aura.points.visible = false; puffs?.clear(); if (halo) halo.visible = false; }
  };
  G.dispose = () => { G.release(); sigil.dispose(); demon.dispose(); smoke.dispose(); aura.dispose(); puffs?.dispose(); if (halo) { halo.material.map.dispose(); halo.material.dispose(); group.remove(halo); } group.remove(demon.group); group.remove(smoke.points); group.remove(aura.points); fx?.root.remove(); fx = null; };
  return G;
}
