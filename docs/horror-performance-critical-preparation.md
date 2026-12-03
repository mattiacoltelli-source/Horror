# Preparazione delle scene e diagnosi 1.1

Intervento sul branch `fix/critical-room-preparation`, a partire dalla produzione `82137d4b9e7f6c6ecf7bfa805675549551e1782b` (PR #77), verificata nuovamente prima delle modifiche. Nessun asset, shader, parametro di illuminazione, effetto, testo, scelta o regolazione della qualità dinamica è cambiato.

## Evidenza dai telefoni

I due JSON forniti dall'utente sono sessioni Android reali del monitor 1.0. Il report completo contiene 24.519 frame di gameplay, 284.018 ms misurati, FPS medi 86,329, P95 19,5 ms, P99 27,25 ms, 1% low 16,414 FPS e 15 frame superiori a 100 ms. Questi sono dati ricevuti dal dispositivo, non misure del browser di sviluppo.

Le priorità sono i picchi, non la media:

- Preparazione della cantina: frame massimo 4.880,5 ms nel report completo e 4.595,7 ms nell'altra sessione. Questi intervalli sono già classificati come transizione.
- Magazzino: frame di gameplay da 2.234,1 ms attorno all'apertura dell'anteprima della torre, con un Long Task del main thread sovrapposto. Anche sorella/faro e alcune risorse della torre hanno picchi più brevi.
- Pianeta e presenza di fumo risultano già fluidi nei campioni ricevuti; la colatura dell'obitorio non mostra blocchi gravi durante l'effetto. Ridurne la resa visiva non è una risposta giustificata da questi report.

L'associazione temporale non prova la causa. Il report non misura il tempo GPU e alcune evidenze iniziali sono uscite dal buffer circolare. Non si conclude che tutti i picchi dipendano dalla stessa operazione.

## Modifiche

`js/render/scene.js` raccoglie le texture prima del lavoro asincrono e ne inizializza una per continuazione, invece di inviarle tutte nello stesso task. Usa `scheduler.yield()` quando disponibile, con ripiego su timer. La compilazione fotografa subito oggetti e luci reali, conservando la semantica delle anteprime esistenti. La selezione di radici nascoste prepara apparizioni e armi senza mostrarle né riparentarle; i discendenti nascosti restano esclusi. Prepara anche la texture delle ossa dei personaggi prima della prima apparizione. Le versioni delle texture sono memorizzate in una WeakMap e il lavoro concorrente condivide una Promise.

`js/world/bend.js` suddivide la preparazione in blocchi di 96 triangoli sorgente e fra mesh successive. Le richieste concorrenti si uniscono, il ripiego sincrono non ribatte una mesh in lavorazione e un reparto già pronto non viene ricompilato senza nuove risorse. I pezzi nascosti vengono preparati geometricamente quando diventano visibili. Il test confronta tutti gli attributi finali con il codice precedente: sono identici bit per bit. Nessuna modifica alla deformazione, alle collisioni o agli shader.

`js/events/ward.js` e `js/story.js` attendono la preparazione completa del reparto prima di rivelarlo, anche entrando direttamente. Prima di mostrare il magazzino, le risorse della torre vengono preparate sia con entrambe le stanze e le relative luci, sia con la sola torre: la variante necessaria quando il magazzino scompare sette secondi dopo il passaggio. La visibilità viene ripristinata nello stesso task: nessun fotogramma mostra la torre in anticipo.

`js/events/warehouse.js`, `js/events/combat.js` e `js/events/tower.js` attendono le risorse esistenti e preparano sorella, armi e Agnese sotto il nero. Anche l'accesso diretto alla torre prepara il confronto finale; il percorso alternativo della lama evita il caricamento inutile di Agnese. Il caricamento dei mobili/porta della torre ha una Promise di completamento, risolta anche in caso di errore del loader; non viene cambiata l'attivazione delle apparizioni o del combattimento.

`js/perf/catalog.js`, `core.js` e `ui.js` correggono il falso indicatore della piega nell'obitorio e separano le statistiche degli effetti in gameplay da transizioni/preparazioni. La timeline conserva entrambe. Il formato resta schema 1 e legge le ultime sessioni 1.0. Il monitor è sempre facoltativo e inattivo nelle partite normali.

## Verifica riproducibile

```sh
node tools/check_critical_preparation.cjs
node tools/check_scene_preparation.cjs
node tools/check_story_preparation.cjs
node --experimental-vm-modules tools/check_horror_perf.cjs
node --experimental-vm-modules tools/check_narrative_state.cjs
node --experimental-vm-modules tools/check_visual_cohesion.cjs
node tools/check_render_quality.cjs
node tools/check_start_rooms.cjs
node tools/check_horror_perf_scope.cjs
node tools/check_narrative_scope.cjs --pwa
```

Il test mirato verifica risultato geometrico invariato, Promise condivisa, assenza di doppio lavoro, nuove mesh, radici nascoste, un solo upload per continuazione e visibilità/luci dell'anteprima ripristinate prima di cedere il task. La prova browser attende anche la scomparsa del magazzino dopo il passaggio nella torre; quella PWA entra direttamente nella torre offline e controlla che Agnese sia pronta ma invisibile e inattiva.

Confronto fra produzione precedente e nuovo codice nello stesso percorso Playwright, al primo avvio dell'anteprima della torre:

| Risorse inizializzate al passaggio | Produzione precedente | Nuovo codice |
| --- | ---: | ---: |
| Nuovi programmi shader | 27 | 0 |
| Nuove texture residenti | 39 | 0 |
| Agnese già caricata, ancora invisibile | no | sì |
| Indicatore della piega entrando nell'obitorio | erroneamente presente | assente |

Questi conteggi mostrano che il lavoro viene anticipato. Non rappresentano una percentuale di aumento degli FPS. I tempi totali delle prove software non sono confrontabili come benchmark: risentono della compilazione SwiftShader e del carico degli altri test.

## File interessati

- Preparazione: `js/render/scene.js`, `js/world/bend.js`, `js/story.js`, `js/events/ward.js`, `js/events/warehouse.js`, `js/events/tower.js`, `js/events/combat.js`.
- Diagnostica: `js/perf/catalog.js`, `js/perf/core.js`, `js/perf/ui.js`.
- Cache: `sw.js`, con asset cache invariata `31f3327d48`.
- Test: `tools/check_critical_preparation.cjs`, `tools/check_critical_preparation_browser.cjs`, `tools/check_scene_preparation.cjs`, `tools/check_story_preparation.cjs`, `tools/check_horror_perf.cjs`, `tools/check_horror_perf_offline.cjs`, `tools/check_horror_perf_scope.cjs`, `tools/check_narrative_scope.cjs`.
- Documentazione: `README.md`, `docs/horror-performance-monitor.md`, questo documento e `docs/horror-performance-critical-measurements.json`.

Con un server statico sulla porta scelta:

```sh
PREP_BASE_URL=http://127.0.0.1:8243/ node tools/check_critical_preparation_browser.cjs
VISUAL_BASE_URL=http://127.0.0.1:8243/ node tools/check_visual_motion_browser.cjs
HPM_BASE_URL=http://127.0.0.1:8243/ node tools/check_horror_perf_browser.cjs
HPM_BASE_URL=http://127.0.0.1:8243/ node tools/check_horror_perf_menu_browser.cjs
HPM_BASE_URL=http://127.0.0.1:8243/ node tools/check_horror_perf_offline.cjs
```

Per il confronto, servire una worktree della produzione precedente su una seconda porta e lanciare lo stesso harness con `PREP_BASELINE=1`, `PREP_BASE_URL` e `PREP_OUT` diversi. Le due prove vanno eseguite in successione. Chromium con SwiftShader verifica comportamento e preparazione delle risorse: i suoi FPS non sono risultati Android e il tempo di ingresso non è un benchmark del telefono.

Esito del 3 dicembre 2026: superati tutti i dieci controlli automatici elencati e i cinque harness browser, oltre al confronto con la produzione e al microbenchmark del monitor. Verificati: movimento durante la piega, nessuna nuova risorsa all'anteprima o alla successiva scomparsa del magazzino, checkpoint/finali/personalizzazioni, monitor spento nelle partite normali, esportazione e condivisione con fallback, sospensioni, layout da 360 px e PWA offline. La cache verificata è `ng-shell-2b1a32e592`, con tutti i cinque moduli diagnostici e 204 asset; l'ingresso diretto offline nella torre lascia Agnese caricata ma invisibile e inattiva. Risultati e misure limitati agli ambiti dichiarati sono in `horror-performance-critical-measurements.json`.

Nessun fallimento rimasto nei controlli eseguiti per questo intervento. Il controllo storico di ambito `check_atmosphere.cjs`, già incompatibile con un asset della produzione precedente, rimane documentato nel manuale del monitor; non è usato per dichiarare che tutte le suite storiche della repository siano verdi.

## Limiti e nuova prova Android

La preparazione anticipata sposta lavoro fuori dalle apparizioni e può allungare la permanenza sotto il nero. Una singola texture, la conclusione di una mesh molto grande, il parsing di un GLB o una compilazione shader possono ancora bloccare il main thread. Il frazionamento non rende asincrono il driver GPU. Non viene promesso di eliminare ogni scatto né di aumentare una certa percentuale di FPS.

Sul telefono aggiornare la PWA, attivare **registra prestazioni** oppure aggiungere `perf=1`, mantenere qualità e percorso della prova precedente e completare cantina, reparto, obitorio, ponte, sorella, cancello e torre. Esportare il nuovo JSON con `monitorVersion: 1.1.0`; confrontare separatamente picchi di transizione e gameplay. Provare anche un avvio diretto nella torre/checkpoint, cambio app/ripresa e una sessione offline. Il monitor resta una diagnosi locale: per l'analisi occorre allegare il JSON, senza invii automatici.
