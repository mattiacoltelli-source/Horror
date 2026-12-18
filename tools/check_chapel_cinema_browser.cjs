// Cinematica del sigillo nella cappella vera: parte dopo il rito, dura meno di 10 s, tiene fermo il conto alla rovescia, riporta la camera nel corpo e ripristina tutto.
// Uso: NODE_PATH=$(npm root -g) node tools/check_chapel_cinema_browser.cjs   (CINEMA_Q=low|mid|high, CINEMA_OUT=cartella screenshot)
const path = require('node:path'), fs = require('node:fs');
const { serve, launch } = require('./visual-qa/browser.cjs');
const fail = []; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fail.push(m); };
(async () => {
  const server = await serve(path.resolve(__dirname, '..')), browser = await launch();
  const out = process.env.CINEMA_OUT || '/tmp/horror-cinema'; fs.mkdirSync(out, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const q = process.env.CINEMA_Q || 'low'; await ctx.addInitScript((q) => localStorage.setItem('ng_quality', q), q);
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', (e) => errs.push('PE ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  const G = (f, a) => page.evaluate(f, a);
  try {
    await page.goto(server.base + '?base=1&debug=1&start=cappella', { waitUntil: 'networkidle', timeout: 180000 });
    await page.waitForFunction(() => window.__g, null, { timeout: 180000 }); await page.locator('#enter').click({ timeout: 300000 });
    await page.waitForFunction(() => window.__g?.chapel?.state === 'inside', null, { timeout: 180000 });
    await G(() => { const g = __g, sp = g.chapel.monument.seal.spot; g.hold = true; g.player.pos.set(sp.x, 1.62, sp.z); g.player.yaw = Math.PI; g.player.pitch = .22; g.sim(.5, 1 / 60); });
    const before = await G(() => ({ time: __g.chapel.time, fov: __g.camera.fov, far: __g.camera.far, fog: __g.scene.fog.density, hemi: __g.scene.children.find((o) => o.isHemisphereLight).intensity, pos: __g.player.pos.toArray() }));
    await G(() => __g.chapel.monument.seal.events.dispatchEvent(new CustomEvent('ritual:complete', { detail: {} })));
    ok(await G(() => __g.chapel.state) === 'inside', 'subito dopo il rito si vede ancora la parete che si accende');
    await G(() => { for (let i = 0; i < 20; i++) __g.sim(.06, 1 / 60); });   // 1,2 s
    ok(await G(() => __g.chapel.state) === 'cinema', 'dopo ~1,2 s parte la cinematica');
    const prog0 = await G(() => __g.renderer.info.programs.length); let progMax = prog0;
    const marks = [.3, 1.2, 2.2, 3.2, 4.0, 4.8, 5.5, 6.2, 7.0, 7.7, 8.2, 8.7, 9.2, 12.0, 12.8, 13.2, 13.7, 14.3]; let t = 0, times = [];
    const timeline = [];
    for (const m of marks) {
      while (t < m - 1e-6) { const d = Math.min(.05, m - t); await G((d) => __g.sim(d, 1 / 60), d); t += d; }
      const s = await G(() => ({ st: __g.chapel.state, t: __g.chapel.cinema.t, y: +__g.camera.position.y.toFixed(1), cx: __g.camera.position.x, cz: __g.camera.position.z, fov: +__g.camera.fov.toFixed(1), held: __g.chapel.held, time: __g.chapel.time, sun: (() => { const u = __g.chapel.monument.sun?.group; return u ? (u.visible ? 1 : 0) + ':' + u.scale.x.toFixed(3) : 'x'; })(), far: (() => { const g = __g.chapel.group.getObjectByName('cappella-lontananza'); return g ? g.scale.x : 1; })(), layout: __g.chapel.group.children.filter((c) => !['cappella-cielo', 'sole-nero', 'cappella-lontananza'].includes(c.name)).map((c) => c.name + c.position.toArray().join(',') + c.scale.toArray().join(',')), fb: __g.chapel.monument.seal.floorBoost, sub: document.getElementById('subtitle')?.textContent, subo: document.getElementById('subtitle')?.style.opacity }));
      timeline.push(s); progMax = Math.max(progMax, await G(() => __g.renderer.info.programs.length));
      await page.waitForTimeout(250); await page.screenshot({ path: path.join(out, 'c' + String(m.toFixed(2)).replace('.', '_') + '.png') });
    }
    console.log(timeline.map((s) => `${s.st} t=${(+s.t).toFixed(2)} y=${s.y} fov=${s.fov} sun=${s.sun} sub=${s.subo === '1' ? JSON.stringify(s.sub) : '-'}`).join('\n'));
    console.log('programmi shader: all\'avvio ' + prog0 + ', massimo durante ' + progMax);
    ok(progMax === prog0, 'nessun nuovo shader compilato durante la cinematica (+' + (progMax - prog0) + ')');
    ok(timeline.slice(0, 16).every((s) => s.st === 'cinema'), 'resta in cinema fino all\'atterraggio');
    ok(timeline[0].time === before.time, 'durante la cinematica il conto alla rovescia e\' fermo (' + before.time.toFixed(2) + ' -> ' + timeline[15].time.toFixed(2) + ')');
    ok(timeline[5].y > 100 && timeline[7].y > 110, 'la camera sale sopra la cappella (y ' + timeline[5].y + ' / ' + timeline[7].y + ')');
    ok(timeline[13].y > 1.7 && timeline[13].y < 12 && Math.abs(timeline[13].cx - before.pos[0]) < .5 && timeline[13].cz < before.pos[2] - .5, 'nel ritorno la camera rientra dal punto di partenza (dietro e sopra il corpo, y ' + timeline[13].y + ')');
    { const d = (s) => Math.hypot(s.cx, s.y - 10, s.cz + 836); ok(d(timeline[12]) > 250 && d(timeline[13]) < 40, 'al ritorno la cappella si vede da lontano e ci si avvicina (distanza ' + d(timeline[12]).toFixed(0) + ' -> ' + d(timeline[13]).toFixed(0) + ' m)'); }
    ok(timeline.some((s) => s.fb > .5), 'il sigillo a terra si accende durante l\'uscita dal corpo');
    ok(timeline.slice(0, 16).every((s) => s.layout.every((l, i) => l === timeline[0].layout[i]) && s.sun.startsWith('1:')), 'la cappella non si sposta ne\' si deforma e il sole nero resta sempre visibile ' + JSON.stringify(timeline.slice(0, 16).map((s) => s.layout.filter((l, i) => l !== timeline[0].layout[i])).filter((a) => a.length).slice(0, 1)));
    ok(timeline.slice(0, 9).every((s) => s.far === 1) && timeline[12].far < .05 && timeline[17].far === 1, 'la cappella resta intera e ferma finche\' e\' vicina, sparisce lontanissimo (scala ' + timeline[12].far.toFixed(3) + ') e a fine cinematica torna intera');
    { const k = (s) => +s.sun.split(':')[1]; ok(k(timeline[12]) > 3 * k(timeline[0]) && k(timeline[17]) === k(timeline[0]), 'da lontano il buco nero ingrandisce (x' + (k(timeline[12]) / k(timeline[0])).toFixed(1) + ') e a fine cinematica torna com\'era'); }
    { const d = (s) => Math.hypot(s.cx, s.y - 10, s.cz + 836); ok(d(timeline[11]) > 600 && d(timeline[12]) > 850, 'ti allontani fino a vedere solo il buco nero (distanza ' + d(timeline[11]).toFixed(0) + ' -> ' + d(timeline[12]).toFixed(0) + ' m)'); }
    ok(timeline.some((s) => s.subo === '1' && /buco nero/.test(s.sub || '')), 'sottotitolo "è un buco nero"');
    const end = await G(() => ({ st: __g.chapel.state, held: __g.chapel.held, fov: __g.camera.fov, far: __g.camera.far, near: __g.camera.near, fog: __g.scene.fog.density, hemi: __g.scene.children.find((o) => o.isHemisphereLight).intensity, frozen: __g.player.frozen, owner: !!__g.player.motionOwner, cam: __g.camera.position.toArray(), pos: __g.player.pos.toArray(), holds: [...__g.chapel.holds], cin: __g.chapel.cinema.state, vig: document.getElementById('chapel-cinema-vig')?.style.opacity, flash: document.getElementById('chapel-cinema-flash')?.style.opacity }));
    console.log(JSON.stringify(end));
    ok(end.st === 'inside' && end.cin === 'idle', 'a fine cinematica si torna nello stato inside');
    ok(Math.abs(end.fov - before.fov) < .01 && end.far === before.far && Math.abs(end.fog - before.fog) < 1e-6 && Math.abs(end.hemi - before.hemi) < 1e-6, 'fov, far, nebbia e luce ripristinati');
    ok(!end.frozen && !end.owner && end.holds.length === 0, 'controllo restituito e blocco del timer tolto');
    ok(end.cam.every((v, i) => Math.abs(v - end.pos[i]) < .2 || i === 1), 'la camera e\' di nuovo nel corpo');
    ok(+end.vig === 0 && +end.flash === 0 && (await G(() => __g.chapel.monument.seal.floorBoost)) === 0, 'velature spente e sigillo a terra tornato com\'era');
    await G(() => { for (let i = 0; i < 20; i++) __g.sim(.05, 1 / 60); });
    ok(await G(() => __g.chapel.time) > before.time + .5 && !(await G(() => __g.chapel.held)), 'il conto alla rovescia riparte dopo la cinematica');
    ok(await G(() => { const e = new CustomEvent('ritual:complete'); __g.chapel.monument.seal.events.dispatchEvent(e); for (let i = 0; i < 40; i++) __g.sim(.05, 1 / 60); return __g.chapel.state; }) === 'inside', 'la cinematica parte una sola volta');
    ok(errs.length === 0, 'console senza errori ' + JSON.stringify(errs.slice(0, 3)));
  } finally { await browser.close(); await server.close(); }
  console.log(fail.length ? '\nFALLITI: ' + fail.length : '\nTUTTO OK'); process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
