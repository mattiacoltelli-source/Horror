# Suor Agnese — revisione del personaggio, 5 dicembre 2026

Base: `0aa1b4f532ee90ae04222088594e52058377f4b1`.
Asset finale SHA256: `53210bcee2934e45394809bcbac109a85c61499de9c1b527e15650ce00d432b8`.

## Difetti osservati e revisioni

Horror Visual Director ha ripreso il modello nelle luci e con la proiezione
reali della torre, oltre alle sequenze esistenti di combattimento, jumpscare e
finale del plasma. I primi piani di anatomia usano pose di ispezione dichiarate;
non sono presentati come una partita senza interruzioni.

| Evidenza | Osservazione | Intervento |
| --- | --- | --- |
| `agnese-before/agnese-face`, `agnese-profile` | Mascherina rigida sporgente, viso nascosto, collo troppo lungo | Rimossa la mascherina, collo accorciato, identità della cornetta conservata |
| `agnese-revision-1/agnese-face`, `agnese-profile` | La mascella sottostante conservava una forma a scudo; naso e bocca poco leggibili | Rimodellati volto, guance, naso e labbra chiuse; normali saldate e leggere asimmetrie |
| `agnese-revision-2/agnese-face`, `agnese-profile` | Punta del naso angolare e piccoli segni neri su guance/mento | Ultima rifinitura del profilo e correzione di 291 vertici nei piccoli chart UV che campionavano i margini neri dell'atlante |
| `agnese-release/agnese-gaze-*` | Sequenza ravvicinata dello sguardo e della palpebra | Iris prima della testa, poi inclinazione e busto; chiusura del globo sotto la palpebra per evitare il bianco visibile durante il battito |
| `agnese-feet-before`, `agnese-feet-corrected` / `agnese-feet-walk-*` | Confronto temporale dei piedi in avvicinamento | Appoggi guidati dalla distanza effettiva, evitando la vecchia traslazione con sola Idle |

Le immagini e i video sono sotto `tools/visual-qa/output/`, ignorati da Git,
deploy e cache. Le riprese di revisione rimangono distinte dall'asset finale.
L'analisi temporale usa sequenze di fotogrammi campionati e le pose effettive
del rig; le registrazioni Playwright sono prive di audio.

La ripresa intermedia `agnese-feet-final` ha mostrato scarpe separate dalla
caviglia: il primo controller muoveva il piede senza orientare la tibia rigida.
Il difetto è stato corretto prima della pubblicazione con un piccolo solver
per il segmento della gamba, mantenendo il perno originale della caviglia.
Un nuovo test controlla proprio questo vincolo; la sola misura dello slittamento
longitudinale non aveva rilevato il problema. Quella ripresa resta una revisione
scartata, non il risultato finale.

## Direzione e implementazione

Volto umano, labbra spente, orbite sobrie, cornetta storica, abito scuro e sangue
soltanto nei tessuti già dipinti. Nessuna emissione negli occhi. Piccole pieghe
statiche irregolari danno peso all'abito; respiro, mani e postura aggiungono
movimenti minimi alle ossa esistenti. Nessuna simulazione del tessuto.

La firma dello sguardo avviene una volta all'inizio dell'incontro: gli occhi
reagiscono prima della testa, il busto segue con ritardo. I teletrasporti non
ripetono l'inclinazione. L'aggressione conserva velocità, distanze e tempistiche
esistenti. Sono invariati trama, testi, scelte, armi, finali, ambienti e luci.

Il livello centralizzato `js/world/agnese-presence.js` carica e decodifica il GLB
una volta. Le tre istanze condividono geometria, mappe e materiale ordinario;
gli scheletri restano indipendenti e il materiale del plasma conserva il suo
shader di dissoluzione. Le ossa aggiuntive animano occhi, palpebre e dita. Il
nome delle ossa è normalizzato anche dopo la sanitizzazione di GLTFLoader.

