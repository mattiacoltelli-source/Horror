# Creature Lab (`labs/fumo/`)

Strumento di sviluppo creature. Pagina: `labs/fumo/index.html` (la vecchia pagina resta in `classico.html`, stessi parametri `?d ?auto ?ui ?rage ?q`).

## Architettura
- `lab/main.js` bootstrap · `lab/app.js` stato, preset, A/B, qualità · `lab/ui.js` UI generata dallo schema · `lab/stage.js` camera, ambienti, luci, post · `lab/creatures.js` registro creature (interfaccia comune: `objects/ready/position/update/actions/status/report/dispose`) · `lab/presets.js` preset e movimenti · `lab/embers.js` microbraci (solo lab).
- Lato gioco (dati puri + adapter): `js/events/creature-config.js` (schema 91 parametri per il mostro del tunnel + `HALL_CROWD_SCHEMA`, formato JSON versionato `horror-creature-config` v1, `normalizeParams`, `parseConfig`) e `js/events/creature-tuning.js` (`tuneFlowDrain`, `applyCreatureConfig`).
- Il mostro originale (`createFlowDrain`) non cambia comportamento: l'unico hook è `D.tune?.emit ?? 1` sull'emissione dei residui. Gli shader dell'istanza vengono patchati a runtime come già fanno `upgradeTunnel*`; ai valori di default i nuovi uniform sono neutri.

## Config JSON
`{format, version, creature, name, params:{id:valore}, support:{labOnly:[ids]}}`. Import: valori clampati, parametri sconosciuti segnalati.

## Adapter di gioco
```js
import { applyCreatureConfig } from './events/creature-tuning.js';
applyCreatureConfig(drain, json);      // parse + patch
// ogni frame, dopo drain.update(dt):
drain.tuner.update(dt, drain.tuneParams);
```
Parametri **solo lab** (non supportati nel gioco, dichiarati): `fx.embers.*` (microbraci) e `fx.haze.*` (distorsione aria). Il tab "Gioco" li elenca e verifica l'adapter su un drain di serie.

