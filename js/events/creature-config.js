// Configurazione delle creature: schema dei parametri + importazione/esportazione JSON versionata.
// Solo dati serializzabili (numeri, booleani, stringhe colore): nessun oggetto Three.js, nessuna funzione, nessuna risorsa runtime.
// Lo usano il laboratorio (labs/fumo) e l'adapter di gioco (creature-tuning.js). Ogni creatura ha un proprio schema.
//
// support: 'game' = lo applica anche il motore del gioco tramite l'adapter; 'lab' = esiste solo nel laboratorio (viene dichiarato come non supportato).
export const CONFIG_FORMAT = 'horror-creature-config';
export const CONFIG_VERSION = 1;

const r = (id, tab, section, label, min, max, step, def, extra = {}) => ({ id, tab, section, label, type: 'range', min, max, step, def, support: 'game', ...extra });
const t = (id, tab, section, label, def, extra = {}) => ({ id, tab, section, label, type: 'toggle', def, support: 'game', ...extra });
const c = (id, tab, section, label, def, extra = {}) => ({ id, tab, section, label, type: 'color', def, support: 'game', ...extra });

// Mostro di fumo del tunnel (createFlowDrain). I valori di default riproducono esattamente il mostro originale del gioco.
export const FLOW_SMOKE_SCHEMA = [
  // ---- FUMO ----
  r('smoke.mass', 'smoke', 'Massa', 'Dimensione massa complessiva', .5, 1.8, .01, 1),
  r('smoke.expansion', 'smoke', 'Massa', 'Larghezza (espansione)', .5, 1.8, .01, 1),
  r('smoke.depth', 'smoke', 'Massa', 'Profondità', .3, 2.5, .01, 1),
  r('smoke.layers', 'smoke', 'Massa', 'Stratificazione', 0, 1, .01, 0, { hint: 'Dispone le volute su piani a profondità diverse con densità diverse.' }),
  r('smoke.puffSize', 'smoke', 'Massa', 'Dimensione delle volute', .4, 2.2, .01, 1),
  r('smoke.count', 'smoke', 'Massa', 'Quantità di particelle', 10, 100, 1, 100, { unit: '%' }),
  r('smoke.density', 'smoke', 'Densità', 'Densità', .2, 2.5, .01, 1),
  r('smoke.opacity', 'smoke', 'Densità', 'Opacità', 0, 1.5, .01, 1, { hint: 'Sotto 1 il fumo diventa più trasparente.' }),
  r('smoke.speed', 'smoke', 'Movimento', 'Velocità di movimento', 0, 3, .01, 1),
  r('smoke.turbulence', 'smoke', 'Movimento', 'Turbolenza', 0, 3, .01, 1),
  r('smoke.turbScale', 'smoke', 'Movimento', 'Scala della turbolenza', .4, 2.5, .01, 1),
  r('smoke.vortex', 'smoke', 'Movimento', 'Intensità dei vortici', 0, 3, .01, 1),
  r('smoke.emission', 'smoke', 'Movimento', 'Velocità di emissione', 0, 2, .01, 1, { hint: 'Frequenza con cui il corpo lascia masse di fumo dietro di sé.' }),
  r('smoke.flowAngle', 'smoke', 'Flusso', 'Direzione del flusso', 0, 360, 1, 0, { unit: '°' }),
  r('smoke.flowForce', 'smoke', 'Flusso', 'Forza del flusso', 0, 1.5, .01, 0),
  r('smoke.dispersion', 'smoke', 'Flusso', 'Dispersione', 0, 1, .01, 0),
  r('smoke.fade', 'smoke', 'Flusso', 'Dissolvenza', 0, 1, .01, 0, { hint: 'Dissolve il corpo come nel gioco (0 = integro, 1 = svanito).' }),
  // ---- ANIMAZIONE ----
  t('anim.float.on', 'anim', 'Fluttuazione lenta', 'Fluttuazione lenta', false),
  r('anim.float.amp', 'anim', 'Fluttuazione lenta', 'Ampiezza', .02, .5, .01, .12, { dep: 'anim.float.on' }),
  r('anim.float.rate', 'anim', 'Fluttuazione lenta', 'Ritmo', .1, 3, .01, .5, { dep: 'anim.float.on' }),
  t('anim.irregular.on', 'anim', 'Movimento irregolare', 'Movimento irregolare', false),
  r('anim.irregular.amp', 'anim', 'Movimento irregolare', 'Intensità', 0, 1.5, .01, .5, { dep: 'anim.irregular.on' }),
  t('anim.pulse.on', 'anim', 'Pulsazione del corpo', 'Pulsazione del corpo', false),
  r('anim.pulse.amp', 'anim', 'Pulsazione del corpo', 'Ampiezza', 0, .3, .005, .08, { dep: 'anim.pulse.on' }),
  r('anim.pulse.rate', 'anim', 'Pulsazione del corpo', 'Frequenza', .2, 4, .01, 1.2, { dep: 'anim.pulse.on', unit: 'Hz' }),
  t('anim.breath.on', 'anim', 'Espansione e contrazione', 'Espansione e contrazione', false),
  r('anim.breath.amp', 'anim', 'Espansione e contrazione', 'Ampiezza', 0, .5, .01, .15, { dep: 'anim.breath.on' }),
  r('anim.breath.rate', 'anim', 'Espansione e contrazione', 'Frequenza', .05, 1, .01, .25, { dep: 'anim.breath.on', unit: 'Hz' }),
  t('anim.twist.on', 'anim', 'Vortici interni', 'Vortici interni', false, { hint: 'Il corpo si torce su se stesso in una spirale.' }),
  r('anim.twist.amp', 'anim', 'Vortici interni', 'Torsione', 0, 1.5, .01, .5, { dep: 'anim.twist.on' }),
  r('anim.twist.rate', 'anim', 'Vortici interni', 'Ritmo', .05, 2, .01, .3, { dep: 'anim.twist.on' }),
  t('anim.aggr.on', 'anim', 'Movimento aggressivo', 'Movimento aggressivo', false),
  r('anim.aggr.amp', 'anim', 'Movimento aggressivo', 'Aggressività', 0, 1, .01, .6, { dep: 'anim.aggr.on' }),
  t('anim.disint.on', 'anim', 'Disgregazione', 'Disgregazione', false),
  r('anim.disint.amount', 'anim', 'Disgregazione', 'Quantità', 0, 1, .01, .6, { dep: 'anim.disint.on' }),
  t('anim.disint.cycle', 'anim', 'Disgregazione', 'Si ricompone da sola', true, { dep: 'anim.disint.on' }),
  r('anim.disint.period', 'anim', 'Disgregazione', 'Durata del ciclo', 2, 30, .5, 10, { dep: 'anim.disint.on', unit: 's' }),
  t('anim.dissolve.on', 'anim', 'Dissoluzione e ricomposizione', 'Dissoluzione e ricomposizione', false),
  r('anim.dissolve.amount', 'anim', 'Dissoluzione e ricomposizione', 'Quanto svanisce', 0, 1, .01, .8, { dep: 'anim.dissolve.on' }),
  r('anim.dissolve.period', 'anim', 'Dissoluzione e ricomposizione', 'Durata del ciclo', 4, 40, .5, 14, { dep: 'anim.dissolve.on', unit: 's' }),
  t('anim.detach.on', 'anim', 'Filamenti che si staccano', 'Filamenti che si staccano e vengono riassorbiti', true),
  r('anim.detach.amount', 'anim', 'Filamenti che si staccano', 'Quantità', 0, 3, .01, 1, { dep: 'anim.detach.on' }),
  r('anim.detach.rate', 'anim', 'Filamenti che si staccano', 'Frequenza', .2, 4, .01, 1, { dep: 'anim.detach.on' }),
  t('anim.parts.on', 'anim', 'Testa, busto, parti basse', 'Movimento indipendente di testa, busto e parti basse', false),
  r('anim.parts.head', 'anim', 'Testa, busto, parti basse', 'Testa', 0, .5, .005, .1, { dep: 'anim.parts.on' }),
  r('anim.parts.torso', 'anim', 'Testa, busto, parti basse', 'Busto', 0, .5, .005, .06, { dep: 'anim.parts.on' }),
  r('anim.parts.legs', 'anim', 'Testa, busto, parti basse', 'Parti basse', 0, .5, .005, .08, { dep: 'anim.parts.on' }),
  r('anim.parts.rate', 'anim', 'Testa, busto, parti basse', 'Ritmo', .1, 3, .01, .6, { dep: 'anim.parts.on' }),
  // ---- ASPETTO ----
  c('look.main', 'look', 'Fumo', 'Colore principale', '#7d8e96'),
  c('look.second', 'look', 'Fumo', 'Colore secondario', '#6a7f9a'),
  r('look.secondMix', 'look', 'Fumo', 'Quantità colore secondario', 0, 1, .01, 0),
  c('look.dense', 'look', 'Fumo', 'Colore delle zone dense', '#404449'),
  r('look.light', 'look', 'Fumo', 'Intensità luminosa', .3, 2.5, .01, 1),
  r('look.contrast', 'look', 'Fumo', 'Contrasto', .5, 2, .01, 1),
  t('look.eyes.on', 'look', 'Occhi', 'Occhi', true),
  c('look.eyes.color', 'look', 'Occhi', 'Colore degli occhi', '#ed5614', { dep: 'look.eyes.on' }),
  r('look.eyes.size', 'look', 'Occhi', 'Dimensione', .5, 1.8, .01, 1, { dep: 'look.eyes.on' }),
  r('look.eyes.intensity', 'look', 'Occhi', 'Intensità luminosa', 0, 2.5, .01, 1, { dep: 'look.eyes.on' }),
  r('look.eyes.rate', 'look', 'Occhi', 'Frequenza delle pulsazioni', 0, 4, .01, 1, { dep: 'look.eyes.on' }),
  t('look.eyes.always', 'look', 'Occhi', 'Sempre aperti', false, { dep: 'look.eyes.on', hint: 'Disattiva le sparizioni casuali degli occhi.' }),
  t('look.rage.manual', 'look', 'Occhi', 'Rabbia manuale', false, { dep: 'look.eyes.on', hint: 'Senza: le crepe crescono quando la camera si avvicina (regola del gioco).' }),
  r('look.rage.value', 'look', 'Occhi', 'Rabbia', 0, 1, .01, .6, { dep: 'look.rage.manual' }),
  // ---- EFFETTI ----
  t('fx.veins.on', 'fx', 'Venature incandescenti', 'Venature incandescenti', true),
  c('fx.veins.color', 'fx', 'Venature incandescenti', 'Colore', '#ed5614', { dep: 'fx.veins.on' }),
  r('fx.veins.intensity', 'fx', 'Venature incandescenti', 'Intensità', 0, 2.5, .01, 1, { dep: 'fx.veins.on' }),
  r('fx.veins.thickness', 'fx', 'Venature incandescenti', 'Spessore', .4, 2.5, .01, 1, { dep: 'fx.veins.on' }),
  r('fx.veins.sectors', 'fx', 'Venature incandescenti', 'Settori accesi', 0, 2, .01, 1, { dep: 'fx.veins.on' }),
  r('fx.veins.pulse', 'fx', 'Venature incandescenti', 'Velocità degli impulsi', 0, 3, .01, 1, { dep: 'fx.veins.on' }),
  r('fx.veins.glow', 'fx', 'Venature incandescenti', 'Luminosità del colore', 0, 3, .01, 1, { dep: 'fx.veins.on', hint: 'Quanto brilla il filo (l’intensità sopra decide anche quanto si vede).' }),
  r('fx.veins.depth', 'fx', 'Venature incandescenti', 'Profondità nel fumo', .3, 3, .01, 1, { dep: 'fx.veins.on', hint: 'Quanto in profondità, dentro la massa, i capillari restano visibili.' }),
  r('fx.veins.scale', 'fx', 'Capillari: forma', 'Scala della rete (grana)', 0.6, 2, 0.01, 1, { dep: 'fx.veins.on', hint: 'Sotto 1 la rete è più fitta e minuta, sopra 1 più larga.' }),
  r('fx.veins.taper', 'fx', 'Capillari: forma', 'Assottigliamento dei rami', 0, 2, 0.01, 1, { dep: 'fx.veins.on', hint: '0 = spessore uniforme, 1 = i rami fini si assottigliano come nel gioco.' }),
  r('fx.veins.soft', 'fx', 'Capillari: forma', 'Morbidezza dei bordi', 0.3, 4, 0.01, 1, { dep: 'fx.veins.on' }),
  r('fx.veins.cutLow', 'fx', 'Capillari: forma', 'Escludi la parte bassa (m)', 0, 1.5, 0.01, 0, { dep: 'fx.veins.on' }),
  r('fx.veins.cutHigh', 'fx', 'Capillari: forma', 'Escludi la parte alta (m)', 0, 1.5, 0.01, 0, { dep: 'fx.veins.on' }),
  c('fx.veins.color2', 'fx', 'Capillari: colore e battito', 'Colore secondario (brace che si spegne)', '#d11a0c', { dep: 'fx.veins.on' }),
  r('fx.veins.color2mix', 'fx', 'Capillari: colore e battito', 'Quanto usare il secondario', 0, 1, 0.01, 0, { dep: 'fx.veins.on' }),
  r('fx.veins.variety', 'fx', 'Capillari: colore e battito', 'Varietà di colore tra le vene', 0, 2, 0.01, 0, { dep: 'fx.veins.on' }),
  r('fx.veins.pulseDepth', 'fx', 'Capillari: colore e battito', 'Profondità del battito', 0, 1, 0.01, 0.7, { dep: 'fx.veins.on', hint: '0 = filo sempre acceso uguale, 1 = si vede solo l’impulso che passa.' }),
  r('fx.veins.tail', 'fx', 'Capillari: colore e battito', 'Coda dell’impulso', 0.3, 3, 0.01, 1, { dep: 'fx.veins.on' }),
  r('fx.veins.wave', 'fx', 'Capillari: colore e battito', 'Lunghezza d’onda dell’impulso', 0.3, 3, 0.01, 1, { dep: 'fx.veins.on' }),
  r('fx.veins.flicker', 'fx', 'Capillari: colore e battito', 'Irregolarità del battito', 0, 2, 0.01, 1, { dep: 'fx.veins.on' }),
  t('fx.cracks.on', 'fx', 'Fratture del volto', 'Fratture del volto', true),
  r('fx.cracks.intensity', 'fx', 'Fratture del volto', 'Intensità', 0, 2, .01, 1, { dep: 'fx.cracks.on' }),
  c('fx.cracks.color', 'fx', 'Fratture del volto', 'Colore delle crepe', '#ed5614', { dep: 'fx.cracks.on' }),
  r('fx.cracks.mix', 'fx', 'Fratture del volto', 'Quanto sostituire il colore', 0, 1, .01, 0, { dep: 'fx.cracks.on', hint: '0 = le crepe seguono il colore delle venature (come nel gioco), 1 = usano questo colore.' }),
  t('fx.embers.on', 'fx', 'Microbraci', 'Microbraci', false, { support: 'lab', hint: 'Piccole braci che nascono nel corpo, salgono piano e si spengono. Solo laboratorio: il gioco non le ha ancora.' }),
  c('fx.embers.color', 'fx', 'Microbraci', 'Colore', '#ff6a1a', { support: 'lab', dep: 'fx.embers.on' }),
  r('fx.embers.count', 'fx', 'Microbraci', 'Quantità', 10, 400, 1, 80, { support: 'lab', dep: 'fx.embers.on' }),
  r('fx.embers.size', 'fx', 'Microbraci', 'Dimensione', .3, 3, .01, 1, { support: 'lab', dep: 'fx.embers.on' }),
  r('fx.embers.speed', 'fx', 'Microbraci', 'Velocità', .1, 3, .01, 1, { support: 'lab', dep: 'fx.embers.on' }),
  r('fx.embers.spread', 'fx', 'Microbraci', 'Dispersione', .2, 2, .01, 1, { support: 'lab', dep: 'fx.embers.on' }),
  t('fx.streaks.on', 'fx', 'Filamenti sul pavimento', 'Filamenti sul pavimento', true),
  r('fx.streaks.amount', 'fx', 'Filamenti sul pavimento', 'Quantità', 0, 2, .01, 1, { dep: 'fx.streaks.on' }),
  r('fx.streaks.length', 'fx', 'Filamenti sul pavimento', 'Lunghezza', .3, 2.5, .01, 1, { dep: 'fx.streaks.on' }),
  t('fx.trails.on', 'fx', 'Scie di fumo', 'Scie di fumo', true, { hint: 'Masse di fumo che il corpo lascia dietro quando si sposta.' }),
  r('fx.trails.amount', 'fx', 'Scie di fumo', 'Intensità', 0, 2, .01, 1, { dep: 'fx.trails.on' }),
  r('fx.trails.life', 'fx', 'Scie di fumo', 'Durata', .2, 1, .01, 1, { dep: 'fx.trails.on' }),
  t('fx.cavities.on', 'fx', 'Cavità e zone semitrasparenti', 'Cavità e zone semitrasparenti', false),
  r('fx.cavities.amount', 'fx', 'Cavità e zone semitrasparenti', 'Quantità', 0, 1, .01, .5, { dep: 'fx.cavities.on' }),
  t('fx.haze.on', 'fx', 'Distorsione dell’aria', 'Distorsione dell’aria', false, { support: 'lab', hint: 'Calore che deforma lo sfondo attorno al corpo. Solo laboratorio, costa FPS.' }),
  r('fx.haze.strength', 'fx', 'Distorsione dell’aria', 'Forza', 0, 1, .01, .5, { support: 'lab', dep: 'fx.haze.on' }),
  r('fx.haze.radius', 'fx', 'Distorsione dell’aria', 'Raggio', .3, 2, .01, 1, { support: 'lab', dep: 'fx.haze.on' }),
  t('fx.volumetric.on', 'fx', 'Luce volumetrica finta', 'Luce volumetrica finta', false, { hint: 'Il fumo prende luce dalle luci dell’ambiente (senza, il fumo ignora le luci).' }),
  r('fx.volumetric.intensity', 'fx', 'Luce volumetrica finta', 'Intensità', 0, 2, .01, .8, { dep: 'fx.volumetric.on' }),
];

