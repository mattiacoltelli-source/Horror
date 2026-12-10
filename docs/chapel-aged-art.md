# Cappella: affreschi, superfici antiche e cielo del pianeta

Solo versione generica: `?base=1&start=cappella`. Le versioni personalizzate
mantengono sette ambienti e non costruiscono la cappella. Trama, personaggi,
movimento, illuminazione degli altri ambienti, qualità dinamica e conclusioni
non cambiano.

## Materiali e composizione

Dagli ZIP forniti sono stati preparati pavimento a lastre consumate, maschera
di fuliggine, affresco del santo, processione, affresco cosmico, rilievo dei volti
e porta scolpita. La pietra è stata successivamente sostituita come descritto
sotto. Gli affreschi conservano il contenuto originale; l'elaborazione offline
cambia dimensioni/formato e converte la maschera in grigio. SHA256, provenienza, dimensioni e byte sono nel manifest.

Gli affreschi laterali usano il bordo consumato già disponibile nel gioco.
Il santo viene inquadrato tramite UV per limitare la porzione fotografica del
pilastro; la processione rimane un dipinto, compreso l'altare raffigurato.
Il rilievo dei volti ha una cornice bassa in pietra unita al batch esistente.
La nuova immagine decora la porta umana già funzionante: nessun nuovo passaggio.
La maschera bianca alimenta l'alfa di sporco **scuro**, con opacità 0,27, in sei
zone irregolari riunite in una mesh statica. Non produce fulmini o luci bianche.

Del secondo ZIP sono tenuti in riserva il fregio stretto e l'altra pietra, per
non sovraccaricare la composizione. Lo stendardo JPEG contiene uno sfondo a
scacchi incorporato: non è un'immagine con trasparenza e non viene pubblicato.

## Pietra di muri e colonne

La precedente superficie verde maculata è sostituita da blocchi grigi consumati,
con giunti sottili, bordi erosi e patina discreta. Fonte: la texture CC0 già nella
libreria `tex-lib/large_sandstone_blocks.jpg` (Poly Haven), rielaborata offline
con imagegen per rimuovere cornici ripetute e maculature. Nessun servizio usato
dal gioco. Il PNG approvato rimane fuori dal versionamento; si distribuisce solo
il WebP 512×512 ottimizzato, con provenienza e hash nel manifest.

Una sola texture condivisa, `ashlar-stone.webp`, 32.396 byte invece di 96.110.
Il nome nuovo evita che la cache HTTP riutilizzi la superficie rifiutata. Scala di ripetizione
sulla pietra a 6 m; un giro completo di UV sui fusti evita il salto alla chiusura
delle colonne. I colori sono neutri, senza il precedente riflesso verdastro.
Il pavimento mantiene scala 2,5 m, stessa immagine, geometria, normali, UV,
colori dei vertici e colore del materiale, verificati con un hash prima/dopo.
Cielo, illuminazione, murales, movimenti e personalizzate non cambiano.

Confrontati due materiali disponibili e l'originale in 15 viste, quindi corretta
la fascia decorativa ripetitiva del candidato migliore. Verifica definitiva in
`tools/visual-qa/output/chapel-ashlar-final`, ignorata da Git: 29 pose, stesso
budget e stesse draw call del riferimento illuminato. Nessuna nuova mappa,
luce, geometria, variante shader o operazione nel tick.

## Cielo condiviso

La cappella riusa il panorama, l'atlante 1024×512 e le stelle del pianeta
esterno raggiunto dal tunnel. Su richiesta dell'utente, i dischi planetari sono
esclusi dalla cappella; restano sei nebulose in alta/media e tre in bassa.
Nessun nuovo download o duplicato GPU dell'atlante celeste. I materiali hanno
colori indipendenti: lo sfarfallio/blackout del pianeta non spegne la cappella.

Una rotazione fissa porta i corpi celesti sopra i muri di 40 m. La sfera resta
alla distanza già prevista per la cappella e i dettagli sono scalati insieme
oltre la muratura. Il cielo trasla con la camera ma non ruota con lo sguardo;
le pareti e le colonne mantengono l'occlusione. La piccola geometria locale usa
un intervallo di disegno che include solo le nebulose: i quattro pianeti del
paesaggio esterno restano invariati. Nessun nuovo asset o lavoro per frame.
Le colonne aperte e sfumate verso il cielo restano quelle della revisione #97.

## Leggibilità della cappella

Il fondo e l'altare erano troppo scuri anche nelle immagini originali del
renderer. Confrontati con HVD il valore precedente e due livelli di riempimento,
in sei pose identiche, senza modifiche all'esposizione delle immagini.

Il bilanciamento finale richiesto dall'utente privilegia l'ombra, con poche
zone più illuminate. La luce emisferica scende a 0,75; restano i colori del
rimbalzo e la foschia 0,0065. Torcia, cielo e materiali non cambiano.

Le due luci puntiformi già disponibili restano fisse sui gruppi di candele
all'ingresso e davanti all'altare, con tinta calda e intensità locale maggiore.
La scelta di due sorgenti fisse evita che il chiarore dell'altare si accenda
soltanto avvicinandosi. Cinque candele sono spostate dal lato destro a fianco del
percorso centrale, davanti alla piattaforma dell'altare: restano **25 in totale**.
Le posizioni dei gruppi e delle luci sono definite insieme nel modulo della
cappella. Nessuna luce aggiunta e nessuna nuova ombra dinamica.

