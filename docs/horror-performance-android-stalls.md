# Scatti Android: preparazione degli ambienti

Intervento sul branch `fix/android-preparation-stalls`, dalla produzione
`3f69536a0b27f4cb9448345f779c6b8797f733d2`. Il report Android 1.1.0 allegato
mostra una partita normalmente fluida (116,1 FPS di cadenza rAF), con preparazioni
lunghe: cantina 13,85 s/frame massimo 6469,6 ms; magazzino 6,73 s/1986,1 ms;
folla 667 ms e piega 342,7 ms. Questi sono dati del telefono ricevuto, non del
browser di sviluppo. Le associazioni del report non identificano da sole una
funzione responsabile né il tempo GPU.

## Intervento

- `js/render/scene.js`: invii di compilazione suddivisi in gruppi di massimo
  quattro oggetti; upload di una texture per continuazione; bounding box e
  sphere preparate prima del primo disegno. La scena di compilazione conserva
  gli oggetti/luci visibili all'istante della richiesta anche dopo il ripristino
  delle anteprime. Richieste identiche condividono il lavoro; richieste diverse
  vengono accodate, senza perdere una variante. Nessun nuovo disegno nascosto,
  lettura GPU o intervento sulla qualità dinamica.
- `js/events/hall.js`: attende modelli, lampioni e decorazioni e prepara anche
  folla e sala, oltre alla foschia già preparata. Include la polvere esistente,
  che prima veniva collegata alla scena al primo aggiornamento e sfuggiva alla
  preparazione. Nessuna modifica alle pose, ai materiali o ai tempi della folla.
- `js/events/ward.js`: la cottura geometrica rimane identica e suddivisa come
  prima; evita la compilazione automatica con le luci del tunnel. Una Promise
  condivisa prepara le due configurazioni luminose effettive dell'anteprima e
  del reparto. L'obitorio non aggiunge luci: le precedenti seconda e terza
  passata hanno la stessa topologia e vengono riunite. La rimozione della
  cantina dopo sette secondi e l'attivazione della piega non introducono
  varianti fredde nei test.
- `js/events/space.js` e `js/world/giant-eye.js`: 20 mappe statiche dello spazio
  e tre tele dell'occhio vengono precalcolate dagli shader/canvas originali,
  alla risoluzione originale. I file RGBA compressi senza perdita conservano
  anche i colori dei pixel con alpha zero usati come maschere dei pianeti.
  L'occhio ricostruisce le sue tele con una sola scrittura bitmap: evita il
  replay di centinaia di comandi filtrati, conservando il percorso originale
  di arrotondamento dell'alpha. Non cambiano shader, geometrie o animazioni.
  Viene eliminata una compilazione completa duplicata dello spazio.
- `js/main.js`, `js/world/materials.js`, `js/world/decor.js`, `js/events/door.js`:
  gli asset già richiesti e l'environment devono essere pronti prima degli
  snapshot e prima di nascondere la schermata iniziale. I fallimenti dei loader
  risolvono le attese. Le mappe aggiunte vengono richieste durante l'ingresso,
  con la schermata iniziale ancora visibile; non vengono richieste durante la
  visita della cantina. Si attende anche l'iride già esistente prima di mostrare
  l'occhio, evitando la sua sostituzione con un'immagine caricata tardi.

La prova mirata con le sole tele procedurali dell'occhio sostituite da tele
vuote, esclusivamente nel test, ha eliminato il lungo blocco software ripetuto
alla successiva inizializzazione di una texture. Questa prova ha isolato il
costo del disegno differito delle tele; le tele vuote non fanno parte del gioco.
La soluzione definitiva conserva i pixel originali e non elimina l'entità.

## Copie precalcolate e compatibilità

I 23 file aggiungono 4.574.766 byte compressi (circa 4,36 MiB) al download/cache.
Le dimensioni e gli hash dei byte RGBA sono nei due manifest `*-bakes.js`.
I byte decodificati occupano circa 18,9 MiB lato JS; sono condivisi fra le
richieste. Non si aggiungono superfici o particelle alla scena né risoluzione
alle texture. Non è stato misurato un picco di memoria Android del processo.

