# Colonne verso il cielo e pietra antica

Intervento limitato alla cappella della versione generica. Le personalizzate,
gli altri ambienti, le scelte, i controlli, le luci e la qualità dinamica non cambiano.

Le vecchie colonne terminavano a 96 m con una superficie circolare visibile contro
le stelle. I nuovi fusti sono aperti, proseguono fino a 480 m e perdono opacità
gradualmente tra 96 e 190 m. La dissolvenza avviene prima del limite della camera
esistente (240 m) e non richiede una nuova nebbia o un secondo cielo.

Le estremità opache sono rimosse; i vertici RGBA della sola parte alta controllano
la dissolvenza. La sezione inferiore, fino a 74 m, resta nel batch opaco della
pietra. Una sola mesh aggiuntiva riunisce le parti alte delle dieci colonne.
Condivide la texture già caricata, usa alpha blending normale e non scrive nella
profondità. Il cielo e le stelle emergono attraverso la sfumatura alta.

Per l'aspetto antico: scanalature erose, giunti smussati a quote irregolari al
posto delle sei fasce ripetute, piccoli scostamenti del profilo, bordi consumati
sui basamenti e variazioni terrose con macchie scure al piede. Sono geometria e
colori dei vertici preparati una sola volta. Nessuna simulazione, rumore animato,
texture nuova o nuova operazione nel tick delle colonne. Movimento ridotto
rispettato: il nuovo effetto è interamente statico.

## Confronto visivo

Horror Visual Director: prima, prima revisione e seconda revisione in
`tools/visual-qa/output/ancient-{before,after-1,after-2}` (media ignorati da Git).
Diciannove pose confrontabili, incluse tre viste verso l'alto da ingresso,
centro e altare, e due dettagli a distanza ravvicinata della pietra. Sono state
osservate le contact sheet e le immagini originali del cielo e dei basamenti.
Non viene dichiarata l'osservazione di un filmato in tempo reale.

La prima revisione elimina i tappi visibili. Nella seconda le scanalature sono
più profonde per conservare la lettura della pietra antica nelle viste lontane.
Non sono stati applicati filtri di luminosità alle immagini di verifica.

Budget prima/dopo, nelle stesse pose e con gli stessi parametri:

| Metrica | Prima | Dopo |
| --- | ---: | ---: |
| Triangoli residenti della cappella | 11.048 | 11.048 |
| Mesh della cappella | 14 | 15 |
| Texture residenti nel test completo | 148 | 148 |
| Programmi shader nel test completo | 76 | 77 |
| Draw call in visita | riferimento | +1 nelle viste delle parti alte; uguali guardando il pavimento |

I giunti della pietra compensano la geometria eliminata con le vecchie fasce e
i tappi. Nelle tre viste basse che escludono la parte alta si disegnano 960
triangoli in meno. Nessun nuovo download; asset cache invariata `0fa9f5eebf`.
Questi sono conteggi di Chromium desktop/SwiftShader, non FPS Android.

## Verifiche

- `check_chapel.cjs`: file e geometrie, RGBA entro 0–1, giunzione opaca, parte alta
  invisibile, assenza di tappi, texture condivisa, budget, collisioni, ciclo di visita.
- `check_chapel_browser.cjs`: generica a 360 px, qualità bassa e movimento ridotto,
  pausa/ripresa, ritorno/reingresso e nessuna cappella/artwork richiesti da Laya.
- Preparazione delle scene, menu e stato narrativo/checkpoint/finali con i test
  esistenti. PWA offline verificata con i moduli della nuova shell.

Il primo test offline segnalava rilievi mancanti perché l'attesa asincrona del
test restituiva prima del completamento della cache. Riprodotto con un predicato
che risolve `false` e termina immediatamente nel runtime Playwright disponibile.
Il test ora attende esplicitamente il booleano e verifica tutti i 231 asset prima
di disconnettere la rete. La ripetizione completa passa con quattro rilievi caricati.
Non è stato modificato il comportamento del service worker per questa correzione.

Restano da misurare fluidità, temperatura e resa delle zone scure su Android reale.
