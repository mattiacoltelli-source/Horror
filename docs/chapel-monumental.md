# Cappella Impossibile: revisione monumentale

Aggiornamento successivo: [sei rifiniture di statua, luce, rilievi, acqua, vetri e cera](chapel-six-refinements.md).
Le misure sotto documentano la prima pubblicazione monumentale; la nuova
validazione è separata per mantenere confrontabili i risultati storici.

Solo versione generica: `?base=1&start=cappella`. Anche il nuovo bassorilievo
della cantina è riservato alla generica. Le personalizzate conservano gli
ambienti precedenti, le foto, i dialoghi e i finali. La cappella resta un annesso
facoltativo del reparto: nessun cambiamento alla progressione narrativa.

## Composizione

- Custode in pietra alto 31,8 m sopra l'altare. La figura intera fornita in
  `zik.zip` conserva volto, mani e drappeggio su un rilievo curvo con sagoma
  ritagliata in geometria, profondità delle mani e del naso, e mantello
  posteriore chiuso. È una scultura 2,5D, con proporzioni umane e volume
  laterale; non è una scansione anatomica. Su richiesta dell'utente la
  statua non si muove: nessun controllo dello sguardo, mixer, timer o animazione.
- Due rosoni diversi, tra le colonne. Il guscio dei muri contiene aperture
  reali; alcuni settori della vetrata sono assenti e lasciano vedere il cielo.
  Anelli e montanti hanno spessore. Deboli frammenti di luce colorata sul
  pavimento sono simulati in un unico batch.
- Tre zone di acqua bassa con rive irregolari sfumate: si vedono ancora le
  lastre. Lo shader riusa il panorama celeste, interseca un numero limitato di
  cilindri per le colonne e simula due riflessi caldi delle luci esistenti.
  Una sola pozza include una presenza visibile esclusivamente nel riflesso.
- 347 candele in alta, gruppi più piccoli in media/bassa. Cera e fiamme usano
  instancing; matrici statiche, variazioni indipendenti in shader. Entrando
  nella zona dell'altare si spegne un'onda di gruppi esterni. I due gruppi che
  corrispondono alle luci reali e le candele sul piano restano accesi.
- Bassorilievi con bordi in pietra, profondità reale, normal map e AO: crepa
  trattenuta dalle mani sull'altare, volti erosi su parete e colonna. Il
  bassorilievo originale appare anche nella cantina, ad altezza umana.

Rimangono il cielo senza pianeti e senza soffitto, le colonne alte 480 m che
svaniscono nel cielo, il pavimento già approvato, la luce ambiente 0,75 e il pool
di due sorgenti calde. Nessuna nuova luce o ombra dinamica; nessun nuovo passaggio
di post-processing, motore o dipendenza del gioco.

## Risorse e qualità

[`prepare_chapel_monumental.py`](../tools/prepare_chapel_monumental.py) prepara
offline geometrie, LOD, WebP e mappe tecniche. Il JPG originale di `zik.zip`
fornisce l'intera statua; quello di `zippoo.zip` il rilievo con le mani. Il
rosone è un atlante generato offline.
Le vecchie immagini della cappella continuano a essere usate.
[`chapel-monumental-assets.json`](chapel-monumental-assets.json) registra hash,
dimensioni e provenienza degli asset distribuiti. Originali e prove restano
fuori dal versionamento.

```sh
python3 tools/prepare_chapel_monumental.py \
  --hands /path/bassorilievo.jpg --figure /path/statua-intera.jpg --rose /path/rosoni.png
```

La sagoma è stata disegnata per l'originale 832×1248 di `zik.zip`: un'immagine
diversa richiede l'adattamento dei contorni, non il semplice cambio del file.

Tutte le risorse sono attese dalla preparazione già esistente delle scene.
Nessun caricamento parte all'avvicinarsi alla statua, alle pareti o all'acqua.
Il rilievo frontale della figura ha due LOD; quello inutilizzato viene rimosso prima
della preparazione GPU. Geometria/materiali dei bassorilievi sono condivisi.
La qualità bassa usa 226 candele con corpo semplificato, rosoni meno suddivisi,
rilievi con luce diffusa e la statua con illuminazione precalcolata nei vertici.
In bassa tutta la statua usa questa luce fissa. La media conserva normal
map e luce diffusa; l'alta conserva i materiali PBR. Nell'acqua bassa bastano due
intersezioni per le colonne riflesse, invece di quattro.

Il controller dinamico esistente non cambia. Quando attiva il suo taglio del
dettaglio, la cappella riduce il numero di istanze e le intersezioni dei riflessi
tramite conteggi/uniformi, senza caricamenti o ricompilazioni shader. Un
ordinamento delle istanze mantiene candele in tutti i gruppi. Le increspature e
il tremolio si fermano con movimento ridotto; pausa e uscita fermano gli
aggiornamenti. Ogni ingresso reimposta l'onda di spegnimento.

## Ripetere la verifica

```sh
node --experimental-vm-modules tools/check_chapel.cjs
node tools/check_chapel_browser.cjs
node tools/check_chapel_monumental_browser.cjs
node tools/visual-qa/chapel.cjs --out tools/visual-qa/output/chapel-review
node tools/visual-qa/chapel.cjs --quality low --shot chapel-altar --out /tmp/chapel-low-view
node tools/visual-qa/chapel-benchmark.cjs --quality low --out /tmp/chapel-low.json
```

