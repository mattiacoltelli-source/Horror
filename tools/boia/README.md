# Il boia incappucciato

Personaggio originale in `labs/boia/`. Non è ancora nel gioco. Banco di prova con le luci del gioco: `labs/boia/index.html`.

- `python3 tools/boia/build.py` rigenera modello e texture dalle immagini in `tools/boia/src/`.
- `labs/boia/boia.js` esporta `createBoia({ base })` -> `{ group, ready, play(nome), update(dt), anims }`.
- Movimenti: idle, walkSlow, walk, run, ready, slashH, slashV, thrust, parry, hit, death, threat.
