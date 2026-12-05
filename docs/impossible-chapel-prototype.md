# Cappella impossibile — ambiente esplorabile

Nella sola versione generica, la porta di servizio del reparto conduce a una
cappella monumentale sotto il cielo cosmico. Gli originali Gemini sono arrivati nello ZIP `1796498043595.zip`:
quattro immagini diventano rilievi e sigillo, la quinta resta il riferimento di
composizione. Le immagini non sono state rigenerate. Il precedente impedimento
sugli allegati è risolto; i controlli verificano quattro texture caricate.

## Percorso e proporzioni

La porta di servizio chiusa sulla sinistra del reparto apre una deviazione
esplorabile. Il giocatore la guarda e usa APRI o E. Una breve dissolvenza nasconde
il passaggio impossibile. La stessa porta, di dimensioni umane, permette il ritorno.
Non occorre risolvere un enigma o completare la visita per proseguire nell'ospedale.

Il pavimento misura 44 × 72 m, le dieci colonne continuano geometricamente fino
a 480 m e si perdono nel cielo senza estremità visibili, le pareti
laterali 40 m. La mensa dell'altare arriva a 8,6 m, con un fondale di circa 35 m.
Il cielo riprende la stessa texture già decodificata del pianeta/portale; non
introduce una seconda copia GPU. Il tetto è assente, ma le pareti definiscono il
volume. Candele piccole e porta ordinaria sono riferimenti di scala.

Accesso rapido: `?base=1&start=cappella` oppure «cappella impossibile» nel
selettore della versione generica. Compatibile con `perf` e gli altri parametri.
Le versioni con un profilo personale mantengono le sette voci originali e non
creano geometrie, controller o texture della cappella. Un `start=cappella` su un
link personale viene ignorato e il gioco parte normalmente dal tunnel.

## Separazione dal percorso esistente

`js/events/chapel.js` gestisce preparazione, ingresso, permanenza e ritorno.
Durante la visita il tick del reparto, degli altri eventi e della narrazione è
sospeso. Camera, nebbia, gradazione, lampade, collisioni, posizione e didascalia
vengono ripristinati; i timer degli incontri non ripartono da zero. La precedente
anteprima della cantina già abbandonata non viene resuscitata al ritorno.

La storia mantiene `ward` come stanza corrente e checkpoint. Scelte, armi, note,
finali e profili non cambiano. Il Performance Monitor identifica invece la visita
come `chapel`, senza riscrivere gli ID già usati nei report precedenti. Gli
spostamenti sotto il nero sono esclusi dal campionamento della qualità dinamica;
l'algoritmo della qualità rimane quello esistente.

I materiali/texture del pavimento e della pietra sono riutilizzati. Cinque batch
opachi, un batch per la parte alta delle colonne, un'istanza per le fiammelle e
un fondale sferico; stelle in un solo Points.
Non ci sono simulazioni fisiche, nuovi modelli, post-processing o luci aggiuntive.
Le fiammelle non pulsano in modalità a movimento ridotto. La scena è preparata
insieme al reparto, prima di consentire l'ingresso.

## Artwork integrati

`js/world/chapel-art.js` contiene quattro URL locali. Le quattro nicchie riusano
un solo materiale e una sola texture. Le cornici poco profonde sono fuse nel
batch della pietra, senza nuove draw call. Lo stendardo è laterale e non copre
il volto centrale; i pannelli conservano le proporzioni originali.

| Immagine | Uso previsto |
| --- | --- |
| Cappella verticale completa | Riferimento di composizione, non parete incollata |
| Figura scheletrica seduta, orizzontale | Bassorilievo monumentale sul fondale |
| Sigillo bianco su nero | Maschera del sigillo a pavimento, rosso molto scuro |
| Statua incappucciata verticale | Quattro nicchie laterali, texture condivisa |
| Pietra con impronte giganti | Fronte della mensa dell'altare |

Preparazione ripetibile: `python3 tools/prepare_chapel_art.py ARCHIVIO.zip`.
Il processo corregge solo l'orientamento EXIF, ridimensiona mantenendo il rapporto
e codifica WebP. File, hash degli originali e dimensioni sono documentati in
`docs/chapel-art-manifest.json`. Peso totale: 312.304 byte (circa 305 KiB).
Le texture orizzontali sono 1024×506, la nicchia 512×763 e il sigillo 512×512.
Stima RGBA con mipmap: 9.008.469 byte; è un calcolo, non memoria GPU misurata.
Caricamento e preparazione GPU avvengono prima del clic sulla porta. Se un file
non arriva, il suo pannello resta nascosto anziché mostrare un rettangolo bianco.