La torcia rende leggibile la zona puntata; il resto delle grandi superfici resta
prevalentemente nascosto. Il ritorno ripristina lo snapshot del reparto, inclusi
colore e intensità ambiente, lampade e foschia. Lo verificano i test di ciclo di
visita. I test verificano anche la corrispondenza tra sorgenti e candele reali,
il limite di due luci e la presenza di luce calda sull'altare con la torcia spenta.
Le letture GPU usate dal test non vengono eseguite nel gioco.

Studi precedenti in `chapel-light-study`, `chapel-readable-light` e
`chapel-darker-balance`; le ultime due revisioni in
`tools/visual-qa/output/chapel-local-light` e `chapel-local-light-final`.
Tutti i media sono ignorati da Git. Il budget residente e i programmi shader
restano gli stessi; sono riutilizzati pool delle luci e batch delle candele.

## Budget osservato

Budget della revisione #98, prima dell’esclusione dei dischi planetari,
Horror Visual Director, pose equivalenti, Chromium desktop/SwiftShader:

| Metrica | Produzione precedente | Aggiornamento |
| --- | ---: | ---: |
| Triangoli residenti nella cappella | 11.048 | 11.462 |
| Mesh della cappella | 15 | 22 |
| Punti stellari | 3.500 | 3.500 |
| Geometrie nel renderer completo | 71 | 76 |
| Texture nel renderer completo | 148 | 157 |
| Programmi shader nel renderer completo | 77 | 79 |
| Draw call nelle 22 pose interne comuni | riferimento | +2 / +3 |
| Draw call nel reparto prima e dopo la visita | 9 | 9 |

Gli otto nuovi file occupano **874.870 byte**; la decodifica RGBA con mipmap
è stimata in **18.251.776 byte** (17,41 MiB). È una stima del contenuto delle
immagini, non una lettura della memoria GPU. Il contatore delle texture include
anche la maschera dei bordi già presente, ora preparata per questi affreschi.

Nessuna nuova simulazione o operazione nel tick: superfici, usura e dipinti sono
statici. Una sola mesh per la fuliggine e una per i dettagli celesti. Le risorse
vengono attese e preparate prima dell'ingresso. Un'immagine decorativa mancante
si nasconde; una superficie mancante riprende la mappa originale. Non sono stati
misurati FPS, temperatura o stabilità della memoria su Android fisico.

## Verifica ripetibile

```sh
node --experimental-vm-modules tools/check_chapel.cjs
node tools/check_chapel_browser.cjs
node --experimental-vm-modules tools/check_cosmic_landscape.cjs
node tools/visual-qa/chapel.cjs --out tools/visual-qa/output/chapel-review
# Con un server locale della repository già attivo:
HPM_BASE_URL=http://127.0.0.1:8242/ node tools/check_horror_perf_offline.cjs
```

Per rigenerare gli asset con Pillow già disponibile:

```sh
python3 tools/prepare_chapel_aged_art.py /percorso/1796508012739.zip '/percorso/zip H..zip' --stone-source /percorso/pietra-approvata.png
bash tools/bump.sh
```

Acquisizioni ignorate da Git in `tools/visual-qa/output/aged-before`,
`aged-after-1`, `aged-final` e `aged-sky-final`. La verifica finale contiene 29
pose e quattro contact sheet, osservate senza correzioni di luminosità.
Si tratta di ispezione controllata con la vera camera e le vere luci, non di una
partita completa o di una registrazione valutata in tempo reale.

Restano limiti propri del 2,5D: profondità dei rilievi dipinta e prospettiva
fotografica di alcuni originali. La revisione di leggibilità rende visibili anche i rilievi lontani, mantenendo
le zone più scure e il dettaglio ravvicinato della torcia.

I test coprono caricamento/fallback, condivisione delle risorse celesti senza
modificare il pianeta, collisioni, sospensione e ripristino del reparto,
checkpoint, pausa, touch/tastiera e la generica a 360 px in qualità bassa con
movimento ridotto. Il controllo GPU presente **solo nel test** conferma che la
parete nasconde il cielo: zero pixel modificati contro 3.648 nel controllo
negativo che disabilita temporaneamente la profondità. Nessuna lettura GPU è
stata aggiunta al gioco.

I test di preparazione, menu, stato narrativo/finali nei profili e performance
monitor passano. Il test del pianeta aveva una vecchia asserzione sull'intera
cartella asset, precedente agli aggiornamenti approvati di Agnese e cappella:
sono esclusi soltanto quei due percorsi; rimane il confronto originale su tutti
gli altri asset, controlli, renderer, terreno e lava.

Esclusione dei pianeti: test CPU in alta/bassa sul batch originale e sul suo
intervallo di disegno locale; ispezione HVD in
`tools/visual-qa/output/chapel-no-planets` (ignorata da Git). Il panorama, le
stelle, gli orientamenti, i colori e le UV delle nebulose non cambiano.

Cache aggiornata: shell `a7d1b98b37`, asset `ea7959fa77`. I media di verifica
restano fuori da Git e dagli elenchi PWA. PWA offline verificata dopo il precache completo di 239 asset: nove immagini
decorative e tre superfici della cappella caricate senza rete, nessun errore.
Esito offline e contatori completi:
`chapel-aged-art-validation.json`.
