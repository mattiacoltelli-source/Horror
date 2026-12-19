// Riconoscimento del Pac-Man disegnato: forme giuste accettate, sbagliate rifiutate, direzione della bocca corretta. node tools/check_pacman_shape.cjs
const assert = require('node:assert/strict');
(async () => {
  const { recognize, recognizeStroke } = await import('../js/events/pacman-shape.js');
  let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const arc = (cx, cy, r, a0, sweep, n = 60, jitter = .02) => Array.from({ length: n }, (_, i) => { const a = a0 + sweep * i / (n - 1), rr = r * (1 + (rnd() - .5) * jitter * 2); return { x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr }; });
  const D = Math.PI / 180;
  // 1) Pac-Man con la bocca a destra (gap centrato su 0 gradi): parte dal labbro alto (+35) e gira per 290 gradi
  let r = recognizeStroke(arc(.5, .6, .24, 35 * D, 290 * D)); assert.ok(r.ok, JSON.stringify(r)); assert.ok(Math.abs(r.mouth.x - 1) < .12 && Math.abs(r.mouth.y) < .12, 'bocca a destra ' + JSON.stringify(r.mouth)); assert.ok(Math.abs(r.radius - .24) < .02);
  // 2) bocca a sinistra, verso opposto (orario)
  r = recognizeStroke(arc(.5, .6, .2, 140 * D, -280 * D)); assert.ok(r.ok, JSON.stringify(r)); assert.ok(r.mouth.x < -.9, 'bocca a sinistra ' + JSON.stringify(r.mouth));
  // 3) con le due linee verso il centro (la fetta)
  const c = { x: .5, y: .55 }, big = arc(c.x, c.y, .22, 30 * D, 300 * D), toC = Array.from({ length: 12 }, (_, i) => { const e = big[big.length - 1], k = (i + 1) / 12; return { x: e.x + (c.x - e.x) * k, y: e.y + (c.y - e.y) * k }; }), back = Array.from({ length: 12 }, (_, i) => { const s = big[0], k = (i + 1) / 12; return { x: c.x + (s.x - c.x) * k, y: c.y + (s.y - c.y) * k }; });
  r = recognizeStroke([...big, ...toC, ...back]); assert.ok(r.ok, 'con le linee al centro ' + JSON.stringify(r)); assert.ok(r.mouth.x > .85);
  // 4) disegnato in due mosse
  const two = arc(.5, .6, .22, 40 * D, 150 * D, 30), two2 = arc(.5, .6, .22, 190 * D, 130 * D, 30); assert.ok(recognize([two, two2]).ok, 'due tratti');
  // 5) rifiuti: cerchio chiuso, linea, mezzaluna piccola, scarabocchio, punto, cerchio minuscolo, tratto che torna indietro
  const bad = { chiuso: arc(.5, .5, .25, 0, 6.5), linea: Array.from({ length: 40 }, (_, i) => ({ x: .2 + i * .015, y: .5 + (rnd() - .5) * .01 })), mezzaluna: arc(.5, .5, .25, 0, 120 * D), scarabocchio: Array.from({ length: 50 }, () => ({ x: rnd(), y: rnd() })), punto: [{ x: .5, y: .5 }, { x: .5, y: .5 }], minuscolo: arc(.5, .5, .04, 20 * D, 300 * D), tre: arc(.5, .5, .25, 0, 200 * D).concat(arc(.5, .5, .25, 200 * D, -150 * D)) };
  for (const [k, s] of Object.entries(bad)) { const q = recognizeStroke(s); assert.ok(!q.ok, 'rifiutato: ' + k + ' ' + JSON.stringify(q)); }
  // 6) un cerchio disegnato male (ovale molto schiacciato) non passa
  assert.ok(!recognizeStroke(arc(.5, .5, .25, 20 * D, 300 * D).map((p) => ({ x: p.x, y: .5 + (p.y - .5) * .35 }))).ok, 'ovale schiacciato rifiutato');
  // 7) tolleranza: scarabocchio di mano (jitter 8%) accettato
  assert.ok(recognizeStroke(arc(.5, .6, .24, 35 * D, 285 * D, 90, .08)).ok, 'mano un po\' tremante accettata');
  console.log('check_pacman_shape: ok');
})().catch((e) => { console.error(e); process.exit(1); });
