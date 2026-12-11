# La cappella dopo Agnese

In tutte le versioni, generica e personalizzate, la Cappella Impossibile
sostituisce l'epilogo all'aperto.
Dopo l'attacco finale di Agnese il giocatore si ritrova nella navata, sotto lo
stesso cielo, con movimento e visuale liberi. Arma, torcia e indicatore non lo
seguono. La porta del reparto non apre più la cappella durante il percorso.

La visita non ha scadenza. Al centro del simbolo rosso sul pavimento compare
**ASCENDI**, indipendentemente dalla direzione dello sguardo. Premendolo (o E)
si sale verso il Sole Nero, si attraversa il nucleo e si arriva in una breve
visione cosmica, prima della conclusione. Non c'è più un pulsante all'altare.
Avvicinarsi o aspettare non attiva la sequenza. Testi dei finali, scelte e
personalizzazioni rimangono conservati.
[Realizzazione e prove del passaggio](chapel-ascent.md).

`?start=cappella` e `?start=epilogo` mostrano il nuovo finale anche con `per=...`;
`turned=1` seleziona il testo B nelle scorciatoie. Il checkpoint della stanza
precedente è conservato. Il menu continua a offrire l'accesso diretto alla
cappella per l'ispezione.

La geometria e gli effetti artistici restano quelli già preparati. Nessun nuovo
asset, luce o render target. Il passaggio aggiorna soltanto posa, campo visivo,
dissolvenza e colore del simbolo, riusando le risorse della cappella. Il controller
prepara la cappella durante l'avvio, anche con ingresso diretto nella torre; l'attacco non
innesca download o una nuova schermata di caricamento. La vecchia scena esterna
non viene costruita in nessuna versione. Il controller reversibile rimane
disponibile agli strumenti di ispezione per confrontare le acquisizioni.

## Verifica riproducibile

```sh
node --experimental-vm-modules tools/check_chapel.cjs
node --experimental-vm-modules tools/check_narrative_state.cjs
node tools/check_chapel_epilogue_browser.cjs
node tools/check_chapel_versions_browser.cjs
node tools/check_chapel_browser.cjs
node tools/check_chapel_ascent_browser.cjs
```

Il test del confronto percorre torre, combattimento e attacco reale del gioco
con pistola, senza arma e con ascia; verifica il passaggio, le interfacce
nascoste, movimento, checkpoint, assenza di download della cappella alla morte,
due minuti simulati senza conclusione e attivazione del simbolo via touch/tastiera.
Le acquisizioni verticali restano in `/tmp/horror-chapel-epilogue`, fuori dal
sito e da Git. Chromium software con emulazione mobile, senza misure FPS Android.

## Tutte le versioni

La creazione della cappella, la preparazione prima della partita e la scelta
del controller finale sono comuni a tutti i profili. `main.js` non importa né
costruisce più il controller della vecchia scena all'aperto. La geometria della
cappella e il viaggio nel Sole Nero non cambiano da un profilo all'altro.

Il controllo `check_chapel_versions_browser.cjs` percorre il finale completo
per tutti i nove preset, l'alias `mati`, la versione senza nome e due nomi
liberi, uno maschile e uno femminile. Alterna A/B e le scorciatoie cappella/epilogo;
verifica nome, genere, testo finale, checkpoint e assenza di download al rito.
Yana e Steve attraversano inoltre il vero combattimento e l'attacco di Agnese.
La prova PWA offline usa ora la cappella di un profilo personalizzato.

Il vecchio modulo esterno rimane archiviato, con il suo test isolato
`check_epilogue.cjs`; non è più un percorso selezionabile dal gioco. L'entry
point browser `check_epilogue_browser.cjs` esegue il controllo dei finali attuali.

Verifica dell'estensione: 13 configurazioni hanno completato il finale, più due
combattimenti personalizzati. Nessuna richiesta del vecchio controller
`events/dawn.js` o del suo panorama `night_bg.jpg`. La PWA di Yana ha completato
il passaggio offline con tutti gli asset già in cache. Questi sono controlli
funzionali in Chromium desktop con viewport mobile, non misure FPS Android.
