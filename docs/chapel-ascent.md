# L'intera Cappella nel Sole Nero

Dopo **ASCENDI**, in tutte le versioni, il Sole Nero assorbe la cappella intera. Il giocatore resta fermo su un'unica lastra al centro del sigillo fino a quando tutto il resto, compresa la statua, è scomparso. Parte per ultimo. La visione cosmica e il finale determinato dalle scelte precedenti rimangono invariati.

## Sequenza di 35 secondi

- 0–3 s: il sigillo risponde, compaiono fratture sottili e polvere.
- 2,6–19,6 s: le dieci colonne entrano nel risucchio in ordine di distanza dal giocatore al momento dell'attivazione, dalla più vicina alla più lontana. Ogni nuova colonna parte 0,9 secondi dopo la precedente, con cedimenti successivi del fusto e infine del basamento. Crepe e impulsi sonori seguono lo stesso ordine.
- 8–22 s: il pavimento si divide lungo confini irregolari, con la lastra centrale protetta. Vengono risucchiati anche pareti, vetrate, cornici, arredi e altare. Le traiettorie aggirano la visuale centrale e convergono realmente dentro il nucleo. Le lastre portano con sé cera, fiamme e porzioni del sigillo.
- 22,3–27,3 s: la statua intera si solleva nel vuoto, resta riconoscibile e viene assorbita dopo l'architettura.
- 27,8–30 s: sopravvive solo la lastra sotto il giocatore, con la sua porzione originale del sigillo. Guardando intorno rimangono soltanto universo e Sole Nero; la regia mostra anche il bordo della lastra e il vuoto oltre di esso.
- 30–35 s: la lastra viene risucchiata e il giocatore la segue per ultimo. La telecamera si avvicina al lato esterno dell'orizzonte nero durante la dissolvenza, evitando che la sfera scompaia passando all'interno di una superficie con facce rivolte all'esterno.

Durante il risucchio si può trascinare su entrambe le metà dello schermo per guardare liberamente, anche verso l'alto, verso il basso e dietro di sé. La corsa o il movimento laterale restano disabilitati: il percorso è automatico. Senza input resta la regia guidata; al primo trascinamento la direzione scelta rimane sotto il controllo del giocatore, senza ricentramenti successivi. Su tastiera le frecce ruotano lo sguardo. Pausa, attraversamento e annullamento rilasciano o sospendono correttamente il controllo; al ripristino torna la modalità precedente.

Il nucleo cresce da 7,16 a 14,32 metri di diametro in funzione della quantità assorbita, ponderata per la scala dei frammenti. La crescita avviene gradualmente nell'ultima fase di cattura di ogni elemento: non è un semplice timer e non aggiunge una simulazione fisica. Sfera, alone e disco condividono la scala; riflesso analitico, distorsione locale e limite di avvicinamento della telecamera usano lo stesso raggio aggiornato. Al reset torna la dimensione iniziale.

Segue la visione cosmica precedente di 9,4 secondi, con visuale manuale libera, deriva lieve e chiamata unica del finale. Con movimento ridotto resta la dissolvenza statica di 2,4 secondi, senza disgregazione animata. Pausa e perdita di visibilità fermano l'orologio e l'audio.

## Geometria e materiali

Il pavimento completo di 44×72 m viene partizionato in celle combacianti, con fratture condivise e una cella finale protetta attorno al centro del rituale. Sono 38 celle normalmente, 21 in bassa. Rimangono i giunti, le UV e le variazioni di colore delle lastre originali. Lo spessore complessivo è 32 cm e il profilo intermedio delle fratture è scheggiato. Il piano continuo sottostante viene sostituito dalle vere parti solide prima dell'inizio della partita.

Tutte le dieci colonne, compresi i basamenti, partecipano. I tagli riutilizzano i triangoli originali del fusto, interpolando UV, normali e patina; le facce interne sono sfaccettate. Le grandi pareti vengono suddivise su giunti che preservano le aperture delle vetrate. Il sigillo e il bordo incassato sono tagliati geometricamente sulle stesse celle del pavimento, usando le stesse texture e il materiale rituale esistente. Il vecchio sigillo resta soltanto come ancoraggio nascosto dell'interazione; non viene disegnato sopra il vuoto.

Cornici unite, fuliggine e decorazioni delle pareti ricevono le trasformazioni della propria struttura. Vetrate, statue, rilievi e mobili conservano i materiali originali. Le candele di ogni gruppo seguono effettivamente il supporto sotto di loro. L'acqua e le proiezioni luminose simulate si esauriscono prima della rimozione dei relativi supporti.

La parte inferiore della statua è chiusa da una superficie opaca triangolata sul contorno effettivo del volto e del mantello, per ciascun LOD. È unita alla mesh del mantello con lo stesso materiale di pietra: non aggiunge una draw call né un nuovo supporto che si stacchi durante il volo. Aggiunge 70 triangoli normalmente e 46 in bassa; conserva l'appoggio e l'ingombro originali. La stessa geometria condivisa compare nella visione finale. Le prove con raggi dal basso verificano l'assenza del foro sia all'appoggio sia durante il risucchio.

