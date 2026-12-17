// Il Sigillo Proibito nella cappella vera (start=cappella): posizione, tocco/mouse reali, camera ferma mentre si traccia sul disco, camera libera fuori dal disco,
// rito completo con evento, nessuna interferenza con l'uscita e nessun errore. Uso: NODE_PATH=$(npm root -g) node tools/check_forbidden_seal_game_browser.cjs
const path = require('node:path'), fs = require('node:fs');
const { serve, launch } = require('./visual-qa/browser.cjs');
const fail = []; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fail.push(m); };
(async () => {
  const external = process.env.SEAL_BASE_URL, server = external ? { base: external.endsWith('/') ? external : external + '/', close: async () => {} } : await serve(path.resolve(__dirname, '..')), browser = await launch();
  const out = process.env.SEAL_OUT || '/tmp/horror-seal-game'; fs.mkdirSync(out, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.addInitScript(() => localStorage.setItem('ng_quality', 'low'));
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', (e) => errs.push('PE ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  try {
    await page.goto(server.base + '?base=1&debug=1&start=cappella', { waitUntil: 'networkidle', timeout: 180000 });
    await page.waitForFunction(() => window.__g, null, { timeout: 180000 }); await page.locator('#enter').click({ timeout: 300000 });
    await page.waitForFunction(() => window.__g?.chapel?.state === 'inside', null, { timeout: 180000 });
    const cdp = await ctx.newCDPSession(page);
    const G = (f, a) => page.evaluate(f, a);
    const st = () => G(() => { const g = __g, s = g.chapel.monument.seal, r = s.ritual; return { state: s.state, done: r.rings.map((x) => x.done), swept: r.rings.map((x) => +(x.swept / r.options.need).toFixed(2)), core: +r.core.toFixed(2), active: s.surface.active, status: s.surface.status, yaw: +g.player.yaw.toFixed(4), pitch: +g.player.pitch.toFixed(4), visible: s.group.visible, flag: !!g.chapel.sealComplete }; });
    // posizione: davanti al sigillo, a 4.6 m, guardando il muro d'ingresso (+z)
    await G(() => { const g = __g; g.hold = true; const sp = g.chapel.monument.seal.spot; g.player.pos.set(sp.x, 1.62, sp.z); g.player.yaw = Math.PI; g.player.pitch = .12; g.sim(.5, 1 / 60); });
    await page.waitForTimeout(600);
    let s = await st(); ok(s.visible && s.status === 'on', 'sigillo presente nella cappella, shader attivo');
    ok(await G(() => __g.chapel.monument.seal.viewing), 'sul punto di osservazione e guardando il disco: viewing');
    ok(await G(() => { const g = __g, s = g.chapel.monument.seal, h = g.player.pitch, y = g.player.yaw; g.player.yaw = 0; g.sim(.1, 1 / 60); const a = s.viewing; g.player.yaw = y; g.sim(.1, 1 / 60); return !a; }), 'guardando altrove non e\' viewing');
    await G(() => { const g = __g; for (let i = 0; i < 40; i++) g.sim(.1, 1 / 60); });
    const h0 = await G(() => __g.chapel.monument.seal.hint.strength); ok(h0 > .5 && h0 < .8, 'guida subito visibile sul punto (forza ' + h0.toFixed(2) + ', massimo .7)');
    ok(await G(() => __g.chapel.monument.seal.mist.live) > 10, 'fumo basso attivo (' + await G(() => __g.chapel.monument.seal.mist.live) + ' particelle)');
    ok(await G(() => { const m = __g.chapel.monument.seal.mist; let y = 0; const a = m.mesh.geometry.attributes.iPos.array; for (let i = 0; i < a.length / 3; i++) y = Math.max(y, a[i * 3 + 1]); return y; }) <= .75, 'il fumo non supera ~60 cm (50 + 20%)');
    ok(await G(() => { const s = __g.chapel.monument.seal, m = s.floorSeal.material; return s.floorSeal.visible && m.emissiveIntensity > .01 && m.emissiveIntensity < .2 && !s.beam && !s.glow; }), 'sigillo a terra sotto il fumo con linee di sangue secco, pallore minimo fisso (nessuna colonna di luce)');
    // sogno: dentro il fumo il conto alla rovescia e' fermo, fuori riparte
    const tm = await G(() => { const g = __g, c = g.chapel, t0 = c.time; g.sim(2, 1 / 60); const t1 = c.time, held = c.held; const sp = c.monument.seal.spot; g.player.pos.set(sp.x - 4, 1.62, sp.z + 1); g.sim(.1, 1 / 60); const t2 = c.time; g.sim(1, 1 / 60); const t3 = c.time; g.player.pos.set(sp.x, 1.62, sp.z); g.player.yaw = Math.PI; g.sim(.1, 1 / 60); return { t0, t1, held, t2, t3, back: c.held }; });
    ok(Math.abs(tm.t1 - tm.t0) < 1e-6 && tm.held, 'dentro il fumo il conto alla rovescia e\' fermo (' + tm.t0.toFixed(2) + ' -> ' + tm.t1.toFixed(2) + ')');
    ok(tm.t3 - tm.t2 > .9, 'fuori dal fumo il conto riparte (+' + (tm.t3 - tm.t2).toFixed(2) + ' s in 1 s)'); ok(tm.back, 'rientrando nel fumo si ferma di nuovo');
    ok(await G(() => { const c = __g.chapel; c.holdTimer('cinema', true); const p = c.player || null; const sp = c.monument.seal.spot; __g.player.pos.set(sp.x - 4, 1.62, sp.z + 1); __g.sim(.1, 1 / 60); const a = c.time; __g.sim(1, 1 / 60); const r = Math.abs(c.time - a) < 1e-6; c.holdTimer('cinema', false); __g.player.pos.set(sp.x, 1.62, sp.z); __g.sim(.1, 1 / 60); return r; }), 'C.holdTimer tiene fermo il conto anche fuori dal fumo (per la cinematica)');
    await page.screenshot({ path: path.join(out, '1-riposo.png') });
    const uvScreen = (P) => G((P) => { const g = __g, s = g.chapel.monument.seal, cam = g.camera; cam.updateMatrixWorld(true); return P.map(([u, v]) => { const p = s.mesh.localToWorld(new (cam.position.constructor)((u - .5) * s.diameter, (v - .5) * s.diameter, 0)); p.project(cam); return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight }; }); }, P);
    const ring = (r, turns, a0, n = 100) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 - turns * 2 * Math.PI * i / n; return [.5 + Math.cos(a) * r / 2, .5 + Math.sin(a) * r / 2]; });
    const touch = async (pts, hold = 0) => { const sc = await uvScreen(pts); const t = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
      await t('touchStart', sc[0]); for (const q of sc.slice(1)) { await t('touchMove', q); await page.waitForTimeout(14); } if (hold) for (let i = 0; i < hold / 100; i++) { await G(() => __g.sim(.1, 1 / 60)); await page.waitForTimeout(20); } await t('touchEnd'); };
    const sc0 = await uvScreen([[.5, .5], [.1, .5], [.9, .5]]);
    ok(sc0.every((p) => p.x > -20 && p.x < 410 && p.y > 0 && p.y < 844) || (sc0[0].x > 0 && sc0[0].x < 390), 'il disco e\' inquadrato a 4.6 m ' + JSON.stringify(sc0.map((p) => [Math.round(p.x), Math.round(p.y)])));
    // il tocco sul disco non muove la camera
    const before = await st(); await touch(ring(.63, .45, 1)); s = await st();
    ok(Math.abs(s.yaw - before.yaw) < 1e-6 && Math.abs(s.pitch - before.pitch) < 1e-6, 'camera ferma mentre si traccia sul disco (yaw ' + before.yaw + ' -> ' + s.yaw + ')');
    ok(s.swept[0] > .3, 'in gioco: il tocco avanza l\'anello esterno ' + JSON.stringify(s.swept));
    // il trascinamento fuori dal disco muove la camera (controlli normali)
    await G(() => __g.sim(.2, 1 / 60)); const y0 = (await st()).yaw;
    await page.touchscreen.tap(30, 760); // niente
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 300, y: 700, id: 2 }] }); for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 300 - i * 12, y: 700, id: 2 }] }); await page.waitForTimeout(16); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await G(() => __g.sim(.3, 1 / 60)); const y1 = (await st()).yaw; ok(Math.abs(y1 - y0) > .01, 'fuori dal disco il trascinamento ruota ancora la camera (' + y0 + ' -> ' + y1 + ')');
    // rito completo
    await G(() => __g.chapel.monument.seal.reset()); await G(() => { __g.player.yaw = Math.PI; __g.player.pitch = .22; __g.sim(1.5, 1 / 60); });
    await touch(ring(.63, .98, 1.2, 110)); await G(() => __g.sim(.3, 1 / 60)); { const h = await G(() => ({ r: __g.chapel.monument.seal.hint.ring, s: __g.chapel.monument.seal.hint.strength })); ok(h.r === 1 && h.s > .4, 'finito il primo giro la guida passa subito al secondo ' + JSON.stringify(h)); }
    await touch(ring(.37, .98, 1, 110)); await G(() => __g.sim(.3, 1 / 60)); { const h = await G(() => ({ r: __g.chapel.monument.seal.hint.ring, s: __g.chapel.monument.seal.hint.strength })); ok(h.r === 2 && h.s > .4, 'finito il secondo giro la guida passa subito all\'occhio ' + JSON.stringify(h)); } s = await st(); ok(s.done.every(Boolean), 'in gioco: due anelli accesi ' + JSON.stringify(s.done));
    await page.screenshot({ path: path.join(out, '2-anelli.png') });
    await G(() => { window.__ev = 0; window.addEventListener('forbidden-seal:complete', () => { window.__ev++; }); });
    await touch([[.5, .5], [.505, .5]], 2000); await G(() => __g.sim(.1, 1 / 60)); s = await st();
    ok(s.state === 'complete' && s.flag, 'in gioco: rito compiuto'); ok(await G(() => window.__ev) === 1, 'evento globale forbidden-seal:complete emesso una volta');
    for (const [t, n] of [[500, '3a'], [2500, '3b'], [3500, '3c']]) { await page.waitForTimeout(t); await G(() => __g.sim(.01, 1 / 60)); await page.screenshot({ path: path.join(out, n + '-fine.png') }); }
    ok((await st()).status === 'on', 'shader attivo a fine rito');
    // l'uscita dalla cappella funziona e il sigillo e' inerte fuori
    ok(await G(() => __g.chapel.state) === 'inside', 'a rito appena finito la parete si accende prima della cinematica (ancora inside)');
    await G(() => { for (let i = 0; i < 30; i++) __g.sim(.06, 1 / 60); });
    ok(await G(() => __g.chapel.state) === 'cinema', 'dopo ~1,2 s parte la cinematica');
    ok(errs.length === 0, 'console senza errori ' + JSON.stringify(errs.slice(0, 3)));
  } finally { await browser.close(); await server.close(); }
  console.log(fail.length ? '\nFALLITI: ' + fail.length : '\nTUTTO OK'); process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
