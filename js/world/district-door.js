// Il secondo arco nel muro destro del primo tunnel, accanto a quello del pianeta: porta nel quartiere bruciato.
// Per ora solo nella versione di Alice (?per=alice); ?quartiere=0 lo toglie. Sta tutto nella campata fra -6 e -9, prima del costolone a -8.
import { PKEY } from '../personal.js';

const q = new URLSearchParams(globalThis.location?.search ?? '');
export const DISTRICT = {
  on: PKEY === 'alice' && q.get('quartiere') !== '0',
  door: { side: 1, z: -6.72, w: 1.4, h: 2.08, spring: 1.38 },
};
