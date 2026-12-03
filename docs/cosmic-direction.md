# Horror cosmico e regia dello sguardo

La cartella 17 resta il punto comune a tutte le personalizzazioni. Il primo
incendio, la sorella morta, il secondo incendio e la copertura di Agnese non
cambiano. Il foglio vicino allo specchio aggiunge una sola discrepanza:
«sulla pianta c’è il cortile. dalla finestra, no.» La pianta può essere sbagliata,
il ricordo può essere sbagliato, oppure l'edificio non coincide con sé stesso.
Nessuna interpretazione viene confermata. Anche la voce riconosciuta come quella
della sorella può essere un ricordo o qualcosa che usa quella voce.

## Battute e finestre

| Momento | Voce | Testo / comportamento |
| --- | --- | --- |
| Pianeta esterno del tunnel | Sorella | «Non dovresti riuscire a vedere questo.» Dopo il crescendo iniziale e prima dello sfarfallio. |
| Piega del reparto | Agnese | «Non cercare di capire.» / «La tua mente non è fatta per questo.» Nella seconda parte della deformazione, se il contesto è ancora valido. |
| Ponte cosmico | Sorella | «Adesso capisci perché non potevo lasciarti uscire?» Dopo la prima osservazione del ponte aperto; per un attraversamento rapido può usare la pausa già esistente subito dopo. |
| Torre / Agnese | Agnese | «Hai sempre pensato che ti tenessi prigioniero/a.» / «Non hai mai pensato che tenessi fuori qualcos’altro?» Dopo il registro; è cancellata dall'azione sulla porta o dallo spavento. Può usare una finestra del confronto già orientato verso Agnese, senza allungare il combattimento. |

La battuta finale compare anche nella risposta conclusiva di Agnese nei finali
A/B, mantenendo prefisso, reazioni alle scelte e conclusione originali. Il finale
della lama e il suo epilogo restano invariati. Non vengono aggiunte scelte.

`narrative-dialogue.js` osserva gli stati reali nel director esistente. Ogni
battuta è tentata soltanto nel proprio contesto ed è accettata una volta per
sessione. Non esiste una coda di voci da recuperare in stanze successive.
`narration.js` conserva l'unica pista dei sottotitoli: un dialogo contestuale può
occupare la finestra protetta, ma non interrompe una riga già visibile. Le note
in attesa mantengono ordine e tempo di lettura. Il piccolo intervallo tra due
frasi resta protetto; urgenza, cambio stanza e spavento annullano anche la voce.
Il motivo musicale viene fermato per lasciare spazio alle parole.

Le nuove voci usano la stessa API di sintesi del dispositivo già presente nei
sussurri personali. `whisperLine` seleziona soltanto voci italiane con
`localService=true`, senza richieste a servizi o download. Due timbri/impostazioni
distinguono sorella e Agnese quando disponibili; non sono registrazioni attoriali.
Se il dispositivo non ha una voce locale italiana, i sottotitoli restano completi.
Pausa, cambio scheda e finale cancellano la sintesi tramite il ciclo di vita
esistente; il tempo dei sottotitoli resta fermo durante la pausa.

## Dove interviene lo sguardo

`gaze-director.js` è il servizio comune creato una sola volta nel bootstrap.
Le sonde usano posizione e matrici reali della camera, proiezione corrente
(aspetto, FOV e zoom), distanza e ostacoli opachi visibili. Non scrivono mai
posizione, rotazione, FOV o comandi della camera. La piega conserva il proprio
movimento di camera preesistente.

| Evento | Attesa e fallback |
| --- | --- |
| Collasso del cielo esterno | Breve sguardo utile; massimo 1,8 s di attesa dopo la soglia originaria. Almeno 6,3 s di esplorazione consentono alla voce di precedere il collasso. Uscire prima annulla l'attesa; si può sempre camminare e guardare liberamente. |
| Apertura del ponte | Sguardo alla zona che si apre; massimo 1,8 s, poi parte comunque. Un solo cigolio direzionale discreto se manca lo sguardo. Tornare indietro prima dell'apertura annulla l'attesa; passare rapidamente oltre la zona salta l'effetto e libera il controller come prima. |
| Piega del reparto | Sguardo lungo il corridoio; massimo 1,6 s, poi parte comunque. Un cigolio discreto può richiamare l'attenzione. Attraversare la soglia dell'obitorio conserva il passaggio immediato. |
| Specchio ravvicinato | Riusa l'attesa di osservazione originale, aggiungendo inquadratura verticale e occlusione. È facoltativo: se non lo guardi non avanza, ma puoi proseguire. Le apparizioni periferiche e i ritorni dello sguardo conservano le proprie regole. |
| Parete dell'obitorio | Riusa l'osservazione originale di 0,35 s, verificando che la parete sia inquadrata. Dopo l'avvio, colata e fuoco mantengono esattamente tempi e animazioni. Ignorarla non impedisce l'uso delle porte. |

Vetro iniziale, fumo, folla, apparizioni periferiche, sorella, oggetti mossi fuori
vista, portale di caduta volontario, Agnese e jumpscare conservano i propri
trigger e fallback: non è stata applicata una regola universale a queste scene.

## Costo e preservazione