Il controller usa il tempo di gioco, vettori riutilizzati e nessun raycast.
Gli attori nascosti non aggiornano il mixer. Movimento ridotto elimina i nuovi
battiti, il respiro, i movimenti delle dita e l'inclinazione decorativa.
Un singolo fruscio sintetico opzionale è riservato al gesto di Agnese: niente
file audio, loop o riproduzione durante scene sonoramente protette.

Corrette cancellazioni durante il caricamento, reset del jumpscare, lampi dopo
il taglio e interazioni durante la pausa. Le due attese della torre mantengono
1,1 e 1,6 secondi, ora sul tempo di gioco, e si cancellano uscendo dalla stanza.
Anche scheletro del jumpscare e variante del plasma vengono preparati nascosti.

## Budget

| Metrica del personaggio | Prima | Dopo |
| --- | ---: | ---: |
| Triangoli | 31.998 | 31.076 |
| Vertici | 22.759 | 22.759 |
| Materiali/draw del modello | 1 | 1 |
| Ossa | 12 | 24 |
| Immagini | 3 | 3, byte identici |
| GLB | 3.055.556 B | 3.153.324 B (+3,2%) |

Il colore RGBA8 aggiunge 91.036 byte di attributi. La condivisione evita copie
indipendenti delle mappe e della geometria tra le apparizioni. Il controllo
browser verifica una sola richiesta GLB e nessun nuovo programma shader al
primo rendering del plasma dopo la preparazione. Non è stato aggiunto un LOD:
il modello resta una draw e non aumenta il numero di triangoli.

Confronto di 17 pose identiche, incluse 11 fasi del passo: 22 draw call prima
e dopo; 60.191→59.269 triangoli nella stanza durante il passo. Geometrie
residenti: 93→93. Texture residenti: 147→148 perché lo scheletro del jumpscare
ora alloca la propria piccola bone texture prima dell'apparizione. Questo
conteggio include risorse tecniche; le immagini del personaggio restano tre.

Microbenchmark informativo su desktop Node: circa 0,015–0,025 ms di CPU del
processo per aggiornamento, 1.500 campioni per modalità. I tempi a parete possono
contenere attese di scheduling: non vengono usati per diagnosticare Android.
Il benchmark esclude rendering, immagini e GPU. Non sono FPS su smartphone.

## Riproduzione e verifiche

```sh
node tools/visual-qa/agnese.cjs --details
node tools/visual-qa/agnese.cjs --feet
node tools/visual-qa/run.cjs --mode cinematic --only agnese,scare
node tools/visual-qa/run.cjs --mode cinematic --only blade
node --experimental-vm-modules tools/check_agnese_character.cjs
node --experimental-vm-modules tools/check_agnese_lifecycle.cjs
node tools/check_agnese_browser.cjs
```

Il costruttore offline è ripetibile, senza Blender o dipendenze Python:

```sh
python3 tools/agnese/build_character.py --output /tmp/agnese-rebuilt.glb
cmp assets/models/agnese/suor-agnese.glb /tmp/agnese-rebuilt.glb
```

I test CPU usano il GLB effettivo e GLTFLoader; verificano le ossa reali, non
soltanto lo stato diagnostico. Sono coperti ordine dello sguardo, limiti degli
angoli, battito, movimento ridotto, pausa, ripetizioni, cancellazioni e appoggi
dei piedi. Tre immagini e tre clip originali sono controllate byte/struttura.

La matrice browser usa 360×804: alta/Yana, media/Matilde, bassa/Steve e
media/Yana con movimento ridotto. Un controllo aggiuntivo verifica lo scheletro
del jumpscare preparato prima della prima apparizione. Checkpoint, accessi alle
stanze e tutti i profili sono coperti anche dai test narrativi esistenti.

## Limiti

Il rig mantiene gambe semplici senza ginocchia e non offre una mandibola o
morph facciali completi. Gli appoggi controllati sono adatti all'abito lungo;
non equivalgono a una nuova camminata biomeccanica con motion capture.
Non viene simulato il labiale dei dialoghi. Su Android fisico restano da
valutare frame time, temperatura, resa delle ombre sul volto, audio e comfort
dei movimenti nella PWA installata.

