// Suor Agnese compare davanti al giocatore in entrambi i finali.
import * as THREE from 'three';
import { grimeNun } from '../world/nun.js';
import { loadBoss, createBossPresence } from '../world/abbess-presence.js';
import { bladeCut } from '../ui/blade-cut.js';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';

export function createScare({ scene, camera, player, audio, lights, instab, finish, say, eclisse = null }) {
  const S = { active: false, kind: null, t: 0, ready: false };
  // il nero dopo che ti ha preso: copre tutto, anche le lampade della stanza, e resta finche' il risveglio (dawn.js) non lo toglie
  const fade = document.getElementById('fade'); let veiled = false;
  const veil = (on) => { if (veiled === on) return; veiled = on; if (fade) { if (on) fade.style.background = '#000'; fade.style.transition = 'none'; fade.style.opacity = on ? 1 : 0; } if (on) instab?.hide(true); else instab?.show(); };
  S.eclisse = eclisse;   // il duello a tempo fermo (js/events/eclisse-duello.js)
  const ent = new THREE.Group(); ent.visible = false; scene.add(ent); S.ent = ent;
  let actor = null;
  const loader = new GLTFLoader();
  const original = new URLSearchParams(location.search).get('agnese') === 'original';
  let legacyMaterials = original;
  const load = (url, fallback = false) => (url ? new Promise((resolve, reject) => {
    loader.load(url, resolve, undefined, reject);
  }) : loadBoss()).then(({ scene: model, animations, abbess }) => {
    legacyMaterials = fallback || original; S.blade = !!abbess;
    if (legacyMaterials) grimeNun(model);
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const center = bounds.getCenter(new THREE.Vector3());
    const scale = abbess ? 1.09 : 2 / Math.max(0.001, bounds.max.y - bounds.min.y);   // la Badessa nasce gia' in metri, coi piedi a terra e al centro
    model.scale.setScalar(scale);
    if (!abbess) model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
    model.traverse((mesh) => {
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) material.envMapIntensity = 0.15;
    });
    ent.add(model);
    actor = S.actor = createBossPresence({root:model,animations,container:ent,view:camera,audio}); actor.stop();
    S.model = model;
    const beyond = eclisse?.prepare(model);
    S.mixer = actor.mixer;
    S.ready = true;
    return beyond;   // le mani dietro la maschera: si aspettano, cosi' anche loro si preparano con la torre
  });
  S.loading = load(original ? 'assets/models/c_nurse.glb' : null)
    .catch((error) => {
      console.warn('Agnese asset could not load', error);
      if (original) throw error;
      return load('assets/models/c_nurse.glb', true);
    }).catch((error) => { S.loadError = error; console.error('Agnese fallback failed', error); });

  const baseFov = () => camera.userData.baseFov ?? 68;
  const fwd = new THREE.Vector3(), pos = new THREE.Vector3();
  let kick = 0;
  const dir = new THREE.Vector3();

  S.trigger = (kind, text) => {
    if (S.active) return;
    S.text = text;
    S.active = true; S.kind = kind; S.t = 0; S.fired = S.cut = S.done = S.drawn = S.swung = S.black = S.eclTried = false; ent.visible = false; kick = 0; actor?.stop();
    eclisse?.end(); eclisse?.warm([ent]);   // i programmi grafici del duello, se il caricamento della torre non li ha gia' preparati
    player.frozen = true; audio.duck(0, 0.05); lights.torchKill(0.95, 0); lights.lamp(2, 'off'); lights.lamp(3, 'off'); lights.lamp(1, 'off'); instab.set(1, 20);
    fwd.set(player.forward.x, 0, player.forward.z).normalize();
    // la figura compare SEMPRE nella direzione in cui stai guardando (prima, per 'ahead', era fissa verso -z: se guardavi altrove non la vedevi)
    dir.copy(fwd); player.pitch = 0.12;    // sguardo all'altezza del petto (mentre è buio)

  };

  S.update = (dt) => {
    if (!S.active) return;
    if (eclisse?.active) { eclisseStep(dt); return; }
    S.t += dt;
    const t = S.t;
    if (S.blade) { bladeUpdate(dt, t); return; }
    // 0 – 0.95 s: buio totale e silenzio (nessuna informazione visiva, il cuore accelera)
    if (t >= 0.95 && !S.fired) {
      S.fired = true; ent.visible = true; kick = 1;
      ent.rotation.y = Math.atan2(-dir.x,-dir.z); actor?.reset('scare');
      audio.scare(); player.addShake(1.6); try { navigator.vibrate?.([120, 40, 160]); } catch (_) {}
      lights.override = legacyMaterials ? 26 : 8;
    }
    if (S.fired) {
      const e = t - 0.95;
      // la figura "scatta" verso la camera in 0.18 s, poi trema
      const d = THREE.MathUtils.lerp(2.1, 1.15, Math.min(1, e / 0.18) ** 0.6);
      pos.copy(camera.position).addScaledVector(dir, d); pos.y = 0;
      ent.position.copy(pos); ent.position.y = -0.12 + Math.max(0, 0.4 - e) * 0.3;
      const reach = THREE.MathUtils.smoothstep(e, 0, 0.18);
      ent.rotation.x = 0.07 + 0.07 * reach; ent.rotation.z = -0.035 * reach;
      if (ent.visible) actor?.update(dt,'scare');
      kick = Math.max(0, kick - dt * 5.5);
      camera.fov = baseFov() + kick * 22; camera.updateProjectionMatrix();
      // il flash di luce dura pochissimo, la torcia balbetta
      const peak = legacyMaterials ? 26 : 8;
      const flicker = legacyMaterials ? 14 : 4;
      const low = legacyMaterials ? 2 : 0.6;
      if (!S.cut) lights.override = e < 0.14 ? peak : (Math.sin(e * 110) > 0 ? flicker : low);
      if (e > 0.42 && !S.cut) { S.cut = true; veil(true); ent.visible = false; actor?.stop(); lights.override = 0; audio.cut(0.03); say?.('ti porto via.', 1100, 'urgent'); }   // la stessa frase della cripta: nel buio dopo il colpo, il gesto del salvataggio
      if (e > 1.6 && !S.done) {
        S.done = true; S.active = false; ent.visible = false; actor?.stop(); camera.fov = baseFov(); camera.updateProjectionMatrix();
        finish(S.text || (S.kind === 'behind' ? 'ti sei girato.' : 'non ti sei girato.'), true);
      }
    }
  };
  // LA BADESSA: buio, la lama che esce dal fodero; la luce la trova gia' in corsa con la katana alta; un solo fendente a due mani in diagonale (js/world/abbess-moves.js), lo schermo si divide lungo il taglio, nero.
  const DARK = 0.95, RUN = 0.26, SWING = 0.30, CUT = 0.51, BLACK = 1.5, calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const space = () => { const b = player.box; if (!b) return 9; const to = (p, d, lo, hi) => (d > 1e-3 ? (hi - p) / d : d < -1e-3 ? (lo - p) / d : 9); return Math.min(to(camera.position.x, dir.x, b[0], b[1]), to(camera.position.z, dir.z, b[2], b[3])); };   // metri liberi fino alla parete: non deve nascere dentro il muro
  const bladeUpdate = (dt, t) => {
    if (t >= 0.3 && !S.drawn) { S.drawn = true; audio.sword?.('draw'); }
    if (t >= DARK && !S.fired) {
      S.from = Math.min(3.4, Math.max(1.92, space() - .4)); S.fired = true; ent.visible = true; kick = 1; ent.rotation.set(0, Math.atan2(-dir.x, -dir.z), 0); actor?.reset('scare');
      audio.scare(); player.addShake(calm ? .3 : 1.3); try { navigator.vibrate?.([120, 40, 160]); } catch (_) {} lights.override = 15;
    }
    if (!S.fired) return;
    const e = t - DARK, run = Math.min(1, e / RUN), sm = THREE.MathUtils.smoothstep;
    if (!S.cut) {
      const d = THREE.MathUtils.lerp(S.from, 1.92, run ** 0.7) - 0.1 * sm(e, SWING, CUT + .05); ent.position.set(camera.position.x + dir.x * d, -0.04, camera.position.z + dir.z * d); ent.rotation.x = 0.05 * run;
      if (actor) actor.state.strike = .5 * Math.min(1, Math.max(0, (e - SWING) / (CUT - SWING))); actor?.update(dt, 'scare');
      kick = Math.max(0, kick - dt * 5.5); camera.fov = baseFov() + (calm ? 0 : kick * 18); camera.updateProjectionMatrix();
      lights.override = e < 0.16 ? 15 : (Math.sin(e * 74) > -0.55 ? 11 : 3);
      // invece di colpire, il fendente rallenta e comincia il duello
      if (eclisse?.ready && !S.eclTried && e >= SWING && e < CUT) { S.eclTried = true; eclisse.begin({ ent, actor, dir }); return; }
      if (e >= CUT - .13 && !S.swung) { S.swung = true; audio.sword?.('cut'); }
      if (e >= CUT) { S.cut = true; lights.override = 9; player.addShake(calm ? 0 : .5); try { navigator.vibrate?.(200); } catch (_) {} if (bladeCut.available) bladeCut.start(calm); else S.dead(); }
    } else if (!S.black) {   // lo schermo e' gia' diviso ma la scena va avanti: il fendente finisce la sua corsa, lei si raddrizza e ti guarda cadere
      const c = e - CUT; bladeCut.t = c; const d = 1.82 - .1 * sm(c, .2, 1); ent.position.x = camera.position.x + dir.x * d; ent.position.z = camera.position.z + dir.z * d;
      if (actor) { actor.state.strike = .5 + c; actor.update(dt, 'scare'); }
      kick = Math.max(0, kick - dt * 5.5); camera.fov = baseFov() + (calm ? 0 : kick * 18); camera.updateProjectionMatrix(); lights.override = 9 + (calm ? 0 : 1.6 * Math.sin(e * 43)); if (e >= BLACK) S.dead();
    }
    if (S.black && e > BLACK + 1.1 && !S.done) { S.done = true; S.active = veiled = false; camera.fov = baseFov(); camera.updateProjectionMatrix(); finish(S.text || (S.kind === 'behind' ? 'ti sei girato.' : 'non ti sei girato.'), true); }
  };
  const eclisseStep = (dt) => {
    const result = eclisse.update(dt); if (eclisse.dark) veil(true); if (!result) return;
    if (result === 'fallito') {   // il tempo riparte: il fendente riprende da dove era arrivato e finisce come sempre
      eclisse.end(); S.t = DARK + SWING + (CUT - SWING) * THREE.MathUtils.clamp(actor.state.strike / .5, 0, 1); return;
    }
    // riuscito: la katana e' rimasta tua e lei non colpisce. Quello che c'era dietro la maschera ti ha tirato dentro: buio, poi il risveglio
    S.cut = S.swung = true; S.t = DARK + BLACK; S.dead(false);
  };
  S.dead = (words = true) => { S.black = true; veil(true); eclisse?.end(); bladeCut.stop(); ent.visible = false; actor?.stop(); lights.override = 0; audio.cut(0.03); if (words) say?.('ti porto via.', 1100, 'urgent'); };
  S.abort = () => {
    if (!S.active) return;
    veil(false); eclisse?.end(); bladeCut.stop(); S.active = false; S.fired = S.cut = S.done = false; S.t = 0; kick = 0; ent.visible = false; actor?.stop();
    camera.fov = baseFov(); camera.updateProjectionMatrix(); lights.override = null; player.frozen = false;
  };
  return S;
}

