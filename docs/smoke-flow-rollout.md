# Fumo approvato: tutte le versioni — 5 dicembre 2026

Dopo l'approvazione della prova Laya, il medesimo effetto viene applicato alla
versione standard e a tutte le personalizzazioni, inclusi nomi generici e alias
Matilde/Mati. È stata rimossa soltanto la selezione riservata al profilo Laya.

Shader, correnti, occhi fermi, dissoluzione, intensità, tempi, numero di elementi,
grata e audio sono quelli approvati nel commit `2a9caaac`. Un test confronta
esattamente il codice del modulo con quella versione, ignorando solo i commenti.

Il percorso `drain-presence-laya.js` e l'identificativo tecnico `laya-flow-1`
restano invariati per conservare la continuità con la prova approvata; non
indicano più una limitazione al profilo Laya. Il modulo viene importato una
volta durante l'avvio e preparato prima dell'ingresso in gioco. Resta il
fallback originale in caso di errore di caricamento.

Budget invariato: 128 elementi, due draw call e 258 triangoli per fumo e occhi,
più la grata statica. Nessun nuovo asset o render pass. Movimento ridotto,
pausa, checkpoint e personalizzazioni continuano a usare i sistemi esistenti.

Verifiche:

- Controller/refiner reali: occhi fermi, stessi tempi e geometrie, 13 URL e
  profili tutti abilitati, codice identico alla prova approvata.
- Browser WebGL a 360 px: standard/alta, Yana/media, Matilde/alta e Laya/bassa
  con movimento ridotto; un solo import per sessione, pausa/ripresa, occhi
  ancorati e dissoluzione distante.
- Camminata touch continua della versione standard, senza blocchi del giocatore.
- PWA realmente offline su Yana, con modulo condiviso in cache e attivo.
- Foto/personalizzazioni, accessi alle stanze e otto test del Visual Director.

Comandi invariati: `check_laya_smoke.cjs` e `check_laya_smoke_browser.cjs` ora
verificano la distribuzione generale. I media diagnostici rimangono esclusi
dal deploy e dalla PWA. Non sono stati misurati FPS su Android fisico.

Cache shell: `3965e6d2ea`. Cache asset invariata: `078c735ff1`.