`baked-texture.js` usa Fetch e DecompressionStream nativi, senza dipendenze.
Browser privi di decompressione nativa, file mancanti o corrotti conservano la
generazione procedurale precedente come ripiego: in quel caso il suo costo può
ricomparire. I parametri che disabilitano effetti rimangono validi; nessun
esperimento viene riattivato. Profili, checkpoint, scelte, finali, comandi,
movimento ridotto e monitor facoltativo restano condivisi e invariati.

`tools/bump.sh` aggiorna shell `2af4c751c3` e asset cache `e4f560bcca`.
La nuova asset cache è necessaria per le mappe aggiunte; usa la normale
procedura PWA e non richiede un servizio esterno.

## Verifiche

`build_space_bakes.cjs --check` confronta tutte le 20 mappe rigenerate dagli
shader originali con i file compressi e con la loro effettiva lettura GPU.
`build_eye_bakes.cjs --check` fa lo stesso per le tre tele dell'occhio. Entrambi
hanno dato zero canali GPU differenti nel browser di riferimento. Le letture
GPU sincrone appartengono solo agli strumenti di costruzione/test.

Comandi principali (server statico sulla porta scelta):

```sh
node tools/check_baked_textures.cjs
node tools/check_scene_preparation.cjs
node tools/check_critical_preparation.cjs
node tools/check_story_preparation.cjs
node tools/check_android_preparation_scope.cjs
node tools/check_horror_perf_scope.cjs
node tools/check_cosmic_direction_scope.cjs
node tools/check_narrative_scope.cjs --pwa
SPACE_BAKE_URL=http://127.0.0.1:8261/ node tools/build_space_bakes.cjs --check
SPACE_BAKE_URL=http://127.0.0.1:8261/ node tools/build_eye_bakes.cjs --check
STALL_BASE_URL=http://127.0.0.1:8261/ node tools/check_android_stalls_browser.cjs
PREP_BASE_URL=http://127.0.0.1:8261/ node tools/check_critical_preparation_browser.cjs
VISUAL_BASE_URL=http://127.0.0.1:8261/ node tools/check_visual_motion_browser.cjs
HPM_BASE_URL=http://127.0.0.1:8261/ node tools/check_horror_perf_offline.cjs
```

Le prove automatiche verificano anche loader mancanti/corrotti, ripiego sui
browser precedenti, snapshot concorrenti, geometria della piega identica bit
per bit, checkpoint/finali/personalizzazioni, monitor spento nelle partite
normali, qualità e ambito visivo invariati. Il test di primo utilizzo ritarda
un asset del tunnel e verifica che la partita attenda; controlla la prima
comparsa di folla/foschia, l'anteprima del reparto, l'ingresso, la piega e lo
spegnimento della cantina senza nuove varianti shader. I risultati ulteriori
sono registrati nel JSON accanto a questo documento.

In due esecuzioni separate dello stesso percorso software, l'episodio di
preparazione della cantina passa da 51.849 a 14.259 ms; il frame massimo da
37.791 a 3774 ms. L'invio sincrono di compilazione più lungo passa da 225,1 a
32,5 ms. Questi tempi sono di Chromium/SwiftShader e risentono di driver,
compilazione e carico della macchina: non sono FPS Android né una percentuale
di miglioramento promettibile al telefono. Restano operazioni indivisibili
del browser/driver e non si dichiara eliminato ogni possibile scatto.

Sul dispositivo reale aggiornare la PWA, attivare **registra prestazioni** e
ripetere lo stesso percorso e qualità: tunnel, folla, cantina, reparto,
obitorio, magazzino e torre. Esportare un nuovo JSON per confrontare soprattutto
durata delle transizioni e frame massimi. Verificare anche la seconda visita,
l'avvio da checkpoint e la sessione offline.

Esito delle verifiche: superati i 16 controlli automatici nel JSON, i due
confronti GPU e i quattro harness browser (primo utilizzo, preparazione
critica, movimento durante la piega, PWA offline). Nessun errore JavaScript
o HTTP rimasto nelle prove di gioco. La PWA contiene tutti i 227 asset,
incluse le 23 mappe; la sessione offline usa le 20 mappe decodificate,
con movimento ridotto, monitor opzionale e ingresso diretto nella torre.
Anteprima della torre e successivo spegnimento del magazzino: zero nuovi
programmi e zero nuove texture nei test. Nessun fallimento aperto nei
controlli di questo intervento. La prova su Android reale resta necessaria.
