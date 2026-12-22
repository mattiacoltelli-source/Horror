// Materiali della sorella (tools/build_sorella.py): stesse regole nel gioco e nel banco labs/sorella.
// glow(v): luce propria della sagoma, 0.45 a riposo, piu' alta nel guizzo che la fa intravedere.
export const REST = 0.45;
export function dressSorella(model, { hairHex = null } = {}) {
  const L = { eyes: null, lit: [] };
  model.traverse((o) => {
    if (!o.isMesh) return; o.frustumCulled = false; const m = o.material; m.envMapIntensity = 0.12;
    if (m.name === 'skin_game' || m.name === 'head_game' || m.name === 'cloth_game') L.lit.push(m);
    if (m.name === 'hair' && hairHex != null) m.color.setHex(hairHex);   // versione personalizzata: i capelli della sorella hanno il suo colore
    if (m.name === 'ember') { m.emissiveIntensity = 3.2; L.eyes = o; }
  });
  L.glow = (v) => { for (const m of L.lit) m.color.setScalar(m.name === 'cloth_game' ? v * .8 : v); };
  L.glow(REST); return L;
}
