# La cappella dopo Agnese

Nella versione generica la Cappella Impossibile sostituisce l'epilogo all'aperto.
Dopo l'attacco finale di Agnese il giocatore si ritrova nella navata, sotto lo
stesso cielo, con movimento e visuale liberi. Arma, torcia e indicatore non lo
seguono. La porta del reparto non apre più la cappella durante il percorso.

La visita non ha scadenza. Davanti alla base dell'altare, guardandolo, compare
**OLTRE**. Solo una pressione su questo pulsante (o E da tastiera) conclude il
gioco. Avvicinarsi, voltarsi o aspettare non basta. I testi dei finali e le
scelte precedenti rimangono conservati; anche il percorso alternativo generico
raggiunge questa destinazione. Le versioni personalizzate mantengono il proprio
epilogo.

`?base=1&start=cappella` e `?base=1&start=epilogo` mostrano il nuovo finale;
`turned=1` seleziona il testo B nelle scorciatoie. Il checkpoint della stanza
precedente è conservato. Il menu continua a offrire l'accesso diretto alla
cappella per l'ispezione.

La geometria e gli effetti artistici restano quelli già preparati. Nessun nuovo
asset, luce, render target o effetto per frame. Il controller prepara la
cappella durante l'avvio, anche con ingresso diretto nella torre; l'attacco non
innesca download o una nuova schermata di caricamento. La vecchia scena esterna
non viene costruita nella versione generica. Il controller reversibile rimane
disponibile agli strumenti di ispezione per confrontare le acquisizioni.

## Verifica riproducibile

```sh
node --experimental-vm-modules tools/check_chapel.cjs
node --experimental-vm-modules tools/check_narrative_state.cjs
node --experimental-vm-modules tools/check_epilogue.cjs
node tools/check_chapel_epilogue_browser.cjs
node tools/check_chapel_browser.cjs
```

Il test del confronto percorre torre, combattimento e attacco reale del gioco
con pistola, senza arma e con ascia; verifica il passaggio, le interfacce
nascoste, movimento, checkpoint, assenza di download della cappella alla morte,
due minuti simulati all'altare senza conclusione e conferma via touch/tastiera.
Le acquisizioni verticali restano in `/tmp/horror-chapel-epilogue`, fuori dal
sito e da Git. Chromium software con emulazione mobile, senza misure FPS Android.
