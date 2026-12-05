# Cappella impossibile — prototipo giocabile

Stato: branch di sviluppo, **non pubblicato**. Il collegamento e la visita sono
funzionanti; la revisione artistica finale è bloccata dai file delle immagini.
Le cinque anteprime Gemini sono visibili nella conversazione ma non sono file
leggibili nel workspace. Non vengono inventate sostituzioni né richiesti URL
inesistenti. Servono gli originali come allegati o ZIP prima della pubblicazione.

## Percorso e proporzioni

La porta di servizio chiusa sulla sinistra del reparto apre una deviazione
esplorabile. Il giocatore la guarda e usa APRI o E. Una breve dissolvenza nasconde
il passaggio impossibile. La stessa porta, di dimensioni umane, permette il ritorno.
Non occorre risolvere un enigma o completare la visita per proseguire nell'ospedale.

Il pavimento misura 44 × 72 m, le dieci colonne raggiungono 96 m, le pareti
laterali 40 m. La mensa dell'altare arriva a 8,6 m, con un fondale di circa 35 m.
Il cielo riprende la stessa texture già decodificata del pianeta/portale; non
introduce una seconda copia GPU. Il tetto è assente, ma le pareti definiscono il
volume. Candele piccole e porta ordinaria sono riferimenti di scala.

Accesso rapido su questo branch: `?start=cappella` oppure «cappella impossibile»
nel selettore degli ambienti. Compatibile con `per`, `perf` e gli altri parametri.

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
statici, un'istanza per le fiammelle e un fondale sferico; stelle in un solo Points.
Non ci sono simulazioni fisiche, nuovi modelli, post-processing o luci aggiuntive.
Le fiammelle non pulsano in modalità a movimento ridotto. La scena è preparata
insieme al reparto, prima di consentire l'ingresso.

## Pannelli da completare

`js/world/chapel-art.js` contiene quattro URL intenzionalmente nulli:

| Immagine | Uso previsto |
| --- | --- |
| Cappella verticale completa | Riferimento di composizione, non parete incollata |
| Figura scheletrica seduta, orizzontale | Bassorilievo monumentale sul fondale |
| Sigillo bianco su nero | Maschera del sigillo a pavimento, rosso molto scuro |
| Statua incappucciata verticale | Quattro nicchie laterali, texture condivisa |
| Pietra con impronte giganti | Fronte della mensa dell'altare |

Quando arrivano i file: ottimizzare dimensioni e WebP, verificare bordi e
prospettiva dalle pose salvate, impostare gli URL, aggiornare la cache con
`bash tools/bump.sh`, ripetere acquisizione e test offline. Nessun caricamento
deve iniziare al momento del clic sulla porta.

## Revisione visiva eseguita

Horror Visual Director ha generato tre acquisizioni distinte; le immagini e le
contact sheet sono state aperte e osservate, senza correggerne la luminosità.
La prima aveva volumi praticamente illeggibili: corretta la gradazione usando
le luci già presenti. La seconda ha rivelato la porta coperta dal rivestimento:
spostata la porta esistente davanti alla faccia interna della parete. La terza
conferma la porta visibile e il ritorno alla stessa inquadratura del reparto.

Output locale ignorato da Git:
`tools/visual-qa/output/chapel-prototype-3/` — nove fotogrammi e tre contact sheet.
Le pose sono salvate nel manifest e ripetibili con:

```sh
node tools/visual-qa/chapel.cjs --out tools/visual-qa/output/chapel-review
```

Limiti osservati: grandi superfici ancora spoglie; fondale dell'altare molto
regolare; assenza degli elementi demoniaci illustrati. Il prototipo verifica
spazio, navigazione e scala, non soddisfa ancora la direzione artistica finale.
Non viene assegnato un voto a un ambiente con i pannelli mancanti. I video
Playwright sono registrazioni di ispezione; non è stata svolta una revisione
dei movimenti attraverso un filmato in tempo reale.

## Budget e verifiche

Geometria residente della cappella: **10.458 triangoli, sette mesh e un Points**
(3.500 stelle in alta/media; 1.400 in bassa). Le sette pose della terza acquisizione
rilevano 6–10 draw e 9.146–10.510 triangoli totali renderizzati, includendo i pass
trasparenti e gli oggetti persistenti della camera. Sono conteggi da Chromium
desktop/SwiftShader, non FPS Android. I quattro pannelli finali non sono inclusi.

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

Il test browser verifica accesso diretto Laya a 360 px, qualità bassa, movimento
ridotto, pausa per visibilità, ripresa, ritorno touch, reingresso con E, contesto
del monitor e conservazione del checkpoint. Il controllo CPU verifica anche
collisioni con colonne e basamento, deduplicazione della preparazione, ripristino
della luce deformata, annullamento per transizioni esterne e suono singolo.
I test esistenti verificano checkpoint e struttura dei finali in tutti i profili.
Lo script offline include i tre nuovi moduli e un vero ingresso nella cappella
con la rete disconnessa.

Su Android reale restano da misurare fluidità, memoria, temperatura, resa delle
zone scure e comodità del tragitto di circa 70 m. Nessuna garanzia di FPS viene
dedotta dai test desktop. I media e i report non entrano nella PWA o nel deploy.
