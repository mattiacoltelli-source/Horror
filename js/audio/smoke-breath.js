// Respiro disteso e distorto della presenza di fumo, mescolato a correnti d'aria.
// Solo rumore filtrato e LFO incommensurabili (mai un ciclo uguale); posizionale.
export function createSmokeBreathAudio(ctx, noise, output, reverb, position) {
  const now = ctx.currentTime, nodes = [], sources = [];
  const own = (n) => (nodes.push(n), n);
  const mix = own(ctx.createGain()), pan = own(ctx.createPanner());
  pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 5; pan.rolloffFactor = 1;
  pan.positionX.value = position[0]; pan.positionY.value = position[1]; pan.positionZ.value = position[2];
  mix.gain.value = 0; mix.connect(pan); pan.connect(output);
  const send = own(ctx.createGain()); send.gain.value = .5; pan.connect(send); send.connect(reverb);
  const loop = (rate, offset = 0) => { const s = own(ctx.createBufferSource()); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; s.start(now, offset); sources.push(s); return s; };
  const lfo = (freq, depth, target) => { const o = own(ctx.createOscillator()), g = own(ctx.createGain()); o.frequency.value = freq; g.gain.value = depth; o.connect(g); g.connect(target); o.start(now); sources.push(o); };
  // respiro: banda stretta e cupa, gonfiata da due lente maree che non si allineano mai
  const breath = loop(.52, .7), bp = own(ctx.createBiquadFilter()), lp = own(ctx.createBiquadFilter()), breathGain = own(ctx.createGain());
  bp.type = 'bandpass'; bp.frequency.value = 300; bp.Q.value = .85; lp.type = 'lowpass'; lp.frequency.value = 820; breathGain.gain.value = .5;
  const shaper = own(ctx.createWaveShaper()), curve = new Float32Array(257);
  for (let i = 0; i < 257; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 2.6) * .8; }
  shaper.curve = curve;
  breath.connect(bp); bp.connect(shaper); shaper.connect(lp); lp.connect(breathGain); breathGain.connect(mix);
  lfo(.173, .32, breathGain.gain); lfo(.0897, .18, breathGain.gain); lfo(.061, 70, bp.frequency);
  // corrente: fruscio piu' alto e largo, solo quando il fumo scorre
  const air = loop(.74, 1.9), abp = own(ctx.createBiquadFilter()), airGain = own(ctx.createGain());
  abp.type = 'bandpass'; abp.frequency.value = 1150; abp.Q.value = .45; airGain.gain.value = 0;
  air.connect(abp); abp.connect(airGain); airGain.connect(mix); lfo(.23, 160, abp.frequency);
  // peso sotto: pressione bassa, quasi solo sentita
  const sub = loop(.3, 3.1), slp = own(ctx.createBiquadFilter()), subGain = own(ctx.createGain());
  slp.type = 'lowpass'; slp.frequency.value = 95; subGain.gain.value = .5; sub.connect(slp); slp.connect(subGain); subGain.connect(mix);
  let live = true;
  return {
    set(x, y, z) { if (!live) return; const t = ctx.currentTime; pan.positionX.setTargetAtTime(x, t, .08); pan.positionY.setTargetAtTime(y, t, .08); pan.positionZ.setTargetAtTime(z, t, .08); },
    // level: presenza complessiva; rush: quanto il fumo scorre (corrente d'aria)
    drive(level, rush = 0, tc = .35) {
      if (!live) return; const t = ctx.currentTime;
      mix.gain.setTargetAtTime(level, t, tc); airGain.gain.setTargetAtTime(.5 * rush, t, tc * .6);
      bp.Q.setTargetAtTime(.85 - .3 * rush, t, tc);
    },
    stop(fade = 1.2) {
      if (!live) return; live = false; const t = ctx.currentTime;
      mix.gain.cancelScheduledValues(t); mix.gain.setTargetAtTime(0, t, Math.max(.05, fade / 3));
      setTimeout(() => { for (const s of sources) { try { s.stop(); } catch (_) {} } for (const n of nodes) { try { n.disconnect(); } catch (_) {} } }, fade * 1000 + 800);
    },
  };
}
