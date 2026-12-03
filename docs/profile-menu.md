# Menu nascosto delle versioni

Toccare sette volte rapidamente il titolo o una zona libera della schermata
iniziale apre l'elenco delle versioni predisposte. Scegliere un nome apre
direttamente la versione corrispondente. Non occorre un PIN. Funziona anche
prima di compilare il modulo del proprio nome, da ogni personalizzazione e
nella PWA aggiornata/offline.

I sette tocchi devono essere entro 2,5 secondi, senza pause superiori a mezzo
secondo. Toccare pulsanti, campi o menu azzera il conteggio e mantiene la loro
azione originale. Durante una partita il gesto è disattivato.

L'elenco è ricavato da `PRESETS` attraverso `personalVersions()` in
`js/personal.js`, senza duplicare profili, dati personali o immagini. Matilde e
Mati hanno una sola voce Matilde, con il link canonico `?per=matilde`; entrambi i
vecchi link continuano a funzionare. I collegamenti eliminano i parametri della
versione precedente e mantengono soltanto l'eventuale diagnostica `perf=1`.

Il modulo `js/ui/profile-menu.js`, il suo stile e il dialogo vengono caricati
soltanto dopo il gesto. Chiudendo il menu vengono rimossi dialogo, stile e
osservatori temporanei. Inizia il gioco senza elementi rimasti sopra la scena;
un import ancora in attesa viene ignorato se nel frattempo si preme Entra.

È una scorciatoia nascosta, non autenticazione: chi conosce il gesto può aprirla.
I link già condivisi restano pubblici e funzionano senza passare dal menu.

Verifica mirata: `PROFILE_BASE_URL=http://127.0.0.1:8251/ node tools/check_profile_menu_browser.cjs`.
Copre tocchi reali, conteggio, pausa ed esclusione dei controlli, nomi/alias,
link, selezione Yana, diagnostica, modulo nome, schermi piccoli, focus/Escape,
chiusura, import in ritardo e assenza di UI in partita. Cache shell aggiornata
con `tools/bump.sh`; cache degli asset pesanti invariata.
