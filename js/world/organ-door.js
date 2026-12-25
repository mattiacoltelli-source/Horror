// Il varco del budello nel primo tunnel (parete sinistra, di fronte al murale infernale). Lo vedono tutte le
// versioni; ?budello=0 lo spegne.
const q = new URLSearchParams(globalThis.location?.search ?? '');
export const ORGAN = {
  on: q.get('budello') !== '0',
  door: { side: -1, z: -28.5, w: 1.5, h: 2.07, spring: 1.32 },
};
