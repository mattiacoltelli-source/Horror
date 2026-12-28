// Regia del combattimento: chi attacca chi, da che distanza, cosa succede quando il colpo arriva. Non sa nulla di grafica: racconta gli eventi con `say`.
// Un attacco e' uno "scambio": l'attaccante si porta alla distanza giusta (l'arma e' stata misurata), colpisce, e l'altro para, si scansa o incassa.
import * as THREE from 'three';

const { clamp, lerp } = THREE.MathUtils, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), V = () => new THREE.Vector3();
const toward = (a, b) => Math.atan2(b.body.position.x - a.body.position.x, b.body.position.z - a.body.position.z), gap = (a, b) => Math.hypot(b.body.position.x - a.body.position.x, b.body.position.z - a.body.position.z);
const BOUND = [3.6, 7];

export function createFight({ say = () => {}, random = Math.random } = {}) {
  let actors = [], swaps = [], camera = null;
  const api = { get actors() { return actors; }, get swaps() { return swaps; }, passive: null, immortal: false, over: false, winner: null };
  const rnd = (a = 0, b = 1) => a + random() * (b - a), any = (list) => list[Math.floor(random() * list.length)];

  api.set = (list) => {   // list: [{ fighter, x, z, yaw }]
    swaps = []; api.over = false; api.winner = null;
    actors = list.map(({ fighter: f, x, z, yaw }) => { f.body.position.set(x, 0, z); f.body.rotation.y = yaw;
      const a = { f, body: f.body, life: f.hp, dead: false, wait: rnd(.7, 1.3), push: V(), speed: 0, feet: null, loco: '', want: yaw, roam: null, swap: null, dodge: 0 };
      f.play(f.intro ? 'quiete' : 'idle'); if (f.intro) { a.wait = 3.1; a.intro = .45; } return a; });
  };
  const idle = (a) => (a.f.idle ? a.f.idle() : 'idle');
  const dur = (a) => a.f.moves[a.f.move]?.dur || 0;
  // libero di muoversi: fermo, in cammino, o nella coda di una mossa gia' finita
  const free = (a) => { if (a.dead) return false; const m = a.f.move, k = a.f.attacks[m]; return !dur(a) || a.f.t >= (k ? k.end : m === a.f.parry[0] ? dur(a) * .72 : m === a.f.hurt ? dur(a) * .8 : dur(a) - .05); };
  const loco = (a, kind) => { const n = kind === 'run' ? a.f.run : kind ? a.f.walk : idle(a); if (a.loco === kind && (kind ? a.f.move === n : !dur(a) || !free(a))) return; const was = a.loco; a.loco = kind; if (a.f.move !== n) a.f.play(n); if (!was || !kind) a.speed = 0; };
  const act = (a, name, from) => { a.loco = ''; a.speed = 0; a.f.play(name, from); };

  const start = (att, def, name = null) => {
    const d = gap(att, def), list = Object.keys(att.f.attacks), near = list.filter((n) => reach(att, n, def) > d - .5);
    // da vicino sceglie fra i colpi che non lo costringono ad arretrare troppo; i piu' lunghi escono di rado
    const pool = (near.length && d < 2.6 && random() < .55 ? near : list).flatMap((n) => Array(att.f.attacks[n].end > 3.2 || att.f.attacks[n].pull ? 1 : 2).fill(n)).filter((n) => n !== att.last || list.length < 2);
    const move = name || any(pool.length ? pool : list), k = att.f.attacks[move]; att.last = move;
    const s = { att, def, move, k, phase: 'go', time: 0, done: 0, started: false, plan: k.hits.map((_, i) => { const r = random(); return k.ring === i ? (r < .25 ? 'scansa' : 'colpo') : k.pull || k.heavy ? (r < .3 ? 'scansa' : 'colpo') : r < .42 ? 'para' : r < .54 ? 'scansa' : 'colpo'; }) };
    if (s.plan[0] === 'scansa') s.plan = s.plan.map(() => 'scansa');
    att.swap = def.swap = s; swaps.push(s); return s;
  };
  // chi e' grosso occupa posto: la distanza del colpo e quella minima crescono col suo ingombro (size, solo le creature)
  const bulk = (a) => (a?.f.size ? Math.max(0, a.f.size - .5) : 0);
  const reach = (a, name, def = null) => { const [x, z] = a.f.attacks[name].at; return Math.max(1.0, Math.hypot(x, z) + .1) + bulk(def); };
  const end = (s) => { s.att.swap = s.def.swap = null; swaps.splice(swaps.indexOf(s), 1); };
  api.order = (a, b, name) => { if (a.dead || !b || b.dead) return false; if (a.swap) { if (a.swap.att === a && a.swap.started) return false; end(a.swap); } if (b.swap) end(b.swap); a.roam = null; start(a, b, name); return true; };
  // una mossa qualsiasi a comando; walk/run girano in cerchio
  api.perform = (a, name) => { if (a.dead) return; if (a.swap && a.swap.att === a) end(a.swap); const round = [a.f.walk, a.f.run, 'walkSlow', 'stalk', 'camminata'].includes(name); a.roam = round ? name : null; if (!round) act(a, name); };

  const a1 = V(), a2 = V(), b1 = V(), b2 = V(), p = V(), q = V();
  const clash = (x, y) => {   // il punto piu' vicino fra le due armi
    x.f.weapon(.15, a1); x.f.weapon(1, a2); y.f.weapon(.1, b1); y.f.weapon(1, b2); let best = 9, out = V();
    for (let i = 0; i <= 10; i++) { p.copy(a1).lerp(a2, i / 10); for (let j = 0; j <= 10; j++) { q.copy(b1).lerp(b2, j / 10); const d = p.distanceTo(q); if (d < best) { best = d; out.copy(p).lerp(q, .8); } } } return out; };
  const shove = (a, from, k) => { const y = toward(from, a); a.push.set(Math.sin(y) * k, 0, Math.cos(y) * k); };
  const fell = (a, by) => { a.dead = true; a.life = 0; a.roam = null; act(a, a.f.death); for (const s of [...swaps]) if (s.att === a || s.def === a) end(s); say('cade', { who: a, by });
    const left = actors.filter((o) => !o.dead); if (left.length < 2) { api.over = true; api.winner = left[0] || null; if (left[0]) { left[0].wait = 1.5; left[0].cheer = true; } } };

  const land = (s, i) => {
    const { att, def, k } = s, d = gap(att, def), wave = k.ring === i, out = d > reach(att, s.move, def) + (wave ? 1.2 : .6);
    let plan = s.plan[i]; const guard = def.f.move === def.f.parry[0] && def.f.t > .12 && def.f.t < dur(def) * .7;
    if (def === api.player || plan === 'para') plan = wave || k.pull || k.heavy ? 'colpo' : guard ? 'para' : 'colpo';
    if (out || def.dead || (s.plan[i] === 'scansa' && def !== api.player)) { say('vuoto', { who: att, wave }); return; }
    if (plan === 'para') { shove(def, att, 1.5); shove(att, def, .5); say('para', { who: def, by: att, at: clash(att, def), hard: k.dmg > 18 }); def.wait = rnd(.05, .3); att.wait = rnd(.9, 1.4); return; }
    if (!api.immortal) def.life = Math.max(0, def.life - k.dmg * rnd(.85, 1.15)); def.f.spot(p); att.f.weapon(1, q); p.lerp(q, .25);
    say('colpo', { who: def, by: att, at: p.clone(), from: toward(att, def), hard: k.dmg > 18, wave }); shove(def, att, wave ? 3.2 : k.pull ? .3 : k.dmg > 18 ? 2.4 : 1.7);
    if (def.life <= 0) fell(def, att); else { act(def, def.f.hurt); def.wait = rnd(.5, 1.0); att.wait = rnd(.35, .9); }
  };

  const face = (a, yaw, rate, dt) => { const e = wrap(yaw - a.body.rotation.y), m = rate * dt; a.body.rotation.y += clamp(e * Math.min(1, dt * 9), -m, m); };
  const exchange = (s, dt) => {
    const { att, def, k } = s; s.time += dt; const d = gap(att, def), want = reach(att, s.move, def), yaw = toward(att, def);
    if (s.phase === 'go') {
      face(att, yaw, 4, dt); if (free(def) && def !== api.player) loco(def, ''); face(def, toward(def, att), 2.6, dt);
      if (!free(att)) return; if (s.time > 9) return end(s);
      const charging = att.loco === 'run', from = k.dash, slip = charging && from ? want + (k.hits[0] - from) * 1.1 : want;
      if (d > slip + .07) loco(att, d > att.f.far || (charging && d > want + .35) ? 'run' : 'walk');
      else if (d < want - .24 && Math.abs(att.body.position.x) < BOUND[0] - .1) loco(att, 'back');
      else if (Math.abs(wrap(yaw - att.body.rotation.y)) < .5) { s.phase = 'strike'; s.started = true; if (charging && from) { shove(att, def, -2.6); act(att, s.move, from); } else act(att, s.move); say('parte', { who: att, move: s.move, k }); }
      return;
    }
    if (att.dead || att.f.move !== s.move) return end(s);
    const t = att.f.t, i = s.done, next = k.hits[i], aim = Math.atan2(k.at[0], k.at[1]);
    if (next != null) {
      if (t < next - .06) face(att, yaw - aim, 2.4, dt);
      const lead = next - t, plan = s.plan[i];
      if (def !== api.player && !def.dead && k.ring !== i) {
        if (plan === 'para' && !s['g' + i] && lead <= def.f.parry[1]) { s['g' + i] = true; if (free(def)) act(def, def.f.parry[0]); }
      }
      if (def !== api.player && !def.dead && plan === 'scansa' && !s.jumped && lead <= (k.pull ? .5 : .42) && free(def)) { s.jumped = true; def.dodge = .5; def.loco = ''; loco(def, 'back'); shove(def, att, k.pull || k.ring ? 4.6 : 3.6); }
      if (k.pull && t > k.pull[0] && t < k.pull[1] && !def.dead && !s.jumped && d > k.pull[2]) { const y = toward(def, att), v = 1.0 * dt; def.body.position.x += Math.sin(y) * v; def.body.position.z += Math.cos(y) * v; }
      if (t >= next) { s.done++; land(s, i); }
    } else if (t > k.hits.at(-1) + .3) return end(s);
    if (free(def) && def.dodge <= 0 && def !== api.player) loco(def, '');
    if (!def.dead) face(def, toward(def, att), 2.6, dt);
  };

  api.update = (dt, cam) => {
    camera = cam; const alive = actors.filter((a) => !a.dead);
    for (const s of [...swaps]) if (swaps.includes(s)) exchange(s, dt);
    for (const a of alive) {
      a.wait -= dt; a.dodge -= dt;
      if (a.intro != null && (a.intro -= dt) <= 0) { act(a, a.f.intro); a.intro = null; }
      if (a.swap || a.intro != null) continue;
      if (a.roam) { if (a.f.move !== a.roam) { a.loco = 'giro'; a.speed = 0; a.f.play(a.roam); } a.loco = 'giro'; const r = Math.hypot(a.body.position.x, a.body.position.z), tan = Math.atan2(a.body.position.x, a.body.position.z) + Math.PI / 2 + clamp((r - 2.3) * .7, -.9, .9); face(a, tan, 2, dt); continue; }
      if (a.cheer) { if (a.wait <= 0) { a.cheer = false; if (free(a)) act(a, a.f.win); else a.cheer = true; } continue; }
      if (!free(a) || a === api.player) { if (free(a) && a.loco) loco(a, ''); continue; }
      if (a.dodge > 0) continue;
      const foes = alive.filter((o) => o !== a && !o.swap); if (!foes.length) { loco(a, ''); const o = alive.find((x) => x !== a); if (o) face(a, toward(a, o), 1.4, dt); continue; }
      const foe = foes.sort((x, y) => gap(a, x) - gap(a, y))[0]; if (!dur(a)) loco(a, ''); face(a, toward(a, foe), 2.2, dt);
      if (a.wait <= 0 && a !== api.passive && !(foe.intro != null || foe.f.move === foe.f.intro)) start(a, foe);
    }
    // passi: il piede in appoggio resta dov'e', quindi e' il corpo che avanza di quanto il piede scorre
    for (const a of actors) {
      const back = a.loco === 'back', moving = !!a.loco; a.f.update(dt, camera, back); a.body.updateMatrixWorld(true);
      if (moving && dt > 0 && a.f.speed) {   // senza gambe: passo fisso
        const v = a.f.speed(a.loco) * (back ? -1 : 1); a.body.position.x += Math.sin(a.body.rotation.y) * v * dt; a.body.position.z += Math.cos(a.body.rotation.y) * v * dt;
      } else if (moving && dt > 0) {
        const n = a.f.feet(), o = a.feet; if (o) { const k = n[1] < n[3] ? 0 : 2, v = (o[k] - n[k]) / dt, low = n[k + 1] < .19, ok = back ? v < 0 : v > 0; if (low && ok) a.speed = lerp(a.speed, clamp(v, -2.4, 4.2), .55); else a.speed *= 1 - Math.min(1, dt * 1.5); }
        a.feet = n; a.body.position.x += Math.sin(a.body.rotation.y) * a.speed * dt; a.body.position.z += Math.cos(a.body.rotation.y) * a.speed * dt;
      } else a.feet = null;
      a.body.position.addScaledVector(a.push, dt); a.push.multiplyScalar(Math.exp(-dt * 7));
      a.body.position.x = clamp(a.body.position.x, -BOUND[0], BOUND[0]); a.body.position.z = clamp(a.body.position.z, -BOUND[1], BOUND[1]);
    }
    for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) {   // non si attraversano
      const a = alive[i], b = alive[j], d = gap(a, b), min = (a.swap && a.swap === b.swap ? .82 : 1.15) + bulk(a) + bulk(b); if (d >= min || d < 1e-4) continue; const y = toward(a, b), m = (min - d) * .5 * Math.min(1, dt * 8);
      a.body.position.x -= Math.sin(y) * m; a.body.position.z -= Math.cos(y) * m; b.body.position.x += Math.sin(y) * m; b.body.position.z += Math.cos(y) * m;
    }
  };
  return api;
}
