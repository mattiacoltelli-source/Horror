// DRAIN_FLOW_BASE_URL=http://127.0.0.1:8123/ node tools/check_drain_flow_browser.cjs
// Fumo dalla grata, versione "materia viva" (js/events/drain-presence-flow.js) e confronto con la versione ferma (?fumo=orig).
const assert = require('node:assert/strict');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const base = process.env.DRAIN_FLOW_BASE_URL || 'http://127.0.0.1:8123/';
const launch = { headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] };
if (process.env.CHROMIUM_PATH) launch.executablePath = process.env.CHROMIUM_PATH;

async function open(browser, query, { reduced = false, quality = null } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'block', reducedMotion: reduced ? 'reduce' : 'no-preference' });
  if (quality) await context.addInitScript(q => localStorage.setItem('ng_quality', q), quality);
  const page = await context.newPage(), errors = [], bad = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('response', r => { if (r.status() >= 400) bad.push([r.status(), r.url()]); });
  page.on('console', m => { if (m.type() === 'error' && !/Service Worker|service worker/i.test(m.text())) errors.push(m.text()); });
  await page.goto(base + '?debug=1&nogun=1&base=1' + query, { waitUntil: 'networkidle', timeout: 90000 });
  await page.evaluate(() => { __g.hold = true; }); await page.locator('#enter').click({ force: true });
  await page.waitForFunction(() => __g.glassEvent.ready && __g.drainPresence.ready && document.getElementById('intro').classList.contains('hidden'), null, { timeout: 120000 });
  return { context, page, errors, bad };
}

