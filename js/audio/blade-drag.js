// La lama trascinata sulla pietra, sintetizzata: rumore granuloso + tre risonanze del ferro + un fondo sordo,
// posato sulla punta (si avvicina con lui). `tick` e' lo schiocco di una scintilla.
export function createBladeDrag() {
  let ctx = null, env, pan, noise, wait = 0, jitter = 1, loop = null;

  function grain(c) {                     // pietra: rumore con intensita' irregolare e qualche scatto
    const b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = b.getChannelData(0);
    let level = .5, target = .5;
    for (let i = 0; i < d.length; i++) {
      if (i % 700 === 0) target = .15 + Math.random() * .85;
      level += (target - level) * .006;
      d[i] = (Math.random() * 2 - 1) * level * level + (Math.random() < .0004 ? (Math.random() - .5) * 3 : 0);
    }
    return b;
  }

  function build(bus) {
    ctx = bus.ctx; noise = grain(ctx);
    const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
    env = ctx.createGain(); env.gain.value = 0;
    const part = (type, f, q, level) => { const fl = ctx.createBiquadFilter(), g = ctx.createGain(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = level; src.connect(fl); fl.connect(g); g.connect(env); };
    part('bandpass', 2300, 1.4, .9);      // graffio
    part('bandpass', 1870, 22, 2.2); part('bandpass', 3140, 28, 2); part('bandpass', 4720, 32, 1.6);   // il ferro canta
    part('lowpass', 260, .7, .8);         // il peso
    pan = ctx.createPanner(); pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 2.5; pan.rolloffFactor = 1;
    const wet = ctx.createGain(); wet.gain.value = .5;
    env.connect(pan); pan.connect(bus.out); pan.connect(wet); wet.connect(bus.verb);
    src.start(); loop = src;
  }

  function tick() {
    const t = ctx.currentTime, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise; f.type = 'bandpass'; f.frequency.value = 4500 + Math.random() * 2500; f.Q.value = 9;
    g.gain.setValueAtTime(1.6, t); g.gain.exponentialRampToValueAtTime(.001, t + .07);
    src.connect(f); f.connect(g); g.connect(pan); src.onended = () => g.disconnect(); src.start(t, Math.random() * 2, .08);
  }

  return {
    // finito per sempre: spegne in un decimo e libera il rumore
    stop() { if (!env) return; env.gain.setTargetAtTime(0, ctx.currentTime, .03); loop.stop(ctx.currentTime + .2); const last = pan; loop.onended = () => last.disconnect(); env = null; },
    get level() { return env?.gain.value ?? 0; },
    // tip: posizione della punta nel mondo, oppure null (non striscia). step: 0..1 dentro il passo
    update(bus, tip, step, spark, dt) {
      if (!bus) return;
      if (!env) { if (!tip) return; build(bus); }
      if ((wait -= dt) <= 0) { wait = .05 + Math.random() * .09; jitter = .55 + Math.random() * .45; }
      const push = .35 + .65 * Math.max(0, Math.sin(step * Math.PI));   // a ogni passo uno strattone
      env.gain.setTargetAtTime(tip ? .65 * push * jitter : 0, ctx.currentTime, tip ? .035 : .08);
      if (!tip) return;
      pan.positionX.value = tip.x; pan.positionY.value = tip.y; pan.positionZ.value = tip.z;
      if (spark) tick();
    },
  };
}
