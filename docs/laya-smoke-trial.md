# Fumo: banco di prova Laya — 5 dicembre 2026

**Nota storica:** dopo l'approvazione dell'utente, l'effetto è stato esteso a
tutte le versioni senza modificarne shader o animazione. Vedi
[distribuzione generale](smoke-flow-rollout.md). Quanto segue documenta il
banco di prova iniziale, nel quale l'attivazione era riservata a Laya.

Attivo esclusivamente con il profilo `?per=laya`, anche dal menu delle versioni
personalizzate. `PKEY` normalizza il nome; le altre personalizzazioni non
importano né applicano il modulo sperimentale. Il controller originale,
`drain-presence.js`, resta byte-identico a `a556a100`.

## Modifiche

- Correnti interne con fasi e velocità diverse per ogni elemento, piccoli
  vortici e rotazioni indipendenti. La pulsazione uniforme della nube lascia
  spazio a variazioni locali di densità.
- Occhi ancorati alla stessa posizione nel mondo mentre il fumo scorre.
  Colore, scala e luminosità massima restano quelli esistenti. Compaiono solo
  dopo che il fumo è completamente salito.
- Dissoluzione con erosione irregolare dei contorni, filamenti che si
  allargano e salgono e lieve differenza nello spegnimento dei due occhi.
  Nessun rientro nel pavimento.

Non cambiano stato narrativo, suono, grata, movimento, tempi di formazione o
distanza di sicurezza. La durata resta gestita dal controller originale.
In movimento ridotto le nuove correnti e rotazioni restano ferme; formazione
e dissoluzione continuano con le transizioni previste.

## Budget e isolamento

Stessi 128 elementi instanziati, stessi buffer geometrici e stesse due texture
generate già presenti. Nessun modello, file multimediale, luce, render pass,
raycast o allocazione per frame aggiunto. La variante usa più aritmetica nel
vertex shader e due maschere leggere nel materiale degli occhi; viene compilata
nella preparazione esistente prima dell'ingresso in gioco.

Misurati in browser: due draw call e 258 triangoli per nube e occhi, invariati;
la grata rimane un terzo draw statico. Questi sono conteggi di rendering su
Chromium software, non misure di FPS su Android.

## Verifiche

- `check_laya_smoke.cjs`: controller reale, buffer/texture invariati, occhi
  fermi, tempi identici a 5/30/60/120 passi al secondo, movimento ridotto,
  ritorno indietro e disattivazione; selezione su 13 URL/profili.
- `check_drain_timing.cjs`: regressioni del controller originale, grata,
  formazione, avvicinamento continuo e sparizione distante.
- `check_laya_smoke_browser.cjs`: WebGL reale a 360 px, Laya alta, Yana alta e
  Laya bassa con movimento ridotto. Una richiesta del modulo solo per Laya,
  zero per Yana; pausa e ripresa, dissoluzione e budget grafico verificati.
- `check_drain_walk_browser.cjs` con `DRAIN_WALK_PROFILE=laya`: touch reale e
  camminata senza soste, occhi leggibili prima della dissoluzione, nessun blocco
  del movimento e presenza già sparita a circa sette metri.
- Foto/personalizzazioni, accessi alle stanze e otto test del Visual Director.
- PWA reale con `HPM_OFFLINE_PROFILE=laya`: modulo della variante nella cache
  e selezionato anche dopo un riavvio offline, più checkpoint della torre.

Riprese prima/dopo: `tools/visual-qa/output/laya-smoke-{before,after}`;
14 pose confrontabili, sequenze campionate e video silenziosi. Ispezionati
contact sheet e fotogrammi originali della formazione e della dissoluzione.
I media restano fuori da Git, deploy e PWA.

```sh
node --experimental-vm-modules tools/check_laya_smoke.cjs
node tools/check_laya_smoke_browser.cjs
node tools/visual-qa/run.cjs --mode cinematic --only smoke --profile laya
DRAIN_WALK_PROFILE=laya DRAIN_WALK_BASE_URL=http://127.0.0.1:8382/ node tools/check_drain_walk_browser.cjs
HPM_OFFLINE_PROFILE=laya HPM_BASE_URL=http://127.0.0.1:8382/ node tools/check_horror_perf_offline.cjs
```

Cache shell `e062893d36`, asset `078c735ff1` invariati. La cache shell comune
include il modulo per consentirne l'uso offline; il caricamento nel gioco e
l'effetto sperimentale restano riservati a Laya. Nessuna promozione alle altre
versioni è automatica. Restano da valutare resa e frame time su Android fisico.
