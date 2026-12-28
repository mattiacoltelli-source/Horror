# La Valchiria

Guerriera con l'elmo cornuto e l'ascia runica. Pagina di prova: `labs/valchiria/` (non collegata al gioco).

- `build.py` corpo, armatura e atlante (~25 s); `ascia.py` ascia; `stoffe.py` stoffa e capelli; `mano.py` guanto (~75 s, forma presa dalla mano del Boia).
- Si lanciano con `python3 tools/valchiria/<nome>.py`; scrivono in `labs/valchiria/`. Le immagini di partenza sono in `src/`.
- `labs/valchiria/valchiria.js`: `createValchiria({ base, hands })` → `group, ready, play(mossa), update(dt), anims`. `effetti.js`: `createRuneFx(valchiria)` → `group, update(dt, camera)`.
- Gambe: tabella `LEG` e `muscle` in `build.py`. Polso: oltre 15° si inclina l'ascia, non la mano (`EASY`).
- Parametri della pagina: `m` mossa, `t` istante fermo, `az`/`el`/`d`/`y` inquadratura, `ui=0` senza pulsanti.
