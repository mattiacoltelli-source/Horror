// RICONOSCIMENTO DEL PAC-MAN DISEGNATO CON IL DITO (sala della folla, versione Alice).
// Regola geometrica, nessuna intelligenza artificiale: un tratto che gira attorno a un centro per 200-345 gradi, con raggio abbastanza costante,
// cioe' un cerchio con la bocca aperta. Si accettano anche le linee finali verso il centro (la "fetta" tolta) e un tratto disegnato in piu' mosse.
// Restituisce anche dove e' la bocca (direzione dell'apertura sullo schermo) e la dimensione, cosi' il Pac-Man vero guarda da quella parte.

const TAU = Math.PI * 2;

export const SHAPE = { minSweep: 200 * Math.PI / 180, maxSweep: 345 * Math.PI / 180, maxResidual: .2, minRadius: .14, maxRadius: .6, minPoints: 8 };

// punti equidistanti lungo il tratto
export function resample(points, n = 64) {
  if (points.length < 2) return points.slice();
  const len = [0]; for (let i = 1; i < points.length; i++) len.push(len[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  const total = len[len.length - 1]; if (total < 1e-6) return [points[0]];
  const out = []; let j = 0;
  for (let k = 0; k < n; k++) {
    const d = total * k / (n - 1); while (j < len.length - 2 && len[j + 1] < d) j++;
    const s = (d - len[j]) / Math.max(1e-9, len[j + 1] - len[j]);
    out.push({ x: points[j].x + (points[j + 1].x - points[j].x) * s, y: points[j].y + (points[j + 1].y - points[j].y) * s });
  }
  return out;
}

// cerchio ai minimi quadrati (Kasa)
export function fitCircle(pts) {
  const n = pts.length; let mx = 0, my = 0; for (const p of pts) { mx += p.x; my += p.y; } mx /= n; my /= n;
  let suu = 0, svv = 0, suv = 0, suuu = 0, svvv = 0, suvv = 0, svuu = 0;
  for (const p of pts) { const u = p.x - mx, v = p.y - my; suu += u * u; svv += v * v; suv += u * v; suuu += u * u * u; svvv += v * v * v; suvv += u * v * v; svuu += v * u * u; }
  const det = suu * svv - suv * suv; if (Math.abs(det) < 1e-9) return null;
  const a = .5 * (suuu + suvv), b = .5 * (svvv + svuu), uc = (a * svv - b * suv) / det, vc = (b * suu - a * suv) / det;
  const cx = mx + uc, cy = my + vc; let r = 0; for (const p of pts) r += Math.hypot(p.x - cx, p.y - cy); r /= n;
  return { x: cx, y: cy, r };
}

// stroke: [{x,y}] in coordinate normalizzate (lato corto dello schermo = 1). Ritorna { ok, reason, ... }
export function recognizeStroke(stroke, opts = {}) {
  const S = { ...SHAPE, ...opts };
  if (!stroke || stroke.length < S.minPoints) return { ok: false, reason: 'short' };
  let pts = resample(stroke, 72), dropped = 0, c = fitCircle(pts);
  // se il tratto finisce con linee verso il centro (la fetta tolta), si tiene il pezzo continuo piu' lungo vicino al cerchio e si riadatta
  for (let it = 0; it < 3 && c; it++) {
    const ok = pts.map((p) => Math.abs(Math.hypot(p.x - c.x, p.y - c.y) - c.r) < c.r * .34);
    if (ok.every(Boolean)) break;
    let best = [0, 0], i = 0; while (i < ok.length) { if (!ok[i]) { i++; continue; } let j = i; while (j < ok.length && ok[j]) j++; if (j - i > best[1] - best[0]) best = [i, j]; i = j; }
    if (best[1] - best[0] < pts.length * .5) break;
    dropped += pts.length - (best[1] - best[0]); pts = pts.slice(best[0], best[1]); c = fitCircle(pts);
  }
  if (!c) return { ok: false, reason: 'degenerate' };
  if (c.r < S.minRadius || c.r > S.maxRadius) return { ok: false, reason: c.r < S.minRadius ? 'small' : 'large', radius: c.r };
  let res = 0; for (const p of pts) res += Math.abs(Math.hypot(p.x - c.x, p.y - c.y) - c.r); res /= pts.length * c.r;
  if (res > S.maxResidual) return { ok: false, reason: 'not-round', residual: res };
  // angolo percorso (srotolato) e coerenza del verso
  const ang = pts.map((p) => Math.atan2(p.y - c.y, p.x - c.x)); let tot = 0, pos = 0, neg = 0; const un = [ang[0]];
  for (let i = 1; i < ang.length; i++) { let d = ang[i] - ang[i - 1]; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; tot += d; un.push(un[i - 1] + d); if (d > 0) pos += d; else neg -= d; }
  const sweep = Math.abs(tot), consistent = Math.max(pos, neg) / Math.max(1e-9, pos + neg);
  if (consistent < .86) return { ok: false, reason: 'wobbly', consistent };
  if (sweep > S.maxSweep) return { ok: false, reason: 'closed', sweep };
  if (sweep < S.minSweep) return { ok: false, reason: 'open', sweep };
  const sgn = Math.sign(tot) || 1, gapMid = un[un.length - 1] + sgn * (TAU - sweep) / 2;
  return { ok: true, center: { x: c.x, y: c.y }, radius: c.r, sweep, gap: TAU - sweep, mouth: { x: Math.cos(gapMid), y: Math.sin(gapMid) }, residual: res, dropped };
}

// piu' tratti: prova l'ultimo, poi tutti insieme (chi alza il dito a meta' disegno)
export function recognize(strokes, opts) {
  if (!strokes.length) return { ok: false, reason: 'empty' };
  const last = recognizeStroke(strokes[strokes.length - 1], opts); if (last.ok) return last;
  if (strokes.length > 1) { const all = recognizeStroke([].concat(...strokes), opts); if (all.ok) return all; }
  return last;
}
