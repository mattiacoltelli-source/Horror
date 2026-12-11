# SOLE NERO

Entità della Cappella Impossibile generica, che ora segue l'attacco finale di
Agnese. Restano esplorazione libera e conclusione volontaria con **OLTRE**
all'altare; nessun ritorno al reparto. Le personalizzazioni conservano il loro
epilogo. [Collegamento narrativo](chapel-afterlife.md).

Il centro è a `(0, 55.8, -859)`: la corona misura circa 15,2 m. Il nucleo è una
sfera opaca di diametro 7,16 m, nero RGB zero senza fog o tone mapping. La sua
base è a 52,22 m, sopra la sommità della statua (43,86 m). La prima composizione
copriva il volto: la revisione alza l'entità e inclina la corona verso la navata.
Le immagini finali comprendono ingresso, centro, vista laterale, carica, onda e
ripristino, in verticale a 360×800.

La corona deriva dall'immagine fornita, isolata con alpha reale, compreso il
foro per il nucleo. Le versioni WebP sono 512² (92.424 byte) e 1024² (297.200).
Angoli e centro trasparenti, nessun fondo rettangolare: il controllo numerico
trova zero pixel grigi visibili in bassa e uno in alta. Un'ulteriore maschera
cromatica nello shader elimina eventuali residui neutri.
[Manifest degli asset](black-sun-assets.json).

## Rendering e comportamento

- Corona su annuli deformati in 3D: uno in bassa, due in media/alta. Anelli
  rituali con tacche, frammenti e particelle sono raggruppati: gli anelli e le
  rocce usano InstancedMesh, le particelle Points, i fulmini LineSegments.
- Movimento dei filamenti, orbite, attrazione delle particelle e fulmini
  irregolari sono calcolati nei vertex shader. Non si caricano matrici o
  posizioni per frame. Il battito luminoso e il suono crescono avvicinandosi
  all'altare.
- La luce rossastra riusa il PointLight della stufa, ripristinato all'uscita:
  quattro luci residenti come prima, tre attive nella cappella. Nessuna ombra
  dinamica, copia dello schermo, render target o post-processing nuovo. La
  distorsione resta locale alla corona: non è una refrazione dello sfondo.
- Ogni 20–30 secondi parte una carica di 3,2 s. Gli anelli accelerano, il
  bagliore cresce e un fronte circolare alto circa due metri attraversa il
  pavimento. Le fiamme, gli aloni, la luce precalcolata e i due punti delle
  candele si attenuano insieme, restano spenti brevemente e tornano gradualmente.
  Tra gli eventi le candele restano stabili. Questa è l'eccezione richiesta
  alla [precedente luce sempre accesa](chapel-steady-candles.md).
- Il fronte di energia riunisce pavimento e bordo verticale in una sola mesh.
  Il suo shader è preparato anche quando la mesh è nascosta: il primo evento
  non aumenta il numero di programmi compilati (66 prima e durante la prova).
- Qualità adattiva: seconda corona rimossa, due anelli, al massimo 12 rocce,
  64 particelle e due fulmini. Nessun cambio di shader. Movimento ridotto
  rallenta l'energia, evita lo scuotimento e attenua l'onda.

L'audio usa il Web Audio già presente: tre oscillatori, il buffer di rumore
condiviso, filtri, panner e riverbero. Rombo, fruscii simili a sussurri lontani,
scariche e onda non richiedono file aggiuntivi. L'uscita spegne e disconnette
le sorgenti; la pausa sospende il contesto e l'orologio dell'entità. Un rendering
audio offline ha misurato picco 0,103 e segnale nullo dopo il rilascio, senza
valutazioni sull'ascolto o sui bassi riprodotti da uno smartphone reale.

## Misure

Chromium desktop **SwiftShader**, stessa viewport verticale, buffer 288×640,
rapporto 0,8, tre pose fisse. 80 intervalli rAF dopo 21 frame di riscaldamento.
Il riferimento è `29ebfe1`, prima del Sole Nero. Non sono FPS Android e la
variabilità del rendering software non dimostra un miglioramento prestazionale.

| Vista | Prima FPS / ms | Sole Nero FPS / ms | Onda FPS / ms | Draw call prima / normale / onda |
| --- | --- | --- | --- | --- |
| Navata | 13,4 / 74,6 | 14,3 / 70,0 | 15,2 / 65,8 | 28 / 34 / 35 |
| Altare | 12,8 / 78,1 | 13,2 / 76,0 | 11,9 / 84,0 | 23 / 29 / 30 |
| Acqua | 13,5 / 74,0 | 14,3 / 69,8 | 14,6 / 68,5 | 19 / 19 / 20 |

Il picco dell'onda costa circa il 7,5% in più rispetto al riferimento nella vista
dell'altare. Le altre misure restano nella variabilità osservata. Il costo
aggiuntivo normale massimo è sei draw call in bassa; l'onda ne aggiunge una.
I contatori del renderer passano da 103 geometrie/121 texture a 109/122 in
navata, più una geometria quando l'onda viene disegnata. Sono oggetti residenti,
non byte GPU. La texture RGBA con mipmap richiede teoricamente circa 1,33 MiB
in bassa/media e 5,33 MiB in alta; non è una misura della memoria del driver.

Geometria residente completa: 33.872 triangoli in bassa, 75.455 in alta
(75.475 con le lastre del cielo condiviso). I controlli CPU limitano la scena a
76.000 triangoli e verificano intervalli degli eventi, ripristino delle candele,
assenza di aggiornamenti dei buffer e riduzione adattiva.

```sh
python3 tools/prepare_black_sun.py --check
node --experimental-vm-modules tools/check_chapel.cjs
node tools/check_black_sun_browser.cjs
SUN_QUALITY=high node tools/check_black_sun_browser.cjs
SUN_REDUCED=1 node tools/check_black_sun_browser.cjs
node tools/visual-qa/chapel-benchmark.cjs --quality low --out /tmp/sole.json
node tools/visual-qa/chapel-benchmark.cjs --quality low --judgement --out /tmp/onda.json
```

I test browser misurano il contributo rosso sulle superfici escludendo la mesh
dell'entità, la prossimità, pausa/ripresa, ripristino e conclusione manuale.
I controlli esistenti di candele stabili isolano l'onda intenzionale, verificata
separatamente. Screenshot e report generati restano esclusi dal sito e da Git.
