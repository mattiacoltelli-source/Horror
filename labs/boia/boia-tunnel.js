// IN STAND-BY: non e' collegato al gioco (prima si accendeva con ?boia=1 da js/main.js). Il boia viene verso di te nel tunnel trascinando la spada.
// Si ferma a due passi, ti minaccia, cala il fendente e la torcia si spegne; dopo un po' ricompare in fondo. Non fa danni.
import { createBoia } from './boia.js';
import { createBladeDrag } from '../../js/audio/blade-drag.js';
import { Z_END } from '../../js/world/tunnel.js';

const SPEED = .84;      // m/s: il passo di "walk" senza far scivolare i piedi (2 * .34 m in .6 * 1.35 s)
const FAR = 14, NEAR = 2.5, FIRST = 6, AGAIN = 9;

export function createBoiaTunnel({ scene, player, lights, audio }) {
  const boia = createBoia({ base: 'labs/boia/', glow: 0x0a0a0a });
  const G = boia.group; G.visible = false; G.name = 'boia-tunnel'; scene.add(G);
  let ready = false, phase = 'wait', t = 0, wait = FIRST;
  boia.ready.then(() => { ready = true; }, (e) => console.warn('boia', e));
  const go = (p, anim) => { phase = p; t = 0; if (anim) boia.play(anim); };
  const scrape = createBladeDrag(), mute = (dt) => scrape.update(audio.bus?.(), null, 0, false, dt);
  const hide = (s) => { mute(0); G.visible = false; wait = s; go('wait'); };

  return {
    get state() { return { phase, ready, scrape: scrape.level, visible: G.visible, z: G.position.z, distance: Math.abs(player.pos.z - G.position.z) }; },
    update(dt, active) {
      if (!ready) return;
      if (!active) { if (phase !== 'wait') hide(FIRST); return; }
      t += dt;
      if (phase === 'wait') {
        const z = Math.max(Z_END + 2.5, player.pos.z - FAR);
        if (t < wait || player.pos.z - z < 6) return;   // troppo in fondo al tunnel: aspetta che ci sia spazio davanti
        G.position.set(0, 0, z); G.rotation.y = 0; G.visible = true; go('walk', 'walk');
      }
      const dx = player.pos.x - G.position.x, dz = player.pos.z - G.position.z, d = Math.hypot(dx, dz);
      G.rotation.y = Math.atan2(dx, dz);
      if (phase === 'walk') {
        const step = Math.min(SPEED * dt, Math.max(0, d - NEAR));
        if (d > .01) { G.position.x = Math.max(-.6, Math.min(.6, G.position.x + dx / d * step)); G.position.z += dz / d * step; }
        if (d <= NEAR + .02) go('threat', 'threat');
      } else if (phase === 'threat') {
        if (d > NEAR + 1) go('walk', 'walk');
        else if (t > 2.2) go('strike', 'slashV');
      } else if (phase === 'strike' && t > 1.2) { lights.torchKill(1.1, .03); navigator.vibrate?.([80, 40, 200]); hide(AGAIN); }
      boia.update(dt);
      if (!G.visible) return;
      G.updateMatrixWorld(true);
      scrape.update(audio.bus?.(), boia.drag ? G.localToWorld(boia.drag.clone()) : null, (boia.t / .675) % 1, boia.spark, dt);
    },
  };
}
