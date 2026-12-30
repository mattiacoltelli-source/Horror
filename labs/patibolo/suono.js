// Il suono del quartiere, tutto generato dal browser (nessun file): vento a raffiche ovunque, e vicino ai fuochi il crepitio
// delle braci con il loro sfrigolio; con le fiamme accese anche il rombo basso. createSuono(fires, bus?) -> { start, update, setFlames, level }.
// bus() -> { ctx, out } aggancia l'audio di un gioco; senza, se ne crea uno suo.
export function createSuono(fires, bus) {
  const spots = fires.filter((f) => !f.smoke).map((f) => f.p);
  let ctx = null, dest = null, volume = 1, rain = 0, drops, patter, out, noise, wind, whistle, pipe, hiss, roar, near = 0, pan = 0, flames = true, t = 0, nextPop = 0, nextGust = 0, gust = .6;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // rumore di 4 secondi: bianco, oppure scuro (integrato) per il corpo del vento; la coda sfuma nell'inizio
  const buffer = (dark) => {
    const n = ctx.sampleRate * 4, fade = ctx.sampleRate / 4, raw = new Float32Array(n + fade); let last = 0;
    for (let i = 0; i < raw.length; i++) { const w = Math.random() * 2 - 1; if (dark) { last = (last + .02 * w) / 1.02; raw[i] = last * 3.5; } else raw[i] = w; }
    for (let i = 0; i < fade; i++) { const k = i / fade; raw[i] = raw[i] * k + raw[n + i] * (1 - k); }
    const b = ctx.createBuffer(1, n, ctx.sampleRate); b.getChannelData(0).set(raw.subarray(0, n)); return b;
  };
  const node = (kind, props) => { const x = ctx[kind](); for (const [k, v] of Object.entries(props)) if (x[k]?.setValueAtTime) x[k].value = v; else x[k] = v; return x; };
  const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); };
  // un letto continuo: rumore -> filtro -> volume (e, se serve, posizione a destra o sinistra)
  const bed = (buf, type, frequency, Q, at = 0, side = false) => {
    const src = node('createBufferSource', { buffer: buf, loop: true }), filter = node('createBiquadFilter', { type, frequency, Q }), gain = node('createGain', { gain: 0 });
    const panner = side && ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    chain(src, filter, gain, ...(panner ? [panner] : []), out); src.start(0, at); return { filter, gain, panner };
  };

  // uno scoppiettio: un colpetto di rumore filtrato; ogni tanto uno schiocco piu' grosso
  const pop = (when) => {
    const big = Math.random() < .07, len = big ? .05 + Math.random() * .07 : .004 + Math.random() * .018;
    const src = node('createBufferSource', { buffer: noise.white, playbackRate: .7 + Math.random() * .8 });
    const filter = node('createBiquadFilter', { type: 'bandpass', frequency: big ? 500 + Math.random() * 1100 : 1400 + Math.random() * 4200, Q: big ? 1.1 : 2 + Math.random() * 3 });
    const gain = node('createGain', { gain: 0 }), peak = near * (big ? 2.6 : .4 + Math.random() ** 2 * 1.9) * (flames ? 1 : .85);
    gain.gain.setValueAtTime(0, when); gain.gain.linearRampToValueAtTime(peak, when + .0015); gain.gain.exponentialRampToValueAtTime(.0001, when + len);
    const panner = ctx.createStereoPanner ? node('createStereoPanner', { pan: clamp(pan + (Math.random() - .5) * .5, -1, 1) }) : null;
    chain(src, filter, gain, ...(panner ? [panner] : []), out);
    src.onended = () => { src.disconnect(); filter.disconnect(); gain.disconnect(); panner?.disconnect(); };
    src.start(when, Math.random() * 3.5, len + .02);
  };

  const build = () => {
    out = node('createGain', { gain: 0 }); out.connect(dest ?? ctx.destination); out.gain.setTargetAtTime(.9 * volume, ctx.currentTime, .7);
    noise = { white: buffer(false), dark: buffer(true) };
    wind = bed(noise.dark, 'lowpass', 420, .4);
    whistle = bed(noise.white, 'bandpass', 620, 5, 1.3);
    pipe = bed(noise.white, 'bandpass', 270, 7, 2.6);   // il fischio fra le case sventrate
    hiss = bed(noise.white, 'bandpass', 3400, .8, .7, true);
    roar = bed(noise.dark, 'lowpass', 190, .7, 2.1, true);
    drops = bed(noise.white, 'highpass', 2600, .3, 1.9); patter = bed(noise.white, 'bandpass', 950, .6, 3.1);   // la pioggia: il fruscio fitto e il battere sul selciato
  };

  return {
    get context() { return ctx; }, get out() { return out; }, get near() { return near; },
    // il browser lascia suonare solo dopo un tocco: si puo' chiamare quante volte si vuole
    start() {
      if (!ctx && bus) { const b = bus(); if (!b) return; ctx = b.ctx; dest = b.out; build(); }
      if (!ctx) { const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return; try { ctx = new AC(); build(); } catch (_) { ctx = null; return; } }
      if (!bus && ctx.state !== 'running') ctx.resume().catch(() => {});
    },
    hide(hidden) { if (ctx) (hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); },
    setFlames(v) { flames = v; },
    setRain(v) { rain = v; },
    level(v) { volume = v; if (out) out.gain.setTargetAtTime(.9 * v, ctx.currentTime, .3); },
    update(dt, camera) {
      if (!ctx || ctx.state !== 'running' || volume < .01) return;
      t += dt;
      // quanto si e' vicini alle braci, e da che parte stanno (le tre piu' vicine)
      const e = camera.matrixWorld.elements; let sum = 0, side = 0;
      const closest = spots.map((p) => [Math.hypot(p.x - camera.position.x, p.y - camera.position.y, p.z - camera.position.z), p]).sort((a, b) => a[0] - b[0]).slice(0, 3);
      closest.forEach(([d, p], i) => { const k = clamp(1 - (d - 1) / 11, 0, 1) ** 2 * (i ? .3 : 1); sum += k; side += k * ((p.x - camera.position.x) * e[0] + (p.z - camera.position.z) * e[2]) / Math.max(d, 1); });
      near = Math.min(1, sum); pan = sum > 0 ? clamp(side / sum, -.9, .9) : 0;
      const now = ctx.currentTime;
      drops.gain.gain.setTargetAtTime(.022 * rain, now, .5); patter.gain.gain.setTargetAtTime(rain * .05 * (.85 + .15 * Math.sin(t * 1.3) * Math.sin(t * 3.7)), now, .3);
      if (t > nextGust) { nextGust = t + 2 + Math.random() * 4; gust = .3 + Math.random() * .7; }
      wind.gain.gain.setTargetAtTime(.09 + gust * .17, now, 1.4); wind.filter.frequency.setTargetAtTime(260 + gust * 420, now, 1.8);
      whistle.gain.gain.setTargetAtTime(.012 * gust * gust, now, 1.1); whistle.filter.frequency.setTargetAtTime(480 + gust * 380 + Math.sin(t * .7) * 60, now, .8);
      pipe.gain.gain.setTargetAtTime(.02 * Math.max(0, gust - .45), now, 1.6); pipe.filter.frequency.setTargetAtTime(230 + gust * 110, now, 1.5);
      hiss.gain.gain.setTargetAtTime(near * .035 * (.7 + .3 * Math.sin(t * 5.3) * Math.sin(t * 2.1)), now, .1);
      roar.gain.gain.setTargetAtTime(flames ? near * near * .34 * (.8 + .2 * Math.sin(t * 7.1) * Math.sin(t * 3.3)) : near * .05, now, .2);
      for (const b of [hiss, roar]) b.panner?.pan.setTargetAtTime(pan * .7, now, .15);
      // gli scoppiettii si prenotano un poco in anticipo, a intervalli irregolari
      if (nextPop < now) nextPop = now;
      while (near > .02 && nextPop < now + .12) { pop(nextPop); nextPop += -Math.log(1 - Math.random()) / (2 + near * (flames ? 16 : 11)); }
    },
  };
}
