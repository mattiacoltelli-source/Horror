# L'intera Cappella nel Sole Nero

Dopo **ASCENDI**, in tutte le versioni, il Sole Nero assorbe la cappella intera. Il giocatore resta fermo su un'unica lastra al centro del sigillo fino a quando tutto il resto, compresa la statua, è scomparso. Parte per ultimo. La visione cosmica e il finale determinato dalle scelte precedenti rimangono invariati.

## Sequenza di 32 secondi

- 0–5 s: il sigillo risponde, compaiono fratture sottili e polvere, le parti alte delle dieci colonne si staccano e accelerano verso il nucleo.
- 5–19 s: l'intero pavimento si divide lungo confini irregolari. Vengono risucchiati anche fusti, basamenti, pareti, vetrate, cornici, arredi e altare. Le traiettorie aggirano la visuale centrale e convergono realmente dentro il nucleo. Le lastre portano con sé cera, fiamme e porzioni del sigillo.
- 19,3–24,3 s: la statua intera si solleva nel vuoto, resta riconoscibile e viene assorbita dopo l'architettura.
- 24,8–27 s: sopravvive solo la lastra sotto il giocatore, con la sua porzione originale del sigillo. Guardando intorno rimangono soltanto universo e Sole Nero; la regia mostra anche il bordo della lastra e il vuoto oltre di esso.
- 27–32 s: la lastra viene risucchiata e il giocatore la segue per ultimo. La telecamera si avvicina al lato esterno dell'orizzonte nero durante la dissolvenza, evitando che la sfera scompaia passando all'interno di una superficie con facce rivolte all'esterno.

Segue la visione cosmica precedente di 9,4 secondi, con visuale manuale libera, deriva lieve e chiamata unica del finale. Con movimento ridotto resta la dissolvenza statica di 2,4 secondi, senza disgregazione animata. Pausa e perdita di visibilità fermano l'orologio e l'audio.

## Geometria e materiali

Il pavimento completo di 44×72 m viene partizionato in celle combacianti, con fratture condivise e una cella finale protetta attorno al centro del rituale. Sono 38 celle normalmente, 21 in bassa. Rimangono i giunti, le UV e le variazioni di colore delle lastre originali. Lo spessore complessivo è 32 cm e il profilo intermedio delle fratture è scheggiato. Il piano continuo sottostante viene sostituito dalle vere parti solide prima dell'inizio della partita.

Tutte le dieci colonne, compresi i basamenti, partecipano. I tagli riutilizzano i triangoli originali del fusto, interpolando UV, normali e patina; le facce interne sono sfaccettate. Le grandi pareti vengono suddivise su giunti che preservano le aperture delle vetrate. Il sigillo e il bordo incassato sono tagliati geometricamente sulle stesse celle del pavimento, usando le stesse texture e il materiale rituale esistente. Il vecchio sigillo resta soltanto come ancoraggio nascosto dell'interazione; non viene disegnato sopra il vuoto.

Cornici unite, fuliggine e decorazioni delle pareti ricevono le trasformazioni della propria struttura. Vetrate, statue, rilievi e mobili conservano i materiali originali. Le candele di ogni gruppo seguono effettivamente il supporto sotto di loro. L'acqua e le proiezioni luminose simulate si esauriscono prima della rimozione dei relativi supporti.

La deformazione vicino al nucleo simula una compressione gravitazionale controllata. Non si tratta di una simulazione fisica o relativistica. Le superfici solide non vengono rese trasparenti: si spostano, ruotano, si comprimono vicino al nucleo e vengono ritirate dal rendering soltanto dopo l'assorbimento. Il cielo visibile attraverso la distruzione è sempre quello già presente nella cappella, senza una nuova immagine o un secondo panorama.

## Android, preparazione e ripristino

Gli elementi sono raggruppati per materiale. Una sola texture dati RGBA float da **8 KiB**, con filtro nearest, contiene traslazioni, scale e quaternioni. Consente di controllare oltre un centinaio di elementi senza superare i limiti delle uniformi di vertice di Android. È una texture di stato generata, non una nuova immagine artistica. Non ci sono nuove luci, motori, dipendenze o render target persistenti.

