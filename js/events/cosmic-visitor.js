// L'entita' cosmica sul pianeta oltre la porta laterale del tunnel: alta 2,45 m veri, lontana e quasi sempre in ombra (deve restare il dubbio).
// Sul pendio la ghiaia si spacca, lei esce dalla lava: una sagoma nera con i rivoli incandescenti addosso. Sale, plana in cielo; infine apre le braccia
// e il buco nero nel petto inghiotte la luce: e' il motivo dello sfarfallio e del buio che seguono. Niente fumo, niente dissolvenze.
import * as THREE from 'three';
import { PKEY } from '../personal.js';
import { createCosmicEntity } from '../world/cosmic-entity.js';
import { createLavaRift } from '../world/lava-rift.js';

const q = new URLSearchParams(globalThis.location?.search ?? '');
export const VISITOR_ON = q.get('entita') !== '0' && (PKEY === 'alice' || q.get('entita') === '1');
const SIZE = 1.02, AHEAD = 24.1, FAR = 17;                                       // 2,40 m il modello; metri dalla soglia alla spaccatura; distanza in volo da chi guarda
const CRACK = .6, RISE = 2.2, OUT = 10.6, FLY = 12, STAY = 18.4, DEVOUR = 3.4;   // secondi dall'ingresso; durata del pasto
const { clamp, lerp, smoothstep } = THREE.MathUtils;

