# Confronto artistico degli ambienti — 4 dicembre 2026

## Riferimento: obitorio

L'**obitorio** è il riferimento più completo per la qualità statica degli ambienti:
poltrona e lampada costruiscono un punto focale leggibile, i materiali distinguono
imbottitura, ferro e piastrelle, gli oggetti hanno una scala credibile e l'usura
ha una distribuzione comprensibile. La cantina resta particolarmente riuscita
per atmosfera e profondità dello specchio; la camera laterale per intimità.

Il criterio da trasferire è la credibilità fisica e la gerarchia visiva, non il
verde ospedaliero o la luminosità dell'obitorio. Torre ambrata, tunnel in mattoni,
spazio cosmico e stanza dei film conservano le proprie identità.

## Evidenze e confronto

Acquisizione iniziale: **127 fotogrammi, dieci ambienti**, comprese stanza segreta
e camera laterale non percorribile. Cinque viste orizzontali, pavimento, soffitto
e dettagli; esposizione originale, Chromium/WebGL software, qualità alta fissa
soltanto nell'ispezione. Non sono misure di prestazioni Android.

La base pubblica è `e2f7412e8291ca969f79dcedca74754d7de08282`. Il manifest
iniziale riporta `c32dfb14d9f87f2a272f8116d38e172f925d7a3b`, checkout
identico nei contenuti alla successiva integrazione pubblica: è stato verificato
il diff nullo prima delle riprese. Il manifest originale non è stato riscritto.

| Ambiente | Confronto visivo con il riferimento | Intervento / decisione |
| --- | --- | --- |
| Tunnel | Archi e mattoni danno profondità e una scala leggibile. Il murales del fumo si integra nell'usura. | Conservato: non serve aggiungere dettaglio ovunque. Evidenze `art-tunnel-arco`, `murales-fumo`, `grata`. |
| Pianeta | Identità cosmica forte; il parapetto in mattoni è più domestico e acceso della roccia scura. Le grandi immagini celesti rivelano la loro natura piana da alcune viste. | Conservato cielo, lava e geometrie. Una futura passata potrebbe sporcare il bordo usando mappe già presenti; non confondere ricchezza del cielo con qualità fisica del primo piano. Evidenze `art-planet-orizzonte-1`, `cielo`, `lava`. |
| Sala della folla | Buona profondità e silhouette. La foschia mostra fasce orizzontali nelle viste frontali; aumentarla ulteriormente rischierebbe di nascondere le gambe e aumentare l'overdraw. | Muratura resa continua; foschia e creature conservate. Il problema della foschia richiede una revisione separata in movimento. Evidenze `art-hall-orizzonte-0`, `gambe`. |
| Cantina | Altare e specchio sono i punti più forti. Alcune variazioni rettangolari della muratura si leggono come pannelli incollati. | Continuità di UV e tinta dei muri, comprese porte nascoste e pannelli del riflesso. Conservati altare, luce e fratture. Evidenze `art-cellar-orizzonte-4`, `specchio`, `altare`. |
| Stanza dei film | La densità e la nitidezza dei manifesti la rendono meno naturale del resto dell'ospedale, ma è un ambiente segreto con una propria funzione. | Continuità muraria condivisa. Nessuna rimozione dei poster, nessun riempimento aggiuntivo. Evidenze `art-shrine-orizzonte-0`, `orizzonte-4`. |
| Reparto | Materiali clinici coerenti con l'obitorio. La torcia schiarisce molto le piastrelle a breve distanza; il soffitto modulare e la ripetizione sono compatibili con il luogo. | Conservate luce, rugosità e arredi. Nessuna correzione arbitraria dell'altezza della carrozzina: la misura geometrica la conferma sul pavimento. Evidenze `art-ward-orizzonte-1`, `sedia`, `letto`. |
| Obitorio | Migliore equilibrio fra oggetto focale, matericità e contesto. Le porte antiche sono una frattura stilistica, ma fanno parte del lessico onirico condiviso. | Riferimento mantenuto. Trattamento già opaco del diffusore estratto in un helper e riusato sulle stesse lampade. Evidenze `art-morgue-poltrona`, `lampada`, `strumenti`, `porte`. |
| Magazzino | Il carrello offre un primo piano meno credibile della poltrona: pistola eccessivamente grande, ascia inclinata nella superficie, scatola appoggiata sopra la quota reale del legno. | Corretti scala, orientamento e appoggio dei soli oggetti esposti. Lampade coerenti e pareti continue; nessuna modifica alle armi impugnate o alle scelte. Evidenze `art-warehouse-armi`, `orizzonte-2`. |
| Torre | Calore e altezza creano una pausa diversa dal reparto, ma le fasce di colore sui muri e l'usura tutta in alto li fanno sembrare pannelli puliti. | Eliminati stacchi di tinta/UV; due colature già esistenti ricollocate sotto valvola e cablaggio, raggiungendo la quota dello sguardo. Stesso numero di decal e spazio di combattimento libero. Evidenze `art-tower-orizzonte-1`, `orizzonte-2`, `busti`. |
| Camera laterale | Carta da parati, legno e lampada rendono credibile un luogo intimo. Le ampie deformazioni della carta sono intenzionali; il motivo ripetuto emerge soprattutto nell'ispezione ravvicinata. | Conservata. Interno osservato con debug: queste riprese non dimostrano che sia percorribile durante la partita. Evidenze `art-bedroom-orizzonte-0`, `pavimento`. |

