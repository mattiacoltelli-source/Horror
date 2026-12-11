# Dal simbolo al Sole Nero

In tutte le versioni, anche con nome personalizzato: dopo Agnese si esplora ancora liberamente la
Cappella Impossibile. Al centro del simbolo rosso, raggio 1,45 m intorno a
`(0, 1.62, -839)`, compare **ASCENDI**. Non serve guardare una direzione precisa:
il rito è sotto i piedi. Il vecchio comando all'altare è stato rimosso.
Un'azione con posizione ormai fuori dal simbolo viene rifiutata.

## Sequenza

- Il simbolo si scalda di colore e la visuale si orienta gradualmente sul
  nucleo. Il giocatore sale davvero per circa 54 m, accelerando verso il centro
  del Sole Nero. Il campo visivo passa dolcemente da 68 a 80 gradi; niente
  scuotimento o flash. La fase dura 6 secondi.
- Il nucleo cresce per prospettiva e il passaggio si chiude sul nero. Nessuna
  schermata di caricamento: la destinazione è pronta prima di premere gioca.
- Oltre il nero appaiono le stesse stelle e nebulose, con il Custode colossale
  sospeso nel vuoto come presenza lontana. Nessun terreno o ritorno all'aperto.
  Si può guardare intorno durante una breve deriva; la camminata è disabilitata.
- Dopo 9,4 secondi la visione sfuma e compare il testo finale già determinato
  dalle scelte del giocatore. La conclusione viene invocata una sola volta.

Con movimento ridotto l'ascesa diventa una dissolvenza di 2,4 secondi, senza
rotazione automatica, spostamento o variazione del campo visivo. La visione
resta ferma, con visuale manuale libera. Pausa e perdita di visibilità fermano
l'intero orologio: non ci sono timer di stanza che possano concludere il gioco
mentre è sospeso.

## Risorse e isolamento

`js/events/chapel-ascent.js` possiede il piccolo gruppo finale, separato dalla
geometria della navata. Reimpiega la geometria del cielo, il panorama già
preparato, il buffer delle stelle, l'atlante di nebulose e il modello del
Custode. I materiali del cielo hanno uniformi indipendenti e conservano gli
stessi riferimenti alle texture; scultura e materiali lapidei sono condivisi.
La cappella viene nascosta quando appare la visione: non si disegnano insieme.

Nessuna immagine, geometria, luce, ombra, dipendenza, render target o programma shader
aggiuntivo. La preparazione iniziale include entrambi i gruppi, anche per gli
avvii diretti nella torre. Il suono riusa la caduta nello spazio e il fondo cosmico presenti;
la caduta ora restituisce anche un handle cancellabile e accetta un volume,
senza cambiare il suono
delle chiamate preesistenti. Annullamento e conclusione rilasciano le sorgenti.
Durante il passaggio resta attiva la risoluzione adattiva del gioco: non è una
fase di caricamento e non serve escluderla dal controllo del costo dei frame.
La caduta originale dal portale della cantina resta indipendente.

## Prove

```sh
node --experimental-vm-modules tools/check_chapel.cjs
node tools/check_chapel_ascent_browser.cjs
ASCENT_REDUCED=1 node tools/check_chapel_ascent_browser.cjs
ASCENT_QUALITY=high node tools/check_chapel_ascent_browser.cjs
node tools/check_chapel_browser.cjs
node tools/check_chapel_epilogue_browser.cjs
```

Il controllo CPU verifica anche l'annullamento nelle due fasi, l'assenza di
conclusioni automatiche e la chiamata unica del finale. Il test browser usa
viewport verticale 360×800, ingresso e azione touch reali, pose e tempo simulato
per acquisire il simbolo, l'ascesa, l'avvicinamento al nucleo, la visione e il
finale. Verifica risorse condivise, assenza di download, pausa nelle due fasi,
limite delle draw call e assenza di nuove compilazioni durante il passaggio.
Screenshot e JSON restano in `/tmp/horror-chapel-ascent-*`, esclusi dal sito.
Le misure sono Chromium desktop SwiftShader: nessuna promessa di FPS Android
o verifica dell'ascolto su uno smartphone fisico.

### Misure del passaggio

Una singola esecuzione per qualità, Chromium desktop SwiftShader, viewport
360×800. Dopo l'arrivo si misurano 40 intervalli rAF del ciclo di gioco reale,
scartando dieci frame iniziali. Non sono FPS Android né un confronto di
prestazioni fra dispositivi. La risoluzione è adattiva durante la misura.

| Qualità | Frame medio | FPS da intervallo medio | Draw call | Rapporto finale |
| --- | --- | --- | --- | --- |
| Bassa | 21.25 ms | 47.1 | 6 | 0.80 |
| Alta | 75.42 ms | 13.3 | 6 | 0.70 |

La visione disegna 6.296 triangoli in bassa e 13.790 in alta. Durante il
passaggio i programmi compilati restano 62; i contatori di memoria del renderer
restano 106 geometrie / 121 texture in bassa e 119 / 144 in alta. Questi sono
conteggi di oggetti residenti, non byte GPU. Nessuna richiesta di asset dopo
l'attivazione. I tre percorsi del combattimento (pistola, ascia e senza arma)
raggiungono la cappella e il passaggio, conservando il finale A/B e il checkpoint.
