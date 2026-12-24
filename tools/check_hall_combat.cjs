// Regole del combattimento nella sala (senza grafica): ogni colpo si puo' schivare, il gesto ha una soglia e non si registra due volte.
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
(async () => {
  const R = await import(pathToFileURL(path.join(__dirname, '../js/events/hall-combat-rules.js')));
  assert.equal(R.PATTERN.length, 3);
  assert.equal(R.MARKS % R.PATTERN.length, 0, 'le bruciature si dividono tra i colpi');
  assert.deepEqual([...new Set(R.PATTERN.flatMap((P) => P.items.map(R.needed)))].sort(), ['left', 'right'], 'sfera, frattura e mano: si schiva di lato');
  assert.equal(R.swipeDir(4, 3, 30), null, 'un tocco non e\' uno swipe');
  assert.equal(R.swipeDir(40, 38, 30), null, 'diagonale: nessun comando');
  assert.deepEqual([[-60, 4], [60, -4], [3, -60], [-3, 60]].map(([x, y]) => R.swipeDir(x, y, 30)), ['left', 'right', 'up', 'down']);
  // ogni passo giocato con un gesto per colpo, dato a varie distanze dall'impatto: deve sempre esistere un margine di almeno 0,3 s
  for (const [n, P] of R.PATTERN.entries()) {
    const impacts = P.items.map((it) => ({ need: R.needed(it), at: P.warn + (it.at || 0) }));
    for (let lead = .1; lead <= .4001; lead += .05) {
      const D = R.createDodge(); let next = 0, done = 0;
      for (let t = 0; t < 8; t += 1 / 60) {
        const a = impacts[next];
        if (a && t >= a.at - lead) { assert.ok(D.start(a.need, P.window), `passo ${n + 1}: gesto rifiutato (anticipo ${lead.toFixed(2)})`); next++; }
        D.step(1 / 60);
        const b = impacts[done];
        if (b && t >= b.at) { assert.ok(D.evades(b.need), `passo ${n + 1} colpo ${done + 1} (${b.need}): non schivato con anticipo ${lead.toFixed(2)}`); done++; }
      }
      assert.equal(done, impacts.length);
    }
  }
  const D = R.createDodge(); assert.ok(D.start('left', .8)); assert.equal(D.start('left', .8), false, 'lo stesso gesto non si registra due volte'); assert.equal(D.start('right', .8), false, 'nello stesso istante no');
  for (let i = 0; i < 90; i++) D.step(1 / 60); assert.equal(D.x, 0, 'torna al centro');
  console.log('OK regole del combattimento');
})().catch((e) => { console.error(e.message); process.exit(1); });
