// Le voci del colosso, generate dal browser: il rombo sotto terra, lo scoppio della casa, il ruggito, la vampata. bus() -> { ctx, out, verb } (audio.bus)
export function createColossoVoice(bus) {
  let ctx = null, out = null, verb = null, noise = null, low = null, lowF = null, fire = null, fireF = null;
  const open = () => {
    const b = bus(); if (!b) return false; if (ctx) return true; ctx = b.ctx; out = b.out; verb = b.verb;
    const n = ctx.sampleRate * 3; noise = ctx.createBuffer(1, n, ctx.sampleRate); const d = noise.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { l = (l + .03 * (Math.random() * 2 - 1)) / 1.03; d[i] = l * 3.6 + (Math.random() * 2 - 1) * .16; }
    for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[n - 4000 + i] * (1 - k); }
    const bed = (f, q) => { const s = ctx.createBufferSource(), p = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; s.loopEnd = (n - 4000) / ctx.sampleRate; p.type = 'lowpass'; p.frequency.value = f; p.Q.value = q; g.gain.value = 0; s.connect(p); p.connect(g); g.connect(out); s.start(); return [g, p]; };
    [low, lowF] = bed(75, .8); [fire, fireF] = bed(620, .3); return true;
  };
  const burst = (len, from, to, gain, wet = .5) => { const t = ctx.currentTime, s = ctx.createBufferSource(), p = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; p.type = 'lowpass'; p.frequency.setValueAtTime(from, t); p.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(p); p.connect(g); g.connect(out); if (verb) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w); w.connect(verb); } s.start(t, Math.random()); s.stop(t + len + .1); };
  const thump = (f0, f1, len, gain) => { const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g); g.connect(out); o.start(t); o.stop(t + len + .1); };
  return {
    // letti continui: terra 0..1, fuoco 0..1
    level(earth, flame) { if (!open()) return; const t = ctx.currentTime; low.gain.setTargetAtTime(earth * .85, t, .25); lowF.frequency.setTargetAtTime(60 + earth * 60, t, .4); fire.gain.setTargetAtTime(flame * .34, t, .2); fireF.frequency.setTargetAtTime(420 + flame * 700, t, .3); },
    blast() { if (!open()) return; thump(70, 22, 1.8, .9); burst(2.6, 3200, 90, .95, .8); setTimeout(() => ctx && burst(1.4, 1500, 200, .35), 420); },
    // un tentacolo che si abbatte sulle macerie
    slam(k = 1) { if (!open()) return; thump(58, 24, .8, .6 * k); burst(.75, 1100, 110, .45 * k, .5); },
    // muri che vengono giu'
    crumble(k = 1) { if (!open()) return; burst(1.9, 2600, 120, .42 * k, .6); for (const [d, f, g] of [[180, 900, .30], [390, 1500, .22], [640, 700, .26], [980, 1100, .16]]) setTimeout(() => ctx && burst(.35, f, 90, g * k, .4), d); },
    whoosh() { if (!open()) return; burst(1.7, 380, 3000, .9, .3); thump(48, 30, 1.6, .7); },
    // tre formanti basse che scendono, rauche: una gola grande come una casa
    roar(len = 3.2, gain = .9) {
      if (!open()) return; const t = ctx.currentTime, env = ctx.createGain(), mix = ctx.createGain(), am = ctx.createGain(), lf = ctx.createOscillator(), lg = ctx.createGain(), sh = ctx.createWaveShaper(), cv = new Float32Array(256); for (let i = 0; i < 256; i++) cv[i] = Math.tanh((i / 128 - 1) * 2.6); sh.curve = cv;
      const src = [ctx.createBufferSource(), ctx.createOscillator(), ctx.createOscillator()]; src[0].buffer = noise; src[0].loop = true; [[1, 58], [2, 43.5]].forEach(([i, f]) => { src[i].type = 'sawtooth'; src[i].frequency.setValueAtTime(f * .8, t); src[i].frequency.linearRampToValueAtTime(f * 1.25, t + len * .25); src[i].frequency.exponentialRampToValueAtTime(f * .55, t + len); });
      for (const [a, b, q, v] of [[230, 130, 4, 1.3], [520, 260, 6, 1], [1150, 620, 7, .45], [2300, 1300, 5, .16]]) { const p = ctx.createBiquadFilter(), g = ctx.createGain(); p.type = 'bandpass'; p.Q.value = q; p.frequency.setValueAtTime(a * .7, t); p.frequency.linearRampToValueAtTime(a, t + len * .25); p.frequency.exponentialRampToValueAtTime(b, t + len); g.gain.value = v; for (const s of src) s.connect(p); p.connect(g); g.connect(mix); }
      lf.frequency.setValueAtTime(19, t); lf.frequency.linearRampToValueAtTime(11, t + len); am.gain.value = .6; lg.gain.value = .4; lf.connect(lg); lg.connect(am.gain);
      env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(gain, t + .22); env.gain.setValueAtTime(gain * .9, t + len * .5); env.gain.exponentialRampToValueAtTime(.001, t + len);
      mix.connect(am); am.connect(sh); sh.connect(env); env.connect(out); if (verb) env.connect(verb); for (const s of [...src, lf]) { s.start(t); s.stop(t + len + .1); }
    },
    stop() { if (!ctx) return; const t = ctx.currentTime; low.gain.setTargetAtTime(0, t, .12); fire.gain.setTargetAtTime(0, t, .12); },
  };
}
