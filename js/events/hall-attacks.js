// COMBATTIMENTO NELLA SALA — la grafica dei cinque attacchi. Tutto in coordinate locali di chi guarda: occhi in (0, 1.62, 0),
// avanti = -z. Ogni attacco vive cosi': preavviso (si carica vicino al mostro), volo, passaggio oltre. Nessuna luce in piu'.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';

const clamp = (v) => Math.max(0, Math.min(1, v)), ss = (v) => { v = clamp(v); return v * v * (3 - 2 * v); }, lerp = (a, b, k) => a + (b - a) * k;
const tex = (name) => new URL(`../../assets/tex/${name}`, import.meta.url).href;

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
// le immagini sono su nero: il nero diventa trasparente, il rosso puo' accendersi
const FRAG = `uniform sampler2D map; uniform float uTime, uOp, uGlow, uWarp, uDisc, uReveal, uAdd; uniform vec2 uFlip; uniform vec3 uTint; varying vec2 vUv;
void main(){
  vec2 uv = mix(vUv, 1.0 - vUv, uFlip);
  uv += uWarp * vec2(sin(uv.y * 11.0 + uTime * 3.1) + .5 * sin(uv.y * 23.0 - uTime * 4.7), cos(uv.x * 9.0 + uTime * 2.6) + .5 * cos(uv.x * 21.0 - uTime * 3.9));
  vec3 c = texture2D(map, clamp(uv, 0.0, 1.0)).rgb;
  float lum = max(c.r, max(c.g, c.b)), hot = smoothstep(.015, .25, c.r - max(c.g, c.b));
  vec2 edge = min(vUv, 1.0 - vUv);
  float a = smoothstep(.004, .04, lum) * smoothstep(0.0, .05, min(edge.x, edge.y));
  if (uDisc > 0.0) a = max(a, uDisc * smoothstep(.34, .2, length(vUv - .5)));
  a *= uOp * smoothstep(0.0, .1, uReveal - (1.0 - vUv.y));
  vec3 col = c * (1.0 + uGlow * hot * 4.0);
  if (uAdd > .5) col *= hot;
  col *= uTint;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

// LA CREPA: pietra spaccata (con la sua trasparenza, cosi' il nero dell'abisso resta nero) e, a parte, dove si accende:
// R = fondo della fessura, G = riverbero sulle labbra di pietra. uGap la spalanca: le due sponde si allontanano.
const FISSURE = `uniform sampler2D map, emap; uniform float uTime, uOp, uRep, uReveal, uHeat, uGap; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  float y = vUv.y * uRep;
  float d = vUv.x - .5 + .034 * sin(y * 4.1) + .019 * sin(y * 11.3 + 1.7) + .012 * (vn(vec2(y * 17.0, 3.0)) - .5);   // non corre mai dritta
  float ad = abs(d), gap = uGap * (.55 + .9 * vn(vec2(y * 9.0, 7.0)));
  vec2 uv = vec2(.5 + sign(d) * max(ad - gap, 0.0), y);
  float inside = 1.0 - smoothstep(gap * .75, gap + .003, ad);
  vec4 c = texture2D(map, uv); vec2 g = texture2D(emap, uv).rg;
  // in fondo all'abisso: braci che scorrono lente, a chiazze; il resto resta nero
  float n = vn(vec2(d * 55.0 + 9.0, y * 13.0 - uTime * 1.3)) * .6 + vn(vec2(d * 130.0, y * 34.0 - uTime * 2.6)) * .4;
  float ember = max(g.r, inside * .7) * smoothstep(.36, .82, n);
  vec3 col = mix(c.rgb * .85, vec3(.002, 0.0, 0.0), max(inside, g.r * .8));
  col += (vec3(.2, .004, .001) * ember + vec3(.014, .0004, .0002) * max(g.r, inside) + vec3(.026, .0006, .0003) * g.g) * uHeat;
  float a = max(c.a, inside) * uOp * smoothstep(0.0, .1, uReveal - (1.0 - vUv.y)) * smoothstep(0.0, .22, 1.0 - vUv.y);
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

