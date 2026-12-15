// Sala della folla (approvata in Alice, ora in tutte le versioni): le creature usano la grafica del mostro del tunnel, con tavolozze scure, variazioni individuali e LOD.
// CROWD_BASE_URL=http://127.0.0.1:8123/ node tools/check_hall_crowd_look_browser.cjs
const assert = require('node:assert/strict');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const base = process.env.CROWD_BASE_URL || 'http://127.0.0.1:8123/';
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 412, height: 760 } });
    const errors = [], requests = [];
    page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('request', (r) => requests.push(r.url()));
    await page.goto(base + 'labs/sala/?ui=0&t=16&debug', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 }); await page.waitForTimeout(1200);
    const r = await page.evaluate(() => {
      const A = __lab.A, d = A.debug, mons = d.C.filter((c) => c.tier > 0), row = (i, k) => Array.from(d.look.slice(i * 20 + k * 4, i * 20 + k * 4 + 4));
      const px = (() => { const c = document.getElementById('c'); const o = document.createElement('canvas'); o.width = 412; o.height = 760; const g = o.getContext('2d'); __lab.renderer.render(__lab.scene, __lab.camera); g.drawImage(c, 0, 0, 412, 760); const a = g.getImageData(0, 0, 412, 760).data; let s = 0; for (let i = 0; i < a.length; i += 4) s += .2126 * a[i] + .7152 * a[i + 1] + .0722 * a[i + 2]; return s / (a.length / 4); })();
      return { look: A.look, eyesTex: A.eyesTex, m: A.metrics, pal: [...new Set(mons.map((c) => c.look.palette))], rates: mons.map((c) => row(c.i, 4)[0]), offs: mons.map((c) => row(c.i, 4)[1]), wid: mons.map((c) => row(c.i, 3)[0]), hei: mons.map((c) => row(c.i, 3)[1]), den: mons.map((c) => row(c.i, 0)[3]), swf: mons.map((c) => row(c.i, 3)[3]),
        smoke: mons.map((c) => row(c.i, 0).slice(0, 3)), px };
    });
    assert.equal(r.look, true, 'grafica del tunnel attiva sul fumo'); assert.equal(r.eyesTex, true, 'occhi a texture attivi');
    assert.ok(r.pal.length >= 5, 'almeno 5 tavolozze tra i mostri: ' + r.pal);
    const spread = (a) => Math.max(...a) - Math.min(...a);
    assert.ok(spread(r.rates) > .2 && spread(r.wid) > .08 && spread(r.hei) > .06 && spread(r.den) > .15 && spread(r.swf) > .2, 'variazioni individuali');
    assert.equal(new Set(r.offs.map((v) => Math.round(v))).size > r.offs.length - 3, true, 'sfasamenti dei tempi tutti diversi: niente sincronia');
    assert.ok(r.smoke.every((c) => Math.max(...c) < .12), 'colori del fumo bassi (scuri, non saturi)');
    assert.ok(r.m.texturedEyes >= 8 && r.m.drawCalls <= 6 && r.m.instances <= 1800, 'budget istanze: ' + JSON.stringify(r.m));
    assert.ok(r.px < 40, 'immagine prevalentemente scura (luma media ' + r.px.toFixed(1) + ')');
    assert.deepEqual(errors.filter((e) => !/GPU stall|GL Driver/.test(e)), [], 'nessun errore in console');
    // la sala del portale vale per tutte le versioni (Elisa, versione normale); ?sala=orig resta sull'evento originale
    for (const [qs, want] of [['?per=elisa&debug=1', true], ['?debug=1', true], ['?per=alice&sala=orig&debug=1', false]]) {
      const other = await browser.newPage({ viewport: { width: 412, height: 760 } }), seen = [];
      other.on('request', (q) => seen.push(q.url()));
      await other.goto(base + qs, { waitUntil: 'load', timeout: 120000 }); await other.waitForFunction(() => window.__g, null, { timeout: 60000 });
      await other.waitForTimeout(1500);
      assert.equal(seen.some((u) => /\/events\/hall-portal\.js/.test(u)), want, 'sala del portale ' + qs);
      await other.close();
    }
    console.log('PASS hall crowd look', JSON.stringify({ palettes: r.pal, luma: +r.px.toFixed(1), instances: r.m.instances, texturedEyes: r.m.texturedEyes }));
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