## Revisione visiva eseguita

Horror Visual Director ha generato tre acquisizioni del prototipo; le immagini e le
contact sheet sono state aperte e osservate, senza correggerne la luminosità.
La prima aveva volumi praticamente illeggibili: corretta la gradazione usando
le luci già presenti. La seconda ha rivelato la porta coperta dal rivestimento:
spostata la porta esistente davanti alla faccia interna della parete. La terza
conferma la porta visibile e il ritorno alla stessa inquadratura del reparto.
Sono seguite due acquisizioni con gli originali: nella prima i bordi dei pannelli
apparivano come immagini applicate; nella seconda cornici in rilievo e pietra più
scura li collegano all'architettura. Il sigillo lascia visibile il pavimento.

Output locale ignorato da Git:
`tools/visual-qa/output/ancient-after-2/` — diciannove fotogrammi e tre contact sheet.
Le pose sono salvate nel manifest e ripetibili con:

```sh
node tools/visual-qa/chapel.cjs --out tools/visual-qa/output/chapel-review
```

Limiti osservati: l'architettura di base rimane regolare; nicchie e figure sono
rilievi 2.5D fissati alle pareti. La profondità scolpita e parte delle ombre sono
nell'immagine, mentre le cornici hanno volume reale. Non sono nuovi personaggi
3D. Le zone scure richiedono un controllo sui display Android. I video Playwright
sono registrazioni di ispezione; non è stata svolta una revisione dei movimenti
attraverso un filmato in tempo reale.

## Budget e verifiche

Geometria residente della cappella: **11.048 triangoli, quindici mesh e un Points**
(3.500 stelle in alta/media; 1.400 in bassa). Artwork e cornici aggiungono 590
triangoli rispetto al prototipo. Le dodici pose interne della seconda acquisizione
con artwork rilevano 7–14 draw e 9.724–11.094 triangoli totali renderizzati, includendo i pass
trasparenti e gli oggetti persistenti della camera. Sono conteggi da Chromium
desktop/SwiftShader, non FPS Android. I quattro tipi di artwork sono inclusi.

Test mirati:

```sh
node --experimental-vm-modules tools/check_chapel.cjs
node tools/check_chapel_browser.cjs
node tools/check_start_rooms.cjs
node --experimental-vm-modules tools/check_narrative_state.cjs
node --experimental-vm-modules tools/check_horror_perf.cjs
node tools/check_scene_preparation.cjs
node tools/check_story_preparation.cjs
node tools/check_cosmic_dialogue.cjs
HPM_BASE_URL=http://127.0.0.1:8000/ node tools/check_horror_perf_offline.cjs
```

Il test browser verifica accesso diretto generico a 360 px, qualità bassa, movimento
ridotto, pausa per visibilità, ripresa, ritorno touch, reingresso con E, contesto
del monitor e conservazione del checkpoint; verifica inoltre che Laya non possa
attivare la cappella via URL e non richieda i quattro file artistici. Il controllo CPU verifica anche
collisioni con colonne e basamento, catalogo dei file, budget delle cornici,
condivisione delle nicchie, errore di caricamento senza pannelli bianchi,
deduplicazione della preparazione, ripristino
della luce deformata, annullamento per transizioni esterne e suono singolo.
I test esistenti verificano checkpoint e struttura dei finali in tutti i profili.
Lo script offline include i tre nuovi moduli e un vero ingresso nella cappella
con la rete disconnessa.

Cache PWA: shell `631b800dbd`, asset `0fa9f5eebf`. I quattro WebP sono inclusi nel
precaricamento offline. La distribuzione PWA resta condivisa; il nuovo ambiente
è attivo soltanto nella generica, come richiesto. Yana, Laya, Matilde e gli altri
profili conservano il percorso e l'aspetto precedente della porta del reparto.

Su Android reale restano da misurare fluidità, memoria, temperatura, resa delle
zone scure e comodità del tragitto di circa 70 m. Nessuna garanzia di FPS viene
dedotta dai test desktop. I media e i report non entrano nella PWA o nel deploy.

La revisione delle colonne è descritta in [Colonne verso il cielo](chapel-columns-sky.md).
