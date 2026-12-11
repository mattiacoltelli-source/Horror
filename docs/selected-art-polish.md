# Torcia, affreschi e luce della cappella

La torcia ora conserva meglio i dettagli sulle superfici vicine. Gli affreschi
si raccordano alla muratura attraverso intonaco eroso; volto, mani e altare della
cappella ricevono accenti locali, mantenendo scuro il resto dell'ambiente.
Le modifiche sono comuni alla versione generica e alle personalizzazioni.

## Luce e materiali

- La stessa SpotLight del giocatore usa una sorgente virtuale arretrata di
  55 cm, intensità normale 32 invece di 34, apertura 0,55 e penombra completa.
  Il minore picco ravvicinato e il fascio più ampio riducono la zona bianca
  centrale. Batteria, blackout, stutter e intensità imposte dagli eventi
  mantengono i loro controlli; nessun raycast, luce o passaggio aggiuntivo.
- Un atlante CanvasTexture condiviso 256×256 contiene quattro sagome di
  intonaco, con bordi asimmetrici, crepe laterali e differenze del pigmento.
  L'UV del dipinto rimane originale; UV1 seleziona il settore della maschera.
  Il centro resta opaco e si conserva anche la trasparenza dell'immagine.
  Lo stesso campionamento già usato per l'alpha fornisce l'usura del colore.
  Una geometria statica poco suddivisa, profonda al massimo 6 mm, risponde
  alla luce senza spostare l'opera dalla parete. Nessun aggiornamento per frame.
- Il trattamento interessa tunnel, sala della folla, magazzino, torre e gli
  affreschi della cappella già dotati di maschera. Nella torre cambiano
  leggermente quota e dimensione di tre dipinti, interrompendo la fascia
  uniforme. Fotografie, scritte, cantina e relativi indizi rimangono originali.
- Sulla statua una luce fredda radente evidenzia un lato del volto e del
  cappuccio; un accento caldo separa le mani. Il contributo viene scritto una
  volta nei colori dei vertici, tenendo conto delle normali. L'altare usa un
  piccolo campo interpolato sui vertici per il rimbalzo caldo di bordo e lati,
  riutilizzando il campione del dipinto. Aumenta poco il rimbalzo già simulato
  sul basamento. Nessuna luce dinamica aggiunta o illuminazione globale alzata.
  Candele ferme, acqua, pavimento, cielo e Sole Nero mantengono la loro logica.

## Verifiche

Sono state osservate anche sette pose ad alta qualità nella versione Mati,
inclusi torcia, murale, volto, mani, altare, affresco e simbolo. Nessun errore
JavaScript, shader o richiesta fallita nelle acquisizioni.

Confronto prima/dopo su 21 pose verticali 360×804, qualità media fissata,
esposizione originale e seed identico. Sono state osservate le tavole complete
e immagini originali di torcia, affreschi e altare. La prima passata sulla
statua era troppo discreta: gli accenti sono stati aumentati e riacquisiti.

In tutte le 21 pose le draw call restano identiche; i piccoli pannelli aggiungono
da 46 a 318 triangoli nelle viste interessate. Dopo lo stesso percorso di
preparazione il renderer conta ancora 181 geometrie, 414 texture e 161 programmi.
Sono conteggi di oggetti, non una misura dei byte GPU: l'atlante passa da 128² a
256², con circa 256 KiB aggiuntivi stimati includendo le mipmap. Nessun nuovo
file immagine da scaricare. [Dati e hash dei sorgenti](selected-art-polish-validation.json).

```sh
node --experimental-vm-modules tools/check_selected_visual_polish.cjs
node --experimental-vm-modules tools/check_chapel.cjs
node tools/check_scene_preparation.cjs
node tools/check_chapel_ascent_browser.cjs
node tools/check_pwa_updates.cjs
node tools/visual-qa/selected-art.cjs --quality mid --out /tmp/selected-art
```

La prova del finale a qualità bassa controlla interazione sul simbolo, ascesa,
pausa, visione cosmica, conclusione unica e assenza di download o compilazioni
durante il passaggio. Le acquisizioni sono ispezioni di Chromium con SwiftShader,
non una partita continua o una misura degli FPS Android. I tempi del test del
finale non costituiscono un confronto prestazionale prima/dopo.
La fixture PWA passa recupero del vecchio client, proposta d'aggiornamento,
conservazione di dati e URL personalizzato, fallback dopo installazione fallita
e ricaricamento offline.

Il tool accetta anche `--quality high`, `--profile mati`, `--root CHECKOUT` e
`--shot` con ID separati da virgola. Media e confronti restano fuori da Git e
dalla cache pubblica. Prima del commit viene eseguito `tools/bump.sh`: questa
modifica aggiorna solo la shell della PWA, mantenendo la cache degli asset.
