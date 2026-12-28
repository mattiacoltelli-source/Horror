// Apertura del gioco: compari nel tunnel e il Boia e' gia' li', sotto la prima lampada, testa bassa, appoggiato alla spada.
// Entro un secondo la porta dietro e cammina verso di te trascinandola; dopo pochi passi svanisce nel fumo, camminando. Non arriva mai vicino e non fa danni.
import { createBoia } from '../world/boia/boia.js';
import { createBladeDrag } from '../audio/blade-drag.js';

const LOW = .6, smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
export const START = 2.45;                   // da dove parte il giocatore: quasi contro il muro dell'ingresso
const Z = -5.3, WAIT = 1.4, WALK = 1.8, FAR = 4.4;   // dove aspetta lui; attesa (il nero si apre in un secondo circa, poi resta fermo ancora un attimo); metri prima del fumo; distanza minima fra te e il fumo

export function createBoiaOpening({ scene, player, lights, audio }) {
  const boia = createBoia({ glow: 0x0a0a0a }), G = boia.group, scrape = createBladeDrag();
  G.name = 'boia-apertura'; G.position.set(.05, 0, Z); scene.add(G);
  let on = false, t = 0, since = 0, off = false, slowed = false;
  // la lampada sopra di lui sta bassa finche' c'e' (lo vedi e non lo vedi), poi riprende piano
  const lamp = (level) => { const L = lights.lamps[0]; if (!L) return; if (level == null) { if (L.mode === 'ext') L.mode = 'on'; } else { L.mode = 'ext'; L.ext = level; } };
  const slow = (yes) => { if (yes !== slowed) { slowed = yes; player.speedMul = yes ? .45 : 1; } };   // finche' lui e' li' non gli corri addosso
  const hide = () => { if (on) { lamp(null); scrape.stop(); slow(false); } off = true; on = false; G.visible = false; };
  const ready = boia.ready.then(() => { boia.play('lean'); for (let i = 0; i < 90; i++) boia.update(1 / 30); G.updateMatrixWorld(true); });
  return {
    ready, hide, boia,
    get state() { return { on, off, t, move: boia.current, z: G.position.z, distance: player.pos.z - G.position.z }; },
    begin() { if (!off) { on = true; t = 0; lamp(LOW); slow(true); } },
    update(dt, active) {
      if (!on) return; if (!active) { hide(); return; }
      t += dt; boia.light = .35 + .9 * (lights.lamps[0]?.level ?? 1);
      if (boia.current === 'lean' && t > WAIT) boia.vanish(WALK, true);
      since = boia.fading ? since + dt : 0; lamp(LOW + (.92 - LOW) * smooth(since / 2.4) + .03 * Math.sin(t * 3.1));
      if (since > 0) slow(false);
      boia.nearer(player.pos.z - FAR - Z);   // se gli vai incontro, svanisce prima
      boia.update(dt); if (boia.gone) { hide(); return; }
      G.updateMatrixWorld(true); scrape.update(audio.bus?.(), boia.drag ? G.localToWorld(boia.drag.clone()) : null, (boia.t / .75) % 1, boia.spark, dt);
    },
  };
}
