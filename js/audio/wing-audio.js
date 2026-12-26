// Colpo d'ala: soffio grave d'aria piu' un fruscio di piume. Usa il canale gia' esistente (audio.bus), nessun file da scaricare.
let noise = null;
export function wingBeat(audio, power = 1, position = null, camera = null) {
  const bus = audio?.bus?.(); if (!bus) return; const { ctx, out, verb } = bus, t = ctx.currentTime;
  if (!noise || noise.sampleRate !== ctx.sampleRate) { noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  let far = 1; if (position && camera) far = Math.min(1, 26 / Math.max(8, position.distanceTo(camera.position)));
  const mix = ctx.createGain(); mix.gain.value = Math.min(1, power) * far * far * .9; mix.connect(out); if (verb) { const s = ctx.createGain(); s.gain.value = .7; mix.connect(s); s.connect(verb); }
  for (const [type, f0, f1, q, g, dur, at] of [['lowpass', 90, 260, .7, 1, .75, 0], ['bandpass', 520, 1500, .8, .16, .42, .10]]) {
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), a = ctx.createGain(); n.buffer = noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t + at); f.frequency.linearRampToValueAtTime(f1, t + at + dur * .4); f.frequency.linearRampToValueAtTime(f0 * .7, t + at + dur);
    a.gain.setValueAtTime(0, t + at); a.gain.linearRampToValueAtTime(g, t + at + dur * .38); a.gain.linearRampToValueAtTime(0, t + at + dur); n.connect(f); f.connect(a); a.connect(mix); n.start(t + at, Math.random()); n.stop(t + at + dur + .05);
    if (at) n.onended = () => mix.disconnect();
  }
}
