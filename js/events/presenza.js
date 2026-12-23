// PROVA (solo con ?presenza=1): qualcosa cammina alle tue spalle nel tunnel. Non si vede mai.
// Ti segue quando cammini, fa un passo in piu' quando ti fermi, si avvicina se resti fermo.
// Se ti volti non c'e' nessuno, restano solo due impronte; ogni volta riparte piu' vicina.
import * as THREE from 'three';

const DIR = 'labs/presenza/';
const START = [6, 4.4, 3, 1.8];   // distanza da cui riparte dopo ogni volta che ti sei voltato
const REST = 9;                   // secondi di silenzio dopo che ti sei voltato

export function createPresenza({ scene, camera, player, audio }) {
  const clips = new Map();
  let loading = false, d = START[0], head = 0, turns = 0, rest = 3, still = 0, bob = player.bobT, lookT = 0;
  let heard = 0, extra = false, idleT = 0, pulseT = 0, whisperT = 0, dark = 0, n = 0, moved = false;
  const queue = [], fw = new THREE.Vector3();

  const veil = document.createElement('div');
  veil.setAttribute('aria-hidden', 'true');
  veil.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:3;opacity:0;background:radial-gradient(ellipse at center,transparent 38%,#000 96%)';
  document.body.appendChild(veil);

  // due impronte di piedi nudi, bagnate
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const g = cv.getContext('2d'); g.fillStyle = 'rgba(8,6,5,.92)';
  const oval = (x, y, rx, ry) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
  for (const [x, s] of [[78, -1], [178, 1]]) {
    oval(x, 170, 21, 30); oval(x - s * 5, 130, 26, 24);
    for (let i = 0; i < 5; i++) oval(x - s * (20 - i * 11), 92 + Math.abs(i - 1) * 5, 7 - i * .6, 9 - i * .7);
  }
  const prints = new THREE.Mesh(new THREE.PlaneGeometry(.85, .85), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, roughness: .15, metalness: .1, polygonOffset: true, polygonOffsetFactor: -2 }));
  prints.rotation.order = 'YXZ'; prints.visible = false; prints.name = 'impronte-presenza'; scene.add(prints);

  const load = (bus) => {
    if (loading) return; loading = true;
    for (const name of ['passo0', 'passo1', 'passo2', 'passo3', 'passo4', 'passo5', 'passo6', 'passo7', 'legno0', 'legno1', 'legno2', 'sussurro', 'orecchio'])
      fetch(DIR + name + '.mp3').then(r => r.arrayBuffer()).then(b => bus.ctx.decodeAudioData(b)).then(b => clips.set(name, b)).catch(() => {});
  };
  // suono posato nel mondo (cuffie): alle spalle, a `dist` metri
  const play = (bus, name, dist, gain, rate = 1, y = .2) => {
    const b = clips.get(name); if (!b) return false;
    const src = bus.ctx.createBufferSource(), v = bus.ctx.createGain(), p = bus.ctx.createPanner(), wet = bus.ctx.createGain();
    src.buffer = b; src.playbackRate.value = rate; v.gain.value = gain; wet.gain.value = .35;
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 2; p.rolloffFactor = .9;
    p.positionX.value = player.pos.x + Math.sin(head) * dist; p.positionY.value = y; p.positionZ.value = player.pos.z + Math.cos(head) * dist;
    src.connect(v); v.connect(p); p.connect(bus.out); p.connect(wet); wet.connect(bus.verb);
    src.onended = () => { p.disconnect(); wet.disconnect(); };
    src.start(); return true;
  };
  const step = (bus, gain = 1) => { if (play(bus, 'passo' + (n++ * 5 % 8), d, gain, .9 + Math.random() * .12)) heard++; };

  const turned = (bus) => {
    turns++; queue.length = 0;
    const fx = Math.sin(head), fz = Math.cos(head), at = Math.max(1.1, Math.min(d, 2.1));
    prints.position.set(THREE.MathUtils.clamp(player.pos.x + fx * at, -1, 1), .012, player.pos.z + fz * at);
    prints.rotation.set(-Math.PI / 2, head, 0); prints.visible = true;   // punte verso di te
    if (turns >= 4) { play(bus, 'orecchio', .5, 1.4, 1, 1.6); navigator.vibrate?.([90, 60, 260]); dark = 1.1; turns = 0; rest = REST * 2; }
    else { play(bus, 'legno' + (turns - 1), at + .8, .9); rest = REST; }
    d = START[turns]; heard = 0; still = 0; lookT = 0;
  };

  return {
    get state() { return { d, turns, rest, heard, prints: prints.visible, loaded: clips.size }; },
    update(dt, active) {
      const bus = audio.bus?.();
      if (bus) load(bus);
      dark = Math.max(0, dark - dt);
      if (!active || !bus) { veil.style.opacity = 0; queue.length = 0; bob = player.bobT; return; }
      const walking = player.speedNow > .15;
      camera.getWorldDirection(fw); fw.y = 0; fw.normalize();
      if (!moved) { if (!walking) { bob = player.bobT; return; } moved = true; head = Math.atan2(-fw.x, -fw.z); }
      rest = Math.max(0, rest - dt);
      const facing = fw.x * Math.sin(head) + fw.z * Math.cos(head);   // 1 = la stai guardando

      // mentre cammini in avanti la sua direzione ti resta alle spalle
      if (walking && facing < -.3) { const to = Math.atan2(-fw.x, -fw.z); head += Math.atan2(Math.sin(to - head), Math.cos(to - head)) * Math.min(1, dt * 1.2); }

      const stepped = Math.floor(player.bobT / Math.PI) !== Math.floor(bob / Math.PI); bob = player.bobT;
      if (rest <= 0) {
        lookT = facing > .5 && heard >= 2 ? lookT + dt : 0;
        if (lookT > .2) turned(bus);
      }
      if (rest <= 0) {
        if (walking) {
          still = 0; extra = false; idleT = 0;
          d += (Math.max(START[turns], 2.5) - d) * Math.min(1, dt * .25);
          if (stepped) queue.push(.27);                       // mezzo passo fuori tempo
        } else {
          still += dt;
          if (!extra && still > .75 && heard > 0) { extra = true; d = Math.max(1, d - .5); step(bus); }   // un passo in piu'
          if (still > 4) {
            d = Math.max(.9, d - dt * .3); idleT -= dt;
            if (idleT <= 0) { idleT = 1.6 + Math.random() * 1.4; step(bus, .8); }
          }
        }
      }
      for (let i = queue.length - 1; i >= 0; i--) if ((queue[i] -= dt) <= 0) { queue.splice(i, 1); step(bus, .75); }

      const near = rest > 0 || heard === 0 ? 0 : THREE.MathUtils.clamp((3.2 - d) / 2.3, 0, 1);
      whisperT -= dt; if (near > .35 && whisperT <= 0) { whisperT = 9; play(bus, 'sussurro', d, .55, 1, 1.4); }
      pulseT -= dt; if (near > .2 && pulseT <= 0) { pulseT = 1.7 - near * .8; navigator.vibrate?.([25, 110, 20]); }
      veil.style.opacity = dark > 0 ? Math.min(1, dark) : near * .8;
      veil.style.background = dark > 0 ? '#000' : 'radial-gradient(ellipse at center,transparent 38%,#000 96%)';
    },
  };
}
