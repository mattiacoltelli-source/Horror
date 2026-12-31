// LA NASCITA DEL COLOSSO: si arrampica fuori dal cratere. Un tentacolo sbatte sulle macerie, fa presa, tira; il corpo sale, cede un poco, tocca all'altro lato;
// crolla in avanti sulle braccia, poi si srotola dalla vita alla testa e si butta indietro per ruggire. Tutto dipende solo dal tempo t (secondi dallo scoppio).
// createNascita({ bones, B, J, group, body }) -> { curl: {arto: 0..1}, base(t), effort(t), apply(t), slams: [{ at, p (mondo) }] }; END = da qui in poi non tocca piu' niente
import * as THREE from 'three';

const V3 = THREE.Vector3, { smoothstep: ss, clamp, lerp } = THREE.MathUtils;
export const RISEN = 8.7, END = 12.1;
// chiavi [tempo, valore]: fra una e l'altra si parte di scatto e si arriva piano (k < .5) o il contrario
const curve = (keys, k = .5) => (t) => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; const [a, u] = keys[i], [b, v] = keys[i + 1], x = clamp((t - a) / (b - a), 0, 1), y = Math.pow(x, k < .5 && v > u ? .78 : 1); return lerp(u, v, y * y * y * (y * (y * 6 - 15) + 10)); };
const height = curve([[0, -15.9], [1.0, -14.6], [2.25, -9.7], [2.7, -10.4], [3.45, -7.4], [3.95, -8.0], [4.75, -5.0], [5.3, -5.7], [6.35, -2.2], [6.95, -2.9], [8.7, 0], [9.6, 0]], .4);
const pitch = curve([[0, .2], [2.3, .42], [2.7, .60], [3.45, .40], [3.95, .72], [4.75, .55], [5.3, 1.02], [6.35, .95], [6.95, 1.22], [8.35, .02], [9.5, -.44], [10.5, -.10], [11.3, 0]]);
const roll = curve([[0, 0], [2.2, -.10], [3.3, .36], [3.95, .12], [4.7, -.40], [5.35, .02], [6.2, .30], [6.95, .22], [7.4, .40], [8.4, -.06], [9.5, -.04], [11, 0]]);
const twist = curve([[0, 0], [2.3, .34], [3.4, -.34], [4.0, -.22], [4.8, .42], [5.5, .05], [6.2, -.22], [7.2, .12], [8.8, -.08], [10.6, 0]]);
// Le due prese di sxAlto sono sulla casa accanto (casa-vicina.js): prima il muro sfondato, poi piu' in alto, finche' il muro non cede.
// prese: arto, quando colpisce, quando molla, dove (nel cratere, +z verso chi guarda)
const GRIPS = [
  { arm: 'sxAlto', at: 2.35, off: 4.45, p: [-4.3, 3.5, 1.5], up: 4.2 }, { arm: 'dxAlto', at: 3.55, off: 5.45, p: [5.2, 1.5, 1.1], up: 3.4 },
  { arm: 'sxAlto', at: 5.12, off: 7.05, p: [-5.4, 4.9, 1.7], up: 2.6 }, { arm: 'dxBasso', at: 5.32, off: 7.05, p: [3.7, 1.0, 3.0], up: 1.8 },
  { arm: 'sxBasso', at: 5.75, off: 7.2, p: [-3.1, 1.0, 3.2], up: 1.4 }, { arm: 'dxAlto', at: 6.22, off: 7.75, p: [4.6, 1.0, 3.9], up: 2.6 },
];
const OPENS = { sxAlto: 7.05, dxAlto: 7.8, sxBasso: 7.2, dxBasso: 7.05, sxMedio: 6.7, dxMedio: 7.5 };   // quando ogni arto si distende
const SHARE = { vita: [.20, .34, 0], ventre: [.27, .28, .13], petto: [.28, .22, .27], spalle: [.25, .16, .42] };   // quanto si piega ogni tratto: avanti, di lato e torsione, ritardo in secondi

