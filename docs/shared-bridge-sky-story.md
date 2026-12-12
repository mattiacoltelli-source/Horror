# Cielo condiviso e indizi narrativi

La nube in primo piano descritta nella verifica iniziale è stata successivamente
rimossa. Il cielo condiviso resta attivo; il ponte attuale usa 618 triangoli e
quattro draw call, senza costruire o aggiornare la vecchia presenza nebulosa.

Il vuoto sotto il ponte usa il panorama del pianeta raggiungibile dal tunnel e
della Cappella Impossibile. Registro e scritte collegano meglio gli incendi,
la sorella e il ruolo ambiguo di Agnese, senza aggiungere finali o oggetti obbligatori.
Le modifiche valgono per la versione generica e per le personalizzazioni.

## Cielo sotto il corridoio

`abyss-bridge.js` riutilizza `sharedSpaceSky()` e `spaceSkyMaterial()`: la texture
2048×1024 è esattamente lo stesso oggetto GPU del cielo esterno. Il nuovo
fondale è una sfera da 168 triangoli, con raggio 28 m, entro il far plane di 36 m
già usato nel magazzino. La luminosità segue soltanto l'apertura del varco e
arriva a 0,85, come nella cappella. Il panorama è coperto dalla geometria opaca
e viene nascosto quando il pavimento si richiude.

Stelle, frammenti, presenza nebulosa e movimento del ponte mantengono le proprie
funzioni. Il panorama aggiunge una draw call, senza nuove luci o immagini da
scaricare. I dettagli del pozzo arrivano complessivamente a 810 triangoli.
La preparazione attende il panorama condiviso e ne raccoglie nuovamente la
texture dopo la decodifica, prima di mostrare la stanza.

## Progressione dei testi

| Luogo | Indizio nel registro |
| --- | --- |
| Tunnel | Un nuovo ingresso, scarpe pulite e vestiti che sanno ancora di fumo. |
| Sala | L'appello senza risposte, poi una voce dietro la porta. |
| Cantina | Il vetro sostituito e la stessa impronta; riconoscere una stanza prima del proprio volto. |
| Reparto | L'incendio domestico, la sorella rimasta dentro e il letto che il paziente continua a chiedere. |
| Obitorio | Due porte, una sola uscita sulla pianta e il respiro oltre la soglia. |
| Magazzino | Il secondo incendio, il cancello chiuso dall'interno e il nome omesso dal verbale. |
| Torre | Agnese ammette il falso guasto elettrico, ma non sa più chi stia proteggendo. |

Il foglio facoltativo vicino allo specchio conserva ID 1, nome, città, dettagli
personali e firma. Aggiunge l'allarme dimenticato e il lato della chiave nella
serratura. Non è indispensabile per capire il percorso e non cambia i salvataggi.

Cinque scritte di parete ora richiamano gli stessi indizi: l'odore, la sorella
che non è tra la folla, il respiro, la chiusura dall'interno e il falso guasto.
La prima minaccia e l'invito a girarsi restano. Tutte le versioni usano i glifi
di sangue già presenti nel gioco; le immagini generiche non possono quindi
mostrare una vecchia frase mentre le versioni personali ne mostrano un'altra.
Yana mantiene tre passaggi in ucraino, aggiornati dove cambia l'indizio.
Le frasi del tunnel, della cantina e dell'obitorio hanno larghezze limitate per
la vista verticale; la scritta della torre conserva un debole contributo di
leggibilità sulla sola texture delle lettere, senza una nuova luce.

Il tempo di lettura segue la quantità di parole: 1,2 secondi più 280 ms per
parola, minimo 7 secondi per il registro e 5 per il foglio, massimo 18 secondi.
Usa il clock già esistente: pausa, priorità degli eventi, cambio stanza e
cancellazione delle voci restano gestiti dallo stesso sistema. Il giocatore
può continuare a muoversi. Dialoghi pronunciati e conclusioni A/B e della lama
conservano il loro testo e le loro condizioni.

## Verifiche

```sh
node --experimental-vm-modules tools/check_warehouse_bridge.cjs
node --experimental-vm-modules tools/check_narrative_state.cjs
node tools/check_story_narration.cjs
node tools/check_story_preparation.cjs
node tools/check_narration.cjs
node tools/check_cosmic_dialogue.cjs
node tools/check_narrative_director.cjs
```

Le prove browser usano un server locale attraverso `BRIDGE_BASE_URL` e
`NARRATIVE_BASE_URL`, rispettivamente con `tools/check_warehouse_bridge_browser.cjs`
e `tools/check_narrative_browser.cjs`. Il primo controlla l'identità della
texture, l'occlusione del muro, l'apertura/chiusura, il touch, il ritorno e il
percorso fino alla torre. Il secondo verifica lettura reale, pausa, cinque
checkpoint, recupero della personalizzazione, foglio e finale alternativo.
I vecchi passaggi di test con tempi fissi sono aggiornati per attendere le fasi
del gaze gate; il finale viene attivato dal simbolo come nel gioco attuale.

Acquisizioni verticali e report restano fuori da Git. Le prove sono eseguite su
Chromium software: non misurano gli FPS Android. La PWA aggiorna la shell e
mantiene la cache degli asset pesanti.
Sono state osservate venti immagini della versione generica e di Yana, incluse
le righe in ucraino e la carta facoltativa. Le immagini del testo sovrapposto
sono prove di impaginazione CSS; la consegna effettiva dei testi viene verificata
separatamente dal test browser. [Dati delle verifiche](shared-bridge-sky-story-validation.json).
