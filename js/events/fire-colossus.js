// IL COLOSSO DEL VILLAGGIO BRUCIATO. Quindici secondi dopo che il boia e' svanito nel fumo, la casa in fondo alla piazzetta esplode e dalle macerie
// si alza il colosso di fuoco. Si raddrizza, il petto si apre e ti guarda; poi si protende, e una vampata corre per la via e ti riporta nel tunnel.
// Come il visitatore del pianeta (cosmic-visitor.js), ma qui il congedo e' il fuoco. ?colosso=0 lo toglie. Le fasi sono in secondi dallo scoppio.
import * as THREE from 'three';
import { createColosso } from '../world/colosso.js';
import { createColossoVoice } from '../audio/colosso.js';

export const COLOSSUS_ON = new URLSearchParams(globalThis.location?.search ?? '').get('colosso') !== '0';
const { smoothstep: ss, lerp, clamp } = THREE.MathUtils;
export const WAIT = 15;   // dalla scomparsa del boia allo scoppio
const AT = { x: 52.7, z: -1.3 }, UP = 6.2, OPEN = 7.6, REACH = 11.6, STRIKE = 14.2, HIT = 1.05, SAFE = 37.5;   // dove; in piedi, il petto si apre, si protende, parte la vampata; quanto ci mette ad arrivare; fin dove lo scoppio spinge chi e' vicino

