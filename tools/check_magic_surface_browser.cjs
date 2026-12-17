// Superfici magiche (js/world/magic-surface.js) sul murales di prova labs/onde: shader ok, mouse e tocco creano onde nel punto giusto (UV), tetto 8, persistenza, fallback.
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://localhost:8123/';
const fail = []; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fail.push(m); };
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true }); const page = await ctx.newPage(), errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); }); page.on('pageerror', (e) => errs.push('PE ' + e.message));
  await page.goto(base + 'labs/onde/?debug=1&ui=0'); await page.waitForFunction(() => window.__ready, null, { timeout: 40000 }); await page.waitForTimeout(600);
  const cdp = await ctx.newCDPSession(page), G = (f, a) => page.evaluate(f, a);
  const info = () => G(() => ({ active: __ms.surf.active, status: __ms.surf.status }));
  ok((await info()).status === 'on', 'shader compilato');
  const uvs = [[.5, .5], [.2, .8], [.85, .15]]; const sc = await G((P) => P.map(([u, v]) => __ms.project(u, v)), uvs); const back = await G((S) => S.map((s) => __ms.uvAt(s.x, s.y)), sc);
  ok(back.every((b, i) => b && Math.abs(b.u - uvs[i][0]) < .004 && Math.abs(b.v - uvs[i][1]) < .004), 'UV: proiezione e raycast coincidono');
  const c = sc[0]; await page.mouse.move(c.x, c.y); await page.mouse.down(); for (let i = 0; i < 30; i++) { await page.mouse.move(c.x + i * 5, c.y + i * 3); await page.waitForTimeout(14); }
  let s = await info(); ok(s.active >= 3 && s.active <= 8, 'mouse: drag crea onde entro il tetto (' + s.active + ')'); await page.mouse.up();
  await page.waitForTimeout(400); ok((await info()).active > 0, 'persistono dopo il rilascio'); await page.waitForTimeout(3800); ok((await info()).active === 0, 'si spengono da sole');
  const t = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
  await t('touchStart', c); for (let i = 1; i < 25; i++) { await t('touchMove', { x: c.x + i * 4, y: c.y - i * 4 }); await page.waitForTimeout(14); } s = await info(); await t('touchEnd'); ok(s.active >= 3, 'tocco: il drag crea onde (' + s.active + ')');
  await G(() => __ms.surf.fail()); await page.waitForTimeout(200); ok((await info()).status === 'failed', 'fallback al materiale originale');
  ok(errs.length === 0, 'console senza errori ' + JSON.stringify(errs.slice(0, 2)));
  await browser.close(); console.log(fail.length ? '\nFALLITI: ' + fail.length : '\nTUTTO OK'); process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