Cache shell: `1ebfadc578`; asset: `078c735ff1`. Nessun media di QA nella PWA.

## File

- Asset e costruzione: `assets/models/agnese/suor-agnese.glb`, `tools/agnese/build_character.py`.
- Controller e audio: `js/world/agnese-presence.js`, `js/audio/audio.js`.
- Integrazione: `js/events/{combat,scare,lightblade,tower}.js`, `js/main.js`, `sw.js`.
- Verifica: `tools/check_agnese_{character,lifecycle,browser}.cjs`, `tools/check_plasma_vortex.cjs`.
- Visual Director: `tools/visual-qa/{agnese,browser,tours}.cjs` e relativa documentazione.

## Revisione 4 — viso, abito e velo (20 dicembre 2026)

Mesh, scheletro, pesi, UV, clip e il singolo materiale restano invariati (impronta SHA-256
dei buffer geometrici nel test). Cambiano solo l'atlante base, il vertex color e un micro-rilievo a runtime.

| Immagine (tools/agnese-src) | Ruolo |
| --- | --- |
| `face-reference.jpg` | Proiettata frontalmente sul viso con allineamento di occhi e bocca (cottura in 3D, non come texture dell'immagine): occhiaie, rughe, labbra spente. Il bordo sfuma nel tono pallido del resto. |
| `linen-dress.jpg` | Lino senza giunture campionato in 3D triplanare (indipendente dalle UV a isole minuscole): abito. |
| `linen-veil.jpg` | Lino piu' macchiato: velo/cappuccio (materiale distinto) e, ridotto a 512 px grigi (`assets/tex/agnese_linen.jpg`), micro-rilievo della trama. |
| `concept-sheet.jpg` | Solo riferimento artistico (colori, usura, orlo sporco, corda e rosario non modellati). |

* L'atlante precedente aveva una palette di vertex color (0,19-0,29) che scuriva tutto: portata a bianco e compensata nell'atlante, quindi la luminosita' finale e' controllata in un solo posto.
* Pelle e cornetta: grigio-avorio con macchie; occhi dipinti per posizione 3D (sclera spenta, iride scura, bordo appena arrossato).
* Abito: lino scuro con variazione di usura e orlo sporco; sangue e cuciture dipinti restano.
* Runtime (`weave` in `agnese-presence.js`): una `bumpMap` 512 px ripetuta, mascherata dalla luminosita' dell'albedo (solo stoffa scura), nessun nuovo materiale. Se la mappa non carica il personaggio resta com'era.
* Normale e rugosita' non sono state toccate (immagini byte-identiche); la normal map non e' stata simulata da immagini RGB.
* Rigenerare: `python3 tools/bake_agnese.py <glb_rev3> assets/models/agnese/suor-agnese.glb` (richiede numpy, scipy, Pillow).
* Laboratorio: `labs/agnese/` (viso, busto, intera, schiena; trascina per girare).
* Non usati: corda, rosario e stivali del concept (richiederebbero geometria nuova), sfondo grigio e pose.

## Revisione 4b - mani
- Le mani (ossa 4-7 e dita 16-23, solo la pelle sotto il polsino) sono cotte da `tools/bake_agnese.py` con pelle procedurale pallida e invecchiata (vene, tendini, pieghe delle nocche, unghie sporche) modulata dalla fotografia `tools/agnese-src/hands-reference.jpg` (dorso e palmo), proiettata sulla geometria: ortografica sul dorso della mano, cilindrica attorno a ogni dito allineata a punta/base del dito corrispondente.
- La mesh ha ~1.7 mm per texel: il riferimento e' sfocato a quella scala (tono largo + dettaglio fine) per evitare rumore. La luminosita' e' pari a quella del viso (~.12 lineare) cosi' le braccia non sembrano guanti.
- Geometria, scheletro, UV e animazioni invariati.
- Laboratorio: viste `dorL`/`dorR` (dorso delle mani).