export function createHallAttacks({ parent, lowQuality = false }) {
  const loader = new THREE.TextureLoader();
  const load = (n) => new Promise((done) => loader.load(tex(n), (t) => { t.colorSpace = THREE.SRGBColorSpace; done(t); }, undefined, () => done(new THREE.Texture())));
  const T = {}; let handScene = null;
  const ready = Promise.all([load('hall_core.webp'), load('hall_scythe.webp'), load('hall_cracks.webp'), load('hall_fissure.webp'), load('hall_fissure_glow.webp'),
    new GLTFLoader().loadAsync(new URL('../../assets/models/wall_hand.glb', import.meta.url).href).catch((e) => { console.warn('mano non disponibile', e); return null; })])
    .then(([core, scythe, cracks, fissure, glow, hand]) => {
      glow.colorSpace = THREE.NoColorSpace; for (const t of [fissure, glow]) { t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; }
      Object.assign(T, { core, scythe, cracks, fissure, glow }); handScene = hand?.scene || null; });

  const glowCanvas = document.createElement('canvas'); glowCanvas.width = glowCanvas.height = 64;
  { const g = glowCanvas.getContext('2d'), r = g.createRadialGradient(32, 32, 1, 32, 32, 32); r.addColorStop(0, 'rgba(255,190,170,1)'); r.addColorStop(.25, 'rgba(255,40,20,.8)'); r.addColorStop(1, 'rgba(120,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }
  const glowTex = new THREE.CanvasTexture(glowCanvas);

  const pitCanvas = document.createElement('canvas'); pitCanvas.width = pitCanvas.height = 64;
  { const g = pitCanvas.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.95)'); r.addColorStop(.6, 'rgba(0,0,0,.7)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }
  const pitTex = new THREE.CanvasTexture(pitCanvas);
  const geo = new THREE.PlaneGeometry(1, 1), live = new Set(), owned = new Set();
  const mat = (map, { add = false, glow = 1, warp = .008, disc = 0, flip = [0, 0], tint = [1, 1, 1] } = {}) => {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { map: { value: map }, uTint: { value: new THREE.Vector3(...tint) }, uTime: { value: 0 }, uOp: { value: 0 }, uGlow: { value: glow }, uWarp: { value: warp }, uDisc: { value: disc }, uReveal: { value: 2 }, uAdd: { value: add ? 1 : 0 }, uFlip: { value: new THREE.Vector2(...flip) } },
      vertexShader: VERT, fragmentShader: FRAG });
    owned.add(m); return m;
  };
  const quad = (group, material, order = 8) => { const m = new THREE.Mesh(geo, material); m.renderOrder = order; m.frustumCulled = false; group.add(m); return m; };
  const set = (m, x, y, z, w, h, op) => { m.position.set(x, y, z); m.scale.set(w, h, 1); m.material.uniforms.uOp.value = op; m.visible = op > .003; };
  const flare = (group, at, size = 1) => {   // gli occhi (e le mani) di chi attacca si accendono
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false }));
    s.position.copy(at); s.renderOrder = 9; group.add(s); owned.add(s.material);
    return (t, warn, to) => { const k = ss(t / (warn * .5)) * (1 - ss((t - warn * .55) / (warn * .25))); if (to) s.position.copy(to); s.material.opacity = k * (size < 1 ? .5 : 1); s.scale.setScalar(size * (.4 + 1.5 * k * (1 + .12 * Math.sin(t * 31)))); };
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
        if (t < tc) { const u = clamp(t / tc); P.copy(start); s = lerp(.2, 1.45, ss(u)) * (1 - .25 * ss((u - .75) / .25)); op = ss(u * 1.6); gl = .5 + 1.6 * u * u; }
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
      const near = .6, len = Math.max(6, -o.from.z) + near, x = -o.safe * .2, w = 2.6, zc = near - len / 2;
      const pit = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: pitTex, transparent: true, opacity: 0, depthWrite: false, fog: false })); pit.renderOrder = 5; pit.rotation.x = -Math.PI / 2; pit.position.set(x, .02, zc); pit.scale.set(w * 1.3, len * 1.1, 1); g.add(pit); owned.add(pit.material);
      const stone = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: VERT, fragmentShader: FISSURE,
        uniforms: { map: { value: T.fissure }, emap: { value: T.glow }, uTime: { value: 0 }, uOp: { value: 0 }, uRep: { value: len / w }, uReveal: { value: 0 }, uHeat: { value: 0 }, uGap: { value: 0 } } });
      owned.add(stone);
      const lane = quad(g, stone, 6); lane.rotation.x = -Math.PI / 2;
      const spout = Array.from({ length: lowQuality ? 3 : 5 }, (_, i) => { const m = quad(g, mat(T.scythe, { glow: .2, warp: .035, tint: i % 2 ? [.08, .03, .04] : [.34, .06, .05] })); m.rotation.z = Math.PI / 2; m.rotation.y = (i - 2) * .5; return m; });
      return (t) => {
        const k = clamp(t / (o.warn * .92)), fade = 1 - ss((t - o.warn - .25) / .45), pulse = .8 + .2 * Math.sin(t * (8 + 14 * k)), burst = ss((t - o.warn * .72) / (o.warn * .28));
        pit.material.opacity = .65 * fade * ss(k * 1.4);
        set(lane, x, .03, zc, w, len, fade); const u = stone.uniforms; u.uReveal.value = k * 1.12; u.uHeat.value = (.18 + .4 * k + .9 * burst) * pulse; u.uGap.value = .065 * ss((t - o.warn + .14) / .2);
        const e = ss((t - o.warn + .06) / .16);
        spout.forEach((m, i) => { const h = 3.6 * e * (.7 + .15 * i); set(m, x + (i - 2) * .32, h * .42, -1.3 - .55 * i, h, 1.3, .5 * e * fade * (t > o.warn - .06 ? 1 : 0)); });
      };
    },
    // IL PUGNO DELL'ABISSO: la mano si addensa in alto, si stringe, si tira indietro e ti piomba addosso dalle nocche
    hand(g, o) {
      const rig = new THREE.Group(); g.add(rig);
      const skin = new THREE.MeshLambertMaterial({ color: 0x0b0607, transparent: true });   // Lambert: nessun riflesso, resta nera anche sotto i lampioni
      const smokeT = { value: 0 };
      skin.onBeforeCompile = (s) => {   // pugno di fumo nero e denso: bordo rosso cupo, contorni che ribollono e si sfaldano
        s.uniforms.uT = smokeT;
        s.vertexShader = 'varying vec3 vBind;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBind = position;');
        s.fragmentShader = `varying vec3 vBind; uniform float uT;
          float hh(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
          float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(mix(hh(i), hh(i + vec3(1,0,0)), f.x), mix(hh(i + vec3(0,1,0)), hh(i + vec3(1,1,0)), f.x), f.y), mix(mix(hh(i + vec3(0,0,1)), hh(i + vec3(1,0,1)), f.x), mix(hh(i + vec3(0,1,1)), hh(i + vec3(1,1,1)), f.x), f.y), f.z); }
          ` + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          vec3 nn = normalize(vNormal); float rim = pow(1.0 - abs(dot(nn, normalize(vViewPosition))), 2.4);
          float grain = vn(vBind * 95.0) * .6 + vn(vBind * 230.0) * .4, vein = 1.0 - smoothstep(.0, .035, abs(vn(vBind * 34.0 + grain * .8) - .5));
          diffuseColor.rgb *= .1 + .5 * grain;
          float tail = 1.0 - smoothstep(.0, .2, vBind.y + (grain - .5) * .09);
          float face_ = abs(dot(normalize(vNormal), normalize(vViewPosition)));
          float boil = vn(vBind * 24.0 + vec3(0.0, -uT * 2.2, uT * .7)) * .65 + vn(vBind * 61.0 + vec3(uT * 1.6, -uT * 3.4, 0.0)) * .35;
          diffuseColor.a *= tail * smoothstep(.2, .68, face_ * .55 + boil * .75) * .78;   // l'avambraccio si sfalda nel buio, niente tubo mozzato
          totalEmissiveRadiance += vec3(.27, .01, .005) * rim * (.35 + 1.1 * grain) + vec3(.3, .009, .004) * vein * smoothstep(.45, .75, grain) + vec3(.026, .019, .022) * pow(max(dot(nn, normalize(vec3(-.3, .8, .5))), 0.0), 2.0) * (.5 + grain);`);
      };
      owned.add(skin);
      const bones = [], S = 6.4, core = new THREE.Vector3(); let model = null;
      if (handScene) {
        model = handScene;
        model.traverse((n) => { if (n.name === 'mano-lontana' || n.name === 'mano-folla') n.visible = false; if (n.isMesh) { n.material = skin; n.frustumCulled = false; n.renderOrder = 8; } if (/^(thumb|index|middle|ring|pinky)\d$/.test(n.name)) { n.userData.q0 ||= n.quaternion.clone(); bones.push(n); } });
        model.scale.setScalar(S); model.position.set(0, 0, 0); model.rotation.set(0, 0, 0); rig.add(model);
        model.updateWorldMatrix(true, true);   // il centro delle nocche: e' il punto che deve seguire la traiettoria del colpo
        const knuckles = bones.filter((b) => !b.name.startsWith('thumb'));
        for (const b of knuckles) core.add(model.worldToLocal(b.getWorldPosition(new THREE.Vector3())));
        if (knuckles.length) core.divideScalar(knuckles.length);
      }
      const smoke = Array.from({ length: lowQuality ? 3 : 6 }, (_, i) => quad(g, mat(T.scythe, { glow: .1, warp: .06, tint: i % 3 ? [.05, .03, .04] : [.2, .03, .025] }), i % 3 ? 8 : 9));
      const q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), s = o.safe;
      const A = new THREE.Vector3(-s * 1.0, 2.0, -6.2), B = new THREE.Vector3(-s * .7, 2.75, -4.4), M = new THREE.Vector3(s * .15, 2.5, -3.2), C = new THREE.Vector3(s * .55, 1.42, -2.4), D = new THREE.Vector3(s * .62, .42, -2.25), P = new THREE.Vector3(), back = new THREE.Vector3();
      let drift = 0;
      return (t) => {
        const tr = o.warn * .42, hit = o.warn - .14;   // il colpo arriva un soffio prima: lo vedi passare mentre schivi
        let clench, pitch, shake = 0;
        if (t < tr) { const u = ss(t / tr); P.lerpVectors(A, B, u); clench = ss(t / (tr * .75)); pitch = lerp(-1.25, -1.75, u); shake = .045 * u * u; }   // si carica: indietro e in alto, tremando
        else if (t < hit) { const u = clamp((t - tr) / (hit - tr)) ** 1.25, v = 1 - u; P.set(0, 0, 0).addScaledVector(B, v * v).addScaledVector(M, 2 * v * u).addScaledVector(C, u * u); clench = 1; pitch = lerp(-1.75, -1.05, u); }   // il colpo: accelera fino in faccia
        else { const u = clamp((t - hit) / .22) ** 2; P.lerpVectors(C, D, u); clench = 1; pitch = lerp(-1.05, -.8, u); shake = .07 * u * (1 - ss((t - hit - .22) / .25)); }   // e si schianta a terra
        const lead = o.lead?.() ?? 0; if (Math.abs(lead) > Math.abs(drift)) drift = lead;   // il pugno ti segue un poco: ti passa accanto invece di uscire dall'inquadratura
        P.x += drift * .42 * ss((t - tr) / .3);
        P.x += Math.sin(t * 57) * shake; P.y += Math.cos(t * 49) * shake;
        smokeT.value = t; rig.position.copy(P); rig.rotation.set(0, s * .28, -s * .45 * (1 - ss(t / o.warn) * .6));
        if (model) { model.rotation.set(pitch, 0, 0); model.position.copy(core).multiplyScalar(-S).applyEuler(model.rotation); }
        skin.opacity = ss(t / .3) * (1 - ss((t - o.warn - .12) / .3)); rig.visible = skin.opacity > .01;
        for (const b of bones) b.quaternion.copy(b.userData.q0).multiply(q.setFromAxisAngle(X, lerp(-.15, -1.5, clench) * (b.name.startsWith('thumb') ? .66 : 1)));
        back.set(-s * .25, .55, -1).normalize();   // scia di fumo nero lungo il braccio (ne nasconde la fine)
        smoke.forEach((m, i) => { const d = .5 + .42 * i, h = 1.5 + .28 * i; const near = i < 2;   // i primi due lo avvolgono: non resta un contorno netto
          set(m, P.x + (near ? (i - .5) * .25 : back.x * d) + Math.sin(t * 3 + i * 2) * .12, P.y + (near ? 0 : back.y * d) + Math.cos(t * 2.3 + i) * .12, P.z + (near ? .35 : back.z * d - .25), h * 1.6, h * (near ? 1.0 : .7), (near ? .55 : .85) * skin.opacity * (1 - i * .1)); m.rotation.z = Math.atan2(back.y, back.x) + Math.sin(t * 2 + i) * .4; });
      };
    },
  };

  return {
    ready, textures: T,
    // o: { from: Vector3 (mostro), eyes: Vector3, warn, safe, delay }
    spawn(type, o) {
      const g = new THREE.Group(); parent.add(g);
      const before = new Set(owned), step = BUILD[type](g, o), eye = o.eyes ? flare(g, o.eyes, .45) : null;
      const fists = o.hands ? [0, 1].map(() => flare(g, new THREE.Vector3(), .4)) : null;
      const mine = [...owned].filter((m) => !before.has(m));
      const a = { type, t: -(o.delay || 0), group: g, update(dt) { a.t += dt; g.visible = a.t >= 0; if (a.t < 0) return; for (const m of mine) if (m.uniforms) m.uniforms.uTime.value = a.t; step(a.t); eye?.(a.t, o.warn, o.eyes); if (fists) o.hands().forEach((p, i) => fists[i]?.(a.t, o.warn, p)); if (a.t > o.warn + .8) a.remove(); },
        remove() { if (!live.delete(a)) return; parent.remove(g); for (const m of mine) { m.dispose(); owned.delete(m); } } };
      live.add(a); return a;
    },
    update(dt) { for (const a of [...live]) a.update(dt); },
    clear() { for (const a of [...live]) a.remove(); },
    dispose() { this.clear(); geo.dispose(); glowTex.dispose(); pitTex.dispose(); for (const t of Object.values(T)) t.dispose(); for (const m of owned) m.dispose(); },
  };
}
