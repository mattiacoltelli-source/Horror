// LA RECITA DEL PAC-MAN: come si muove la testa gigante (js/world/pacman-beast.js) sopra la sala. Nessun ciclo: tutto e' peso, cioe' molle che inseguono un'intenzione.
// Nasce di profilo come l'hai disegnato, apre un occhio, ti trova, si volta; sgancia la mandibola in due tempi, insegue i fantasmi inghiottendoli, morde, mastica, manda giu', ti guarda e si ritira nel buio.
import * as THREE from 'three';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ss = (v) => { v = clamp(v); return v * v * (3 - 2 * v); }, lerp = (a, b, k) => a + (b - a) * k;
const spring = (o, to, k, c, dt) => { o.v += (k * (to - o.x) - c * o.v) * dt; o.x += o.v * dt; return o.x; };
const pulse = (t, a, up, hold, down) => t < a ? 0 : ss((t - a) / up) * (1 - ss((t - a - up - hold) / down));

export const ACT = { near: 15.2, stare: 16.4, leave: 3.9 };   // leave: quanto dopo il morso se ne va
export function createPacmanAct({ beast, radius, dist, mouthAx }) {
  const g = beast.group, U = beast.U, V3 = THREE.Vector3, Q = THREE.Quaternion;
  const A = { group: g, beast, bit: false, roar: 0, shake: 0, dist, mouth: new V3(), front: new V3(), jaw: 0, open: 0 };
  const q = new Q(), w = new V3(), qT = new Q(), qB = new Q(), qe = new Q(), qi = new Q(), ax = new V3(), M = new THREE.Matrix4(), E = new THREE.Euler(0, 0, 0, 'YXZ'), f = new V3(), u = new V3(), x = new V3(), tmp = new V3(), back = new V3();
  const jaw = { x: 0, v: 0 }, D = { x: dist, v: 0 }, shift = { x: 0, v: 0 }, swell = { x: 0, v: 0 }, tongue = { x: 0, v: 0 }, brow = { x: 0, v: 0 }, gx = { x: 0, v: 0 }, gy = { x: 0, v: 0 }, side = { x: 0, v: 0 }, lift = { x: 0, v: 0 };
  const lids = [{ x: 0, v: 0 }, { x: 0, v: 0 }]; let T = 0, gulpAt = -9, gulps = 0, nextGulp = 0, saccade = 0, sx = 0, sy = 0, blinkAt = 9, seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  A.reset = () => { T = 0; A.bit = false; A.roar = A.shake = 0; A.dist = dist; gulpAt = -9; gulps = 0; nextGulp = 0; blinkAt = 9; seed = 5; w.set(0, 0, 0); for (const s of [jaw, shift, swell, tongue, brow, gx, gy, side, lift, ...lids]) s.x = s.v = 0; jaw.x = .72; D.x = dist; D.v = 0; g.visible = false; A.fresh = true; };
  // s: secondi da quando comincia a formarsi; feed: s in cui comincia ad aspirare; bite: s del morso (Infinity finche' non si sa); aim: verso dei fantasmi (-.2..+.2)
  A.update = (dt, { s, feed, bite, aim = 0, eye, C, R, P }) => {
    T += dt; const n = Math.max(1, Math.ceil(dt / .017)), h = dt / n;
    const after = s - bite, leave = after - ACT.leave, eating = s > feed && after < -.55, wind = feed - 1.5;   // wind: la mandibola comincia a sganciarsi prima
    // ---- intenzioni
    const profile = s < 3.3, breath = Math.sin(T * .9) * .5 + .5;
    let jT = .72, jk = 9, jc = 5.2, dT = dist, swT = .25 + .25 * breath, shT = 0, tgT = .15, brT = 0, yaw = 0, pitch = .10, roll = 0, k = 1.7, c = 2.15;
    if (s > 2.2) jT = lerp(.72, .07 + .05 * breath, ss((s - 2.2) / 2.4));
    if (s > 3.2 && s < wind) { brT = ss((s - 3.6) / 1.4); yaw = -.20 + .10 * Math.sin(T * .55); roll = .08 + .05 * Math.sin(T * .43 + 1); dT = lerp(dist, dist - 1.2, ss((s - 3.4) / 2)); }
    if (s >= wind && after < 0) {   // si raccoglie indietro, primo scatto, resta li' un attimo, poi si sgancia del tutto
      const a = s - wind; jk = a > .95 ? 34 : 15; jc = a > .95 ? 7.5 : 6.5; jT = a < .15 ? .05 : a < .95 ? .40 + .012 * Math.sin(T * 34) : .98 + .035 * Math.sin(T * 2.3) + .012 * Math.sin(T * 17);
      dT = a < 1 ? dist + 1.1 : lerp(dist - 3.6, ACT.near + 1.2, ss((s - feed) / 8)); brT = 1; swT = a < 1 ? .1 : 1.15 + .25 * Math.sin(T * 1.9); shT = a > .95 && a < 1.25 ? .07 : 0; tgT = a > 1.1 ? .75 + .25 * Math.sin(T * 1.3) : 0;
      pitch = a < 1 ? .30 : -.16 * (1 - ss((a - 1.1) / 1.3)) + .13 + .05 * Math.sin(T * .7); yaw = aim * 2.1 - .26 + .24 * Math.sin(T * .47) + .06 * Math.sin(T * 1.37 + 2); roll = -aim * .9 + .13 * Math.sin(T * .51 + .8); k = 3.0; c = 2.5;
      A.roar = a > .95 ? Math.exp(-(a - .95) * .9) : 0;
      if (eating && s > feed + 1.6) {   // inghiotte: la bocca si stringe, il boccone scende, poi si riapre
        if (!nextGulp) nextGulp = s + .5; if (s > nextGulp) { gulpAt = s; gulps++; nextGulp = s + 1.9 + rnd() * .9; }
        const gp = pulse(s, gulpAt, .16, .10, .55); jT -= .40 * gp; pitch += .10 * gp; tgT *= 1 - gp; dT -= .5 * gp;
      }
      if (after > -.55) { jT = 1.10; pitch = -.20; dT = ACT.near + 1.6; jk = 40; }   // spalanca ancora un attimo prima del morso
    }
    if (after >= 0) {
      jT = 0; jk = after < .5 ? 620 : 60; jc = after < .5 ? 30 : 11; dT = after < .35 ? ACT.near - 1.2 : ACT.stare; brT = 1; pitch = after < .35 ? .30 : .08; k = after < .6 ? 9 : 2.2; c = after < .6 ? 4 : 2.6; swT = .5; tgT = 0; A.roar = 0;
      const c1 = pulse(after, .62, .20, .02, .20), c2 = pulse(after, 1.14, .20, .02, .22); jT = .24 * c1 + .20 * c2; shT = .055 * c1 - .055 * c2; pitch += -.05 * (c1 + c2); roll = .06 * c1 - .06 * c2;
      if (after > 1.75 && gulpAt < bite) gulpAt = s; if (after > 1.75) { pitch = after < 2.5 ? -.12 : .06; swT = after < 2.5 ? .9 : .3; }
      if (after > 2.6) jT = .055 * ss((after - 2.6) / .8);
      if (leave > 0) { yaw = -.85 * ss(leave / 3); pitch = .02; roll = .14; dT = lerp(ACT.stare, dist + 1.5, ss(leave / 4)); k = 1.0; c = 1.9; jT = .03; }
    }
    // ---- palpebre e sguardo
    if (s > blinkAt) { if (s > blinkAt + .55) blinkAt = s + 2.6 + rnd() * 3.5; }
    const blink = s > blinkAt && !eating ? pulse(s, blinkAt, .12, .08, .30) : 0, squint = after > 2.4 && leave < 0 ? .62 : eating ? .80 : 1, wide = pulse(s, wind + .9, .15, .5, .8) * .25, sleepy = leave > 0 ? 1 - ss((leave - 1.0) / 1.6) : 1, shut = after > -.02 && after < .3 ? .25 : 1;
    const l0 = ss((s - 2.5) / 1.1) * (1 - .55 * pulse(s, 3.0, .15, .1, .4)), l1 = ss((s - 3.7) / .7);
    if ((saccade -= dt) < 0) { saccade = .5 + rnd() * 1.6; sx = (rnd() - .5) * .34; sy = (rnd() - .5) * .16; if (rnd() < .45) sx *= .15; }
    M.makeBasis(R, P, back.copy(C).negate()); qB.setFromRotationMatrix(M);
    if (A.fresh || profile) {   // di profilo: la bocca verso la sala, un filo girato verso chi guarda
      const a = mouthAx; f.set(Math.cos(a), Math.sin(a), .16).normalize(); u.set(Math.sin(a), -Math.cos(a), 0); x.crossVectors(u, f).normalize(); u.crossVectors(f, x); M.makeBasis(x, u, f); qT.setFromRotationMatrix(M).premultiply(qB);
      qe.setFromAxisAngle(tmp.set(0, 0, 1).applyQuaternion(qB), .035 * Math.sin(T * .8)); qT.premultiply(qe);
    } else { E.set(pitch, yaw, roll); qT.setFromEuler(E).premultiply(qB); }
    if (A.fresh) { q.copy(qT); A.fresh = false; }
    for (let i = 0; i < n; i++) {
      qe.copy(qT).multiply(qi.copy(q).invert()); if (qe.w < 0) qe.set(-qe.x, -qe.y, -qe.z, -qe.w); const sn = Math.hypot(qe.x, qe.y, qe.z), an = 2 * Math.atan2(sn, qe.w); ax.set(qe.x, qe.y, qe.z).multiplyScalar(sn > 1e-6 ? an / sn : 0);
      w.addScaledVector(ax, k * h).multiplyScalar(Math.exp(-c * h)); const wl = w.length(); if (wl > 1e-6) q.premultiply(qe.setFromAxisAngle(tmp.copy(w).divideScalar(wl), wl * h)).normalize();
      spring(jaw, jT, jk, jc, h); if (jaw.x < 0) { if (!A.bit && after >= 0) { A.bit = true; A.shake = 1; w.addScaledVector(R, .9); } jaw.x = 0; jaw.v *= -.18; } if (jaw.x > 1.16) { jaw.x = 1.16; jaw.v *= -.2; }
      spring(D, dT, after > -.1 && after < .5 ? 22 : 1.5, after > -.1 && after < .5 ? 7 : 2.2, h); spring(shift, shT, 60, 9, h); spring(swell, swT, 6, 3.6, h); spring(tongue, tgT, 7, 4, h); spring(brow, brT, 8, 5, h);
      spring(side, aim * 6, 1.4, 2.1, h); spring(lift, .16 * Math.sin(T * .7) + (after > 0 && after < .4 ? -.5 : 0), 3, 2.6, h);
      spring(lids[0], l0 * squint * sleepy * shut * (1 - blink) + wide, 160, 22, h); spring(lids[1], l1 * squint * sleepy * shut * (1 - blink) + wide, 160, 22, h);
    }
    A.shake *= Math.exp(-dt * 3.4); A.dist = D.x;
    // ---- posa
    g.position.copy(eye).addScaledVector(C, D.x).addScaledVector(R, side.x + .10 * Math.sin(T * .47)).addScaledVector(P, lift.x); g.quaternion.copy(q); g.scale.setScalar(radius);
    if (A.roar > .02) { const m = A.roar * .035 * radius; g.position.addScaledVector(R, Math.sin(T * 61) * m * .4).addScaledVector(P, Math.sin(T * 53 + 1) * m * .4); }
    g.updateMatrixWorld(true);
    // lo sguardo cerca te; mentre mangia segue i fantasmi e ogni tanto torna su di te
    tmp.copy(eye).sub(g.position).normalize().applyQuaternion(qi.copy(q).invert()); const onYou = eating ? (Math.sin(T * .9) > .55 ? 1 : 0) : 1, z = Math.max(.35, tmp.z);
    const wx = clamp(onYou ? tmp.x / z : aim * 1.6, -.42, .42) + sx * (onYou ? .16 : 1), wy = clamp(onYou ? tmp.y / z : -.36, -.40, .30) + sy * (onYou ? .16 : 1);
    for (let i = 0; i < n; i++) { spring(gx, wx, 260, 28, h); spring(gy, wy, 260, 28, h); }
    A.jaw = jaw.x; A.open = clamp(jaw.x / .95); const dark = leave > 0 ? 1 - .45 * ss((leave - 1.4) / 2.6) : 1, fight = eating || (s > wind + .95 && after < 0) ? 1 : 0;
    U.uTime.value = T; U.uJaw.value = jaw.x; U.uShift.value = shift.x; U.uSwell.value = swell.x; U.uTongue.value = tongue.x; U.uBrow.value = brow.x; U.uOpen.value.set(clamp(lids[0].x, 0, 1.25), clamp(lids[1].x, 0, 1.25)); U.uGaze.value.set(gx.x, gy.x);
    U.uPupil.value += ((after > 2.2 ? .05 : fight ? .12 : .45 - .25 * ss((s - 3.4) / 1.2)) - U.uPupil.value) * Math.min(1, dt * 3.5); const gl = (s - gulpAt) / 1.25; U.uGulp.value = gl >= 0 && gl < 1 ? gl : -1;
    U.uGlow.value += (fight * (.85 + .25 * Math.sin(T * 5.1) * Math.sin(T * 2.3)) - U.uGlow.value) * Math.min(1, dt * 3); U.uLit.value = dark;
    // non sfuma piu' a caso: si sfalda dal muso al retro (uGone), e il fumo nasce da li'
    U.uShow.value = leave > 0 ? 1 : ss((s - .5) / 3.1); U.uGone.value = leave > .5 ? lerp(-.12, 1.2, clamp((leave - .5) / 3.8)) : -1; U.uFade.value = lerp(.42, .06, ss((s - 1) / 3)) + (leave > 0 ? .16 * ss(leave / 3) : 0) + .008 * Math.max(0, D.x - 20);
    g.visible = U.uShow.value > .03 && U.uGone.value < 1.19;
    A.mouth.set(0, -.30 - .24 * A.open, .12).applyMatrix4(g.matrixWorld); A.front.set(0, -.42, 1.75).applyMatrix4(g.matrixWorld);
  };
  A.gone = (s, bite) => s - bite > ACT.leave + 4.4;
  A.reset(); return A;
}
