// Dove si aggrappa ogni tentacolo del demone delle colonne, in modo che non si incrocino per chi guarda.
// Visti da chi gioca i tentacoli sono i raggi di una ruota: ognuno ha il suo angolo fisso attorno al corpo, nello stesso ordine in cui escono dalla carne.
// Su ogni colonna c'e' una sola altezza che cade su quel raggio (height): la presa sta li', scivola lungo il fusto quando corpo o occhio si spostano, e cambia colonna restando sul suo raggio.
import * as THREE from 'three';
const V3 = THREE.Vector3, TAU = Math.PI * 2, { clamp } = THREE.MathUtils, RAD = Math.PI / 180;
// dall'alto in basso, a destra e a sinistra di chi guarda (11 e 12 nascono dietro il corpo: passano fra due vicini)
const RIGHT = [10, 9, 8, 7, 12, 6, 5], LEFT = [0, 1, 2, 11, 3, 4], STEEP = 57 * RAD, SIDE = [], LIFT = [];   // da che parte, e quanto in alto (+1 cima, -1 fondo)
for (const [list, side] of [[RIGHT, 1], [LEFT, -1]]) list.forEach((id, k) => { SIDE[id] = side; LIFT[id] = 1 - 2 * k / (list.length - 1); });
export const REACH = 33;   // piu' lontano non si aggrappa: resta libero nel suo spicchio
const SAG = 20 * RAD;   // quanto pendono a meta' strada, tutti insieme