export function createCosmicVisitor({ parent, terrain, x, z, player, camera, audio, instab }) {
  const reduced = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches, low = !!globalThis.__lowQ;
  const E = createCosmicEntity({ parent, quality: low ? 'low' : 'high', reduced }), V = { entity: E, on: false, t: 0, step: 0, eat: -1, light: .85 };
  const R = V.rift = createLavaRift({ parent, terrain, x: x + AHEAD, z, noise: E.noise, low });
  E.aura.visible = E.rings.visible = false; E.whole(true); E.group.scale.setScalar(SIZE); E.group.rotation.order = 'YXZ';
  const at = new THREE.Vector3(), was = new THREE.Vector3(), vel = new THREE.Vector3(), pivot = new THREE.Vector3(), rot = { yaw: -Math.PI / 2, pitch: 0, roll: 0 }, MID = 1.3 * SIZE;   // si muove attorno al bacino, non ai piedi
  let hoverX = 0;
  const place = (dt, first) => {
    const t = V.t, up = smoothstep(t, RISE, OUT), fly = smoothstep(t, OUT - 1.4, OUT + 4.6), k = V.eat < 0 ? 0 : smoothstep(V.eat, 0, DEVOUR), g = reduced ? .35 : 1, a = Math.max(0, t - OUT + 1.4);
    // salita: lenta finche' e' nella lava, poi si stacca e accelera appena; volo: a FAR metri da chi guarda
    const goalX = clamp(player.pos.x + FAR - k * 1.6, 21, 31); hoverX = first ? goalX : hoverX + (goalX - hoverX) * (1 - Math.exp(-dt * .7));
    const lift = lerp(-3.05, 4.1, up * .86 + .14 * smoothstep(t, RISE, OUT * .62));
    at.set(lerp(R.x, hoverX, fly), R.y + lift + fly * (.35 + .42 * g * Math.sin(a * .62)) * (1 - k * .5) - k * .35, R.z + fly * (1 - k) * g * 2.3 * Math.sin(a * .47));
    if (first) was.copy(at); if (dt > 0) { const s = 1 - Math.exp(-dt * 3); vel.x += ((at.x - was.x) / dt - vel.x) * s; vel.y += ((at.y - was.y) / dt - vel.y) * s; vel.z += ((at.z - was.z) / dt - vel.z) * s; } if (first) vel.set(0, 0, 0); was.copy(at);
    // si inclina dove va: busto avanti quando viene verso di te, rollio nelle virate
    const face = Math.atan2(player.pos.x - at.x, player.pos.z - at.z), s = first ? 1 : 1 - Math.exp(-dt * 2.2);
    rot.yaw = face + clamp(vel.z * .16, -.3, .3) * (1 - k); rot.pitch += (clamp(.05 + Math.max(0, -vel.x) * .20, .05, .42) * (1 - k) + .16 * k - rot.pitch) * s; rot.roll += (clamp(vel.z * .34, -.38, .38) * (1 - k) - rot.roll) * s;
    E.group.rotation.set(rot.pitch, rot.yaw, rot.roll); pivot.set(0, MID, 0).applyEuler(E.group.rotation); E.group.position.set(at.x - pivot.x, at.y + MID - pivot.y, at.z - pivot.z);
  };
  const rift = (dt) => {
    const t = V.t, open = smoothstep(t, CRACK, RISE + .9) * .92 + .08 * smoothstep(t, RISE, RISE + 2.5), shut = smoothstep(t, OUT - .4, OUT + 6), feet = E.group.position.y - R.y;
    const out = smoothstep(t, RISE + .8, RISE + 1.8), cool = 1 - smoothstep(t, OUT - .5, OUT + 6);
    R.set(open * (1 - shut * .25), smoothstep(t, CRACK, RISE) * (1 - shut * .93), out * cool, smoothstep(t, CRACK + .3, RISE) * (1 - smoothstep(t, OUT - 2, OUT + 1)), E.group.position);
    E.lava(R.y + Math.max(0, feet), cool); R.update(dt, (V.viewH || 900) / (2 * Math.tan(camera.fov * Math.PI / 360)));
  };
  return Object.defineProperties(V, Object.getOwnPropertyDescriptors({
    ready: E.ready, prepare: async (...a) => { await R.prepare(...a); return E.prepare(...a); },
    get busy() { return V.on && V.eat < 0 && V.t < STAY; }, get present() { return V.on && V.step > 0 && V.eat < 0; }, get devouring() { return V.eat >= 0; }, get sated() { return V.eat >= DEVOUR; },
    begin() { V.on = E.status.ready; V.t = 0; V.step = 0; V.eat = -1; V.light = .85; E.power(0); E.show(1, true); E.tuck(1); E.set('sale'); E.snap(); R.set(0, 0, 0, 0); },
    end() { V.on = false; V.step = 0; V.eat = -1; E.setVisible(false); R.set(0, 0, 0, 0); },
    devour() { V.eat = 0; E.set('apre', 1.6); E.power(1); instab?.push?.(.35, 4); player.addShake?.(.35); audio.whisper?.(2.2, .22); },
    update(dt) {
      if (!V.on) return; V.t += dt; V.viewH ??= (globalThis.innerHeight || 800) * 1.2;
      if (V.step === 0 && V.t > CRACK) { V.step = 1; player.addShake?.(.22); audio.swell?.(3.4, .3); }
      if (V.step === 1 && V.t > RISE) { V.step = 2; place(0, true); E.setVisible(true); E.snap(); player.addShake?.(.14); }
      if (V.step === 2 && V.t > OUT - 1.2) { V.step = 3; E.set('vola', .9); audio.whisper?.(1.8, .2); }
      if (V.step === 3 && V.t > FLY + 2.6 && V.eat < 0) { V.step = 4; E.power(.22); }
      if (V.eat >= 0) { V.eat += dt; const k = Math.min(1, V.eat / DEVOUR); V.light = .85 * (1 - .82 * smoothstep(k, .12, 1)) + .05 * Math.sin(V.eat * 21) * k * (1 - k) * 2; }
      if (E.group.visible) { place(dt); E.tuck(1 - smoothstep(V.t, OUT - 2.2, OUT + 1.2)); E.torch(0); E.dark(lerp(lerp(.05, .24, smoothstep(V.t, OUT - 1, OUT + 5)), .44, V.eat < 0 ? 0 : smoothstep(V.eat, .3, 2.4))); }
      rift(dt); if (E.group.visible) E.update(dt, camera, V.viewH);
    },
  }));
}
