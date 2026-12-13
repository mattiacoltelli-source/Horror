# Dal sigillo alla disgregazione della Cappella

Il comando **ASCENDI** resta al centro del sigillo, dopo l'attacco finale di Agnese, in tutte le versioni. Non richiede una direzione di sguardo e non viene attivato dalla sola vicinanza. Il testo conclusivo continua a dipendere dalle scelte esistenti.

## Regia

La fase nella cappella dura 20 secondi. Il giocatore si solleva lentamente e arretra di pochi metri mentre la visuale accompagna la frattura centrale del pavimento. Tre isole della navata, oltre il bordo del sigillo, si separano progressivamente; le loro aperture mostrano il panorama già presente. La visuale sale poi verso le colonne e il Sole Nero. I frammenti accelerano lungo due flussi laterali, lasciando leggibili la statua e il nucleo, e il giocatore viene attirato verso il centro.

Dopo il passaggio sul nero resta la visione cosmica precedente: stessa mappa panoramica, geometria del cielo e scultura condivise, deriva leggera e visuale manuale libera per 9,4 secondi, quindi il finale esistente invocato una sola volta. Non si aggiungono comandi, QTE o testi narrativi.

Con movimento ridotto rimane la dissolvenza di 2,4 secondi senza spostamenti, rotazioni automatiche, variazione del campo visivo, frammenti animati o polvere. Pausa e perdita di visibilità fermano l'orologio della sequenza.

## Architettura e continuità dei materiali

`js/world/chapel-fracture.js` prepara tre aperture irregolari con frammenti corrispondenti e spessore complessivo di 32 cm con la finitura superiore. La superficie fissa viene triangolata con vere aperture; le parti mobili le chiudono fisicamente fino al distacco. I giunti da 12 mm, le UV e le variazioni di colore delle lastre originali restano. Le facce della frattura hanno un profilo intermedio scheggiato e variazioni contenute della pietra, senza emissione luminosa delle crepe. Il sigillo e il bordo incassato restano integri.

Solo due colonne anteriori e, sopra la qualità bassa, una terza colonna asimmetrica vengono separate. Il taglio avviene sui triangoli ORIGINALI del fusto: UV, normali e colori di usura vengono interpolati. Le parti combaciano fin dall'inizio. I bordi seguono tagli irregolari; le facce interne hanno normali sfaccettate e una variazione limitata rispetto alla pietra originale. I basamenti e i primi sette metri dei fusti rimangono ancorati.

Sono 30 frammenti in qualità normale, 20 in bassa, uniti in tre batch per materiale. Un piccolo shader di vertice applica traslazioni e quaternioni attraverso due array di uniformi; niente simulazione fisica, creazione di oggetti al distacco, sostituzione di texture o superficie resa trasparente per simulare il buco. Le mesh statiche restano nei batch esistenti. Le candele effettivamente appoggiate sui frammenti vengono trasformate con la propria lastra, comprese fiamma e alone. Le opere, il leggio, l'altare, i volti scolpiti e le vetrate sono esterni alle zone rimosse.

Le superfici mobili condividono le texture originali e ricevono lo stesso campo di luce delle candele. La luce già presente al Sole Nero aumenta lentamente, senza nuove luci o cambi cromatici improvvisi. Il cielo non viene duplicato per le aperture; rimane il cielo della cappella, già condiviso con gli altri ambienti. La successiva visione finale riusa le risorse come prima.

## Preparazione, proprietà e ripristino

La preparazione della cappella comprende anche i materiali nascosti di polvere e schegge. Il sistema di preparazione esistente compila gli shader e prepara le texture; `prepareEscapeBuffers` carica i buffer reali tramite il passaggio temporaneo 1×1 già usato per il magazzino. Materiali temporanei e target vengono rilasciati prima del gioco. Non esiste un render target persistente o un passaggio aggiuntivo durante l'ascesa.

Polvere e schegge sono un solo draw ciascuno, con conteggi limitati e riduzione delle schegge durante il degrado adattivo. I materiali e le geometrie appartengono alla cappella e sono visibili al sistema di caching e rilascio delle stanze. Nessuna nuova immagine, file audio o dipendenza.

