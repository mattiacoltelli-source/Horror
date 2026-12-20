// Sigillo del Pac-Man (sala della folla, Alice): logica pura del disegno guidato. node tools/check_pacman_sigil.cjs
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
(async () => {
  const { sigilPath, createSigilTracker, SIGIL } = await import(pathToFileURL(path.resolve(__dirname, '../js/events/pacman-sigil.js')).href);
  const R = 118, cx = 195, cy = 390, P = sigilPath(cx, cy, R), tol = Math.max(SIGIL.tolMin, R * SIGIL.tolK);
  assert.equal(P.pts.length, SIGIL.samples); assert.ok(Math.abs(P.length - R * (2 * Math.PI - 2 * SIGIL.mouth + 2)) < 1e-6, 'lunghezza del tracciato');
  assert.ok(Math.hypot(P.pts[0].x - cx, P.pts[0].y - cy) < 1e-6, 'parte dall\'apice'); assert.ok(Math.hypot(P.pts.at(-1).x - cx, P.pts.at(-1).y - cy) < 1e-6, 'finisce all\'apice');
  const mk = () => { const T = createSigilTracker(); T.setPath(P, tol); return T; };
  const trace = (T, pts, jit = 0, skip = 1) => { T.down(pts[0].x, pts[0].y); for (let i = skip; i < pts.length; i += skip) T.move(pts[i].x + Math.sin(i * 1.7) * jit, pts[i].y + Math.cos(i * 2.3) * jit); T.up(); };
  // 1) ripassare tutta la figura (con tremolio del dito) la completa
  { const T = mk(); trace(T, P.pts, tol * .5); assert.ok(T.done, 'disegno completo: ' + T.progress().toFixed(2)); }
  // 2) un dito veloce (grandi salti tra un punto e l'altro) non perde pezzi
  { const T = mk(); trace(T, P.pts, 0, 6); assert.ok(T.done, 'dito veloce: ' + T.progress().toFixed(2)); }
  // 3) verso opposto e partenza da un altro punto vanno bene (nessun obbligo di ordine)
  { const T = mk(); const rev = P.pts.slice().reverse(); trace(T, rev.slice(40).concat(rev.slice(0, 41)), 3); assert.ok(T.done, 'altro verso/partenza'); }
  // 4) piu' tratti (dito alzato a meta') si sommano
  { const T = mk(); trace(T, P.pts.slice(0, 80), 3); assert.ok(!T.done, 'a meta\' non basta'); trace(T, P.pts.slice(70), 3); assert.ok(T.done, 'due tratti'); }
  // 5) un cerchio intero senza spicchio (senza le due linee verso il centro) NON basta
  { const T = mk(); const circ = []; for (let i = 0; i <= 200; i++) { const a = i / 200 * Math.PI * 2; circ.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R }); } trace(T, circ, 2); assert.ok(!T.done, 'cerchio senza bocca: ' + T.progress().toFixed(2)); }
  // 6) un cerchio piu' piccolo / un'altra forma non basta
  { const T = mk(); const c2 = []; for (let i = 0; i <= 200; i++) { const a = i / 200 * Math.PI * 2; c2.push({ x: cx + Math.cos(a) * R * .5, y: cy + Math.sin(a) * R * .5 }); } trace(T, c2, 2); assert.ok(!T.done && T.progress() < .4, 'cerchio piccolo'); }
  // 7) scarabocchiare a tappeto azzera il progresso (non si completa a caso)
  { const T = mk(); T.down(10, 10); let k = 0; for (let i = 0; i < 4000 && !T.done; i++) { T.move(5 + ((i * 97) % 380), 5 + ((i * 53) % 830)); k++; } assert.ok(!T.done, 'scarabocchio'); assert.ok(T.resets >= 1 || T.progress() < .5, 'scarabocchio azzera'); }
  // 8) un tratto solo parziale mostra l'avanzamento ma non finisce
  { const T = mk(); trace(T, P.pts.slice(0, 75), 2); const pr = T.progress(); assert.ok(pr > .4 && pr < .9 && !T.done, 'avanzamento ' + pr.toFixed(2)); }
  // 9) l'aiuto riempie il disegno
  { const T = mk(); T.fill(); assert.ok(T.done); }
  console.log('OK pacman sigil');
})().catch((e) => { console.error(e); process.exit(1); });