## Folla della sala (`?c=hall-crowd`)
Secondo tipo del registro, scelto dal menu in alto (cambia pagina con `?c=` e ricorda l'ultima scelta). Usa `createHallPortal()` del gioco senza modifiche di comportamento (aggiunto solo `A.dispose()`, mai chiamato dal gioco) con un giocatore logico fermo in (0.1, 1.62, −51).
- Schema `HALL_CROWD_SCHEMA` (49 parametri: fumo, movimento, aspetto, capillari, interruttori) in `creature-config.js`; stesso JSON, `creature: "hall-crowd"`.
- Adapter: `tuneHallCrowd(A)` (patch degli shader del fumo e degli occhi, riscrittura della texture `uLook` da una copia di base) e `hallCrowdCreateOptions(params)` (il seme `look.seed` si applica solo alla creazione: nel lab cambiarlo ricostruisce la folla). `applyCreatureConfig(A, json)` riconosce da solo il tipo.
- Ambiente «Sala» (pareti, tre lampade calde, nebbia del gioco), vista predefinita dall'ingresso a ~21 m, «Invasione» salta a 12,3 s, «Ripeti» fa ricominciare la sequenza (23,8 s) senza ricostruire.
- Nessun parametro solo-lab: tutti sono applicabili dal gioco: `js/events/creature-saved.js` (`HALL_CROWD`) viene applicato alla versione Alice in `main.js` (`tuneHallAlice`, prima di `prepare()`; `?mostro=orig` lo salta) e `hall.js` chiama `AL.tuner.update` dopo `AL.update`.

## Tornado di fumo (`?c=smoke-vortex`)
Terzo tipo del registro: `createSmokeVortex()` della cappella (grandezza 2, giri 3) com'è, con il giocatore logico fermo davanti (0,1; 1,62; 6).
- Schema `SMOKE_VORTEX_SCHEMA` (43 parametri, tutti applicabili dal gioco) in `creature-config.js`: fumo (densità, opacità, volute, quantità, turbolenza), forma (larghezza, altezza, avvitamento, inclinazione), figure interne (dimensione), rotazione e salita, colore del fumo, capillari/occhi/crepe (gli stessi controlli della folla: il tornado usa lo stesso fumo, gli stessi occhi e le stesse venature), occhi liberi (quantità). JSON con `creature: "smoke-vortex"`.
- Adapter `tuneSmokeVortex(A)` in `creature-tuning.js`: patch agli shader dell'istanza (neutre ai default: a parità di parametri i pixel sono identici al tornado di serie) + `A.tune {radius, height, rise}` e `A.rotK`, letti dal modulo (le figure orbitano alla stessa larghezza del vortice). Dopo `A.update(dt, camera)` il gioco deve chiamare `A.tuner.update(dt, A.tuneParams)` (scala le vene e le figure, che il modulo riscrive a ogni passo).
- Posa fissa = il tornado ti ha già inghiottito (fase `engulf`, gira senza fine); «Sequenza» riparte da capo (si forma, vaga, silenzio, carica, avvolge); «Rilascio» richiude la colonna sul sigillo e poi torna alla posa. «Da vicino» = vista dal punto del giocatore, dentro il vortice.
- Il gioco **non** applica ancora nessuna configurazione al tornado (la cappella lo crea con i valori di serie).

## Capillari e azzeramento
- Posa fissa (default nella folla, tasto "Posa fissa"): la sequenza non gira in loop; la folla resta ferma a t≈17 s (`POSE_T`: invasione in corso, tutti i fantasmi fuori dal portale e schierati nella sala, occhi accesi) con un respiro lento ±0,06 s, così si giudicano le modifiche. Spegnendo il tasto la sequenza parte da lì; "↻ Sequenza" riparte da 0; "Invasione" salta a 12,3 s; a fine sequenza si torna alla posa. `?auto=0` parte dalla sequenza.
- Scheda **Colore**: "colore unico" per occhi, crepe degli occhi e capillari di tutte le creature (stato in `store.state.unified`, localStorage). Si riscrive nei parametri a ogni caricamento (`LabApp._applyUnified`: preset, azzera, cambio creatura, importazione) e imposta i mix a 1. Le crepe hanno ora un colore proprio (`fx.cracks.color/mix` nel tunnel, `look.cracks.color/mix` nella folla; mix 0 = comportamento del gioco).
- Sala della folla (gioco, `hall-portal.js`): qualità del fumo come nel tunnel (`CROWD_LOOK.dens` .28→.42, LOD `lod` [7,22]→[14,45] m, dissolvenza dei capillari `veinFade` [14,24]→[28,52] m); altezze stratificate (ogni mostro una fascia diversa); forma delle corna per mostro (`look[..+19]`: 0 due, 1 una centrale, 2 solo sinistra, 3 solo destra) con volti in `portal-faces.webp` (atlante: corno centrale | due corna | corno destro, il sinistro è lo specchio); le particelle delle corna si spengono quando il volto è caricato.
- Nel lab tutti i controlli di venature e capillari (tunnel `fx.veins.*`, folla `look.veins.*`) stanno nella scheda **Capillari**.
- Capillari (le venature sottili dentro il fumo): tunnel `fx.veins.*` (+ `glow` luminosità, `depth` profondità nella massa); folla `look.veins.*` (spessore, quanti se ne accendono, velocità impulsi, luminosità, profondità, distanza di visibilità). Nella sala il fragment shader lo assegna `A.prepare()` dopo l'adapter: `tuneHallCrowd` intercetta l'assegnazione di `fragmentShader` e lo patcha (`cap.capillaries`).
- Capillari, controlli aggiunti (tunnel `fx.veins.*`, folla `look.veins.*`; shader condiviso in `patchCapillaries`, neutri ai default): scala della rete, assottigliamento dei rami, morbidezza dei bordi, esclusione parte bassa/alta, colore secondario (brace che si spegne) + quanto usarlo, varietà di colore tra le vene, profondità del battito, coda e lunghezza d'onda dell'impulso, irregolarità. Nella folla la visibilità dipende dalla distanza dal giocatore logico (fermo a z −51): più i mostri sono vicini a lui, più si vedono; `reach` allarga/restringe quella distanza.
- «↺ Azzera tutto» (barra sopra le schede, sempre visibile): parametri al preset iniziale, scena/luci/nebbia, vista camera; la creatura riparte. I preset salvati restano.

## Storage
Solo `localStorage` (`ng_creature_lab_v1`): preset utente, ultima configurazione, scena, qualità.

## Atlante del fumo v2 (prova)

- `?atlante=2` (o il tasto **v2** in alto) carica `js/events/smoke-atlas-v2.webp` al posto dell'atlante attuale, per mostro del tunnel, folla e tornado. Ricarica la pagina; il gioco non lo usa.
- Generato da `python3 tools/build_smoke_atlas_v2.py` (solo numpy + Pillow, deterministico): stesso formato (6 tessere 512², R densità, G filamenti, B ombreggiatura), con filamenti continui sottili, più dettaglio fine e luce dal gradiente della densità.
- Per metterlo nel gioco basta sostituire `smoke-atlas.webp` (o cambiare il percorso in `smoke-look.js`) dopo averlo approvato.
