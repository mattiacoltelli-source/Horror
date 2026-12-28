# The Voidblade

Personaggio per giochi futuri, **non collegato a NON GIRARTI**. Si guarda su `labs/voidblade/`.

| File | Cosa |
|---|---|
| `voidblade.glb` | cavaliere con scheletro, mantello e spada (~6.700 triangoli) |
| `voidblade-avatar.glb` | avatar spettrale con la sua lama (~9.700 triangoli) |
| `voidblade.js`, `titan.js` | gli stessi modelli per three.js, con le pose: e' la sorgente dei `.glb` |
| `fx.js` | scie, fulmine, buco nero, crepe (solo three.js, non stanno nei `.glb`) |

- Mosse (stessi nomi nei due file): `idle walk slash lightning blackhole slam guard summon`.
- Unita' in metri, guarda verso +Z, piedi a y=0. L'avatar va circa 1 m dietro il cavaliere. `walk` e' sul posto.
- Se cambi un modello o una posa, i `.glb` vanno riesportati (`GLTFExporter` di three, con le `clips`).
- Per un gioco vero: nel `.glb` l'avatar e' semplicemente trasparente (bordi e fumo sono uno shader in `titan.js`), e le mesh sono separate per osso: per il telefono conviene unirle.