export function createNascita({ bones, B, J, group, body }) {
  const arms = {}; for (const { arm } of GRIPS) arms[arm] ??= (() => {
    const ids = J.arti[arm].ossa, b = ids.map((i) => bones[i]), tip = new V3(...J.arti[arm].punta).sub(b[b.length - 1].userData.at), off = b.map((_, i) => (i < b.length - 1 ? b[i + 1].userData.at.clone().sub(b[i].userData.at) : tip));
    return { b, off, len: off.map((o) => o.length()), rest: off.map((o) => o.clone().normalize()), P: Array.from({ length: b.length + 1 }, () => new V3()), long: 0, held: b.map(() => new THREE.Quaternion()), size: 1 };
  })(); for (const a of Object.values(arms)) a.long = a.len.reduce((s, x) => s + x, 0);
  const grips = GRIPS.map((g) => ({ ...g, q: new V3(), world: new V3(), set: false })), curl = {}, goal = new V3(), v = new V3(), w3 = new V3(), bow = new V3(), bend = new V3(), flat = Array.from({ length: 12 }, () => new THREE.Vector2()), Q = new THREE.Quaternion(), Qi = new THREE.Quaternion(), Qn = new THREE.Quaternion();
  // il profilo piano di un tentacolo piegato in tutto di k radianti; end2 e' la punta
  let end2 = flat[0]; const arc = (a, k) => { let run = 0; flat[0].set(0, 0); for (let i = 0; i < a.len.length; i++) { const h = a.len[i] / a.long, g = k * (.5 - run - h / 2); run += h; flat[i + 1].set(flat[i].x + Math.cos(g) * a.len[i], flat[i].y + Math.sin(g) * a.len[i]); } end2 = flat[a.len.length]; };
  // lo stesso arto che cambia presa va dritto dall'una all'altra, passando in alto
  grips.forEach((g, i) => { g.prev = grips.slice(0, i).reverse().find((o) => o.arm === g.arm) ?? null; if (g.prev) g.prev.next = g; });
  // l'urto di ogni colpo: il corpo affonda e trema, smorzandosi
  const shock = (t, f = 10, d = 4.2) => { let s = 0; for (const g of GRIPS) if (t > g.at) s += ss(t, g.at, g.at + .09) * Math.exp(-(t - g.at) * d) * Math.sin((t - g.at) * f); return s; };
  const strain = (t) => clamp((height(t + .04) - height(t - .04)) / .08 / 4, 0, 1);
  const N = { curl, base: (t) => height(t) - shock(t) * .22 + strain(t) * .05 * (Math.sin(t * 27) + Math.sin(t * 19.3)), effort: strain, slams: grips.map((g) => ({ at: g.at, p: g.world })),
    reset() { for (const g of grips) g.set = false; for (const a of Object.values(arms)) a.b[0].scale.setScalar(1); },
    // da chiamare prima della posa: quanto e' raccolto ogni arto
    before(t) { for (const k in OPENS) curl[k] = 1 - ss(t, OPENS[k], OPENS[k] + 1.9); },
    // dopo la posa: tronco che si srotola, inerzia, prese
    apply(t) {
      const vel = (height(t) - height(t - .10)) / .10, sh = shock(t, 12, 5);
      for (const k in SHARE) { const [f, s, lag] = SHARE[k], u = t - lag, r = B[k].rotation; r.x += pitch(u) * f + sh * .035; r.z += roll(u) * s; r.y += twist(u) * s; }
      // corno e braccia libere restano indietro rispetto al corpo, e lo superano quando si ferma
      const drag = (height(t - .16) - height(t - .30)) / .14, nod = (pitch(t - .45) - pitch(t - .60)) / .15;
      J.arti.corno.ossa.forEach((id, i) => { bones[id].rotation.x -= clamp(nod, -2, 2) * .05 * (i + 1); });
      for (const [k, side] of [['sxAlto', 1], ['sxMedio', 1], ['sxBasso', 1], ['dxAlto', -1], ['dxMedio', -1], ['dxBasso', -1]]) J.arti[k].ossa.forEach((id, i, l) => { const s = (i + 1) / l.length; bones[id].rotation.z += side * clamp(drag, -3, 5) * .030 * (.4 + s); bones[id].rotation.x -= clamp(nod, -2, 2) * .05 * s; });
      for (const a of Object.values(arms)) a.b[0].scale.setScalar(1);
      body.position.y = N.base(t); group.updateMatrixWorld(true);
      for (const g of grips) {
        const lift = g.prev ? g.prev.off : g.at - .95, end = g.next ? g.off : g.off + 1.5; if (t < lift || t >= end) continue; const a = arms[g.arm];
        if (t >= g.off) {   // molla: la spalla parte per prima, la punta frusta per ultima
          a.b.forEach((b, i) => { b.quaternion.slerpQuaternions(a.held[i], Qn.copy(b.quaternion), ss(t, g.off + i * .09, g.off + .75 + i * .09)); }); a.b[0].scale.setScalar(lerp(a.size, 1, ss(t, g.off, end))); continue;
        }
        if (!g.set || t < g.at) { g.world.set(...g.p).applyMatrix4(group.matrixWorld); g.set = true; }   // una volta piantato non si muove piu'
        const w = g.prev ? 1 : ss(t, lift, lift + .5), P = a.P, n = a.b.length;
        a.b.forEach((b, i) => b.getWorldPosition(P[i])); P[n].copy(a.off[n - 1]).applyMatrix4(a.b[n - 1].matrixWorld);
        // si alza sopra la testa, poi cala di schianto; quando molla frusta verso l'alto e in fuori
        const fall = 1 - Math.pow(clamp((t - (g.at - .24)) / .24, 0, 1), 2.4), high = t < g.at ? fall * (g.prev ? ss(t, lift, g.at - .28) : 1) : 0; goal.copy(g.world); if (g.prev && t < g.at) goal.lerpVectors(g.prev.world, g.world, ss(t, lift, g.at - .1)); v.copy(g.world).sub(P[0]).setY(0).normalize();
        goal.y += g.up * high; goal.addScaledVector(v, -.8 * high); goal.lerpVectors(P[n], goal, w);
        const dist = P[0].distanceTo(goal), s = lerp(1, clamp(dist / (a.long * .82), 1.28, 1.6), w), root = w3.copy(P[0]);
        // il tentacolo e' un arco di lunghezza fissa fra spalla e presa: una soluzione sola, quindi mai uno scatto. Si inarca in alto e in avanti
        const u = v.copy(goal).sub(root).normalize(), d = bow.set(0, 1, .55).transformDirection(group.matrixWorld); d.addScaledVector(u, -d.dot(u)).normalize();
        let lo = 0, hi = 6; for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; arc(a, m); if (Math.hypot(end2.x, end2.y) * s > dist) lo = m; else hi = m; }
        arc(a, lo); const turn = Math.atan2(end2.y, end2.x), c = Math.cos(turn), q = Math.sin(turn);
        for (let i = 1; i <= n; i++) { const x = flat[i].x * s, y = flat[i].y * s; bend.copy(root).addScaledVector(u, x * c + y * q).addScaledVector(d, y * c - x * q); P[i].lerp(bend, w); }
        // dai punti alle ossa
        a.b[0].parent.getWorldQuaternion(Q); a.b[0].scale.setScalar(a.size = s); const m = clamp(w * 2.5, 0, 1);
        for (let i = 0; i < n; i++) { v.copy(P[i + 1]).sub(P[i]).normalize().applyQuaternion(Qi.copy(Q).invert()); Qn.setFromUnitVectors(a.rest[i], v); a.b[i].quaternion.slerp(Qn, m); a.held[i].copy(a.b[i].quaternion); Q.multiply(a.b[i].quaternion); }
      }
    },
  };
  return N;
}
