// Cinematica del sigillo (circa 14 s): esci dal tuo corpo (la camera si stacca e guarda il sigillo a terra dall'alto), sali sopra la cappella, la vedi da fuori diventare un buco nero, e ripiombi nella cappella, dal punto da cui sei partito, rientrando nel corpo.
// Niente di nuovo da caricare: la lente del buco nero gia' usata dal gioco, due velature CSS, la camera guidata a mano.
// Niente rgbPulse (aberrazione cromatica): disegna la scena su una texture e compila di colpo decine di shader (nel report di un Android: scatti di 1,3 s dentro la cinematica).
// Il conto alla rovescia lo tiene fermo chi la chiama (C.holdTimer('cinema')).
import * as THREE from 'three';
import { createFloorGrime } from '../world/chapel-floor-grime.js';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ss = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const sss = (x) => { x = clamp01(x); return x * x * x * (x * (x * 6 - 15) + 10); };
const lerp = (a, b, t) => a + (b - a) * t;

// tempi (s)
export const CINEMA = { squeeze: .6, outEnd: 2.6, launchEnd: 4.3, showEnd: 6.2, pullEnd: 8.6, farEnd: 9.4, dive: 11.9, reEnd: 13.4, end: 14.0 };
const LINES = [[1.0, 'stai uscendo da te.'], [3.9, 'da fuori non è una chiesa.'], [7.4, 'è un buco nero.'], [9.5, 'torna giù.']];
const HOLE = new THREE.Vector3(0, 10, -836);          // centro della cappella
const SUN_GROW = 4.5;                                 // quanto ingrandisce il buco nero da lontano (resta grande sullo schermo)
const FAR_DIST = 1500;                                // distanza (dal sole nero) a cui della cappella resta un puntino accanto al buco nero
// luce ambiente (emisferica, solo un numero: niente luci nuove) quando la cappella e' vista da fuori
const HEMI_REF = .825 * 1.13;                          // luce ambiente di riferimento con cui sono state tarate le riprese
const HEMI_SHOW = 3.4;   // la cappella vista da fuori: abbastanza luce per leggerla, non tanta da mostrare che e' finta

