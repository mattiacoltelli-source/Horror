# Acqua discreta, rosoni e candele rialzate

La disposizione delle mensole descritta qui è stata sostituita da
[candele alla base e ai lati delle opere](chapel-candles-clear-art.md).

Solo Cappella Impossibile della versione generica. Le foto dell'utente
mostravano fasce blu nel riflesso e tratti chiari sulle fratture delle vetrate.

- **Acqua:** l'approssimazione ora considera i muri (40 m laterali/ingresso,
  48 m sul fondo), l'altare e il piedistallo prima di lasciare apparire il cielo.
  Ridotti contributo del panorama, Fresnel e opacità: il pavimento resta leggibile
  attraverso l'acqua, senza bande azzurre brillanti a distanza. Restano le
  increspature e la presenza appena suggerita, esclusivamente nel riflesso.
- **Rosoni:** tolto il LineSegments che disegnava bordi chiari sempre visibili.
  Le vere aperture nel vetro rimangono; gli anelli e i montanti usano UV alla
  scala dei muri, colore della pietra e piccole irregolarità statiche. Un batch
  di linee in meno, nessun materiale o texture aggiunto.
- **Candele:** cinque mensole con sostegni reali, incorporate nel batch della
  pietra. Gruppi presso il rilievo sinistro, l'affresco della processione, il
  rilievo destro, quello della colonna e il rilievo alto sul fondo. Quote fra
  3,45 e 4,1 m, più un gruppo a 16,3 m. Nessuna modifica alle collisioni a terra.
- **Luce:** la stessa DataTexture RGBA ora contiene quattro fasce verticali
  (terra, mensole, altare, rilievo alto). Dimensioni immutate: 128 KiB in bassa,
  512 KiB in media/alta. Nessuna nuova luce dinamica, render target o immagine.
  Fiamme e luce rimangono stabili; tutto viene preparato prima dell'ingresso.

In alta si aggiungono 25 candele (totale 372), in media 20 (303), in bassa 15
(241). Le istanze usano gli stessi tre batch. Geometria residente CPU:
67.615 → 69.895 triangoli in alta; 30.224 → 31.004 in bassa. Con le lastre del
cielo il tour alto registra 69.915 triangoli, ancora sotto il budget di 70.000.
Non sono misure di FPS su Android.

## Verifiche e revisione visiva

Horror Visual Director: prima dal commit `c3093b1`, dopo con gli stessi dieci
punti, qualità bassa e torcia spenta; **10/10 pose comparabili**. Osservati i
confronti di acqua/rosoni, contact sheet e originali delle mensole. Una seconda
revisione ha allungato le candele rialzate (.36–.76 m) e assottigliato le mensole:
alcune fiamme della prima prova erano nascoste dal bordo visto dal basso.
Ulteriori sei pose alte verificano anche i materiali di maggiore qualità.

Test CPU: ogni candela rialzata ha pietra sotto di sé, verificata con raycast
verticale; tutte le fiamme contribuiscono al canale corretto della luce; geometria
finita, condivisione delle risorse e ripristino dello stato del reparto.

Nel test WebGL medio: il cielo produce **0 pixel** nel confronto radente dove
i muri lo coprono. All'ingresso l'acqua aumenta il blu di massimo **2/255**.
Guardando dall'alto dove il cielo è accessibile restano 49.306 pixel di riflesso;
colonne, basamenti e presenza restano debolmente distinguibili. Il precedente
test che richiedeva cielo all'angolo radente è stato corretto: quel risultato
era proprio l'errore mostrato dall'utente, non un comportamento da conservare.

Controllo della luce sulle superfici: **24/24 gruppi**, con fiamme, cera, aloni e
luci vere esclusi dal test. Due minuti simulati: 0 pixel variati nella fixture
statica delle candele. Passati ingresso/ritorno, pausa/ripresa, checkpoint,
riduzione adattiva e menu dei dieci profili (non dieci partite complete).

```sh
node --experimental-vm-modules tools/check_chapel.cjs
node tools/check_chapel_candle_light_browser.cjs
node tools/check_chapel_monumental_browser.cjs
node tools/check_chapel_browser.cjs
node tools/visual-qa/chapel.cjs --quality low --no-torch --shot chapel-water-horizon,chapel-rose-right,chapel-high-procession --out tools/visual-qa/output/chapel-practicals
```

I riflessi rimangono un'approssimazione scura: non rappresentano l'intera scena
come uno specchio e trattano le pareti in modo conservativo. Nessuna prova su
Android fisico; Chromium desktop con emulazione mobile e SwiftShader. Media e
report generati restano fuori da Git, dal sito e dalla cache PWA.

Test PWA reale PASS: tutti i 250 asset disponibili offline, cappella/cantina e
torre accessibili, profilo Yana e checkpoint preservati. Shell `a4b20e0f22`,
asset invariati `5187fd14a2`. Preparazione scene/storia e test HVD 8/8 PASS.
