// Cinematica del sigillo (circa 14 s): esci dal tuo corpo (la camera si stacca e guarda il sigillo a terra dall'alto), sali sopra la cappella, la vedi da fuori diventare un buco nero, e ripiombi nella cappella, dal punto da cui sei partito, rientrando nel corpo.
// Niente di nuovo da caricare: la lente del buco nero gia' usata dal gioco, due velature CSS, la camera guidata a mano.
// Niente rgbPulse (aberrazione cromatica): disegna la scena su una texture e compila di colpo decine di shader (nel report di un Android: scatti di 1,3 s dentro la cinematica).
// Il conto alla rovescia lo tiene fermo chi la chiama (C.holdTimer('cinema')).
import * as THREE from 'three';
import { createBlackHoleLens } from '../world/black-hole.js';
import { createFloorGrime } from '../world/chapel-floor-grime.js';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ss = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const sss = (x) => { x = clamp01(x); return x * x * x * (x * (x * 6 - 15) + 10); };
const lerp = (a, b, t) => a + (b - a) * t;

// tempi (s)
export const CINEMA = { squeeze: .6, outEnd: 2.6, launchEnd: 4.3, showEnd: 6.2, swingEnd: 8.0, plunge: 8.3, dive: 11.7, reEnd: 13.3, end: 13.9, bloom: 6.4 };
const LINES = [[1.0, 'stai uscendo da te.'], [3.9, 'da fuori non è una chiesa.'], [6.5, 'è un buco nero.'], [8.25, 'torna giù.']];
const HOLE = new THREE.Vector3(0, 10, -836);          // centro della cappella (il buco nero nasce qui)
const HOLE_DIR = new THREE.Vector3(0, .33, .944);      // da dove lo si guarda alla fine (il disco resta quasi di taglio)
// luce ambiente (emisferica, solo un numero: niente luci nuove) quando la cappella e' vista da fuori
const HEMI_REF = .825 * 1.13;                          // luce ambiente di riferimento con cui sono state tarate le riprese
const HEMI_SHOW = 3.4;   // la cappella vista da fuori: abbastanza luce per leggerla, non tanta da mostrare che e' finta
const AZ = -.95;                                       // quanto gira la camera attorno al buco nero
const dirAt = (w) => new THREE.Vector3().copy(HOLE_DIR).applyAxisAngle(new THREE.Vector3(0, 1, 0), AZ * ss(w));
const HOLE_DIST = 520;                                // distanza finale; durante la ripresa si parte da piu' lontano e ci si avvicina piano

