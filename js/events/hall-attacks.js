// COMBATTIMENTO NELLA SALA — la grafica dei cinque attacchi. Tutto in coordinate locali di chi guarda: occhi in (0, 1.62, 0),
// avanti = -z. Ogni attacco vive cosi': preavviso (si carica vicino al mostro), volo, passaggio oltre. Nessuna luce in piu'.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';

const clamp = (v) => Math.max(0, Math.min(1, v)), ss = (v) => { v = clamp(v); return v * v * (3 - 2 * v); }, lerp = (a, b, k) => a + (b - a) * k;
const tex = (name) => new URL(`../../assets/tex/${name}`, import.meta.url).href;

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
// le immagini sono su nero: il nero diventa trasparente, il rosso puo' accendersi. uRep > 0: ripetuta a specchio in lunghezza
const FRAG = `uniform sampler2D map; uniform float uTime, uOp, uGlow, uWarp, uDisc, uReveal, uRep, uAdd; uniform vec2 uFlip; varying vec2 vUv;
void main(){
  vec2 uv = mix(vUv, 1.0 - vUv, uFlip);
  uv += uWarp * vec2(sin(uv.y * 11.0 + uTime * 3.1) + .5 * sin(uv.y * 23.0 - uTime * 4.7), cos(uv.x * 9.0 + uTime * 2.6) + .5 * cos(uv.x * 21.0 - uTime * 3.9));
  vec3 c;
  if (uRep > 0.0) {   // crepa lunga: la stessa rete ripetuta a specchio, due strati sfalsati per non vedere le singole stelle
    float m1 = 1.0 - abs(mod(uv.y * uRep, 2.0) - 1.0), m2 = 1.0 - abs(mod(uv.y * uRep * 1.3 + .7, 2.0) - 1.0);
    c = max(texture2D(map, vec2(.2 + .6 * clamp(uv.x, 0.0, 1.0), .2 + .6 * m1)).rgb, texture2D(map, vec2(.8 - .6 * clamp(uv.x, 0.0, 1.0), .22 + .56 * m2)).rgb);
  } else c = texture2D(map, clamp(uv, 0.0, 1.0)).rgb;
  float lum = max(c.r, max(c.g, c.b)), hot = smoothstep(.015, .25, c.r - max(c.g, c.b));
  vec2 edge = min(vUv, 1.0 - vUv);
  float a = smoothstep(.004, .04, lum) * (uRep > 0.0 ? smoothstep(0.0, .12, edge.x) : smoothstep(0.0, .05, min(edge.x, edge.y)));
  if (uDisc > 0.0) a = max(a, uDisc * smoothstep(.34, .2, length(vUv - .5)));
  a *= uOp * smoothstep(0.0, .1, uReveal - (1.0 - vUv.y));
  vec3 col = c * (1.0 + uGlow * hot * 4.0);
  if (uAdd > .5) col *= hot;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

export function createHallAttacks({ parent, lowQuality = false }) {
  const loader = new THREE.TextureLoader();
  const load = (n) => new Promise((done) => loader.load(tex(n), (t) => { t.colorSpace = THREE.SRGBColorSpace; done(t); }, undefined, () => done(new THREE.Texture())));
  const T = {}; let handScene = null;
  const ready = Promise.all([load('hall_core.webp'), load('hall_scythe.webp'), load('hall_cracks.webp'),
    new GLTFLoader().loadAsync(new URL('../../assets/models/wall_hand.glb', import.meta.url).href).catch((e) => { console.warn('mano non disponibile', e); return null; })])
    .then(([core, scythe, cracks, hand]) => { Object.assign(T, { core, scythe, cracks }); handScene = hand?.scene || null; });

  const glowCanvas = document.createElement('canvas'); glowCanvas.width = glowCanvas.height = 64;
  { const g = glowCanvas.getContext('2d'), r = g.createRadialGradient(32, 32, 1, 32, 32, 32); r.addColorStop(0, 'rgba(255,190,170,1)'); r.addColorStop(.25, 'rgba(255,40,20,.8)'); r.addColorStop(1, 'rgba(120,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }
  const glowTex = new THREE.CanvasTexture(glowCanvas);

  const geo = new THREE.PlaneGeometry(1, 1), live = new Set(), owned = new Set();
  const mat = (map, { add = false, glow = 1, warp = .008, disc = 0, rep = 0, flip = [0, 0] } = {}) => {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { map: { value: map }, uTime: { value: 0 }, uOp: { value: 0 }, uGlow: { value: glow }, uWarp: { value: warp }, uDisc: { value: disc }, uReveal: { value: 2 }, uRep: { value: rep }, uAdd: { value: add ? 1 : 0 }, uFlip: { value: new THREE.Vector2(...flip) } },
      vertexShader: VERT, fragmentShader: FRAG });
    owned.add(m); return m;
  };
  const quad = (group, material, order = 8) => { const m = new THREE.Mesh(geo, material); m.renderOrder = order; m.frustumCulled = false; group.add(m); return m; };
  const set = (m, x, y, z, w, h, op) => { m.position.set(x, y, z); m.scale.set(w, h, 1); m.material.uniforms.uOp.value = op; m.visible = op > .003; };
  const flare = (group, at) => {   // gli occhi di chi attacca si accendono
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false }));
    s.position.copy(at); s.renderOrder = 9; group.add(s); owned.add(s.material);
    return (t, warn) => { const k = ss(t / (warn * .5)) * (1 - ss((t - warn * .65) / (warn * .3))); s.material.opacity = k; s.scale.setScalar(.4 + 1.5 * k * (1 + .12 * Math.sin(t * 31))); };
  };

  const BUILD = {
    // PROIETTILE: la sfera si addensa davanti al mostro, si contrae, parte verso il lato che devi lasciare
    core(g, o) {
      const body = quad(g, mat(T.core, { disc: .8, glow: 1 })), glow = quad(g, mat(T.core, { add: true, glow: 1.6, warp: .02 }), 9);
      const trail = Array.from({ length: lowQuality ? 3 : 6 }, () => quad(g, mat(T.core, { disc: .3, glow: .6, warp: .03 })));
      const start = o.from.clone().lerp(new THREE.Vector3(0, 1.5, 0), .1), aim = new THREE.Vector3(-o.safe * .35, 1.5, 0), P = new THREE.Vector3();
      const at = (k, out) => (k <= 1 ? out.lerpVectors(start, aim, k ** 1.6) : out.copy(aim).addScaledVector(out.copy(aim).sub(start).normalize(), 0).set(aim.x, aim.y, (k - 1) * 14));
      return (t) => {
        const tc = o.warn * .52;
        let s, op = 1, gl = 1;
        if (t < tc) { const u = clamp(t / tc); P.copy(start); s = lerp(.2, 2.1, ss(u)) * (1 - .25 * ss((u - .75) / .25)); op = ss(u * 1.6); gl = .5 + 1.6 * u * u; }
        else { at((t - tc) / (o.warn - tc), P); s = 1.35; gl = 1.8; op = 1 - ss((t - o.warn - .12) / .2); }
        set(body, P.x, P.y, P.z, s, s, P.z > .4 ? 0 : op); set(glow, P.x, P.y, P.z + .02, s * 1.12, s * 1.12, P.z > .4 ? 0 : op * gl * .6);
        body.rotation.z = t * 1.7; glow.rotation.z = -t * 2.3;
        trail.forEach((m, i) => { const k = (t - tc - (i + 1) * .035) / (o.warn - tc); if (k <= 0 || k > 1) { m.visible = false; return; } at(k, P); const ts = s * (1 - .11 * i); set(m, P.x, P.y, P.z - .05, ts, ts, .4 * (1 - i / trail.length)); m.rotation.z = -t + i; });
      };
    },
    // FALCE BASSA: lama larga quanto la sala, filo rosso in alto, ad altezza gambe
    blade(g, o) {
      const front = quad(g, mat(T.scythe, { flip: [0, 1], glow: 1.5 })), back = quad(g, mat(T.scythe, { flip: [1, 1], glow: .6, warp: .02 }), 7), flat = quad(g, mat(T.scythe, { flip: [0, 1], glow: 1 }), 7);
      flat.rotation.x = -Math.PI / 2;
      return (t) => {
        const tc = o.warn * .45, u = clamp(t / tc), k = clamp((t - tc) / (o.warn - tc)), z0 = o.from.z + 1;
        const z = t < tc ? z0 : t < o.warn ? lerp(z0, -.35, k ** 1.5) : -.35 + (t - o.warn) * 11, w = 7.5 * lerp(.25, 1, ss(u)), op = ss(u * 1.4) * (z > .6 ? 0 : 1);
        set(front, 0, .5, z, w, 1.3, op); set(back, 0, .55, z - .5, w * .94, 1.6, op * .7); set(flat, 0, .68, z - .45, w, 1.1, op * .8);
      };
    },
    // ONDA ALTA: filo rosso ad altezza testa, fumo che sale sopra
    wave(g, o) {
      const front = quad(g, mat(T.scythe, { glow: 1.5, warp: .014 })), back = quad(g, mat(T.scythe, { flip: [1, 0], glow: .6, warp: .03 }), 7), top = quad(g, mat(T.scythe, { glow: .3, warp: .04 }), 7);
      return (t) => {
        const tc = o.warn * .45, u = clamp(t / tc), k = clamp((t - tc) / (o.warn - tc)), z0 = o.from.z + 1;
        const z = t < tc ? z0 : t < o.warn ? lerp(z0, -.35, k ** 1.5) : -.35 + (t - o.warn) * 11, w = 7 * lerp(.3, 1, ss(u)), op = ss(u * 1.4) * (z > .6 ? 0 : 1);
        set(front, 0, 2.2, z, w, 2.0, op); set(back, .2, 2.45, z - .6, w * .9, 2.4, op * .75); set(top, -.2, 3.0, z - 1.1, w * .8, 2.6, op * .5);
      };
    },
    // FRATTURA: la crepa corre sul pavimento dal mostro fino a te, poi il punto esplode in fumo rosso
    fracture(g, o) {
      const len = Math.max(6, -o.from.z - .8), x = -o.safe * .65, w = 1.8;
      const lane = quad(g, mat(T.cracks, { glow: 1.3, warp: .006, rep: len / w }), 6), hot = quad(g, mat(T.cracks, { add: true, glow: 1.2, rep: len / w }), 7);
      for (const m of [lane, hot]) m.rotation.x = -Math.PI / 2;
      const spout = Array.from({ length: lowQuality ? 3 : 5 }, (_, i) => { const m = quad(g, mat(T.scythe, { glow: 1.6, warp: .035 })); m.rotation.z = Math.PI / 2 * (i % 2 ? 1 : 1); m.rotation.y = (i - 2) * .5; return m; });
      return (t) => {
        const k = clamp(t / (o.warn * .92)), fade = 1 - ss((t - o.warn - .25) / .45), pulse = .75 + .25 * Math.sin(t * (8 + 14 * k));
        for (const [m, op] of [[lane, fade], [hot, fade * pulse * (.5 + .9 * ss((t - o.warn * .7) / (o.warn * .3)))]]) { set(m, x, .03, -.8 - len / 2, w, len, op); m.material.uniforms.uReveal.value = k * 1.12; }
        const e = ss((t - o.warn + .06) / .16);
        spout.forEach((m, i) => { const h = 3.6 * e * (.7 + .15 * i); set(m, x + (i - 2) * .32, h * .42, -1.3 - .55 * i, h, 1.3, e * fade * (t > o.warn - .06 ? 1 : 0)); });
      };
    },
    // MANO DELL'ABISSO: sorge dal pavimento di lato e spazza verso di te
    hand(g, o) {
      const rig = new THREE.Group(); g.add(rig);
      const skin = new THREE.MeshStandardMaterial({ color: 0x3a2c2e, roughness: .5, metalness: .05, emissive: 0x150304, transparent: true });
      skin.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.2);
        totalEmissiveRadiance += vec3(1.1, .07, .035) * rim;`); };
      owned.add(skin);
      const bones = [], q0yaw = o.safe > 0 ? .5 : -.5;
      if (handScene) {
        const model = handScene;
        model.traverse((n) => { if (n.name === 'mano-lontana' || n.name === 'mano-folla') n.visible = false; if (n.isMesh) { n.material = skin; n.frustumCulled = false; n.renderOrder = 8; } if (/^(thumb|index|middle|ring|pinky)\d$/.test(n.name)) { n.userData.q0 ||= n.quaternion.clone(); bones.push(n); } });
        model.scale.setScalar(8.5); model.position.set(0, 0, 0); model.rotation.set(0, q0yaw, Math.PI); rig.add(model);   // nel file le dita puntano in giu'
      }
      const smoke = Array.from({ length: lowQuality ? 2 : 4 }, (_, i) => quad(g, mat(T.core, { disc: 0, glow: .5, warp: .05 }), 9));
      const q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), s = o.safe;
      const A = new THREE.Vector3(-s * 1.05, -2.2, -6.4), B = new THREE.Vector3(-s * 1.05, .9, -5.6), C = new THREE.Vector3(-s * .35, .55, -2.3), D = new THREE.Vector3(s * .45, -2.4, -1), P = new THREE.Vector3();
      return (t) => {
        const tr = o.warn * .62;
        let curl, tilt;
        if (t < tr) { const u = ss(t / tr); P.lerpVectors(A, B, u); curl = -.1 + .25 * Math.sin(t * 7) * u; tilt = .1; }
        else if (t < o.warn) { const u = clamp((t - tr) / (o.warn - tr)) ** 1.7; P.lerpVectors(B, C, u); curl = lerp(-.15, .55, u); tilt = lerp(.1, .75, u); }
        else { const u = ss((t - o.warn) / .5); P.lerpVectors(C, D, u); curl = .8; tilt = .75 + .5 * u; }
        rig.position.copy(P); rig.rotation.set(tilt, s * .55, -s * .25 * ss(t / o.warn));
        skin.opacity = ss(t / .35) * (1 - ss((t - o.warn - .15) / .35)); rig.visible = skin.opacity > .01;
        for (const b of bones) b.quaternion.copy(b.userData.q0).multiply(q.setFromAxisAngle(X, curl * (b.name.startsWith('thumb') ? .4 : 1)));
        smoke.forEach((m, i) => { const h = 1.5 - .18 * i; set(m, P.x + Math.sin(t * 2 + i * 2) * .4, .25 + i * .22, P.z + .3 - i * .25, h, h * .8, .55 * skin.opacity); m.rotation.z = t * (i % 2 ? .8 : -.6) + i; });
      };
    },
  };

  return {
    ready, textures: T,
    // o: { from: Vector3 (mostro), eyes: Vector3, warn, safe, delay }
    spawn(type, o) {
      const g = new THREE.Group(); parent.add(g);
      const before = new Set(owned), step = BUILD[type](g, o), eye = o.eyes ? flare(g, o.eyes) : null;
      const mine = [...owned].filter((m) => !before.has(m));
      const a = { type, t: -(o.delay || 0), group: g, update(dt) { a.t += dt; g.visible = a.t >= 0; if (a.t < 0) return; for (const m of mine) if (m.uniforms) m.uniforms.uTime.value = a.t; step(a.t); eye?.(a.t, o.warn); if (a.t > o.warn + .8) a.remove(); },
        remove() { if (!live.delete(a)) return; parent.remove(g); for (const m of mine) { m.dispose(); owned.delete(m); } } };
      live.add(a); return a;
    },
    update(dt) { for (const a of [...live]) a.update(dt); },
    clear() { for (const a of [...live]) a.remove(); },
    dispose() { this.clear(); geo.dispose(); glowTex.dispose(); for (const t of Object.values(T)) t.dispose(); for (const m of owned) m.dispose(); },
  };
}