// Folla della sala (createHallPortal): le creature di fumo che attraversano il portale. Default = valori del gioco (la configurazione iniziale non cambia nulla).
// Gli aspetti individuali (larghezza, densità, ritmo…) vengono riscalati senza rigenerare la folla; 'seed' va invece passato alla creazione (hallCrowdCreateOptions).
export const HALL_CROWD_SCHEMA = [
  // ---- FUMO ----
  r('smoke.density', 'smoke', 'Densità e corpo', 'Densità', .2, 2.5, .01, 1),
  r('smoke.opacity', 'smoke', 'Densità e corpo', 'Opacità', 0, 1.6, .01, 1, { hint: 'Sotto 1 le figure diventano più trasparenti.' }),
  r('smoke.puffSize', 'smoke', 'Densità e corpo', 'Dimensione delle volute', .4, 2.2, .01, 1),
  r('smoke.count', 'smoke', 'Densità e corpo', 'Quantità di particelle', 10, 100, 1, 100, { unit: '%' }),
  r('smoke.width', 'smoke', 'Sagoma', 'Larghezza delle figure', .6, 1.7, .01, 1),
  r('smoke.height', 'smoke', 'Sagoma', 'Altezza delle figure', .6, 1.5, .01, 1),
  r('smoke.variety', 'smoke', 'Sagoma', 'Varietà tra una figura e l’altra', 0, 2.5, .01, 1, { hint: '0 = tutte uguali, 1 = come nel gioco, oltre = più diverse tra loro (larghezza, altezza, densità, ritmo, oscillazione).' }),
  r('smoke.turbulence', 'smoke', 'Movimento del fumo', 'Turbolenza', 0, 3, .01, 1),
  r('smoke.turbSpeed', 'smoke', 'Movimento del fumo', 'Velocità della turbolenza', 0, 3, .01, 1),
  r('smoke.inner', 'smoke', 'Movimento del fumo', 'Moto interno (volute che si staccano)', 0, 3, .01, 1),
  // ---- MOVIMENTO ----
  r('anim.rate', 'anim', 'Ritmo', 'Ritmo proprio di ogni figura', .2, 3, .01, 1),
  r('anim.sway', 'anim', 'Oscillazione', 'Oscillazione del corpo', 0, 4, .01, 1),
  r('anim.swayRate', 'anim', 'Oscillazione', 'Frequenza dell’oscillazione', .2, 3, .01, 1),
  r('anim.rage', 'anim', 'Occhi e rabbia', 'Rabbia minima (occhi più accesi)', 0, 1, .01, 0, { hint: 'Di norma gli occhi si accendono avvicinandosi: qui li accendi sempre.' }),
  // ---- ASPETTO ----
  r('look.light', 'look', 'Luce del fumo', 'Luminosità del fumo', .2, 4, .01, 1),
  c('look.smoke.color', 'look', 'Colore del fumo', 'Colore del fumo', '#596070'),
  r('look.smoke.mix', 'look', 'Colore del fumo', 'Quanto sostituire il colore di ogni figura', 0, 1, .01, 0, { hint: '0 = ogni figura mantiene la sua tavolozza (abisso, notte, viola…); 1 = tutta la folla dello stesso colore.' }),
  r('look.veins.intensity', 'look', 'Venature', 'Intensità delle venature', 0, 3, .01, 1),
  c('look.veins.color', 'look', 'Venature', 'Colore delle venature', '#e05a3c'),
  r('look.veins.mix', 'look', 'Venature', 'Quanto sostituire il colore', 0, 1, .01, 0),
  r('look.veins.thickness', 'look', 'Capillari', 'Spessore', .4, 2.5, .01, 1),
  r('look.veins.sectors', 'look', 'Capillari', 'Quanti se ne accendono', 0, 2, .01, 1, { hint: 'Di norma ne è acceso solo qualche settore alla volta.' }),
  r('look.veins.pulse', 'look', 'Capillari', 'Velocità degli impulsi', 0, 3, .01, 1),
  r('look.veins.glow', 'look', 'Capillari', 'Luminosità del colore', 0, 3, .01, 1),
  r('look.veins.depth', 'look', 'Capillari', 'Profondità nel fumo', .3, 3, .01, 1),
  r('look.veins.reach', 'look', 'Capillari', 'Distanza da cui si vedono', .4, 3, .01, 1, { hint: 'Di norma spariscono oltre 14–24 m dalla camera.' }),
  r('look.veins.scale', 'look', 'Capillari: forma', 'Scala della rete (grana)', 0.6, 2, 0.01, 1, { hint: 'Sotto 1 la rete è più fitta e minuta, sopra 1 più larga.' }),
  r('look.veins.taper', 'look', 'Capillari: forma', 'Assottigliamento dei rami', 0, 2, 0.01, 1, { hint: '0 = spessore uniforme, 1 = i rami fini si assottigliano come nel gioco.' }),
  r('look.veins.soft', 'look', 'Capillari: forma', 'Morbidezza dei bordi', 0.3, 4, 0.01, 1),
  r('look.veins.cutLow', 'look', 'Capillari: forma', 'Escludi la parte bassa (m)', 0, 1.5, 0.01, 0),
  r('look.veins.cutHigh', 'look', 'Capillari: forma', 'Escludi la parte alta (m)', 0, 1.5, 0.01, 0),
  c('look.veins.color2', 'look', 'Capillari: colore e battito', 'Colore secondario (brace che si spegne)', '#d11a0c'),
  r('look.veins.color2mix', 'look', 'Capillari: colore e battito', 'Quanto usare il secondario', 0, 1, 0.01, 0),
  r('look.veins.variety', 'look', 'Capillari: colore e battito', 'Varietà di colore tra le vene', 0, 2, 0.01, 0),
  r('look.veins.pulseDepth', 'look', 'Capillari: colore e battito', 'Profondità del battito', 0, 1, 0.01, 0.7, { hint: '0 = filo sempre acceso uguale, 1 = si vede solo l’impulso che passa.' }),
  r('look.veins.tail', 'look', 'Capillari: colore e battito', 'Coda dell’impulso', 0.3, 3, 0.01, 1),
  r('look.veins.wave', 'look', 'Capillari: colore e battito', 'Lunghezza d’onda dell’impulso', 0.3, 3, 0.01, 1),
  r('look.veins.flicker', 'look', 'Capillari: colore e battito', 'Irregolarità del battito', 0, 2, 0.01, 1),
  r('look.eyes.intensity', 'look', 'Occhi', 'Intensità degli occhi', 0, 2.5, .01, 1),
  r('look.eyes.size', 'look', 'Occhi', 'Dimensione degli occhi', .5, 2.2, .01, 1),
  c('look.eyes.color', 'look', 'Occhi', 'Colore degli occhi', '#ff3a2a'),
  r('look.eyes.mix', 'look', 'Occhi', 'Quanto sostituire il colore', 0, 1, .01, 0),
  c('look.cracks.color', 'look', 'Occhi', 'Colore delle crepe degli occhi', '#ff3a2a'),
  r('look.cracks.mix', 'look', 'Occhi', 'Quanto sostituire il colore delle crepe', 0, 1, .01, 0, { hint: '0 = le crepe hanno il colore degli occhi (come nel gioco).' }),
  r('look.seed', 'look', 'Folla', 'Sorteggio degli aspetti (seme)', 1, 9999, 1, 5821, { rebuild: true, hint: 'Rigenera la folla (tavolozze e proporzioni diverse): la scena riparte.' }),
  // ---- EFFETTI ----
  t('fx.horns.on', 'fx', 'Corna', 'Corna', true),
  t('fx.horns.only', 'fx', 'Corna', 'Solo corna (verifica della forma)', false, { dep: 'fx.horns.on' }),
  t('fx.eyes.on', 'fx', 'Occhi e fratture', 'Occhi e fratture', true),
  t('fx.face.on', 'fx', 'Volto illustrato', 'Volto illustrato di fumo', true, { hint: 'Il volto disegnato sulla testa dei mostri grandi.' }),
];

