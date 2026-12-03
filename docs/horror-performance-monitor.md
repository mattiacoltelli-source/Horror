# Horror Performance Monitor 1.1

Diagnostica locale e facoltativa degli scatti, costruita sulla produzione `0cf63e59973f3df3007d150fc749e8ab8f7d9929` (PR #74). Le misure servono a trovare i punti da esaminare su un telefono reale: l'associazione temporale con un effetto non dimostra che quell'effetto sia la causa.

## Attivazione e uso

Nella schermata iniziale premere **registra prestazioni · OFF** nell'impostazione separata in fondo allo schermo: diventa **ON**. Poi entrare nel gioco. Il comando non ricarica la pagina, mantiene l'ambiente scelto e tutti gli altri parametri del link. Prima di iniziare si può premere di nuovo per spegnerlo: gli hook e l'overlay vengono rimossi. Le attivazioni/disattivazioni rapide durante il caricamento del modulo non creano monitor duplicati.

Al termine aprire **Report → Esporta JSON** e allegare il file a ChatGPT per l'analisi. Se il gioco è stato chiuso, tornare al menu, attivare il monitor, aprire **Report → Ultima salvata → Esporta JSON**. Non serve iniziare una nuova partita. Si registrano soltanto misure delle prestazioni: nessun video o audio e nessun invio automatico.

Resta disponibile l'attivazione tramite `?perf=1`, oppure `&perf=1` a un URL che contiene già parametri. Esempi:

- Partita completa: `/?perf=1`.
- Matilde: `/?per=mati&perf=1`.
- Yana: `/?per=yana&perf=1`.
- Accesso diretto: `/?start=magazzino&perf=1`.

Il monitor funziona con il menu degli ambienti, gli alias, i checkpoint, le personalizzazioni libere e il movimento ridotto. `debug=1` non è necessario e non va usato durante la misurazione su telefono.

L'overlay occupa 164 px nell'angolo superiore sinistro, rispetta le aree sicure e si aggiorna al massimo due volte al secondo. **−** lo riduce; **Rap.** / **Report** apre il pannello anche dopo il finale. Il pannello offre:

- Riepilogo, statistiche per ambiente e classifica degli ambienti per quota di frame lenti.
- Eventi associati agli scatti, con sovrapposizioni conservate.
- Timeline degli episodi, distribuzione dei frame time e cambi di risoluzione/qualità osservati.
- Copia report, Esporta JSON, Condividi e consultazione dell'ultima sessione salvata.

La consultazione e l'esportazione sono escluse dalle statistiche di fluidità. **Il gioco continua**: il monitor non ne modifica pausa, controlli o stato. Per leggere con calma usare prima la pausa del gioco. Il pannello non intercetta i rilasci di tasti/puntatori, per evitare comandi bloccati.

## Architettura e invarianti

Il file `js/main.js` originale è preservato integralmente. Un blocco finale gestisce l'interruttore del menu e importa dinamicamente `js/perf/monitor.js` soltanto su attivazione esplicita, tramite pulsante o parametro esattamente pari a `1`. L'interruttore aggiorna solo `perf` nell'URL con `history.replaceState`, senza navigare; in OFF resta soltanto il suo listener. La singola funzione `read(out)` passa riferimenti agli stati esistenti, senza fornire personalizzazione, testi o scelte. I redirect della schermata del nome conservano l'eventuale `perf=1`.

| File | Responsabilità |
| --- | --- |
| `js/perf/catalog.js` | Catalogo fisso di ambienti/effetti e adattatore in sola lettura agli stati reali. |
| `js/perf/core.js` | Statistiche, istogrammi, buffer circolari, episodi, timeline ed esportazione limitata. Nessun DOM o Three.js. |
| `js/perf/instruments.js` | Campioni di `renderer.info`, osservazione di caricamenti e chiamate di preparazione shader. |
| `js/perf/monitor.js` | rAF diagnostico, ciclo di vita, PerformanceObserver, persistenza ed esportazione. |
| `js/perf/ui.js` | Overlay e report isolati in Shadow DOM. |

Nessuna dipendenza aggiunta. Nessun backend, richiesta a servizi esterni o nuovo asset. Non sono modificati il loop originale, il sistema di qualità, ambienti, modelli, texture, shader, luci, effetti, narrazione, meccaniche, checkpoint o finali. Non vengono riattivati esperimenti disabilitati.

Nelle partite normali non esistono rAF diagnostici, observer, hook, overlay o scritture diagnostiche. La cache PWA può scaricare il **codice inerte** dei cinque moduli come parte della shell; questo non li importa o esegue. L'aggiornamento della shell usa `tools/bump.sh`; la cache degli asset pesanti resta `31f3327d48`.

## Metriche e precisione

| Metrica | Fonte e limiti |
| --- | --- |
| FPS medi e frame time | `performance.now()` all'interno del rAF diagnostico, dopo il callback del gioco. Misurano la cadenza osservata sul main thread, non il momento di presentazione GPU. FPS = frame misurati / tempo misurato. |
| P95/P99 e FPS 1% low dell'overlay | Ultimi cinque secondi, massimo 1.200 frame; ordinamento di uno scratch buffer preallocato a 2 Hz. 1% low = inverso della media del `ceil(1% × frame)` più lento. |
| P95/P99 della sessione e per ambiente/evento | Stima da istogramma: bucket di 0,25 ms sotto 200 ms, 1 ms fino a 1.000, 10 ms fino a 10.000. Viene esposto il limite superiore del bucket e anche il suo intervallo. L'overflow è delimitato dal massimo osservato. |
| FPS 1% low del report | Stima dalla media interna dei bucket selezionati; include intervallo di incertezza. Se viene selezionata soltanto una parte del bucket overflow, il valore centrale è `null`, invece di fingere una precisione non disponibile. |
| Draw call e triangoli | Un intero intervallo rAF circa ogni 500 ms. Include passaggi annidati e render target: un wrapper temporaneo di `renderer.info.update` somma i contatori senza modificarli. Il report indica l'età del campione. |
| Geometrie e texture | `renderer.info.memory`: risorse residenti allocate dal renderer, **non** conteggio degli oggetti visibili o byte di memoria GPU. |
| Pixel ratio effettivo e risoluzione | Dimensioni reali del canvas / dimensioni logiche fornite da `renderer.getSize`; vengono conservati anche pixel ratio richiesto e dimensioni del drawing buffer. |
| Qualità | Selezione esistente `low/mid/high`, più stato di riduzione dei dettagli già presente. Nessun setter viene chiamato. |
| Ambiente, posizione ed effetti | Adattatore agli stati reali; ID/etichette fissi e coordinate nel mondo. Inizio/fine osservati a ogni rAF, senza cambiare timer o trigger. |
| Long task CPU | `PerformanceObserver` con `longtask`, solo quando dichiarato supportato. Durata sul main thread, non tempo GPU. Se assente, supporto falso e conteggi `null` / `n/d`. |
| Caricamenti | Resource Timing e avvii/fini osservati da `THREE.DefaultLoadingManager`. Solo categoria, durata, dimensione trasferita se esposta; copertura parziale dichiarata. |
| Shader | Chiamate `compile/compileAsync`, loro durata wall e variazioni di `renderer.info.programs`. Nessuna durata GPU o compilazione interna non osservata viene inventata. |

Il campione grafico non è necessariamente quello del frame peggiore: ogni episodio dichiara `graphics.sampleAgeMs`. I cambi di DPR o qualità più brevi dell'intervallo di campionamento possono sfuggire. Il pixel ratio effettivo può differire leggermente da quello richiesto per arrotondamento del canvas.

Le API mancanti risultano non disponibili. Non vengono usati `readPixels`, `getParameter`, query GPU sincrone, timer GPU, rendering aggiuntivo o traversate della scena per frame. `renderer.info.reset`, `autoReset` e i contatori originali restano intatti. I wrapper conservano `this`, valori di ritorno, identità delle Promise ed errori; vengono ripristinati alla fine o alla rimozione del monitor.

## Episodi e intervalli esclusi

Classificazione sui tempi grezzi, senza arrotondamenti:

- `>33,3 ms`: rallentamento.
- `>50 ms`: scatto significativo.
- `>100 ms`: blocco grave.

Frame lenti separati da meno di 200 ms di fluidità appartengono allo stesso episodio; un cambio ambiente/fase lo separa. `durationMs` copre dal primo all'ultimo frame lento e può includere brevi intervalli sani; `slowFrameMs` somma soltanto i frame lenti. Vengono salvati ambiente, posizione al massimo, insieme degli effetti sovrapposti, massimo, severità, campione grafico, qualità/DPR e prove osservabili sovrapposte. Le operazioni di caricamento/compilazione ancora pendenti sono indicate se rilevabili. Il campo `cause` resta sempre `not-determined`.

Le classifiche degli eventi contano **associazioni**: uno scatto può appartenere a più eventi, quindi i loro totali non sono sommabili. Dalla versione 1.1 anche le statistiche degli effetti includono soltanto il gameplay; preparazioni e transizioni restano nel riepilogo separato e nella timeline, con i relativi effetti sovrapposti. Il campo `eventStatsScope` dichiara questa distinzione. Il frame di confine viene incluso nella fase di transizione, non nella classifica di fluidità delle stanze o degli effetti. I report 1.0 già salvati restano leggibili, con la loro versione originale.

La piega viene segnalata soltanto nel reparto, quando è effettivamente attiva e prima del passaggio nell'obitorio. Lo stato interno `run` da solo non basta: può rimanere memorizzato dopo che l'ampiezza è tornata a zero.

Pausa, pagina nascosta, blur, `freeze/resume`, `pagehide/pageshow`, perdita del contesto WebGL e interazione diagnostica interrompono l'intervallo di misura. Il primo frame dopo la ripresa stabilisce una nuova origine locale e non genera uno scatto artificiale. Prima dell'ingresso e dopo il finale non si conteggiano FPS di gioco. Il monitor non mette in pausa né riavvia autonomamente il gioco; alla fine arresta i propri hook, observer e rAF dopo l'ultimo aggiornamento dell'overlay.

La timeline documenta gli intervalli esclusi. Le entrate Long Task interamente contenute in essi non incrementano i conteggi della partita; un long task che attraversa un confine rimane evidenza temporale, senza attribuzione automatica. Se Android sospende un processo senza notificare eventi al browser, non è possibile distinguere con certezza la sospensione da un blocco: quel vuoto resta osservabile, con causa indeterminata.

## Eventi collegati

| Area | Stati osservati |
| --- | --- |
| Tunnel | Sagoma dietro il vetro; presenza dalla grata, dalla salita alla dissolvenza. |
| Sala della folla | Folla attiva e foschia effettivamente visibile, separatamente. |
| Portale laterale | Esplorazione/flicker/blackout/uscita del pianeta; fiamme della lava e contesto del falò. |
| Cantina / cripta | Specchio, scritta nel vapore, apparizioni esposte, fratture e finestra cosmica. |
| Spazio | Caduta cosmica, separata dalla finestra di anteprima. |
| Reparto | Piega attiva del corridoio; le anteprime non la simulano. |
| Obitorio | Colatura in movimento; fiamme e braci iniziano a comparire soltanto dopo il suo completamento. |
| Magazzino | Apertura/permanenza/ripristino del ponte, presenza nebulosa, sorella e apparizione nel faro. |
| Torre / finali | Sedia, porta, finale alternativo, confronto con Agnese, sua visibilità, jumpscare ed epilogo. |
| Globale | Transizioni osservate, cambi di ambiente e preparazione delle scene. |

Il catalogo contiene 28 ID. Osserva gli stati esposti dalla versione attuale; eventi interamente interni, non esposti (per esempio dettagli del televisore), non ricevono un ID inventato. Un evento che inizia e finisce dentro lo stesso frame può non essere visto. Gli intervalli indicano attività/visibilità dichiarata dalla scena, non garantiscono che l'effetto si trovi nella visuale. Nessun raycast o controllo di occlusione viene aggiunto.

## Dati, limiti e persistenza

Buffer preallocati: **1.260.692 byte di TypedArray** (circa 1,20 MiB), oltre ai piccoli oggetti circolari, alle strutture JS e alle stringhe temporanee del report. Non è una misura dell'intero heap.

| Contenuto | Limite |
| --- | --- |
| Frame grezzi recenti | 1.200 |
| Episodi | 160 |
| Intervalli di eventi chiusi | 256, più al massimo 28 ancora attivi |
| Evidenze | 192 |
| Variazioni di risoluzione | 96 |
| Esclusioni | 96 |
| Caricamenti contemporanei osservati | 128 URL transitori |
| JSON esportato/salvato | 190.000 caratteri, non un limite in byte UTF-8 |

I totali e gli istogrammi conservano le statistiche dell'intera sessione anche quando una timeline circolare perde le voci più vecchie. Le eliminazioni sono contate in `limits.dropped`. Se necessario, l'esportazione riduce ulteriormente le timeline più vecchie e dichiara `exportTruncations`.

`horror_perf_last_v1` conserva una sola sessione nell'archiviazione locale. Scrittura su pausa, pagina nascosta/chiusa, finale o chiusura del report, mai per frame; un limite di due secondi evita scritture duplicate. Un avvio senza campioni non sovrascrive la sessione precedente. Errori di quota/accesso vengono dichiarati; il gioco continua. Chiudendo brutalmente il processo Android senza eventi, l'ultima parte non ancora salvata può andare persa.

Non si registrano nomi, profili, fotografie, testi narrativi, frasi personalizzate, date, scelte, URL o nomi dei file caricati. Gli URL necessari al matching dei loader restano transitori e non entrano nel report. Le informazioni tecniche comprendono soltanto i dati browser già disponibili: piattaforma/brand a bassa entropia (oppure user agent), core/memoria indicativi se esposti, viewport/DPR, WebGL2 e movimento ridotto. Nessuna richiesta ad alta entropia, GPU non mascherata, geolocalizzazione, IP o identificatore persistente.

Clipboard e Web Share dipendono da browser, contesto sicuro e gesto utente. Il fallback mostra testo selezionabile e propone copia/download; il download JSON rimane disponibile. Il report non viene trasmesso autonomamente.

## Overhead misurato

Misure del 2 dicembre 2026, host Linux x64 / AMD EPYC 9V74, Node 24.22.1 e Chromium desktop con SwiftShader. **Non sono misure di FPS o prestazioni Android.** I dati riproducibili sono in `docs/horror-performance-measurements.json`.

- Microbenchmark: warm-up, poi nove coppie alternate di 60.000 frame simulati, nucleo + adattatore confrontati con ciclo base. Mediana incrementale **0,00194 ms/frame**; intervallo delle coppie **0,00190–0,00322 ms/frame**.
- Hook grafico: nove coppie alternate di 200.000 draw call. Mediana incrementale **0,00000551 ms/call**, solo nei frame campionati. Esempio illustrativo di 200 draw call × 2 campioni/s: **0,00220 ms/s**. Non è un budget garantito su telefono.
- Partita funzionale Playwright: 136 callback, **12,1 ms wall complessivi**, media **0,089 ms**, massimo **2,3 ms**; 19 aggiornamenti UI, 12 campioni grafici. Gli observer hanno impiegato **3,8 ms wall** in 25 callback. Si tratta di tempi JS osservati, non contatori CPU del sistema operativo.

Il microbenchmark esclude DOM, layout, compositing, GPU, observer, storage e scheduling del browser. I tempi runtime dei callback escludono il costo dei wrapper nelle draw call e il lavoro asincrono di rendering della UI. Il report espone inoltre durata di serializzazione/scrittura quando avvengono; queste operazioni utente sono escluse dai campioni di fluidità. La granularità di `performance.now()` può rendere piccoli valori pari a zero: non dimostra costo nullo. Non è stato misurato un rallentamento percentuale dell'intero gioco su Android e non viene promesso un costo universale.

Verifica 1.1 del 3 dicembre 2026 sullo stesso tipo di host: mediana incrementale nucleo + adattatore **0,00193 ms/frame**, intervallo **0,00188–0,00209 ms/frame** nelle nove coppie. Hook grafico **0,00000629 ms/call** nei soli frame campionati. La prova funzionale browser, eseguita insieme ad altri test, ha osservato 72 callback, **15,9 ms wall** totali, media **0,221 ms**, massimo **9 ms**, 21 aggiornamenti UI e 12 campioni grafici; observer **2,9 ms** in 22 callback. Non è una misura del costo CPU puro né del rallentamento complessivo del gioco. Restano **1.260.692 byte** di buffer tipizzati. Dati e ambiti delle misure: `docs/horror-performance-critical-measurements.json`.

## Verifiche automatiche

Senza installare dipendenze runtime:

```sh
node --experimental-vm-modules tools/check_horror_perf.cjs
node tools/check_horror_perf_scope.cjs
node --experimental-vm-modules tools/bench_horror_perf.cjs
node tools/check_narrative_scope.cjs --pwa
```

Con Chromium e Playwright già disponibili nell'ambiente di sviluppo, avviare un server statico dalla radice del progetto e poi:

```sh
python3 -m http.server 8242 --bind 0.0.0.0
# In un altro terminale:
HPM_BASE_URL=http://127.0.0.1:8242/ node tools/check_horror_perf_browser.cjs
HPM_BASE_URL=http://127.0.0.1:8242/ node tools/check_horror_perf_menu_browser.cjs
HPM_BASE_URL=http://127.0.0.1:8242/ node tools/check_horror_perf_offline.cjs
```

I test introducono uno stallo artificiale di 145 ms **soltanto nel codice Playwright**, durante il fuoco dell'obitorio dopo la fine della colata. Prima verificano che il monitor segnali la colata senza fuoco, poi il fuoco senza colata: la nuova sequenza non richiede più la loro sovrapposizione. Il modulo distribuito non espone alcun comando di rallentamento.

Superati: soglie e percentili, overflow non falsificato, raggruppamento/associazioni sovrapposte, adattatore dei 28 ID, esclusioni, limiti dei buffer, JSON, privacy di tutti i profili, semantica/ripristino degli hook; Playwright con partite normali senza monitor, URL, effetti reali, stall di test, renderer, layout 360 px, minimizzazione, copia/download/share e fallback, visibilità/freeze/pausa, checkpoint, riavvio, ultima sessione, pannello dopo il finale e matrice delle personalizzazioni. Le verifiche del comando del menu coprono opt-in, cancellazione rapida di import pendenti, errori di caricamento, rimozione degli hook, conservazione di ambiente/parametri e passaggio nel modulo del nome. La prova PWA verifica precache dei cinque moduli, ingresso offline personalizzato con movimento ridotto, assenza del monitor nel successivo avvio offline normale e attivazione offline dal pulsante.

I controlli esistenti di qualità dinamica, menu ambienti, checkpoint, finali A/B/alternativo e relativo epilogo rimangono inalterati. I test di preparazione sono estesi per verificare il lavoro distribuito e l'ingresso diretto nella torre; la prova offline controlla anche la corrispondenza della versione della shell. Il controllo di ambito preserva integralmente il ciclo principale originale e autorizza soltanto gli interventi di preparazione documentati nella versione 1.1.

Un controllo storico, `check_atmosphere.cjs`, fallisce nella propria guardia di ambito: confronta gli asset con `eea175bc` e rifiuta `morgue_charred_melt.webp`, già presente nella produzione prima di questa modifica. Il fallimento è riproducibile anche su `0cf63e5`; non viene mascherato o corretto alterando scene/test estranei. Il nuovo controllo di ambito usa la produzione attuale e verifica che gli asset restino invariati.

## Prova su Android reale

I report Android 1.0 ricevuti descrivono la produzione precedente alle ottimizzazioni. Serve una nuova sessione 1.1 per quantificare il miglioramento sul dispositivo. In produzione basta attivare il pulsante o `perf=1`; per provare il branch separatamente:

1. Servire il branch `fix/critical-room-preparation` su una preview HTTPS separata, oppure usare il server locale e, con Android collegato via USB e ADB già disponibile, `adb reverse tcp:8242 tcp:8242`. Sul telefono aprire `http://localhost:8242/?perf=1`. `localhost` permette anche la verifica PWA in contesto sicuro; un IP LAN HTTP consente la diagnostica ma può limitare PWA, clipboard e condivisione.
2. Aggiornare la PWA alla shell del branch e completare almeno una partita dall'inizio. Usare il profilo desiderato aggiungendo `&perf=1`, senza cambiare il resto del link. Non aggiungere `debug=1` e non simulare stalli.
3. Attraversare grata, folla, pianeta, specchio/finestra cosmica, piega, obitorio, ponte, sorella e finale. Girare la visuale e provare i passaggi in cui si avvertono scatti. Aprire il report dopo il passaggio, per non confondere la consultazione con il campione di gioco.
4. Verificare che pausa, cambio app/schermo spento e ripresa non creino falsi blocchi; provare checkpoint/riavvio, movimento ridotto, versione Matilde/Yana e almeno una sessione completa offline dopo il caching.
5. Esportare il JSON e annotare separatamente modello del telefono/browser e condizioni di prova, se si desidera condividerli. Ripetere lo stesso percorso con URL normale e con monitor, minimizzato e aperto, per misurare sul dispositivo la differenza introdotta dall'overlay. Controllare anche consumo/riscaldamento e comportamento del download/share reali.

Restano da verificare sul telefono cadenza effettiva, impatto su GPU/compositing, memoria totale, overhead in sessioni lunghe e notifiche di sospensione dei diversi browser Android. La classifica aiuta a scegliere dove indagare; non identifica da sola un collo di bottiglia CPU o GPU.