La luce ambientale della visita passa da 0,825 a **0,93225**, un incremento del **13%**. È la variazione dell'intensità della luce, non una promessa di aumento identico nei pixel dopo materiali e tone mapping. Cielo, emissione delle candele e gli altri ambienti conservano i valori precedenti; all'uscita viene ripristinata la luce della stanza d'origine. Il confronto verticale e i dati di questa correzione sono in `chapel-solid-base-validation.json` e `/workspace/artifacts/horror-chapel-solid-base/`.

La deformazione vicino al nucleo simula una compressione gravitazionale controllata. Non si tratta di una simulazione fisica o relativistica. Le superfici solide non vengono rese trasparenti: si spostano, ruotano, si comprimono vicino al nucleo e vengono ritirate dal rendering soltanto dopo l'assorbimento. Il cielo visibile attraverso la distruzione è sempre quello già presente nella cappella, senza una nuova immagine o un secondo panorama.

## Android, preparazione e ripristino

Gli elementi sono raggruppati per materiale. Una sola texture dati RGBA float da **8 KiB**, con filtro nearest, contiene traslazioni, scale e quaternioni. Consente di controllare oltre un centinaio di elementi senza superare i limiti delle uniformi di vertice di Android. È una texture di stato generata, non una nuova immagine artistica. Non ci sono nuove luci, motori, dipendenze o render target persistenti.

Gli indici delle parti assorbite vengono rimossi da buffer preallocati: la scena finale con la sola lastra evita di elaborare tutti i frammenti ormai scomparsi. I buffer di pavimento, colonne, sigillo, decorazioni e oggetti mobili vengono caricati nella preparazione; tutti i materiali degli effetti nascosti vengono compilati prima dell'uso. Si riutilizza il passaggio temporaneo 1×1 già adottato per la fuga del magazzino. Nessun caricamento visibile durante il rito.

L'animazione deriva dall'età della sequenza. Annullamento e nuovo ingresso ripristinano superfici, indici, trasformazioni, visibilità, candele, acqua, controlli e luce. I materiali condivisi con gli altri ambienti non vengono modificati. I suoni riusano risorse e voci possedute già presenti, con numero di impulsi limitato e arresto alla conclusione o all'annullamento.

## Verifiche

- `node --experimental-vm-modules tools/check_chapel_fracture.cjs`: partizione completa, area/UV/patina originali, dieci colonne, ordine architettura→statua→lastra→giocatore, vera geometria residua, ricostruzione e reset.
- `node --experimental-vm-modules tools/check_chapel.cjs`: asset e fallback, aperture e supporti reali, collisioni iniziali, attivazione manuale, luce, pausa, annullamento nelle due fasi e finale invocato una sola volta.
- `node tools/check_chapel_total_browser.cjs`: confronto con `468a1fc`, screenshot 360×804, più direzioni, statua in movimento, lastra isolata, ingresso nel nucleo, shader/buffer/download, touch su entrambe le metà, rotazione completa, sguardo verticale, crescita, pausa e reset. Anche qualità bassa con profilo personalizzato.
- `node tools/check_chapel_ascent_browser.cjs`: percorso nativo completo e movimento ridotto.
- `node tools/check_chapel_epilogue_browser.cjs`: pistola, ascia e senza arma fino al finale A/B.
- `node tools/check_pwa_updates.cjs`: aggiornamento, installazione fallita, recupero, dati e URL personalizzati preservati, funzionamento offline.

I dettagli di questa revisione sono in `chapel-progressive-validation.json`; i report precedenti rimangono storici. Le catture e la prova di pubblicazione sono in `/workspace/artifacts/horror-chapel-progressive/`. Le misure browser usano Chromium desktop SwiftShader e non misurano FPS o VRAM su un Android fisico, termica o ascolto degli altoparlanti. I byte degli array di geometria sono dati misurati, non VRAM esatta. La distruzione è guidata e precalcolata nelle sue fratture, per controllare composizione e costo.

### Misure della revisione con sguardo libero

Nella vista iniziale confrontabile, con viewport 360×804 e rapporto 0,8, restano **24 draw call, 77.591 triangoli, 44 programmi e 41 texture**. Non sono aggiunte immagini, luci, render target o passaggi di rendering. L'indice delle crepe è ora preallocato e riordinabile, per seguire l'ordine effettivo delle colonne senza rigenerare geometrie all'attivazione. I suoi byte misurati sono riportati nel JSON.

Durante la sequenza non aumentano programmi o texture e non partono download di asset. Il controllo dei buffer osservati non registra nuove allocazioni al primo utilizzo. Questo non misura eventuali attese interne del driver GPU. Nella stessa inquadratura a circa 13 secondi si osservano 29 draw call e 80.163 triangoli, contro 32 e 82.275 precedenti: la temporizzazione dei frammenti è cambiata, quindi non sono scene geometricamente identiche. Il momento della lastra isolata richiede 6–7 draw call e la visione finale resta a 5.

Le finestre software di 24 intervalli rAF sono brevi e variabili. I valori completi sono nel JSON di validazione; una riduzione delle draw call non dimostra da sola un miglioramento degli FPS. Non viene dichiarata una misura su Android fisico.
