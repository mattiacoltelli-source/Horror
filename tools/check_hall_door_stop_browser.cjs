// Sala della folla: dopo il passaggio il portone si chiude e tornando indietro il giocatore si ferma contro la porta (non rientra nel tunnel).
const assert = require('assert'), { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const base = process.env.BASE || 'http://localhost:8123/';
    const page = await browser.newPage({ viewport: { width: 412, height: 760 } }), errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(base + '?start=porta&debug=1', { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => window.__g && !document.getElementById('enter').disabled, null, { timeout: 170000 });
    await page.click('#enter');
    await page.waitForFunction(() => document.getElementById('intro').classList.contains('hidden'), null, { timeout: 170000 });
    const ZE = -50;
    await page.evaluate((z) => { __g.player.pos.z = z + 4.5; }, ZE);        // vicino al portone: scatta l'apertura
    await page.waitForFunction(() => __g.door.state === 'burst' || __g.door.state === 'void' || __g.door.state === 'portal', null, { timeout: 60000 });
    await page.evaluate((z) => { __g.player.pos.z = z - 2.0; }, ZE);        // sei dentro la sala
    await page.waitForFunction(() => __g.door.shut === true, null, { timeout: 60000 });
    const zMax = await page.evaluate(() => __g.player.zMax);
    assert.ok(zMax <= ZE - 0.4 && zMax > ZE - 1.0, 'limite indietro vicino al portone: ' + zMax);
    // cammina all'indietro per un po': non deve superare la porta
    await page.keyboard.down('KeyS');
    await page.waitForTimeout(6000);
    await page.keyboard.up('KeyS');
    const z = await page.evaluate(() => __g.player.pos.z);
    assert.ok(z <= ZE - 0.4, 'fermo contro il portone chiuso (z=' + z.toFixed(2) + ')');
    assert.ok(z >= ZE - 1.0, 'si e\' avvicinato alla porta (z=' + z.toFixed(2) + ')');
    assert.deepEqual(errors, [], 'nessun errore');
    console.log('PASS hall door stop', JSON.stringify({ zMax, z: +z.toFixed(2) }));
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
