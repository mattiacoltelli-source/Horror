import { LabApp } from './app.js';
import { buildUI } from './ui.js';

const q = new URLSearchParams(location.search), canvas = document.getElementById('c'), stageEl = document.getElementById('stage');
const app = new LabApp(canvas, q);
const ui = buildUI(app);
if (q.get('ui') === '0') document.getElementById('app').classList.add('noui');
if (q.get('ui') === '0') for (const id of ['bar', 'panel', 'tools', 'views']) document.getElementById(id).style.display = 'none';
const fit = () => { const r = stageEl.getBoundingClientRect(); app.stage.resize(r.width, r.height); if (app.ab.on) ui.drawLabels(); };
new ResizeObserver(fit).observe(stageEl); addEventListener('orientationchange', () => setTimeout(fit, 250)); fit();
await app.rebuild(); app.start();
document.getElementById('abBtn').classList.toggle('on', app.ab.on);
window.__creatureLab = { app, ui, stage: app.stage, get B() { return app.B; }, get A() { return app.A; } };
window.__ready = true;
