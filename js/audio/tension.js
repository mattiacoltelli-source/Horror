// Direttore della tensione: un solo valore 0..1 che sale con quello che succede e scende piano.
// Non aggiunge eventi: modula lo strato sub-basso, un battito lontano e l'acustica della stanza.
// Silenzioso durante le scene protette (cinematiche, transizioni, finali) e disattivabile con ?adattivo=0.
const BASE = { tunnel: 0.06, cellar: 0.12, ward: 0.14, morgue: 0.18, warehouse: 0.2, tower: 0.24 };

export function createTensionDirector({ player, audio, story, combat, enabled = true }) {
  let t = 0, still = 0, beatT = 1.5, room = '', roomT = 0;
  return {
    get value() { return t; },
    update(dt, quiet = false) {
      if (!enabled || !audio.ready) return;
      const cur = story.current();
      roomT -= dt;
      if (cur !== room || roomT <= 0) { room = cur; roomT = 1; audio.setRoom?.(cur); }   // riapplicato ogni secondo: ripristina dopo cappella/spazio
      const sealed = quiet || !(cur in BASE) || story.busy?.() || player.frozen || !audio.ambienceAllowed;   // fuori dalle stanze di gioco: niente
      let target = 0;
      if (!sealed) {
        target = BASE[cur];
        still = player.speedNow > 0.15 ? 0 : still + dt;
        target += Math.min(0.22, Math.max(0, still - 4) * 0.03);   // fermo a lungo: sale
        if (combat?.active) target += 0.4;
        target += audio.shockLevel * 0.5;                          // dopo un colpo resta un'eco
      } else still = 0;
      target = Math.min(1, target);
      t += (target - t) * Math.min(1, dt * (target > t ? 1.2 : 0.3));
      audio.setTension?.(sealed ? 0 : t);
      if (!sealed && t > 0.45) {
        beatT -= dt;
        if (beatT <= 0) { audio.softBeat?.(0.15 + 0.5 * (t - 0.45)); beatT = 60 / (56 + 55 * t); }
      } else beatT = Math.min(Math.max(beatT, 0.8), 1.5);
    },
  };
}
