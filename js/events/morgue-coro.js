// IL CORO nell'obitorio: in fondo al tunnel che continua la sala. Non si supera: se ti avvicini ti ributta fuori.
// Nessuna luce vera in piu' (le due della sala bastano) e nessuna collisione propria: la regia sta qui, la creatura in world/coro-mostro.js.
import * as THREE from 'three';
import { createMostro } from '../world/coro-mostro.js';
import { yieldPreparation } from '../render/scene.js';

const SOUNDS = ['orecchio', 'sussurro', 'passo0', 'passo1', 'passo2', 'passo3'];

// x: centro del tunnel; zMouth: dove comincia; wall: x della parete destra del tunnel
export function createMorgueCoro({ group, player, audio, lights, x, zMouth, width, wall }) {
  const S = .9, root = new THREE.Group(); root.position.x = x; root.scale.setScalar(S); group.add(root);   // un filo piu' piccolo: mani e piedi non affondano nelle piastrelle
  const home = zMouth - 14.5, far = zMouth - 2.3;   // parte in penombra, con il rosso alle spalle; non esce mai dal tunnel: il suo davanti arriva a un metro dalla soglia
  const C = { pushed: 0, state: 'idle', mostro: null, z: home };
  let st = 0, T = 0, goal = home, vz = 0, next = 4, dur = 0, seen = false, lunge = 0, anger = 0, from = null, lastStep = 0, dist = 99;

  // ombra di contatto sotto di lui: senza, sembra sospeso
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), grad = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,.8)'); grad.addColorStop(.6, 'rgba(0,0,0,.45)'); grad.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(width, 2.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.set(x, .006, home); group.add(shadow);

  let buf = null;
  const load = (ctx) => { buf = {}; for (const n of SOUNDS) fetch('assets/audio/coro/' + n + '.mp3').then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a)).then((b) => (buf[n] = b)).catch(() => {}); };
  const play = (n, vol, rate = 1, pan = 0) => {
    const b = audio.bus?.(); if (!b?.ctx) return; if (!buf) load(b.ctx); if (!buf[n]) return;
    const s = b.ctx.createBufferSource(), gn = b.ctx.createGain(), p = b.ctx.createStereoPanner(); s.buffer = buf[n]; s.playbackRate.value = rate; gn.gain.value = vol; p.pan.value = pan; s.connect(gn).connect(p).connect(b.out); s.start();
  };

  const reset = () => { C.state = 'idle'; st = 0; C.z = goal = home; vz = 0; next = 4; lunge = anger = 0; C.mostro?.plant(home / S); C.mostro?.update(0, 0, { z: home / S }); shadow.position.z = home; };
  const release = () => { if (from) { player.frozen = false; from = null; } };

  C.ready = createMostro({ base: 'assets/', low: globalThis.__quality === 'low', lite: true, halfWidth: width / 2 / S, pause: yieldPreparation }).then((m) => {
    C.mostro = m; root.add(m.group);
    // ogni mano che tocca terra fa un colpo sordo, piu' forte se e' vicina
    m.onStep = (l) => { if (dist > 9 || T - lastStep < .09) return; lastStep = T; play('passo' + Math.floor(Math.random() * 4), .55 / (1 + Math.max(0, dist - 1) * .4), .5 + Math.random() * .22, THREE.MathUtils.clamp(l.home.x * .7, -1, 1)); };
    reset();
  }).catch((e) => console.warn('il coro non si carica', e));

  C.enter = () => { release(); C.pushed = 0; seen = false; reset(); };
  // sfarfallio: la torcia manca, il rosso trema e lui resta immobile, solo la sagoma
  const flicker = (secs) => { C.state = 'dark'; st = 0; dur = secs; lights.torchKill(secs, .01); lights.lamp(1, 'flicker', secs + .3); play('sussurro', .6, .85); };
  const steady = () => { lights.lamp(1, 'pulse'); next = 4 + Math.random() * 3; };
  C.leave = () => release();
  C.update = (dt) => {
    const m = C.mostro; if (!m) return; T += dt; st += dt;
    const P = player.pos, inTunnel = P.x < wall && P.z < zMouth + .4, near = P.x < wall + 2 && P.z < zMouth + 6.5;
    dist = P.z - (C.z + 1.05);
    if (inTunnel && dist < 1.25 && C.state !== 'lunge') {
      if (C.state === 'dark') { lights.torchKill(0, 0); steady(); }
      C.state = 'lunge'; st = 0; C.pushed++; from = { x: P.x, z: P.z }; player.frozen = true; player.addShake(1.4); lights.torchStutter(.9); play('orecchio', .9); navigator.vibrate?.([60, 40, 160]);
    }
    if (C.state === 'idle') {
      // ti ha visto: con la luce viene verso la soglia senza fermarsi. Se ti allontani torna in fondo
      const want = near ? Math.max(home, Math.min(far, P.z - 2.7)) : home;
      goal = want < goal ? want : Math.min(want, goal + dt * .4);
      // la prima volta che ti affacci e guardi dentro, uno sfarfallio c'e' sempre; poi torna mentre sei nel tunnel
      if (!seen && P.x < wall + .2 && P.z < zMouth + 3.2 && Math.cos(player.yaw) > .7) { seen = true; flicker(3); }
      else if (inTunnel && (next -= dt) <= 0) flicker(2.2 + Math.random() * .8);
    } else if (C.state === 'dark') {
      goal = C.z; vz = 0;
      if (st > dur) { C.state = 'idle'; steady(); }
    } else if (C.state === 'lunge') {
      lunge = st < .18 ? st / .18 : Math.max(0, 1 - (st - .55) / .7);
      if (from) {
        const k = THREE.MathUtils.clamp((st - .14) / .6, 0, 1), e = 1 - (1 - k) ** 3;
        P.z = from.z + (zMouth + 2.1 - from.z) * e; P.x = from.x + (x - from.x) * e;
        if (k >= 1) release();
      }
      if (st > 1.5) { C.state = 'idle'; st = 0; lunge = 0; goal = home; next = 3; }   // si ritira camminando all'indietro
    }
    if (C.state !== 'dark') { vz += (THREE.MathUtils.clamp((goal - C.z) * 3, -.8, .8) - vz) * Math.min(1, dt * 5); C.z += vz * dt; }
    anger += (THREE.MathUtils.clamp((3.4 - dist) / 2, 0, 1) - anger) * Math.min(1, dt * 3);
    // al buio finisce il passo che aveva a mezz'aria e poi e' una statua
    if (C.state !== 'dark' || m.gait.some((l) => l.p < 1)) m.update(T, dt, { z: C.z / S, anger, lunge });
    shadow.position.z = C.z - .1;
  };
  return C;
}
