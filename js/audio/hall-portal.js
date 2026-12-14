// Suono del portale della sala (versione Alice): bordone sub che cresce con l'apertura, fruscio di tensione che sale, scoppiettii d'energia,
// sussurri sovrapposti che arrivano dal portale (rumore filtrato su formanti, mai due uguali), un colpo di sub + soffio all'invasione
// e un calo progressivo alla chiusura. Tutto sintetizzato, nessun file: stessi nodi per ogni partita ma sorgenti e tempi casuali.
// Il bordone e il fruscio sono "letto" (non posizionati); sussurri e scoppiettii sono posizionali (HRTF) sul portale.
export function createPortalAudio(ctx, noise, output, reverb, position) {
  const nodes = [], sources = [], voices = new Set(); let live = true;
  const own = (n) => (nodes.push(n), n);
  const gain = (v = 0) => { const g = own(ctx.createGain()); g.gain.value = v; return g; };
  const now = () => ctx.currentTime;
  const master = gain(0), bed = gain(1), spatial = gain(1);
  master.connect(output); bed.connect(master);
  const pan = own(ctx.createPanner()); pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 7; pan.rolloffFactor = .8;
  pan.positionX.value = position[0]; pan.positionY.value = position[1]; pan.positionZ.value = position[2];
  spatial.connect(pan); pan.connect(master);
  const send = gain(.55); pan.connect(send); send.connect(reverb);
  const loop = (rate, offset = 0) => { const s = own(ctx.createBufferSource()); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; s.start(now(), offset); sources.push(s); return s; };
  const osc = (freq, type = 'sine') => { const o = own(ctx.createOscillator()); o.type = type; o.frequency.value = freq; o.start(now()); sources.push(o); return o; };
  const lfo = (freq, depth, target) => { const o = osc(freq), g = gain(depth); o.connect(g); g.connect(target); };
  const filter = (type, f, q = .7) => { const b = own(ctx.createBiquadFilter()); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };

  // bordone: rumore cupo + due sub quasi uguali che battono
  const rumble = loop(.23, 1.3), rlp = filter('lowpass', 105, .8), rumbleG = gain(0);
  rumble.connect(rlp); rlp.connect(rumbleG); rumbleG.connect(bed); lfo(.071, .05, rumbleG.gain);
  const subA = osc(41), subB = osc(42.3), subG = gain(0); subA.connect(subG); subB.connect(subG); subG.connect(bed);
  // fruscio di tensione: banda stretta che sale con l'apertura
  const rise = loop(.63, 2.7), rbp = filter('bandpass', 200, 1.6), riseG = gain(0);
  rise.connect(rbp); rbp.connect(riseG); riseG.connect(bed); lfo(.19, 60, rbp.frequency);
  // soffio dell'invasione: aria che passa, larga
  const air = loop(.8, 4.1), abp = filter('bandpass', 700, .5), airG = gain(0);
  air.connect(abp); abp.connect(airG); airG.connect(spatial); lfo(.27, 220, abp.frequency); lfo(.113, 140, abp.frequency);

  const voice = (nodesV, sourcesV, end) => { const v = { nodesV, sourcesV }; voices.add(v); setTimeout(() => { for (const s of sourcesV) { try { s.stop(); } catch (_) {} } for (const n of nodesV) { try { n.disconnect(); } catch (_) {} } voices.delete(v); }, (end - now()) * 1000 + 300); };
  // sussurro: rumore su due formanti, ritmo sillabico, un po' di sibilante; ogni voce ha il suo punto nella sala
  const VOWELS = [[420, 1900], [650, 1100], [310, 2300], [520, 900], [700, 1700], [380, 1300]];
  function whisper(level = .12) {
    if (!live) return; const t = now(), dur = .7 + Math.random() * 1.5, [f1, f2] = VOWELS[Math.floor(Math.random() * VOWELS.length)], mul = .9 + Math.random() * .25;
    const src = ctx.createBufferSource(), a = filter('bandpass', f1 * mul, 5.5), b = filter('bandpass', f2 * mul, 7), hs = filter('highpass', 5200, .6);
    const env = ctx.createGain(), syl = ctx.createGain(), mod = ctx.createOscillator(), md = ctx.createGain(), p = ctx.createPanner(), out = ctx.createGain(), sib = ctx.createGain();
    src.buffer = noise; src.loop = true; src.playbackRate.value = .85 + Math.random() * .4; src.start(t, Math.random() * 4);
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 5; p.rolloffFactor = .9;
    p.positionX.value = position[0] + (Math.random() - .5) * 5; p.positionY.value = position[1] + (Math.random() - .5) * 2.5; p.positionZ.value = position[2] + (Math.random() - .3) * 3;
    mod.frequency.value = 4 + Math.random() * 4; md.gain.value = .45; syl.gain.value = .55; mod.connect(md); md.connect(syl.gain); mod.start(t);
    src.connect(a); a.connect(b); b.connect(syl); src.connect(hs); hs.connect(sib); sib.gain.value = .22; sib.connect(syl);
    syl.connect(env); env.connect(out); out.connect(p); p.connect(master); const rv = ctx.createGain(); rv.gain.value = .6; p.connect(rv); rv.connect(reverb);
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(level, t + .25); env.gain.setValueAtTime(level, t + dur - .45); env.gain.linearRampToValueAtTime(0, t + dur);
    out.gain.value = 1; src.stop(t + dur + .05); mod.stop(t + dur + .05);
    voice([src, a, b, hs, env, syl, mod, md, p, out, sib, rv], [src, mod], t + dur + .1);
  }
  function crack(level = .1) {
    if (!live) return; const t = now(), len = .02 + Math.random() * .05, s = ctx.createBufferSource(), hp = filter('highpass', 1500 + Math.random() * 2500, .8), g = ctx.createGain();
    s.buffer = noise; s.playbackRate.value = 1.4 + Math.random(); s.connect(hp); hp.connect(g); g.connect(spatial);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + .004); g.gain.exponentialRampToValueAtTime(.0008, t + len); s.start(t, Math.random() * 5); s.stop(t + len + .02);
    voice([s, hp, g], [s], t + len + .05);
  }
  let whisperAcc = 0, crackAcc = 0, last = 0;
  const api = {
    // open 0..1, energy 0..1.2, tell 0..1 (silenzio che aspira un istante prima), invade 0..1 (dopo l'attraversamento), closing 0..1
    drive(open, energy, tell = 0, invade = 0, closing = 0) {
      if (!live) return; const t = now(), dt = Math.min(.5, Math.max(0, t - last)); last = t;
      const duck = 1 - .85 * tell, fade = 1 - .92 * closing;
      master.gain.setTargetAtTime(.9 * fade * duck, t, .12);
      rumbleG.gain.setTargetAtTime((.05 + .52 * open * (.5 + .5 * energy) + .22 * invade * (1 - closing)) * (open > .01 ? 1 : 0), t, .35);
      subG.gain.setTargetAtTime(.035 * open * (1 + energy), t, .4);
      rbp.frequency.setTargetAtTime(150 * Math.exp(3.1 * open + 1.0 * tell), t, .25);
      riseG.gain.setTargetAtTime(.2 * open * (1 - invade) * (1 - closing) + .1 * tell, t, .3);
      airG.gain.setTargetAtTime(.5 * invade * (1 - closing) * Math.max(0, 1 - invade * .55), t, .3);
      // sussurri: piu' fitti con l'apertura, uno sciame all'invasione, poi si spengono
      whisperAcc += dt * (open * 1.1 + 2.2 * Math.max(0, 1 - invade * 1.6) * (invade > 0 ? 1 : 0)) * (1 - closing) * (1 - tell);
      while (whisperAcc >= 1) { whisperAcc -= 1; whisper(.07 + .08 * Math.min(1, open + invade)); }
      crackAcc += dt * (.4 + 5 * energy * open) * (1 - closing * .8);
      while (crackAcc >= 1) { crackAcc -= 1; crack(.03 + .09 * Math.random() * (.4 + energy)); }
    },
    invade() {
      if (!live) return; const t = now();
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(74, t); o.frequency.exponentialRampToValueAtTime(23, t + 2.2);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.9, t + .03); g.gain.exponentialRampToValueAtTime(.001, t + 2.4); o.connect(g); g.connect(master); o.start(t); o.stop(t + 2.5);
      const s = ctx.createBufferSource(), lp = filter('lowpass', 5200, .9), ng = ctx.createGain(); s.buffer = noise; s.playbackRate.value = .9; s.connect(lp); lp.connect(ng); ng.connect(spatial);
      lp.frequency.setValueAtTime(5200, t); lp.frequency.exponentialRampToValueAtTime(260, t + 2.6); ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(.8, t + .05); ng.gain.exponentialRampToValueAtTime(.002, t + 2.8);
      s.start(t, Math.random() * 3); s.stop(t + 2.9);
      voice([o, g, s, lp, ng], [o, s], t + 2.9);
      for (let i = 0; i < 6; i++) setTimeout(() => whisper(.1), 120 + i * 140);
    },
    stop(fade = 1.5) {
      if (!live) return; live = false; const t = now();
      master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(0, t, Math.max(.05, fade / 3));
      setTimeout(() => { for (const s of sources) { try { s.stop(); } catch (_) {} } for (const n of nodes) { try { n.disconnect(); } catch (_) {} } for (const v of voices) { for (const s of v.sourcesV) { try { s.stop(); } catch (_) {} } } }, fade * 1000 + 900);
    },
    whisper, crack,
  };
  return api;
}