I nomi abbreviati nella tabella mantengono il prefisso `art-<ambiente>-`.
Posizioni, orientamenti e tempi reali di ogni fotogramma sono nei manifest.

Verifica finale: **127/127 pose comparabili**, dieci contact sheet finali
osservate, nessun errore di acquisizione. Il report locale con immagini incorporate
è `tools/visual-qa/output/rooms-reference-review/index.html`; le riprese originali
sono in `rooms-reference-before` e `rooms-reference-final` nella stessa directory.

## Correzioni e costo

- **Materiali:** UV continui in metri e tinte condivise ai bordi dei pannelli;
  stessa scala delle texture, stessi materiali, vertici, aperture e mesh.
  Il gradiente verticale mantiene il piede dei muri più scuro.
- **Proporzioni:** pistola di circa 30 cm, ascia di 70 cm, pose orizzontali;
  appoggio sul legno a circa 90,6 cm anziché sul bordo a 97 cm. Le misure sono
  verificate sui GLB effettivi. Le armi del combattimento restano identiche.
- **Illuminazione:** stessi punti luce, colori e intensità. Il medesimo diffusore
  industriale usa ovunque il trattamento opaco dell'obitorio; conserva mappe ed
  emissione, senza trasmissione o passaggi aggiuntivi.
- **Dettaglio/composizione:** due decal di umidità della torre spostate sotto
  impianti esistenti. Dieci macchie rimangono dieci, nessun nuovo arredo.
- Tutto il nuovo lavoro avviene nella costruzione della scena. Nessun nuovo
  controllo o allocazione per frame; nessuna dipendenza o texture aggiunta.
  Il sistema di qualità dinamica non è modificato.

Nei 127 confronti, 121 pose non aumentano draw call o triangoli. In sei pose della
torre/camera laterale una decal già esistente entra ora nell'inquadratura:
**+1 draw call e +2 triangoli**; nessuna risorsa aggiunta. Il picco complessivo
osservato resta 140 draw call / 238.916 triangoli. Questo quantifica la variazione
di visibilità, non garantisce FPS su hardware Android non disponibile.

## Priorità successive, non applicate

1. **Foschia della folla:** verificare le bande durante camminata e rotazione;
   preferire un miglior uso degli strati esistenti a nuove particelle.
2. **Pianeta:** integrare meglio il bordo in mattoni con la roccia tramite
   usura e tono, preservando la leggibilità del percorso.
3. **Primi piani ospedalieri:** controllare sul telefono la saturazione delle
   piastrelle nel fascio della torcia prima di toccare l'illuminazione globale.

Queste sono osservazioni visive sui fotogrammi citati, non diagnosi di CPU/GPU.
Il comportamento fisico delle armi e il costo geometrico sono invece verifiche
del codice e dei modelli, indicate separatamente dai giudizi artistici.

## Riproduzione e limiti

```sh
node tools/visual-qa/run.cjs --mode art --out tools/visual-qa/output/nuova-revisione
node --experimental-vm-modules tools/check_room_art_consistency.cjs
node tools/check_room_art_browser.cjs
```

I media restano sotto `tools/visual-qa/output/`, ignorati da Git ed esclusi dal
deploy e dalla cache PWA. La revisione confronta ambienti statici: non rivaluta
suoni, finali o qualità temporale degli effetti. Su Android reale restano da
verificare resa OLED/LCD, leggibilità delle armi, adattamento dinamico e fluidità.

## Verifiche automatiche

- `check_room_art_consistency.cjs`: continuità di UV e colori, anche nei raccordi
  interpolati della porta segreta; diffusore senza alterare mappe/emissione;
  orientamento degli oggetti e distribuzione deterministica dell'atmosfera.
- `check_room_art_browser.cjs`: modelli reali, appoggi su tutto l'ingombro dei tre
  oggetti (circa 1 mm dal legno), diffusori in magazzino/torre/obitorio, entrambe
  le scelte delle armi, formato mobile 360 px, zero errori JS/HTTP.
- `check_film_shrine.cjs`, `check_visual_cohesion.cjs`,
  `check_selected_visual_polish.cjs`: aperture, specchio, porta segreta,
  materiali delle armi e murales, pavimenti e ombre di contatto preservati.
- `check_scene_preparation.cjs`, `check_story_preparation.cjs`,
  `check_start_rooms.cjs`, `check_personal_photos.cjs`,
  `check_story_narration.cjs`: preparazione, checkpoint, accessi diretti,
  personalizzazioni e gestione narrativa verificati.
- `node --test tools/visual-qa/test.cjs`: otto test dello strumento superati.
- `check_horror_perf_offline.cjs`: service worker reale, cache finale
  `2f5fabf0b1`, 227 asset, riavvio offline, profilo Yana, movimento ridotto,
  monitor e ingresso diretto nella torre/checkpoint superati senza errori JS.
  Una prima esecuzione, durante l'aggiornamento della cache di sviluppo, è stata
  interrotta dal banner di aggiornamento sopra il pulsante del monitor; la
  riesecuzione con sorgenti congelati è passata.
- Confronto aggiuntivo con il costruttore della base pubblica: posizioni dei
  vertici, normali, bounds e pilastri identici in otto configurazioni.

Durante la QA sono stati corretti due problemi dell'implementazione iniziale:
l'ingombro dell'ascia usciva dal legno pur essendo appoggiato al centro; il
gradiente verticale doveva essere lineare anche nei raccordi delle porte nascoste.
I test ora coprono entrambi i casi.
