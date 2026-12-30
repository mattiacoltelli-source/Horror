// La porta sul quartiere bruciato nel primo tunnel (parete sinistra, pochi passi dall'ingresso: piu' avanti c'e' il cartello della piega; il varco deve stare tutto in una campata di 3 m). ?quartiere=0 la toglie.
const q = new URLSearchParams(globalThis.location?.search ?? '');
export const DISTRICT = {
  on: q.get('quartiere') !== '0',
  door: { side: -1, z: .95, w: 1.4, h: 2.08, spring: 1.38 },
};
