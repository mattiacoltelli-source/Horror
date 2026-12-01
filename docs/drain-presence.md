# Presenza dalla grata

La figura del primo tunnel viene sostituita da una forma incompleta di fumo,
con due fessure rosso scuro appena leggibili. Il riferimento del movimento è
l'HTML `nebbia-umanoide _2_.html` fornito dall'utente: particelle ancorate alle
fessure della grata, corpo che prende forma lentamente, occhi rivelati dopo
l'emersione. Il fondale 2D della dimostrazione non viene sovrapposto al gioco.

## Regia e dissoluzione

La presenza è nel mondo, sopra una grata rettangolare a `(0.3, 0, -45)`.
L'emersione parte soltanto dopo il vetro e dura circa 3,1 secondi. Il giocatore
può fermarsi, guardare altrove e muoversi liberamente. Dopo l'avvicinamento la
forma perde coerenza: i lembi si separano, si allargano e salgono leggermente,
mentre la densità si riduce per circa 3,2 secondi. Gli occhi sfumano insieme
al fumo. La mesh viene nascosta soltanto quando l'opacità è già zero; nessun
flash o cambio della camera sostituisce la dispersione.

Gli occhi hanno luminosità ridotta del 15% rispetto alla prima pubblicazione:
il colore del materiale è moltiplicato per 0,85. Quantità di fumo e tempi di
dissoluzione restano invariati, in tutte le versioni personali e standard.

Il corpo di fumo è scurito del 20% moltiplicando il suo colore per 0,8,
senza cambiare opacità, densità, occhi, emersione o dissoluzione. La modifica
è condivisa da tutte le versioni e non aggiunge lavoro al rendering.

Il movimento ridotto ferma ondeggiamento e pulsazione, mantiene un'emersione
graduale e allunga la dispersione a 3,8 secondi. Tornando indietro la presenza
non ricompare. Gli altri ambienti e l'epilogo tengono la creatura disattivata.

La grata di ferro è larga 72×54 cm, con cornice, cinque barre separate e sei
fessure sopra un fondo scuro. Sostituisce il solo coperchio tondo sotto la
presenza e richiama la grata del murale; tutti gli altri tombini restano al
loro posto. Le origini del fumo condividono posizioni e orientamento delle
aperture, verificati con raggi sulla geometria reale. La grata resta immobile
e visibile in ogni qualità, anche dopo la dissoluzione; appartiene al gruppo
del tunnel, così lo segue nelle transizioni e nell'epilogo. Sporge al massimo
2,4 cm e non aggiunge collisioni o ostacoli al percorso.

La regia dei sottotitoli resta libera quando il giocatore guarda altrove. Il
soffio riusa il vento Web Audio esistente, con volume molto basso e arresto
quando l'evento finisce o si lascia il tunnel.

## Costo e risorse

- 128 lembi instanziati: una mesh e 256 triangoli; gli occhi aggiungono una
  sprite e due triangoli. Due draw call aggiuntive misurate nel browser.
- Grata statica: 110 triangoli in una sola mesh, con colori di ferro e ruggine
  nei vertici, senza texture o nuovi asset. Nessuna duplicazione del coperchio.
- Due piccole texture procedurali preparate una sola volta; le animazioni
  cambiano uniformi, senza ridisegnare canvas o ricaricare vertici. Anche il
  materiale della grata viene compilato prima dell'ingresso, senza riparentarla.
- Shader compilati e texture caricate sulla GPU prima di iniziare. Nessuna
  nuova libreria, ombra dinamica, luce, simulazione fisica o post-processing.
- Il modello sostituito aveva 22.136 triangoli e occupava 1.598.116 byte.
  Modello e registrazione inutilizzati vengono rimossi dalla distribuzione.

Il murale del tunnel suggerisce una possibile origine della presenza: un
laboratorio ospedaliero, un recipiente rovesciato, una figura che si dissolve
e il fumo sopra una grata. L'immagine Gemini scelta dall'autore viene adattata
con margini trasparenti, eliminando il fondo esterno e la fascia grigia, poi
compressa in WebP RGBA 1280×692 (circa 200 KiB). Occupa la stessa campata,
conserva le proporzioni e resta interamente sotto l'imposta della volta. La
maschera statica esistente sfuma ulteriormente i bordi sui mattoni. Posizione,
geometria, materiale e numero di texture restano invariati. Il file conserva
il percorso `pic_mural_infernal_smoke.webp` per compatibilità; l'illustrazione
infernale precedente è sostituita. Nessuna nuova spiegazione negli appunti:
l'origine resta ambigua. Il murale è comune a tutte le versioni.

Credito iniziale e riferimenti narrativi alla precedente figura sono rimossi.
La nota del magazzino ora richiama il fumo che sale dalle grate, mantenendo
nome, genere, provenienza e gli altri indizi personali.

## File e verifiche

Effetto: `js/events/drain-presence.js`; grata: `js/world/drain-grate.js`,
con rimozione del precedente coperchio in `js/world/decor.js`;
murale: `js/world/painted-mural.js` e
`assets/tex/pic_mural_infernal_smoke.webp`. Collegamenti in `js/main.js`,
`js/narrative-director.js`, `js/narrative-copy.js`, `js/audio/audio.js` e
`index.html`. Documentazione e cache PWA vengono aggiornate.

`tools/check_drain_presence_browser.cjs` verifica l'emersione nel vero tunnel,
la posizione indipendente dallo sguardo, la dispersione progressiva degli
occhi e del corpo, l'assenza di ricomparsa, costo in draw call/triangoli,
proporzioni del murale, qualità bassa, movimento ridotto e disattivazione
fuori dal tunnel. Controlla anche gli errori JavaScript/HTTP e che le risorse
precedenti non vengano richieste. Le immagini di verifica sono salvate in
`/tmp/horror-drain-presence/`.

I controlli di narrazione, preparazione, checkpoint, profili personali, ritmo
della folla, paesaggio cosmico, epilogo, renderer e ponte restano disponibili.
Le guardie ammettono i file coinvolti nelle modifiche esplicitamente richieste,
continuando a proteggere gli altri ambienti, asset, controlli e la logica PWA.
Il confronto dell'arredo permette esclusivamente la rimozione del coperchio
sotto il fumo, mantenendo identico tutto il resto. I test verificano anche le
128 origini nelle fessure, il warmup della grata e il passaggio del giocatore.

Rimangono da valutare sul telefono reale la leggibilità desiderata della
figura e degli occhi, il mix del soffio e gli FPS: il browser software non
certifica le prestazioni di uno smartphone Android.
