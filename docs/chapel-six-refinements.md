# Sei rifiniture della Cappella Impossibile

Intervento limitato alla cappella della versione generica. Base del confronto:
`76e53e04c818bf288d40132e927d3429ede84a82`. Le personalizzate conservano gli
ambienti precedenti. Nessuna modifica a narrazione, finali, comandi o HUD.

## Modifiche

1. **Statua e appoggio.** Tre livelli di pietra sostengono la figura, con piano
   superiore a 12,3 m e ombra di contatto precalcolata. La base resta dentro la
   collisione esistente dell'altare: corridoi e movimento non cambiano. La
   testa ha un'inclinazione permanente di 0,28 radianti verso la navata,
   applicata offline a fronte e dorso. La figura resta completamente immobile.
2. **Luce selettiva.** Accenti freddi su volto/cappuccio e più caldi sulle mani
   sono registrati nei colori dei vertici. Una debole luce calda simulata rende
   leggibile il basamento. Nessuna nuova luce dinamica, ombra dinamica o modifica
   all'ambiente luminoso generale. Le due sorgenti calde esistenti restano attive.
3. **Bassorilievi integrati.** I tre rilievi della cappella sfumano il bordo
   nella stessa texture della muratura, con coordinate del mondo, usura
   irregolare e sottili raccordi in pietra scheggiata. Geometrie, texture e
   materiali dello stesso rilievo vengono condivisi. Il trattamento della
   cantina rimane quello precedente.
4. **Acqua.** I riflessi analitici includono le basi a gradini delle colonne.
   Due correnti di increspatura, sedimento e diffusione riducono la regolarità
   della superficie. I test possono disabilitare il solo basamento riflesso per
   provarne il contributo ai pixel. Nessuna seconda scena, render target o SSR.
   La bassa qualità usa un livello di base e due colonne per pozza; media/alta
   due livelli e quattro colonne. Il taglio adattivo riduce questi conteggi
   senza ricompilare shader. La presenza riflessa è conservata.
5. **Rosoni.** Le rotture seguono contorni frastagliati con schegge residue,
   invece di spicchi regolari. Un unico batch di linee rende leggibili i bordi
   esposti; le vetrate hanno una luminosità locale leggermente maggiore e
   colori desaturati. Aperture reali dei muri e luce colorata simulata conservate.
6. **Cera.** Profili condivisi, accumuli alla base, colature e orli irregolari
   variano per istanza in uno shader statico. Colore più sporco e corpo meno
   uniforme. Il punto d'innesco della fiamma segue l'altezza del centro consumato.
   Restano 347/283/226 istanze in alta/media/bassa e la stessa sequenza di
   spegnimento, con matrici immutabili durante l'animazione.

Il cielo stellato senza pianeti, il pavimento, il numero di candele e il
panorama condiviso restano invariati. Nessuna nuova texture o file di modello:
è stato aggiornato il GLB esistente della statua. Non sono state introdotte
nuove dipendenze o richieste a servizi esterni.

## Revisione visiva

Il primo controllo ha mostrato che il basamento rimaneva poco leggibile:
è stato aggiunto il tenue rimbalzo caldo locale. Il controllo ravvicinato
ha portato anche ad allineare la base delle fiamme ai nuovi orli consumati.
La revisione include alta, bassa e inquadrature reali da smartphone verticale.
Le foto non vengono schiarite o corrette dopo l'acquisizione.

Il driver HVD acquisisce 47 fotogrammi: navata, statua, rosoni, acqua,
bassorilievi, candele a fasi, ingresso, ritorno e controllo della cantina.
Per il confronto usa le stesse pose su entrambi i commit, comprese le nuove
viste della testa e dell'appoggio. I video sono ispezioni preparate e mute;
la revisione riguarda immagini e fasi campionate, non una partita completa.

```sh
node --experimental-vm-modules tools/check_chapel.cjs
node tools/check_chapel_browser.cjs
node tools/check_chapel_monumental_browser.cjs
node tools/visual-qa/chapel.cjs --root /path/to/checkout --out /tmp/chapel-review
node tools/visual-qa/chapel-benchmark.cjs --root /path/to/checkout --quality low --out /tmp/chapel-render.json
```

