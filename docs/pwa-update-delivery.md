# Consegna degli aggiornamenti PWA

La versione pubblica conteneva già le candele stabili, ma il client aggiornamenti
precedente ricontrollava soltanto al caricamento, al ritorno da pagina nascosta
e ogni 30 minuti. Il nuovo worker rimaneva poi in attesa di AGGIORNA. Questo
spiega un possibile ritardo; non permette di conoscere la cache del telefono
dell’utente da remoto.

## Recupero per client già installati

Aprire nello stesso browser dell’installazione:

https://mattiacoltelli-source.github.io/Horror/aggiorna.html?base=1&start=cappella

`aggiorna.html` è una pagina di supporto separata, non una schermata del gameplay.
Anche il vecchio worker raggiunge questo percorso nuovo. Il worker corrente la
richiede sempre dalla rete; la pagina non è nel precache. Registra/ricontrolla il
worker senza cache HTTP, aspetta l’installazione completa, attiva con il messaggio
`SKIP_WAITING` già esistente e riapre il gioco. Conserva i parametri della query
(inclusi quelli personalizzati), mantenendo la destinazione sulla stessa origine.
Non cancella localStorage, preferenze, checkpoint o registrazione della PWA.

Il sito copia esplicitamente questa pagina nella pubblicazione GitHub Pages.
Un parametro casuale aggiunto al link normale **non** è un rimedio equivalente:
il worker del gioco usa `ignoreSearch` quando cerca nella cache.

## Client aggiornato

- Registrazione con `updateViaCache: 'none'` e controllo esplicito iniziale.
- Rilevamento dei worker già installati o già in installazione, senza perdere
  l’evento di stato se era avvenuto prima dell’ascoltatore.
- Controlli su focus, pageshow, ritorno visibile e riconnessione; controlli
  periodici ogni minuto, limitati a menu, pausa e finale. Throttle di 30 secondi
  e deduplicazione delle richieste. Nessun controllo periodico durante il gioco.
- Si riutilizzano banner e pulsante AGGIORNA. Nessuna attivazione automatica
  periodica: il worker resta in attesa fino al pulsante, oppure al link di recupero.
- La prima installazione prende il controllo senza ricaricare il gioco appena
  inizializzato; dopo un aggiornamento applicato resta il singolo reload previsto.
- Un download incompleto dei file obbligatori fa fallire l’installazione:
  resta attiva la shell precedente completa. Non si promuove una shell parziale.
- In caso di connessione mancante la pagina di supporto offre Riprova e il link
  al gioco esistente. Nessuna cancellazione preventiva di cache/dati.

Nessuna modifica alla grafica, al gameplay o alle personalizzazioni. Nessun nuovo
backend o dipendenza. Il controllo si applica al client condiviso da tutti i
profili; le candele della cappella restano riservate alla versione generica.

## Verifiche

```sh
node tools/check_pwa_updates.cjs
node tools/visual-qa/test.cjs
# Test completo già presente, con server locale e service worker abilitati:
HPM_BASE_URL=http://127.0.0.1:PORT/ node tools/check_horror_perf_offline.cjs
```

Il nuovo test usa un browser e service worker reali con una piccola shell HTML
per isolare il ciclo di aggiornamento dalla preparazione WebGL. Parte dal codice
PWA/worker storico del commit `ee4a40b`, quindi richiede quel commit nella storia
locale. Il codice client/worker candidato viene letto dal checkout corrente.

Casi: vecchia cache → link di recupero → nuova shell; query personalizzata e dati
conservati; riconnessione nel menu; nessun controllo in partita; banner/pulsante
esistenti; errore 503 su un file obbligatorio con shell attiva preservata; retry;
ricaricamento offline; prima installazione senza reload; pagina offline a 320 px.
I test di questo ciclo non sono prove di FPS Android.

Risultati locali: tutti i casi del nuovo test PASS, 8/8 test dello strumento
visivo PASS. Test PWA completo PASS con shell `09e5cb6ff0`, asset invariati
`5187fd14a2`, tutti i 250 asset disponibili offline; cappella generica, cantina,
torre e profilo Yana senza errori JavaScript. Nessun dispositivo Android fisico
utilizzato per questi controlli.
