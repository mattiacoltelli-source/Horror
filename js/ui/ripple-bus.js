// Bus delle onde sullo schermo (nessuna dipendenza): chi vuole un'onda la chiede qui, il passaggio grafico (screen-ripples.js) la disegna.
export const MAXW = 8;
export const rippleBus = {
  now: 0, available: false, waves: [], strength: .5,
  add(x, y, o = {}) { if (!this.available) return; const big = o.big ? 1 : 0; if (this.waves.length >= MAXW) this.waves.shift(); this.waves.push({ x, y, t0: o.t0 ?? this.now, amp: o.amp ?? 1, big, seed: Math.random(), life: big ? 2.6 : 2.0 }); },
  clear() { this.waves.length = 0; },
  prune() { this.waves = this.waves.filter((w) => this.now - w.t0 < w.life); },
  get active() { return this.available && this.waves.length > 0; },
};

