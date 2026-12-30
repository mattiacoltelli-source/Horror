// Apertura del gioco: compari nel tunnel e il Boia e' gia' li', in fondo, sotto la seconda lampada, testa bassa, appoggiato alla spada.
// Entro un secondo la porta dietro e cammina verso di te trascinandola; dopo pochi passi svanisce nel fumo, camminando. Non arriva mai vicino e non fa danni.
import { createBoia } from '../world/boia/boia.js';
import { createBladeDrag } from '../audio/blade-drag.js';

export const START = 2.45;                   // da dove parte il giocatore: quasi contro il muro dell'ingresso
const Z = -18.3, WAIT = 1.4, WALK = 3.4, FAR = 4.4, LAMP = 1, LIT = [1.2, 1.4, 1.75], DIM = [.22, 30];   // dove aspetta lui; attesa (il nero si apre in un secondo circa, poi resta fermo ancora un attimo); metri prima del fumo; distanza minima fra te e il fumo; lampada che lo illumina; filo di luce solo su di lui (il corridoio non cambia); quanto resta della sua luminosita': e' una sagoma

export function createBoiaOpening({ scene, player, lights, audio }) {
  const boia = createBoia({ glow: 0x0a0a0a }), G = boia.group, scrape = createBladeDrag();
  G.name = 'boia-apertura'; G.position.set(.05, 0, Z); scene.add(G);
  let on = false, t = 0, off = false;
  const hide = () => { if (on) scrape.stop(); off = true; on = false; G.visible = false; };
  const ready = boia.ready.then(() => { boia.fog = .42; boia.lit = LIT; boia.dim = DIM; boia.play('lean'); for (let i = 0; i < 90; i++) boia.update(1 / 30); G.updateMatrixWorld(true); });
  return {
    ready, hide, boia,
    get state() { return { on, off, t, move: boia.current, z: G.position.z, distance: player.pos.z - G.position.z, sound: +scrape.level.toFixed(3) }; },
    begin() { if (!off) { on = true; t = 0; } },
    get dragging() { return on && !boia.gone && !boia.fading; },
    // heard: da dove si sente la spada quando si e' altrove (oltre il secondo arco); senno' da dove sta la punta
    update(dt, active, heard = null) {
      if (!on) return; if (!active) { hide(); return; }
      t += dt; boia.light = .3 + .6 * (lights.lamps[LAMP]?.level ?? 1);
      if (boia.current === 'lean' && t > WAIT) boia.vanish(WALK, true);
      if (!heard) boia.nearer(player.pos.z - FAR - Z);   // se gli vai incontro, svanisce prima
      boia.update(dt); if (boia.gone) { hide(); return; }
      G.updateMatrixWorld(true); scrape.update(audio.bus?.(), boia.drag ? heard || G.localToWorld(boia.drag.clone()) : null, (boia.t / .75) % 1, boia.spark, dt);
    },
  };
}
