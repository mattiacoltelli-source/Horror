// LA CASA ACCANTO al cratere: il colosso ci si aggrappa per uscire. Il primo tentacolo sfonda l'angolo del tetto e fa presa sul muro rotto; a ogni spinta cade altro;
// poi si appoggia piu' in alto e, quando si drizza, il muro cede sotto il peso. Resta un troncone. I tempi seguono le prese in colosso-nascita.js.
import * as THREE from 'three';
import { createCrollo } from './crollo.js';

const { lerp, clamp } = THREE.MathUtils;
// profilo di cio' che resta: [z, quota]; z = -4.5 e' il lato verso il cratere
const EDGE = [[-4.0, 2.2], [-5.2, 2.7], [-6.2, 3.1], [-7.2, 3.5], [-7.9, 5.4], [-8.5, 8.0], [-8.9, 20]];
const edge = (z) => { let i = 0; while (i < EDGE.length - 2 && z < EDGE[i + 1][0]) i++; const [a, u] = EDGE[i], [b, v] = EDGE[i + 1]; return lerp(u, v, clamp((z - a) / (b - a), 0, 1)); };
const FIRST = [51.2, -5.6], LEAN = [51.0, -6.7];   // dove picchia, dove si appoggia (x, z)
export const FALLS = [2.22, 3.1, 5.05, 7.0];       // i quattro crolli

export function createCasaVicina(src) {
  return createCrollo(src, {
    keep: (x, y, z) => y < edge(z) + Math.sin(x * 2.3 + z * 3.1) * .32 + Math.sin(x * 5.7 - z * 4.3) * .18,
    when(x, y, z) {
      const d = Math.hypot(x - FIRST[0], z - FIRST[1]), l = Math.hypot(x - LEAN[0], z - LEAN[1]);
      if (d < 1.5 && y > 3) return FALLS[0] + Math.max(0, 8 - y) * .03; if (y < 5.0 && z < -5.7) return FALLS[3] + (y > 4.2 ? 0 : .12);   // il gradino su cui si appoggia
      if (z > -6.0) return FALLS[0] + .10 + d * .10; if (l < 1.0 && y < 7.2) return FALLS[2]; return FALLS[1] + clamp((-6 - z) * .22 + (12 - y) * .05, 0, .9);
    },
    push: (x, y, z, v, r) => v.set(-(.3 + r() * 2.0) * (x < 52.5 ? 1 : .4), r() * 1.6 - .2, (z > -6 ? .2 : -.1) + (r() - .5) * 1.6),
    heap: (x, z) => .15 + 1.5 * Math.exp(-((x - 52) ** 2) * .10 - ((z + 6.2) ** 2) * .22),
  });
}
