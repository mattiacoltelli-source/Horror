// Dove si aggrappa ogni tentacolo del demone delle colonne: tutti insieme, non uno alla volta, cosi' non si incrociano MAI per chi guarda.
// Le corde si confrontano come le vede chi gioca (proiettate sul piano fra l'occhio e il corpo); ricottura a pochi tentativi per fotogramma, nessuno scatto.
// La disposizione vale per piu' pose insieme (dove va il corpo, dov'e' adesso): cosi' le corde restano separate anche mentre si sposta.
// Uso: begin([{ p, q }...], occhio) -> step(tentativi) a ogni fotogramma -> alla fine ogni tentacolo ha leg.want.
import * as THREE from 'three';
import { SIZE } from '../world/demone.js';
const V3 = THREE.Vector3, TAU = Math.PI * 2, { clamp } = THREE.MathUtils, K = 9, P = K + 2, POSES = 3, HIT = 12;

export function createColumnPlan({ demon, columns, keep = [], random }) {
  const D = demon, n = () => D.legs.length, a = new V3(), b = new V3(), at = new V3(), eye = new V3(), R = [], Q = [], lines = [], best = [], cost = [], LEN = P * 2 * POSES, trial = new Float32Array(LEN), trial2 = new Float32Array(LEN), poses = Array.from({ length: POSES }, () => ({ p: new V3(), f: new V3(), r: new V3(), u: new V3() })); let NP = 1, f, r, u;
  const use = (k) => { ({ f, r, u } = poses[k]); };
  const S = { busy: false, target: at, eye: new V3(), crossings: 0, left: 0, total: 1, floor: 0, heat: 2.6 }; let forced = -1;
  const put = (x, y, z, out, i) => { a.set(x, y, z).sub(eye); const d = Math.max(1, a.dot(f)); out[i * 2] = a.dot(r) / d; out[i * 2 + 1] = a.dot(u) / d; };
  // la stessa curva che disegna demone.js: esce lungo la radice, fa un po' di pancia, arriva al fusto, lo avvolge
  const draw = (i, g, out) => { for (let k = 0; k < NP; k++) { use(k); rope(R[k][i], Q[k][i], g, out.subarray(k * P * 2, k * P * 2 + P * 2)); } use(0); return out; };
  const rope = (q, D3, g, out) => {
    const rho = g.rho ?? 1.45, dh = Math.max(rho * 1.02, Math.hypot(q.x - g.x, q.z - g.z)), cp = Math.cos(g.pitch), sp = Math.sin(g.pitch), th = Math.atan2(q.x - g.x, q.z - g.z) + g.hand * Math.acos(rho / dh);
    let c = 0; if (g.th0 !== undefined) { c = (th - g.th0) * g.hand; const w = (g.c || 0) * cp / rho; c += Math.round((w - c) / TAU) * TAU; c *= rho / cp; }
    const X = g.x + Math.sin(th) * rho, Y = g.y + c * sp, Z = g.z + Math.cos(th) * rho, tx = Math.cos(th) * cp * g.hand, tz = -Math.sin(th) * cp * g.hand, d = Math.hypot(X - q.x, Y - q.y, Z - q.z), m = .55 * d + 2.5; let px = 0, py = 0, pz = 0, len = 0; const pts = rope.pts;
    for (let i = 0; i < K; i++) { const t = i / (K - 1), h0 = (1 + 2 * t) * (1 - t) ** 2, h1 = t * (1 - t) ** 2 * m, h2 = t * t * (3 - 2 * t), h3 = t * t * (t - 1) * m, x = h0 * q.x + h1 * D3.x + h2 * X + h3 * tx, y = h0 * q.y + h1 * D3.y + h2 * Y + h3 * sp, z = h0 * q.z + h1 * D3.z + h2 * Z + h3 * tz; if (i) len += Math.hypot(x - px, y - py, z - pz); pts[i * 3] = px = x; pts[i * 3 + 1] = py = y; pts[i * 3 + 2] = pz = z; }
    const h = Math.sqrt(Math.max(0, d * 1.08 + .8 - len) * d / 2.44); for (let i = 0; i < K; i++) { const t = i / (K - 1); put(pts[i * 3], pts[i * 3 + 1] - h * 16 * t * t * (1 - t) ** 2, pts[i * 3 + 2], out, i); }
    const o = g.y1 > g.y ? .5 : -.5; put(g.x, g.y - o, g.z, out, K); put(g.x, g.y1 + o, g.z, out, K + 1); return out;
  }; rope.pts = new Float32Array(K * 3);
  const cut = (A, B) => { let c = 0; for (let k = 0; k < NP; k++) if (cross(A, B, k * P)) c++; return c; };
  const cross = (A, B, o) => {   // il primo tratto e' nascosto dal corpo: non conta
    for (let i = 1 + o; i < P - 1 + o; i++) { const ax = A[i * 2], ay = A[i * 2 + 1], ex = A[i * 2 + 2], ey = A[i * 2 + 3], bx = ex - ax, by = ey - ay, x0 = Math.min(ax, ex), x1 = Math.max(ax, ex), y0 = Math.min(ay, ey), y1 = Math.max(ay, ey);
      for (let j = 1 + o; j < P - 1 + o; j++) { const cx = B[j * 2], cy = B[j * 2 + 1], gx = B[j * 2 + 2], gy = B[j * 2 + 3]; if ((cx < x0 && gx < x0) || (cx > x1 && gx > x1) || (cy < y0 && gy < y0) || (cy > y1 && gy > y1)) continue; const dx = gx - cx, dy = gy - cy, q = bx * dy - by * dx; if (Math.abs(q) < 1e-9) continue; const s = ((cx - ax) * dy - (cy - ay) * dx) / q, t = ((cx - ax) * by - (cy - ay) * bx) / q; if (s >= 0 && s <= 1 && t >= 0 && t <= 1) return true; } } return false;
  };
  const hand = (q, D3, g) => {   // da che parte passare: quella che prosegue il verso del tentacolo
    const al = Math.atan2(q.x - g.x, q.z - g.z), k = Math.acos(Math.min(.98, 1.45 / Math.max(1.6, Math.hypot(q.x - g.x, q.z - g.z)))); let h_ = 1, v = -9; for (const h of [1, -1]) { a.set(g.x + Math.sin(al + h * k) * 1.45, g.y, g.z + Math.cos(al + h * k) * 1.45).sub(q).normalize(); const w = a.dot(D3) + .05 * random(); if (w > v) { v = w; h_ = h; } } return h_;
  };
  const clash = (g, k) => g.x === k.x && g.z === k.z && Math.min(g.y, g.y1) - 1.1 < Math.max(k.y, k.y1) && Math.max(g.y, g.y1) + 1.1 > Math.min(k.y, k.y1);
  const alone = (i, g) => {   // quanto la presa e' comoda per quel tentacolo, da solo
    const leg = D.legs[i], q = R[0][i], t3 = Q[0][i]; b.set(g.x, g.y, g.z).sub(q); const d = b.length() || 1, c = b.dot(t3) / d, dx = t3.dot(r), dy = t3.dot(u); b.set(g.x, g.y, g.z).sub(at); const gx = b.dot(r), gy = b.dot(u); let an = Math.atan2(gy, gx) - Math.atan2(dy, dx); an = Math.abs(an - Math.round(an / TAU) * TAU);
    return -c * 1.8 + Math.abs(d - 13) * .05 + Math.max(0, d - 24) * .8 + Math.max(0, 5 - Math.hypot(g.x - q.x, g.z - q.z)) * 1.4 + an * Math.min(1, Math.hypot(dx, dy) * 1.3) * 1.2 + (gx * dx < 0 ? 6 * Math.min(1, Math.abs(dx) * 4) : 0) + (g === leg.grip ? (i === forced ? 9 : 0) : 5);
  };
  const pairs = (i, g, line, skip = -1) => { let c = 0; for (let j = 0; j < n(); j++) if (j !== i && j !== skip && best[j]) { c += HIT * cut(line, lines[j]); if (clash(g, best[j])) c += 4; } return c; };
  const make = (i, like = null) => {   // una presa a caso, oppure vicino a una data
    const [x, z] = like ? [like.x, like.z] : columns[Math.floor(random() * columns.length) % columns.length], low = Math.max(S.floor, keep.some((c) => c[0] === x && c[1] === z) ? 13 : 7.5), up = Q[0][i].y > .1 ? 1 : Q[0][i].y < -.1 ? -1 : random() > .5 ? 1 : -1, pitch = up * (.15 + .09 * random()), turns = 1.3 + random() * .7, rise = turns * TAU * 1.45 * Math.sin(pitch), y = clamp(like ? like.y + (random() - .5) * 4 : at.y + Q[0][i].y * 12 + (random() - .5) * 20, low + Math.max(0, -rise), 98);
    const g = { x, z, y, y1: y + rise, pitch, turns, hand: 1 }; g.hand = hand(R[0][i], Q[0][i], g); return g;
  };
  const setPoses = (list, from) => {
    eye.copy(from); NP = Math.min(POSES, list.length); for (let k = 0; k < NP; k++) { const o = poses[k]; o.p.copy(list[k].p); o.f.copy(o.p).sub(eye).normalize(); o.r.set(-o.f.z, 0, o.f.x); if (o.r.lengthSq() < .01) o.r.set(1, 0, 0); o.r.normalize(); o.u.crossVectors(o.r, o.f); R[k] ??= []; Q[k] ??= [];
      for (let i = 0; i < n(); i++) { const l = D.legs[i]; R[k][i] = (R[k][i] || new V3()).copy(l.at).multiplyScalar(SIZE).applyQuaternion(list[k].q).add(o.p); Q[k][i] = (Q[k][i] || new V3()).copy(l.dir).applyQuaternion(list[k].q); } } use(0);
  };
  const now = (l) => l.next || (l.state !== 'back' && l.grip) || null;
  S.begin = (list, from, { force = -1, tries = 1100, floor = 0, heat = .7 } = {}) => {
    setPoses(list, from); S.eye.copy(from); at.copy(list[0].p); forced = force; S.floor = floor; S.heat = heat; S.left = S.total = tries; S.busy = true;
    for (let i = 0; i < n(); i++) { const l = D.legs[i]; lines[i] ??= new Float32Array(LEN); best[i] = now(l) || l.want || make(i); draw(i, best[i], lines[i]); cost[i] = alone(i, best[i]); }
  };
  // chi si muove adesso: fra quelli che devono, quello che lascia meno corde incrociate. Solo a piano fermo
  S.next = (list, from, ready) => {
    setPoses(list, from); let pick = null, v = 1e9; for (let i = 0; i < n(); i++) { const g = now(D.legs[i]); best[i] = g; lines[i] ??= new Float32Array(LEN); if (g) draw(i, g, lines[i]); }
    for (const l of ready) { const i = l.id; draw(i, l.want, trial); const c = pairs(i, l.want, trial) - pairs(i, best[i], lines[i]) * 1.2 - strainOf(i); if (c < v) { v = c; pick = l; } } return pick && { leg: pick, cost: v };
  };
  // le coppie di prese che si incrociano adesso
  S.check = (list, from) => { setPoses(list, from); const o = []; for (let i = 0; i < n(); i++) { const l = D.legs[i]; best[i] = l.state === 'hold' ? l.grip : null; lines[i] ??= new Float32Array(LEN); if (best[i]) draw(i, best[i], lines[i]); } for (let i = 0; i < n(); i++) for (let j = i + 1; j < n(); j++) if (best[i] && best[j] && cut(lines[i], lines[j])) o.push(i + '-' + j); return o; };
  const strainOf = (i) => { const g = best[i]; return g ? Math.max(0, Math.hypot(g.x - R[0][i].x, g.y - R[0][i].y, g.z - R[0][i].z) - 20) * .5 : 0; };
  const fixed = (i) => D.legs[i].stay > 0 && D.legs[i].state === 'hold';
  S.step = (count) => {
    if (!S.busy) return false; const N = n();
    for (let k = 0; k < count && S.left > 0; k++, S.left--) {
      const hot = S.heat * (S.left / S.total) ** 2 + .02, i = Math.floor(random() * N) % N; if (fixed(i)) continue;
      if (random() < .22) {   // due tentacoli si scambiano il posto
        const j = Math.floor(random() * N) % N; if (j === i || fixed(j) || Math.sign(Q[0][i].dot(r)) !== Math.sign(Q[0][j].dot(r))) continue; const gi = make(i, best[j]), gj = make(j, best[i]); draw(i, gi, trial); draw(j, gj, trial2); const ci = alone(i, gi), cj = alone(j, gj);
        const was = cost[i] + cost[j] + pairs(i, best[i], lines[i], j) + pairs(j, best[j], lines[j], i) + HIT * cut(lines[i], lines[j]), then = ci + cj + pairs(i, gi, trial, j) + pairs(j, gj, trial2, i) + HIT * cut(trial, trial2) + (clash(gi, gj) ? 4 : 0);
        if (then < was || random() < Math.exp((was - then) / hot)) { best[i] = gi; best[j] = gj; lines[i].set(trial); lines[j].set(trial2); cost[i] = ci; cost[j] = cj; }
      } else { const g = random() < .12 && D.legs[i].grip && D.legs[i].state === 'hold' ? D.legs[i].grip : make(i, random() < .4 ? best[i] : null); if (g === best[i]) continue; draw(i, g, trial); const c = alone(i, g), was = cost[i] + pairs(i, best[i], lines[i]), then = c + pairs(i, g, trial); if (then < was || random() < Math.exp((was - then) / hot)) { best[i] = g; lines[i].set(trial); cost[i] = c; } }
    }
    if (S.left > 0) return false; S.busy = false;
    // chi puo' restare dov'e' senza dare fastidio resta: si muove solo chi serve
    for (let m = 0; m < 2; m++) for (let i = 0; i < N; i++) { const l = D.legs[i], g = l.state === 'hold' ? l.grip : null; if (!g || g === best[i] || i === forced || Math.hypot(g.x - R[0][i].x, g.y - R[0][i].y, g.z - R[0][i].z) > 28) continue; draw(i, g, trial); if (pairs(i, g, trial) <= pairs(i, best[i], lines[i])) { best[i] = g; lines[i].set(trial); } } S.crossings = 0; for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) S.crossings += cut(lines[i], lines[j]);
    for (let i = 0; i < N; i++) D.legs[i].want = best[i]; return true;
  };
  return S;
}
