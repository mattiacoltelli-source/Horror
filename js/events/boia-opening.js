// Apertura del gioco: compari nel tunnel e il Boia e' gia' li', in fondo, sotto la seconda lampada, testa bassa, appoggiato alla spada.
// Entro un secondo la porta dietro e cammina verso di te trascinandola; dopo pochi passi svanisce nel fumo, camminando. Non arriva mai vicino e non fa danni.
import * as THREE from 'three';
import { getMistTexture } from '../world/mist-texture.js';
import { createBoia } from '../world/boia/boia.js';
import { createBladeDrag } from '../audio/blade-drag.js';

const LOW = .6, smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
export const START = 2.45;                   // da dove parte il giocatore: quasi contro il muro dell'ingresso
const Z = -17, WAIT = 1.4, WALK = 2.3, FAR = 4.4, LAMP = 1;   // dove aspetta lui; attesa (il nero si apre in un secondo circa, poi resta fermo ancora un attimo); metri prima del fumo; distanza minima fra te e il fumo

// la luce della lampada nella nebbia, alle sue spalle: da venti metri e' quella che lo fa vedere, nero su grigio
function halo() {
  const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { uMap: { value: getMistTexture() }, uTime: { value: 0 }, uK: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D uMap; uniform float uTime, uK; varying vec2 vP;
      void main() {
        float m = texture2D(uMap, vP * vec2(.16, .2) + .5 + vec2(uTime * .008, -uTime * .005)).a, d = length((vP + vec2(0., .2)) * vec2(.56, .46));
        float a = pow(max(0., 1. - d), 1.7) * smoothstep(-1.75, -1.25, vP.y) * (.75 + .5 * m);
        gl_FragColor = vec4(vec3(.25, .31, .42) * a * uK, 1.);
      }` });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 4), material); mesh.name = 'alone-lampada'; mesh.renderOrder = -1;
  // la stessa luce che scivola sul pavimento bagnato fino ai suoi piedi
  const wet = material.clone(); wet.uniforms = material.uniforms;
  wet.fragmentShader = `uniform sampler2D uMap; uniform float uTime, uK; varying vec2 vP;
      void main() { float u = vP.y / 7. + .5, m = texture2D(uMap, vP * vec2(.5, .13) + .5).a; gl_FragColor = vec4(vec3(.2, .25, .34) * pow(u, 1.6) * smoothstep(1., .93, u) * pow(max(0., 1. - abs(vP.x) / 1.35), .8) * (.45 + .9 * m) * uK, 1.); }`;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 7), wet); floor.rotation.x = -Math.PI / 2; floor.position.set(0, -1.725, 3.4); floor.renderOrder = -1; mesh.add(floor); return mesh;
}

export function createBoiaOpening({ scene, player, lights, audio }) {
  const boia = createBoia({ glow: 0x0a0a0a }), G = boia.group, scrape = createBladeDrag();
  G.name = 'boia-apertura'; G.position.set(.05, 0, Z); scene.add(G);
  const glow = halo(); glow.position.set(0, 1.75, Z - 2.1); glow.visible = false; scene.add(glow);
  let on = false, t = 0, since = 0, off = false;
  // la lampada sopra di lui sta bassa finche' c'e' (lo vedi e non lo vedi), poi riprende piano
  const lamp = (level) => { const L = lights.lamps[LAMP]; if (!L) return; if (level == null) { if (L.mode === 'ext') L.mode = 'on'; } else { L.mode = 'ext'; L.ext = level; } };
  const hide = () => { if (on) { lamp(null); scrape.stop(); } off = true; on = false; G.visible = glow.visible = false; };
  const ready = boia.ready.then(() => { boia.fog = .5; boia.play('lean'); for (let i = 0; i < 90; i++) boia.update(1 / 30); G.updateMatrixWorld(true); });
  return {
    ready, hide, boia,
    get state() { return { on, off, t, move: boia.current, z: G.position.z, distance: player.pos.z - G.position.z }; },
    begin() { if (!off) { on = true; t = 0; lamp(LOW); glow.visible = true; } },
    update(dt, active) {
      if (!on) return; if (!active) { hide(); return; }
      t += dt; boia.light = .35 + .9 * (lights.lamps[LAMP]?.level ?? 1);
      if (boia.current === 'lean' && t > WAIT) boia.vanish(WALK, true);
      since = boia.fading ? since + dt : 0; lamp(LOW + (.92 - LOW) * smooth(since / 2.4) + .03 * Math.sin(t * 3.1));
      const u = glow.material.uniforms; u.uTime.value = t; u.uK.value = (1 + .06 * Math.sin(t * 3.1)) * (1 - smooth((since - .5) / 2)) * smooth((player.pos.z - glow.position.z - 5) / 6);
      boia.nearer(player.pos.z - FAR - Z);   // se gli vai incontro, svanisce prima
      boia.update(dt); if (boia.gone) { hide(); return; }
      G.updateMatrixWorld(true); scrape.update(audio.bus?.(), boia.drag ? G.localToWorld(boia.drag.clone()) : null, (boia.t / .75) % 1, boia.spark, dt);
    },
  };
}
