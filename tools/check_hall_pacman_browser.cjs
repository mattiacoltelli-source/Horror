// Sala della folla, versione Alice: Pac-Man disegnato con il dito. BASE=http://localhost:8123/ node tools/check_hall_pacman_browser.cjs  (PACMAN_OUT=<cartella> salva gli screenshot)
const assert = require('assert'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const out = process.env.PACMAN_OUT || '', base = process.env.BASE || 'http://localhost:8123/';
if (out) fs.mkdirSync(out, { recursive: true });
async function boot(browser, query) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: false, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + query, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__g && !document.getElementById('enter').disabled, null, { timeout: 170000 });
  await page.click('#enter'); await page.waitForFunction(() => document.getElementById('intro').classList.contains('hidden'), null, { timeout: 170000 });
  await page.evaluate(() => { __g.hold = true; });
  return { ctx, page, errors };
}
async function toPortal(page) {
  const ZE = -50;
  await page.evaluate((z) => { __g.player.pos.z = z + 4.5; for (let i = 0; i < 4; i++) __g.sim(.5, 1 / 30); }, ZE);
  await page.waitForFunction(() => ['burst', 'void', 'portal'].includes(__g.door.state), null, { timeout: 60000 });
  await page.evaluate((z) => { __g.player.pos.z = z - 2.0; }, ZE);
  for (let i = 0; i < 60; i++) { await page.evaluate(() => __g.sim(.5, 1 / 30)); if (await page.evaluate(() => __g.door.state === 'portal')) break; }
}
const shot = async (page, name) => { if (out) await page.screenshot({ path: path.join(out, name + '.png') }); };
const arc = async (page, cx, cy, r, a0, a1, n = 70) => {
  const P = (a) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  await page.mouse.move(...P(a0)); await page.mouse.down();
  for (let i = 1; i <= n; i++) { await page.mouse.move(...P(a0 + (a1 - a0) * i / n)); }
  await page.mouse.up();
};
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const results = {};
  try {
    // ---- 1) senza Alice niente cambia: nessun gate, il tempo della sala non si ferma mai
    { const { ctx, page, errors } = await boot(browser, '?start=porta&debug=1'); await toPortal(page);
      const info = await page.evaluate(() => { const A = __g.hall.alice; let held = false; for (let i = 0; i < 90; i++) { __g.sim(.5, 1 / 30); if (A.holding) held = true; } return { gate: !!A.gate, held, done: A.done, overlay: !!document.getElementById('pacman-draw') }; });
      assert.equal(info.gate, false, 'versione normale: nessun Pac-Man'); assert.equal(info.held, false); assert.equal(info.overlay, false); assert.ok(info.done, 'la sala finisce da sola come prima');
      assert.deepEqual(errors, [], 'nessun errore (normale)'); results.normal = info; await ctx.close(); }
    // ---- 2) Alice: il tempo si ferma, si disegna, il Pac-Man risucchia tutte le figure
    { const { ctx, page, errors } = await boot(browser, '?per=alice&start=porta&debug=1'); await toPortal(page);
      assert.equal(await page.evaluate(() => !!__g.hall.alice.gate), true, 'Alice: gate presente');
      await page.evaluate(() => { const A = __g.hall.alice; for (let i = 0; i < 160 && !A.holding; i++) __g.sim(.25, 1 / 30); });
      const hold = await page.evaluate(() => { const A = __g.hall.alice, o = document.getElementById('pacman-draw'); return { holding: A.holding, state: A.gate.state, t: A.t, alive: A.debug.C.filter((c) => !c.dead && c.vis > .02).length, frozen: __g.player.frozen, pe: o && o.style.pointerEvents, op: o && o.style.opacity }; });
      assert.ok(hold.holding && hold.state === 'draw', 'tempo fermo, lavagna aperta ' + JSON.stringify(hold)); assert.ok(hold.alive >= 6, 'le figure sono in sala (' + hold.alive + ')'); assert.ok(hold.frozen, 'giocatore fermo'); assert.equal(hold.pe, 'auto');
      // il tempo resta fermo finche' non si disegna
      const t0 = await page.evaluate(() => { __g.sim(6, 1 / 30); return { t: __g.hall.alice.t, state: __g.hall.alice.gate.state, phase: __g.hall.alice.phase }; });
      assert.ok(Math.abs(t0.t - hold.t) < 1e-6 && t0.state === 'draw', 'senza disegno il tempo non avanza (' + JSON.stringify(t0) + ')'); await shot(page, '1-lavagna');
      const W = 390, H = 844, cx = W / 2, cy = H * .47, r = Math.min(W, H) * .25;
      // scarabocchi e cerchio chiuso: non passano, nessuna sconfitta
      await page.mouse.move(60, 120); await page.mouse.down(); for (let i = 0; i < 20; i++) await page.mouse.move(60 + i * 12, 120 + (i % 2) * 40); await page.mouse.up();
      await arc(page, cx, cy, r, 0, Math.PI * 2.05); await page.evaluate(() => __g.sim(.5, 1 / 30));
      const bad = await page.evaluate(() => ({ state: __g.hall.alice.gate.state, attempts: __g.hall.alice.gate.attempts, over: __g.hall.alice.done })); assert.equal(bad.state, 'draw'); assert.ok(bad.attempts >= 2 && !bad.over, 'tentativi sbagliati: si resta in disegno ' + JSON.stringify(bad));
      // Pac-Man con la bocca a destra: arco dal labbro alto (35 gradi) in senso orario fino al labbro basso (325)
      await page.evaluate(() => __g.sim(2.5, 1 / 30));
      const a0 = 35 * Math.PI / 180, a1 = 325 * Math.PI / 180; await page.mouse.move(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r); await page.mouse.down();
      for (let i = 1; i <= 70; i++) { const a = a0 + (a1 - a0) * i / 70; await page.mouse.move(cx + Math.cos(a) * r * (1 + .015 * Math.sin(i)), cy + Math.sin(a) * r * (1 + .015 * Math.cos(i))); } await page.mouse.up();
      await page.evaluate(() => __g.sim(.1, 1 / 30)); await shot(page, '2-disegnato');
      let s = await page.evaluate(() => ({ state: __g.hall.alice.gate.state, res: __g.hall.alice.gate.stats.result })); assert.equal(s.state, 'summon', 'riconosciuto ' + JSON.stringify(s)); assert.ok(s.res.mouth.x > .8, 'bocca a destra');
      const marks = [['3-compare', 1.4], ['4-chiuso', 1.3], ['5-apre', 1.2], ['6-risucchia', 1.4], ['7-risucchia2', 1.2], ['8-risucchia3', 1.3], ['9-ghigno', 3.4]];
      const trace = []; for (const [n, sec] of marks) { await page.evaluate((x) => __g.sim(x, 1 / 30), sec); await shot(page, n); trace.push(await page.evaluate(() => { const g = __g.hall.alice.gate, A = __g.hall.alice; return { st: g.state, mouth: +g.demon.mouth.toFixed(2), fade: +g.demon.uniforms.uFade.value.toFixed(2), alive: A.debug.C.filter((c) => !c.dead && c.vis > .02).length }; })); }
      results.trace = trace; assert.ok(trace.some((x) => x.st === 'feed' && x.alive < hold.alive), 'durante il risucchio le figure diminuiscono ' + JSON.stringify(trace));
      for (let i = 0; i < 60; i++) { if (await page.evaluate(() => __g.hall.alice.gate.state === 'done')) break; await page.evaluate(() => __g.sim(.5, 1 / 30)); }
      const end = await page.evaluate(() => { const A = __g.hall.alice; return { state: A.gate.state, alive: A.debug.C.filter((c) => !c.dead && c.vis > .02).length, holding: A.holding, frozen: __g.player.frozen, vis: A.gate.demon.group.visible }; });
      assert.equal(end.state, 'done'); assert.equal(end.alive, 0, 'tutte le figure risucchiate'); assert.equal(end.holding, false); assert.equal(end.frozen, false, 'giocatore di nuovo libero'); assert.equal(end.vis, false);
      for (let i = 0; i < 60; i++) { if (await page.evaluate(() => __g.hall.alice.done && __g.door.state !== 'portal')) break; await page.evaluate(() => __g.sim(.5, 1 / 30)); }
      const fin = await page.evaluate(() => ({ done: __g.hall.alice.done, door: __g.door.state })); assert.ok(fin.done && fin.door === 'choice', 'la sala prosegue verso la scelta ' + JSON.stringify(fin)); results.alice = { hold, end, fin };
      assert.deepEqual(errors, [], 'nessun errore (Alice)'); await ctx.close(); }
    // ---- 3) ?pacman=0 spegne tutto anche per Alice
    { const { ctx, page, errors } = await boot(browser, '?per=alice&pacman=0&start=porta&debug=1'); await toPortal(page);
      const info = await page.evaluate(() => { const A = __g.hall.alice; let held = false; for (let i = 0; i < 90; i++) { __g.sim(.5, 1 / 30); if (A.holding) held = true; } return { gate: !!A.gate, held, done: A.done }; });
      assert.equal(info.gate, false); assert.equal(info.held, false); assert.ok(info.done); assert.deepEqual(errors, []); await ctx.close(); }
    console.log('PASS hall pacman', JSON.stringify(results));
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