(async () => {
  const browser = await chromium.launch(launch), out = {};
  try {
    // ---- 1. regia: il giocatore resta fermo a distanza, la presenza avanza a scatti e si ferma prima di 12,6 m ----
    let t = await open(browser, '');
    out.stationary = await t.page.evaluate(() => {
      const g = __g, d = g.drainPresence; g.glassEvent.done = true; g.player.pos.set(0, 1.62, -17.5); g.player.yaw = 0;
      const info = { engine: d.engine, instances: d.metrics.instances, kinds: new Set(), maxLoose: 0, maxSpeed: 0, eyesWhileLoose: 0, eyesAfterRegather: 0, minGap: 99, regained: false, trace: [] };
      const eyes = d.group.getObjectByName('occhi-nel-fumo'); let last = '';
      for (let i = 0; i < 60 * 40; i++) {
        g.player.pos.set(0, 1.62, -17.5); g.sim(1 / 60, 1 / 60);
        info.kinds.add(d.phase); info.maxLoose = Math.max(info.maxLoose, d.loose); info.maxSpeed = Math.max(info.maxSpeed, d.debug.speed);
        if (d.state !== 'wait') info.minGap = Math.min(info.minGap, Math.hypot(g.player.pos.x - d.pos.x, g.player.pos.z - d.pos.z));
        if (d.loose > .75) info.eyesWhileLoose = Math.max(info.eyesWhileLoose, eyes.material.opacity);
        if (info.maxLoose > .9 && d.loose < .06 && d.state === 'formed') { info.regained = true; info.eyesAfterRegather = Math.max(info.eyesAfterRegather, eyes.material.opacity); }
        if (d.phase !== last) { info.trace.push([+(i / 60).toFixed(1), d.phase, +d.advance.toFixed(2)]); last = d.phase; }
      }
      info.advance = d.advance; info.state = d.state; info.kinds = [...info.kinds]; info.groupPosition = d.group.position.toArray();
      return info;
    });
    assert.equal(out.stationary.engine, 'flow-2'); assert.equal(out.stationary.instances, 184);
    assert.ok(out.stationary.kinds.includes('surge') && out.stationary.kinds.includes('hold'), 'alterna pause e scatti');
    assert.ok(out.stationary.advance > 4 && out.stationary.advance <= 9.5 + 1e-6, 'avanza per alcuni metri, mai oltre il limite');
    assert.ok(out.stationary.maxLoose > .9 && out.stationary.maxSpeed > 2, 'perde la forma e accelera');
    assert.ok(out.stationary.eyesWhileLoose < .08, 'gli occhi spariscono con la sagoma');
    assert.ok(out.stationary.regained && out.stationary.eyesAfterRegather > .15, 'la sagoma si ricompone e gli occhi riemergono');
    assert.ok(out.stationary.minGap > 12.5, 'da fermo non si avvicina oltre la soglia di dissoluzione');
    assert.deepEqual(out.stationary.groupPosition, [.3, 0, -45]);
    // ---- 2. costo: stessi oggetti disegnati della versione ferma ----
    out.cost = await t.page.evaluate(() => {
      const g = __g, d = g.drainPresence; g.camera.position.set(0, 1.55, -33); g.camera.rotation.set(-.03, 0, 0, 'YXZ'); g.scene.updateMatrixWorld(true);
      const r = g.renderer, before = r.info.render.calls; d.group.visible = false; r.render(g.scene, g.camera); const plain = r.info.render.calls;
      d.group.visible = true; r.render(g.scene, g.camera); return { extraCalls: r.info.render.calls - plain, programs: r.info.programs.length, plain, before };
    });
    assert.ok(out.cost.extraCalls <= 2, 'nuvola + occhi: due draw call');
    assert.deepEqual(t.errors, []); assert.deepEqual(t.bad, []); await t.context.close();
    // ---- 3. camminata senza pause: dissolve a distanza giusta, luce del lampione riaccesa, niente stati bloccati ----
    t = await open(browser, '');
    out.walk = await t.page.evaluate(() => {
      const g = __g, d = g.drainPresence; g.glassEvent.done = true; g.player.pos.set(0, 1.62, -8); g.player.yaw = 0;
      const trace = []; let prev = d.state, eyeLast = null, eyeUp = 0;
      for (let i = 0; i < 60 * 45 && d.state !== 'gone'; i++) {
        g.player.pos.z -= 1.55 / 60; g.sim(1 / 60, 1 / 60);
        const eye = d.group.getObjectByName('occhi-nel-fumo').material.opacity;
        if (d.state === 'dissolving') { if (eyeLast !== null && eye > eyeLast + 1e-6) eyeUp++; eyeLast = eye; }
        if (d.state !== prev) { trace.push({ state: d.state, z: +g.player.pos.z.toFixed(1), away: +Math.hypot(g.player.pos.x - d.pos.x, g.player.pos.z - d.pos.z).toFixed(1), advance: +d.advance.toFixed(2) }); prev = d.state; }
      }
      return { trace, eyeUp, state: d.state, visible: d.group.visible };
    });
    const states = out.walk.trace.map(x => x.state);
    assert.deepEqual(states, ['rising', 'formed', 'dissolving', 'gone']); assert.equal(out.walk.eyeUp, 0, 'in dissoluzione gli occhi si spengono soltanto');
    const dissolving = out.walk.trace.find(x => x.state === 'dissolving'), gone = out.walk.trace.find(x => x.state === 'gone');
    assert.ok(dissolving.away <= 11.2 && dissolving.away > 8, 'la dissoluzione parte tra 11 e 8 m dalla presenza');
    assert.ok(gone.away >= 5.4, 'sparisce prima di arrivare addosso al giocatore'); assert.equal(out.walk.visible, false);
    assert.deepEqual(t.errors, []); await t.context.close();
    // ---- 4. versione ferma: ?fumo=orig e "riduci movimento" non si muovono ----
    for (const [name, query, reduced] of [['orig', '&fumo=orig', false], ['reduced', '', true]]) {
      t = await open(browser, query, { reduced });
      out[name] = await t.page.evaluate(() => {
        const g = __g, d = g.drainPresence; g.glassEvent.done = true; g.player.pos.set(0, 1.62, -17.5);
        for (let i = 0; i < 60 * 14; i++) { g.player.pos.set(0, 1.62, -17.5); g.sim(1 / 60, 1 / 60); }
        return { engine: d.engine ?? null, advance: d.advance ?? null, state: d.state, instances: d.metrics.instances };
      });
      assert.equal(out[name].engine, null); assert.equal(out[name].advance, null); assert.equal(out[name].instances, 128);
      assert.deepEqual(t.errors, []); await t.context.close();
    }
    // ---- 5. qualita' bassa: niente filamenti sul pavimento ----
    t = await open(browser, '', { quality: 'low' });
    out.low = await t.page.evaluate(() => __g.drainPresence.group.getObjectByName('fumo-istanzato').geometry.instanceCount);
    assert.equal(out.low, 144, 'qualita bassa: corpo + 16 residui, niente filamenti'); await t.context.close();
    console.log(JSON.stringify({ result: 'PASS', ...out, stationary: { ...out.stationary, trace: out.stationary.trace.slice(0, 14) }, device: 'Chromium software GL; Android hardware FPS unmeasured' }, null, 1));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
