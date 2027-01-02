// IL DEMONE DELLE COLONNE, la regia (in tutte le versioni, al posto del vortice di fumo; stessa interfaccia, cosi' chapel.js non distingue).
// Arriva da dietro il muro di fondo: prima le punte dei tentacoli che tastano il bordo, poi la presa sulle colonne, poi il corpo che si issa e scavalca. Mai dal nulla.
// Finche' le candele durano resta lassu', fra i fusti.
// Quando l'ultima candela cala scende fra i fusti, copre il buco nero, ti segue di colonna in colonna; poi resta sospeso qualche metro sopra la tua testa (mai sulla strada), ti fissa, apre gli occhi e i sedici parlano (sono loro, li' dentro).
// Sul sigillo ti lascia e risale. Quando ascendi, il buco nero lo strappa dalle colonne e se lo prende.
// Le prese scivolano lungo i fusti; quando una non arriva piu' il tentacolo si ritira, cerca un'altra colonna e la avvolge. Il corpo si tira solo se abbastanza tentacoli tengono. Dove si aggrappano lo dice column-plan.js, perche' non si incrocino mai.
import * as THREE from 'three';
import { createDemone, SIZE } from '../world/demone.js';
import { createDemoneVoice } from '../audio/demone.js';
import { createColumnPlan, REACH } from './column-plan.js';
import { SOUL_LINES } from './demon-lines.js';

const V3 = THREE.Vector3, { smoothstep: ss, clamp, lerp } = THREE.MathUtils, TAU = Math.PI * 2;
export const DEMON_TIMES = { arrive: 0, hunt: 7.5, close: 18.5 };   // secondi da quando le candele calano
const WALL = { z0: -873.2, z1: -872, top: 48 };   // il muro di fondo (impossible-chapel.js)
// l'arrivo: secondi, poi dove sta il corpo
const CLIMB = [[0, 7.5, 21, -882], [3.2, 7.2, 32, -882], [6.8, 6.4, 38, -881.5], [9.6, 6.8, 48, -881], [12.2, 6, 58, -879.5], [14.8, 3.4, 60.5, -871], [17.4, .5, 58, -860]];   // di lato: al centro lo coprirebbe la statua
const HANGS = { up: 21, ahead: 8.5, slack: 2.2 };   // sospeso sopra chi gioca: altezza, quanto avanti, quanto ci si puo' muovere prima che si sposti
const KEEP = [[-12.5, -823], [12.5, -836]];   // colonne con un volto o un rilievo in basso: niente tentacoli sopra