La statua resta una soluzione 2,5D, con dorso semplificato. L'acqua riflette
cielo e un insieme limitato di elementi analitici; non tutta la scena.
Le geometrie della cera e dei frammenti restano semplificate. Le prestazioni
di Chromium desktop con SwiftShader non rappresentano FPS Android, memoria
GPU in byte, autonomia o comportamento termico di uno smartphone fisico.

Report, screenshot e video generati restano ignorati da Git e fuori dalla PWA.
La cache viene aggiornata con `bash tools/bump.sh` prima del commit runtime.


## Esito delle verifiche

Runtime verificato: `1ffd54f2d4f222cb736bc1d904806c14d2c9cfb2`. [Dati e file modificati](chapel-six-validation.json).
[Revisione artistica legata agli hash delle immagini](../tools/visual-qa/reviews/chapel-six-refinements.json).

Passano 47 confronti equivalenti, tutte le sei contact sheet osservate, controlli
in alta/media/bassa, ingresso/ritorno, pausa/ripresa, checkpoint, spegnimento e
reset, isolamento dei dieci preset, preparazione scene/storia, foto personali,
lifecycle Agnese e 8 test HVD. Nessun errore JavaScript rilevato nelle prove.
La cappella e la cantina si caricano interamente offline con 250 asset nella
cache aggiornata. Il report responsive è stato aperto a 390 px senza overflow.

La verifica dei pixel isola cielo, colonne, basamenti e presenza riflessa:
nel fixture medio il solo basamento modifica 37420 pixel.
Il basamento della statua appoggia al livello 12,3 m, dentro la collisione
originale dell'altare; la figura inclinata misura circa 31,6 m sopra la base.

Un test di luce ha incontrato lo sfarfallio casuale previsto dal gioco: la
misura ora forza soltanto nel fixture l'accensione delle sorgenti e ripristina
lo stato precedente. Lo sfarfallio del gioco pubblico non è stato modificato.

### Rendering: confronto sequenziale, qualità bassa

Viewport 360×800, buffer 288×640, 21 frame di preparazione e 80 intervalli rAF
per posa; narrazione e camera ferme. Chromium desktop con SwiftShader,
**non FPS di gameplay Android**. I dati della prima implementazione sono
conservati separatamente come intermedi.

| Posa | Frame medio prima → dopo | FPS prima → dopo | Draw call prima → dopo | Triangoli renderizzati prima → dopo |
| --- | --- | --- | --- | --- |
| Navata | 58,54 → 72,08 ms | 17,08 → 13,87 | 26 → 28 | 23592 → 27496 |
| Altare | 60,83 → 72,50 ms | 16,44 → 13,79 | 21 → 23 | 22680 → 26584 |
| Acqua | 61,87 → 77,91 ms | 16,16 → 12,83 | 18 → 18 | 14990 → 18606 |

Geometria residente in bassa: **25686 → 29810 triangoli**. Nessuna nuova texture e nessun nuovo file di modello; il GLB esistente cresce di 124 byte. I contatori di memoria del renderer sono riportati nel JSON e riguardano oggetti dell’intera scena, non byte GPU. I tempi software sono variabili e non dimostrano assenza di regressioni sui telefoni.

### Controllo in ordine inverso

La stessa versione è stata misurata anche prima della base, per controllare la variabilità. Nessun risultato è stato scartato.

| Posa | Frame medio base → revisione | FPS base → revisione |
| --- | --- | --- |
| Navata | 56,04 → 59,16 ms | 17,84 → 16,90 |
| Altare | 56,04 → 63,75 ms | 17,84 → 15,69 |
| Acqua | 59,79 → 60,62 ms | 16,73 → 16,50 |

Il costo aggiuntivo è reale: la geometria in bassa cresce di 4.124 triangoli e in due viste si aggiungono due draw call. In entrambe le coppie la revisione ha tempi superiori alla base, con una differenza molto variabile tra le esecuzioni. Non viene dichiarata assenza di regressioni. Il confronto non consente di ricavare gli FPS o la fluidità su Android fisico. I tempi CPU del solo invio del render e tutti gli outlier sono conservati nel JSON.
