# The Voidblade

Personaggio per giochi futuri, **non collegato a NON GIRARTI**. Si guarda su `labs/voidblade/`.

| File | Cosa |
|---|---|
| `voidblade.glb` | cavaliere con scheletro, mantello, spada e texture (~66.000 triangoli, 3,5 MB) |
| `voidblade-avatar.glb` | avatar spettrale con la sua lama (~53.000 triangoli, 2,9 MB) |
| `voidblade.js`, `titan.js` | gli stessi modelli per three.js, con le pose: e' la sorgente dei `.glb` |
| `fx.js` | scie, fulmine, buco nero, crepe (solo three.js, non stanno nei `.glb`) |
| `*.json`, `*.webp` | geometria e texture generate da `tools/voidblade/build.py` |

- Il buco nero nell'elsa e' 3D e animato (shader in `voidblade.js`); nei `.glb` restano sfera, anelli e schegge fermi.
- Il modello nasce dalle viste fotografiche in `tools/voidblade/src/`: `python3 -I tools/voidblade/build.py`.
- Mosse (stessi nomi nei due file): `idle walk slash lightning blackhole slam guard summon`.
- Unita' in metri, guarda verso +Z, piedi a y=0. L'avatar va circa 1 m dietro il cavaliere. `walk` e' sul posto.
- Se cambi un modello o una posa, i `.glb` vanno riesportati (`GLTFExporter` di three, con le `clips`).
- Per un gioco vero: nel `.glb` l'avatar e' semplicemente trasparente (bordi e fumo sono uno shader in `titan.js`), e le mesh sono separate per osso: per il telefono conviene unirle.