// Tornado di fumo con i mostri dentro (createSmokeVortex: cappella impossibile). Gli ultimi controlli (capillari, occhi, crepe) sono gli stessi della folla della sala:
// il vortice usa lo stesso fumo, gli stessi occhi e le stesse venature. I valori di default riproducono esattamente il tornado del gioco.
const hall = (ids) => HALL_CROWD_SCHEMA.filter((p) => ids.includes(p.id) || (ids.includes('look.veins.*') && p.id.startsWith('look.veins.') && p.id !== 'look.veins.reach'));
export const SMOKE_VORTEX_SCHEMA = [
  // ---- FUMO ----
  ...hall(['smoke.density', 'smoke.opacity', 'smoke.puffSize', 'smoke.count']),
  r('vortex.radius', 'smoke', 'Forma del vortice', 'Larghezza', .5, 1.8, .01, 1),
  r('vortex.height', 'smoke', 'Forma del vortice', 'Altezza', .5, 1.6, .01, 1),
  r('vortex.twist', 'smoke', 'Forma del vortice', 'Avvitamento della colonna', 0, 2.5, .01, 1),
  r('vortex.lean', 'smoke', 'Forma del vortice', 'Inclinazione quando si sposta', 0, 3, .01, 1),
  ...hall(['smoke.turbulence']),
  r('monsters.scale', 'smoke', 'Figure dentro il vortice', 'Dimensione delle figure', .6, 1.7, .01, 1),
  // ---- MOVIMENTO ----
  r('anim.spin', 'anim', 'Rotazione', 'Velocità di rotazione', .3, 5, .01, 3, { hint: 'Nel gioco (cappella) è 3.' }),
  r('anim.rise', 'anim', 'Rotazione', 'Velocità del fumo che sale', 0, 3, .01, 1),
  // ---- ASPETTO ----
  ...hall(['look.light']),
  c('look.smoke.color', 'look', 'Colore del fumo', 'Colore del fumo', '#595b63'),
  r('look.smoke.mix', 'look', 'Colore del fumo', 'Quanto sostituire il colore della tavolozza', 0, 1, .01, 0, { hint: '0 = tavolozza «abisso» del gioco; 1 = tutto il fumo del colore scelto.' }),
  ...hall(['look.veins.intensity', 'look.veins.color', 'look.veins.mix', 'look.veins.*']),
  ...hall(['look.eyes.intensity', 'look.eyes.size', 'look.eyes.color', 'look.eyes.mix', 'look.cracks.color', 'look.cracks.mix']),
  // ---- EFFETTI ----
  ...hall(['fx.eyes.on']),
  r('fx.eyes.free', 'fx', 'Occhi e fratture', 'Occhi liberi nel vortice (quantità)', 0, 100, 1, 100, { unit: '%', dep: 'fx.eyes.on', hint: 'Gli occhi che compaiono e svaniscono lungo il vortice; quelli delle figure restano.' }),
];

