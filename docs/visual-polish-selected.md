# Rifiniture visive 1, 3, 4 e 5

Base: `95f6ee8` (Visual Director). Questa revisione applica V01, V04, V07 e V03
della prima analisi. Le valutazioni storiche restano legate alle immagini della
versione precedente; non viene assegnato un nuovo voto complessivo.

- **Armi:** metallo scuro tramite la maschera ORM originale, con colori e dettagli
  di legno e impugnatura conservati. Una copia del materiale per ogni materiale
  importato condiviso. Nessun nuovo campionamento per la tinta; la pistola torna
  a usare la mappa ORM incorporata nel GLB (512×512).
- **Murales della torre:** sei dipinti usano la stessa maschera 128×128 del
  murales del tunnel, con centro dettagliato e bordi consumati. Nessuna immagine,
  posizione, dimensione o geometria nuova.
- **Colata:** curve locali monotone con lento scorrimento e rilasci sfalsati.
  Profili preparati una volta, valutati per colonna. Dieci secondi totali,
  disegno finale identico, pozze e scritta conservate, fuoco dopo la fine.
- **Spazio e plasma:** limitato l'accumulo delle quattro nebulose additive;
  Via Lattea meno satura e bagliori del buco nero più contenuti. Finale alternativo
  con toni freddi più spenti, lampo e illuminazione temporanea ridotti. Le stesse
  22 particelle della scia crescono lungo il percorso già compiuto, evitando la
  grande sovrapposizione vicino alla camera all'avvio del proiettile.

## Verifiche eseguite

- `check_selected_visual_polish.cjs`: conservazione delle mappe e dei materiali
  originali, maschera condivisa, nessuna geometria aggiunta.
- `check_morgue_seep.cjs`: GLB e atlas reali, 10/30/60 aggiornamenti al secondo,
  progressi locali diversi, discesa monotona, forma finale identica, dieci secondi,
  braci dopo la fine, pausa, reset, immagine mancante e movimento ridotto.
- `check_morgue_seep_browser.cjs`: Matilde, Yana, accesso dal reparto, checkpoint,
  entrambe le porte, libertà di movimento, note, modalità ridotta e disattivata.
  Durante la colata: 61 programmi e 176 texture prima e dopo, nessun nuovo
  caricamento, nessuna compilazione durante la scena, nessun errore JS/HTTP.
- `check_scene_preparation.cjs`, `check_story_preparation.cjs`,
  `check_baked_textures.cjs`, `check_start_rooms.cjs`, `check_personal_photos.cjs`
  e `check_cosmic_dialogue.cjs`: PASS.
- Otto test unitari del Visual Director: PASS.
- Acquisizioni Visual Director e confronto: **70 coppie** con stessa camera,
  risoluzione e fase. Draw call e triangoli uguali in tutte le coppie. Tutte le
  fasi del finale alternativo fino al completamento acquisite senza errori.
- Worker reale: in assenza di rete serve correttamente i sei moduli grafici
  aggiornati, con contenuto identico ai file correnti. Shell `725a63713c`;
  cache degli asset pesanti invariata, `e4f560bcca`.

Gli originali selezionati e le sequenze a contatto sono stati osservati. Le prime
riprese candidate precedono i commit nel working tree; i loro manifest mantengono
questa provenienza. Le riprese finali sostituiscono i primi tentativi nel confronto
senza riscrivere gli originali. Media e HTML rimangono in `tools/visual-qa/output/`,
ignorati da Git ed esclusi dal deploy e dalla PWA.

Nei fotogrammi di controllo i pixel con tutti i canali RGB >245 passano da 9,395%
a 0,026% nella caduta (`cine-space-10`), e da 7,378% a 0,805% nel lancio del plasma
(`cine-blade-08`). Questi numeri descrivono immagini JPEG, non qualità artistica,
esposizione fisica o prestazioni GPU.

## Costi e limiti

Nessun modello, particella, luce, render target o draw call aggiuntivo. La mappa
ORM riattivata vale circa **1,33 MiB RGBA con mipmap**, stima teorica. Materiali,
canali della colata e immagini vengono preparati all'ingresso; la scia aggiunge
una misura di distanza per aggiornamento, senza allocare vettori. Qualità dinamica,
trama, scelte, comandi e personalizzazioni conservano il codice esistente.

Le prove usano Chromium/SwiftShader. Le sequenze di dettaglio sono campionate in
debug, mute e non certificano la fluidità o il ritmo audiovisivo Android. Movimento
percepito, display e prestazioni richiedono ancora uno smartphone reale. Questa
revisione non modifica l'ultima ombra dell'epilogo, la foschia della folla, i modelli
dei personaggi o il cielo del pianeta esterno.

Per ripetere le acquisizioni mirate:

```sh
node tools/visual-qa/run.cjs --mode art --only warehouse --shot art-warehouse-armi
node tools/visual-qa/run.cjs --mode art --only tower
node tools/visual-qa/run.cjs --mode cinematic --only space,melt,blade
```
