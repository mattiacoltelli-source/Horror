// Il vortice della cappella disegna meno particelle di fumo quando il gioco ha gia' abbassato la risoluzione (telefono in sofferenza).
// Uso: NODE_PATH=$(npm root -g) node tools/check_vortex_detail_browser.cjs
const path = require('node:path');
const { serve, launch } = require('./visual-qa/browser.cjs');
const fail = []; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fail.push(m); };
(async () => {
  const server = await serve(path.resolve(__dirname, '..')), browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.addInitScript(() => localStorage.setItem('ng_quality', 'high'));
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', (e) => errs.push('PE ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  const G = (f, a) => page.evaluate(f, a);
  try {
    await page.goto(server.base + '?base=1&demone=0&debug=1&start=cappella', { waitUntil: 'networkidle', timeout: 180000 });
    await page.waitForFunction(() => window.__g, null, { timeout: 180000 }); await page.locator('#enter').click({ timeout: 300000 });
    await page.waitForFunction(() => window.__g?.chapel?.state === 'inside', null, { timeout: 180000 });
    await G(() => __g.renderer.setPixelRatio(1)); await G(() => { const g = __g; g.hold = true; g.player.pos.set(-12, 1.62, -815); g.player.yaw = Math.PI; g.sim(.5, 1 / 60); });
    await G(() => { for (let i = 0; i < 700; i++) __g.sim(.05, 1 / 60); });   // oltre il conto alla rovescia: parte il vortice
    const mesh = () => G(() => { const V = __g.chapel.vortexObj, m = V.group.children.find((o) => o.name === 'fumo-vortice'); return { n: m.geometry.instanceCount, detail: V.detail, alpha: m.material.uniforms.uAlphaK.value, phase: V.phase }; });
    const full = await mesh(); console.log(JSON.stringify(full));
    ok(full.n > 1500 && full.detail === 1, 'a risoluzione piena il vortice e\' completo (' + full.n + ' istanze)');
    await G(() => __g.renderer.setPixelRatio(.8)); await G(() => __g.sim(.2, 1 / 60)); const mid = await mesh();
    await G(() => __g.renderer.setPixelRatio(.6)); await G(() => __g.sim(.2, 1 / 60)); const low = await mesh(); console.log(JSON.stringify(mid), JSON.stringify(low));
    ok(mid.n < full.n * .8 && low.n < mid.n, 'con risoluzione all 80 e al 60 per cento le particelle calano (' + full.n + ' > ' + mid.n + ' > ' + low.n + ')');
    ok(low.n > 336 && low.alpha > full.alpha, 'restano i mostri e la densita\' e\' compensata (alpha ' + full.alpha.toFixed(3) + ' -> ' + low.alpha.toFixed(3) + ')');
    await G(() => __g.renderer.setPixelRatio(1)); await G(() => __g.sim(.2, 1 / 60)); const back = await mesh();
    ok(back.n === full.n, 'a risoluzione piena torna completo');
    ok(errs.length === 0, 'console senza errori ' + JSON.stringify(errs.slice(0, 3)));
  } finally { await browser.close(); await server.close(); }
  console.log(fail.length ? '\nFALLITI: ' + fail.length : '\nTUTTO OK'); process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
