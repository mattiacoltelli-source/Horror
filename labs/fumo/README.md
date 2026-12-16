# Creature Lab (`labs/fumo/`)

Strumento di sviluppo creature. Pagina: `labs/fumo/index.html` (la vecchia pagina resta in `classico.html`, stessi parametri `?d ?auto ?ui ?rage ?q`).

## Architettura
- `lab/main.js` bootstrap · `lab/app.js` stato, preset, A/B, qualità · `lab/ui.js` UI generata dallo schema · `lab/stage.js` camera, ambienti, luci, post · `lab/creatures.js` registro creature (interfaccia comune: `objects/ready/position/update/actions/status/report/dispose`) · `lab/presets.js` preset e movimenti · `lab/embers.js` microbraci (solo lab).
- Lato gioco (dati puri + adapter): `js/events/creature-config.js` (schema 89 parametri, formato JSON versionato `horror-creature-config` v1, `normalizeParams`, `parseConfig`) e `js/events/creature-tuning.js` (`tuneFlowDrain`, `applyCreatureConfig`).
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

## Storage
Solo `localStorage` (`ng_creature_lab_v1`): preset utente, ultima configurazione, scena, qualità.