export function createColumnDemon({ scene, columns, sun, audio, low = false }) {
  const group = new THREE.Group(); group.name = 'demone'; scene.add(group);
  const cols = columns.map(([x, z]) => [x, z]), D = createDemone({ parent: group, columns: cols, wall: WALL, sun, low }), voice = createDemoneVoice(() => audio?.bus?.()), sunAt = new V3(...sun);
  const A = { group, demon: D, t: 0, clock: 0, phase: 'idle', ready: false, done: false, line: '', lineK: 0, sigGlow: 0, fogBoost: 0, eyesOpen: false, tE: -1, tR: -1, tS: -1, sigil: new V3(0, 0, -839), snd: { x: 0, y: 30, z: -840, level: 0, wind: 0, souls: 0, rot: .4 }, shown: false, steps: 0 };
  let seed = 31; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pos = D.body.position, vel = new V3(), goal = new V3(), eye = new V3(), fwd = new V3(), a = new V3(), b = new V3(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'); let yaw = 0, pitch = .2, beat = 0, open = 0, fog = null, groanAt = 0, pace = 1;
  const pan = (p) => { a.copy(p).sub(eye); const l = Math.hypot(a.x, a.z) || 1; return (a.x * -fwd.z + a.z * fwd.x) / l; }, near = (p) => clamp(1.25 - p.distanceTo(eye) / 52, .15, 1);

  // ---------------------------------------------------------------- scegliere un fusto
  const side = (leg, g) => {   // da che parte passare: quella che prosegue il verso del tentacolo
    const d = Math.hypot(leg.R.x - g.x, leg.R.z - g.z), al = Math.atan2(leg.R.x - g.x, leg.R.z - g.z), k = Math.acos(Math.min(.98, 1.5 / Math.max(1.6, d))); let best = 1, v = -9;
    for (const h of [1, -1]) { a.set(g.x + Math.sin(al + h * k) * 1.5, g.y, g.z + Math.cos(al + h * k) * 1.5).sub(leg.R).normalize(); const s = a.dot(leg.D) + .12 * rnd(); if (s > v) { v = s; best = h; } } return best;
  };
  // ogni tentacolo sul suo raggio (column-plan.js); dove sara' il corpo fra poco serve solo a scegliere colonne a portata
  const plan = A.plan = createColumnPlan({ demon: D, columns: cols, keep: KEEP, wall: WALL, random: rnd }), ahead = new V3(), root = new V3();
  D.fan = (id, P) => { if (A.phase !== 'torn') plan.keepIn(id, P); };
  const clears = (leg, g) => leg.R.z > WALL.z0 || lerp(leg.R.y, g.y, (WALL.z0 - leg.R.z) / (g.z - leg.R.z)) > WALL.top + 1.5;
  const choose = (leg) => { root.copy(ahead).sub(pos).add(leg.R); return plan.pick(leg, root, pos.z < WALL.z1 + 2 ? WALL.top + 2 : 0, leg.grip); };
  // scivola lungo il fusto per restare sul raggio: solo quando se n'e' allontanato, e con calma
  const slide = (leg, dt) => {
    const gap = plan.gap(), g = leg.grip, y = plan.height(leg.id, g.x, g.z), off = Math.abs(plan.off(leg.id, g.x, g.y, g.z)); if (off > gap * .24) leg.slip = true; else if (off < gap * .08) leg.slip = false;
    const to = y === null ? g.y : clamp(y, plan.low(g.x, g.z) + Math.max(0, g.y - g.y1), 98), want = leg.slip ? clamp((to - g.y) * 1.6, -1, 1) * Math.min(Math.abs(to - g.y) * 1.6, 9 + vel.length() * 1.3) : 0; leg.sv = (leg.sv || 0) + (want - (leg.sv || 0)) * (1 - Math.exp(-dt * 6)); g.y += leg.sv * dt; g.y1 += leg.sv * dt;
    leg.bent = off > gap * .6; leg.need = off * 4 + (y === null || y < plan.low(g.x, g.z) - 2 || y > 100 ? 3 : Math.max(0, leg.C_ - 27) * .15 + Math.max(0, Math.abs(y - g.y) - 9) * .2 + Math.max(0, off - gap * .4) * 8);
  };
  const release = (leg) => { if (leg.state !== 'hold') return; leg.state = 'leave'; leg.tm = 0; A.steps++; voice.slide(near(leg.grip.C), pan(leg.grip.C)); };
  // un passo: si ritira lungo la sua linea fino a un moncone, poi si riallunga lungo quella nuova e si avvolge. Mai uno sventolio davanti agli altri
  const SPEED = 13, legStep = (leg, dt) => {
    if (leg.grip) { leg.C_ = leg.grip.C.distanceTo(leg.R); slide(leg, dt); } const k = pace * leg.speed, run = Math.max(4, (leg.L || 30) - leg.free); leg.tm += dt * k; leg.pull = leg.state === 'hold' ? Math.min(1, leg.pull + dt) : Math.max(0, leg.pull - dt * 2);
    if (leg.state === 'leave') { if (leg.bent) leg.out = Math.max(0, leg.out - dt * k * SPEED * 2.4 / run); else leg.out = Math.min(leg.out, 1 - ss(leg.tm * SPEED * 1.25 / run, 0, 1)); if (leg.out <= 0) { leg.state = 'back'; leg.tm = 0; } }
    else if (leg.state === 'back') { leg.hold = 1 - ss(leg.tm, 0, .7); if (leg.hold <= 0) { leg.grip = null; leg.state = 'free'; leg.tm = 0; leg.wait = .1 + rnd() * .2; } }
    else if (leg.state === 'free') { if (A.phase !== 'torn' && leg.tm > leg.wait) { leg.wait = leg.tm + .15; const g = choose(leg); if (g && clears(leg, g)) { g.hand = side(leg, g); leg.slip = false; leg.sv = 0; D.grab(leg, g); leg.hold = .001; leg.out = 0; leg.state = 'reach'; leg.tm = 0; } } }
    else if (leg.state === 'reach' || leg.state === 'wind') {
      leg.hold = clamp(.001 + ss(leg.tm, 0, .7), 0, 1); leg.out = ss((leg.tm - .5) * SPEED / run, 0, 1);
      if (leg.state === 'reach' && leg.ext >= leg.l) { leg.state = 'wind'; const c = leg.grip.C, n = near(c); voice.slam(n * .8, pan(c)); D.burst(leg.grip.x, c.y, leg.grip.z, .6); }
      if (leg.out >= 1 && leg.hold >= 1) { leg.state = 'hold'; leg.tm = 0; const g = leg.grip; voice.creak(near(g.C), pan(g.C)); D.burst(g.x, lerp(g.y, g.y1, .5), g.z, 1); }
    }
  };
  const aim = (to) => { ahead.copy(to).sub(pos); const d = ahead.length(); if (d > 11) ahead.multiplyScalar(11 / d); ahead.add(pos); plan.view(pos, eye); };
  const gait = (dt, travel) => {
    const held = D.legs.filter((l) => l.state === 'hold').length; beat -= dt * pace; if (beat > 0 || D.legs.length - held >= (D.legs.some((l) => l.state === 'hold' && l.bent) ? 4 : travel > 3 ? 3 : 1)) return held;
    let go = null, v = 1.8; for (const l of D.legs) if (l.state === 'hold' && l.need > v && (l.bent || l.tm > 2.5)) { const g = choose(l); if (g ? g.x !== l.grip.x || g.z !== l.grip.z : l.C_ > REACH + 4) { v = l.need; go = l; } } beat = .35; if (go) release(go); return held;
  };
  const settle = () => { for (const l of D.legs) { l.speed = .85 + rnd() * .35; l.pull = 1; l.squeeze = 1; l.tm = 0; l.fresh = true; } };
  const pose = (dt, camera) => { e.set(pitch + .05 * Math.sin(A.clock * .6), yaw + .05 * Math.sin(A.clock * .43 + 1), .09 * Math.sin(A.clock * .37) + clamp(-vel.x * .035, -.2, .2)); D.body.quaternion.setFromEuler(e); D.vmax = vel.length() * 1.3; D.near = A.phase === 'torn' ? null : eye; plan.view(pos, eye); D.step(dt, A.clock, camera, fog); };

  A.setSigil = (x, y, z) => A.sigil.set(x, y, z); A.setDetail = () => {}; A.setHidden = (v) => { D.group.visible = A.shown && !v && D.ok; };
  A.prepare = async (renderer) => { await D.ready; D.prepare(renderer); A.ready = D.ok; };
  A.clear = () => { A.phase = 'idle'; A.shown = false; D.group.visible = false; D.hide?.(); A.t = 0; A.tE = A.tR = A.tS = -1; A.done = A.eyesOpen = false; A.line = ''; A.lineK = A.sigGlow = A.fogBoost = 0; open = 0; D.eyes(0); D.scale = 1; D.flow.set(0, 0, 0); D.U.uDim.value = 1; voice.stop(.2); scoutAt = 0; climbT = 0; knocks = 0; hung = false; for (const l of D.legs) { l.grip = null; l.hold = l.out = 0; l.state = 'free'; } };
  let scoutAt = 0, climbT = 0, knocks = 0, hung = false; const hang = new V3(), path = new THREE.CatmullRomCurve3(CLIMB.map((k) => new V3(k[1], k[2], k[3])), false, 'centripetal');
  // dietro il muro, dove nessuno lo vede
  const appear = (camera) => {
    if (!D.ok) return false; eye.copy(camera.position); A.shown = true; D.group.visible = true; seed = 31; path.getPoint(0, pos); goal.set(0, 62, -858); vel.set(0, 0, 0); yaw = 0; pitch = -.15; climbT = 0; knocks = 0; settle();
    D.legs.forEach((l) => { l.grip = null; l.hold = l.out = l.pull = 0; l.state = 'free'; l.wait = .1; }); pose(1e-3, camera); voice.groan(4.4, .30, 0); return true;
  };
  // si issa a strattoni: le punte sul bordo, le prese sulle colonne di fondo, poi scavalca
  const perch = new V3(...CLIMB[CLIMB.length - 1].slice(1)), climb = (dt, camera) => {
    D.group.visible = true; pace = 1.05; climbT += dt * (.45 + 1.45 * Math.pow(.5 + .5 * Math.sin(A.clock * 2.1), 2)); let i = 0; while (i < CLIMB.length - 2 && climbT > CLIMB[i + 1][0]) i++;
    const u = clamp((climbT - CLIMB[i][0]) / (CLIMB[i + 1][0] - CLIMB[i][0]), 0, 1); path.getPoint((i + u) / (CLIMB.length - 1), b); vel.copy(b).sub(pos).divideScalar(Math.max(dt, 1e-3)); pos.copy(b); look(dt, camera, .3);
    const over = ss(climbT, 9.5, 14.5); D.flow.set(0, .34, .20 + .12 * ss(climbT, 2, 6)).multiplyScalar(1 - over);
    for (const [k, x, w] of [[3.4, 9, .8], [4.3, 4, .6], [5.5, 11, 1], [7.4, 1, 1], [9.8, 7, 1.2], [13, 5, 1.6]]) { if (climbT > k && knocks < k) { knocks = k; b.set(x, WALL.top + .2, WALL.z1 + .4); D.burst(b.x, b.y, b.z, w); voice.slam(.35 + .3 * w, pan(b)); voice.creak(.5 * w, pan(b)); if (k === 9.8) voice.groan(3.8, .42, 0); } }
    plan.open(ss(pos.y, 44, 60) * .5 + ss(pos.z, -880, -868) * .5); aim(perch); for (const l of D.legs) legStep(l, dt); if (climbT < CLIMB[CLIMB.length - 1][0]) return false; plan.open(1); D.flow.set(0, 0, 0); vel.multiplyScalar(.6); return true;
  };
  const tilt = (x, up, z) => clamp(Math.atan2(up, Math.hypot(x, z)) - .30, -.25, 1.05);
  const look = (dt, camera, rate) => { eye.copy(camera.position); camera.getWorldDirection(fwd); a.copy(eye).sub(pos); let dy = Math.atan2(a.x, a.z) - yaw; dy -= Math.round(dy / TAU) * TAU; yaw += clamp(dy * .9, -rate, rate) * dt; const el = tilt(a.x, -a.y, a.z); pitch += clamp((el - pitch) * .8, -rate, rate) * dt; };
  const travelTo = (dt, speed) => {   // si tira a strattoni, e solo se qualcosa tiene
    b.copy(goal).sub(pos); const d = b.length(), held = gait(dt, d), pulse = .30 + .70 * Math.pow(.5 + .5 * Math.sin(A.clock * 2.35), 2), v = Math.min(speed * pulse, d * 1.1) * clamp((held - 2) / 4, .12, 1); if (d > .01) b.multiplyScalar(v / d); vel.lerp(b, 1 - Math.exp(-dt * 2.6)); pos.addScaledVector(vel, dt);
  };

  // conto alla rovescia: left = secondi che mancano
  A.lurk = (dt, camera, left) => {
    if (!D.ok) return; if (!A.shown) { if (left > 27) return; camera.getWorldDirection(fwd); if (fwd.z > -.55 && left > 20) return; if (!appear(camera)) return; A.phase = 'climb'; }   // aspetta che chi gioca guardi da quella parte, ma non per sempre
    A.clock += dt; if (A.phase === 'climb') { if (climb(dt, camera)) A.phase = 'lurk'; breathe(.3); pose(dt, camera); A.snd.level = .25; A.snd.souls = .15; sound(); return; }
    pace = .62; D.group.visible = true; look(dt, camera, .12);
    goal.set(Math.sin(A.clock * .21) * 2.5, lerp(47, 62, clamp(left / 21, 0, 1)), -843 + Math.sin(A.clock * .17) * 2); aim(goal); for (const l of D.legs) legStep(l, dt); travelTo(dt, 2.2);
    if (left < 10 && !scoutAt) { scoutAt = 1; voice.groan(4, .22, pan(pos)); }
    breathe(.35); pose(dt, camera); A.snd.level = .25; A.snd.souls = .15; sound();
  };
  const breathe = (k) => { const c = .5 + .5 * Math.sin(A.clock * 1.5); D.U.uBreath.value = c; voice.breath(k, c); };
  const sound = () => { A.snd.x = pos.x; A.snd.y = pos.y; A.snd.z = pos.z; };

  A.reset = (camera) => { A.t = 0; hung = false; if (A.phase !== 'climb') A.phase = 'arrive'; A.tE = A.tR = A.tS = -1; A.done = A.eyesOpen = false; A.line = ''; A.lineK = A.sigGlow = 0; open = 0; if (!A.shown) { if (appear(camera)) A.phase = 'climb'; return; } voice.groan(4.6, .55, pan(pos)); groanAt = 9; };
  A.swallow = () => { if (A.phase === 'torn' || !A.shown) return; A.phase = 'torn'; A.tS = 0; voice.groan(3.6, .8, 0); };
  A.update = (dt, camera) => {
    if (dt > .1) dt = .1; A.t += dt; A.clock += dt; const t = A.t; if (!D.ok) { if (A.phase !== 'done') { A.phase = 'done'; A.done = true; A.sigGlow = .8; } return; }
    if (A.phase === 'gone') return; if (A.phase === 'torn') { torn(dt, camera); return; }
    if (A.phase === 'climb') { A.t = 0; if (climb(dt, camera)) A.phase = 'arrive'; breathe(.4); A.snd.level = .4; sound(); pose(dt, camera); return; }   // arrivato tardi: prima finisce di scavalcare
    if (A.phase === 'arrive' && t >= DEMON_TIMES.hunt) A.phase = 'hunt'; if (A.phase === 'hunt' && t >= DEMON_TIMES.close) { A.phase = 'engulf'; A.tE = t; voice.groan(4.2, .7, pan(pos)); }
    look(dt, camera, A.phase === 'engulf' ? .6 : .42); let speed = 6.5; pace = 1.45;
    if (A.phase === 'arrive' || A.phase === 'hunt') {   // sulla linea fra chi guarda e il buco nero: lo copre
      const h = A.phase === 'arrive' ? 27 : lerp(28, 23, ss(t, DEMON_TIMES.hunt, DEMON_TIMES.close)), u = clamp((h - eye.y) / (sunAt.y - eye.y), 0, 1); goal.set(lerp(eye.x, sunAt.x, u), h, lerp(eye.z, sunAt.z, u) + (A.phase === 'hunt' ? 1.5 : 0)); goal.x += 2.2 * Math.sin(t * .5); pace = 1.5; speed = A.phase === 'arrive' ? 10 : 6.5;
    } else if (A.phase === 'engulf') {
      const te = t - A.tE; b.set(A.sigil.x - eye.x, 0, A.sigil.z - eye.z); const l = b.length(); if (l < 3) b.set(0, 0, -1); else b.divideScalar(l);
      // non arretra davanti a chi cammina: resta appeso dov'e', e si sposta solo quando gli sei passato sotto
      b.multiplyScalar(HANGS.ahead).add(eye); if (!hung) { hung = true; hang.copy(b); } a.copy(b).sub(hang).setY(0); const far = a.length(); if (far > HANGS.slack) hang.addScaledVector(a, (far - HANGS.slack) / far * Math.min(1, dt * 1.6));
      goal.set(hang.x, HANGS.up + .5 * Math.sin(t * .7), hang.z); speed = 9;
      open = Math.min(1, open + dt * (te > 2.2 ? .38 : 0)); if (te > 2.4) A.eyesOpen = true;
      if (te > 4 && Math.hypot(eye.x - A.sigil.x, eye.z - A.sigil.z) < 1.8) { A.phase = 'release'; A.tR = t; voice.groan(3.4, .45, pan(pos)); }
    } else { const tr = t - A.tR; goal.set(1.5 * Math.sin(t * .3), lerp(HANGS.up, 41, ss(tr, .8, 8)), -851); pace = 1.7; speed = 6; open = Math.max(.35, open - dt * .2); if (tr > 9.5 && A.phase !== 'done') { A.phase = 'done'; A.done = true; } if (A.phase === 'done') { pace = .7; speed = 2; } }
    goal.x = clamp(goal.x, -5.5, 5.5); goal.z = clamp(goal.z, -851, -811); if (goal.y < 20) goal.z = Math.max(goal.z, -847.5);
    aim(goal); for (const l of D.legs) legStep(l, dt); travelTo(dt, speed); D.eyes(open);
    if (t > groanAt) { groanAt = t + 8 + rnd() * 6; voice.groan(2.6 + rnd() * 1.6, .32, pan(pos)); } breathe(clamp(1.3 - pos.distanceTo(eye) / 34, .2, 1));
    // i sedici: stesse frasi e stessi tempi del vortice
    let text = '', k = 0; const te = A.tE >= 0 ? t - A.tE : 0;
    if (A.phase === 'engulf') { for (let i = SOUL_LINES.length - 1; i >= 0; i--) if (te >= SOUL_LINES[i][0]) { text = SOUL_LINES[i][1]; k = ss(te - SOUL_LINES[i][0], 0, .9) * (1 - ss(te - SOUL_LINES[i][0], 3.4, 4.6)); break; } A.sigGlow = Math.max(A.sigGlow, ss(te, 9.5, 14) * .8); if (te >= 28) { const q = (te - 28) % 6; text = Math.floor((te - 28) / 6) % 2 ? 'non girarti.' : 'al centro…'; k = ss(q, 0, .9) * (1 - ss(q, 3.4, 4.6)); } }
    if (A.phase === 'release') { const tr = t - A.tR; A.sigGlow = Math.min(1, A.sigGlow + dt * .35); if (tr > 1.2 && tr < 5) { text = 'ora.'; k = ss(tr, 1.2, 2) * (1 - ss(tr, 3.6, 5)); } } if (A.phase === 'done') A.sigGlow = Math.max(.55, A.sigGlow - dt * .05);
    A.line = text; A.lineK = k; A.fogBoost = A.phase === 'engulf' ? Math.min(.012, A.fogBoost + dt * .004) : Math.max(0, A.fogBoost - dt * .004);
    A.snd.level = A.phase === 'done' ? .2 : .75; A.snd.souls = A.phase === 'engulf' ? 1 : .35; A.snd.wind = 0; sound(); pose(dt, camera);
  };
  // il buco nero lo strappa via: i tentacoli cedono uno dopo l'altro, poi il corpo parte, tira dietro tutto e si fa piccolo
  const torn = (dt, camera) => {
    A.tS += dt; const t = A.tS; pace = 2.6; A.line = ''; A.lineK = 0; A.sigGlow = Math.max(0, A.sigGlow - dt * .4); A.snd.level = Math.max(0, A.snd.level - dt * .3); eye.copy(camera.position); camera.getWorldDirection(fwd); plan.view(pos, eye);
    D.legs.forEach((l, i) => { if (l.state === 'hold' && t > ((i * 7) % 13) * .11) release(l); if (l.state === 'wind' || l.state === 'reach') { l.state = 'back'; l.tm = .7 * (1 - l.hold); } legStep(l, dt); });
    b.copy(sunAt).sub(pos); const d = b.length() || 1; b.divideScalar(d); const pull = ss(t, .7, 3.2); const go = vel.length() + (pull * 24 - vel.length()) * (1 - Math.exp(-dt * 1.8)); vel.copy(b).multiplyScalar(Math.min(go, d / Math.max(dt, 1e-3))); vel.x += Math.sin(t * 2.1) * pull * Math.min(3, d * .2); pos.addScaledVector(vel, dt); D.flow.copy(b).multiplyScalar(-pull);
    D.scale = clamp(Math.min(D.scale, lerp(.03, 1, ss(d, 1, 24))), .03, 1); yaw += dt * pull * 1.6; pitch += dt * pull * .9; open = Math.max(0, open - dt); D.eyes(open); D.U.uDim.value = ss(d, 1.5, 9); voice.breath(0, 0); sound(); pose(dt, camera);
    if (d < 1.2 || t > 8) { D.group.visible = false; A.shown = false; A.phase = 'gone'; }
  };
  return A;
}
