// L'entita' cosmica sul pianeta oltre la porta laterale del tunnel: alta 2,45 m veri, lontana e quasi sempre in ombra (deve restare il dubbio).
// Dalla colata piu' grande salgono scintille, poi lei esce dalla lava: una sagoma nera a testa bassa con i rivoli incandescenti addosso. Sale dritta, lenta, immobile
// come una statua; si ferma in cielo, poi alza la testa di scatto e ti fissa: occhi accesi, tentacoli spalancati alle spalle. Infine apre le braccia
// e il buco nero nel petto inghiotte la luce: e' il motivo dello sfarfallio e del buio che seguono. Niente fumo, niente dissolvenze.
import * as THREE from 'three';
import { createCosmicEntity } from '../world/cosmic-entity.js';
import { PKEY } from '../personal.js';
import { createLavaRift } from '../world/lava-rift.js';

const q = new URLSearchParams(globalThis.location?.search ?? '');
export const VISITOR_ON = q.get('entita') !== '0';
const EAT2 = PKEY === 'alice' || q.get('divora') === '2';   // la seconda versione di 'divora la luce' (labs/entita): per ora solo Alice
const SIZE = 1.35, AHEAD = 31.5, SIDE = .6, TOP = 3.9;                            // scala (piu' lontana, stessa grandezza a schermo); dove sta il cuore della colata grande (cosmic-lava.js); altezza dei piedi sulla lava quando si ferma
const CRACK = .6, RISE = 2.2, OUT = 10.8, LOOK = 12, STAY = 17, DEVOUR = EAT2 ? 4.2 : 3.4;   // secondi dall'ingresso: crepa, uscita, ferma in cielo, sguardo, fine; durata del pasto
const { clamp, lerp, smoothstep } = THREE.MathUtils;

export function createCosmicVisitor({ parent, terrain, x, z, player, camera, audio, instab }) {
  const reduced = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches, low = !!globalThis.__lowQ;
  const E = createCosmicEntity({ parent, quality: low ? 'low' : 'high', reduced, suck: EAT2 }), V = { entity: E, on: false, t: 0, step: 0, eat: -1, light: .85 };
  const R = V.rift = createLavaRift({ parent, terrain, x: x + AHEAD, z: z + SIDE, noise: E.noise, low, showPool: false });   // esce dalla colata che c'e' gia': niente pozza nuova, solo scintille e gocce
  E.aura.visible = E.rings.visible = false; E.whole(true); E.group.scale.setScalar(SIZE); E.group.rotation.order = 'YXZ';
  // una linea retta verso l'alto: nessun ondeggiamento, si volta solo quel tanto che serve per averti sempre davanti
  const place = () => {
    const t = V.t, u = clamp((t - RISE) / (OUT - RISE), 0, 1), up = u < .8 ? u * 1.111 : 1 - (1 - u) * (1 - u) * 2.777, stare = smoothstep(t, LOOK, LOOK + .5);   // velocita' costante, frena solo in cima
    E.group.position.set(R.x, R.y + lerp(-3.05 * SIZE / 1.02, TOP, up), R.z); E.group.rotation.set(.03 + .09 * stare, Math.atan2(player.pos.x - R.x, player.pos.z - R.z), 0);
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
    begin() { V.on = E.status.ready; V.t = 0; V.step = 0; V.eat = -1; V.light = .85; E.power(0); E.show(1, true); E.tuck(1); E.sway(reduced ? 0 : .12); E.gaze(0); E.eyes(0); E.devour(false); E.set('sale'); E.snap(); R.set(0, 0, 0, 0); },
    end() { V.on = false; V.step = 0; V.eat = -1; E.devour(false); E.setVisible(false); R.set(0, 0, 0, 0); },
    devour() { V.eat = 0; E.set('apre', 1.6); E.power(1); if (EAT2) E.devour(true, { eye: player.pos, floor: player.pos.y - 1.62, lava: R }); instab?.push?.(.35, 4); player.addShake?.(.35); audio.whisper?.(2.2, .22); },
    update(dt) {
      if (!V.on) return; V.t += dt; V.viewH ??= (globalThis.innerHeight || 800) * 1.2;
      if (V.step === 0 && V.t > CRACK) { V.step = 1; player.addShake?.(.22); audio.swell?.(3.4, .3); }
      if (V.step === 1 && V.t > RISE) { V.step = 2; place(); E.setVisible(true); E.snap(); player.addShake?.(.14); }
      if (V.step === 2 && V.t > LOOK) { V.step = 3; E.set('incombe', 7); E.gaze(1, 12); player.addShake?.(.3); instab?.push?.(.3, 3); audio.swell?.(1.2, .5); audio.whisper?.(1.8, .24); }
      if (V.step === 3 && V.t > LOOK + 2.2 && V.eat < 0) { V.step = 4; E.power(.22); }
      if (V.eat >= 0) { V.eat += dt; const k = Math.min(1, V.eat / DEVOUR); V.light = .85 * (1 - .82 * smoothstep(k, .12, 1)) + .05 * Math.sin(V.eat * 21) * k * (1 - k) * 2; }
      if (E.group.visible) { place(); E.tuck(1 - .25 * smoothstep(V.t, OUT - 2, OUT) - .75 * smoothstep(V.t, LOOK, LOOK + 1.1)); E.eyes(smoothstep(V.t, LOOK + .12, LOOK + .3) * (1 + 1.6 * Math.exp(-Math.max(0, V.t - LOOK - .3) * 2.4))); E.torch(0); E.dark(lerp(lerp(.05, .13, smoothstep(V.t, LOOK, LOOK + 1.5)), .20, V.eat < 0 ? 0 : smoothstep(V.eat, .3, 2.4))); }
      rift(dt); if (E.group.visible) E.update(dt, camera, V.viewH);
    },
  }));
}
