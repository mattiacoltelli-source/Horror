# Luce ambientale per tutte le candele della cappella

Versione successiva: [cinque gruppi rialzati e mappa RGBA a quattro quote](chapel-subtle-water-high-candles.md).
Le misure sotto documentano l'intervento precedente con 19 gruppi.

Gli aloni piccoli della versione precedente lasciavano alcuni gruppi leggibili
quasi soltanto attraverso la fiamma. Il nuovo intervento fa ricevere luce calda
anche alle superfici vicine: pavimento, basamenti, pietra, cera, rilievi e acqua.
La cappella rimane buia lontano dai gruppi e in alto. Solo versione generica.

## Metodo e costo

Una mappa RG viene calcolata una sola volta dalle posizioni di **ogni** candela:
347 alta, 283 media, 226 bassa. Un canale rappresenta quelle a terra, l'altro
quelle a quota 8,6 m sull'altare. La luce decade con distanza e altezza, segue i
materiali e mantiene texture, normali e occlusione ambientale già presenti.

È un contributo diffuso locale precalcolato, non una nuova luce Three.js per
candela e non un nuovo sistema di ombre. Non simula ombre individuali o riflessi
speculari di ogni fiamma. Le due sorgenti vere rimangono quelle esistenti, stabili.
Gli aloni vicini ai piedi sono conservati come piccolo accento.

- Una sola DataTexture condivisa: 128×256 RGBA, **128 KiB** in bassa; 256×512,
  **512 KiB** in media/alta. Nessun mipmap, download o immagine aggiunta agli asset.
- Un campionamento per frammento dei materiali riceventi, escluso dalle zone
  alte fuori portata. L'acqua usa la stessa mappa per la debole tinta calda.
- Nessuna nuova geometria, draw call, luce, render target o raycast.
- Nessun aggiornamento CPU per frame. Il controller adattivo riduce ancora le
  istanze mantenendo stabili le pozze di luce dei gruppi rappresentati.
- La preparazione esistente trova `material.candleBounceMap`, carica la texture
  e compila i materiali prima di entrare nella cappella. Le hook preesistenti di
  cera, intonaco e rilievi sono concatenate.
- Si modificano materiali di proprietà della cappella; i materiali condivisi
  della cantina e delle altre stanze restano invariati.

Geometria osservata prima/dopo: **30.224 triangoli e 39 mesh** in bassa,
**67.635 triangoli e 39 mesh** nell'acquisizione alta con cielo completo.
Nella coppia visiva bassa il renderer registra 151 → 152 texture e 87 → 88
programmi. I contatori di risorse non sono una misura di memoria VRAM totale.

## Verifiche e immagini

- CPU: ogni fiamma cade in una zona positiva del canale corretto della mappa;
  il centro senza candele resta nero; texture condivisa, budget alta/bassa,
  istanze ferme, stato della visita e materiali esterni preservati.
- Browser/WebGL, bassa: **19/19 gruppi** producono pixel caldi sulle superfici.
  Nel test sono nascosti fiamme, cera, aloni, cielo e acqua; tutte le luci vere
  sono escluse. Si alterna soltanto il contributo della mappa. Il confronto non
  può quindi essere soddisfatto dalla sola lucina o da un disco additivo.
- Nell'inquadratura alta di controllo cambiano **0 pixel**: non viene alzata
  l'illuminazione globale della cappella.
- Horror Visual Director: prima/dopo a torcia spenta, cinque pose comparabili
  (gruppo presso la luce principale, isolato, basamento, retro, altare).
  Osservate contact sheet e confronti originali. Ulteriori tre pose alte
  includono il materiale Standard del rilievo. Nessun errore shader nelle catture.
- I media generati rimangono ignorati da Git e fuori da sito e cache PWA.

```sh
node --experimental-vm-modules tools/check_chapel.cjs
node tools/check_chapel_candle_light_browser.cjs
node tools/check_chapel_monumental_browser.cjs
node tools/check_chapel_browser.cjs
node tools/visual-qa/chapel.cjs --quality low --no-torch --shot chapel-candle-separated,chapel-candle-base,chapel-candle-altar,chapel-candle-rear --out tools/visual-qa/output/candle-light
```

I test browser usano Chromium desktop con SwiftShader ed emulazione mobile.
Nessun FPS Android fisico è stato misurato e non viene garantita l'assenza di
scatti su tutti i telefoni. Il contributo aggiunto è statico; non reintroduce
sfarfallio o spegnimenti delle candele.

Controlli aggiuntivi PASS: preparazione scene/storia, 8/8 test dello strumento
visivo, qualità media con 120 secondi simulati senza variazioni delle candele,
pausa/ripresa, ingresso/ritorno touch e tastiera, checkpoint e menu dei dieci
profili. La verifica dei profili è un controllo di menu/isolamento, non dieci
partite complete. Cache shell aggiornata a `df1a3787c8`; asset invariati a
`5187fd14a2`. Il link `aggiorna.html?base=1&start=cappella` resta disponibile.
