// Mani del muro (banco labs/mani): le mani non entrano nella pietra, le dita non si incrociano, i movimenti restano lenti, quella 'vigile' reagisce e si calma, il costo resta basso.
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert'); const { chromium } = require('playwright');
const root = path.join(__dirname, '..'), type = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary' };
const server = http.createServer((q, s) => { if (q.url === '/favicon.ico') { s.writeHead(204); return s.end(); } const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': type[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
const only = process.argv[2];   // un solo caso, per lanciarli in parallelo
(async () => {
  await new Promise((r) => server.listen(0, r)); const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const query of only ? [only] : ['luogo=torre', 'luogo=torre&seed=3&q=low', '', 'q=low']) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } }), errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await page.goto(`http://localhost:${server.address().port}/labs/mani/index.html?ui=0&${query}`); await page.waitForFunction('window.__ready', null, { timeout: 90000 });
      const R = await page.evaluate(() => {
        const m = __m, T = m.THREE, v = new T.Vector3(), out = []; m.stop = true;
        const seg = (a, b, c, d) => { let k = 9; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) k = Math.min(k, a.clone().lerp(b, i / 8).distanceTo(c.clone().lerp(d, j / 8))); return k; };
        const step = Math.max(1, Math.round(m.all.length / 14)); for (const h of m.all.filter((_, i) => i % step === 0)) {
          const set = m.sets.find((s) => s.hands.includes(h)), P = h.cut.poly.map(([a, y]) => [(a - h.spec.a) * h.flipSign, y - h.spec.y]), inside = (x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
          const lo = set.rig.geometry['mano-lontana'], n = lo.attributes.position.count, names = set.rig.names, si = lo.attributes.skinIndex; let deep = 0, gap = 9, speed = 0, prev = null, near = 0, bad = false;
          for (let s = 0; s < 320; s++) {
            const d = s < 60 ? 3 : s < 200 ? Math.max(.95, 3 - (s - 60) * .03) : 3.4; m.__t = (m.__t || 0) + .05; h.root.updateMatrixWorld(true); set.update(m.__t, new T.Vector3(.2, .15, d).applyMatrix4(h.root.matrixWorld)); near = Math.max(near, h.state.near);
            const tips = ['index', 'middle', 'ring', 'pinky'].map((f) => h.joints[f + 't'].clone()); if (prev) tips.forEach((c, i) => { speed = Math.max(speed, c.distanceTo(prev[i]) / .05); if (!isFinite(c.x)) bad = true; }); prev = tips;
            for (const [a, b] of [['index', 'middle'], ['middle', 'ring'], ['ring', 'pinky']]) gap = Math.min(gap, seg(h.joints[a + '2'], h.joints[a + 't'], h.joints[b + '2'], h.joints[b + 't']) / h.spec.S);
            if (s % 16 === 0) { const inv = h.root.matrix.clone().invert(); for (let i = 0; i < n; i += 2) { if (!/[23]$/.test(names[si.getX(i)]) || (h.spec.P.slit && /thumb/.test(names[si.getX(i)]))) continue; set.skinned(h, lo, i, v).applyMatrix4(inv); if (!inside(v.x, v.y)) deep = Math.min(deep, v.z); } }
          }
          out.push({ pose: h.spec.pose, life: h.spec.life, deep: deep * 1000, gap: gap * 1000, speed: speed * 100, near, after: h.state.near, bad });
        }
        m.pos.set(1, 1.6, -4.6); m.look(1.2, .1); m.step(.03); const t0 = performance.now(); for (let i = 0; i < 200; i++) m.step(.016); const ms = (performance.now() - t0) / 200; m.draw(); return { out, ms, total: m.all.length, calls: m.renderer.info.render.calls, tri: m.renderer.info.render.triangles };
      });
      for (const h of R.out) {
        const id = `${query || 'base'} ${h.pose}/${h.life} ${JSON.stringify(h)}`; assert(!h.bad, 'posizioni non valide: ' + id); assert(h.deep > -24, 'dita nella pietra: ' + id); assert(h.gap > 9, 'dita incrociate: ' + id);
        if (h.life === 'ferma') assert(h.speed < .01, 'la mano ferma si muove: ' + id); if (h.life === 'viva') assert(h.speed > .2 && h.speed < 8, 'movimento non lento: ' + id); if (h.life === 'vigile') assert(h.near > .9 && h.after < .1 && h.speed < 110, 'reazione sbagliata: ' + id);
      }
      assert(R.tri < 215000 && R.calls < 45, `costo: ${R.tri} triangoli, ${R.calls} disegni`); assert.deepStrictEqual(errors, []);
      console.log(query || 'base', `ok: ${R.total} mani (${R.out.length} misurate), dito piu' dentro ${Math.min(...R.out.map((h) => h.deep)).toFixed(0)} mm, ${R.ms.toFixed(2)} ms a fotogramma, ${R.calls} disegni, ${R.tri} triangoli`); await page.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
