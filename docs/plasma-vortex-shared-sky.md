# Vortice di plasma e cielo condiviso — 5 dicembre 2026

## Sfera finale

Il nucleo e il proiettile del finale alternativo riprendono l'idea di correnti
azzurre avvolte in una sfera: filamenti controrotanti, nucleo compatto e alone
freddo. La superficie usa la geometria già esistente e un campo analitico;
il precedente rumore volumetrico a due ottave è stato rimosso dallo shader.
Le scintille esistenti sono più piccole e raccolte vicino al nucleo.

Carica, traiettoria, impatto, dissoluzione di Agnese, audio e passaggio all'epilogo
mantengono la stessa sequenza. Nessuna luce o texture aggiunta. Restano 26 punti
attorno al nucleo, 22 nella scia, 48 nell'impatto e 70 nel fumo. I due vettori
temporanei della posa e della luce vengono riusati durante l'animazione.

Con movimento ridotto, le correnti e le scintille del nucleo restano ferme;
carica e lancio continuano a funzionare. Fine e interruzione ripristinano la luce
esistente e rimuovono i controlli dell'effetto.

## Cielo dell'esterno iniziale

L'esterno usa il panorama 2048×1024 già presente in
`assets/tex/space-baked/00.rgba.gz`, lo stesso del passaggio aperto con il codice.
`js/world/shared-space-sky.js` condivide il render target, il buffer decodificato,
la promessa di caricamento e l'oggetto texture GPU. I materiali hanno uniformi
separate: sfarfallio e pulsazione dell'esterno non modificano la scena del portale.

Il panorama è preparato prima di lasciare il menu. La richiesta e l'upload di
questa mappa vengono anticipati all'ingresso iniziale; non viene creata una
seconda copia da 8 MiB del panorama. Il vecchio fondale fotografico della galassia
non viene più caricato dal paesaggio. I file degli asset restano identici.

Il cielo conserva i pianeti e le nubi in 2,5D, più il campo di stelle fine già
presente. Segue la posizione della camera con orientamento fisso nel mondo;
la Via Lattea è orientata sopra l'uscita. Profondità e muratura continuano a
nascondere il cielo dall'interno. Se la decodifica nativa non è disponibile,
restano le stelle e le tavole già esistenti; il portale conserva il suo fallback
procedurale originale. Il terreno, la lava, il falò e il percorso non cambiano.

## Budget e prove

- Paesaggio completo: 8 draw residenti e 8.621 triangoli, prima 9 e 8.623.
  Il panorama sostituisce la vecchia galassia e la luna laterale; mantiene i
  quattro pianeti del batch esistente.
- Dieci pose esterne confrontate: nessuna draw call in più. In nove pose il
  fondale sferico sempre visibile aggiunge 526 triangoli renderizzati rispetto
  alla vecchia tavola con la luna fuori campo; nell'altra ne rimuove due.
- Diciotto pose del finale confrontate: draw call e triangoli identici.
- Nessuna modifica alla qualità dinamica, nessun nuovo download al passaggio
  dall'arco all'esterno, nessun nuovo render pass o controllo GPU sincrono.
- Conteggi ottenuti in Chromium software, **non FPS misurati su Android**.
  Su telefono reale restano da verificare stabilità dei frame, temperatura e
  resa del nuovo nucleo sul display.

Verifiche:

```sh
node --experimental-vm-modules tools/check_plasma_vortex.cjs
node --experimental-vm-modules tools/check_cosmic_landscape.cjs
node tools/check_baked_textures.cjs
COSMIC_BASE_URL=http://127.0.0.1:8379/ node tools/check_cosmic_browser.cjs
HPM_BASE_URL=http://127.0.0.1:8379/ node tools/check_horror_perf_offline.cjs
```

Le riprese del Visual Director sono in
`tools/visual-qa/output/vortex-sky-before-{planet,blade}` e
`vortex-sky-final-{planet,blade}`: 10 e 18 pose comparabili. I media sono ignorati
da Git ed esclusi dal deploy e dalla PWA. La sequenza cosmica è ricontrollata
separatamente in `vortex-sky-check-space`.

Sono verificati ciclo di vita, movimento ridotto, geometrie, budget particelle,
luce ripristinata, texture condivisa, pulsazione limitata al cielo, occlusione con
controllo negativo, controlli touch e ritorno al tunnel. Preparazione delle scene,
checkpoint, accessi diretti e personalizzazioni hanno controlli dedicati esistenti.

La cache shell è `988a6189da`; gli asset rimangono `e4f560bcca` (227 file).