Le sonde si interrogano soltanto nelle aree/stati utili; le verifiche degli
ostacoli avvengono al massimo cinque volte al secondo. Un controllo fresco aggiuntivo avviene al momento di confermare una
breve osservazione, evitando che un risultato in cache sopravviva a una rotazione
veloce. La sola matematica della proiezione può revocare subito un risultato
positivo durante una rotazione, senza aggiungere raycast. Posizione, proiezione, direzione, Raycaster, lista degli ostacoli e buffer
degli impatti sono riusati. Three.js può allocare le proprie descrizioni degli
impatti quando un raggio incontra una superficie; non vengono creati vettori o
oggetti applicativi a ogni frame. Le stanze inattive non eseguono questi controlli.

La cornice barocca dello specchio circonda il centro dell'apertura: è esclusa
dalla sua sonda, evitando un inutile test sui suoi molti triangoli. Gli ostacoli
opachi della stanza restano considerati; gli oggetti nascosti vengono scartati
prima di interrogare i triangoli. La lista è ricostruita al reset, dopo
la preparazione già esistente delle stanze.
Le bounding box geometriche usate da Three.js per scartare rapidamente i raggi
vengono calcolate nella stessa preparazione: tubi e archi non richiedono un test
di tutti i triangoli soltanto perché la loro sfera include uno spazio vuoto.
Sono metadati matematici riusati, senza modifiche ai vertici o al rendering.

La battuta sulla piega scade entro tre secondi dalla fine dell'anomalia, senza
ricomparire se un'altra voce l'ha impedita. Quella di Agnese usa la finestra
iniziale della torre o i primi istanti del confronto, non un timer indefinito.

Nessun modello, texture, geometria, shader, luce, render target, draw call,
dipendenza, backend o caricamento è aggiunto. Qualità dinamica, touch, menu,
checkpoint, geometrie degli effetti, transizioni e meccaniche dei finali restano
identici. I due moduli nuovi fanno parte della cache shell PWA; la cache degli
asset pesanti conserva il proprio hash.

## Verifiche

Workflow: costruzione dei due sistemi comuni e degli agganci; test automatici e
prove dalla visuale del giocatore; correzione di intervallo tra frasi, campione
visivo in cache e costo della cornice; revisione finale di ambito, offline e deploy.

Comandi mirati:

```sh
node --experimental-vm-modules tools/check_gaze_director.cjs
node tools/check_cosmic_dialogue.cjs
node tools/check_cosmic_direction_scope.cjs
DIRECTION_BASE_URL=http://127.0.0.1:8250/ node tools/check_cosmic_direction_browser.cjs
```

I test CPU verificano geometrie opache reali, FOV verticale/orizzontale, range,
pausa, timeout, reset, cancellazione e deduplicazione; i test narrativi coprono
note conservate, sequenza di entrambe le frasi, priorità e sintesi locale/fallback.
La prova browser percorre pianeta, reparto, obitorio, specchio, ponte e torre,
incluse fuga rapida, sguardo opposto, attesa immobile, ritorno indietro, testo
finale intero a 360 px e pausa reale via visibilità.

Le voci browser sono sostituite soltanto nel test per verificare scheduling e
assenza di sovrapposizioni; qualità, pronuncia, disponibilità della voce locale e
latenza reale richiedono ascolto su Android. I tempi CPU del browser software
sono misure dell'ambiente desktop, non FPS o garanzie di prestazioni Android.

Misura finale su 200 interrogazioni della sonda reale dello specchio, Chromium
software a 360×804, qualità media: media **0,134 ms**, P95 **0,200 ms**, massimo
**7,0 ms**. Sono tempi trascorsi JavaScript, comprensivi di eventuale scheduling
del sistema, non contatori CPU/GPU. Al massimo cinque interrogazioni periodiche
al secondo corrispondono a circa 0,67 ms/s di lavoro medio misurato, oltre alla
semplice proiezione e al raro controllo di conferma. La misura in qualità bassa
con movimento ridotto era 0,060 ms medi e 0,100 ms P95. Nessuna draw call o
risorsa GPU viene aggiunta.

## File coinvolti

- Runtime comune: `js/gaze-director.js`, `js/narrative-dialogue.js`,
  `js/narrative-director.js`, `js/narrative-copy.js`, `js/narration.js`,
  `js/personal.js`, `js/main.js`.
- Agganci agli eventi: `js/events/side-fold.js`, `js/events/ward.js`,
  `js/events/warehouse-bridge.js`, `js/events/warehouse.js`,
  `js/events/cellar.js`, `js/events/morgue.js`.
- Cache e documentazione: `sw.js`, `README.md`, questo documento.
- Test nuovi: `tools/check_gaze_director.cjs`, `tools/check_cosmic_dialogue.cjs`,
  `tools/check_cosmic_direction_browser.cjs`, `tools/check_cosmic_direction_scope.cjs`,
  `tools/direction_baseline.cjs`.
- Test esistenti aggiornati: `tools/check_cellar_browser.cjs`,
  `tools/check_cosmic_browser.cjs`, `tools/check_cosmic_landscape.cjs`,
  `tools/check_horror_perf_offline.cjs`, `tools/check_horror_perf_scope.cjs`,
  `tools/check_narrative_browser.cjs`, `tools/check_narrative_director.cjs`,
  `tools/check_narrative_state.cjs`.
