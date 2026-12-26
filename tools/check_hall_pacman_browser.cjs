// Sala della folla, versione Alice: Pac-Man cinematografico (si forma di fianco, la camera entra, risucchia le figure). BASE=http://localhost:8123/ node tools/check_hall_pacman_browser.cjs  (PACMAN_OUT=<cartella> salva gli screenshot)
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
  const results = {}, on = (n) => !process.env.CASI || process.env.CASI.split(',').includes(n);   // CASI=1,2,3 esegue solo quei casi (per lanciarli in parallelo); senza, tutti
  try {
    // ---- 1) tutte le versioni (standard e profili): il Pac-Man c'e' e il tempo della sala si ferma ad aspettare il disegno
    for (const qs of ['?lotta=0&start=porta&debug=1', '?per=elisa&lotta=0&start=porta&debug=1']) if (on('1')) { const { ctx, page, errors } = await boot(browser, qs); await toPortal(page);
      const info = await page.evaluate(() => { const A = __g.hall.alice; let held = false; for (let i = 0; i < 90; i++) { __g.sim(.5, 1 / 30); if (A.holding) held = true; } return { gate: !!A.gate, held, done: A.done, overlay: !!document.getElementById('pacman-sigil') }; });
      assert.equal(info.gate, true, qs + ': c\'e\' il Pac-Man'); assert.equal(info.held, true, qs + ': la sala aspetta il disegno'); assert.equal(info.overlay, true, qs + ': c\'e\' la guida'); assert.equal(info.done, false);
      assert.deepEqual(errors, [], 'nessun errore ' + qs); results[qs] = info; await ctx.close(); }
    // ---- 2) la sequenza precedente (?eclissi=0): il tempo si ferma, parte la ripresa (si forma di fianco, la camera entra, risucchia, esce) e le figure spariscono
    if (on('2')) { const { ctx, page, errors } = await boot(browser, '?per=elisa&eclissi=0&start=porta&debug=1'); await toPortal(page);
      assert.equal(await page.evaluate(() => !!__g.hall.alice.gate), true, 'Alice: gate presente');
      const cam0 = await page.evaluate(() => { const A = __g.hall.alice; for (let i = 0; i < 160 && !A.holding; i++) __g.sim(.25, 1 / 30); const c = __g.camera; return { p: c.position.toArray(), fov: c.fov, holding: A.holding, state: A.gate.state, alive: A.debug.C.filter((x) => !x.dead && x.vis > .02).length, frozen: __g.player.frozen, t: A.t }; });
      assert.ok(cam0.holding && cam0.state === 'draw', 'tempo fermo, tracciato da disegnare subito ' + JSON.stringify(cam0)); assert.ok(cam0.alive >= 6, 'le figure sono in sala (' + cam0.alive + ')'); assert.ok(cam0.frozen, 'giocatore fermo');
      // il tracciato di luce e' subito li' (nessuna attesa): si disegna davvero con il mouse (eventi pointer reali), a meta' non basta, poi si completa
      { const g0 = await page.evaluate(() => { const s = __g.hall.alice.gate.sigil; return { active: s.active, op: document.getElementById('pacman-sigil').style.opacity, pe: document.getElementById('pacman-sigil').style.pointerEvents, pts: s.tr.path.map((p) => [p.x, p.y]) }; });
        assert.ok(g0.active && g0.op === '1' && g0.pe === 'auto', 'tracciato subito attivo ' + JSON.stringify([g0.active, g0.op, g0.pe]));
        await page.evaluate(() => __g.sim(1.5, 1 / 30)); await shot(page, '1a-tracciato');
        const st0 = await page.evaluate(() => ({ st: __g.hall.alice.gate.state, p: __g.camera.position.toArray(), t: __g.hall.alice.t }));
        assert.equal(st0.st, 'draw', 'senza disegno il Pac-Man non esce'); assert.ok(Math.hypot(st0.p[0] - cam0.p[0], st0.p[1] - cam0.p[1], st0.p[2] - cam0.p[2]) < .05, 'camera ferma mentre si disegna');
        const N = g0.pts.length; await page.mouse.move(...g0.pts[0]); await page.mouse.down();
        for (let i = 1; i < Math.floor(N * .55); i++) { await page.mouse.move(g0.pts[i][0] + Math.sin(i) * 4, g0.pts[i][1] + Math.cos(i) * 4); if (i % 4 === 0) await page.evaluate(() => __g.sim(.03, 1 / 30)); }
        await shot(page, '1b-meta'); assert.equal(await page.evaluate(() => __g.hall.alice.gate.state), 'draw', 'a meta\' disegno non basta');
        for (let i = Math.floor(N * .55); i < N; i++) { await page.mouse.move(g0.pts[i][0] + Math.sin(i) * 4, g0.pts[i][1] + Math.cos(i) * 4); if (i % 4 === 0) await page.evaluate(() => __g.sim(.03, 1 / 30)); }
        await page.mouse.up(); await page.evaluate(() => __g.sim(.7, 1 / 30)); await shot(page, '1c-compiuto');
        const g1 = await page.evaluate(() => { const g = __g.hall.alice.gate; return { st: g.state, done: g.sigil.done, assisted: g.sigil.assisted }; });
        assert.ok(g1.done && !g1.assisted && g1.st === 'form', 'disegno riconosciuto, il Pac-Man comincia a formarsi ' + JSON.stringify(g1));
        await page.evaluate(() => __g.sim(1.8, 1 / 30)); assert.equal(await page.evaluate(() => document.getElementById('pacman-sigil').style.opacity), '0', 'il tracciato svanisce'); }
      const marks = [['1-prima', .4], ['2-si-forma', 2.4], ['3-di-fianco', 1.5], ['4-apre', 1.8], ['5-apre2', 1.6], ['6-risucchia', 1.4], ['7-risucchia2', 1.3], ['8-risucchia3', 1.4], ['9-risucchia4', 1.6], ['a-risucchia5', 1.6]];
      const trace = []; for (const [n, sec] of marks) { await page.evaluate((x) => __g.sim(x, 1 / 30), sec); await shot(page, n); trace.push(await page.evaluate(() => { const g = __g.hall.alice.gate, A = __g.hall.alice; return { st: g.state, mouth: +g.demon.mouth.toFixed(2), fade: g.demon.uniforms.uFade.value, smoke: g.smoke.count, aura: g.aura.count, vortex: g.aura.vortex, alive: A.debug.C.filter((c) => !c.dead && c.vis > .02).length }; })); }
      results.trace = trace; assert.ok(trace.some((x) => x.st === 'feed' && x.alive < cam0.alive), 'durante il risucchio le figure diminuiscono ' + JSON.stringify(trace)); assert.ok(trace.some((x) => x.smoke > 20), 'compaiono le scie di fumo'); assert.ok(trace.some((x) => x.aura > 15), 'il Pac-Man emana fumo'); assert.ok(trace.some((x) => x.vortex > 30), 'durante il risucchio si forma il vortice'); assert.ok(trace.some((x) => x.mouth > .7), 'la bocca si apre molto'); assert.ok(!trace.some((x) => x.st === 'enter'), 'non si entra piu nel Pac-Man');
      const t0 = await page.evaluate(() => __g.hall.alice.t); assert.ok(Math.abs(t0 - cam0.t) < 5, 'il tempo della regia e fermo (o quasi) durante la ripresa');
      let vanishAura = 0, vi = 0; for (let i = 0; i < 400; i++) { const st = await page.evaluate(() => __g.hall.alice.gate.state); if (st === 'done') break; await page.evaluate(() => __g.sim(.25, 1 / 30)); if (st === 'vanish' || await page.evaluate(() => __g.hall.alice.gate.state === 'vanish')) { vanishAura = Math.max(vanishAura, await page.evaluate(() => __g.hall.alice.gate.aura.count)); if (vi < 6) await shot(page, 'v' + (vi++)); } }
      assert.ok(vanishAura > 20, 'lo svanimento fa fumo nero (' + vanishAura + ')');
      await page.evaluate(() => __g.sim(1.3, 1 / 30)); await shot(page, 'z-fine');
      const end = await page.evaluate(() => { const A = __g.hall.alice, c = __g.camera; return { state: A.gate.state, alive: A.debug.C.filter((x) => !x.dead && x.vis > .02).length, holding: A.holding, smoke: A.gate.smoke.count, aura: A.gate.aura.count, dim: A.dim, lit: A.litBoost, rho: A.debug.C.filter((x) => x.suck).map((x) => +(x.suck.rho || 0).toFixed(2)), frozen: __g.player.frozen, vis: A.gate.demon.group.visible, p: c.position.toArray(), fov: c.fov, owner: !!__g.player.motionOwner, fx: document.getElementById('pacman-fx')?.style.opacity }; });
      assert.equal(end.state, 'done'); assert.equal(end.alive, 0, 'tutte le figure risucchiate'); assert.ok(end.rho.some((r) => r > .1) && end.rho.some((r) => r === 0), 'risucchio gerarchico: alcune resistono, le lontane no ' + JSON.stringify(end.rho)); assert.ok(end.smoke === 0 && end.aura === 0 && end.dim === 0 && end.lit === 0, 'nessun residuo di fumo o luce alterata ' + JSON.stringify([end.smoke, end.aura, end.dim, end.lit])); assert.equal(end.holding, false); assert.equal(end.frozen, false, 'giocatore di nuovo libero'); assert.equal(end.vis, false); assert.equal(end.owner, false, 'camera restituita al giocatore'); assert.equal(parseFloat(end.fx), 0);
      assert.ok(Math.hypot(end.p[0] - cam0.p[0], end.p[1] - cam0.p[1], end.p[2] - cam0.p[2]) < .4, 'la camera torna dov\'era ' + JSON.stringify([end.p, cam0.p])); assert.ok(Math.abs(end.fov - cam0.fov) < 1.2, 'fov ripristinato ' + end.fov + ' vs ' + cam0.fov);
      for (let i = 0; i < 60; i++) { if (await page.evaluate(() => __g.hall.alice.done && __g.door.state !== 'portal')) break; await page.evaluate(() => __g.sim(.5, 1 / 30)); }
      const fin = await page.evaluate(() => ({ done: __g.hall.alice.done, door: __g.door.state })); assert.ok(fin.done && fin.door === 'choice', 'la sala prosegue verso la scelta ' + JSON.stringify(fin)); results.alice = { cam0, end, fin };
      assert.deepEqual(errors, [], 'nessun errore (Alice)'); await ctx.close(); }
    // ---- 3) ?pacman=0 spegne tutto anche per Alice
    if (on('3')) { const { ctx, page, errors } = await boot(browser, '?per=alice&pacman=0&start=porta&debug=1'); await toPortal(page);
      const info = await page.evaluate(() => { const A = __g.hall.alice; let held = false; for (let i = 0; i < 90; i++) { __g.sim(.5, 1 / 30); if (A.holding) held = true; } return { gate: !!A.gate, held, done: A.done }; });
      assert.equal(info.gate, false); assert.equal(info.held, false); assert.ok(info.done); assert.deepEqual(errors, []); await ctx.close(); }
    // ---- 4) tutte le versioni: l'eclissi. Il soffitto si apre, lo sguardo sale, le figure salgono nel cielo, poi se ne va; il tetto resta aperto
    if (on('4')) { const { ctx, page, errors } = await boot(browser, '?lotta=0&start=porta&debug=1'); await toPortal(page);
      const start = await page.evaluate(() => { const A = __g.hall.alice; for (let i = 0; i < 160 && !A.holding; i++) __g.sim(.25, 1 / 30); const G = A.gate; return { state: G.state, ecl: !!G.openRoof, alive: A.debug.C.filter((x) => !x.dead && x.vis > .02).length, pitch: __g.camera.rotation.x }; });
      assert.ok(start.ecl && start.state === 'open' && start.alive >= 6, 'eclissi: prima si apre il tetto ' + JSON.stringify(start));
      await page.evaluate(() => { for (let i = 0; i < 40 && __g.hall.alice.gate.state !== 'draw'; i++) __g.sim(.25, 1 / 30); });
      assert.equal(await page.evaluate(() => __g.hall.alice.gate.state), 'draw', 'poi aspetta il disegno');
      await page.evaluate(() => { const G = __g.hall.alice.gate; G.sigil.stop(); G.begin(); });
      const marks = [['e1-tetto', 2], ['e2-cielo', 4], ['e3-arriva', 3], ['e4-apre', 3], ['e5-risucchia', 3], ['e6-risucchia', 4]]; let up = 0, roof = true;
      for (const [n, sec] of marks) { await page.evaluate((x) => __g.sim(x, 1 / 30), sec); await shot(page, n); const s = await page.evaluate(() => ({ p: __g.camera.rotation.x, lid: __g.scene.getObjectByName('soffitto-separato').visible })); up = Math.max(up, s.p); roof = roof && s.lid; }
      // il mostro 3D: si volta verso chi guarda, spalanca la mandibola, si avvicina; piu' avanti morde
      const act = await page.evaluate(() => { const a = __g.hall.alice.gate.act; if (!a) return null; const f = a.front.clone().sub(a.group.position).normalize(), c = __g.camera.position.clone().sub(a.group.position).normalize(); return { jaw: a.jaw, near: a.dist, toMe: f.dot(c), seen: a.group.visible, tri: a.beast.triangles, old: __g.scene.getObjectByName('universo').material.uniforms.uShow.value }; });
      assert.ok(act && act.seen && act.jaw > .5 && act.near < 21 && act.toMe > .75 && act.old === 0 && act.tri < 60000, 'Pac-Man 3D ' + JSON.stringify(act));
      assert.ok(up > .3, 'lo sguardo sale (' + up + ')'); assert.equal(roof, false, 'il soffitto si apre');
      for (let i = 0; i < 100; i++) { if (await page.evaluate(() => __g.hall.alice.gate.state === 'done')) break; await page.evaluate(() => __g.sim(.5, 1 / 30)); if (i === 8) await shot(page, 'e7-via'); }
      await page.evaluate(() => __g.sim(1, 1 / 30)); await shot(page, 'e8-fine');
      assert.ok(await page.evaluate(() => { const a = __g.hall.alice.gate.act; return a.bit && !a.group.visible; }), 'ha morso e se n\'e\' andato');
      const end = await page.evaluate(() => { const A = __g.hall.alice; return { state: A.gate.state, fed: A.gate.stats?.fed, alive: A.debug.C.filter((x) => !x.dead && x.vis > .02).length, lid: __g.scene.getObjectByName('soffitto-separato').visible, sky: __g.scene.getObjectByName('universo').visible, frozen: __g.player.frozen, owner: !!__g.player.motionOwner, dim: A.dim }; });
      assert.equal(end.state, 'done'); assert.ok(end.fed >= 6); assert.equal(end.alive, 0, 'tutte le figure salite'); assert.ok(!end.lid && end.sky && !end.frozen && !end.owner && end.dim === 0, 'tetto aperto, giocatore e luci a posto ' + JSON.stringify(end));
      for (let i = 0; i < 60; i++) { if (await page.evaluate(() => __g.hall.alice.done && __g.door.state !== 'portal')) break; await page.evaluate(() => __g.sim(.5, 1 / 30)); }
      assert.equal(await page.evaluate(() => __g.door.state), 'choice', 'la sala prosegue verso la scelta');
      assert.deepEqual(errors, [], 'nessun errore (eclissi)'); results.eclissi = end; await ctx.close(); }
    // ---- 5) col dito: prima si apre il tetto, poi si disegna col fumo nel cielo (con il mouse), e il mostro nasce li'
    if (on('5')) { const { ctx, page, errors } = await boot(browser, '?per=alice&lotta=0&start=porta&debug=1'); await toPortal(page);
      const start = await page.evaluate(() => { const A = __g.hall.alice; for (let i = 0; i < 160 && !A.holding; i++) __g.sim(.25, 1 / 30); return { state: A.gate.state, overlay: A.gate.sigil.active }; });
      assert.deepEqual(start, { state: 'open', overlay: false }, 'prima si apre il tetto ' + JSON.stringify(start));
      await page.evaluate(() => { for (let i = 0; i < 40 && __g.hall.alice.gate.state !== 'draw'; i++) __g.sim(.25, 1 / 30); __g.sim(1.5, 1 / 30); });
      const draw = await page.evaluate(() => { const g = __g.hall.alice.gate; return { state: g.state, look: __g.camera.rotation.x, lid: __g.hall.group.getObjectByName('soffitto-separato')?.visible, pts: g.sigil.tr.path.map((p) => [p.x, p.y]), w: innerWidth, h: innerHeight }; });
      assert.ok(draw.state === 'draw' && draw.look > .3 && !draw.lid, 'cielo aperto, si disegna guardando in alto');
      assert.ok(draw.pts.every(([x, y]) => x > 0 && x < draw.w && y > 0 && y < draw.h), 'la figura sta tutta nello schermo'); await shot(page, 'f0-traccia');
      await page.mouse.move(...draw.pts[0]); await page.mouse.down();
      for (let i = 1; i < draw.pts.length; i++) { await page.mouse.move(...draw.pts[i]); if (i % 4 === 0) await page.evaluate(() => __g.sim(.03, 1 / 30)); if (i === 90) await shot(page, 'f1-meta'); }
      await page.mouse.up(); await page.evaluate(() => __g.sim(.3, 1 / 30)); await shot(page, 'f2-chiuso');
      assert.equal(await page.evaluate(() => __g.hall.alice.gate.sigil.assisted), false, 'disegnato a mano');
      for (const [n, sec] of [['f3', 1.2], ['f4', 2], ['f5', 3], ['f6', 6]]) { await page.evaluate((x) => __g.sim(x, 1 / 30), sec); await shot(page, n); }
      for (let i = 0; i < 100; i++) { if (await page.evaluate(() => __g.hall.alice.gate.state === 'done')) break; await page.evaluate(() => __g.sim(.5, 1 / 30)); }
      const end = await page.evaluate(() => { const A = __g.hall.alice; return { state: A.gate.state, frozen: __g.player.frozen, fed: A.gate.stats?.fed }; });
      assert.ok(end.state === 'done' && !end.frozen && end.fed > 0, 'fine ' + JSON.stringify(end));
      assert.deepEqual(errors, [], 'nessun errore (fumo)'); results.fumo = end; await ctx.close(); }
    // Alice: prima il combattimento (otto colpi superati da tastiera), poi la stessa scena dell'eclissi
    for (const qs of ['?per=alice&start=porta&debug=1', '?start=porta&debug=1']) if (on('6')) { const { ctx, page, errors } = await boot(browser, qs); await toPortal(page);
      const start = await page.evaluate(() => { const A = __g.hall.alice; for (let i = 0; i < 160 && !A.holding; i++) __g.sim(.25, 1 / 30); return { state: A.gate.state, frozen: __g.player.frozen, roof: !!A.gate.openRoof }; });
      assert.deepEqual(start, { state: 'combat', frozen: true, roof: true }, qs + ': parte il combattimento ' + JSON.stringify(start));
      const fight = await page.evaluate(() => { const G = __g.hall.alice.gate, C = G.combat, KEY = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' }; let hits = 0;
        for (let i = 0; i < 6000 && G.state === 'combat'; i++) { const c = C.info(), it = c.items.find((v) => !v.done); if (it && it.left <= .4) dispatchEvent(new KeyboardEvent('keydown', { code: KEY[it.need] })); if (c.last === 'colpito') hits++; __g.sim(1 / 30, 1 / 30); }
        return { state: G.state, hits }; });
      assert.deepEqual(fight, { state: 'open', hits: 0 }, 'tre colpi schivati, poi si apre il tetto ' + JSON.stringify(fight));
      await page.evaluate(() => { for (let i = 0; i < 40 && __g.hall.alice.gate.state !== 'draw'; i++) __g.sim(.25, 1 / 30); __g.hall.alice.gate.sigil.stop(); __g.hall.alice.gate.begin(); for (let i = 0; i < 120 && __g.hall.alice.gate.state !== 'done'; i++) __g.sim(.5, 1 / 30); });
      const end = await page.evaluate(() => { const A = __g.hall.alice; return { state: A.gate.state, frozen: __g.player.frozen, fed: A.gate.stats?.fed > 0 }; });
      assert.deepEqual(end, { state: 'done', frozen: false, fed: true }, 'fine ' + JSON.stringify(end));
      assert.deepEqual(errors, [], 'nessun errore (combattimento)'); results.lotta = fight; await ctx.close(); }
    console.log('PASS hall pacman', JSON.stringify(results));
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
