# Sole Nero: versione essenziale

Nella Cappella Impossibile di tutte le versioni rimane una sfera nera, un alone
sottile e un disco di gas inclinato. La revisione sostituisce la precedente versione
spettacolare: nessun anello rituale, fulmine, detrito, particella, onda,
scuotimento, battito luminoso o spegnimento delle candele. La cappella resta la
[destinazione dopo Agnese](chapel-afterlife.md), esplorabile liberamente fino
all'attivazione volontaria di **ASCENDI** sul simbolo rosso, seguita dal
[passaggio cosmico finale](chapel-ascent.md). Nomi, genere e testi delle versioni
personalizzate restano quelli del rispettivo profilo.

## Forma, luce e riflesso

Il centro è a `(0, 55.8, -859)`. Il nucleo è una vera sfera opaca, diametro
7,16 m, RGB zero senza nebbia o tone mapping. La base a 52,22 m lascia libero
il volto della statua, la cui sommità è a 43,86 m.

L'alone segue la direzione dello sguardo; il disco, diametro esterno 13,25 m,
è una superficie anulare
nello spazio, inclinata quasi orizzontalmente. Bande irregolari, poco contrasto
e colore caldo desaturato suggeriscono gas illuminato, senza riprendere i
simboli dell'immagine originale. Il disco cambia prospettiva e viene nascosto
dal nucleo dove serve. Solo tre mesh e due piccoli shader, nessuna texture
aggiuntiva. La lenta deriva del gas si ferma con movimento ridotto; intensità
della luce e delle candele restano costanti anche dopo minuti di esplorazione.

Il PointLight della stufa viene riutilizzato per un accenno caldo e fisso
sulla pietra (intensità 65, distanza 95, decadimento 2). Resta il medesimo
numero di luci: quattro residenti, tre attive nella cappella. Nessuna ombra
dinamica o nuova sorgente per candela.

Nelle tre pozze esistenti, un raggio riflesso interseca analiticamente la
sfera e il piano del disco, riusando la stessa funzione GLSL del gas. Il
contributo è attenuato e delimitato da pareti, colonne, gradini dell'altare e
un volume conservativo della statua. Non è un bagliore incollato allo schermo.
Nessun render target, scena specchiata, copia del framebuffer o post-processing.
Questa è una rappresentazione economica, non una simulazione relativistica:
non include lenti gravitazionali dello sfondo o riflessi dell'intera scena.

L'audio è ora un fondo quieto e costante: un oscillatore a 48 Hz, il rumore
condiviso filtrato e un panner. Non ci sono più sussurri, colpi o eventi sonori
periodici. Pausa e conclusione conservano sospensione e rilascio delle sorgenti.

Le vecchie immagini WebP restano archiviate ma non sono caricate dalla scena.
Il loro [manifest](black-sun-assets.json) documenta la precedente preparazione.
La revisione non aggiunge asset al cache offline e non introduce caricamenti
nell'esplorazione.

## Verifica riproducibile

```sh
node --experimental-vm-modules tools/check_chapel.cjs
node tools/check_black_sun_browser.cjs
SUN_QUALITY=high node tools/check_black_sun_browser.cjs
SUN_REDUCED=1 node tools/check_black_sun_browser.cjs
node tools/check_chapel_browser.cjs
node tools/visual-qa/chapel-benchmark.cjs --quality low --out /tmp/sole.json
```

Il test dedicato acquisisce quattro viste verticali a 360×800: ingresso,
frontale, laterale e acqua. Controlla la sfera opaca, l'assenza degli effetti
rimossi, 120 secondi di candele e luce stabili, pausa/ripresa, riduzione di
qualità, contributo del riflesso nei pixel GPU e conclusione manuale. Un
rendering Web Audio offline controlla segnale, margine e rilascio; non valuta
l'ascolto su uno smartphone. I file generati restano fuori da Git e dal sito.

I benchmark usano Chromium desktop SwiftShader, con tre pose fisse e buffer
288×640: non sono misure di FPS su Android. Il contatore di memoria del
renderer conta oggetti, non byte GPU. I risultati seguenti provengono dalle esecuzioni di questa revisione.

### Confronto misurato

Riferimento: `b287f49`, precedente versione con effetti. Prove sequenziali,
80 intervalli rAF dopo 21 frame di riscaldamento per vista, rapporto 0,8.
Una sola coppia di esecuzioni: le differenze di tempo restano nella
variabilità di SwiftShader; non dimostrano un guadagno di FPS su Android.

| Vista | Prima FPS / ms | Ora FPS / ms | Draw call prima → ora |
| --- | --- | --- | --- |
| Navata | 15.1 / 66.0 | 14.5 / 69.0 | 34 → 31 |
| Altare | 13.6 / 73.3 | 13.8 / 72.7 | 29 → 26 |
| Acqua | 15.0 / 66.5 | 15.0 / 66.7 | 19 → 19 |

I triangoli residenti in bassa scendono da 33.872 a 32.800. Nella vista
navata, il renderer conta 106 geometrie e 121 texture, contro 109 e 122;
i programmi compilati passano da 66 a 62. Nessuna crescita di programmi
durante la visita o il passaggio alla qualità ridotta.
Il rendering Web Audio offline misura picco 0,00242, RMS 0,00152 e coda nulla.
Nella vista acqua mirata, il contributo aggiuntivo cambia soltanto 8 pixel
su 184.320, con differenza massima di 2 livelli RGB sommati: il riflesso è
intenzionalmente quasi impercettibile. Non è stato misurato su Android.
