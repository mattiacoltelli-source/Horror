// Suono del vortice di fumo (cappella, versione Alice): vento che gira (fruscio largo + sub cupo) il cui "whoom" segue la rotazione del vortice,
// un coro di voci basse e sussurri sibilanti quando ti avvolge, un colpo sub quando gli occhi si aprono tutti insieme e all'abbraccio,
// una campana lontana quando si richiude sul sigillo. Tutto sintetizzato (nessun file). Il vortice e' una sorgente posizionale (HRTF) fino a quando non sei dentro.
export function createVortexAudio(ctx, noise, output, reverb) {
  const nodes = [], sources = [], voices = new Set(); let live = true;
  const own = (n) => (nodes.push(n), n);
  const gain = (v = 0) => { const g = own(ctx.createGain()); g.gain.value = v; return g; };
  const now = () => ctx.currentTime;
  const filter = (type, f, q = .7) => { const b = own(ctx.createBiquadFilter()); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const loop = (rate, offset = 0) => { const s = own(ctx.createBufferSource()); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; s.start(now(), offset); sources.push(s); return s; };
  const osc = (freq, type = 'sine') => { const o = own(ctx.createOscillator()); o.type = type; o.frequency.value = freq; o.start(now()); sources.push(o); return o; };
  const lfo = (freq, depth, target) => { const o = osc(freq), g = gain(depth); o.connect(g); g.connect(target); return o; };

  const master = gain(0), mix = gain(1), pan = own(ctx.createPanner());
  pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 9; pan.rolloffFactor = .8; pan.maxDistance = 300;
  mix.connect(pan); pan.connect(master); master.connect(output);
  const send = gain(.32); pan.connect(send); if (reverb) send.connect(reverb);

  // letto del vento: sub cupo, "whoom" che pulsa con il giro, ruggito largo, sibilo
  const rumble = loop(.3, 1.1), rlp = filter('lowpass', 120, .8), rumbleG = gain(0); rumble.connect(rlp); rlp.connect(rumbleG); rumbleG.connect(mix); lfo(.09, .04, rumbleG.gain); lfo(.043, .05, rumbleG.gain);
  const sub = osc(43), subG = gain(0); sub.connect(subG); subG.connect(mix);
  const whoosh = loop(.75, 2.3), wbp = filter('bandpass', 420, .8), whooshG = gain(.5); whoosh.connect(wbp); wbp.connect(whooshG); const wOut = gain(0); whooshG.connect(wOut); wOut.connect(mix);
  const spinLfo = osc(.5), spinD = gain(.24); spinLfo.connect(spinD); spinD.connect(whooshG.gain); lfo(.17, 140, wbp.frequency); lfo(.061, .09, whooshG.gain); lfo(.037, .07, whooshG.gain);
  const roar = loop(1.2, 3.7), rbp = filter('bandpass', 900, .45), roarG = gain(0); roar.connect(rbp); rbp.connect(roarG); roarG.connect(mix); lfo(.23, 260, rbp.frequency); lfo(.071, .05, roarG.gain);
  const hiss = loop(2.2, 0.7), hhp = filter('highpass', 3200, .6), hissG = gain(0); hiss.connect(hhp); hhp.connect(hissG); hissG.connect(mix);

  // coro: quattro voci basse (saw) su due formanti che scivolano piano, vibrato lento
  const choirG = gain(0), choirMix = gain(1); choirMix.connect(choirG); choirG.connect(mix);
  const f1 = filter('bandpass', 520, 3), f2 = filter('bandpass', 1250, 4); const cmix = gain(.5);
  const choirOsc = [];
  for (const [f, d] of [[98, 0], [147.5, 3], [196.6, -4], [233, 5]]) { const o = osc(f, 'sawtooth'); o.detune.value = d; o.connect(cmix); choirOsc.push(o); }
  cmix.connect(f1); cmix.connect(f2); f1.connect(choirMix); f2.connect(choirMix);
  lfo(.11, 180, f1.frequency); lfo(.083, 420, f2.frequency); { const v = osc(4.6), vg = gain(7); v.connect(vg); choirOsc.forEach((o) => vg.connect(o.detune)); }

  const voice = (nodesV, sourcesV, end) => { const v = { nodesV, sourcesV }; voices.add(v); setTimeout(() => { for (const s of sourcesV) { try { s.stop(); } catch (_) {} } for (const n of nodesV) { try { n.disconnect(); } catch (_) {} } voices.delete(v); }, (end - now()) * 1000 + 80); };
  const VOWELS = [[420, 1900], [650, 1100], [310, 2300], [520, 900], [700, 1700], [380, 1300]];
  // sussurro: rumore su due formanti, ritmo sillabico; ognuno in un punto diverso attorno a te
  function whisper(level = .08) {
    if (!live) return; const t = now(), dur = .8 + Math.random() * 1.6, [a1, a2] = VOWELS[Math.floor(Math.random() * VOWELS.length)], mul = .9 + Math.random() * .25;
    const src = ctx.createBufferSource(), a = filter('bandpass', a1 * mul, 5.5), b = filter('bandpass', a2 * mul, 7), hs = filter('highpass', 5200, .6);
    const env = ctx.createGain(), syl = ctx.createGain(), mod = ctx.createOscillator(), md = ctx.createGain(), p = ctx.createStereoPanner(), sib = ctx.createGain(), rv = ctx.createGain();
    src.buffer = noise; src.loop = true; src.playbackRate.value = .85 + Math.random() * .4; src.start(t, Math.random() * 4);
    p.pan.value = Math.random() * 2 - 1; mod.frequency.value = 4 + Math.random() * 4; md.gain.value = .45; syl.gain.value = .55; mod.connect(md); md.connect(syl.gain); mod.start(t);
    src.connect(a); a.connect(b); b.connect(syl); src.connect(hs); hs.connect(sib); sib.gain.value = .22; sib.connect(syl);
    syl.connect(env); env.connect(p); p.connect(master); rv.gain.value = .7; p.connect(rv); if (reverb) rv.connect(reverb);
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(level, t + .28); env.gain.setValueAtTime(level, t + dur - .5); env.gain.linearRampToValueAtTime(0, t + dur);
    src.stop(t + dur + .05); mod.stop(t + dur + .05); voice([src, a, b, hs, env, syl, mod, md, p, sib, rv], [src, mod], t + dur + .1);
  }
  function boom(level = .8, len = 2.2, from = 72, to = 24) {
    if (!live) return; const t = now(), o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + .03); g.gain.exponentialRampToValueAtTime(.001, t + len + .2); o.connect(g); g.connect(master); o.start(t); o.stop(t + len + .3);
    const s = ctx.createBufferSource(), lp = filter('lowpass', 4200, .9), ng = ctx.createGain(); s.buffer = noise; s.playbackRate.value = .9; s.connect(lp); lp.connect(ng); ng.connect(master);
    lp.frequency.setValueAtTime(4200, t); lp.frequency.exponentialRampToValueAtTime(240, t + len); ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(level * .8, t + .05); ng.gain.exponentialRampToValueAtTime(.002, t + len + .3);
    s.start(t, Math.random() * 3); s.stop(t + len + .4); voice([o, g, s, lp, ng], [o, s], t + len + .45);
  }
  function bell() {   // campana lontana e spenta, accordo aperto: quando il vortice si richiude sul sigillo
    if (!live) return; const t = now();
    for (const [f, lv, d] of [[196, .06, 7], [294, .04, 6], [392.5, .03, 5.2], [588, .015, 4]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lv, t + .06); g.gain.exponentialRampToValueAtTime(.0005, t + d);
      o.connect(g); g.connect(master); if (reverb) { const r = ctx.createGain(); r.gain.value = 1.2; g.connect(r); r.connect(reverb); voice([o, g, r], [o], t + d + .1); } else voice([o, g], [o], t + d + .1);
      o.start(t); o.stop(t + d + .1);
    }
  }
  const sm = { level: 0, wind: 0, souls: 0, rot: 1, init: false };   // livelli smussati: i cambi di intensita' scorrono invece di scattare
  let acc = 0, last = now();
  return {
    // s: { x, y, z (centro del vortice), level 0..1, wind 0..1 (ruggito), souls 0..1 (coro e sussurri), rot (rad/s) }
    update(s) {
      if (!live) return; const t = now(), dt = Math.min(.5, Math.max(0, t - last)); last = t;
      if (!sm.init) { sm.level = s.level; sm.wind = s.wind; sm.souls = s.souls; sm.rot = s.rot; sm.init = true; }
      const k = 1 - Math.exp(-dt / 1.1); sm.level += (s.level - sm.level) * k; sm.wind += (s.wind - sm.wind) * k; sm.souls += (s.souls - sm.souls) * k; sm.rot += (s.rot - sm.rot) * (1 - Math.exp(-dt / 1.6));
      pan.positionX.setTargetAtTime(s.x, t, .1); pan.positionY.setTargetAtTime(s.y, t, .1); pan.positionZ.setTargetAtTime(s.z, t, .1);
      master.gain.setTargetAtTime(sm.level, t, .3);
      const w = sm.wind;
      rumbleG.gain.setTargetAtTime(.16 + .5 * w, t, .5); subG.gain.setTargetAtTime(.022 + .05 * w, t, .5);
      wOut.gain.setTargetAtTime(.1 + .26 * w, t, .5); spinLfo.frequency.setTargetAtTime(Math.max(.12, sm.rot * .32), t, .6); wbp.frequency.setTargetAtTime(280 + 320 * w, t, .6);
      roarG.gain.setTargetAtTime(.02 + .14 * w, t, .5); hissG.gain.setTargetAtTime(.006 + .03 * w, t, .5);
      choirG.gain.setTargetAtTime(.05 * sm.souls, t, .7);
      acc += dt * sm.souls * 1.5; while (acc >= 1) { acc -= 1; whisper(.05 + .06 * sm.souls); }
    },
    hit(kind) { if (kind === 'open') boom(.75, 1.6, 64, 30); else if (kind === 'engulf') { boom(.9, 2.6, 80, 22); for (let i = 0; i < 5; i++) setTimeout(() => whisper(.09), 150 + i * 160); } else if (kind === 'release') bell(); },
    stop(fade = 1.5) {
      if (!live) return; live = false; const t = now();
      master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(0, t, Math.max(.05, fade / 3));
      setTimeout(() => { for (const s of sources) { try { s.stop(); } catch (_) {} } for (const n of nodes) { try { n.disconnect(); } catch (_) {} } for (const v of voices) for (const s of v.sourcesV) { try { s.stop(); } catch (_) {} } }, fade * 1000 + 900);
    },
  };
}
