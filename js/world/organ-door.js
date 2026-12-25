// Il varco del budello nel primo tunnel (parete sinistra, di fronte al murale infernale). Qui e' deciso chi lo vede:
// per ora solo la versione di Alice; ?budello=1 lo accende per provarlo, ?budello=0 lo spegne.
const q = new URLSearchParams(globalThis.location?.search ?? '');
export const ORGAN = {
  on: q.get('budello') !== '0' && (q.get('budello') === '1' || (q.get('per') || '').trim().toLowerCase() === 'alice'),
  door: { side: -1, z: -28.5, w: 1.5, h: 2.07, spring: 1.32 },
};
