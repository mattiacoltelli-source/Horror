// Interfaccia del laboratorio: pannelli generati dallo schema della creatura (nessun controllo scritto a mano per parametro),
// sezioni richiudibili, preset, confronto A/B, esportazione/importazione, informazioni tecniche.
import { QUALITY } from './stage.js';
import { CREATURE_TYPES } from './creatures.js';
import { MOTION_PRESETS } from './presets.js';
import { supportSummary } from '../../../js/events/creature-config.js';

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v !== undefined && v !== false) n.setAttribute(k, v === true ? '' : v); }
  for (const k of kids.flat()) if (k != null) n.append(k.nodeType ? k : document.createTextNode(k));
  return n;
};
const fmt = (v, step, unit = '') => { const d = step >= 1 ? 0 : step >= .1 ? 1 : step >= .01 ? 2 : 3; return (+v).toFixed(d) + (unit && unit !== '%' ? ' ' + unit : unit === '%' ? '%' : ''); };

const ENV_LABEL = { black: 'Nero', tunnel: 'Tunnel horror', neutral: 'Neutro', hall: 'Sala' };
const TABS = [['color', 'Colore'], ['smoke', 'Fumo'], ['anim', 'Movimento'], ['look', 'Aspetto'], ['veins', 'Capillari'], ['fx', 'Effetti'], ['scene', 'Scena'], ['presets', 'Preset'], ['game', 'Gioco'], ['info', 'Info']];