export function createFireColossus({ parent, town, player, audio, low, move }) {
  const reduced = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const C = createColosso({ parent, fireMap: town.kit.fireMap, low, reduced }), voice = createColossoVoice(() => audio.bus?.());
  C.group.position.set(AT.x, 0, AT.z); C.group.rotation.y = -Math.PI / 2;
  const E = { body: C, ready: C.ready, state: 'attesa', wait: 0, t: 0, expelled: false }, wave = C.flameSet(low ? 14 : 22), heart = new THREE.Vector3(), eye = new THREE.Vector3(), fwd = new THREE.Vector3();
  let light = null, froze = false, hitX = 0, from = null, turned = 0, fade = null;
  const cover = () => fade ||= (() => { const d = document.createElement('div'); d.id = 'colossofade'; d.style.cssText = 'position:fixed;inset:0;z-index:61;background:#000;opacity:0;pointer-events:none'; document.body.appendChild(d); return d; })();
  const house = (fallen) => { town.casa.intact.visible = !fallen; town.casa.fallen.visible = fallen; };
  const calm = () => { C.show(false); C.base = -16; wave.mesh.visible = false; house(false); town.glow = 0; if (light) { town.giveBack(light); light = null; } voice.stop(); if (froze) { player.frozen = false; froze = false; } from = null; turned = 0; };
  calm();

  const burst = () => {
    E.state = 'fuori'; E.t = 0; C.base = -16; C.set({ power: 0, curl: 1, lean: 0, reach: 0, open: 0, heat: 1, gain: 1 }); C.show(true); C.blast = 0; light ??= town.borrow();
    from = player.pos.x > SAFE ? [player.pos.x, player.pos.z] : null; voice.blast(); player.addShake?.(1.15); try { navigator.vibrate?.([60, 40, 160]); } catch (_) {}
  };
  // lo sguardo viene accompagnato verso di lui: piano, e solo finche' non lo si e' visto
  const turn = (dt, k, pitch) => {
    const want = Math.atan2(-(AT.x - player.pos.x), -(AT.z - player.pos.z)), d = Math.atan2(Math.sin(want - player.yaw), Math.cos(want - player.yaw)), a = 1 - Math.exp(-dt * k);
    player.yaw += d * a; player.pitch += (pitch - player.pitch) * a; return Math.abs(d);
  };
  const flames = (t) => {   // la vampata: un fronte largo quanto la via che corre verso chi guarda, poi riempie tutto
    const k = clamp(t / HIT, 0, 1), n = wave.n, x = lerp(AT.x - 3.5, player.pos.x + .9, k * k * (1.6 - .6 * k)), near = ss(t, HIT * .72, HIT + .15); fwd.set(0, 0, -1).applyQuaternion(eyeQ);
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1) - .5, row = i % 3, wide = lerp(9, 4.4, k);
      if (i < 5) { const u = (i - 2) * .62; wave.put(i, eye.x + fwd.x * (1.1 + i * .06) + fwd.z * -u, eye.y - 1.9 + near * .25, eye.z + fwd.z * (1.1 + i * .06) + fwd.x * u, 1.25, 1.2 + 3.4 * near, near * 1.8); continue; }
      wave.put(i, x + row * 1.5 + Math.sin(i * 7.7) * .5, -.15, lerp(AT.z, player.pos.z, k) + s * wide, 1.5 + k * .5, (2.2 + 1.6 * Math.abs(Math.sin(i * 3.3 + t * 5))) * (.5 + .9 * k), Math.min(1, t * 4) * 1.35);
    }
    wave.flush();
  };
  const eyeQ = new THREE.Quaternion();

  Object.assign(E, {
    reset() { calm(); E.state = 'attesa'; E.t = 0; E.wait = 0; E.expelled = false; },
    // tutto acceso per un disegno solo: texture e shader pronti durante il caricamento
    warm(v) { if (!C.ok) return; if (v) { C.show(true); C.base = 0; C.blast = 1; C.fires = C.blaze = C.smoke = 1; wave.mesh.visible = true; town.casa.fallen.visible = true; C.set({ open: 1 }); } else { C.set({ open: 0 }); calm(); } },
    // gone = da quanto il boia non si vede piu' (null: e' ancora li')
    update(dt, camera, on, gone) {
      if (!C.ok || !on || dt <= 0) { if (C.group.visible) C.update(dt, camera); return; }
      if (E.state === 'attesa') {
        if (gone === null) return; E.wait = gone;
        // gli ultimi secondi: la terra trema, le finestre di quella casa si accendono
        const k = ss(E.wait, WAIT - 6, WAIT); town.glow = k * k * .30; if (k > 0) { voice.level(k * k, k * .25); light ??= town.borrow(); if (light) { light.position.set(AT.x - 4.2, 2.2, AT.z); light.color.set(0xff5a14); light.distance = 17; light.intensity = k * k * 95 * (.75 + .25 * Math.sin(E.wait * 23) * Math.sin(E.wait * 9.1)); } if (Math.random() < dt * 2.2 * k) player.addShake?.(.16 + .2 * k); }
        if (E.wait >= WAIT) burst(); return;
      }
      E.t += dt; const t = E.t; eye.copy(camera.position); eyeQ.copy(camera.quaternion);
      if (C.blast >= 0) C.blast = t; if (t > .10) house(true);
      // esce: un primo strappo, poi sale a fatica, e in cima si assesta
      const u = clamp((t - .35) / (UP - .35), 0, 1), up = 1 - Math.pow(1 - u, 2.3), jerk = Math.sin(u * Math.PI * 5) * .05 * u * (1 - u) * 4; C.base = -15.9 * (1 - Math.min(1, up + jerk));
      if (t < UP && Math.random() < dt * 3) player.addShake?.(.28);
      const open = ss(t, OPEN, OPEN + 1.1), rage = Math.max(.7 * open * (1 - .45 * ss(t, OPEN + 2.4, REACH)), ss(t, REACH, STRIKE)), r = ss(t, REACH, STRIKE - .3);
      C.set({ curl: 1 - ss(t, UP - 2.4, OPEN + .6), open: open * (1 + .05 * Math.sin(t * 3)) + .12 * ss(t, STRIKE - .5, STRIKE), power: rage, lean: .35 * open + .75 * r, reach: r, heat: 1 - ss(t, 1.5, OPEN + 1.5), gain: lerp(1.15, 1, ss(t, 2, OPEN)) + .5 * ss(t, STRIKE - .6, STRIKE) });
      C.fires = ss(t, 0, .25) * lerp(1.35, .8, ss(t, 1.5, UP)); C.blaze = ss(t, 1.2, UP); C.smoke = ss(t, .1, 2.5);
      const yaw = Math.atan2(player.pos.x - AT.x, player.pos.z - AT.z); C.group.rotation.y += Math.atan2(Math.sin(yaw - C.group.rotation.y), Math.cos(yaw - C.group.rotation.y)) * (1 - Math.exp(-dt * .8));
      if (!E.roared && t > OPEN) { E.roared = true; voice.roar(3.6, .95); player.addShake?.(.8); audio.swell?.(2.5, .5); try { navigator.vibrate?.(300); } catch (_) {} }
      if (!E.second && t > REACH) { E.second = true; voice.roar(2.4, .6); audio.swell?.(2.6, .7); }
      // la sua luce sulle case, sul selciato, nella foschia
      const flick = .88 + .08 * Math.sin(t * 13) * Math.sin(t * 5.3) + .06 * Math.sin(t * 31), g = Math.max(1.25 * Math.exp(-t * 2.2), ss(t, .1, UP) * (.72 + .28 * rage)); town.glow = Math.min(1.2, g * flick);
      if (light) { light.position.set(AT.x - 5.2, lerp(2.2, 6.5, up), AT.z); light.color.set(0xff6a1c); light.distance = 40; light.intensity = 330 * g * flick; }
      voice.level(.35 + .65 * (1 - u) + .4 * rage, .45 + .4 * rage);
      if (from) {   // lo spostamento d'aria: chi era sotto la casa finisce in mezzo alla piazza
        const k = 1 - Math.pow(1 - clamp(t / 1.1, 0, 1), 3), [nx, nz] = move(lerp(from[0], SAFE, k), lerp(from[1], clamp(from[1], -2.4, 2.4), k), player.pos.x, player.pos.z); player.pos.x = nx; player.pos.z = nz; if (t > 1.1) from = null;
      }
      const dist = AT.x - player.pos.x, look = clamp(Math.atan2(5.4, dist), .12, .42);
      if (turned < 1 && t > .15) { const d = turn(dt, 2.6 * (1 - turned), look * .8); if (d < .12) turned += dt * .5; if (t > 4) turned = 1; }
      if (t > STRIKE - .7) { if (!froze) { froze = !player.frozen; player.frozen = true; } turn(dt, 4, look * .7); }
      if (t > STRIKE) {
        const w = t - STRIKE; if (!E.swept) { E.swept = true; hitX = player.pos.x; voice.whoosh(); player.addShake?.(.6); }
        wave.mesh.visible = true; flames(w); town.glow = Math.max(town.glow, 1 + .4 * ss(w, 0, HIT));
        if (w > HIT) {   // addosso: si vola all'indietro nel fuoco, poi nero
          if (!E.struck) { E.struck = true; audio.scare?.(); player.addShake?.(1.4); const s = cover().style; s.transition = 'opacity .42s ease-in'; s.opacity = '1'; }
          const k = clamp((w - HIT) / .5, 0, 1), [nx, nz] = move(Math.max(27, hitX - 5 * k), player.pos.z, player.pos.x, player.pos.z); if (!reduced) { player.pos.x = nx; player.pos.z = nz; player.pitch += dt * .9; }
        }
        if (w > HIT + 1.0) { E.expelled = true; voice.stop(); const s = cover().style; s.transition = 'opacity 1.5s ease-out .45s'; s.opacity = '0'; }
      }
      C.update(dt, camera);
    },
  });
  return E;
}
