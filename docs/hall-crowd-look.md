# Sala della folla: grafica del mostro del tunnel

Approvata in Alice, ora in tutte le versioni (`?sala=orig` o «riduci movimento» tornano all'evento originale). Le creature del portale (`js/events/hall-portal.js`) usano lo stesso sistema grafico del mostro di fumo in fondo al tunnel.

## Cosa si condivide con il mostro del tunnel
- **Fumo**: il fragment shader di `js/events/smoke-look.js` (atlante di fumo, rete di venature, brace). La sala lo deriva con `hallLookFrag()`: nessuna copia del codice, solo sostituzioni dichiarate (tavolozza, tempo proprio, clip del portale, LOD).
- **Occhi e fratture**: `CRACK_FRAG` di `js/events/portal-eyes.js`, derivato con `hallCrackFrag()`. Un solo quad istanziato per creatura.
- **Texture sulla GPU**: `loadSmokeLookTextures()` e `loadEyeTextures()` le caricano una volta sola per tunnel e sala (nessuna schermata di caricamento: si preparano in `A.prepare`, come prima).
- Se le texture non si caricano (offline senza cache) restano il fumo e gli occhi di prima.

## Direzione artistica e parametri
`CROWD_PALETTES` (tavolozze: abisso con occhi rossi, blu notte, viola occulto, verde petrolio, bordeaux, grigio cenere) e `CROWD_LOOK` (intervalli delle variazioni) sono esportati e sovrascrivibili con `createHallPortal({ palettes, look })`:
larghezza, altezza, densita' del fumo, velocita' del tempo (volute e pulsazioni), oscillazione del corpo, intensita' di vene e occhi, rabbia, guadagno del colore (`smoke`), densita' globale (`dens`).
Ogni creatura ha 5 texel statici (`uLook`, una sola `DataTexture`) generati con un generatore casuale **separato**: la regia (percorsi, tempi) non cambia.
Nessuna sincronia: ogni creatura ha velocita' e sfasamento del tempo propri; i battiti delle vene e le volute non si allineano.

## Costo
- Nessuna luce dinamica. 6 chiamate di disegno per la sala (fumo, occhi procedurali dei fumi lontani, occhi/fratture dei mostri, portale, bagliore, nebbia alta, volto).
- LOD nel vertex shader: oltre ~7 m i mostri perdono particelle (fino al 70%) ma restano piu' grandi e piu' piene; oltre ~9 m una sola tessera; oltre ~14 m niente venature.
- Mostri medi: 96 particelle (48 in qualita' bassa), eroi 128 (64).
- Banco di prova: `labs/sala/` (`?t=16`, `?cz=-61` per vedere da vicino, `?q=low`, `?dpr=1`); `tools/check_hall_crowd_look_browser.cjs`.

## Laboratorio del Pac-Man (`labs/pacman/`)
`labs/pacman/` si apre già con portale aperto e mostri schierati (niente invasione), fermo un attimo prima del Pac-Man: "Risucchio ▶" lo fa partire, "Rimetti la scena" torna allo stato pronto, "Ripeti" lo rifà da solo dopo ogni modifica. Il pannello "Pac-Man (prova)" ha slider per posizione, grandezza, bocca, sguardo, campo visivo, imbuto, scie di fumo (quantità, giri, grandezza), vortice (giri, grandezza, lunghezza, velocità), alone, occhi e durata. Cambiano dal vivo e si ricordano nel browser; "Copia valori" mostra il JSON da incollare per fissarlo come predefinito (`PACMAN_TUNE` in `js/events/hall-pacman.js`). `?pm=0` toglie il Pac-Man dal laboratorio.
