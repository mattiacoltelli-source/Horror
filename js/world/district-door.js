// Il secondo arco nel muro destro del primo tunnel, accanto a quello del pianeta: porta nel quartiere bruciato.
// Per ora solo nella versione di Alice (?per=alice); ?quartiere=0 lo toglie. Con due archi, la coppia sta centrata fra i costoloni a -2 e -8:
// quello del pianeta si sposta a planetZ, questo gli sta accanto, con lo stesso margine dalle due parti.
import { PKEY } from '../personal.js';

const q = new URLSearchParams(globalThis.location?.search ?? '');
export const DISTRICT = {
  on: PKEY === 'alice' && q.get('quartiere') !== '0',
  planetZ: -3.8,
  door: { side: 1, z: -6.2, w: 1.4, h: 2.08, spring: 1.38 },
};