export function createColumnPlan({ demon, columns, keep = [], wall = null, random }) {
  const D = demon, a = new V3(), at = new V3(), eye = new V3(), f = new V3(), r = new V3(), u = new V3(), S = { eye, at };
  let open = 1; const tilt = (id) => { const k = LIFT[id]; return (42 + 24 * k) * RAD * (1 - open) + STEEP * k * open; }, gap = () => (STEEP * open + 24 * RAD * (1 - open)) / 3, slot = (id) => SIDE[id] > 0 ? tilt(id) : Math.PI - tilt(id);
  S.gap = gap; S.open = (k) => { open = clamp(k, 0, 1); };   // 0: tutti stretti verso l'alto (sale da dietro il muro), 1: ventaglio intero
  const turn = (x) => x - Math.round(x / TAU) * TAU;
  S.view = (body, from) => { at.copy(body); eye.copy(from); f.copy(at).sub(eye).normalize(); r.set(-f.z, 0, f.x); const flat = r.length();
    if (flat < .2) { a.set(1, 0, 0).applyQuaternion(D.body.quaternion); r.multiplyScalar(1 / Math.max(flat, 1e-4)).lerp(a, 1 - THREE.MathUtils.smoothstep(flat, .04, .2)); r.addScaledVector(f, -r.dot(f)); }   // proprio sopra la testa destra e sinistra si ribalterebbero: comanda il corpo, che si gira piano
    r.normalize(); u.crossVectors(r, f); dist = at.distanceTo(eye); return S; };
  // i raggi pendono (la corda fa la pancia ma i vicini pendono con lei); q: distanza dal corpo come la vede chi guarda, in metri
  let dist = 1; const sag = (id, q) => SAG * open * Math.sin(Math.PI * clamp((q - 2.6) / (Math.max(7, 12.5 - SIDE[id] * at.x) - 2.6), 0, 1)), ray = (id, q) => slot(id) - SIDE[id] * sag(id, q) * Math.cos(tilt(id));
  // di quanto quel punto e' fuori dal raggio del tentacolo
  S.off = (id, x, y, z) => { a.set(x, y, z).sub(eye); const d = Math.max(1, a.dot(f)), X = a.dot(r), Y = a.dot(u); return turn(Math.atan2(Y, X) - ray(id, Math.hypot(X, Y) / d * dist)); };
  // tiene un punto della corda dentro lo spicchio del suo tentacolo (ruota attorno all'asse occhio-corpo); vicino alla carne lo spicchio si allarga, perche' le radici non sono equidistanti
  S.keepIn = (id, P, k = 1) => {
    a.copy(P).sub(at); const x = a.dot(r), y = a.dot(u), q = Math.hypot(x, y) * dist / Math.max(1, dist + a.dot(f)); if (q < 2.6) return;
    const off = turn(Math.atan2(y, x) - ray(id, q)), w = gap() * (1 + sag(id, q) * Math.sin(tilt(id))) * (.43 + .5 * (1 - THREE.MathUtils.smoothstep(q, 3, 5.5)));
    const d = (w * .8 * Math.tanh(off / w) - off) * k * THREE.MathUtils.smoothstep(q, 2.6, 4), c = Math.cos(d), n = Math.sin(d), X = x * c - y * n - x, Y = x * n + y * c - y; P.addScaledVector(r, X).addScaledVector(u, Y);
  };
  S.low = (x, z) => keep.some((c) => c[0] === x && c[1] === z) ? 13 : 7.5;
  S.height = (id, x, z) => {   // l'altezza di quella colonna che cade sul raggio; null se il raggio non la tocca
    const X = x - eye.x, Z = z - eye.z, side = X * r.x + Z * r.z; if (side * SIDE[id] <= 0 || u.y < .12) return null;
    let an = slot(id), y = 0; for (let k = 0; k < 5; k++) { y = (Math.tan(an) * side - X * u.x - Z * u.z) / u.y; const d = Math.max(1, X * f.x + y * f.y + Z * f.z); an = ray(id, Math.abs(side / Math.cos(an)) / d * dist); }
    return X * f.x + y * f.y + Z * f.z > 2 ? y + eye.y : null;
  };
  // la colonna migliore per quel tentacolo: a portata, e non dove c'e' gia' un altro
  S.pick = (leg, root, floor = 0, here = null) => {
    let best = null, v = 1e9; for (const [x, z] of columns) { const y = S.height(leg.id, x, z); if (y === null || y < Math.max(floor, S.low(x, z)) || y > 98) continue;
      const d = Math.hypot(x - root.x, y - root.y, z - root.z); if (d > REACH) continue; let c = Math.max(0, 22 - y) * .8 + Math.abs(d - 16) * .25 + Math.max(0, d - 26) * 1.2 + Math.max(0, 6 - Math.hypot(x - root.x, z - root.z)) * 2 - (here && here.x === x && here.z === z ? 4 : 0);
      for (const l of D.legs) if (l !== leg && l.grip && l.grip.x === x && l.grip.z === z) c += Math.max(0, 3.4 - Math.abs(l.grip.y - y)) * 3; if (c < v) { v = c; best = { x, z, y, cost: c }; } }
    if (!best) return null; const up = LIFT[leg.id] >= 0 ? 1 : -1; best.pitch = up * (.11 + .04 * random()); best.turns = 1.25 + random() * .45; best.y1 = best.y + best.turns * TAU * 1.45 * Math.sin(best.pitch); return best;
  };
  // le coppie che si incrociano davvero, sulle corde disegnate (per i controlli). La base, dentro la sagoma del corpo e dietro il muro non conta
  const M = 28, line = (l) => { const w = l.was, N = w.length / 3, e = l.state === 'hold' ? l.l / l.ext * (N - 1) : N - 1, far = at.distanceTo(eye), o = []; for (let k = 0; k < M; k++) { const i = Math.round(e * (.1 + .9 * k / (M - 1))) * 3; a.set(w[i], w[i + 1], w[i + 2]).sub(eye); const d = a.dot(f), x = a.dot(r) / d, y = a.dot(u) / d; o.push(d < 1 || (wall && w[i + 2] < wall.z1 && w[i + 1] < wall.top) || (d > far - 1 && Math.hypot(x, y) * far < 3.4) ? null : [x, y]); } return o; };
  const cross = (A, B) => { for (let i = 1; i < M; i++) for (let j = 1; j < M; j++) { const p = A[i - 1], q = A[i], s = B[j - 1], t = B[j]; if (!p || !q || !s || !t) continue; const bx = q[0] - p[0], by = q[1] - p[1], dx = t[0] - s[0], dy = t[1] - s[1], w = bx * dy - by * dx; if (Math.abs(w) < 1e-10) continue; const m = ((s[0] - p[0]) * dy - (s[1] - p[1]) * dx) / w, n = ((s[0] - p[0]) * by - (s[1] - p[1]) * bx) / w; if (m >= 0 && m <= 1 && n >= 0 && n <= 1) return true; } return false; };
  S.check = (body, from, states = ['hold']) => { S.view(body, from); const L = D.legs.map((l) => states.includes(l.state) ? line(l) : null), o = []; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (L[i] && L[j] && cross(L[i], L[j])) o.push(i + '-' + j); return o; };
  return S;
}
