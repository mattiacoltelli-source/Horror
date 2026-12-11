# Candele alla base e ai lati delle opere

Solo Cappella Impossibile generica. Le cinque mensole lunghe della revisione
precedente coprivano parti delle immagini o stavano sopra i rilievi. Sono state
rimosse e sostituite da quattro piccole staffe laterali in ferro, una sotto il
rilievo alto e due candele sul basamento esistente della colonna. Tre piccoli
gruppi a terra illuminano dal basso processione, santo e affresco cosmico.
Il rilievo della colonna ora comincia sopra il basamento ed emerge davanti agli
anelli: la pietra non attraversa più la scultura.

La luce resta calda, locale e stabile. I 19 gruppi originali conservano la
distribuzione precedente. Le nuove candele usano i tre batch instanziati già
presenti; le staffe riusano il batch del metallo. Nessuna luce dinamica, texture
o animazione aggiunta. La stessa mappa RGBA conserva quattro quote di luce e
occupa 128 KiB in bassa, 512 KiB in media/alta. Totali: 361 candele in alta,
297 in media, 236 in bassa, distribuite in 29 gruppi.

Geometria residente con cielo condiviso: 69.915 → 69.155 triangoli in alta,
31.004 → 30.912 in bassa. Numero di mesh invariato. Il batch metallico ora è
visibile da più angoli: alcune viste possono avere una draw call attiva in più
rispetto alla revisione precedente, pur riusando la mesh esistente. Nessuna
misura di FPS o memoria GPU su Android fisico.

## Verifiche

- Dieci pose verticali prima/dopo, qualità bassa e torcia spenta, confrontabili
  con il commit `3490407`. Sei pose aggiuntive in alta con torcia; controllo
  mirato finale del rilievo sulla colonna dopo aver eliminato le intersezioni.
- Raycast sulle geometrie reali di cera/staffe: nessuna nuova ostruzione su
  sette opere da tre angoli ciascuna. Controllo separato di anelli e basamento
  della colonna; due controlli negativi rilevano mensola e posizione sbagliate.
- Tutte le candele rialzate hanno un supporto reale. Ogni fiamma contribuisce
  alla fascia corretta della mappa statica.
- Test WebGL della luce: 29/29 gruppi modificano i pixel delle superfici anche
  nascondendo fiamme, cera, aloni, cielo, acqua e luci vere. Nessun aggiornamento
  per frame della mappa. Due minuti simulati: zero pixel variati nelle candele.
- Controlli di ingresso/ritorno, pausa, checkpoint, qualità adattiva, menu dei
  dieci profili e preparazione delle scene passati. Non sono dieci partite
  complete. Chromium desktop, viewport verticale, SwiftShader.

```sh
node --experimental-vm-modules tools/check_chapel.cjs
node tools/check_chapel_candle_light_browser.cjs
node tools/check_chapel_monumental_browser.cjs
node tools/check_chapel_browser.cjs
```

Le acquisizioni e i report generati rimangono esclusi da Git e dal sito.
Acqua e rosoni conservano la [rifinitura precedente](chapel-subtle-water-high-candles.md).
