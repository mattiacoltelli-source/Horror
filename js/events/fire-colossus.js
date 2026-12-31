// IL COLOSSO DEL VILLAGGIO BRUCIATO. Quindici secondi dopo che il boia e' svanito nel fumo, la casa in fondo alla piazzetta esplode e dalle macerie
// si alza il colosso di fuoco. Si raddrizza, il petto si apre e ti guarda; poi si protende, e una vampata corre per la via e ti riporta nel tunnel.
// Come il visitatore del pianeta (cosmic-visitor.js), ma qui il congedo e' il fuoco. ?colosso=0 lo toglie. Le fasi sono in secondi dallo scoppio.
import * as THREE from 'three';
import { createColosso } from '../world/colosso.js';
import { createCasaVicina, FALLS } from '../world/casa-vicina.js';
import { RISEN } from '../world/colosso-nascita.js';
import { createColossoVoice } from '../audio/colosso.js';

export const COLOSSUS_ON = new URLSearchParams(globalThis.location?.search ?? '').get('colosso') !== '0';
const { smoothstep: ss, lerp, clamp } = THREE.MathUtils;
export const WAIT = 15;   // dalla scomparsa del boia allo scoppio
const AT = { x: 52.7, z: -1.3 }, UP = RISEN, OPEN = 9.2, REACH = 13.2, STRIKE = 15.8, HIT = 1.05, SAFE = 37.5;   // dove; in piedi, il petto si apre, si protende, parte la vampata; quanto ci mette ad arrivare; fin dove lo scoppio spinge chi e' vicino