export function buildUI(app) {
  const ui = { sync: [], toastT: 0 };
  const pages = $('#pages'), tabs = $('#tabs'), root = $('#app');
  let uidc = 0;

  // ---------- controlli generici (legati a get/set, cosi' servono sia ai parametri sia alla scena) ----------
  function range(spec, get, set, def) {
    const id = 'r' + (++uidc), out = el('output'), rst = el('button', { class: 'rst', type: 'button', title: 'Valore iniziale', 'aria-label': 'Ripristina valore iniziale', text: '↺' });
    const inp = el('input', { type: 'range', id, min: spec.min, max: spec.max, step: spec.step });
    const wrap = el('div', { class: 'ctl range' }, el('div', { class: 'row' }, el('label', { for: id, text: spec.label }), out, rst), inp, spec.hint ? el('p', { class: 'hint', text: spec.hint }) : null);
    const paint = () => { const v = +get(); inp.value = v; out.textContent = fmt(v, spec.step, spec.unit); inp.style.setProperty('--p', ((v - spec.min) / (spec.max - spec.min) * 100) + '%'); rst.hidden = def === undefined || Math.abs(v - def) < spec.step / 2; };
    inp.addEventListener('input', () => { set(+inp.value); paint(); });
    rst.addEventListener('click', () => { set(def); paint(); });
    ui.sync.push(paint); paint(); return { el: wrap, paint };
  }
  function toggle(label, get, set, hint) {
    const inp = el('input', { type: 'checkbox' }), wrap = el('label', { class: 'sw' }, el('span', { text: label }), inp, el('i'));
    const paint = () => { inp.checked = !!get(); };
    inp.addEventListener('change', () => set(inp.checked));
    ui.sync.push(paint); paint();
    if (hint) { const box = el('div', { class: 'ctl' }, wrap, el('p', { class: 'hint', text: hint })); return { el: box, input: inp, paint }; }
    return { el: wrap, input: inp, paint };
  }
  function color(label, get, set) {
    const inp = el('input', { type: 'color' }), out = el('output'), wrap = el('label', { class: 'colr' }, el('span', { text: label }), out, inp);
    const paint = () => { inp.value = get(); out.textContent = get(); };
    inp.addEventListener('input', () => { set(inp.value); out.textContent = inp.value; });
    ui.sync.push(paint); paint(); return { el: wrap, paint };
  }
  function seg(options, get, set) {
    const btns = options.map(([v, label]) => el('button', { type: 'button', text: label, onclick: () => { set(v); paint(); } }));
    const wrap = el('div', { class: 'seg', role: 'group' }, btns);
    const paint = () => btns.forEach((b, i) => b.setAttribute('aria-pressed', String(get() === options[i][0])));
    ui.sync.push(paint); paint(); return { el: wrap, paint };
  }
  function section(title, { open = false, header = null } = {}) {
    const body = el('div', { class: 'body' }), btn = el('button', { class: 'sh', type: 'button', 'aria-expanded': String(open) }, el('span', { class: 'chev' }), el('span', { text: title }));
    const sec = el('section', { class: 'sec' }, el('header', {}, btn, header), body); if (open) sec.setAttribute('data-open', '');
    btn.addEventListener('click', () => { const o = sec.toggleAttribute('data-open'); btn.setAttribute('aria-expanded', String(o)); });
    return { el: sec, body };
  }
  const btn = (text, onclick, cls = '') => el('button', { class: 'btn ' + cls, type: 'button', text, onclick });

  // ---------- pagine generate dallo schema ----------
  const P = () => app.params;
  // tutte le venature/capillari (tunnel e folla) stanno in un'unica scheda
  const tabOf = (p) => (/\.veins\./.test(p.id) ? 'veins' : p.tab);
  function schemaPage(tab) {
    const page = el('div', { class: 'page', id: 'page-' + tab, role: 'tabpanel', hidden: true }); pages.append(page);
    if (tab === 'anim') {
      const s = section('Preset di movimento', { open: true });
      s.body.append(el('p', { class: 'note', text: 'Impostano insieme i comportamenti qui sotto (gli altri parametri non cambiano).' }),
        el('div', { class: 'chips' }, Object.entries(app.motionTable()).map(([k, m]) => btn(m.name, () => { app.motion(k); toast('Movimento: ' + m.name); }))));
      page.append(s.el);
    }
    const groups = new Map();
    for (const p of app.schema.filter((x) => tabOf(x) === tab)) { if (!groups.has(p.section)) groups.set(p.section, []); groups.get(p.section).push(p); }
    let first = tab !== 'fx' && tab !== 'anim';
    for (const [title, params] of groups) {
      const lead = params[0], hasHead = lead.type === 'toggle' && lead.label === title;
      const headTog = hasHead ? toggle('', () => P()[lead.id], (v) => { app.setParam(lead.id, v); refreshDeps(); }) : null;
      if (headTog) headTog.el.classList.add('sw'), headTog.el.querySelector('span').remove();
      const sec = section(title, { open: first, header: headTog?.el }); first = false;
      const rows = [];
      for (const p of params.slice(hasHead ? 1 : 0)) {
        let c;
        if (p.type === 'range') c = range(p, () => P()[p.id], (v) => app.setParam(p.id, v), p.def);
        else if (p.type === 'toggle') c = toggle(p.label, () => P()[p.id], (v) => { app.setParam(p.id, v); refreshDeps(); }, p.hint);
        else c = color(p.label, () => P()[p.id], (v) => app.setParam(p.id, v));
        if (p.support !== 'game') c.el.append(el('p', { class: 'hint', text: 'Solo laboratorio: il gioco non lo applica ancora.' }));
        sec.body.append(c.el); rows.push([p, c.el]);
      }
      if (hasHead && lead.hint) sec.body.prepend(el('p', { class: 'note', text: lead.hint }));
      ui.deps.push(() => { for (const [p, node] of rows) if (p.dep) node.classList.toggle('off', !P()[p.dep]); });
      page.append(sec.el);
    }
    return page;
  }
  ui.deps = []; const refreshDeps = () => ui.deps.forEach((f) => f());

  // ---------- colore unico ----------
  function colorPage() {
    const page = el('div', { class: 'page', id: 'page-color', role: 'tabpanel', hidden: true }); pages.append(page);
    const s = section('Colore unico', { open: true });
    const SW = [['Brace', '#ed5614'], ['Rosso', '#d11a0c'], ['Ghiaccio', '#7fd0ff'], ['Verde', '#3be07a'], ['Viola', '#b04bff'], ['Giallo', '#ffc21a']];
    const col = color('Colore di occhi, crepe e capillari', () => app.unified().color, (v) => app.setUnified({ color: v, on: true }));
    s.body.append(
      el('p', { class: 'note', text: 'Un solo colore per gli occhi, le crepe degli occhi e i capillari. Vale per tutte le creature, resta quando carichi un preset o cambi creatura e viene ricordato anche alla prossima apertura.' }),
      toggle('Usa il colore unico', () => app.unified().on, (v) => { app.setUnified({ on: v }); toast(v ? 'Colore unico attivo' : 'Colore unico spento: ricarica un preset per tornare ai suoi colori'); }).el,
      col.el,
      el('div', { class: 'chips' }, SW.map(([n, h]) => { const b = btn(n, () => { app.setUnified({ color: h, on: true }); }); b.style.borderBottom = '3px solid ' + h; return b; })),
      el('p', { class: 'hint', text: 'Per dare colori diversi a occhi, crepe o capillari usa le schede Aspetto, Capillari ed Effetti (lì cambia solo quel pezzo).' }));
    page.append(s.el);
  }

  // ---------- scena ----------
  function scenePage() {
    const page = el('div', { class: 'page', id: 'page-scene', role: 'tabpanel', hidden: true }); pages.append(page);
    const S = () => app.scene, upd = () => app.sceneChanged();
    const env = section('Ambiente', { open: true });
    env.body.append(
      seg(app.type.envs.map((e) => [e, ENV_LABEL[e]]), () => S().env, (v) => app.setEnv(v)).el,
      app.type.envs.includes('neutral') ? el('p', { class: 'note' }, el('b', { text: 'Neutro' }), ': sfondo grigio, griglia da 1 m, anelli di distanza e righello. Serve a capire se il fumo ha volume senza farsi ingannare dalle luci.') : el('p', { class: 'note' }, el('b', { text: 'Sala' }), ': pareti, soffitto e le tre lampade calde della sala della folla, con la nebbia del gioco.'),
      app.type.envs.includes('neutral') ? toggle('Griglia, anelli e righello', () => S().grid, (v) => { S().grid = v; upd(); }).el : null,
      toggle('Vista profondità (vicino = caldo, lontano = freddo)', () => S().depthTint, (v) => { S().depthTint = v; upd(); }).el,
      toggle('Sfondo personalizzato', () => S().customBg, (v) => { S().customBg = v; upd(); }).el,
      color('Colore sfondo', () => S().bg, (v) => { S().bg = v; S().customBg = true; upd(); ui.syncAll(); }).el);
    const fog = section('Nebbia ambientale');
    fog.body.append(toggle('Nebbia', () => S().fog.on, (v) => { S().fog.on = v; upd(); }).el,
      range({ label: 'Densità', min: 0, max: .25, step: .001 }, () => S().fog.density, (v) => { S().fog.density = v; upd(); }).el,
      color('Colore', () => S().fog.color, (v) => { S().fog.color = v; upd(); }).el);
    page.append(env.el, fog.el);
    const mkLight = (key, title, pos) => {
      const s = section(title);
      s.body.append(toggle('Accesa', () => S()[key].on, (v) => { S()[key].on = v; upd(); }).el,
        range({ label: 'Intensità', min: 0, max: key === 'hemi' ? 4 : 40, step: .1 }, () => S()[key].intensity, (v) => { S()[key].intensity = v; upd(); }).el,
        color('Colore', () => S()[key].color, (v) => { S()[key].color = v; upd(); }).el);
      if (pos) s.body.append(range({ label: 'Angolo attorno alla creatura', min: 0, max: 360, step: 1, unit: '°' }, () => S()[key].angle, (v) => { S()[key].angle = v; upd(); }).el,
        range({ label: 'Altezza', min: .2, max: 4, step: .05, unit: 'm' }, () => S()[key].height, (v) => { S()[key].height = v; upd(); }).el,
        range({ label: 'Distanza', min: 1, max: 9, step: .1, unit: 'm' }, () => S()[key].dist, (v) => { S()[key].dist = v; upd(); }).el);
      page.append(s.el);
    };
    mkLight('hemi', 'Luce ambiente'); mkLight('torch', 'Torcia frontale (segue la camera)'); mkLight('side', 'Illuminazione laterale', true); mkLight('back', 'Illuminazione posteriore (controluce)', true);
    page.append(el('p', { class: 'note', text: 'Il fumo è disegnato con shader propri e non riceve le luci di Three: con «Luce volumetrica finta» (Effetti) prende colore e direzione da queste luci.' }));
    const q = section('Qualità e prestazioni', { open: true });
    q.body.append(seg([['low', 'Bassa'], ['medium', 'Media'], ['high', 'Alta']], () => app.quality, (v) => { app.setQuality(v); }).el,
      el('p', { class: 'note', text: 'Bassa: pixel ratio 1, meno particelle, niente distorsione dell’aria. Media: 1,5×. Alta: fino a 2×, tutte le particelle.' }),
      toggle('Risoluzione adattiva (scende se gli FPS calano)', () => app.adaptive, (v) => app.setAdaptive(v)).el);
    page.append(q.el);
  }

  // ---------- preset ----------
  function presetsPage() {
    const page = el('div', { class: 'page', id: 'page-presets', role: 'tabpanel', hidden: true }); pages.append(page);
    const list = el('div', { class: 'plist' }), cur = el('p', { class: 'note' });
    const s = section('Configurazioni', { open: true }); s.body.append(cur, list);
    const act = el('div', { class: 'grid2' });
    const isUser = () => !app.presetById(app.presetId)?.builtin && app.presetById(app.presetId);
    const askName = (title, v) => ask(title, v);
    act.append(
      btn('Salva', async () => { if (isUser()) { app.saveCurrent(); toast('Salvato'); } else { const n = await askName('Salva come', app.currentName() === app.presetById('orig').name ? 'Nuova creatura' : app.currentName() + ' mod'); if (n) { app.saveAs(n); toast('Salvato: ' + n); } } }, 'pri'),
      btn('Salva come…', async () => { const n = await askName('Salva come', app.currentName() + ' mod'); if (n) { app.saveAs(n); toast('Salvato: ' + n); } }),
      btn('Duplica', () => { const id = app.duplicate(app.presetId === 'imported' ? 'orig' : app.presetId); toast(id ? 'Duplicato' : 'Niente da duplicare'); }),
      btn('Rinomina', async () => { const p = isUser(); if (!p) return toast('I preset iniziali non si rinominano'); const n = await askName('Rinomina', p.name); if (n) app.rename(app.presetId, n); }),
      btn('Elimina', async () => { const p = isUser(); if (!p) return toast('I preset iniziali non si eliminano'); if (await confirmBox(`Eliminare «${p.name}»?`)) { app.remove(app.presetId); toast('Eliminato'); } }, 'danger'),
      btn('Ripristina iniziale', async () => { if (!app.dirty || await confirmBox(`Tornare a «${app.presetById('orig').name}»? Le modifiche non salvate andranno perse.`)) { app.resetToInitial(); toast('Configurazione iniziale'); } }));
    s.body.append(act, btn('Annulla modifiche (torna al preset caricato)', () => { app.resetToBase(); toast('Modifiche annullate'); }));
    s.body.lastChild.style.cssText = 'width:100%;margin-top:2px';
    page.append(s.el);
    const refresh = () => {
      list.replaceChildren(...app.presets().map((p) => el('button', { class: 'pitem', type: 'button', 'aria-current': String(p.id === app.presetId), onclick: () => { app.loadPreset(p.id); toast('Caricato: ' + p.name); } }, el('span', { text: p.name }), el('span', { class: 'tag', text: p.builtin ? 'iniziale' : 'mio' }))));
      if (app.presetId === 'imported') list.prepend(el('button', { class: 'pitem', type: 'button', 'aria-current': 'true' }, el('span', { text: app.importedName || 'Importato' }), el('span', { class: 'tag', text: 'importato' })));
      cur.replaceChildren('Attuale: ', el('b', { text: app.currentName() }), app.dirty ? el('span', { class: 'pill', text: 'modificato' }) : el('span', { class: 'pill ok', text: 'salvato' }), app.persistOk === false ? el('span', { class: 'pill', text: 'archivio non disponibile' }) : '');
    };
    app.on((t) => { if (['presets', 'params', 'dirty'].includes(t)) refresh(); }); refresh();
    // confronto A/B
    const ab = section('Confronto A/B', { open: false });
    const sel = el('select', { class: 'sel', 'aria-label': 'Configurazione A' });
    const fill = () => { sel.replaceChildren(...app.presets().map((p) => el('option', { value: p.id, text: p.name })), el('option', { value: 'snap', text: 'Istantanea (fissata ora)' })); sel.value = app.ab.source; };
    sel.addEventListener('change', () => app.setSourceA(sel.value)); fill();
    ab.body.append(el('p', { class: 'note', text: 'Due copie della creatura nello stesso istante e con la stessa camera. A = riferimento, B = quella che stai modificando.' }),
      toggle('Attiva confronto A/B', () => app.ab.on, (v) => app.setAB(v)).el,
      el('p', { class: 'note', text: 'A usa:' }), sel, btn('Fissa A = configurazione attuale', () => { app.setSnapshot(); toast('A = istantanea della configurazione attuale'); }));
    ab.body.lastChild.style.cssText = 'width:100%;margin-top:8px';
    app.on((t) => { if (t === 'presets' || t === 'ab') fill(); });
    page.append(ab.el);
  }

  // ---------- gioco ----------
  function gamePage() {
    const page = el('div', { class: 'page', id: 'page-game', role: 'tabpanel', hidden: true }); pages.append(page);
    const s = section('Configurazione per il gioco', { open: true });
    const ta = el('textarea', { spellcheck: 'false', 'aria-label': 'JSON della configurazione', placeholder: 'Incolla qui un JSON esportato dal laboratorio…' });
    const report = el('div'), summary = el('p', { class: 'note' });
    const refreshText = () => { ta.value = app.exportText(); };
    s.body.append(el('p', { class: 'note', text: 'JSON versionato con soli dati (numeri, interruttori, colori): nessun oggetto Three.js, funzione o risorsa. Il gioco lo applica con applyCreatureConfig() (js/events/creature-tuning.js).' }),
      el('div', { class: 'grid2' },
        btn('COPIA CONFIGURAZIONE', async () => { refreshText(); const ok = await copyText(ta.value); toast(ok ? 'Configurazione copiata' : 'Copia non permessa: testo selezionato, copialo a mano'); if (!ok) { ta.focus(); ta.select(); } }, 'pri'),
        btn('ESPORTA JSON', () => { refreshText(); download(`creatura-${slug(app.currentName())}.json`, ta.value); toast('File esportato'); })),
      el('div', { class: 'grid2' },
        btn('IMPORTA JSON (file)', () => fileInput.click()),
        btn('Applica testo incollato', () => importNow(ta.value))), ta);
    const fileInput = el('input', { type: 'file', accept: 'application/json,.json', hidden: true });
    fileInput.addEventListener('change', async () => { const f = fileInput.files[0]; if (f) importNow(await f.text()); fileInput.value = ''; });
    s.body.append(fileInput);
    const importNow = (text) => {
      const r = app.importText(text);
      if (!r.ok) { toast('Importazione fallita: ' + r.error); showReport(null, r.error); return; }
      const extra = [...(r.warnings || []), ...(r.unknown || []).map((u) => 'parametro sconosciuto ignorato: ' + u)];
      toast('Configurazione importata' + (extra.length ? ` (${extra.length} avvisi)` : '')); showReport(null, null, extra); refreshText();
    };
    const showReport = (rep, error, extra = []) => {
      report.replaceChildren(...[
        error ? el('p', { class: 'note', style: 'color:#ff8a7a', text: error }) : null,
        extra.length ? el('div', { class: 'note' }, el('b', { text: 'Avvisi' }), el('ul', { class: 'plain' }, extra.slice(0, 12).map((x) => el('li', { text: x })))) : null,
        rep ? el('div', { class: 'note' }, el('b', { text: 'Adapter di gioco: ' }), `${rep.applied.length} parametri applicati, ${rep.unsupported.length} non supportati.`,
          rep.unsupported.length ? el('ul', { class: 'plain' }, rep.unsupported.map((u) => el('li', { text: `${u.id} — ${u.reason}` }))) : null,
          rep.errors?.length ? el('ul', { class: 'plain' }, rep.errors.map((x) => el('li', { text: x }))) : null) : null].filter(Boolean));
    };
    s.body.append(report, btn('Verifica adapter di gioco su questa configurazione', async () => { try { const rep = await app.verifyGameAdapter(); showReport(rep); toast(rep.ok ? 'Adapter verificato' : 'Adapter: ' + rep.error); } catch (e) { showReport(null, 'Errore adapter: ' + e.message); } }));
    s.body.lastChild.style.cssText = 'width:100%;margin-top:8px';
    page.append(s.el);
    const sup = supportSummary(app.schema), by = new Map(app.schema.map((p) => [p.id, p]));
    const s2 = section('Cosa supporta il gioco');
    s2.body.append(el('p', { class: 'note' }, el('b', { text: sup.game.length }), ' parametri sono applicabili dal motore di gioco (tramite l’adapter). ', el('b', { text: sup.lab.length }), ' esistono solo nel laboratorio e il gioco non li applica ancora:'),
      el('ul', { class: 'plain' }, sup.lab.map((id) => el('li', { text: by.get(id).section + ' — ' + by.get(id).label }))),
      summary);
    page.append(s2.el);
    app.on((t) => { if (t === 'params') refreshText(); }); refreshText();
  }

  // ---------- info ----------
  function infoPage() {
    const page = el('div', { class: 'page', id: 'page-info', role: 'tabpanel', hidden: true }); pages.append(page);
    const s = section('Informazioni tecniche', { open: true }), grid = el('div', { class: 'stats' }); s.body.append(grid);
    const adapter = el('p', { class: 'note' }); s.body.append(adapter);
    page.append(s.el, el('p', { class: 'note', text: 'Doppio tocco sul valore ↺ riporta un parametro al valore iniziale. La configurazione di lavoro si salva da sola in questo browser. Trascina per ruotare, pizzica per zoom e pan; col mouse: tasto destro o Maiusc per il pan.' }));
    ui.updateStats = (st) => {
      const rows = [['FPS', st.fps.toFixed(0) + ` (${st.ms.toFixed(1)} ms)`], ['Qualità', st.quality], ['Risoluzione', `${st.w}×${st.h}`], ['Pixel ratio', st.pixelRatio.toFixed(2) + (app.adaptive ? ` (adattiva ${(st.adapt * 100).toFixed(0)}%)` : '')],
        ['Draw call', st.calls], ['Triangoli', st.triangles], ['Geometrie', st.geometries], ['Texture', st.textures], ['Programmi shader', st.programs], ['Particelle (istanze)', st.particles], ['Stato creatura', st.phase || '—'], ['Formazione', (st.formed ?? 0).toFixed(2)], ['Dissoluzione', (st.dissolved ?? 0).toFixed(2)]];
      grid.replaceChildren(...rows.flatMap(([k, v]) => [el('div', { text: k }), el('div', { text: String(v) })]));
      const cap = app.B?.capabilities; adapter.textContent = cap ? `Adapter: fumo ${cap.smoke ? 'ok' : 'NON disponibile'} · occhi ${cap.eyes ? 'ok' : 'NON disponibili'}${cap.errors.length ? ' · ' + cap.errors.join('; ') : ''}` : '';
    };
  }

  // ---------- utilita' ----------
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(ui.toastT); ui.toastT = setTimeout(() => t.classList.remove('show'), 2400); }
  function modal(content) { const m = $('#modal'); m.replaceChildren(el('div', { class: 'card', role: 'dialog', 'aria-modal': 'true' }, content)); m.hidden = false; return () => { m.hidden = true; m.replaceChildren(); }; }
  function ask(title, value = '') {
    return new Promise((resolve) => {
      const inp = el('input', { type: 'text', value, maxlength: 48, 'aria-label': title }); let close;
      const done = (v) => { close(); resolve(v); };
      close = modal([el('h3', { text: title }), inp, el('div', { class: 'actions' }, btn('Annulla', () => done(null)), btn('OK', () => done(inp.value.trim() || null), 'pri'))]);
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(inp.value.trim() || null); if (e.key === 'Escape') done(null); }); setTimeout(() => { inp.focus(); inp.select(); }, 30);
    });
  }
  function confirmBox(msg) {
    return new Promise((resolve) => { let close; const done = (v) => { close(); resolve(v); }; close = modal([el('h3', { text: msg }), el('div', { class: 'actions' }, btn('Annulla', () => done(false)), btn('Conferma', () => done(true), 'pri'))]); });
  }
  const slug = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'config';
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* clipboard bloccata: provo il vecchio metodo */ }
    try { const t = el('textarea', { style: 'position:fixed;opacity:0' }); t.value = text; document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok; } catch { return false; }
  }
  function download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = el('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  // ---------- montaggio ----------
  for (const t of ['smoke', 'anim', 'look', 'veins', 'fx']) schemaPage(t);
  colorPage(); scenePage(); presetsPage(); gamePage(); infoPage();
  const tabEls = TABS.map(([id, label]) => el('button', { class: 'tab', role: 'tab', id: 'tab-' + id, 'aria-controls': 'page-' + id, 'aria-selected': 'false', text: label, onclick: () => select(id) }));
  tabs.append(...tabEls);
  function select(id) { tabEls.forEach((b, i) => b.setAttribute('aria-selected', String(TABS[i][0] === id))); for (const [pid] of TABS) $('#page-' + pid).hidden = pid !== id; pages.scrollTop = 0; ui.tab = id; if (root.dataset.sheet === 'peek' && matchMedia('(max-aspect-ratio:1/1), (max-width:699px)').matches) root.dataset.sheet = 'half'; }
  select('smoke');
  ui.syncAll = () => { ui.sync.forEach((f) => f()); refreshDeps(); };
  refreshDeps();
  app.on((t) => { if (t === 'params' || t === 'scene' || t === 'unified') ui.syncAll(); });

  // barra superiore e overlay
  const sel = $('#creatureSel'); sel.replaceChildren(...Object.values(CREATURE_TYPES).map((t) => el('option', { value: t.id, text: t.label }))); sel.value = app.creatureId;
  sel.addEventListener('change', () => { if (!app.switchTo(sel.value)) sel.value = app.creatureId; });
  $('#dissolveBtn').textContent = app.type.ui.dissolve; $('#autoBtn').textContent = app.type.ui.auto;
  $('#abBtn').addEventListener('click', () => app.setAB(!app.ab.on));
  app.on((t) => { if (t === 'ab') { $('#abBtn').classList.toggle('on', app.ab.on); $('#abBtn').setAttribute('aria-pressed', String(app.ab.on)); ui.syncAll(); drawLabels(); } });
  const play = $('#playBtn'), speed = $('#speedBtn'), SPEEDS = [.25, .5, 1, 2];
  play.addEventListener('click', () => { app.play = !app.play; play.textContent = app.play ? 'Pausa' : 'Riprendi'; play.setAttribute('aria-label', app.play ? 'Pausa' : 'Riprendi'); play.classList.toggle('on', !app.play); });
  speed.addEventListener('click', () => { app.speed = SPEEDS[(SPEEDS.indexOf(app.speed) + 1) % SPEEDS.length]; speed.textContent = app.speed + '×'; });
  $('#restartBtn').addEventListener('click', () => app.restart());
  $('#dissolveBtn').addEventListener('click', () => app.dissolve());
  const auto = $('#autoBtn'); auto.classList.toggle('on', app.auto); auto.addEventListener('click', () => { app._setAuto(!app.auto); auto.classList.toggle('on', app.auto); });
  app.on((t) => { if (t === 'auto') { auto.classList.toggle('on', app.auto); auto.setAttribute('aria-pressed', String(app.auto)); } });
  if (app.type.ui.restart) $('#restartBtn').textContent = '↻ ' + app.type.ui.restart;
  for (const b of document.querySelectorAll('[data-view]')) b.addEventListener('click', () => { const v = b.dataset.view; v === 'reset' ? app.stage.resetView() : app.stage.setView(v); $('#closeBtn').classList.remove('on'); });
  $('#closeBtn').addEventListener('click', (e) => { e.currentTarget.classList.toggle('on', app.stage.toggleClose()); });
  $('#zoomIn').addEventListener('click', () => app.stage.zoom(.8)); $('#zoomOut').addEventListener('click', () => app.stage.zoom(1.25));
  $('#grab').addEventListener('click', () => { const order = ['peek', 'half', 'full'], i = order.indexOf(root.dataset.sheet); root.dataset.sheet = order[(i + 1) % 3]; });
  const labels = $('#labels');
  function drawLabels() {
    labels.replaceChildren(); if (!app.ab.on) return;
    const L = app.layout(); for (const v of L) { const name = v.role === 'A' ? (app.ab.source === 'snap' ? 'istantanea' : app.presetById(app.ab.source)?.name) : app.currentName() + (app.dirty ? ' *' : '');
      labels.append(el('div', { class: 'vlabel', style: `right:${app.stage.width - v.x - v.w + 8}px;top:${v.y + (v.role === 'A' || L.length === 1 ? 52 : 52)}px` }, el('b', { text: v.role + ' · ' }), name || '')); }
    if (L.length === 2) labels.append(el('div', { id: 'divider', style: L[0].w === L[1].w && L[0].x === L[1].x ? `left:0;right:0;top:${L[0].h}px;height:2px` : `top:0;bottom:0;left:${L[0].w}px;width:2px` }));
  }
  ui.drawLabels = drawLabels;
  app.on((t, d) => {
    if (t === 'loading') $('#loading').hidden = !d;
    if (t === 'lost') $('#lost').hidden = !d;
    if (t === 'stats') { const s = d; $('#fps').replaceChildren(el('b', { text: s.fps.toFixed(0) + ' fps' }), el('small', { text: s.quality })); $('#fps').style.color = s.fps >= 50 ? 'var(--ok)' : s.fps >= 30 ? 'var(--warn)' : '#ff7a6a'; if (ui.tab === 'info') ui.updateStats(s); if (app.ab.on) drawLabels(); }
    if (t === 'dirty' || t === 'presets') if (app.ab.on) drawLabels();
  });
  // barra di stato: nome della configurazione + «Azzera tutto» sempre a portata di mano
  const stName = $('#stName'), stPaint = () => { stName.replaceChildren(el('b', { text: app.currentName() }), app.dirty ? el('span', { class: 'pill', text: 'modificato' }) : el('span', { class: 'pill ok', text: 'iniziale/salvato' })); };
  app.on((t) => { if (['params', 'dirty', 'presets'].includes(t)) stPaint(); }); stPaint();
  $('#resetAll').addEventListener('click', async () => {
    if (!await confirmBox(`Azzerare tutto? Parametri, scena, luci e vista tornano ai valori iniziali di «${app.presetById('orig').name}». I preset che hai salvato restano.`)) return;
    await app.resetAll(); toast('Tutto azzerato');
  });
  app.on((t) => { if (t === 'reset') $('#closeBtn').classList.remove('on'); });
  ui.toast = toast;
  return ui;
}
