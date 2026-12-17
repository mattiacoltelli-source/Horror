# Buco nero (Sole nero)

Banco di prova: `/labs/buconero/` (cursori, confronto Originale/Nuovo, copia valori).

- `js/world/black-hole.js`: lente gravitazionale a raggi (Schwarzschild) su un solo quadrato che guarda la camera; disco di gas con rotazione differenziale, Doppler, rosso gravitazionale, anello di luce. Qualità: 56 passi (bassa) / 80 / 110.
- `js/world/black-hole-dust.js`: 28 (bassa) / 64 (alta) granelli di cenere che salgono a spirale verso il nucleo e si spengono. Nessuna allocazione per fotogramma.
- `js/world/black-sun.js`: nella cappella usa la lente solo con `?per=alice` (o `?buconero=new` in ogni versione); `?buconero=orig` torna a alone + disco di prima. Crescita e assorbimento (`setAbsorption`) invariati: con l'assorbimento il disco diventa più luminoso, veloce e granuloso, la polvere sale più in fretta.
- Controllo: `CHROMIUM_PATH=... node tools/check_black_hole_browser.cjs`.
