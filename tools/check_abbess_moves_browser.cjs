// Mosse di spada della Badessa (js/world/abbess-moves.js) nel banco labs/spada: mani sul manico, filo nel verso del colpo, piedi a terra, nessuno scatto.
// CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/check_abbess_moves_browser.cjs   (serve il sito su :8123, o BASE=...)
const assert = require('node:assert/strict'), { chromium } = require('playwright'), base = process.env.BASE || 'http://localhost:8123/';
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], proxy: base.startsWith('https') && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } }), errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && !/favicon|404/.test(m.text()) && errors.push(m.text()));
    await page.goto(base + 'labs/spada/?foto=1'); await page.waitForFunction(() => window.__s, null, { timeout: 60000 });
    const all = await page.evaluate(() => {
      const { F, THREE: T, nun } = __s, V = () => new T.Vector3(), d = 1 / 240, bones = [], at = (n, x, y, z) => nun.getObjectByName(n).localToWorld(V().set(x, y, z)); nun.traverse((o) => { if (o.isBone && !/telo|velo/.test(o.name)) bones.push(o); });
      const run = (name, time) => {   // una mossa intera, passaggi compresi
        const M = { mano: 0, vuoto: 0, filo: 0, piede: 0, scatto: 0, velocita: 0, torsione: 0, punta: 0, scivola: 0, passo: 0, polso: 0 }; let tip = null, before = null, rate = null, where = '', feet = null; F.play(name);
        for (let t = d; t < time; t += d) {
          F.update(d); nun.updateMatrixWorld(true); const { R, L, RL, LL } = F.limbs, now = bones.map((b) => b.quaternion.clone());
          for (const [A, n] of [[R, 'polsoD'], [L, 'polsoS']]) { if (A.on) { const w = nun.getObjectByName(n), ax = w.position.clone().normalize(); M.polso = Math.max(M.polso, ax.angleTo(ax.clone().applyQuaternion(w.quaternion)) * 180 / Math.PI); M.torsione = Math.max(M.torsione, Math.abs(A.twist)); M.vuoto = Math.max(M.vuoto, A.gap); } A.full = A.on && F.state.move !== 'camminata'; }
          M.vuoto = Math.max(M.vuoto, RL.gap, LL.gap); if (F.state.armed && F.state.move !== 'estrazione' && R.on) M.mano = Math.max(M.mano, at('polsoD', ...R.grip).distanceTo(R.target));
          if (F.state.pulled < F.saya.clear - .02 && F.state.inside) M.punta = Math.max(M.punta, V().copy(F.saya.mouth).sub(F.tip).cross(F.saya.dir).length());   // finche' e' dentro la lama segue il fodero
          for (const n of ['piedeD', 'piedeS']) M.piede = Math.min(M.piede, at(n, 0, -.154, .13).y, at(n, 0, -.154, -.05).y);
          const f = ['piedeD', 'piedeS'].map((n) => [at(n, 0, -.154, .13), at(n, 0, -.154, -.05)]); if (feet && F.state.move === 'camminata' ) f.forEach((p, i) => p.forEach((q, k) => { if (q.y < .0015 && feet[i][k].y < .0015) M.scivola = Math.max(M.scivola, Math.abs((q.z - feet[i][k].z) / d + F.state.speed)); })); feet = f; M.passo = Math.max(M.passo, Math.abs(f[0][0].z - f[1][0].z));
          if (tip && F.state.free > .99) { const v = F.tip.clone().sub(tip), s = v.length() / d; M.velocita = Math.max(M.velocita, s); if (s > 9) { v.addScaledVector(F.blade, -v.dot(F.blade)); M.filo = Math.max(M.filo, v.angleTo(F.edge) * 180 / Math.PI); } } tip = F.tip.clone();
          if (before) { const w = now.map((q, i) => q.angleTo(before[i]) / d); if (rate) w.forEach((x, i) => { const j = Math.abs(x - rate[i]); if (j > M.scatto) { M.scatto = j; where = bones[i].name + ' ' + t.toFixed(3); } }); rate = w; } before = now;
        }
        return { ...M, where, dopo: F.state.move, armata: F.state.armed };
      };
      const o = {}; o.camminata = run('camminata', 5); F.stop(); for (let i = 0; i < 60; i++) F.update(.02); o.estrazione = run('estrazione', F.duration('estrazione') + .4); o.fendente = run('fendente', F.duration('fendente') + .4); o.taglio = run('taglio', F.duration('taglio') + .4); o.rinfodero = run('rinfodero', F.duration('rinfodero') + .4);
      F.play('fendente'); const da = F.state.move; for (let i = 0; i < 150; i++) F.update(.02); const poi = F.state.move; for (let i = 0; i < 200; i++) F.update(.02); F.play('camminata'); const via = F.state.move; for (let i = 0; i < 160; i++) F.update(.02); o.catena = [da, poi, via, F.state.move]; F.stop(); F.jump('carica'); o.carica = run('carica', 1.2); return o;
    });
    const fails = []; const ok = (c, m) => c || fails.push(m);
    for (const [n, r] of Object.entries(all)) { if (n === 'catena') continue; console.log(n, JSON.stringify(r, (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
      ok(r.mano < .003, n + ': le mani restano sul manico'); ok(r.vuoto < .003, n + ': gli arti arrivano'); ok(r.piede > -.012, n + ': piedi non sotto terra'); ok(r.polso < 40, n + ': polso piegato troppo, ' + r.polso.toFixed(0) + ' gradi'); ok(r.torsione < 2.4, n + ': polsi possibili'); ok(r.scatto < (n === 'carica' ? 24 : 16), n + ': nessuno scatto (nella corsa il piede batte a terra), ' + r.where); ok(r.punta < .03, n + ': lama in linea col fodero'); }
    ok(all.fendente.filo < 12 && all.fendente.velocita > 18 && all.fendente.velocita < 45, 'fendente veloce e di filo'); ok(all.taglio.filo < 12 && all.taglio.velocita > 18 && all.taglio.velocita < 45, 'taglio orizzontale veloce e di filo'); ok(all.camminata.scivola < .3, 'i piedi non scivolano (tolleranza: il fotogramma in cui il piede si stacca)'); ok(all.camminata.passo > .4, 'passo vero');
    ok(all.estrazione.armata && all.estrazione.dopo === 'guardia', 'dopo l\'estrazione e\' in guardia'); ok(!all.rinfodero.armata && all.rinfodero.dopo === 'quiete', 'dopo il rinfodero e\' a riposo'); assert.deepEqual(all.catena, ['estrazione', 'fendente', 'rinfodero', 'camminata']); assert.deepEqual(fails, []);
    await page.goto(base + 'labs/spada/'); await page.waitForFunction(() => window.__s, null, { timeout: 60000 }); await page.click('#go'); assert.equal(await page.evaluate(() => __s.F.state.move), 'estrazione'); await page.click('#ta'); assert.ok(await page.evaluate(() => __s.F.state.queue.includes('taglio'))); await page.click('#wa'); await page.click('#vi'); await page.click('#dr'); await page.click('#sl'); await page.click('#lo'); assert.equal(await page.getAttribute('#sl', 'aria-pressed'), 'true');
    assert.deepEqual(errors, []); console.log('PASS mosse di spada');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
