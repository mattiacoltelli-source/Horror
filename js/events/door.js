// EVENTO 4 — La porta + sala oltre il portone + EVENTO 5.
// Il portone si spalanca contro il giocatore. Dietro: buio. Poi una luce lontana mostra una folla di sagome ferme che ti fissa.
// Tre apparizioni, due avvicinamenti nel buio. Infine il respiro, «non guardare dietro.» e la scelta.
import * as THREE from 'three';
import { rgbPulse } from '../ui/rgbshift.js';
import { P } from '../personal.js';
import { ROOM_LINES } from '../narrative-copy.js';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';
import { Z_END, DOOR } from '../world/tunnel.js';
import { loadAgnese, createAgnesePresence } from '../world/agnese-presence.js';
import { mountMask } from '../world/agnese-mask.js';

export function createDoorEvent({ scene, player, audio, lights, instab, say, camera, hall, onHallDone, portal = null }) {   // portal: evento del portale (solo versione Alice); null = folla originale
  const E = { state: 'idle', t: 0, ended: false, loaded: false }; let drone = null, pressure = null;
  const grp = new THREE.Group(); grp.position.set(0, 0, Z_END + 0.06); scene.add(grp);
  let left = null, right = null;

  E.ready = new Promise(resolve => new GLTFLoader().load('assets/models/door.glb', (g) => {
    const m = g.scene; m.traverse((o) => { if (o.isMesh && o.material) { o.material.envMapIntensity = 0.5; o.material.side = THREE.DoubleSide; } });   // visibile anche dal lato interno (prima, da dentro, spariva)
    grp.add(m); E.loaded = true;
    left = m.getObjectByName('large_castle_door_left'); right = m.getObjectByName('large_castle_door_right');
    left?.rotation.set(0, 0, 0); right?.rotation.set(0, 0, 0);   // chiuso
    resolve();
  }, undefined, (e) => { console.warn('door.glb', e); resolve(); }));

  // SE TI GIRI: davanti al portone c'e' suor Agnese, con la maschera d'acciaio (prima: una sagoma tutta nera, che resta come riserva o con ?dietro=sagoma)
  const nun = new THREE.Group(); nun.visible = false; nun.name = 'agnese-alle-spalle'; scene.add(nun); let sister = null, sisterLoad = null; E.nun = nun;
  E.prepareNun = () => sisterLoad ??= new URLSearchParams(globalThis.location?.search ?? '').get('dietro') === 'sagoma' ? Promise.resolve([]) : loadAgnese().then(async (g) => {
    const m = g.scene; await mountMask(m); m.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; for (const mt of [].concat(o.material)) mt.envMapIntensity = .15; } });
    m.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(m), c = b.getCenter(tmp), k = 1.95 / Math.max(.001, b.max.y - b.min.y); m.scale.setScalar(k); m.position.set(-c.x * k, -b.min.y * k, -c.z * k); nun.add(m);
    sister = createAgnesePresence({ root: m, animations: g.animations, container: nun, view: camera, audio }); sister.stop(); return [nun];
  }).catch((e) => { console.warn('Agnese nella sala non disponibile, resta la sagoma', e); return []; });

  let breath = null, openT = 0;
  const doorPos = new THREE.Vector3(0, 1.4, Z_END);
  const tmp = new THREE.Vector3();
  const angle = (t) => {
    const a = 1.9 * (1 - Math.exp(-t * 16));
    const b = t > 0.28 ? 0.2 * Math.exp(-(t - 0.28) * 7) * Math.abs(Math.sin((t - 0.28) * 15)) : 0;
    return Math.max(0, a - b);
  };
  // Nei passaggi a tempo si conserva la frazione avanzata: gli FPS bassi non aggiungono attese a ogni fase.
  const go = (st, duration) => { E.state = st; E.t = duration == null ? 0 : Math.max(0, E.t - duration); };
  const TIMING = { burst: 1.2, reveal: 1, warning: 0.6, turn: 0.8, choice: 8.5, breath: 8 };
  // fasi della folla: [distanza, durata luce accesa, durata buio dopo]
  const PHASES = [{ d: 26, hold: 7, dark: 0.7 }, { d: 14, hold: 2.4, dark: 0.7 }, { d: 7.5, hold: 1.5, dark: 0.7 }];   // la prima nota resta leggibile; poi il ritmo accelera
  let ph = 0;

  E.update = (dt) => {
    if (E.state === 'over') stopPressure();
    const pz = player.pos.z; E.t += dt;
    // il portone si richiude alle tue spalle appena sei dentro la sala (come le altre porte: dietro non si torna)
    if (!E.shut && E.curA != null && pz < Z_END - 1.3 && E.state !== 'burst' && E.state !== 'hush' && E.state !== 'idle') { E.shut = true; E.shutT = 0; player.zMax = Z_END - 0.55; audio.doorBang(doorPos, 0.9); player.addShake(0.5); instab.push(0.7, 4); }
    if (E.shut && E.shutT < 1) {
      E.shutT += dt * 2.2; const k = Math.min(1, E.shutT), a = E.curA * (1 - k * k) + (k > 0.85 ? 0.08 * Math.sin((k - 0.85) * 40) * (1 - k) : 0);
      if (left) left.rotation.y = -Math.max(0, a); if (right) right.rotation.y = Math.max(0, a);
    }
    switch (E.state) {
      case 'idle':
        if (pz < Z_END + 13) { go('hush'); audio.duck(0.25, 4); E.prepareNun(); }
        break;
      case 'hush':
        if (pz < Z_END + 6.5) audio.duck(0.04, 1.2);
        if (pz < Z_END + 5.2 && E.t > 2) {
          go('burst'); openT = 0; audio.doorBang(doorPos, 1); audio.duck(0.12, 0.2); player.addShake(1.1);
          player.zMin = Z_END - 2.4; lights.lamp(3, 'flicker', 1.4); lights.torchStutter(0.5); instab.set(0.8, 10);
          hall?.enable(); hall?.setDist(PHASES[0].d);
          if (portal) { say(ROOM_LINES.hall.join('\n'), 6000, 'note'); rgbPulse(1); }   // versione con il portale: la nota si legge nel buio dopo il colpo, prima che il portale si apra
        }
        break;
      case 'burst': {
        openT += dt; const a = angle(openT);
        if (left) left.rotation.y = -a; if (right) right.rotation.y = a; E.curA = a;
        if (E.t > TIMING.burst) go('void', TIMING.burst);
        break;
      }
      case 'void':
        // buio e silenzio: ti aspetti qualcosa
        if (portal && E.t > TIMING.reveal) { go('portal', TIMING.reveal); instab.set(0.5, 8); portal.start(); break; }
        if (E.t > TIMING.reveal) { ph = 0; go('lit', TIMING.reveal); pressure ??= audio.hallPressure?.(); reveal(); say(ROOM_LINES.hall.join('\n'), 6000, 'note'); rgbPulse(1); drone ??= audio.crowdDrone(0.28, { gaps: false }); drone?.setLevel(0.28, 0.6); }
        break;
      case 'portal':
        // versione Alice: il portale si apre e le creature di fumo invadono la sala; poi si prosegue come nella versione normale (respiro, «non guardare dietro.»)
        instab.set(0.45 + 0.5 * Math.min(1, portal.energy || 0), 6);
        if (portal.done) { go('choice'); audio.duck(0, 0.05); hall?.lightDim?.(); startBreath(); }
        break;
      case 'lit': {
        // la sala è illuminata: in fondo, file di sagome ferme che ti fissano
        const P = PHASES[ph];
        if (E.t > P.hold) {
          go('dark', P.hold); hall?.lightOff(); lights.torchKill(P.dark - 0.4, 0.04); audio.duck(0, 0.05);
          if (ph < 2) {
            drone?.setLevel(0, 0.015);
            if (pressure) pressure.rush(Z_END - P.d, Z_END - PHASES[ph + 1].d, Math.max(0.08, P.dark - E.t));
            else audio.shuffle(P.dark, 0.55);
          } else { stopPressure(); drone?.setLevel(0, 0.08); }
          instab.push(0.9, 4);
        }
        break;
      }
      case 'dark': {
        const P = PHASES[ph];
        // mentre sei al buio si avvicinano (non lo vedi: lo senti)
        if (E.t > P.dark) {
          ph++;
          if (ph >= PHASES.length) { go('choice', P.dark); stopPressure(); drone?.setLevel(0.08, 0.5); hall?.lightDim?.(); startBreath(); }
          else { hall?.setDist(PHASES[ph].d); go('lit', P.dark); reveal(); drone?.setLevel(0.28 + 0.06 * ph, 0.12); }
        }
        break;
      }
      case 'choice': {
        // il respiro si avvicina da dietro; «non guardare dietro.»: voltarsi o no
        if (breath) {
          const k = Math.min(1, E.t / TIMING.breath), e = k * k;
          const back = tmp.copy(player.forward).multiplyScalar(-1.4).add(camera.position); back.y = 1.35;
          breath.setPos(THREE.MathUtils.lerp(0, back.x, e), 1.3, THREE.MathUtils.lerp(Z_END - 3, back.z, e)); breath.setLevel(0.5 + 0.9 * e, 0.8);
        }
        if (E.t > TIMING.warning && !E.said) { E.said = true; say(P ? 'non guardare dietro, ' + P.name + '.' : 'non guardare dietro.', 5500, 'urgent'); instab.push(1, 10); }
        if (E.t > 5 && !E.torch) { E.torch = true; lights.torchKill(1.2, 0.08); }
        if (E.t > TIMING.turn && E.said && player.forward.z > 0.1) { E.turnT = (E.turnT || 0) + dt; if (E.turnT > 0.12) { go('turned'); drone?.stop(0.5); drone = null; breath?.stop(); breath = null; audio.duck(0, 0.05); showShade(); } } else E.turnT = 0;
        if (E.t > TIMING.choice) { go('ignored', TIMING.choice); drone?.stop(0.5); drone = null; }
        break;
      }
      case 'turned':
        // ti sei girato: davanti al portone chiuso, a due passi, suor Agnese è ferma e ti guarda da dietro la maschera.
        // La luce balbetta, poi si spegne un istante: quando torna non c'è più.
        if (!E.turnBeat) { E.turnBeat = true; lights.torchStutter(sister ? 0.45 : 1.0); audio.whisper(1.4, 0.3); player.addShake(0.35); instab.set(1, 8); }
        if (nun.visible) { player.zMax = Math.max(Z_END - 1.75, player.zMax - dt * 6); player.pos.z = Math.min(player.pos.z, player.zMax); sister.update(dt, 'watch'); if (!E.fl) lights.override = 9 * (Math.sin(E.t * 61) + Math.sin(E.t * 23) > -1.2 + .9 * (E.t < .45) ? 1 : .25); }   // zMax: se le sei addosso arretri di un passo. Luce fioca: esce dal buio, non e' in vetrina
        if (E.t > SEEN && !E.fl) { E.fl = true; if (sister) lights.override = null; lights.torchKill(0.9, 0); }
        if (E.t > SEEN + 0.1) { if (shade) shade.visible = false; if (nun.visible) { nun.visible = false; sister.stop(); player.zMax = Z_END - 0.55; } }
        if (E.t > SEEN + 2.1) { go('over'); audio.duck(0.2, 1); onHallDone?.(true); }
        break;
      case 'ignored':
        // hai tirato dritto: il respiro è sul collo, la torcia muore
        if (E.t === 0 || !E.k) { E.k = true; breath?.setLevel(1.6, 0.3); lights.torchKill(4, 0.1); instab.set(1, 8); }
        if (E.t > 3.6) { go('over'); breath?.stop(); breath = null; audio.duck(0.2, 1); onHallDone?.(false); }
        break;
    }
    pressure?.update();
  };

  function lightOn() { hall?.lightOn(); audio.lightOn(); instab.set(0.3 + ph * 0.25, 8); }
  let shade = null, SEEN = 1.5;   // SEEN: per quanto la vedi prima che la torcia muoia
  function showShade() {
    if (sister) { SEEN = 2.6; nun.position.set(camera.position.x - 0.12, 0, Z_END - 0.5); nun.rotation.y = Math.atan2(camera.position.x - nun.position.x, camera.position.z - nun.position.z); nun.visible = true; sister.reset('watch'); return; }
    SEEN = 1.5; if (!shade) { shade = hall.silhouette(3); scene.add(shade); } const f = camera.position; shade.position.set(camera.position.x - 0.35, 0, Z_END - 0.45); shade.rotation.y = Math.PI - 0.15; shade.visible = true; }
  function stopPressure() { pressure?.stop(); pressure = null; }
  // Rintocco e nuova posizione scattano nello stesso aggiornamento visivo.
  function reveal() { lightOn(); if (pressure) pressure.setStage(ph, Z_END - PHASES[ph].d); else audio.bell?.(0.2); }
  function startBreath() { E.torch = false; E.said = false; E.k = false; E.fl = false; E.turnBeat = false; E.turnT = 0; breath = audio.breath(); breath?.setPos(0, 1.3, Z_END - 3); breath?.setLevel(0.5, 1.2); }
  E.getPh = () => ph;
  return E;
}
