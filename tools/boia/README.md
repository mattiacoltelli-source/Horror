# Il boia incappucciato

Personaggio originale in `labs/boia/`. Non è ancora nel gioco. Banco di prova con le luci del gioco: `labs/boia/index.html`.

- `python3 tools/boia/build.py` rigenera modello e texture dalle immagini in `tools/boia/src/`.
- `labs/boia/boia.js` esporta `createBoia({ base })` -> `{ group, ready, play(nome), update(dt), anims }`.
- Movimenti: idle, walkSlow, walk (spada trascinata di lato), run, ready, colpo (a due mani, dall'alto a destra fino a terra a sinistra: `impact` vale true quando la punta tocca), slashH, slashV, thrust, parry, hit, death, threat.
- Il mantello, la scia della lama, le scintille e la polvere nascono in `boia.js`, senza altri file.