export const CREATURE_SCHEMAS = { 'flow-smoke': FLOW_SMOKE_SCHEMA, 'hall-crowd': HALL_CROWD_SCHEMA, 'smoke-vortex': SMOKE_VORTEX_SCHEMA };

export const defaultsOf = (schema) => Object.fromEntries(schema.map((p) => [p.id, p.def]));
export const paramById = (schema) => new Map(schema.map((p) => [p.id, p]));

// Ripulisce una configurazione qualsiasi: valori fuori scala riportati nei limiti, tipi sbagliati ignorati, parametri sconosciuti elencati.
export function normalizeParams(schema, raw) {
  const out = defaultsOf(schema), by = paramById(schema), warnings = [], unknown = [];
  for (const [id, v] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
    const p = by.get(id);
    if (!p) { unknown.push(id); continue; }
    if (p.type === 'range') {
      const n = typeof v === 'number' ? v : Number.NaN;
      if (!Number.isFinite(n)) { warnings.push(`${id}: valore non numerico, uso il predefinito`); continue; }
      const q = Math.min(p.max, Math.max(p.min, n));
      if (q !== n) warnings.push(`${id}: ${n} fuori scala, portato a ${q}`);
      out[id] = Math.round(q * 1e4) / 1e4;
    } else if (p.type === 'toggle') {
      if (typeof v !== 'boolean') { warnings.push(`${id}: atteso true/false`); continue; }
      out[id] = v;
    } else if (p.type === 'color') {
      if (typeof v !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(v)) { warnings.push(`${id}: colore non valido`); continue; }
      out[id] = v.toLowerCase();
    }
  }
  return { params: out, warnings, unknown };
}

