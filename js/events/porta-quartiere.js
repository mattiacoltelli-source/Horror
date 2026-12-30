// LA PORTA SUL QUARTIERE BRUCIATO: un varco di pietra nella parete sinistra, dietro si vede la strada arsa, a terra il riflesso delle braci.
// Chi ci cammina dentro passa alla pagina del quartiere (labs/patibolo, fiamme spente). Tornando indietro ritrova il tunnel davanti alla porta.
// Nessuna luce aggiunta alla scena: quello che brilla e' disegnato con materiali senza luci.
import * as THREE from 'three';
import { W, SIDE_DOORS } from '../world/tunnel.js';
import { PIETRE } from '../world/tunnel-stone.js';
import { createWornArch } from '../world/worn-arch.js';
import { DISTRICT } from '../world/district-door.js';

const RADIUS = .32, DEPTH = 1.15, AWAY = 'labs/patibolo/?da=tunnel&fiamme=0&v=rovine';

export function createDistrictDoor({ tunnel, stone, player, controls, fade, say }) {
  const door = DISTRICT.door, hw = door.w / 2, spring = door.spring;
  const plug = tunnel.userData.plugs?.[SIDE_DOORS.indexOf(door)]; if (plug) plug.visible = false;
  // coordinate locali: x lungo la parete, z verso il tunnel (negativo = dietro il muro)
  const G = new THREE.Group(); G.name = 'porta-quartiere'; G.position.set(-W, 0, door.z); G.rotation.y = Math.PI / 2; tunnel.add(G);
  const loader = new THREE.TextureLoader(), waits = [];
  const image = (name) => { let done; waits.push(new Promise((r) => { done = r; })); const t = loader.load(`assets/tex/quartiere/${name}.webp`, done, undefined, done); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const arch = createWornArch({ stone, stones: PIETRE, side: -1, wallX: W, centerZ: door.z, radius: hw, spring, seed: 41 }); tunnel.add(arch);

  // il vano: si allarga un poco verso il fondo, buio davanti e rossastro in fondo
  const outline = (half, sp) => { const p = [[-half, 0]]; for (let i = 0; i <= 12; i++) { const a = Math.PI - i / 12 * Math.PI; p.push([Math.cos(a) * half, sp + Math.sin(a) * half]); } p.push([half, 0]); return p; };
  const near = outline(hw, spring), far = outline(1.02, spring * 1.3), front = [.035, .03, .028], deep = [.3, .13, .05];
  const pos = [], uv = [], col = [];
  const quad = (a, b, c, d) => { for (const [p, u, v, k] of [a, b, c, a, c, d]) { pos.push(...p); uv.push(u, v); col.push(...k); } };
  for (let i = 0; i < near.length - 1; i++) {
    const [a, b] = [near[i], near[i + 1]], [c, d] = [far[i], far[i + 1]];
    quad([[...a, 0], i / 3, 0, front], [[...b, 0], (i + 1) / 3, 0, front], [[...d, -DEPTH], (i + 1) / 3, 1, deep], [[...c, -DEPTH], i / 3, 1, deep]);
  }
  quad([[-hw, .004, 0], 0, 0, front], [[hw, .004, 0], 1, 0, front], [[1.02, .004, -DEPTH], 1, 1, deep], [[-1.02, .004, -DEPTH], 0, 1, deep]);
  const shell = new THREE.BufferGeometry(); shell.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); shell.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); shell.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  G.add(new THREE.Mesh(shell, new THREE.MeshBasicMaterial({ map: stone.map, vertexColors: true, side: THREE.DoubleSide, color: 0xd8d0c8 })));

  // quello che si vede al di la'
  const view = new THREE.Mesh(new THREE.PlaneGeometry(2.06, 3.09), new THREE.MeshBasicMaterial({ map: image('vista'), toneMapped: false, fog: false }));
  view.position.set(0, 1.52, -DEPTH - .01); G.add(view);

  // il battente annerito, spalancato verso l'interno
  const leaf = new THREE.Group(); leaf.position.set(-hw + .06, 0, -.16); leaf.rotation.y = Math.PI / 2 - .3; G.add(leaf);
  const wood = new THREE.MeshBasicMaterial({ map: image('legno'), color: 0x8a776a }), iron = new THREE.MeshBasicMaterial({ color: 0x0c0a09 });
  const slab = (w, h, d, x, y, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, 0); leaf.add(o); };
  slab(.86, 1.92, .06, .43, .97, wood); for (const y of [.42, 1.55]) slab(.88, .08, .08, .44, y, iron);

  // il riflesso delle braci sulla soglia e le faville che salgono
  const c = document.createElement('canvas'); c.width = c.height = 64; const x2 = c.getContext('2d'), g = x2.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,128,40,1)'); g.addColorStop(.45, 'rgba(190,60,12,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x2.fillStyle = g; x2.fillRect(0, 0, 64, 64);
  const halo = new THREE.CanvasTexture(c); halo.colorSpace = THREE.SRGBColorSpace;
  const glow = new THREE.MeshBasicMaterial({ map: halo, transparent: true, opacity: .3, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.5), glow); pool.rotation.x = -Math.PI / 2; pool.position.set(0, .012, .05); G.add(pool);
  const N = 18, ember = new Float32Array(N * 3), seed = Array.from({ length: N }, (_, i) => [(i * .618) % 1, (i * .377) % 1, (i * .743) % 1]);
  const sparks = new THREE.BufferGeometry(); sparks.setAttribute('position', new THREE.BufferAttribute(ember, 3));
  const points = new THREE.Points(sparks, new THREE.PointsMaterial({ map: halo, color: 0xffb060, size: .035, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); points.frustumCulled = false; G.add(points);

  let t = 0, going = false, blocked = 0;
  const go = () => {
    if (globalThis.navigator?.onLine === false) { if (t > blocked) { blocked = t + 6; say?.('da qui, adesso, non si passa.', 2600); } return; }
    going = true; player.frozen = true; controls.enabled = false; controls.reset?.();
    fade.style.transition = 'opacity .7s ease'; fade.style.opacity = 1;
    setTimeout(() => location.assign(AWAY), 750);
  };
  // tornati indietro (la pagina era rimasta in memoria): si riparte davanti alla porta, guardando il tunnel
  addEventListener('pageshow', () => {
    if (!going) return;
    going = false; player.frozen = false; controls.enabled = true; controls.reset?.();
    player.pos.x = -.25; player.yaw = 0; player.pitch = 0; player.speedNow = 0;
    fade.style.opacity = 0; setTimeout(() => { fade.style.transition = ''; }, 800);
  });

  return {
    group: G, ready: Promise.all([arch.ready, ...waits]),
    get state() { return { going }; },
    update(dt, active) {
      t += dt;
      glow.opacity = .27 + .07 * Math.sin(t * 2.3) * Math.sin(t * 3.7 + 1);
      for (let i = 0; i < N; i++) { const [a, b, k] = seed[i], age = (t * (.09 + k * .1) + a) % 1; ember[i * 3] = (a - .5) * 1.2 + Math.sin(t * 1.3 + i) * .06; ember[i * 3 + 1] = age * (1 + b); ember[i * 3 + 2] = -.75 + b * .95 + age * .12; }
      sparks.attributes.position.needsUpdate = true;
      if (!active || going) return;
      // si entra andando avanti contro il varco, guardandolo
      if (player.pos.x < -(W - RADIUS) + .03 && Math.abs(player.pos.z - door.z) < hw - .12 && player.forward.x < -.55 && controls.axes().y < -.35) go();
    },
  };
}
