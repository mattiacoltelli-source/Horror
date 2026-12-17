import { LabApp } from './app.js';
import { buildUI } from './ui.js';

const q = new URLSearchParams(location.search), canvas = document.getElementById('c'), stageEl = document.getElementById('stage');
// atlante del fumo di prova (?atlante=2): solo nel Creature Lab, va impostato prima che il fumo carichi le texture
if (q.get('atlante') === '2') globalThis.__smokeAtlasUrl = './smoke-atlas-v2.webp';
const app = new LabApp(canvas, q);
const ui = buildUI(app);
if (q.get('ui') === '0') document.getElementById('app').classList.add('noui');
if (q.get('ui') === '0') for (const id of ['bar', 'panel', 'tools', 'views']) document.getElementById(id).style.display = 'none';
const fit = () => { const r = stageEl.getBoundingClientRect(); app.stage.resize(r.width, r.height); if (app.ab.on) ui.drawLabels(); };
new ResizeObserver(fit).observe(stageEl); addEventListener('orientationchange', () => setTimeout(fit, 250)); fit();
await app.rebuild(); app.start();
document.getElementById('abBtn').classList.toggle('on', app.ab.on);
const atl = document.getElementById('atlBtn'); atl.classList.toggle('on', q.get('atlante') === '2');
atl.onclick = () => { const u = new URL(location.href); if (q.get('atlante') === '2') u.searchParams.delete('atlante'); else u.searchParams.set('atlante', '2'); location.href = u.href; };
window.__creatureLab = { app, ui, stage: app.stage, get B() { return app.B; }, get A() { return app.A; } };
window.__ready = true;

// rete di sicurezza: la pagina non deve mai scorrere (e' un'app a schermo intero); se un focus o la tastiera la spostano, torna a zero
const home = () => { if (scrollY || scrollX) scrollTo(0, 0); const d = document.scrollingElement; if (d && (d.scrollTop || d.scrollLeft)) { d.scrollTop = 0; d.scrollLeft = 0; } };
addEventListener('scroll', home, { passive: true }); visualViewport?.addEventListener('scroll', home, { passive: true });
