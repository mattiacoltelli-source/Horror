// Cinematica del sigillo (circa 9,7 s): esci dal tuo corpo, sali sopra la cappella, la vedi da fuori diventare un buco nero, e ripiombi nel corpo.
// Niente di nuovo da caricare: una figura scura (1 mesh unito), la lente del buco nero gia' usata dal gioco, due velature CSS, la camera guidata a mano.
// Il conto alla rovescia lo tiene fermo chi la chiama (C.holdTimer('cinema')).
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';
import { createBlackHoleLens } from '../world/black-hole.js';
import { rgbPulse } from '../ui/rgbshift.js';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ss = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const sss = (x) => { x = clamp01(x); return x * x * x * (x * (x * 6 - 15) + 10); };
const lerp = (a, b, t) => a + (b - a) * t;

// tempi (s)
export const CINEMA = { squeeze: .6, outEnd: 2.8, launchEnd: 5.2, swingEnd: 7.7, plunge: 8.0, land: 9.0, end: 9.7 };
const LINES = [[1.0, 'stai uscendo da te.'], [4.1, 'da fuori non è una chiesa.'], [6.0, 'è un buco nero.'], [7.95, 'torna giù.']];
const HOLE = new THREE.Vector3(0, 10, -836);          // centro della cappella (il buco nero nasce qui)
const HOLE_DIR = new THREE.Vector3(0, .33, .944);      // da dove lo si guarda alla fine (il disco resta quasi di taglio)
const HOLE_DIST = 520;                                // distanza finale; durante la ripresa si parte da piu' lontano e ci si avvicina piano