export function createFireColossus({ parent, town, player, audio, low, move }) {
  const reduced = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const C = createColosso({ parent, low, reduced }), voice = createColossoVoice(() => audio.bus?.());
  C.group.position.set(AT.x, 0, AT.z); C.group.rotation.y = -Math.PI / 2;
  const crollo = createCasaVicina(town.casa.beside); town.casa.beside.parent.add(crollo.group);
  const E = { body: C, crollo, ready: C.ready, state: 'attesa', wait: 0, t: 0, expelled: false }, wave = C.flameSet(low ? 20 : 32), HP = 6, dust = C.flameSet((low ? 9 : 16) + HP), eye = new THREE.Vector3();
  let light = null, froze = false, hitX = 0, from = null, turned = 0, fade = null;
  const cover = () => fade ||= (() => { const d = document.createElement('div'); d.id = 'colossofade'; d.style.cssText = 'position:fixed;inset:0;z-index:61;background:#000;opacity:0;pointer-events:none'; document.body.appendChild(d); return d; })();
  const house = (fallen) => { town.casa.intact.visible = !fallen; town.casa.fallen.visible = fallen; };
  const calm = () => { C.show(false); C.base = -16; C.birth = Infinity; wave.mesh.visible = dust.mesh.visible = false; house(false); crollo.show(false); crollo.at(-1); town.glow = 0; if (light) { town.giveBack(light); light = null; } voice.stop(); if (froze) { player.frozen = false; froze = false; } from = null; turned = 0; };
  calm();

  const burst = () => {
    E.state = 'fuori'; E.t = 0; E.roared = E.second = E.swept = E.struck = false; C.birth = 0; E.hits = E.groans = E.falls = 0; crollo.show(true); C.set({ power: 0, curl: 0, lean: 0, reach: 0, open: 0, heat: 1, gain: 1 }); C.show(true); C.blast = 0; light ??= town.borrow();
    from = player.pos.x > SAFE ? [player.pos.x, player.pos.z] : null; voice.blast(); player.addShake?.(1.15); try { navigator.vibrate?.([60, 40, 160]); } catch (_) {}
  };
  // lo sguardo viene accompagnato verso di lui: piano, e solo finche' non lo si e' visto
  const turn = (dt, k, pitch) => {
    const want = Math.atan2(-(AT.x - player.pos.x), -(AT.z - player.pos.z)), d = Math.atan2(Math.sin(want - player.yaw), Math.cos(want - player.yaw)), a = 1 - Math.exp(-dt * k);
    player.yaw += d * a; player.pitch += (pitch - player.pitch) * a; return Math.abs(d);
  };
  // lo scoppio: palle di fuoco e fumo nero che si gonfiano dove c'era la casa e la nascondono mentre sparisce
  const boom = (t) => {
    const n = wave.n; wave.mesh.visible = true;
    for (let i = 0; i < n; i++) { const a = i * 2.4, s = (i * .618) % 1, d = (.6 + 3.6 * s) * (1 - Math.exp(-t * 3.2)), life = 1.5 + 1.9 * ((i * .37) % 1), k = clamp(t / life, 0, 1), size = (1.6 + 3.2 * s) * (.35 + .9 * Math.sqrt(k)) * 1.5; wave.put(i, AT.x - 2.2 + Math.cos(a) * d * .7 - 1.4 * s, 1.6 + s * 5.4 + t * (1.6 + 2.2 * s), AT.z + Math.sin(a) * d * 1.15, size, size * 2, ss(t, 0, .06) * (1 - k * k), 1, 0, (.55 + .42 * ((i * .73) % 1)) * Math.exp(-t * (.7 + s * .7)) + .10); }
    wave.flush();
  };
  // terra e brace: un anello basso che ribolle attorno al cratere mentre esce, e uno sbuffo dove ogni tentacolo si abbatte
  const stir = (t) => {
    const n = dust.n, hits = C.nascita.slams, on = t > .8 && t < UP + 1.6; dust.mesh.visible = on; if (!on) return; const ring = n - 6 - HP, k = ss(t, .8, 2.2) * (1 - ss(t, UP - 1.4, UP + 1.4));
    for (let i = 0; i < ring; i++) { const a = (i + .5) / ring * Math.PI - Math.PI / 2, s = (i * .618) % 1, q = (t * (.16 + .08 * s) + s) % 1; dust.put(i, AT.x - Math.cos(a) * (3.0 + 1.2 * q), .5 + q * 1.5, AT.z + Math.sin(a) * (4.6 + q), 1.5 + 1.3 * q, 2.0 + 2.0 * q, k * .55 * Math.sin(q * Math.PI), 1, 0, .34 * (1 - q) + .12); }
    for (let j = 0; j < 6; j++) { const h = hits[Math.max(0, E.hits - 1 - (j >> 1))], w = t - h.at, s = j % 2, live = E.hits > (j >> 1) && w < 1.5; dust.put(ring + j, h.p.x - .3 - w * .5, h.p.y + .1 + w * (.8 + s * .7), h.p.z + (s - .5) * (.5 + w * 1.6), .7 + w * 1.6, 1.2 + w * 2.4, live ? ss(w, 0, .05) * (1 - w / 1.5) * .9 : 0, 1, 0, .62 * Math.exp(-w * 3) + .10); }
    // la polvere della casa accanto, a ogni crollo
    for (let j = 0; j < HP; j++) { const f = FALLS[Math.max(0, E.falls - 1 - Math.floor(j / 3))], w = t - f, s = (j * .618) % 1, live = E.falls > Math.floor(j / 3) && w < 2.6; dust.put(ring + 6 + j, 50.4 - s * 1.6 - w * .5, 1.4 + (j % 3) * 1.7 + w * .5, -5.2 - (j % 3) * .9, 1.6 + w * 1.5, 2.8 + w * 2.4, live ? ss(w, 0, .25) * (1 - w / 2.6) * .85 : 0, 1, 0, .20); }
    dust.flush();
  };
  // la vampata: una nube di fuoco che rotola per la via, alta come le case basse, con il fumo che la precede; arriva addosso e ti inghiotte
  const surge = (t) => {
    const n = wave.n, k = clamp(t / HIT, 0, 1.35), front = lerp(AT.x - 4, player.pos.x - 1.2, k * k * (1.55 - .55 * Math.min(k, 1))); wave.mesh.visible = true;
    for (let i = 0; i < n; i++) {   // i primi sono in fondo: si disegnano dal piu' lontano al piu' vicino
      const u = i / (n - 1), s = (i * .618) % 1, v = (i * .414 + .2) % 1, deep = (1 - u) * (3 + 5.5 * Math.min(1, k)), roll = t * 2.6 + i * 1.9, size = (1.5 + 1.5 * v) * (.55 + .55 * Math.min(1, k) + .25 * (1 - u));
      wave.put(i, front + deep + Math.cos(roll) * .35, .55 + v * (1.2 + 2.6 * Math.min(1, k)) * (1 - .35 * u) + Math.sin(roll) * .3, lerp(AT.z, player.pos.z, Math.min(1, k)) + (s - .5) * lerp(8, 6.2, Math.min(1, k)), size * 1.25, size * 2.1, Math.min(1, t * 5), 1, front * .8, .30 + .52 * ((i * .73) % 1), i % 9 === 4 ? .8 : 0);
    }
    wave.flush();
  };

  Object.assign(E, {
    reset() { calm(); E.state = 'attesa'; E.t = 0; E.wait = 0; E.expelled = false; },
    // tutto acceso per un disegno solo: texture e shader pronti durante il caricamento
    warm(v) { if (!C.ok) return; if (v) { C.show(true); C.base = 0; C.birth = Infinity; C.blast = 1; C.fires = C.blaze = C.smoke = 1; wave.mesh.visible = dust.mesh.visible = true; town.casa.fallen.visible = true; crollo.show(true); C.set({ open: 1 }); } else { C.set({ open: 0 }); calm(); } },
    // gone = da quanto il boia non si vede piu' (null: e' ancora li')
    update(dt, camera, on, gone) {
      if (!C.ok || !on || dt <= 0) { if (C.group.visible) C.update(dt, camera); return; }
      if (E.state === 'attesa') {
        if (gone === null) return; E.wait = gone;
        // gli ultimi secondi: la terra trema, le finestre di quella casa si accendono
        const k = ss(E.wait, WAIT - 6, WAIT); town.glow = k * k * .30; if (k > 0) { voice.level(k * k, k * .25); light ??= town.borrow(); if (light) { light.position.set(AT.x - 4.2, 2.2, AT.z); light.color.set(0xff3208); light.distance = 17; light.intensity = k * k * 95 * (.75 + .25 * Math.sin(E.wait * 23) * Math.sin(E.wait * 9.1)); } if (Math.random() < dt * 2.2 * k) player.addShake?.(.16 + .2 * k); }
        if (E.wait >= WAIT) burst(); return;
      }
      E.t += dt; const t = E.t; eye.copy(camera.position);
      if (C.blast >= 0) C.blast = t; if (t > .16) house(true);
      if (t < 3.4) boom(t); else if (t < STRIKE) wave.mesh.visible = false;
      // esce arrampicandosi (colosso-nascita.js): qui si sentono i colpi e lo sforzo
      C.birth = t; const u = clamp(t / UP, 0, 1), up = clamp(1 + C.base / 15.9, 0, 1), effort = C.nascita.effort(t), hits = C.nascita.slams;
      while (E.hits < hits.length && t >= hits[E.hits].at) { const k = 1 - E.hits * .08; E.hits++; voice.slam(k); player.addShake?.(.75 * k); try { navigator.vibrate?.(45); } catch (_) {} }
      if (Math.random() < dt * 5 * effort) player.addShake?.(.2); stir(t);
      crollo.at(t); crollo.stay.rotation.x = -.018 * ss(t, 2.2, 7.6) + .004 * Math.sin(t * 34) * Math.max(...FALLS.map((f) => (t > f ? Math.exp((f - t) * 3) : 0)));
      if (E.falls < FALLS.length && t > FALLS[E.falls]) { voice.crumble([1, .8, .6, 1][E.falls]); player.addShake?.(.3); E.falls++; }
      if (E.groans < 2 && t > [2.75, 5.45][E.groans]) { voice.roar([1.5, 2.1][E.groans], [.26, .4][E.groans]); E.groans++; }
      const open = ss(t, OPEN, OPEN + 1.1), rage = Math.max(.7 * open * (1 - .45 * ss(t, OPEN + 2.4, REACH)), ss(t, REACH, STRIKE)), r = ss(t, REACH, STRIKE - .3);
      C.set({ open: open * (1 + .05 * Math.sin(t * 3)) + .12 * ss(t, STRIKE - .5, STRIKE), power: rage, lean: .35 * open + .75 * r, reach: r, heat: 1 - ss(t, 1.5, OPEN + 1.5), gain: lerp(1.15, 1, ss(t, 2, OPEN)) + .5 * ss(t, STRIKE - .6, STRIKE) });
      const lit = ss(t, OPEN - .5, OPEN + .5);   // basse mentre si arrampica (si vedono le braccia); divampano col ruggito
      C.fires = ss(t, 0, .25) * lerp(lerp(1.35, .30, ss(t, 1.2, 2.4)), .8, lit); C.blaze = lerp(.30 * ss(t, 1.2, 3), 1, lit); C.smoke = ss(t, .1, 2.5);
      const yaw = Math.atan2(player.pos.x - AT.x, player.pos.z - AT.z); C.group.rotation.y += Math.atan2(Math.sin(yaw - C.group.rotation.y), Math.cos(yaw - C.group.rotation.y)) * (1 - Math.exp(-dt * .8));
      if (!E.roared && t > OPEN) { E.roared = true; voice.roar(3.6, .95); player.addShake?.(.8); audio.swell?.(2.5, .5); try { navigator.vibrate?.(300); } catch (_) {} }
      if (!E.second && t > REACH) { E.second = true; voice.roar(2.4, .6); audio.swell?.(2.6, .7); }
      // la sua luce sulle case, sul selciato, nella foschia
      const flick = .88 + .08 * Math.sin(t * 13) * Math.sin(t * 5.3) + .06 * Math.sin(t * 31), g = Math.max(1.25 * Math.exp(-t * 2.2), ss(t, .1, UP) * (.72 + .28 * rage)); town.glow = Math.min(1.2, g * flick);
      if (light) { light.position.set(AT.x - 5.2, lerp(2.2, 6.5, up), AT.z); light.color.set(0xff4210); light.distance = 40; light.intensity = 260 * g * flick; }
      voice.level(.35 + .65 * (1 - u) + .4 * rage, .45 + .4 * rage);
      if (from) {   // lo spostamento d'aria: chi era sotto la casa finisce in mezzo alla piazza
        const k = 1 - Math.pow(1 - clamp(t / 1.1, 0, 1), 3), [nx, nz] = move(lerp(from[0], SAFE, k), lerp(from[1], clamp(from[1], -2.4, 2.4), k), player.pos.x, player.pos.z); player.pos.x = nx; player.pos.z = nz; if (t > 1.1) from = null;
      }
      const dist = AT.x - player.pos.x, look = clamp(Math.atan2(5.4, dist), .12, .42);
      if (turned < 1 && t > .15) { const d = turn(dt, 2.6 * (1 - turned), look * .8); if (d < .12) turned += dt * .5; if (t > 4) turned = 1; }
      if (t > STRIKE - .7) { if (!froze) { froze = !player.frozen; player.frozen = true; } turn(dt, 4, look * .7); }
      if (t > STRIKE) {
        const w = t - STRIKE; if (!E.swept) { E.swept = true; hitX = player.pos.x; voice.whoosh(); player.addShake?.(.6); }
        surge(w); town.glow = Math.max(town.glow, 1 + .4 * ss(w, 0, HIT));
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
