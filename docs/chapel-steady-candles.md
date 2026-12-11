# Candele sempre accese nella Cappella Impossibile

Richiesta: ogni candela deve essere accesa, senza sfarfallio né spegnimento
progressivo. Solo versione generica; il comportamento delle lampade negli altri
ambienti e le versioni personalizzate rimangono invariati.

## Intervento

- Tutte le 347 / 283 / 226 candele (alta / media / bassa) hanno una fiamma
  statica. Nessun timer, deformazione temporale o dissolvenza delle fiamme.
- Rimosso lo spegnimento automatico avvicinandosi all’altare. Nessun nuovo
  effetto vento o audio.
- Le due sorgenti puntiformi già presenti usano la modalità esplicita `steady`.
  Le vecchie lampade continuano a usare i propri modi e sfarfallii.
- Ogni candela ha un piccolo alone caldo sul supporto e una debole tinta calda
  della cera, più intensa vicino allo stoppino. Aloni in un solo InstancedMesh,
  riutilizzando il draw già esistente; nessuna luce vera per singola candela.
- Corrette le candele nascoste nei basamenti delle colonne e nel piedistallo:
  clearance geometrica una tantum, gruppi dell’altare sulle cornici esposte.
- Rimossi gli aggiornamenti per frame delle candele. L’eventuale riduzione
  adattiva conserva lo stesso numero di cera, fiamme e aloni.
- Cache PWA: shell `f5a342a601`, asset `5187fd14a2`. Nessun nuovo asset.

## Evidenze e verifiche

Runtime acquisito: `0b41e0bbe419dd84dd7ec97420a70639752ab4af`.
Base: `e9e4dcb98a5d01ffa995d331798c1e4a5374dee9`.

Horror Visual Director ha generato cinque immagini per ciascuna versione:
un primo piano e gli stessi quattro istanti a 0 / 2 / 5 / 9 secondi vicino
all’altare. Confronto: **5/5 pose comparabili**, stessa camera, qualità e clock.
Osservati il primo piano, la contact sheet cronologica e il confronto a 9 secondi:
le fiamme persistono, con piccoli aloni locali e senza illuminare uniformemente
la cappella. Media ignorati da Git e non inclusi nel sito/cache PWA.

Verifica aggiuntiva in Chromium WebGL reale, qualità media: cielo e acqua
nascosti soltanto nel test, torcia esclusa, identica posa prima/dopo 120 secondi
simulati. **0 pixel cambiati**; il controllo negativo con aloni nascosti rileva
46.837 pixel diversi, 46.836 dei quali con incremento caldo. Nessun readback GPU
nel gioco pubblico.

Il test CPU usa il vero modulo luci, forza i sorteggi di sfarfallio e controlla
3.600 aggiornamenti: le due sorgenti `steady` rimangono accese e costanti per
60 secondi; tornando alla modalità normale il controllo negativo sfarfalla.
Controllati anche stoppini, clearance delle colonne/piedistallo, matrici ferme,
pausa, ritorno, ripristino luci del reparto e cancellazione degli eventi.

Test browser: ingresso diretto, touch, tastiera, pausa/ripresa, checkpoint,
qualità bassa con movimento ridotto, qualità media, riduzione adattiva,
caricamento bassorilievi e menu dei dieci profili. La verifica dei profili è
un controllo di menu e isolamento, non dieci partite complete.

## Comandi ripetibili

```sh
node --experimental-vm-modules tools/check_chapel.cjs
node tools/check_scene_preparation.cjs
node tools/check_story_preparation.cjs
node tools/visual-qa/test.cjs
node tools/check_chapel_browser.cjs
node tools/check_chapel_monumental_browser.cjs
node tools/visual-qa/chapel.cjs --shot chapel-candles-near,chapel-candles-steady-0,chapel-candles-steady-2,chapel-candles-steady-5,chapel-candles-steady-9 --out tools/visual-qa/output/chapel-steady
```

Il renderer è Chromium desktop con SwiftShader ed emulazione mobile verticale.
Non sono misure di FPS su Android fisico, né una certificazione di assenza di
scatti su tutti i telefoni. Il test temporale isola le candele: cielo e acqua
continuano le animazioni previste durante il gioco.

## Budget grafico misurato

Chromium, qualità bassa, viewport 360×800, buffer 288×640:

| Inquadratura | Draw prima → dopo | Geometrie prima → dopo | Texture prima → dopo |
| --- | ---: | ---: | ---: |
| Navata | 28 → 28 | 222 → 222 | 200 → 200 |
| Altare | 23 → 23 | 222 → 222 | 200 → 200 |
| Acqua | 18 → 18 | 226 → 226 | 200 → 200 |

Geometria residente della cappella: 29.810 → 30.224 triangoli in bassa
(+414, +1,389%); 66.959 → 67.615 in alta (+656, +0,98%). Rimangono due luci
puntiformi attive e un solo draw per tutti gli aloni. Nessun nuovo modello,
texture, render target o shader ricompilato per spegnimenti. I contatori di
geometrie/texture non misurano byte VRAM: le matrici dei nuovi aloni hanno un
piccolo costo di memoria aggiuntivo, circa 20 KiB in alta.

La prima misura temporale della base si è sovrapposta a un altro test browser:
non è usata per affermare miglioramenti di FPS. Contatori, risultati ed hash
sono conservati nel [riepilogo piccolo](chapel-steady-validation.json).
Offline: cache reale con 250 asset, disconnessione della rete e ricaricamento
della cappella completati senza errori.

Ripetuta la sola base in isolamento dopo la candidata (80 frame per posa,
21 di warmup). Tempi medi del frame desktop SwiftShader prima → dopo:
nave 65.206 → 70.83 ms; altar 67.706 → 80.412 ms; water 63.33 → 66.246 ms.
Le variazioni non dimostrano un guadagno FPS né certificano le prestazioni Android.
