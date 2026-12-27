// La Badessa (nuova suor Agnese) in torre: duello, fendente finale con lo schermo tagliato in due, nero, fine; e la vecchia Agnese con la maschera alle spalle nella sala della folla.
// CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/check_abbess_browser.cjs   (serve il gioco su :8123, o BASE=...)
const assert = require('node:assert/strict'), { chromium } = require('playwright');
const base = process.env.BASE || 'http://localhost:8123/';
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const open = async (query, quality) => {
    const context = await browser.newContext({ viewport: { width: 300, height: 640 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }); await context.addInitScript((q) => localStorage.setItem('ng_quality', q), quality);
    const page = await context.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base + '?debug=1&' + query, { timeout: 90000 }); await page.waitForFunction(() => window.__g && !document.getElementById('enter').disabled, null, { timeout: 90000 });
    await page.evaluate(() => { __g.hold = true; __g.renderer.setPixelRatio(.3); }); await page.click('#enter');
    await page.waitForFunction(() => !__g.story?.busy() && document.getElementById('intro').classList.contains('hidden'), null, { timeout: 150000 }); return { page, errors, context };
  };
  const tower = async (quality) => {
    const { page, errors, context } = await open('start=torre', quality);
    const r = await page.evaluate(async () => {
      const g = __g, out = {}, go = (t) => { while (g.scare.t < t - 1e-6) g.sim(.016, .016); }; g.player.yaw = 0;
      await g.combat.begin('ahead', '', new g.THREE.Vector3(0, 0, g.player.pos.z - 7), 60); g.sim(1, .05);
      // il duello recitato: cammina, estrae, colpisce, rinfodera, da una comparsa all'altra; i piedi non pattinano
      const K = g.combat, seen = {}, foot = new g.THREE.Vector3(); let slide = 0, near = 99; K.limit = 60; for (let i = 0; i < 1500; i++) { g.sim(.016, .016); const m = K.actor.state.moves.state; seen[m.move] = (seen[m.move] || 0) + 1; near = Math.min(near, K.D);
        if (m.move === 'camminata' && K.hide <= 0 && m.time % 1.34 > .2 && m.time % 1.34 < .6) { K.mon.updateMatrixWorld(true); const f = K.mon.getObjectByName('piedeD').localToWorld(new g.THREE.Vector3(0, -.154, .13)); if (foot.lengthSq() && foot.i === i - 1) slide = Math.max(slide, Math.hypot(f.x - foot.x, f.z - foot.z) / .016); foot.copy(f); foot.i = i; } }
      out.stage = { seen: Object.keys(seen), slide, near };
      const tris = []; g.combat.mon.traverse((o) => o.isMesh && tris.push((o.geometry.index?.count || 0) / 3)); out.tris = tris.reduce((a, b) => a + b, 0);
      out.duel = { visible: g.combat.mon.visible, sword: !!g.combat.mon.getObjectByName('katana'), mask: !!g.combat.mon.getObjectByName('maschera') }; g.combat.hideAll();
      await g.scare.loading; g.scare.trigger('ahead', 'x'); go(.9); out.dark = !g.scare.ent.visible; go(1.2); out.rush = g.scare.ent.visible && !g.scare.cut;
      const d0 = Math.hypot(g.scare.ent.position.x - g.camera.position.x, g.scare.ent.position.z - g.camera.position.z); out.d0 = d0;
      // (limiti della presa a due mani, WMIN/WMAX in abbess-moves.js: il manico sta in diagonale nel palmo)
      // il polso: angolo fra avambraccio e lama, e fra avambraccio e nocche, in ogni fotogramma del fendente; e niente fermo immagine dopo il taglio
      const V3 = g.THREE.Vector3, root = g.scare.ent, at = (n) => root.getObjectByName(n).getWorldPosition(new V3()), pose = () => { root.updateMatrixWorld(true); const f = at('polsoD').sub(at('gomitoD')).normalize(), q = root.getObjectByName('polsoD').getWorldQuaternion(new g.THREE.Quaternion()); return { b: new V3(0, 0, 1).applyQuaternion(q), a: new V3(0, 0, 1).applyQuaternion(q).angleTo(f) * 57.3, n: new V3(-.551, -.834, 0).applyQuaternion(q).angleTo(f) * 57.3 }; };
      let lo = 180, hi = 0, knuckle = 0, still = 0, last = null, frames = 0; while (g.scare.t < 1.95) { g.sim(.016, .016); const p = pose(); lo = Math.min(lo, p.a); hi = Math.max(hi, p.a); knuckle = Math.max(knuckle, p.n); if (g.scare.cut) { frames++; if (last && last.angleTo(p.b) < 1e-5) still++; } last = p.b; if (g.scare.t > 1.6 && !('cut' in out)) { out.cut = g.scare.cut; g.renderer.setPixelRatio(.5); g.cutPass.render(g.scene, g.camera); } }
      out.wrist = { lo, hi, knuckle, still, frames }; out.split = g.cutPass.render(g.scene, g.camera); g.cutPass.render(g.scene, g.camera);
      go(2.45); out.black = g.scare.black && !g.scare.ent.visible && g.lights.override === 0; out.splitAfter = g.cutPass.render(g.scene, g.camera); g.sim(1.4, .05); out.over = !g.scare.active; return out;
    });
    assert.deepEqual(r.duel, { visible: true, sword: true, mask: true }); assert.ok(r.tris < 35000, 'triangoli ' + r.tris); for (const m of ['camminata', 'estrazione', 'fendente', 'rinfodero', 'guardia']) assert.ok(r.stage.seen.includes(m), 'nel duello manca ' + m); assert.ok(r.stage.slide < .3, 'piedi che pattinano ' + r.stage.slide); assert.ok(r.stage.near > 1.6, 'non addosso prima del finale'); assert.ok(r.dark && r.rush && r.cut && r.black && r.over, JSON.stringify(r)); assert.ok(r.d0 > 1.2 && r.d0 < 2.4); assert.ok(r.split, 'schermo diviso'); assert.ok(r.wrist.lo > 37 && r.wrist.hi < 115 && r.wrist.knuckle < 57, 'polso innaturale ' + JSON.stringify(r.wrist)); assert.ok(r.wrist.frames > 20 && r.wrist.still < 3, 'fermo immagine ' + JSON.stringify(r.wrist)); assert.ok(!r.splitAfter, 'taglio finito'); assert.deepEqual(errors, []); await context.close(); return 'torre ' + quality;
  };
  const hall = async (query, z, quality) => {
    const { page, errors, context } = await open('start=porta' + query, quality);
    const r = await page.evaluate((z) => {
      const g = __g, d = g.door; let n = 0; while (d.state !== 'void' && n++ < 300) { g.player.pos.set(.1, 1.62, -45.2); g.sim(.05, .05); } g.player.pos.z = -52.2; g.sim(1, .05); d.state = 'choice'; d.t = 2; d.said = true; g.player.pos.z = z; g.player.yaw = Math.PI; g.sim(1.1, .05);
      const out = { state: d.state, nun: d.nun.visible, mask: !!d.nun.getObjectByName('maschera'), gap: d.nun.position.z - g.player.pos.z }; g.sim(.9, .05); out.still = d.nun.visible; g.sim(1.4, .05); out.gone = !d.nun.visible; out.torch = g.lights.override; g.sim(2, .05); out.end = d.state; return out;
    }, z);
    const old = query.includes('sagoma'); assert.equal(r.state, 'turned'); assert.equal(r.nun, !old); if (!old) { assert.ok(r.mask && r.still, JSON.stringify(r)); assert.ok(r.gap > 1.2, 'non addosso alla telecamera: ' + r.gap); } assert.ok(r.gone); assert.equal(r.torch, null); assert.equal(r.end, 'over'); assert.deepEqual(errors, []); await context.close(); return 'sala ' + query + ' ' + z;
  };
  try { for (const pair of [[() => tower('high'), () => hall('', -52.2, 'high')], [() => tower('low'), () => hall('', -50.7, 'low')], [() => hall('&dietro=sagoma', -52.2, 'low')]]) for (const line of await Promise.all(pair.map((f) => f()))) console.log('PASS', line); }
  finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