Gli indici delle parti assorbite vengono rimossi da buffer preallocati: la scena finale con la sola lastra evita di elaborare tutti i frammenti ormai scomparsi. I buffer di pavimento, colonne, sigillo, decorazioni e oggetti mobili vengono caricati nella preparazione; tutti i materiali degli effetti nascosti vengono compilati prima dell'uso. Si riutilizza il passaggio temporaneo 1×1 già adottato per la fuga del magazzino. Nessun caricamento visibile durante il rito.

L'animazione deriva dall'età della sequenza. Annullamento e nuovo ingresso ripristinano superfici, indici, trasformazioni, visibilità, candele, acqua, controlli e luce. I materiali condivisi con gli altri ambienti non vengono modificati. I suoni riusano risorse e voci possedute già presenti, con numero di impulsi limitato e arresto alla conclusione o all'annullamento.

## Verifiche

- `node --experimental-vm-modules tools/check_chapel_fracture.cjs`: partizione completa, area/UV/patina originali, dieci colonne, ordine architettura→statua→lastra→giocatore, vera geometria residua, ricostruzione e reset.
- `node --experimental-vm-modules tools/check_chapel.cjs`: asset e fallback, aperture e supporti reali, collisioni iniziali, attivazione manuale, luce, pausa, annullamento nelle due fasi e finale invocato una sola volta.
- `node tools/check_chapel_total_browser.cjs`: confronto con `f2a733b`, screenshot 360×804, più direzioni, statua in movimento, lastra isolata, ingresso nel nucleo, shader/buffer/download, touch, pausa e reset. Anche qualità bassa con profilo personalizzato.
- `node tools/check_chapel_ascent_browser.cjs`: percorso nativo completo e movimento ridotto.
- `node tools/check_chapel_epilogue_browser.cjs`: pistola, ascia e senza arma fino al finale A/B.
- `node tools/check_pwa_updates.cjs`: aggiornamento, installazione fallita, recupero, dati e URL personalizzati preservati, funzionamento offline.

I dettagli numerici sono nel report `chapel-total-validation.json`; i report della disgregazione parziale precedente rimangono storici. Le catture e la prova di pubblicazione sono in `/workspace/artifacts/horror-chapel-total/`. Le misure browser usano Chromium desktop SwiftShader e non misurano FPS o VRAM su un Android fisico, termica o ascolto degli altoparlanti. I byte degli array di geometria sono dati misurati, non VRAM esatta. La distruzione è guidata e precalcolata nelle sue fratture, per controllare composizione e costo.

### Misure registrate

Nella vista iniziale confrontabile, con viewport 360×804 e rapporto 0,8, le draw call passano da **27 a 24** e i triangoli da **61.198 a 77.591**. I programmi preparati passano da **39 a 44** e le texture da **40 a 41**: l'unica aggiunta è lo stato float da 8 KiB. Durante la sequenza non aumentano programmi o texture e non partono download di asset. Le geometrie mobili osservate non producono nuove allocazioni di buffer al primo utilizzo.

Il controllo CPU della cappella completa conta **160 elementi** normalmente e **143** in bassa, comprese le parti strutturali e la statua. Gli array di attributi, indici e istanze passano da **4.696.282 a 9.369.370 byte** normalmente, e da **3.472.792 a 7.772.688 byte** in bassa. A parte va aggiunto lo stato da 8.192 byte. Non è VRAM esatta: i buffer di indici sono preallocati e vengono ridotti nel draw range quando i pezzi sono assorbiti. Nelle catture il momento della sola lastra richiede 6 draw call; dopo il ritiro delle crepe il costo scende ulteriormente. La visione finale resta a 5 draw call.

Le finestre software di 24 intervalli rAF sono brevi e variabili. I valori completi sono nel JSON di validazione; una riduzione delle draw call non dimostra da sola un miglioramento degli FPS, perché aumentano geometria e lavoro del vertex shader. Non viene dichiarata una misura su Android fisico. Il confronto degli hash di undici mesh conferma che il controllo anticipato dei limiti delle celle nella preparazione conserva esattamente i dati geometrici; le singole misure di costruzione, fatte con altri processi attivi, non dimostrano un'accelerazione della preparazione.
