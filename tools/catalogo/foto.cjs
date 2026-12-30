// Miniature delle voci 3D e dei banchi di prova, scattate dal catalogo stesso. Dopo build.py:  node tools/catalogo/foto.cjs [id ...]
// Serve il sito in locale (BASE, di base http://127.0.0.1:8123/) e Python con Pillow per rimpicciolire.
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process'), { chromium } = require('playwright');
const base = process.env.BASE || 'http://127.0.0.1:8123/', root = path.resolve(__dirname, '../..'), home = path.join(root, 'labs/catalogo'), only = process.argv.slice(2);
const { voci } = JSON.parse(fs.readFileSync(path.join(home, 'catalogo.json')));
const shrink = (png, out, crop) => execFileSync('python3', ['-I', '-c', `import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert('RGBA')\nif sys.argv[3]=='1':\n    s=min(im.size); x=(im.width-s)//2; y=(im.height-s)//2; im=im.crop((x,y,x+s,y+s))\nim.thumbnail((240,240)); im.save(sys.argv[2],'WEBP',quality=80)`, png, out, crop ? '1' : '0']);
(async () => {
  const browser = await chromium.launch(), tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'cat-')), failed = [];
  const page = await browser.newPage({ viewport: { width: 420, height: 800 } }), errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + 'labs/catalogo/?foto=1'); await page.waitForFunction(() => window.__catalogo);
  for (const v of voci.filter((v) => !['immagine', 'materiale', 'audio', 'synth', 'banco'].includes(v.tipo) && (!only.length || only.includes(v.id)))) {
    try {
      await page.evaluate((id) => { const C = window.__catalogo; C.chiudi(); C.apri(C.voci.find((x) => x.id === id)); }, v.id);
      await page.waitForFunction(() => !document.getElementById('attesa') && window.__catalogo.visore?.root, null, { timeout: 60000 });
      await page.waitForTimeout(700);
      // solo il modello, su fondo trasparente
      const data = await page.evaluate(() => { const o = window.__catalogo.visore; o.ferma = true; o.spin = false; o.zoom = .92; document.getElementById('scena').style.cssText = 'flex:none;width:420px;height:420px'; o.draw(0); const url = o.renderer.domElement.toDataURL('image/png'); o.ferma = false; return url; });
      const png = path.join(tmp, v.id + '.png'); fs.writeFileSync(png, Buffer.from(data.split(',')[1], 'base64')); shrink(png, path.join(home, v.thumb));
    } catch (e) { failed.push(v.id + ': ' + e.message.split('\n')[0]); }
  }
  for (const v of voci.filter((v) => v.tipo === 'banco' && (!only.length || only.includes(v.id)))) {
    const p = await browser.newPage({ viewport: { width: 360, height: 640 } });
    try {
      await p.goto(base + v.file); await p.waitForTimeout(6000);
      await p.addStyleTag({ content: 'button,input,select,label,nav,header,#ui,#hud,#msg,#st,p{visibility:hidden!important}' });
      const png = path.join(tmp, v.id + '.png'); await p.screenshot({ path: png, timeout: 60000 }); shrink(png, path.join(home, v.thumb), true);
    } catch (e) { failed.push(v.id + ': ' + e.message.split('\n')[0]); }
    await p.close();
  }
  console.log('errori pagina:', [...new Set(errors)].slice(0, 8)); console.log(failed.length ? 'NON riusciti:\n' + failed.join('\n') : 'tutte le miniature fatte'); await browser.close();
})();