I suoni riusano il fondo cosmico, il risucchio e il generatore strutturale già presenti, con sorgenti possedute e numero di voci limitato. Gli impulsi seguono l'orologio del distacco. Annullamento, uscita e nuovo ingresso ripristinano trasformazioni, candele, crepe, particelle e stato dell'ascesa; i parametri del giocatore e la luce precedente vengono restituiti al proprietario corretto. La pausa non produce un arretrato di distacchi.

## Prove

- `node --experimental-vm-modules tools/check_chapel_fracture.cjs`: area esterna preservata, UV e patina interpolate, chiusura/aperture reali, ripristino, pose deterministiche, geometria finita e corridoio centrale libero.
- `node --experimental-vm-modules tools/check_chapel.cjs`: costruzione reale della cappella, budget, collisioni, asset, ingresso/uscita, azione manuale, pausa, annullamento nelle due fasi e chiamata unica del finale.
- `node tools/check_chapel_fracture_browser.cjs`: confronto con `8671d19`, screenshot 360×804 di più fasi e direzioni, attivazione touch, pausa, aperture, riferimenti delle texture, buffer preparati, shader, download, finale e reset.
- `node tools/check_chapel_ascent_browser.cjs`: percorso completo con input, visione, movimento limitato e pausa nelle due fasi; anche con movimento ridotto.
- `node tools/check_chapel_epilogue_browser.cjs`: combattimento con pistola, ascia e senza arma, attacco di Agnese, arrivo nella cappella, azione manuale e finale A/B.

Le catture sono ispezioni con tempo simulato, accompagnate da controlli degli handler nativi. Le misure browser sono Chromium desktop SwiftShader e non costituiscono FPS Android o misurazioni GPU fisiche. I byte degli array di geometria sono memoria dati misurata, non VRAM esatta. Nessuna verifica su hardware Android, termica o ascolto fisico è implicita. I risultati numerici e i limiti sono registrati nel report di validazione.

### Misure della revisione

Nel confronto con `8671d19`, dalla stessa posizione iniziale 360×804 e rapporto fisso 0,8, le draw call sono **23→27**, i triangoli disegnati **54.116→61.198**, le texture residenti **40→40** e i programmi preparati **33→39**. Non sono stati aggiunti programmi, texture o download durante la sequenza; l'instrumentazione WebGL non rileva nuovi buffer della disgregazione al primo utilizzo. Altre geometrie già esistenti della cappella possono ancora essere allocate quando vengono inquadrate per la prima volta.

Gli array di geometria/indici/istanze dell'intera cappella nella fixture CPU passano da **3.314.466 a 4.696.282 byte**, incremento di **1.381.816 byte**, circa 1,32 MiB. In bassa da **2.425.420 a 3.472.792 byte**, incremento di **1.047.372 byte**, circa 1 MiB. Non è memoria GPU esatta. La fixture usa i modelli locali reali e immagini simulate nel loader; non misura il tempo di preparazione GPU.

Nelle finestre da 24 intervalli rAF di SwiftShader, la mediana della vista iniziale rimane circa **166,6 ms**, mentre il p95 passa da **183,4 a 400 ms**. È una misura software breve e rumorosa, non prova di costo nullo né di fluidità invariata su Android. La media del solo aggiornamento CPU della disgregazione, ripetuto a posa ferma, è circa **0,13 ms** all'inizio e **0,03 ms** nella fase di levitazione, con JIT già caldo. La visione finale a qualità bassa continua a disegnare **5 draw call / 6.294 triangoli**; nel controllo nativo, 40 intervalli rAF hanno media circa **20,4 ms**. Quest'ultimo dato riguarda solo la visione finale leggera.

`docs/chapel-fracture-validation.json` conserva risultati e limiti. Le catture prima/dopo, le viste laterali, verso il basso, i dettagli e la prova di pubblicazione sono conservati in `/workspace/artifacts/horror-chapel-fracture/`. La distruzione è deliberatamente parziale e guidata; le restanti strutture mantengono scala, orientamento e continuità con l'architettura infinita.
