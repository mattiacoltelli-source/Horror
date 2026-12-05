# Sorella — prova Laya

La nuova presenza è limitata al profilo canonico `?per=laya` (anche `Laya`).
Gli altri profili continuano a usare forma, materiali, sequenza e audio precedenti.
Il fumo già approvato rimane disponibile in tutte le versioni. Agnese non cambia.

## Intervento

- Stesso `assets/models/sorella.glb`: 19.828 triangoli, 6 mesh, 42 ossa,
  clip originali Idle/Walk/Lunge, 4 immagini incorporate. Il GLB è immutato.
- Ricostruzione delle proporzioni del cranio sull'isola di vertici esistente,
  riutilizzando gli anelli della topologia. Orbite, naso, guance e labbra più
  leggibili; colorazione locale compatta, senza nuove immagini. Solo l'isola
  cranica viene collegata rigidamente all'osso head: corpo e arti mantengono
  i pesi originali. Normali ricucite sui bordi UV del cranio.
- Mandibola riportata verso il viso, denti più piccoli, emissione di pelle e
  occhi ridotta. Capelli bruciati scuri con risposta diffusa alla torcia,
  ciocche incurvate; orlo della camicia meno rigido e meno stellato.
  Il contrasto della pelle compensa la distanza dalla torcia; resta più basso
  durante il primo piano, senza aggiungere luci o emissione.
- Attesa quasi immobile, riconoscimento con sollevamento del capo, respiro
  irregolare minimo, mano sinistra tesa con esitazione delle dita. Dopo una
  pausa lo sguardo passa oltre la spalla del giocatore e la postura si irrigidisce.
  Lo scatto spettrale preesistente rimane, con una mano più aperta.
- Un'unica battuta: «Non guardare là sotto.» Stessa voce locale della sorella
  negli eventi cosmici, stessa traccia dei sottotitoli. Nessun servizio di voce,
  coda o asset nuovo. Senza voce italiana locale rimane il sottotitolo.
  La battuta non interrompe testi attivi, il faro con la sagoma o altre voci;
  viene cancellata quando lo sguardo cambia, arriva l'arma o si lascia la scena.
- Il riconoscimento usa il gaze director esistente (proiezione effettiva e
  ostacoli a frequenza limitata), soltanto mentre la sorella è visibile.
  Il giocatore conserva sempre movimento e visuale. Vicinanza, arrivo tardivo,
  arma e timeout mantengono le uscite dalla sequenza.

La preparazione delle forme/materiali avviene nel caricamento anticipato della
sorella già atteso da warehouse.prepare, prima della comparsa del magazzino.
Non si aggiungono stanze, luci, texture, particelle, draw call o caricamenti
durante l'incontro. Un attributo colore normalizzato del corpo occupa 28.470 byte.
I materiali Lambert di capelli/occhi/denti e la variante con colori del vertice sono
precompilati insieme alle varianti della stanza.

## Controlli ripetibili

```sh
node --experimental-vm-modules tools/check_sister_presence.cjs
node tools/check_cosmic_dialogue.cjs
node tools/check_sister_shell.cjs
node tools/visual-qa/sister.cjs --profile laya --out tools/visual-qa/output/sister-review
```

L'ultimo comando usa Horror Visual Director: torcia e luci reali, figura intera,
viso, profilo, mani e campionamento temporale della sequenza. Non altera il gioco
pubblico. `--root PERCORSO` permette il confronto con un checkout precedente;
`--quality high|mid|low`, `--reduced`, `--mobile` (360 px) e `--anatomy` delimitano la revisione.
`--verify` controlla anche le fasi osservate e il reset/fallback dell'arma.
Foto, video campionati e manifest rimangono esclusi da Git e dalla PWA.

Il test del personaggio carica il vero GLB con GLTFLoader; omette soltanto la
decodifica delle immagini nel test CPU. Verifica topologia, UV, parti del rig,
profili, gesti reali sulle ossa, reset, pausa dt=0, disattivazione, osservazione
immobile, sguardo altrove, avvicinamento veloce e fallback dell'arma.

## Limiti

Il modello rimane quello procedurale originale: non ha blend shape facciali,
palpebre articolate o labiale. Non viene promesso un volto fotorealistico.
La respirazione è un cambiamento minimo della postura; la voce non simula un
lip-sync. Con movimento ridotto si omettono tremori, respiro ornamentale e
oscillazioni delle dita, mantenendo i gesti narrativi lenti e necessari.

Il microbenchmark CPU su Node desktop misura esclusivamente il livello di posa:
circa 0,006–0,033 ms medi nei campioni eseguiti (comprendono lo scheduling del
processo; non sono una garanzia per frame). Esclude mixer, occhi/sprite,
raycast, rendering, GPU e Android; i valori non sono FPS del gioco.
Il controllo grafico resta 19.828 triangoli e 6 mesh + 2 sprite come prima.
Occorre ancora una partita su Android reale per giudicare fluidità, audio locale,
contrasto del volto e lettura dei gesti sul display del telefono.

## Verifiche della revisione

- Test del personaggio e dialoghi: superati, inclusa regressione dell'intera
  isola della mandibola, profili canonici/alias e testo senza voce locale.
- Checkpoint/finali e personalizzazioni: contratti automatici superati.
- Preparazione reale su Chromium: magazzino → anteprima torre → torre senza
  nuovi programmi o texture al passaggio, nessun errore o richiesta fallita.
- Visual Director: prima/dopo e più cicli di revisione; 62 fotogrammi nella
  sequenza verificata, fasi riconoscimento/mano/sguardo/immobilità/scatto
  presenti, reset e fallback arma completati. Nessun errore JavaScript.
- Apertura standard a 360 px, qualità bassa e movimento ridotto: superata,
  variante originale confermata nel browser.
- Suite gaze, qualità grafica, preparazione scene/storia e otto test del
  Visual Director: superati. Non sono state cambiate le regole della qualità.

Una prima esecuzione offline è stata interrotta dal banner di aggiornamento
mentre si stava ancora modificando la cache del checkout di test; il clic del
monitor era intercettato dal banner. La verifica va ripetuta a sorgenti ferme,
senza forzare il clic o nascondere il banner dal codice pubblico.

La ripetizione completa è passata con la shell `9063a05d30`: 227 asset,
23 mappe cotte, avvio senza rete di obitorio/torre/magazzino, sorella Laya e
fumo condiviso caricati correttamente, monitor disattivato/attivabile e nessun
errore JavaScript. Dopo la sola rifinitura del contrasto del personaggio, la
shell finale `416aa11090` è stata verificata separatamente con il vero service
worker: sorgenti dei moduli identici byte per byte e intero grafo di import
della sorella accessibile offline. Gli asset restano `078c735ff1`.

Da vicinissimo restano visibili i limiti della base: iridi semplici e transizione
bocca/mandibola stilizzata. La revisione conserva la figura bruciata originaria;
non sostituisce il personaggio con un nuovo modello realistico.
