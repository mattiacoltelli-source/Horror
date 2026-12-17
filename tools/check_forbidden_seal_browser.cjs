// Verifica del Sigillo Proibito sul banco di prova labs/sigillo: UV, mouse, tocco (CDP), persistenza delle onde, tetto di onde, rito (anche i gesti sbagliati non lo completano),
// evento di completamento, fallback, costo per frame. Uso: NODE_PATH=$(npm root -g) CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/check_forbidden_seal_browser.cjs [baseUrl]
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://localhost:8123/';
const fail = []; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fail.push(m); };
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage(); const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); }); page.on('pageerror', (e) => errs.push('PE ' + e.message));
  require('fs').mkdirSync('/tmp/horror-seal/', { recursive: true });
  await page.goto(base + 'labs/sigillo/?debug=1&ui=0' + (process.env.SEAL_VIEW ? '&view=1' : '')); await page.waitForFunction(() => window.__ready, null, { timeout: 40000 }); await page.waitForTimeout(800);
  const cdp = await ctx.newCDPSession(page);
  const L = (f, a) => page.evaluate(f, a);
  const st = () => L(() => { const s = window.__lab.seal, r = s.ritual; return { state: s.state, rings: r.rings.map((x) => +(x.swept / r.options.need).toFixed(2)), done: r.rings.map((x) => x.done), core: +r.core.toFixed(2), active: s.surface.active, status: s.surface.status, completed: window.__completed || 0 }; });
  ok((await st()).status === 'on', 'shader compilato (stato on)');
  // 1) UV: angoli e centro del disco proiettati e riletti con il raycast
  const uvs = [[.5, .5], [.12, .5], [.88, .5], [.5, .12], [.5, .88], [.3, .7]];
  const back = await L((P) => P.map(([u, v]) => { const s = window.__lab.project(u, v); return window.__lab.uvAt(s.x, s.y); }), uvs);
  ok(back.every((b, i) => b && Math.abs(b.u - uvs[i][0]) < .004 && Math.abs(b.v - uvs[i][1]) < .004), 'UV: proiezione e raycast coincidono (<0.004) ' + JSON.stringify(back[5]));
  const ringPts = (r, turns, a0, n = 80, cw = true) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (cw ? -1 : 1) * turns * 2 * Math.PI * i / n; return [.5 + Math.cos(a) * r / 2, .5 + Math.sin(a) * r / 2]; });
  const screen = (pts) => L((P) => P.map(([u, v]) => window.__lab.project(u, v)), pts);
  const mouseDrag = async (pts) => { const s = await screen(pts); await page.mouse.move(s[0].x, s[0].y); await page.mouse.down(); for (const q of s) { await page.mouse.move(q.x, q.y); await page.waitForTimeout(12); } };
  const touchDrag = async (pts, hold = 0) => {
    const s = await screen(pts); const t = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
    await t('touchStart', s[0]); for (const q of s.slice(1)) { await t('touchMove', q); await page.waitForTimeout(12); } if (hold) await page.waitForTimeout(hold); await t('touchEnd');
  };
  // 2) mouse: tocco semplice (click) crea un'onda; il drag antiorario non fa avanzare il rito
  let s0 = await screen([[.5, .5]]); await page.mouse.move(s0[0].x, s0[0].y); await page.mouse.down(); await page.waitForTimeout(100); let s = await st(); await page.mouse.up();
  ok(s.active >= 1, 'mouse: click sul disco crea un\'onda (' + s.active + ')');
  await L(() => window.__lab.seal.reset());
  await mouseDrag(ringPts(.63, .8, 1, 80, false)); await page.mouse.up(); s = await st();
  ok(s.rings[0] === 0 && s.state !== 'complete', 'mouse: giro antiorario non avanza l\'anello ' + JSON.stringify(s.rings));
  await L(() => window.__lab.seal.reset());
  await mouseDrag(ringPts(.63, .5, 1)); s = await st(); ok(s.rings[0] > .4 && s.rings[0] < 1 && s.active >= 3, 'mouse: giro orario avanza l\'anello (' + s.rings[0] + ') e crea onde (' + s.active + ')');
  ok(s.active <= 8, 'tetto onde rispettato (' + s.active + ' <= 8)');
  await page.mouse.up(); await page.waitForTimeout(500); const afterUp = await st(); ok(afterUp.active > 0, 'le onde persistono dopo aver sollevato il dito (' + afterUp.active + ')');
  await page.waitForTimeout(3600); const gone = await st(); ok(gone.active === 0, 'le onde si spengono da sole (attive ' + gone.active + ')');
  await L(() => window.__lab.seal.reset());
  // scintilla-guida: solo dopo un tocco e qualche secondo senza progressi; sparisce quando il rito avanza
  await L(() => { const S = window.__lab.seal; S.reset(); S.hint.after = 1.2; }); await page.waitForTimeout(2200);
  ok((await L(() => window.__lab.seal.hint.strength)) < .01, 'scintilla: non compare se non hai mai toccato il disco');
  await page.mouse.move(s0[0].x, s0[0].y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(3600);
  const h1 = await L(() => ({ s: window.__lab.seal.hint.strength, ring: window.__lab.seal.hint.ring })); ok(h1.s > .3 && h1.ring === 0, 'scintilla: dopo un tocco senza progressi mostra il gesto sull\'anello esterno ' + JSON.stringify(h1));
  await page.screenshot({ path: '/tmp/horror-seal/hint.png' });
  await mouseDrag(ringPts(.63, .5, 1)); await page.mouse.up(); await page.waitForTimeout(500); const h2 = await L(() => window.__lab.seal.hint.strength); ok(h2 < .3, 'scintilla: si spegne quando il rito avanza (' + h2.toFixed(2) + ')');
  await L(() => window.__lab.seal.reset());
  // 3) gesti casuali e linea retta: nessun completamento
  const rnd = (() => { let x = 7; return () => (x = (x * 16807) % 2147483647) / 2147483647; })();
  await touchDrag(Array.from({ length: 140 }, () => [.15 + rnd() * .7, .15 + rnd() * .7]));
  await touchDrag(Array.from({ length: 40 }, (_, i) => [.05 + i * .9 / 39, .5]));
  s = await st(); ok(s.state !== 'complete' && s.completed === 0 && s.done.every((d) => !d), 'tocco: scarabocchi e linee rette non completano il rito');
  // 4) rito completo con il tocco: anello dei medaglioni, anello di rune, poi l'occhio al centro
  await L(() => window.__lab.seal.reset());
  await touchDrag(ringPts(.63, .98, 1.2, 110)); s = await st(); ok(s.done[0], 'tocco: anello dei medaglioni completato'); ok(!s.done[1], 'ordine: l\'anello interno non e\' ancora attivo');
  await touchDrag(ringPts(.63, .98, 1, 110)); s = await st(); ok(!s.done[1] && s.rings[1] === 0, 'ordine: ripassare sull\'anello gia\' acceso non conta per il successivo ' + JSON.stringify(s.rings));
  await touchDrag(ringPts(.37, .98, 1, 110)); s = await st(); ok(s.done.every(Boolean), 'tocco: i due anelli sono accesi ' + JSON.stringify(s.done));
  ok(s.state !== 'complete', 'senza l\'occhio il rito non e\' compiuto');
  await touchDrag([[.5, .5], [.505, .5]], 1900); await page.waitForTimeout(300); s = await st();
  ok(s.state === 'complete' && s.completed === 1, 'occhio tenuto: rito compiuto, evento emesso una sola volta (' + s.completed + ')');
  const shots = '/tmp/horror-seal/';
  for (const [t, n] of [[300, 'a'], [1800, 'b'], [3500, 'c'], [3500, 'd']]) { await page.waitForTimeout(t); await page.screenshot({ path: shots + 'done_' + n + '.png' }); }
  ok(await L(() => window.__lab.seal.wallWave.visible), 'onda sul muro attiva dopo il rito');
  ok((await st()).status === 'on', 'lo shader e\' ancora attivo a fine rito (nessun fallback spurio)');
  // 5) fallback: se lo shader salta, torna il materiale originale e nulla si rompe
  await L(() => window.__lab.seal.reset()); await L(() => window.__lab.seal.surface.fail()); await page.waitForTimeout(200);
  s = await st(); ok(s.status === 'failed', 'fallback: stato failed, materiale ripristinato'); await touchDrag(ringPts(.63, .3, 1, 30)); ok((await st()).status === 'failed', 'fallback: tocchi con shader caduto non generano errori');
  ok(errs.length === 0, 'console senza errori ' + JSON.stringify(errs.slice(0, 3)));
  await browser.close();
  console.log(fail.length ? '\nFALLITI: ' + fail.length : '\nTUTTO OK'); process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