export function createChapelCinema({ view, scene, camera, player, controls, audio, hemi, subtitle, reduced = false, plain = () => {}, low = false }) {
  const K = { state: 'idle', t: 0 };
  const group = new THREE.Group(); group.name = 'cinematica-sigillo'; view.group.add(group);
  // --- la figura: il tuo corpo visto da fuori (scura, appena sollevata da un'ombra blu: si legge contro la pietra)
  const parts = [];
  const add = (g, x, y, z) => { g.translate(x, y, z); parts.push(g.index ? g.toNonIndexed() : g); };
  add(new THREE.CapsuleGeometry(.2, .6, 3, 10), 0, 1.0, 0);
  add(new THREE.SphereGeometry(.115, 12, 10), 0, 1.6, 0);
  add(new THREE.CylinderGeometry(.05, .06, .12, 8), 0, 1.5, 0);
  for (const s of [-1, 1]) { add(new THREE.CapsuleGeometry(.065, .5, 2, 6), s * .27, 1.02, 0); add(new THREE.CylinderGeometry(.095, .085, .52, 8), s * .105, .26, 0); }
  const body = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ color: 0x080b10, emissive: 0x16202f }));
  for (const p of parts) p.dispose();
  body.name = 'cinematica-corpo'; body.frustumCulled = false; group.add(body);
  // --- il buco nero: stessa lente del sole nero della cappella, ma grande quanto la cappella e disegnata sopra tutto (la copre via via)
  const hole = new THREE.Group(); hole.name = 'cinematica-buco'; hole.position.copy(HOLE); group.add(hole);
  const lens = createBlackHoleLens({ shadowRadius: 48, quality: low ? 'low' : 'medium', reduced, params: { bright: 1.7, rout: 7.4, density: 1.2, far: 0 } });
  lens.material.depthTest = false; lens.mesh.renderOrder = 6; lens.uniforms.uFade.value = 0; lens.setReferenceView(HOLE_DIR);
  hole.add(lens.mesh);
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
  const E = new THREE.Vector3(), F = new THREE.Vector3(), BACK = new THREE.Vector3(), PB = new THREE.Vector3(), PC = new THREE.Vector3(), PD = new THREE.Vector3(), CQ = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), tgt = new THREE.Vector3();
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
      view.monument?.sun?.group && (view.monument.sun.group.visible = true);
    }
    saved = null; body.visible = false; hole.visible = false; group.visible = false; lens.uniforms.uFade.value = 0; setFx(0, 0);
    bed?.stop?.(.3); bed = null; hit?.stop?.(.4); hit = null; subtitle.style.opacity = 0; subtitle.style.whiteSpace = ''; lineIx = -1;
    K.state = 'idle';
  };
  K.group = group; K.lens = lens; K.body = body;
  K.show = (on) => { group.visible = on; body.visible = on; hole.visible = on; };   // per la preparazione degli shader: poi si parcheggia
  K.park = () => { if (K.state === 'idle') K.show(false); };
  K.start = (onDone) => {
    if (K.state !== 'idle' || reduced) return false;
    fx(); K.state = 'play'; K.t = 0; done = onDone; fired = new Set(); lineIx = -1;
    saved = { fov: camera.fov, near: camera.near, far: camera.far, fog: scene.fog?.isFogExp2 ? scene.fog.density : 0, hemi: hemi?.intensity ?? 1, frozen: player.frozen, lookOnly: controls?.lookOnly ?? false, owner: player.motionOwner ?? null, yaw: player.yaw, pitch: player.pitch };
    baseHemi = saved.hemi;
    E.copy(player.pos); qP.setFromEuler(euler.set(player.pitch, player.yaw, 0));
    F.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)); BACK.copy(F).negate();
    PB.copy(E).addScaledVector(BACK, 6).add(tmp.set(0, 3.1, 0));
    PC.set(0, 170, -772); PD.copy(HOLE).addScaledVector(HOLE_DIR, HOLE_DIST);
    CQ.set(E.x, 260, E.z + 8);
    body.position.set(E.x, E.y - 1.62, E.z); body.rotation.y = player.yaw; body.visible = false;
    group.visible = true; hole.visible = false;
    player.frozen = true; player.speedNow = 0; controls?.reset?.(); if (controls) controls.lookOnly = true;
    owner = { updatePlayer() { if (K.state === 'play') K.pose(); } }; player.motionOwner = owner;
    camera.far = 3000; hit = audio.collapseScene?.([HOLE.x, HOLE.y, HOLE.z]) || null;
    return true;
  };
  K.cancel = () => { if (K.state === 'play') finish(); else { K.park(); setFx(0, 0); } done = null; };
  // posizione/orientazione della camera al tempo K.t
  const outP = new THREE.Vector3(), outQ = new THREE.Quaternion();
  K.pose = () => {
    const t = K.t, T = CINEMA;
    let fov = 68, roll = 0, near = .06, vg = 0, fl = 0, hemiK = 1;
    if (t < T.squeeze) {   // anticipazione: il campo si stringe, il mondo trattiene il fiato
      const u = ss(t / T.squeeze); outP.copy(E); outQ.copy(qP); fov = lerp(68, 54, u); vg = .9 * u;
    } else if (t < T.outEnd) {   // fuori dal corpo: dietro e un po' sopra, il corpo resta li' a guardare il sigillo
      const u = sss((t - T.squeeze) / (T.outEnd - T.squeeze));
      outP.copy(E).addScaledVector(BACK, 6 * u); outP.y += 3.0 * u * u + .1 * u;
      tgt.copy(E).addScaledVector(F, 3 * (1 - u) + .2); tgt.y -= .35 * u; aim(outP, tgt, qL); outQ.slerpQuaternions(qP, qL, ss(u * 3));
      fov = lerp(54, 72, ss(u)); vg = lerp(.9, .18, ss(u * 1.2)); hemiK = lerp(1, 1.9, u);
      body.visible = u > .02;
    } else if (t < T.launchEnd) {   // lancio verticale: i muri scorrono via, la cappella si apre sotto
      const u = (t - T.outEnd) / (T.launchEnd - T.outEnd), v = sss(u);
      outP.lerpVectors(PB, PC, v); tgt.copy(E); tgt.y -= .35; tgt.lerp(tmp2.set(0, 0, -836), ss(u * 1.5)); aim(outP, tgt, outQ);
      fov = 72 + 24 * Math.sin(Math.PI * u) + 6 * v; roll = -.5 * Math.sin(Math.PI * u); vg = .18 - .1 * ss(u); hemiK = 1.9 + .8 * ss(u);
      near = outP.y > 30 ? 1 : .06; body.visible = outP.y < 60;
    } else if (t < T.plunge) {   // si allarga: la cappella vista da fuori, poi il buco nero la inghiotte
      const u = sss((t - T.launchEnd) / (T.swingEnd - T.launchEnd)), w = (t - T.launchEnd) / (T.plunge - T.launchEnd);   // w: avvicinamento lento fino al tuffo
      tmp.copy(HOLE).addScaledVector(HOLE_DIR, lerp(640, HOLE_DIST, w)); outP.lerpVectors(PC, tmp, u); outP.y += 40 * Math.sin(Math.PI * u); aim(outP, tmp2.set(0, 10 * u, -836), outQ);
      fov = lerp(78, 62, u); roll = .16 * Math.sin(Math.PI * u) + .05 * Math.sin(w * 3); near = 4; vg = .08 + .2 * ss((t - 6.8) / 1.2); hemiK = 2.7;
    } else if (t < T.land) {   // il tuffo: dal buco nero dritti nel corpo
      const s = (t - T.plunge) / (T.land - T.plunge), ps = Math.pow(s, 2.4);
      tmp.copy(PD).multiplyScalar((1 - ps) * (1 - ps)).addScaledVector(CQ, 2 * ps * (1 - ps)).addScaledVector(E, ps * ps); outP.copy(tmp);
      tgt.copy(HOLE).add(tmp2.set(0, 10, 0)).lerp(tmp2.copy(E).addScaledVector(F, 6), ss(s)); aim(outP, tgt, qL);
      outQ.slerpQuaternions(qL, qP, ss((ps - .6) / .4));
      fov = lerp(62, 112, ps); roll = .7 * (1 - ps) * Math.sin(s * 5); near = outP.y > 30 ? 1 : .06; vg = .28 + .6 * ps; hemiK = lerp(2.7, 1, ps); fl = .9 * ss((ps - .8) / .2);
      body.visible = ps < .93;
    } else {   // atterraggio: lampo, il campo si riapre
      const u = clamp01((t - T.land) / (T.end - T.land));
      outP.copy(E); outQ.copy(qP); fov = lerp(112, 68, 1 - Math.pow(1 - u, 3)); vg = .9 * (1 - ss(u * 1.3)); fl = .95 * Math.exp(-u * 5.5); body.visible = false;
    }
    // lente: sboccia mentre la cappella si allontana, sparisce nel tuffo
    let lf = ss((t - 5.6) / 1.3) * (1 - ss((t - T.plunge - .45) / .4));   // il buco resta mentre si cade e si apre solo sull'ultimo tratto
    if (t < T.plunge && t > 5.55 && t < 5.95) fl = Math.max(fl, .35 * (1 - (t - 5.55) / .4));
    hole.visible = lf > .001; lens.uniforms.uFade.value = lf;
    const sun = view.monument?.sun; if (sun?.group) sun.group.visible = lf < .02;
    if (scene.fog?.isFogExp2) scene.fog.density = lerp(saved.fog, .0005, clamp01((outP.y - 4) / 60));
    if (hemi) hemi.intensity = baseHemi * hemiK;
    apply(outP, outQ, fov, near, roll); setFx(vg, fl);
  };
  K.update = (dt) => {
    if (K.state !== 'play') return;
    K.t += Math.min(.1, Math.max(0, dt)); const t = K.t, T = CINEMA;
    once('beat', 0, t, () => { audio.heartbeat?.(.9); rgbPulse(1.3); });
    once('bed', T.squeeze - .1, t, () => { bed = audio.space?.(T.land - T.squeeze, .32) || null; });
    once('out', T.squeeze + .3, t, () => audio.swell?.(2.2, .55));
    once('launch', T.outEnd, t, () => { rgbPulse(.9); hit?.impact?.(.5); });
    once('bloom', 5.55, t, () => { rgbPulse(1.5); hit?.impact?.(.95); audio.heartbeat?.(.7); });
    once('plunge', T.plunge, t, () => { hit?.impact?.(.55); rgbPulse(.8); });
    once('land', T.land, t, () => { rgbPulse(1.8); hit?.impact?.(1); audio.heartbeat?.(1); player.addShake?.(.9); });
    caption(t);
    if (t >= T.end) { const cb = done; done = null; finish(); cb?.(); return; }
    K.pose(); if (hole.visible) lens.update(dt, camera);
  };
  K.dispose = () => { lens.dispose(); body.geometry.dispose(); body.material.dispose(); vig?.remove(); flash?.remove(); view.group.remove(group); };
  K.show(false);
  return K;
}