export function createChapelCinema({ view, scene, camera, player, controls, audio, hemi, subtitle, reduced = false, plain = () => {}, low = false }) {
  const K = { state: 'idle', t: 0 };
  const group = new THREE.Group(); group.name = 'cinematica-sigillo'; view.group.add(group);
  // --- il buco nero: stessa lente del sole nero della cappella, ma grande quanto la cappella e disegnata sopra tutto (la copre via via)
  const hole = new THREE.Group(); hole.name = 'cinematica-buco'; hole.position.copy(HOLE); group.add(hole);
  const lens = createBlackHoleLens({ shadowRadius: 48, quality: low ? 'low' : 'medium', reduced, params: { bright: 1.7, rout: 7.4, tail: low ? 6 : 10, density: 1.2, far: 0 } });
  lens.material.depthTest = false; lens.mesh.renderOrder = 6; lens.uniforms.uFade.value = 0; lens.setReferenceView(HOLE_DIR);
  hole.add(lens.mesh);
  // --- sporco sul pavimento: dall'alto le lastre uguali tradiscono la finzione (si accende con l'uscita dal corpo, sparisce al rientro)
  const grime = createFloorGrime({ hole: view.monument?.seal?.spot ? { x: view.monument.seal.spot.x, z: view.monument.seal.spot.z, r: 4.6 } : null, low });
  // --- risucchio: durante la cinematica l'architettura (non il cielo, non la cinematica stessa) si raccoglie in un gruppo che si contrae nel centro del buco e poi ricresce.
  //     Cosi' la cappella diventa il buco nero invece di restargli sovrapposta.
  const shr = new THREE.Group(); shr.name = 'cappella-risucchio'; view.group.add(shr);
  const KEEP = new Set(['cappella-cielo', 'cappella-cielo-condiviso', 'sole-nero', 'vortice-di-fumo', 'buco-nero-polvere', 'cinematica-sigillo', 'cappella-risucchio']);
  let moved = [];
  const take = () => { moved = view.group.children.filter((c) => c !== shr && c !== group && !KEEP.has(c.name)); for (const c of moved) shr.add(c); };
  const give = () => { for (const c of moved) view.group.add(c); moved = []; shr.position.set(0, 0, 0); shr.rotation.set(0, 0, 0); shr.scale.set(1, 1, 1); shr.visible = true; };
  const pv = new THREE.Vector3();
  const setShrink = (k, th) => {   // k: 1 = intera, 0 = sparita; si contrae verso il centro del buco, si allunga un poco in alto e ruota
    if (k >= .9995 && !th) { shr.position.set(0, 0, 0); shr.rotation.set(0, 0, 0); shr.scale.set(1, 1, 1); shr.visible = true; return; }
    const sc = Math.max(k, .0008), sy = sc * (1 + 1.3 * (1 - k));
    shr.scale.set(sc, sy, sc); shr.rotation.set(0, th, 0);
    pv.set(HOLE.x * sc, HOLE.y * sy, HOLE.z * sc).applyEuler(shr.rotation); shr.position.copy(HOLE).sub(pv); shr.visible = k > .004;
  };
  shr.add(grime.mesh); grime.opacity = 0;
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
  const seal = view.monument?.seal; let sunLens = null, sunDepth = null, sunBase = 1;
  const PS = new THREE.Vector3();
  // posizione nella ripresa "cappella da fuori": parte sopra l'ingresso e gira piano attorno al centro salendo un poco (v 0..1)
  const showPose = (v, out) => { const a = -.6 * v, r = 64; return out.set(Math.sin(a) * r, lerp(125, 170, v), -836 + Math.cos(a) * r); };
  const SP = new THREE.Vector3(), E = new THREE.Vector3(), F = new THREE.Vector3(), BACK = new THREE.Vector3(), PB = new THREE.Vector3(), PC = new THREE.Vector3(), PD = new THREE.Vector3(), CQ = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), tgt = new THREE.Vector3();
  const qP = new THREE.Quaternion(), qL = new THREE.Quaternion(), qR = new THREE.Quaternion(), m4 = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, -1), euler = new THREE.Euler(0, 0, 0, 'YXZ');
  let saved = null, done = null, bed = null, hit = null, fired = new Set(), lineIx = -1, owner = null, ownerSaved = null, baseHemi = 1;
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
      view.monument?.sun?.group && (view.monument.sun.group.visible = true, view.monument.sun.group.scale.setScalar(sunBase));
    }
    if (sunLens?.mesh?.material && sunDepth !== null) { sunLens.mesh.material.depthWrite = sunDepth; sunDepth = null; }
    give(); saved = null; hole.visible = false; hole.scale.setScalar(1); if (seal) seal.floorBoost = 0; group.visible = false; lens.uniforms.uFade.value = 0; grime.opacity = 0; setFx(0, 0);
    bed?.stop?.(.3); bed = null; hit?.stop?.(.4); hit = null; subtitle.style.opacity = 0; subtitle.style.whiteSpace = ''; lineIx = -1;
    K.state = 'idle';
  };
  K.group = group; K.lens = lens;
  K.show = (on) => { group.visible = on; hole.visible = on; };   // per la preparazione degli shader: poi si parcheggia
  K.park = () => { if (K.state === 'idle') K.show(false); };
  K.start = (onDone) => {
    if (K.state !== 'idle' || reduced) return false;
    fx(); K.state = 'play'; K.t = 0; done = onDone; fired = new Set(); lineIx = -1;
    saved = { fov: camera.fov, near: camera.near, far: camera.far, fog: scene.fog?.isFogExp2 ? scene.fog.density : 0, hemi: hemi?.intensity ?? 1, frozen: player.frozen, lookOnly: controls?.lookOnly ?? false, owner: player.motionOwner ?? null, yaw: player.yaw, pitch: player.pitch };
    baseHemi = HEMI_REF;   // la luce della cinematica e' tarata a parte: non segue quella (piu' alta) dell'interno
    E.copy(player.pos); qP.setFromEuler(euler.set(player.pitch, player.yaw, 0));
    F.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)); BACK.copy(F).negate();
    PB.copy(E).addScaledVector(BACK, 4.5).add(tmp.set(0, 7, 0));
    PC.set(0, 125, -772); PD.copy(HOLE).addScaledVector(dirAt(1), HOLE_DIST);
    CQ.set(E.x, 300, E.z + 2);
    const sp = view.monument?.seal?.spot; SP.set(sp?.x ?? E.x, 0, sp?.z ?? E.z); sunLens = view.monument?.sun?.lens || null; sunBase = view.monument?.sun?.group?.scale.x || 1;
    // la lente del sole nero scrive la profondita': dall'alto tagliava via le parti di muro "dietro" il suo piano. Per la cinematica non deve scriverla.
    if (sunLens?.mesh?.material && sunDepth === null) { sunDepth = sunLens.mesh.material.depthWrite; sunLens.mesh.material.depthWrite = false; }
    if (sunLens?.uniforms.uSkyOn.value > .5 && !lens.sky) { lens.sky = true; lens.setSky({ texture: sunLens.uniforms.uSkyTex.value, object: view.group.getObjectByName('cappella-cielo-condiviso'), brightness: .85 }); }   // il buco piega anche stelle e nebulose
    group.visible = true; hole.visible = false; take(); setShrink(1, 0);
    player.frozen = true; player.speedNow = 0; controls?.reset?.(); if (controls) controls.lookOnly = true;
    owner = { updatePlayer() { if (K.state === 'play') K.pose(); } }; player.motionOwner = owner;
    camera.far = 3000; hit = audio.collapseScene?.([HOLE.x, HOLE.y, HOLE.z]) || null;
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
    } else if (t < T.plunge) {   // si allarga: la cappella vista da fuori, poi il buco nero la inghiotte
      const u = sss((t - T.showEnd) / (T.swingEnd - T.showEnd)), w = (t - T.showEnd) / (T.plunge - T.showEnd);   // w: avvicinamento lento fino al tuffo
      tmp.copy(HOLE).addScaledVector(dirAt(w), lerp(640, HOLE_DIST, w)); showPose(1, PS); outP.lerpVectors(PS, tmp, u); outP.y += 40 * Math.sin(Math.PI * u); aim(outP, tmp2.set(0, 10 * u, -836), outQ);
      fov = lerp(74, 62, u); roll = .16 * Math.sin(Math.PI * u) + .05 * Math.sin(w * 3); near = 4; vg = .08 + .2 * ss((t - 7.2) / 1.2); hemiK = lerp(HEMI_SHOW, 2.7, ss((t - 6.4) / 1.2));
    } else if (t < T.dive) {   // il tuffo: dal buco nero sopra la cappella, oltre il muro d'ingresso, fino al punto da cui sei partito (alto, dietro di te)
      const s = (t - T.plunge) / (T.dive - T.plunge), ps = Math.pow(s, 2.3);   // il ritorno parte piano, con la cappella intera e lontana, poi accelera e ci si tuffa dentro
      tmp.copy(PD).multiplyScalar((1 - ps) * (1 - ps)).addScaledVector(CQ, 2 * ps * (1 - ps)).addScaledVector(PB, ps * ps); outP.copy(tmp);
      tgt.copy(HOLE).add(tmp2.set(0, 10, 0)).lerp(SP, ss(s)); aim(outP, tgt, outQ);
      fov = lerp(62, 74, ps); roll = .129 * ps + .7 * (1 - ps) * Math.sin(s * 5); near = outP.y > 30 ? 1 : .06; vg = lerp(.28, .2, ps); hemiK = lerp(2.7, 1.9, ps);
      fl = .3 * Math.exp(-Math.pow((ps - .9) / .05, 2));   // lampo di soglia: si rientra nella cappella
    } else if (t < T.reEnd) {   // ritorno: lo stesso percorso dell'uscita, al contrario; il sigillo a terra si riaccende e ti riprende
      const b = outBody(1 - sss((t - T.dive) / (T.reEnd - T.dive))); fov = b.fov; roll = b.roll; vg = b.vg; hemiK = b.hemi;
    } else {   // rientrato nel corpo: lampo, scossa, il campo si riapre
      const u = clamp01((t - T.reEnd) / (T.end - T.reEnd));
      outP.copy(E); outQ.copy(qP); fov = lerp(54, 68, 1 - Math.pow(1 - u, 3)); vg = .9 * (1 - ss(u * 1.3)); fl = .95 * Math.exp(-u * 5.5);
    }
    // il sigillo a terra si accende (sangue vivo) mentre esci, poi si spegne
    if (seal) seal.floorBoost = .85 * Math.max(ss((t - .15) / 1.3) * (1 - ss((t - 4.6) / 1.6)), ss((t - T.dive + .4) / .9) * (1 - ss((t - T.reEnd) / .6)));
    // lente: sboccia mentre la cappella si allontana, sparisce nel tuffo
    // la cappella si contrae nel centro del buco (6,15-7,75 s), il buco nasce da un punto in mezzo e cresce; al ritorno si richiude (8,4-9,1 s) e la cappella ricresce intorno alla camera
    const cv = ss((t - 6.15) / 1.6), rv = ss((t - 8.3) / .85);
    if (K.state === 'play') { if (t < T.plunge) setShrink(Math.pow(1 - cv, 1.4), 2.4 * cv * cv); else setShrink(Math.pow(rv, 1.3), -2.4 * (1 - rv) * (1 - rv)); }
    const lk = ss((t - 6.3) / 1.1) * (1 - ss((t - 8.4) / .7));
    if (t < T.plunge && t > T.bloom && t < T.bloom + .4) fl = Math.max(fl, .35 * (1 - (t - T.bloom) / .4));
    hole.visible = lk > .01; hole.scale.setScalar(Math.max(.02, lk)); lens.uniforms.uFade.value = clamp01(lk * 5); const lf = (t > T.bloom - .1 && t < T.plunge + 1.4) ? 1 : 0;   // il sole nero torna con la cappella intera
    grime.opacity = ss(t / 1.2) * (1 - ss((t - T.reEnd + .1) / .6));
    // il sole nero sparisce sotto il lampo del buco e al ritorno ricresce piano al suo posto (niente comparsa secca)
    const sun = view.monument?.sun, sunK = ss((t - (T.plunge + 1.3)) / 1.3);
    if (sun?.group) { const k = lf < .02 ? Math.max(.001, sunK) : 0; sun.group.visible = lf < .02 && (t < T.bloom || sunK > .01); sun.group.scale.setScalar(sunBase * (t < T.bloom ? 1 : k)); }
    if (scene.fog?.isFogExp2) scene.fog.density = lerp(saved.fog, .0005, clamp01((outP.y - 4) / 60));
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
    once('bloom', T.bloom, t, () => { hit?.impact?.(.95); audio.heartbeat?.(.7); });
    once('plunge', T.plunge, t, () => { hit?.impact?.(.55); });
    once('dive', T.dive - .25, t, () => { audio.heartbeat?.(.6); hit?.impact?.(.4); });
    once('land', T.reEnd, t, () => { hit?.impact?.(1); audio.heartbeat?.(1); player.addShake?.(.9); });
    caption(t);
    if (t >= T.end) { const cb = done; done = null; finish(); cb?.(); return; }
    K.pose(); if (hole.visible) lens.update(dt, camera);
  };
  K.dispose = () => { lens.dispose(); vig?.remove(); flash?.remove(); view.group.remove(group); };
  K.show(false);
  return K;
}