export function supportSummary(schema) {
  const game = schema.filter((p) => p.support === 'game').map((p) => p.id), lab = schema.filter((p) => p.support !== 'game').map((p) => p.id);
  return { game, lab };
}

// Documento esportabile: JSON puro, versionato. 'support' dichiara quali parametri il motore di gioco non applica ancora.
export function serializeConfig(creature, schema, params, name = '') {
  const clean = normalizeParams(schema, params).params;
  return { format: CONFIG_FORMAT, version: CONFIG_VERSION, creature, name: String(name || ''), params: clean, support: { labOnly: supportSummary(schema).lab } };
}

// Legge un documento (stringa o oggetto). Restituisce { ok, creature, name, params, warnings, unknown } oppure { ok:false, error }.
export function parseConfig(input, schemas = CREATURE_SCHEMAS) {
  let doc = input;
  if (typeof input === 'string') { try { doc = JSON.parse(input); } catch (e) { return { ok: false, error: 'JSON non valido: ' + e.message }; } }
  if (!doc || typeof doc !== 'object') return { ok: false, error: 'Il documento non è un oggetto.' };
  if (doc.format !== CONFIG_FORMAT) return { ok: false, error: 'Non è una configurazione di creatura (format mancante o diverso).' };
  if (!Number.isInteger(doc.version) || doc.version < 1) return { ok: false, error: 'Versione mancante.' };
  if (doc.version > CONFIG_VERSION) return { ok: false, error: `Versione ${doc.version} più recente di quella supportata (${CONFIG_VERSION}).` };
  const schema = schemas[doc.creature];
  if (!schema) return { ok: false, error: `Creatura sconosciuta: ${doc.creature}` };
  const n = normalizeParams(schema, doc.params);
  return { ok: true, creature: doc.creature, name: typeof doc.name === 'string' ? doc.name : '', params: n.params, warnings: n.warnings, unknown: n.unknown };
}