Il benchmark usa 360×800, rapporto pixel fisso della qualità scelta, tre pose,
21 frame di preparazione e 80 intervalli rAF misurati per posa. La narrazione
è ferma; si misura un ciclo di rendering della scena, non una partita completa.
`cpuSubmissionMs` misura la sola chiamata JavaScript di render, senza attesa
sincrona della GPU. Eseguire i due commit in sequenza sulla stessa macchina,
senza altri browser di acquisizione attivi. Non confrontare una posa con una
camera o una risoluzione diversa.

Le acquisizioni HVD includono navata, altare, volto, viste diagonali, rosoni,
rilievi, acqua e fasi dello spegnimento. Le prove intermedie sono conservate
separatamente: il primo modello combinato è stato scartato, il raccordo del
cappuccio è stato corretto, le finestre spostate fuori dall'asse delle colonne
e le rive dell'acqua sfumate. Le immagini non ricevono correzioni di esposizione.
Il driver registra profilo, qualità, risoluzione e hash del codice di
acquisizione: `tools/visual-qa/compare.py` rifiuta confronti non equivalenti.

## Limiti diagnostici e visivi

Le misure sono di Chromium desktop con SwiftShader. Non sono FPS Android né
una misura di temperatura, autonomia, memoria GPU in byte o comportamento su
un display OLED reale. `renderer.info.memory` conta geometrie e texture.

I riflessi sono approssimati: non riproducono ogni oggetto della stanza e non
riflettono il giocatore. La statua conserva la luce diffusa presente nell'immagine
originale: le viste frontali sono più dettagliate del dorso. Le mappe di
profondità/normal/AO dei bassorilievi sono stime
conservative dalla luminanza, non dati fotogrammetrici. La prova dei profili
controlla menu e isolamento delle risorse; non ripete dieci partite complete.

I report/video generati sono ignorati da Git e non entrano nella PWA. La shell
e l'elenco degli asset vengono aggiornati con `bash tools/bump.sh` prima del
commit, così anche la versione installata può ricevere la modifica.


## Esito della revisione del 10 dicembre 2026

Il runtime verificato è `9fdcead67eb35394bb5db993b665f3f9d8f38b5d`;
la base pubblica del confronto è `30ae7f6`. Le successive modifiche di report
non cambiano il runtime. [Risultati, dati misurati e file modificati](chapel-monumental-validation.json)
e [valutazione artistica con hash delle evidenze](../tools/visual-qa/reviews/chapel-monumental.json).

Sono stati acquisiti e confrontati 47 fotogrammi equivalenti. Osservate tutte
le sei contact sheet e selezionati originali, comprese viste frontali e oblique
della figura intera e la sequenza campionata delle candele. Voto soggettivo della
sola cappella: **74/100**. Il limite visivo principale è il riflesso semplificato
dei basamenti; le raffigurazioni dei rosoni rimangono molto scure.

Superati: geometrie/collisioni/lifecycle, preparazione scene e storia, foto dei
profili, lifecycle Agnese, 8 test HVD, browser bassa/media/alta, pausa/ripresa,
ingresso/ritorno/checkpoint, reset e spegnimento, isolamento dei dieci preset e
PWA con 250 asset e nuova cappella/cantina interamente offline. Nessun errore
JavaScript rilevato nelle prove. Il report HTML è stato aperto e verificato
anche a 390 px, senza overflow orizzontale.

### Rendering: confronto sequenziale, qualità bassa

Viewport 360×800, buffer 288×640, Chromium/SwiftShader, narrazione ferma,
21 frame di preparazione e 80 intervalli misurati per posa. Questi sono FPS del
ciclo di render software desktop, **non FPS di gameplay Android**.

| Posa | Frame medio prima → dopo | FPS prima → dopo | Draw call prima → dopo | Triangoli renderizzati prima → dopo |
| --- | --- | --- | --- | --- |
| Navata | 58,75 → 60,00 ms | 17,02 → 16,67 | 18 → 26 | 11.474 → 23.592 |
| Altare | 59,17 → 61,67 ms | 16,90 → 16,22 | 16 → 21 | 11.470 → 22.680 |
| Acqua | 64,58 → 60,83 ms | 15,48 → 16,44 | 14 → 18 | 9.710 → 14.990 |

Geometria residente della cappella in bassa: **11.444 → 25.686 triangoli**;
mesh 22 → 38. Nello stesso fixture i contatori del renderer passano da 194 a
200 texture e da 211–213 a 220–224 geometrie; sono contatori dell'intera scena,
non byte di memoria GPU. Gli undici nuovi asset occupano **1.126.470 byte** su
disco. La statua usa 13.056 triangoli in alta e 5.568 in bassa.

L'invio CPU mediano del render è 0,5–0,7 ms. Gli outlier sono conservati: nel
confronto accoppiato il massimo è 39 ms prima e 33 ms dopo. Una precedente
misura dello stesso candidato aveva frame medi 64,79/72,29/62,71 ms; il nuovo
confronto sequenziale è stato eseguito per questa variabilità, senza scartare
la prima misura. I dati non dimostrano un miglioramento prestazionale né
assenza di regressioni su Android. Il costo grafico aggiuntivo è reale;
servono i dispositivi fisici per verificare fluidità e throttling.

La prima prova del modello mostrava maniche artificiali e un raccordo incoerente
con il ritratto. Il JPG della figura intera ha corretto entrambi, riducendo anche
geometria e dimensione del modello. Tutti i media pesanti restano ignorati da Git.
