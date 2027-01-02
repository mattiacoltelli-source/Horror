// Il demone delle colonne: solo in Alice, al posto del vortice; scena intera fino all'ascesa, tentacoli che non attraversano le colonne e non saltano, nessun programma nuovo.
// Uso: NODE_PATH=$(npm root -g) node tools/check_demone_browser.cjs
const path = require('node:path');
const { serve, launch } = require('./visual-qa/browser.cjs');
const fail = []; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fail.push(m); };
(async () => {
  const server = await serve(path.resolve(__dirname, '..')), browser = await launch();
  const open = async (query) => {
    const page = await (await browser.newContext({ viewport: { width: 200, height: 400 }, deviceScaleFactor: 1, serviceWorkers: 'block' })).newPage(), errs = [], files = [];
    page.on('pageerror', (e) => errs.push('PE ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); }); page.on('request', (r) => { if (/smoke-vortex|column-demon|models\/demone/.test(r.url())) files.push(r.url().split('/').pop()); });
    await page.goto(server.base + '?debug=1&start=cappella&' + query, { timeout: 180000 }); await page.waitForFunction(() => window.__g && !document.getElementById('enter').disabled, null, { timeout: 180000 }); await page.evaluate(() => document.getElementById('enter').click());
    await page.waitForFunction(() => __g.chapel?.occupied && __g.chapel.state === 'inside', null, { timeout: 180000 }); return { page, errs, files };
  };
  try {
    const A = await open('per=alice'); const r = await A.page.evaluate(async () => {
      __g.hold = true; const C = __g.chapel, V = C.vortexObj, P = __g.player; if (!V?.demon?.ok) return { manca: true }; const D = V.demon, N = 84, data = D.legMesh.material.uniforms.uLine.value.image.data, frame = () => new Promise((o) => requestAnimationFrame(() => requestAnimationFrame(o)));
      let T = C.time, prev = null, pen = 0, n = 0, fast = 0, top = 0, nan = 0, k = 0; const phases = [], lines = new Set(), before = D.U && __g.renderer.info.programs.filter((p) => p).length; P.pos.z = -812; P.pitch = .6; let shownAt = 0, gone = false;
      while (T < 84 && !gone) { T += 1 / 30; k++; if (T > 52) P.pos.z = Math.max(-839, P.pos.z - 1.6 / 30); C.update(1 / 30, T); P.update(1 / 30, T); if (phases.at(-1) !== V.phase) phases.push(V.phase); if (V.line) lines.add(V.line); if (T > 76 && C.near) C.act(); gone = V.phase === 'gone';
        if (!V.shown) { prev = null; continue; } shownAt ||= T; const cur = new Float32Array(data); for (let l = 0; l < D.legs.length; l++) for (let i = 2; i < N; i++) { const o = l * N * 12 + i * 4; if (!Number.isFinite(cur[o])) nan++; for (const [x, z] of C.columns) { n++; if (Math.hypot(cur[o] - x, cur[o + 2] - z) < .95) pen++; } if (prev && V.phase !== 'torn') { const d = Math.hypot(cur[o] - prev[o], cur[o + 1] - prev[o + 1], cur[o + 2] - prev[o + 2]); top = Math.max(top, d); if (d > 2.6) fast++; } } prev = cur; if (k % 400 === 0) await frame(); }
      return { phases, lines: lines.size, shownAt, pen: pen / n, fast, top, nan, steps: V.steps, state: C.state, visible: D.group.visible, before, after: __g.renderer.info.programs.length };
    });
    console.log(JSON.stringify(r)); ok(!r.manca, 'Alice ha il demone'); ok(!A.files.includes('smoke-vortex.js'), 'Alice non carica il vortice di fumo');
    ok(['lurk', 'arrive', 'hunt', 'engulf', 'release', 'torn', 'gone'].every((p) => r.phases?.includes(p)), 'passa per tutte le fasi, fino al buco nero'); ok(r.lines >= 6, 'i sedici parlano (' + r.lines + ' frasi)'); ok(r.state === 'ascending' && !r.visible, 'si ascende e il demone sparisce');
    ok(r.nan === 0 && r.pen < .001, 'i tentacoli non attraversano le colonne (' + (r.pen * 100).toFixed(3) + '%)'); ok(r.steps > 15, 'si sposta (' + r.steps + ' prese lasciate)'); ok(r.fast < 60, 'nessuno scatto (' + r.fast + ', massimo ' + r.top?.toFixed(1) + ' m a fotogramma)'); ok(r.after - r.before <= 2, 'programmi ' + r.before + ' -> ' + r.after);
    ok(A.errs.length === 0, 'console senza errori ' + JSON.stringify(A.errs.slice(0, 3))); await A.page.close();
    const B = await open('per=elisa'); ok(await B.page.evaluate(() => !!__g.chapel.vortexObj && !__g.chapel.vortexObj.demon), 'le altre versioni tengono il vortice'); ok(!B.files.some((f) => /demon/.test(f)), 'e non caricano il demone'); ok(B.errs.length === 0, 'console senza errori ' + JSON.stringify(B.errs.slice(0, 3)));
  } finally { await browser.close(); await server.close(); }
  console.log(fail.length ? '\nFALLITI: ' + fail.length : '\nTUTTO OK'); process.exit(fail.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