export function createChapelCinema({ view, scene, camera, player, controls, audio, hemi, subtitle, reduced = false, plain = () => {}, low = false }) {
  const K = { state: 'idle', t: 0 };
  const group = new THREE.Group(); group.name = 'cinematica-sigillo'; view.group.add(group);
  // --- sporco sul pavimento: dall'alto le lastre uguali tradiscono la finzione (si accende con l'uscita dal corpo, sparisce al rientro)
  const grime = createFloorGrime({ hole: view.monument?.seal?.spot ? { x: view.monument.seal.spot.x, z: view.monument.seal.spot.z, r: 4.6 } : null, low });
  view.group.add(grime.mesh); grime.opacity = 0;
  // --- scomparsa a grande distanza: l'architettura (non il cielo, non il sole nero, non la cinematica) vive in un gruppo che si riduce su se' stesso, nello stesso punto, solo quando la camera e' lontanissima
  const shr = new THREE.Group(); shr.name = 'cappella-lontananza'; view.group.add(shr);
  const KEEP = new Set(['cappella-cielo', 'cappella-cielo-condiviso', 'sole-nero', 'vortice-di-fumo', 'buco-nero-polvere', 'cinematica-sigillo', 'cappella-lontananza']);
  let moved = [];
  const take = () => { moved = view.group.children.filter((c) => c !== shr && !KEEP.has(c.name)); for (const c of moved) shr.add(c); };
  const give = () => { for (const c of moved) view.group.add(c); moved = []; shr.position.set(0, 0, 0); shr.scale.set(1, 1, 1); shr.visible = true; };
  const setFar = (k) => {   // k: 1 = visibile intera, 0 = sparita (riduzione attorno al centro della cappella)
    if (k >= .9995) { shr.position.set(0, 0, 0); shr.scale.set(1, 1, 1); shr.visible = true; return; }
    const sc = Math.max(k, .0008); shr.scale.setScalar(sc); shr.position.copy(HOLE).multiplyScalar(1 - sc); shr.visible = k > .004;
  };
  // --- velature: vignetta (tunnel vision) e lampo
  let vig = null, flash = null;
  const fx = () => {
    if (vig) return;
    vig = document.createElement('div'); vig.id = 'chapel-cinema-vig'; vig.setAttribute('aria-hidden', 'true');
    vig.style.cssText = 'position:fixed;inset:0;z-index:2;pointer-events:none;opacity:0;background:radial-gradient(ellipse at 50% 48%,rgba(0,0,0,0) 28%,rgba(2,4,10,.55) 62%,rgba(0,0,0,.96) 100%)';
    flash = document.createElement('div'); flash.id = 'chapel-cinema-flash'; flash.setAttribute('aria-hidden', 'true');
    flash.style.cssText = 'position:fixed;inset:0;z-index:2;pointer-events:none;opacity:0;background:radial-gradient(circle at 50% 50%,#fff 0%,#dfe8ff 55%,#9db3d8 100%)';
    document.body.append(vig, flash);
  };
  // --- stato del volo
  const seal = view.monument?.seal; let sunLens = null, sunDepth = null, sunBright = null, sunScale = null;
  const SUN = new THREE.Vector3(), FARP = new THREE.Vector3(), CHAP = new THREE.Vector3(), RAY = new THREE.Vector3();   // sole nero, camera lontana, punto sulla stessa retta
  // posizione nella ripresa "cappella da fuori": parte sopra l'ingresso e gira piano attorno al centro salendo un poco (v 0..1)
  const showPose = (v, out) => { const a = -.6 * v, r = 64; return out.set(Math.sin(a) * r, lerp(125, 170, v), -836 + Math.cos(a) * r); };
  const SP = new THREE.Vector3(), E = new THREE.Vector3(), F = new THREE.Vector3(), BACK = new THREE.Vector3(), PB = new THREE.Vector3(), PC = new THREE.Vector3(), PD = new THREE.Vector3(), CQ = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), tgt = new THREE.Vector3();
  const qP = new THREE.Quaternion(), qL = new THREE.Quaternion(), qR = new THREE.Quaternion(), m4 = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, -1), euler = new THREE.Euler(0, 0, 0, 'YXZ');
  let R0 = 130, saved = null, done = null, bed = null, hit = null, fired = new Set(), lineIx = -1, owner = null, ownerSaved = null, baseHemi = 1;
  const aim = (eye, target, out) => { m4.lookAt(eye, target, UP); return out.setFromRotationMatrix(m4); };
  const apply = (pos, q, fov, near, roll = 0) => {
    camera.position.copy(pos); camera.quaternion.copy(q);
    if (roll) camera.quaternion.multiply(qR.setFromAxisAngle(FWD, roll));
    player.forward?.set(0, 0, -1).applyQuaternion(camera.quaternion);
    camera.fov = fov; camera.near = near; camera.updateProjectionMatrix();
  };
  const setFx = (v, f) => { if (!vig) return; vig.style.opacity = v.toFixed(3); flash.style.opacity = f.toFixed(3); };
  const caption = (t) => {
    let ix = -1; for (let i = 0; i < LINES.length; i++) if (t >= LINES[i][0] && t < LINES[i][0] + 1.9) ix = i;
    if (ix === lineIx) return; lineIx = ix;
    if (ix >= 0) { plain(); subtitle.textContent = LINES[ix][1]; subtitle.style.whiteSpace = 'pre-line'; subtitle.style.opacity = 1; } else subtitle.style.opacity = 0;
  };
  const once = (name, t0, t, fn) => { if (t >= t0 && !fired.has(name)) { fired.add(name); fn(); } };
  const finish = () => {
    if (saved) {
      camera.fov = saved.fov; camera.near = saved.near; camera.far = saved.far; camera.updateProjectionMatrix();
      if (scene.fog?.isFogExp2) scene.fog.density = saved.fog; if (hemi) hemi.intensity = saved.hemi;
      player.frozen = saved.frozen; if (controls) controls.lookOnly = saved.lookOnly; controls?.reset?.();
      if (player.motionOwner === owner) player.motionOwner = saved.owner;
      player.pos.copy(E); player.yaw = saved.yaw; player.pitch = saved.pitch; player.speedNow = 0;
    }
    { const g = view.monument?.sun?.group; if (g && sunScale !== null) { g.scale.setScalar(sunScale); sunScale = null; } }
    if (sunLens?.uniforms?.uBright && sunBright !== null) { sunLens.uniforms.uBright.value = sunBright; sunBright = null; }
    if (sunLens?.mesh?.material && sunDepth !== null) { sunLens.mesh.material.depthWrite = sunDepth; sunDepth = null; }
    give(); saved = null; if (seal) seal.floorBoost = 0; group.visible = false; grime.opacity = 0; setFx(0, 0);
    bed?.stop?.(.3); bed = null; hit?.stop?.(.4); hit = null; subtitle.style.opacity = 0; subtitle.style.whiteSpace = ''; lineIx = -1;
    K.state = 'idle';
  };
  K.group = group;
  K.show = (on) => { group.visible = on; };   // per la preparazione degli shader: poi si parcheggia
  K.park = () => { if (K.state === 'idle') K.show(false); };
  K.start = (onDone) => {
    if (K.state !== 'idle' || reduced) return false;
    fx(); K.state = 'play'; K.t = 0; done = onDone; fired = new Set(); lineIx = -1;
    saved = { fov: camera.fov, near: camera.near, far: camera.far, fog: scene.fog?.isFogExp2 ? scene.fog.density : 0, hemi: hemi?.intensity ?? 1, frozen: player.frozen, lookOnly: controls?.lookOnly ?? false, owner: player.motionOwner ?? null, yaw: player.yaw, pitch: player.pitch };
    baseHemi = HEMI_REF;   // la luce della cinematica e' tarata a parte: non segue quella (piu' alta) dell'interno
    E.copy(player.pos); qP.setFromEuler(euler.set(player.pitch, player.yaw, 0));
    F.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)); BACK.copy(F).negate();
    PB.copy(E).addScaledVector(BACK, 4.5).add(tmp.set(0, 7, 0));
    PC.set(0, 125, -772);
    const sp = view.monument?.seal?.spot; SP.set(sp?.x ?? E.x, 0, sp?.z ?? E.z); sunLens = view.monument?.sun?.lens || null;
    view.monument?.sun?.group?.getWorldPosition(SUN); if (!view.monument?.sun?.group) SUN.set(0, 94, -881);
    showPose(1, CQ); RAY.copy(CQ).sub(SUN); R0 = RAY.length(); RAY.normalize(); FARP.copy(SUN).addScaledVector(RAY, FAR_DIST);   // la camera si allontana lungo la retta sole-cappella: il buco nero resta dietro la cappella, sempre nello stesso punto
    // la lente del sole nero scrive la profondita': dall'alto tagliava via le parti di muro "dietro" il suo piano. Per la cinematica non deve scriverla.
    { const g = view.monument?.sun?.group; if (g && sunScale === null) sunScale = g.scale.x; }
    if (sunLens?.uniforms?.uBright && sunBright === null) sunBright = sunLens.uniforms.uBright.value;
    if (sunLens?.mesh?.material && sunDepth === null) { sunDepth = sunLens.mesh.material.depthWrite; sunLens.mesh.material.depthWrite = false; }
    group.visible = true; take(); setFar(1);
    player.frozen = true; player.speedNow = 0; controls?.reset?.(); if (controls) controls.lookOnly = true;
    owner = { updatePlayer() { if (K.state === 'play') K.pose(); } }; player.motionOwner = owner;
    camera.far = 3200; hit = audio.collapseScene?.([HOLE.x, HOLE.y, HOLE.z]) || null;
    return true;
  };
  K.cancel = () => { if (K.state === 'play') finish(); else { K.park(); setFx(0, 0); } done = null; };
  // posizione/orientazione della camera al tempo K.t
  const outP = new THREE.Vector3(), outQ = new THREE.Quaternion();
  // u: 0 = negli occhi del corpo, 1 = staccato, in alto dietro le spalle, a guardare il sigillo a terra (serve all'uscita e, al contrario, al ritorno)
  const outBody = (u) => {
    outP.copy(E).addScaledVector(BACK, 4.5 * u); outP.y += 7 * u * u * (3 - 2 * u) + .1 * u;
    tgt.copy(E).addScaledVector(F, 3).lerp(SP, ss(u * 1.5)); aim(outP, tgt, qL); outQ.slerpQuaternions(qP, qL, ss(u * 3));
    return { fov: lerp(54, 74, ss(u)), roll: .22 * Math.sin(Math.PI * u * .8), vg: lerp(.9, .2, ss(u * 1.2)), hemi: lerp(1, 1.9, u) };
  };
  K.pose = () => {
    const t = K.t, T = CINEMA;
    let fov = 68, roll = 0, near = .06, vg = 0, fl = 0, hemiK = 1;
    if (t < T.squeeze) {   // anticipazione: il campo si stringe, il mondo trattiene il fiato
      const u = ss(t / T.squeeze); outP.copy(E); outQ.copy(qP); fov = lerp(68, 54, u); vg = .9 * u;
    } else if (t < T.outEnd) {   // fuori dal corpo: la camera si stacca da dietro le spalle, sale e scopre il sigillo a terra con il suo fumo
      const b = outBody(sss((t - T.squeeze) / (T.outEnd - T.squeeze))); fov = b.fov; roll = b.roll; vg = b.vg; hemiK = b.hemi;
    } else if (t < T.launchEnd) {   // lancio verticale: i muri scorrono via, la cappella si apre sotto
      const u = (t - T.outEnd) / (T.launchEnd - T.outEnd), v = sss(u);
      outP.lerpVectors(PB, PC, v); tgt.copy(SP).lerp(tmp2.set(0, 0, -836), ss(u * 1.3)); aim(outP, tgt, outQ);
      fov = 72 + 24 * Math.sin(Math.PI * u) + 6 * v; roll = -.5 * Math.sin(Math.PI * u); vg = .18 - .1 * ss(u); hemiK = lerp(1.9, HEMI_SHOW, ss(u));
      near = outP.y > 30 ? 1 : .06;
    } else if (t < T.showEnd) {   // la cappella vista da fuori: piano, maestosa, con il tempo di guardarla (muri, colonne, altare, sigillo ancora acceso)
      const u = (t - T.launchEnd) / (T.showEnd - T.launchEnd), v = ss(u);
      showPose(v, outP); aim(outP, tgt.set(0, 0, -836), outQ);
      fov = lerp(78, 74, v); roll = -.06 * Math.sin(Math.PI * u); near = 1; vg = .24; hemiK = HEMI_SHOW;
    } else if (t < T.pullEnd) {   // ti allontani lungo la retta sole-cappella: la cappella resta ferma accanto al buco nero e si fa piccola, finche' non resta solo il buco nero
      const u = (t - T.showEnd) / (T.pullEnd - T.showEnd), e = sss(u);
      outP.copy(SUN).addScaledVector(RAY, R0 * Math.pow(FAR_DIST / R0, e));
      CHAP.set(0, 0, -836); tgt.copy(CHAP).lerp(SUN, ss(u * 1.15)); aim(outP, tgt, outQ);
      fov = lerp(74, 26, e); roll = -.06 * Math.sin(Math.PI * Math.min(1, u * 1.2)) * (1 - e); near = 4; vg = lerp(.24, .12, u); hemiK = lerp(HEMI_SHOW, 2.7, ss(u));
    } else if (t < T.farEnd) {   // solo il buco nero, un respiro
      const u = (t - T.pullEnd) / (T.farEnd - T.pullEnd);
      outP.copy(FARP).addScaledVector(RAY, 25 * u); aim(outP, SUN, outQ);
      fov = 26; roll = 0; near = 4; vg = .12; hemiK = 2.7;
    } else if (t < T.dive) {   // torni vicino: prima piano, poi sempre piu' veloce; compare la cappella con il buco nero dietro, poi scendi nel punto da cui sei partito (alto, dietro di te)
      const s = (t - T.farEnd) / (T.dive - T.farEnd), ps = Math.pow(s, 2.3);
      tmp.copy(FARP).addScaledVector(RAY, 25).multiplyScalar((1 - ps) * (1 - ps)).addScaledVector(CQ, 2 * ps * (1 - ps)).addScaledVector(PB, ps * ps); outP.copy(tmp);
      CHAP.set(0, 10, -836); tgt.copy(SUN).lerp(CHAP, ss(Math.min(1, s * 2.2))).lerp(SP, ss(s)); aim(outP, tgt, outQ);
      fov = lerp(26, 74, ps); roll = .129 * ps; near = outP.y > 30 ? 1 : .06; vg = lerp(.12, .2, ps); hemiK = lerp(2.7, 1.9, ps);
      fl = .3 * Math.exp(-Math.pow((ps - .9) / .05, 2));   // lampo di soglia: si rientra nella cappella
    } else if (t < T.reEnd) {   // ritorno: lo stesso percorso dell'uscita, al contrario; il sigillo a terra si riaccende e ti riprende
      const b = outBody(1 - sss((t - T.dive) / (T.reEnd - T.dive))); fov = b.fov; roll = b.roll; vg = b.vg; hemiK = b.hemi;
    } else {   // rientrato nel corpo: lampo, scossa, il campo si riapre
      const u = clamp01((t - T.reEnd) / (T.end - T.reEnd));
      outP.copy(E); outQ.copy(qP); fov = lerp(54, 68, 1 - Math.pow(1 - u, 3)); vg = .9 * (1 - ss(u * 1.3)); fl = .95 * Math.exp(-u * 5.5);
    }
    // il sigillo a terra si accende (sangue vivo) mentre esci, poi si spegne
    if (seal) seal.floorBoost = .85 * Math.max(ss((t - .15) / 1.3) * (1 - ss((t - 4.6) / 1.6)), ss((t - T.dive + .4) / .9) * (1 - ss((t - T.reEnd) / .6)));
    // piu' ci si allontana piu' il buco nero cresce (resta grande e bello anche a 1,5 km) e la nebbia scioglie la cappella fino a farla sparire
    const kD = ss((outP.distanceTo(SUN) - R0) / (FAR_DIST - R0));
    if (K.state === 'play') setFar(1 - ss((kD - .5) / .42));   // lontanissimo la cappella sparisce, restando dov'e'
    { const g = view.monument?.sun?.group; if (g && sunScale !== null) g.scale.setScalar(sunScale * lerp(1, SUN_GROW, kD)); }
    // da lontano il buco nero e' tutto quello che resta: gli si da' un po' piu' luce mentre ci si allontana e poi di nuovo mentre si torna
    if (sunBright !== null) sunLens.uniforms.uBright.value = sunBright * (1 + .4 * ss((t - 7) / 1.3) * (1 - ss((t - T.dive + 1.6) / 1.2)));
    grime.opacity = ss(t / 1.2) * (1 - ss((t - T.reEnd + .1) / .6));
    if (scene.fog?.isFogExp2) scene.fog.density = lerp(saved.fog, .0005 + .0013 * kD, clamp01((outP.y - 4) / 60));
    if (hemi) hemi.intensity = lerp(saved.hemi, baseHemi * hemiK, ss(t / .6) * (1 - ss((t - T.reEnd) / .5)));
    apply(outP, outQ, fov, near, roll); setFx(vg, fl);
  };
  K.update = (dt) => {
    if (K.state !== 'play') return;
    K.t += Math.min(.1, Math.max(0, dt)); const t = K.t, T = CINEMA;
    once('beat', 0, t, () => { audio.heartbeat?.(.9); });
    once('bed', T.squeeze - .1, t, () => { bed = audio.space?.(T.reEnd - T.squeeze, .32) || null; });
    once('out', T.squeeze + .3, t, () => audio.swell?.(2.2, .55));
    once('launch', T.outEnd, t, () => { hit?.impact?.(.5); });
    once('pull', T.showEnd + .1, t, () => { hit?.impact?.(.8); audio.heartbeat?.(.7); });
    once('far', T.farEnd, t, () => { hit?.impact?.(.55); });
    once('dive', T.dive - .25, t, () => { audio.heartbeat?.(.6); hit?.impact?.(.4); });
    once('land', T.reEnd, t, () => { hit?.impact?.(1); audio.heartbeat?.(1); player.addShake?.(.9); });
    caption(t);
    if (t >= T.end) { const cb = done; done = null; finish(); cb?.(); return; }
    K.pose();
  };
  K.dispose = () => { vig?.remove(); flash?.remove(); view.group.remove(group); };
  K.show(false);
  return K;
}
