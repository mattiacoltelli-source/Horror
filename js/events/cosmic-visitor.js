// L'entita' cosmica sul pianeta oltre la porta laterale del tunnel. Si forma raccolta su se' stessa dietro i massi, si distende, ti cerca
// con la mano; poi apre le braccia e il buco nero nel petto inghiotte la luce del cielo: e' il motivo dello sfarfallio e del buio che seguono.
import * as THREE from 'three';
import { PKEY } from '../personal.js';
import { createCosmicEntity } from '../world/cosmic-entity.js';

const q = new URLSearchParams(globalThis.location?.search ?? '');
export const VISITOR_ON = q.get('entita') !== '0' && (PKEY === 'alice' || q.get('entita') === '1');
const ARRIVE = 2.2, UNFOLD = 3.6, SEEK = 7.6, DEVOUR = 3.4;   // secondi dall'ingresso; durata del pasto

export function createCosmicVisitor({ parent, x, z, player, camera, audio, instab }) {
  const reduced = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const E = createCosmicEntity({ parent, quality: globalThis.__lowQ ? 'low' : 'high', reduced }), V = { entity: E, on: false, t: 0, step: 0, eat: -1, light: .85 };
  E.group.scale.setScalar(3.5); E.group.rotation.y = -Math.PI / 2;
  const place = () => { const near = THREE.MathUtils.smoothstep(V.t, ARRIVE, 13), k = V.eat < 0 ? 0 : THREE.MathUtils.smoothstep(V.eat, 0, DEVOUR); E.group.position.set(x + 54 - near * 6 - k * 4, .9 + near * .5 + k * 1.1, z + .9 * Math.sin(V.t * .21) * (1 - k)); };
  return Object.defineProperties(V, Object.getOwnPropertyDescriptors({
    ready: E.ready, prepare: (...a) => E.prepare(...a),
    get present() { return V.on && V.step > 0 && V.eat < 0; }, get devouring() { return V.eat >= 0; }, get sated() { return V.eat >= DEVOUR; },
    begin() { V.on = E.status.ready; V.t = 0; V.step = 0; V.eat = -1; V.light = .85; E.power(0); E.show(0, true); E.set('raccolto'); E.snap(); },
    end() { V.on = false; V.step = 0; V.eat = -1; E.setVisible(false); },
    devour() { V.eat = 0; E.set('apre', 1.6); E.power(1); instab?.push?.(.35, 4); player.addShake?.(.35); audio.whisper?.(2.2, .22); },
    update(dt) {
      if (!V.on) return; V.t += dt;
      if (V.step === 0 && V.t > ARRIVE) { V.step = 1; E.setVisible(true); E.snap(); E.showRate = .34; E.show(1); audio.swell?.(3.4, .3); }
      if (V.step === 1 && V.t > UNFOLD) { V.step = 2; E.set('quiete', .9); }
      if (V.step === 2 && V.t > SEEK && V.eat < 0) { V.step = 3; E.set('afferra', 1.5); E.power(.3); audio.whisper?.(1.8, .2); }
      if (V.eat >= 0) { V.eat += dt; const k = Math.min(1, V.eat / DEVOUR); V.light = .85 * (1 - .82 * THREE.MathUtils.smoothstep(k, .12, 1)) + .05 * Math.sin(V.eat * 21) * k * (1 - k) * 2; }
      if (!E.group.visible) return; place(); E.torch(.10 + .25 * THREE.MathUtils.clamp(1 - (E.group.position.x - player.pos.x - 33) / 14, 0, 1));
      E.update(dt, camera, V.viewH ??= (globalThis.innerHeight || 800) * 1.2);
    },
  }));
}
