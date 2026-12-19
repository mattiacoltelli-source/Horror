// Suono del Pac-Man demoniaco (sala della folla, versione Alice), tutto sintetizzato: un sub che cresce quando compare, un ringhio basso che segue l'apertura
// della bocca (la frequenza scende mentre si apre), un risucchio d'aria che sale con la quantita' di fumo che entra, un colpo sordo quando la bocca si chiude.
// Posizionale (HRTF) sul punto della bocca. drive(open 0..1, suck 0..1, level 0..1); close() = il colpo finale; stop(sec).
export function createPacmanAudio(ctx, noise, output, reverb, position) {
  const nodes = [], sources = []; let live = true;
  const own = (n) => (nodes.push(n), n), now = () => ctx.currentTime;
  const gain = (v = 0) => { const g = own(ctx.createGain()); g.gain.value = v; return g; };
  const filter = (type, f, q = .7) => { const b = own(ctx.createBiquadFilter()); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const osc = (freq, type = 'sine') => { const o = own(ctx.createOscillator()); o.type = type; o.frequency.value = freq; o.start(now()); sources.push(o); return o; };
  const master = gain(0), pan = own(ctx.createPanner()); pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 8; pan.rolloffFactor = .7;
  pan.positionX.value = position[0]; pan.positionY.value = position[1]; pan.positionZ.value = position[2];
  master.connect(pan); pan.connect(output); const send = gain(.5); pan.connect(send); send.connect(reverb);
  master.gain.setTargetAtTime(1, now(), .4);
  // sub che cresce
  const sub = osc(38), sub2 = osc(39.4), subG = gain(0); sub.connect(subG); sub2.connect(subG); subG.connect(master);
  // ringhio: dente di sega filtrato, modulato in ampiezza come una masticazione lenta
  const grr = osc(70, 'sawtooth'), grr2 = osc(35.5, 'square'), glp = filter('lowpass', 240, 1.4), grG = gain(0), chew = osc(2.1), chewG = gain(0);
  grr.connect(glp); grr2.connect(glp); glp.connect(grG); grG.connect(master); chew.connect(chewG); chewG.connect(grG.gain);
  // risucchio: rumore a banda che sale e si stringe
  const air = own(ctx.createBufferSource()); air.buffer = noise; air.loop = true; air.playbackRate.value = .9; air.start(now(), Math.random() * 3); sources.push(air);
  const abp = filter('bandpass', 300, 1.1), airG = gain(0); air.connect(abp); abp.connect(airG); airG.connect(master);
  const T = (p, v, k = .12) => p.setTargetAtTime(v, now(), k);
  const A = {
    drive(open = 0, suck = 0, level = 1) {
      if (!live) return;
      T(subG.gain, .5 * level * (.35 + .65 * Math.max(open, suck)), .25);
      T(grG.gain, .16 * level * (.2 + .8 * open), .2); T(chewG.gain, .06 * level * open, .3);
      T(grr.frequency, 76 - 30 * open, .25); T(grr2.frequency, 38 - 15 * open, .25);
      T(abp.frequency, 260 + 1500 * suck * suck, .2); T(abp.Q, 1.1 + 2.2 * suck, .3); T(airG.gain, .55 * level * suck, .2);
    },
    close() {
      if (!live) return; const t = now(), o = ctx.createOscillator(), g = ctx.createGain(); nodes.push(o, g);
      o.type = 'sine'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(30, t + .5);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.9, t + .015); g.gain.exponentialRampToValueAtTime(.0008, t + 1.1);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 1.2); sources.push(o);
    },
    stop(sec = 1.2) {
      if (!live) return; live = false; master.gain.setTargetAtTime(0, now(), Math.max(.05, sec / 4));
      setTimeout(() => { for (const s of sources) { try { s.stop(); } catch (_) {} } for (const n of nodes) { try { n.disconnect(); } catch (_) {} } }, sec * 1000 + 300);
    },
  };
  return A;
}
