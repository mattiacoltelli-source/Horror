// Strato di tensione: sempre acceso ma a volume zero finche' il direttore non lo alza.
// Pensato per gli altoparlanti dei telefoni (che non riproducono i sub-bassi): oltre al ronzio basso
// c'e' una seconda di semitono nel registro medio e un soffio d'aria che si apre con la tensione.
export function createTensionLayer(ctx, noiseBuffer, output) {
  const out = ctx.createGain(); out.gain.value = 0; out.connect(output);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320; lp.Q.value = 0.5; lp.connect(out);
  const tone = (type, f, level) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.value = level; o.connect(g); g.connect(lp); o.start(); return o; };
  tone('sine', 55, 0.55); tone('sine', 55.6, 0.45);          // battimento lento sul sub
  tone('triangle', 164.8, 0.09); tone('triangle', 174.6, 0.07); // seconda minore, udibile anche su cassa piccola
  const air = ctx.createBufferSource(); air.buffer = noiseBuffer; air.loop = true; air.playbackRate.value = 0.6;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 3.2;
  const ag = ctx.createGain(); ag.gain.value = 0;
  const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.11; lg.gain.value = 420; lfo.connect(lg); lg.connect(bp.frequency); lfo.start();
  air.connect(bp); bp.connect(ag); ag.connect(out); air.start();
  let last = -1;
  return {
    // t: 0..1 (tensione), gate: 0..1 (0 durante i silenzi protetti)
    set(t, gate = 1) {
      const v = Math.max(0, Math.min(1, t)) * gate;
      if (Math.abs(v - last) < 0.01 && (v > 0 || last === 0)) return; last = v;
      const now = ctx.currentTime, k = v * v;
      out.gain.setTargetAtTime(0.14 * k + 0.02 * v, now, 0.5);
      lp.frequency.setTargetAtTime(300 + 700 * v, now, 0.8);
      ag.gain.setTargetAtTime(0.5 * k, now, 0.8);
    },
    // battito sordo, molto piu' piano di quelli delle scene: sale col ritmo, mai in primo piano
    beat(level = 0.2) {
      const t = ctx.currentTime;
      for (const [dt, v] of [[0, 1], [0.26, 0.65]]) {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
        o.frequency.setValueAtTime(74, t + dt); o.frequency.exponentialRampToValueAtTime(40, t + dt + 0.14);
        g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(0.2 * level * v, t + dt + 0.012); g.gain.exponentialRampToValueAtTime(0.0005, t + dt + 0.24);
        o.connect(g); g.connect(output); o.start(t + dt); o.stop(t + dt + 0.3);
      }
    },
  };
}
