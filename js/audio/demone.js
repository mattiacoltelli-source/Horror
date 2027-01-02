// La voce del demone delle colonne, generata dal browser: pietra che cede, corpi umidi che scivolano, un respiro enorme. bus() -> { ctx, out, verb } (audio.bus)
export function createDemoneVoice(bus) {
  let ctx = null, out = null, verb = null, noise = null, bed = null, bedF = null;
  const open = () => {
    const b = bus(); if (!b) return false; if (ctx) return true; ctx = b.ctx; out = b.out; verb = b.verb;
    const n = ctx.sampleRate * 3; noise = ctx.createBuffer(1, n, ctx.sampleRate); const d = noise.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { l = (l + .04 * (Math.random() * 2 - 1)) / 1.04; d[i] = l * 3 + (Math.random() * 2 - 1) * .2; }
    for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[n - 4000 + i] * (1 - k); }
    const s = ctx.createBufferSource(); bedF = ctx.createBiquadFilter(); bed = ctx.createGain(); s.buffer = noise; s.loop = true; s.loopEnd = (n - 4000) / ctx.sampleRate; bedF.type = 'lowpass'; bedF.frequency.value = 120; bedF.Q.value = 2.2; bed.gain.value = 0; s.connect(bedF); bedF.connect(bed); bed.connect(out); if (verb) bed.connect(verb); s.start(); return true;
  };
  const place = (pan) => { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-.8, Math.min(.8, pan || 0)); p.connect(out); if (verb) { const w = ctx.createGain(); w.gain.value = .9; p.connect(w); w.connect(verb); } return p; };
  const burst = (len, from, to, gain, pan, type = 'lowpass', q = .8, attack = .012) => { const t = ctx.currentTime, s = ctx.createBufferSource(), p = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; p.type = type; p.Q.value = q; p.frequency.setValueAtTime(from, t); p.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(p); p.connect(g); g.connect(place(pan)); s.start(t, Math.random() * 2); s.stop(t + len + .05); };
  const later = (ms, f) => setTimeout(() => { if (ctx && bus()) f(); }, ms);
  return {
    // il respiro: k 0..1 quanto e' vicino, b 0..1 dentro/fuori
    breath(k, b) { if (!open()) return; const t = ctx.currentTime; bed.gain.setTargetAtTime(k * (.10 + .34 * b), t, .25); bedF.frequency.setTargetAtTime(90 + 190 * b * k, t, .3); },
    // un tentacolo arriva sul fusto
    slam(k = 1, pan = 0) { if (!open()) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(62, t); o.frequency.exponentialRampToValueAtTime(25, t + .7); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.5 * k, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + .8); o.connect(g); g.connect(place(pan)); o.start(t); o.stop(t + .85); burst(.5, 900, 120, .34 * k, pan); },
    // la stretta: pietra che scricchiola a scatti, poi le schegge che cadono
    creak(k = 1, pan = 0) { if (!open()) return; let at = 0; for (let i = 0; i < 7; i++) { at += 45 + Math.random() * 130; const f = 260 + Math.random() * 620; later(at, () => burst(.09 + Math.random() * .12, f, f * .6, .26 * k * (.5 + Math.random() * .5), pan, 'bandpass', 7, .003)); } for (const d of [700, 1050, 1500, 1750]) later(d + Math.random() * 300, () => burst(.07, 2600, 900, .07 * k, pan, 'bandpass', 3, .002)); },
    // si stacca e scivola
    slide(k = 1, pan = 0) { if (!open()) return; burst(1.3, 380, 1250, .15 * k, pan, 'bandpass', 1.6, .5); },
    // la gola: due note basse che strisciano una sull'altra, rauche
    groan(len = 3.4, gain = .5, pan = 0) {
      if (!open()) return; const t = ctx.currentTime, env = ctx.createGain(), mix = ctx.createGain(), sh = ctx.createWaveShaper(), cv = new Float32Array(256); for (let i = 0; i < 256; i++) cv[i] = Math.tanh((i / 128 - 1) * 2.4); sh.curve = cv;
      const src = [ctx.createBufferSource(), ctx.createOscillator(), ctx.createOscillator()]; src[0].buffer = noise; src[0].loop = true; [[1, 46], [2, 48.7]].forEach(([i, f]) => { src[i].type = 'sawtooth'; src[i].frequency.setValueAtTime(f * 1.15, t); src[i].frequency.linearRampToValueAtTime(f * .74, t + len); });
      for (const [a, b, q, v] of [[190, 120, 5, 1.1], [430, 300, 7, .8], [900, 540, 8, .28]]) { const p = ctx.createBiquadFilter(), g = ctx.createGain(); p.type = 'bandpass'; p.Q.value = q; p.frequency.setValueAtTime(a, t); p.frequency.linearRampToValueAtTime(b, t + len); g.gain.value = v; for (const s of src) s.connect(p); p.connect(g); g.connect(mix); }
      env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(gain, t + len * .3); env.gain.linearRampToValueAtTime(gain * .6, t + len * .7); env.gain.linearRampToValueAtTime(0, t + len); mix.connect(sh); sh.connect(env); env.connect(place(pan)); for (const s of src) { s.start(t); s.stop(t + len + .1); }
    },
    stop(tc = .4) { if (!ctx) return; bed.gain.setTargetAtTime(0, ctx.currentTime, tc); },
  };
}
