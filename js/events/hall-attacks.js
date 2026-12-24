// COMBATTIMENTO NELLA SALA — la grafica dei cinque attacchi. Tutto in coordinate locali di chi guarda: occhi in (0, 1.62, 0),
// avanti = -z. Ogni attacco vive cosi': preavviso (il fumo del mostro si concentra), volo, passaggio oltre. Nessuna luce in piu'.
// Traiettorie e tempi sono solo disegno: chi e' colpito lo decidono le regole (hall-combat-rules.js).
// Ogni attacco si costruisce una volta (prima della lotta), si riusa e si libera alla fine: durante lo scontro non si crea nulla.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';
import { createFxKit } from './hall-smoke-fx.js';

const clamp = (v) => Math.max(0, Math.min(1, v)), ss = (v) => { v = clamp(v); return v * v * (3 - 2 * v); }, lerp = (a, b, k) => a + (b - a) * k;
const tex = (name) => new URL(`../../assets/tex/${name}`, import.meta.url).href;

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
// il nucleo del proiettile: l'immagine e' su nero, resta solo cio' che brucia
const HEART = `uniform sampler2D map; uniform float uTime, uOp; varying vec2 vUv;
void main(){
  vec2 uv = vUv + .02 * vec2(sin(vUv.y * 11.0 + uTime * 3.1) + .5 * sin(vUv.y * 23.0 - uTime * 4.7), cos(vUv.x * 9.0 + uTime * 2.6) + .5 * cos(vUv.x * 21.0 - uTime * 3.9));
  vec3 c = texture2D(map, clamp(uv, 0.0, 1.0)).rgb;
  float hot = smoothstep(.015, .25, c.r - max(c.g, c.b));
  float a = hot * uOp * smoothstep(.5, .2, length(vUv - .5));
  gl_FragColor = vec4(c * hot * 3.2, a);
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

// la lama: un arco largo 1, filo affilato verso chi guarda (+z), dorso sfrangiato, punte che restano indietro
function bladeGeometry(nu, nv) {
  const pos = [], uv = [], edge = [], idx = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, a = j / nv * Math.PI * 2, c = Math.cos(a), h = Math.max(.015, Math.sin(Math.PI * u) ** .6), bow = (2 * u - 1) ** 2;
    pos.push(u - .5, Math.sin(a) * h * .5 * (1 - Math.max(c, 0)) ** .9, c * h * (c > 0 ? .34 : .55) - bow * .75);
    uv.push(u, j / nv); edge.push(Math.max(c, 0) ** 5 * Math.min(1, h * 2.2));
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
  g.computeVertexNormals(); return g;
}
// l'onda: il profilo di un frangente (labbro in basso e in avanti, cresta che si arrotola all'indietro) steso per tutta la larghezza
function waveGeometry(nu, nv) {
  const g = new THREE.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position, edge = new Float32Array(p.count);
  const B = (v, a, b, c, d) => (1 - v) ** 3 * a + 3 * (1 - v) ** 2 * v * b + 3 * (1 - v) * v * v * c + v ** 3 * d;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), v = p.getY(i) + .5; p.setXYZ(i, x, B(v, 0, .2, 1.35, 1.6), B(v, .3, .85, .35, -1.15)); edge[i] = Math.exp(-v * 15); }
  g.setAttribute('aEdge', new THREE.BufferAttribute(edge, 1)); g.computeVertexNormals(); return g;
}

export function createHallAttacks({ parent, lowQuality = false }) {
  const loader = new THREE.TextureLoader(), broken = new Set(), waits = [];
  // le immagini esistono subito (vuote) e si riempiono appena arrivano: nessun errore se la lotta parte prima
  const load = (n) => { let done; waits.push(new Promise((r) => { done = r; })); const t = loader.load(tex(n), () => done(), undefined, () => { broken.add(t); done(); }); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const T = { core: load('hall_core.webp'), cracks: load('hall_cracks.webp'), fissure: load('hall_fissure.webp'), glow: load('hall_fissure_glow.webp') };
  T.glow.colorSpace = THREE.NoColorSpace; for (const t of [T.fissure, T.glow]) { t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }
  let handScene = null;
  waits.push(new GLTFLoader().loadAsync(new URL('../../assets/models/wall_hand.glb', import.meta.url).href).then((g) => { handScene = g.scene; }).catch((e) => console.warn('mano non disponibile', e)));
  const ready = Promise.all(waits);

  const canvas = (stops) => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 1, 32, 32, 32); stops.forEach(([k, s]) => r.addColorStop(k, s)); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };
  const glowTex = canvas([[0, 'rgba(255,190,170,1)'], [.25, 'rgba(255,40,20,.8)'], [1, 'rgba(120,0,0,0)']]);
  const pitTex = canvas([[0, 'rgba(0,0,0,.95)'], [.6, 'rgba(0,0,0,.7)'], [1, 'rgba(0,0,0,0)']]);

  const kit = createFxKit({ low: lowQuality });
  const geo = {
    blade: bladeGeometry(lowQuality ? 36 : 56, lowQuality ? 10 : 14),
    wave: waveGeometry(lowQuality ? 36 : 56, lowQuality ? 12 : 18),
    ball: new THREE.IcosahedronGeometry(.5, lowQuality ? 4 : 6),
    chip: new THREE.TetrahedronGeometry(1, 0),
  };

  const quad = (parts, g, material, order) => kit.mount(parts, g, new THREE.Mesh(kit.quad, material), order);
  const set = (m, x, y, z, w, h, op) => { m.position.set(x, y, z); m.scale.set(w, h, 1); m.material.uniforms.uOp.value = op; m.visible = op > .003; };
  // ombra a terra: ancora al pavimento cio' che vola
  const shadow = (parts, g) => { const m = quad(parts, g, new THREE.MeshBasicMaterial({ map: pitTex, transparent: true, opacity: 0, depthWrite: false, fog: false }), 5); m.rotation.x = -Math.PI / 2; return (x, z, w, d, op) => { m.position.set(x, .02, z); m.scale.set(w, d, 1); m.material.opacity = op; m.visible = op > .003; }; };
  const show = (m, op) => { m.material.uniforms.uOp.value = op; m.visible = op > .003; };
  const flare = (parts, g, size) => {   // gli occhi (e le mani) di chi attacca si accendono
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false }));
    kit.mount(parts, g, s, 9);
    return (t, warn, at) => { const k = at ? ss(t / (warn * .5)) * (1 - ss((t - warn * .55) / (warn * .25))) : 0; if (at) s.position.copy(at); s.material.opacity = k * (size < 1 ? .5 : 1); s.scale.setScalar(size * (.4 + 1.5 * k * (1 + .12 * Math.sin(t * 31)))); };
  };

  // IL PREAVVISO comune: filamenti che lasciano il mostro e vanno ad addensare il colpo (uFrom -> uTo, sparsi su uSpread)
  const feed = (parts, g, u, n = 12) => kit.ribbons(parts, g, u, n, `
    vec3 flow(float s) {
      vec3 end = uTo + (aS.xzw - .5) * uSpread;
      vec3 mid = mix(uFrom, end, .5) + vec3((aS.z - .5) * 4.0, .4 + aS.w * 1.4, (aS.x - .5) * 2.0);
      float k = 1.0 - s;
      vec3 p = k * k * (uFrom + (aS.wxz - .5) * vec3(.7, .9, .4)) + 2.0 * k * s * mid + s * s * end;
      return p + turb(p * 2.0, uTime * 2.0) * .5 * sin(3.14159 * s);
    }
    void setup(out float head, out float len, out float wd, out float heat, out float alpha) {
      head = fract(aS.y + uT * 1.25) * .999; len = .55; wd = .09 + .14 * aS.w; heat = .12 + .3 * aS.z; alpha = uFeed;
    }`, { decl: 'uniform vec3 uFrom, uTo, uSpread; uniform float uFeed;' });
  const feedUniforms = () => ({ uFrom: { value: new THREE.Vector3() }, uTo: { value: new THREE.Vector3() }, uSpread: { value: new THREE.Vector3(1, 1, 1) }, uFeed: { value: 0 } });
  const num = (v = 0) => ({ value: v }), v3 = () => ({ value: new THREE.Vector3() });

  const BUILD = {
    // NUCLEO: una massa di fumo si raccoglie davanti al mostro, si comprime pulsando, parte verso il lato che devi lasciare
    core(g, parts) {
      const u = kit.uniforms({ uStart: v3(), uAim: v3(), uP: v3(), uS: num(1), uK: num(), uFly: num(), uGather: num(), uStretch: num() });
      const ball = kit.shell(parts, g, geo.ball, u, `
        vec3 n = normalize(position);
        float a = texture2D(uNoise, n.xy * .7 + vec2(uTime * .23, -uTime * .19)).r - .5, b = texture2D(uNoise, n.zy * 1.7 - vec2(uTime * .37, uTime * .43)).g - .5;
        p *= 1.0 + a * .7 + b * .45;
        p += turb(position * 4.0, uTime * 3.0) * .2;
        p.z -= max(-n.z, 0.0) * uStretch * (.5 + a);
        heat = .34 + max(b, 0.0) * 1.6;`, { decl: 'uniform float uStretch;', scale: 1.3 });
      const heart = quad(parts, g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: VERT, fragmentShader: HEART, uniforms: { map: { value: T.core }, uTime: u.uTime, uOp: { value: 0 } } }), 8);
      const PATH = 'vec3 at(float k) { return k <= 1.0 ? mix(uStart, uAim, pow(max(k, 0.0), 1.6)) : vec3(uAim.xy, (k - 1.0) * 14.0); }';
      const DECL = 'uniform vec3 uStart, uAim, uP; uniform float uS, uK, uFly, uGather;';
      // sbuffi che cadono nel nucleo a spirale mentre carica
      kit.puffs(parts, g, u, 30, `
        float f = fract(aS.x + uT * (1.1 + aS.y)), r = pow(1.0 - f, 1.3) * 1.9, an = aS.y * 6.2832 + f * 5.5, el = (aS.z - .5) * 2.4;
        p = uP + vec3(cos(an) * cos(el), sin(el), sin(an) * cos(el) * .6) * r;
        size = .55 * (1.0 - .6 * f); alpha = uGather * smoothstep(0.0, .3, f) * .85; heat = f * f * .5;`, { decl: DECL });
      // la scia: ogni sbuffo resta un po' piu' indietro, si allarga, sale e si perde
      kit.puffs(parts, g, u, 36, `
        float age = aS.x, k = uK - age * .75;
        p = at(k) + (aS.yzw - .5) * vec3(.55, .55, .3) * (.25 + age * 2.4) + vec3(0.0, age * age * .9, 0.0);
        p += turb(p * 1.6, uTime * 1.6) * age;
        size = uS * .75 * (1.0 - age) + age * .9; alpha = uFly * step(0.0, k) * (1.0 - age); heat = (1.0 - age) * .65;`, { decl: DECL + PATH });
      // filamenti: girano intorno al nucleo, poi gli si stirano dietro
      kit.ribbons(parts, g, u, 16, `
        ${PATH}
        vec3 flow(float s) {
          float an = aS.x * 6.2832 + s * 5.0 + uTime * (2.5 + aS.z * 2.0), r = mix(1.15, .25, s);
          vec3 ax = normalize(vec3(aS.y - .5, aS.z - .5, aS.w - .5) + vec3(.001)), e1 = normalize(cross(ax, vec3(.3, 1.0, .2))), e2 = cross(ax, e1);
          vec3 orbit = uP + (e1 * cos(an) + e2 * sin(an)) * r;
          vec3 tail = at(uK - (1.0 - s) * (.35 + .35 * aS.w)) + vec3(cos(an), sin(an), 0.0) * (.16 + .55 * (1.0 - s));
          return mix(orbit, tail, uFly) + turb(orbit * 2.5, uTime * 3.0) * .4;
        }
        void setup(out float head, out float len, out float wd, out float heat, out float alpha) {
          head = mix(fract(aS.y + uT * 1.15) * .999, .97, uFly); len = mix(.6, .95, uFly); wd = .05 + .1 * aS.w; heat = .2 + .5 * aS.z;
          alpha = max(uGather, uFly * .9);
        }`, { decl: DECL });
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false }));
      kit.mount(parts, g, halo, 8);
      const ground = shadow(parts, g), P = u.uP.value, start = u.uStart.value, aim = u.uAim.value;
      return {
        setup(o) { start.copy(o.from).multiplyScalar(.9); start.y += 1.5 * .1; aim.set(-o.safe * .35, 1.5, 0); },
        step(t, o) {
          const tc = o.warn * .52; let s, op = 1, gl = 1, k = 0, c = 1;
          if (t < tc) { c = clamp(t / tc); P.copy(start); s = lerp(.2, 1.45, ss(c)) * (1 - .25 * ss((c - .75) / .25)) * (1 + .07 * Math.sin(t * (14 + 30 * c)) * c); op = ss(c * 1.6); gl = .35 + 1.1 * c * c; }
          else { k = (t - tc) / (o.warn - tc); if (k <= 1) P.lerpVectors(start, aim, k ** 1.6); else P.set(aim.x, aim.y, (k - 1) * 14); s = 1.35; gl = 1.25; op = 1 - ss((t - o.warn - .12) / .2); }
          if (P.z > .4) op = 0;
          u.uS.value = s; u.uK.value = k; u.uFly.value = t < tc ? 0 : 1 - ss((t - o.warn - .1) / .45); u.uGather.value = t < tc ? ss(c * 2) * (1 - ss((c - .86) / .14)) : 0; u.uStretch.value = ss((t - tc) / .12) * 1.3;
          u.uOp.value = 1; ball.position.copy(P); ball.scale.setScalar(s * .92); show(ball, op * 1.3);
          halo.position.copy(P); halo.scale.setScalar(s * 1.15 * (1 + .08 * Math.sin(t * 23))); halo.material.opacity = .55 * op * Math.min(1, gl); halo.visible = halo.material.opacity > .003;
          set(heart, P.x, P.y, P.z + .05, s * 1.4, s * 1.4, op * gl); heart.rotation.z = -t * 2.3;
          ground(P.x, P.z, s * 1.4, s * 1.4, .5 * op);
        },
      };
    },
    // LAMA BASSA: fumo compresso fino a tagliare, largo quanto la sala, filo rosso all'altezza delle gambe
    blade(g, parts) {
      const u = kit.uniforms({ uZ: num(), uW: num(1), uForm: num(), ...feedUniforms() });
      const SHAPE = `
        float n = texture2D(uNoise, vec2(position.x * .6 - uTime * .22, position.z * .3 + uTime * .28)).r - .5, n2 = texture2D(uNoise, vec2(position.x * 1.15 + uTime * .34, position.z * .6 - uTime * .19)).g - .5;
        float back = 1.0 - aEdge;
        p.y += (n * 1.3 + n2 * .8) * back * (.2 + smoothstep(.1, -.6, position.z)) + .04 * sin(position.x * 29.0 - uTime * 17.0);
        p.z += n2 * .6 * back;
        heat = aEdge;`;
      const front = kit.shell(parts, g, geo.blade, u, SHAPE, { decl: 'attribute float aEdge;', scale: .75, ends: true });
      const wake = kit.shell(parts, g, geo.blade, u, SHAPE + 'p.y *= 1.0 + .9 * back; heat *= .35;', { decl: 'attribute float aEdge;', erode: .5, scale: .55, order: 6, ends: true });
      const DECL = 'uniform float uZ, uW, uForm;';
      kit.ribbons(parts, g, u, 22, `
        vec3 flow(float s) {
          float x = (aS.x - .5) * uW, bow = pow(abs(aS.x - .5) * 2.0, 2.0) * 1.1, k = 1.0 - s;
          vec3 p = vec3(x * (1.0 - .08 * k), .55 + (aS.y - .5) * .35 + k * (aS.z - .3) * .9, uZ - bow - k * (1.0 + aS.w * 2.2));
          p.y += sin(s * 9.0 + aS.z * 12.0 - uTime * 8.0) * .16 * k;
          return p + turb(p * 1.8, uTime * 2.4) * .45 * k;
        }
        void setup(out float head, out float len, out float wd, out float heat, out float alpha) {
          head = .985; len = 1.0; wd = .06 + .13 * aS.w; heat = .15 + .55 * step(.72, aS.z); alpha = uForm * uForm;
        }`, { decl: DECL });
      kit.puffs(parts, g, u, 38, `
        float age = fract(aS.y + uTime * 1.25), x = (aS.x - .5) * uW, bow = pow(abs(aS.x - .5) * 2.0, 2.0) * 1.1;
        p = vec3(x, .52 + (aS.z - .5) * .3 + age * (aS.w - .25) * .8, uZ - bow - .2 - age * 1.9);
        p += (1.0 - uForm) * (aS.zwx - .5) * vec3(2.0, 2.6, 2.0);   // prima e' sparso, poi si stringe in un taglio
        size = .3 + age * .6; alpha = mix(.55, smoothstep(0.0, .15, age) * (1.0 - age) * .75, uForm); heat = (1.0 - age) * .25;`, { decl: DECL });
      kit.ribbons(parts, g, u, 3, `
        vec3 flow(float s) {
          float x = (s - .5) * uW * .96, bow = pow(abs(s - .5) * 1.92, 2.0) * .9;
          return vec3(x, .56 + .05 * sin(x * 7.0 + uTime * 13.0 + aS.x * 6.0) + (texture2D(uNoise, vec2(x * .35 + aS.y, uTime * .5)).r - .5) * .22, uZ + .3 - bow);
        }
        void setup(out float head, out float len, out float wd, out float heat, out float alpha) {
          head = .985; len = 1.0; wd = .08 + .05 * aS.z; heat = .95; alpha = uForm;
        }`, { decl: DECL, order: 10 });
      // grumi densi lungo il taglio: il profilo non e' mai una linea pulita
      kit.puffs(parts, g, u, 26, `
        float x = (aS.x - .5) * uW * .95, bow = pow(abs(aS.x - .5) * 2.0, 2.0) * 1.1;
        p = vec3(x + sin(uTime * 3.0 + aS.z * 9.0) * .12, .55 + (aS.y - .5) * .3, uZ - bow + .12 - aS.w * .5);
        size = .28 + aS.z * .3; alpha = uForm * .65; heat = aS.w < .3 ? .75 : .15;`, { decl: DECL, order: 8 });
      feed(parts, g, u);
      const ground = shadow(parts, g);
      return {
        setup(o) { u.uFrom.value.copy(o.from); u.uSpread.value.set(5, .3, .5); },
        step(t, o) {
          const tc = o.warn * .45, c = clamp(t / tc), k = clamp((t - tc) / (o.warn - tc)), z0 = o.from.z + 1;
          const z = t < tc ? z0 : t < o.warn ? lerp(z0, -.35, k ** 1.5) : -.35 + (t - o.warn) * 11, w = 7.5 * lerp(.25, 1, ss(c)), op = ss(c * 1.4) * (1 - ss((z - .3) / .9));
          u.uZ.value = z; u.uW.value = w; u.uForm.value = ss(c); u.uOp.value = op;
          u.uTo.value.set(0, .55, z); u.uFeed.value = ss(c * 2.5) * (1 - ss((t - tc) / .2));
          front.position.set(0, .56, z); front.scale.set(w, .72 + .5 * (1 - ss(c)), 1.25); show(front, op);
          wake.position.set(0, .6, z - .55); wake.scale.set(w * .94, 1.15, 1.5); show(wake, op * .85);
          ground(0, z - .5, w * 1.15, 2.2, .55 * op);
        },
      };
    },
    // ONDA ALTA: un frangente di fumo ad altezza testa, con i vortici dentro e il labbro acceso
    wave(g, parts) {
      const u = kit.uniforms({ uZ: num(), uW: num(1), uForm: num(), ...feedUniforms() });
      const SHAPE = `
        float n = texture2D(uNoise, vec2(position.x * .7 + uTime * .08, uv.y * .45 - uTime * .3)).r - .5, n2 = texture2D(uNoise, vec2(position.x * 1.3 - uTime * .22, uv.y * .8 + uTime * .12)).g - .5;
        p.z += .2 * sin(position.x * 19.0 + uTime * 5.0 + uv.y * 4.0) * uv.y + n * 1.1;
        p.y += n2 * .75 + .06 * sin(position.x * 27.0 - uTime * 8.0) * (1.0 - uv.y);
        heat = aEdge;`;
      const front = kit.shell(parts, g, geo.wave, u, SHAPE, { decl: 'attribute float aEdge;', scale: .65, ends: true });
      const crest = kit.shell(parts, g, geo.wave, u, SHAPE + 'heat *= .3;', { decl: 'attribute float aEdge;', erode: .42, scale: .48, order: 6, ends: true });
      const DECL = 'uniform float uZ, uW, uForm;';
      // il volume: sbuffi che rotolano nel cavo dell'onda
      kit.puffs(parts, g, u, 46, `
        float x = (aS.x - .5) * uW, an = aS.y * 6.2832 - uTime * (3.2 + aS.z * 2.0) + x * 1.3, r = .2 + aS.w * .75;
        p = vec3(x, 2.4 + sin(an) * r * .85, uZ - .45 + cos(an) * r * .8);
        p.y += sin(x * 1.7 + uTime * 4.0) * .14;
        p += (1.0 - uForm) * (aS.zwy - .5) * vec3(1.5, 2.2, 2.0);
        size = .5 + aS.w * .55; alpha = .5 + .2 * aS.z; heat = smoothstep(2.15, 1.65, p.y) * .4;`, { decl: DECL, order: 7 });
      // riccioli che scavalcano la cresta
      kit.ribbons(parts, g, u, 20, `
        vec3 flow(float s) {
          float x = (aS.x - .5) * uW, an = -1.5 + s * 5.4, r = (.55 + .5 * aS.z) * (1.0 - .35 * s);
          vec3 p = vec3(x + (s - .5) * (aS.w - .5) * 2.6, 2.45 + sin(an) * r, uZ - .35 + cos(an) * r);
          return p + turb(p * 1.7, uTime * 2.2) * .35;
        }
        void setup(out float head, out float len, out float wd, out float heat, out float alpha) {
          head = fract(aS.y + uT * .95) * .999; len = .7; wd = .08 + .14 * aS.w; heat = .12 + .5 * step(.7, aS.z); alpha = uForm;
        }`, { decl: DECL });
      kit.ribbons(parts, g, u, 3, `
        vec3 flow(float s) {
          float x = (s - .5) * uW * .96, bow = 0.0;
          return vec3(x, 1.63 + .05 * sin(x * 7.0 + uTime * 13.0 + aS.x * 6.0) + (texture2D(uNoise, vec2(x * .35 + aS.y, uTime * .5)).r - .5) * .22, uZ + .36 - bow);
        }
        void setup(out float head, out float len, out float wd, out float heat, out float alpha) {
          head = .985; len = 1.0; wd = .08 + .05 * aS.z; heat = .95; alpha = uForm;
        }`, { decl: DECL, order: 10 });
      // spuma nera sul labbro: rompe il bordo
      kit.puffs(parts, g, u, 30, `
        float x = (aS.x - .5) * uW * .95, an = aS.y * 6.2832 - uTime * 4.0;
        p = vec3(x, 1.66 + sin(an) * .2 + (aS.z - .5) * .2, uZ + .25 + cos(an) * .2);
        size = .32 + aS.w * .34; alpha = uForm * .7; heat = aS.w < .45 ? .65 : .1;`, { decl: DECL, order: 8 });
      feed(parts, g, u);
      const ground = shadow(parts, g);
      return {
        setup(o) { u.uFrom.value.copy(o.from); u.uSpread.value.set(5, .8, .5); },
        step(t, o) {
          const tc = o.warn * .45, c = clamp(t / tc), k = clamp((t - tc) / (o.warn - tc)), z0 = o.from.z + 1;
          const z = t < tc ? z0 : t < o.warn ? lerp(z0, -.35, k ** 1.5) : -.35 + (t - o.warn) * 11, w = 7 * lerp(.3, 1, ss(c)), op = ss(c * 1.4) * (1 - ss((z - .3) / .9));
          u.uZ.value = z; u.uW.value = w; u.uForm.value = ss(c); u.uOp.value = op;
          u.uTo.value.set(0, 2.2, z); u.uFeed.value = ss(c * 2.5) * (1 - ss((t - tc) / .2));
          const rise = .35 + .65 * ss(c);
          front.position.set(0, 1.62, z); front.scale.set(w, rise, 1); show(front, op);
          crest.position.set(.2, 1.95, z - .7); crest.scale.set(w * .92, rise * 1.05, 1.15); show(crest, op * .8);
          ground(0, z - .4, w * 1.1, 2.8, .35 * op);
        },
      };
    },
    // FRATTURA: il pavimento si spacca dal mostro fino a te: braci dal fondo, schegge di pietra, fumo dalle fenditure, poi l'eruzione
    fracture(g, parts) {
      const u = kit.uniforms({ uX: num(), uFar: num(), uLen: num(1), uRev: num(), uFade: num(), uHot: num(), uE: num(), uBurst: num(), ...feedUniforms() });
      const DECL = 'uniform float uX, uFar, uLen, uRev, uFade, uHot, uE, uBurst;';
      const pit = shadow(parts, g);
      const stone = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: VERT, fragmentShader: FISSURE,
        uniforms: { map: { value: T.fissure }, emap: { value: T.glow }, uTime: u.uTime, uOp: { value: 0 }, uRep: { value: 1 }, uReveal: { value: 0 }, uHeat: { value: 0 }, uGap: { value: 0 } } });
      const lane = quad(parts, g, stone, 6); lane.rotation.x = -Math.PI / 2;
      // schegge: si staccano dove la crepa e' appena passata, restano sospese, e vicino a te saltano in aria
      const chipGeo = new THREE.InstancedBufferGeometry(); chipGeo.setAttribute('position', geo.chip.attributes.position);
      { const n = lowQuality ? 24 : 44, s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = kit.rnd(); chipGeo.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4)); chipGeo.instanceCount = n; }
      const chips = new THREE.Mesh(chipGeo, new THREE.ShaderMaterial({ uniforms: u, transparent: true,
        vertexShader: `attribute vec4 aS; uniform float uTime; ${DECL} varying vec3 vP; varying float vA;
          void main() {
            float f = aS.x, a = clamp((uRev - f) * 3.2, 0.0, 1.0), near = smoothstep(.72, 1.0, f);
            vec3 at = vec3(uX + (aS.z - .5) * (.45 + a * .9), .03 + a * (.12 + .5 * aS.y) * (1.0 + .25 * sin(uTime * 5.0 + aS.w * 9.0)) + uBurst * near * (.5 + 1.6 * aS.w), uFar + f * uLen + (aS.w - .5) * .3);
            float an = a * (3.0 + 6.0 * aS.y) + uTime * (aS.z - .5) * 4.0 + uBurst * 5.0 * aS.x, c = cos(an), s = sin(an);
            vec3 q = position * (.035 + .075 * aS.w * aS.w) * vec3(1.0, .6, 1.25) * step(.001, a);
            q.xy = mat2(c, s, -s, c) * q.xy; q.yz = mat2(c, -s, s, c) * q.yz;
            vec4 mv = modelViewMatrix * vec4(at + q, 1.0); vP = mv.xyz; vA = uFade * smoothstep(.2, .8, -mv.z); gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `varying vec3 vP; varying float vA;
          void main() {
            vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
            vec3 col = vec3(.006, .005, .006) + vec3(.11, .1, .11) * pow(max(n.y, 0.0), 2.0) * .5 + vec3(.55, .02, .006) * pow(max(-n.y, 0.0), 1.5);
            gl_FragColor = vec4(col, vA);
            #include <colorspace_fragment>
          }` }));
      kit.mount(parts, g, chips, 7);
      // fumo dalle fenditure, dietro il fronte della crepa
      kit.puffs(parts, g, u, 44, `
        float f = 1.0 - pow(aS.x, 1.7), age = fract(aS.y + uTime * .75);   // piu' fitto vicino a te
        p = vec3(uX + (aS.z - .5) * .5 * (1.0 + age * 2.5), .22 + age * (.6 + aS.w * 1.1), uFar + f * uLen);
        p += turb(p * 2.0, uTime * 1.5) * age * .7;
        size = .42 + age * .8; alpha = step(f, uRev) * smoothstep(0.0, .15, age) * (1.0 - age * age) * uFade * 1.5; heat = (1.0 - age) * (1.0 - age) * uHot * 1.8;`, { decl: DECL });
      // l'eruzione vicino a te: colonne di fumo e filamenti che salgono torcendosi
      kit.puffs(parts, g, u, 36, `
        float h = aS.y * aS.y * .4 + aS.y * .6, an = aS.w * 6.2832 + h * 5.0 - uTime * 6.0, r = .1 + h * .55 * aS.z;
        p = vec3(uX + cos(an) * r, .2 + h * 3.1 * uE, -2.3 - floor(aS.x * 4.0) * .8 + sin(an) * r);
        size = (.45 + h * .85) * (.4 + .6 * uE); alpha = uE * uFade * (1.0 - h * .45) * 1.3; heat = (1.0 - h) * 1.1;`, { decl: DECL });
      kit.ribbons(parts, g, u, 18, `
        vec3 flow(float s) {
          float an = aS.x * 6.2832 + s * (6.0 + aS.w * 4.0) - uTime * 5.0, r = .12 + s * (.25 + .5 * aS.z);
          return vec3(uX + cos(an) * r, s * (2.0 + aS.y * 1.9), -2.3 - floor(aS.w * 4.0) * .8 + sin(an) * r);
        }
        void setup(out float head, out float len, out float wd, out float heat, out float alpha) {
          head = clamp(uE * 1.15 - aS.y * .2 + uBurst * .2 * aS.z, 0.0, .995); len = .8; wd = .07 + .12 * aS.w; heat = .25 + .5 * aS.z; alpha = uFade * uE;
        }`, { decl: DECL });
      feed(parts, g, u, 9);
      return {
        setup(o) {
          const near = .6, len = Math.max(6, -o.from.z) + near, x = -o.safe * .2;
          u.uX.value = x; u.uFar.value = near - len; u.uLen.value = len; stone.uniforms.uRep.value = len / 2.6;
          u.uFrom.value.copy(o.from); u.uTo.value.set(x, .05, near - len + 1.5); u.uSpread.value.set(1.2, .1, 2.0);
        },
        step(t, o) {
          const len = u.uLen.value, x = u.uX.value, zc = u.uFar.value + len / 2;
          const k = clamp(t / (o.warn * .92)), fade = 1 - ss((t - o.warn - .25) / .45), pulse = .8 + .2 * Math.sin(t * (8 + 14 * k)), burst = ss((t - o.warn * .72) / (o.warn * .28));
          pit(x, zc, 3.4, len * 1.1, .65 * fade * ss(k * 1.4));
          set(lane, x, .03, zc, 2.6, len, broken.has(T.fissure) ? 0 : fade);
          const m = stone.uniforms; m.uReveal.value = k * 1.12; m.uHeat.value = (.18 + .4 * k + .9 * burst) * pulse; m.uGap.value = .065 * ss((t - o.warn + .14) / .2);
          u.uRev.value = k * 1.04; u.uFade.value = fade; u.uHot.value = (.25 + .35 * k + .5 * burst) * pulse; u.uE.value = ss((t - o.warn * .76) / .26); u.uBurst.value = ss((t - o.warn + .08) / .3); u.uOp.value = 1; chips.visible = fade > .003;
          u.uFeed.value = ss(t / .2) * (1 - ss((t - o.warn * .4) / .25));
        },
      };
    },
    // IL PUGNO DELL'ABISSO: il fumo si raccoglie in alto e prende forma (palmo, polso, dita), si tira indietro, ti piomba addosso
    hand(g, parts) {
      const rig = new THREE.Group(); g.add(rig);
      const skin = new THREE.MeshLambertMaterial({ color: 0x0b0607, transparent: true });   // Lambert: nessun riflesso, resta nera anche sotto i lampioni
      const smokeT = num(), form = num(), gone = num();
      skin.onBeforeCompile = (s) => {   // pugno di fumo nero e denso: bordo rosso cupo, contorni che ribollono e si sfaldano
        s.uniforms.uT = smokeT; s.uniforms.uForm = form; s.uniforms.uGone = gone;
        s.vertexShader = 'varying vec3 vBind; uniform float uT, uGone;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          vBind = position;
          transformed += normal * uGone * (.012 + .03 * sin(position.x * 90.0 + uT * 11.0) * sin(position.y * 70.0 - uT * 9.0));`);
        s.fragmentShader = `varying vec3 vBind; uniform float uT, uForm, uGone;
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
          // si forma dal palmo: poi il polso, per ultime le dita
          float far_ = vBind.y > .09 ? (vBind.y - .09) / .285 : (.09 - vBind.y) / .36;
          float born = smoothstep(-.1, .1, uForm * 1.35 - .08 - far_ - (boil - .5) * .7);
          float melt = vn(vBind * 19.0 + vec3(uT * 1.3, -uT * 2.6, 0.0)) * .7 + boil * .3;
          diffuseColor.a *= born * smoothstep(-.08, .08, melt - uGone * 1.15 + .12);
          totalEmissiveRadiance += (vec3(.27, .01, .005) * rim * (.35 + 1.1 * grain) + vec3(.3, .009, .004) * vein * smoothstep(.45, .75, grain)) * smoothstep(.55, 1.0, uForm) + vec3(.026, .019, .022) * pow(max(dot(nn, normalize(vec3(-.3, .8, .5))), 0.0), 2.0) * (.5 + grain)
            + vec3(.6, .04, .01) * born * (1.0 - smoothstep(.0, .2, abs(uForm * 1.35 - .08 - far_))) * step(uForm, .98);   // l'orlo che si addensa brucia`);
      };
      const u = kit.uniforms({ uHand: v3(), uBack: v3(), uForm: form, uGone: gone, uSlam: num(), uSolid: num(), uTrail: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) }, ...feedUniforms() });
      const DECL = 'uniform vec3 uHand, uBack, uTrail[8]; uniform float uForm, uGone, uSlam, uSolid;';
      // il fumo da cui nasce (una nube che si stringe) e che poi si disperde
      kit.puffs(parts, g, u, 34, `
        float an = aS.x * 6.2832 + uT * (2.0 + aS.z * 2.0) + (1.0 - uForm) * 4.0, el = (aS.y - .5) * 2.6;
        vec3 d = vec3(cos(an) * cos(el), sin(el), sin(an) * cos(el) * .7);
        float wrap = step(.62, aS.w);   // alcuni restano sempre addosso alla mano: nessun contorno netto
        float r = mix(mix(2.0, .75 + aS.w * .5, uForm), mix(1.6, .42, uForm), wrap) * mix(1.0, .55, uSolid);
        p = uHand + d * r + d * uGone * (1.2 + aS.z * 1.8) + vec3(0.0, uGone * aS.w * 1.1, 0.0);
        p += turb(p * 2.0, uTime * 2.0) * (.3 + uGone);
        size = .5 + aS.z * .5 + uGone * .7; alpha = mix((1.0 - uForm) * .85 + .12, .5, wrap) * (1.0 - uGone * .8) + uSolid * .35; heat = (1.0 - uForm) * .25 + .06;`, { decl: DECL, order: 9 });
      // la scia: segue davvero la traiettoria del colpo e la prosegue lungo il braccio (ne nasconde la fine)
      kit.puffs(parts, g, u, 36, `
        float age = aS.x * 6.999; int i = int(age);
        p = mix(uTrail[i], uTrail[i + 1], fract(age)) + uBack * (.55 + aS.x * 1.9) + (aS.yzw - .5) * (.3 + aS.x * 1.1);
        p += turb(p * 1.7, uTime * 1.8) * (.25 + aS.x * .6);
        size = .65 + aS.x * .75; alpha = smoothstep(0.0, .5, uForm) * (1.0 - aS.x * .8) * (1.0 - uGone * .7) * .75; heat = (1.0 - aS.x) * .08;`, { decl: DECL, order: 7 });
      // lo schianto a terra: un anello di fumo che corre rasoterra
      kit.puffs(parts, g, u, 20, `
        float an = aS.x * 6.2832, r = .2 + uSlam * (1.0 + aS.y * 1.6);
        p = vec3(uHand.x + cos(an) * r, .12 + uSlam * aS.z * .55, uHand.z + sin(an) * r * .7);
        size = .4 + uSlam * .9; alpha = smoothstep(0.0, .15, uSlam) * (1.0 - uSlam) * .9; heat = (1.0 - uSlam) * .3;`, { decl: DECL });
      // filamenti: si avvolgono al braccio; alla fine la mano si sfila in loro
      kit.ribbons(parts, g, u, 20, `
        vec3 flow(float s) {
          vec3 b = normalize(uBack), e1 = normalize(cross(b, vec3(0.0, 1.0, .01))), e2 = cross(b, e1);
          float k = 1.0 - s, an = aS.x * 6.2832 + s * 5.5 - uTime * 4.5, r = (.13 + .34 * k + .26 * aS.z * k) * (1.0 + uGone * 2.6);
          vec3 p = uHand + b * (k * (1.6 + aS.w * 1.6) - .25 * s) + (e1 * cos(an) + e2 * sin(an)) * r;
          p.y += uGone * (1.0 - k) * (.5 + aS.y * 1.6);
          return p + turb(p * 1.9, uTime * 2.3) * (.2 + uGone * .8);
        }
        void setup(out float head, out float len, out float wd, out float heat, out float alpha) {
          head = fract(aS.y + uT * (.9 + uGone * .6)) * .999; len = .45 + .4 * uGone; wd = .07 + .12 * aS.w; heat = .15 + .35 * aS.z;
          alpha = smoothstep(.0, .6, uForm) * (1.0 - smoothstep(.7, 1.0, uGone) * .8);
        }`, { decl: DECL });
      feed(parts, g, u);
      const ground = shadow(parts, g);
      const bones = [], S = 6.4; let model = null, core = null, sample = 0;
      const attach = () => {
        if (!handScene) return;
        model = handScene;
        model.traverse((n) => { if (n.name === 'mano-lontana' || n.name === 'mano-folla') n.visible = false; if (n.isMesh) { n.material = skin; n.frustumCulled = false; n.renderOrder = 8; } if (/^(thumb|index|middle|ring|pinky)\d$/.test(n.name)) { n.userData.q0 ||= n.quaternion.clone(); if (!bones.includes(n)) bones.push(n); } });
        rig.add(model);
        if (!model.userData.core) {   // il centro delle nocche: e' il punto che deve seguire la traiettoria del colpo
          for (const b of bones) b.quaternion.copy(b.userData.q0);
          rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); model.scale.setScalar(S); model.position.set(0, 0, 0); model.rotation.set(0, 0, 0);
          rig.updateWorldMatrix(true, true);
          const sum = new THREE.Vector3(), knuckles = bones.filter((b) => !b.name.startsWith('thumb'));
          for (const b of knuckles) sum.add(model.worldToLocal(b.getWorldPosition(new THREE.Vector3())));
          if (knuckles.length) sum.divideScalar(knuckles.length);
          model.userData.core = sum;
        }
        core = model.userData.core; model.scale.setScalar(S);
      };
      const q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), M = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), P = u.uHand.value, back = u.uBack.value, trail = u.uTrail.value;
      let drift = 0, s = 1;
      return {
        setup(o) {
          s = o.safe; drift = 0; sample = 0; attach();
          A.set(-s * 1.0, 2.0, -6.2); B.set(-s * .7, 2.75, -4.4); M.set(s * .15, 2.5, -3.2); C.set(s * .55, 1.42, -2.4); D.set(s * .62, .42, -2.25);
          for (const p of trail) p.copy(A);
          u.uSolid.value = handScene ? 0 : 1; u.uFrom.value.copy(o.from); u.uTo.value.copy(A); u.uSpread.value.set(1.2, 1.4, .8);
        },
        step(t, o) {
          if (!model) attach();
          const tr = o.warn * .42, hit = o.warn - .14;   // il colpo arriva un soffio prima: lo vedi passare mentre schivi
          let clench, pitch, shake = 0;
          if (t < tr) { const k = ss(t / tr); P.lerpVectors(A, B, k); clench = ss(t / (tr * .75)); pitch = lerp(-1.25, -1.75, k); shake = .045 * k * k; }   // si carica: indietro e in alto, tremando
          else if (t < hit) { const k = clamp((t - tr) / (hit - tr)) ** 1.25, v = 1 - k; P.set(0, 0, 0).addScaledVector(B, v * v).addScaledVector(M, 2 * v * k).addScaledVector(C, k * k); clench = 1; pitch = lerp(-1.75, -1.05, k); }   // il colpo: accelera fino in faccia
          else { const k = clamp((t - hit) / .22) ** 2; P.lerpVectors(C, D, k); clench = 1; pitch = lerp(-1.05, -.8, k); shake = .07 * k * (1 - ss((t - hit - .22) / .25)); }   // e si schianta a terra
          const lead = o.lead?.() ?? 0; if (Math.abs(lead) > Math.abs(drift)) drift = lead;   // il pugno ti segue un poco: ti passa accanto invece di uscire dall'inquadratura
          P.x += drift * .42 * ss((t - tr) / .3);
          P.x += Math.sin(t * 57) * shake; P.y += Math.cos(t * 49) * shake;
          if (t - sample >= .035) { sample = t; for (let i = trail.length - 1; i > 0; i--) trail[i].copy(trail[i - 1]); }
          trail[0].copy(P);
          form.value = ss(t / (tr * .95)); gone.value = clamp((t - o.warn - .05) / .4); u.uSlam.value = clamp((t - hit - .2) / .45);
          smokeT.value = t; rig.position.copy(P); rig.rotation.set(0, s * .28, -s * .45 * (1 - ss(t / o.warn) * .6));
          if (model) { model.rotation.set(pitch, 0, 0); model.position.copy(core).multiplyScalar(-S).applyEuler(model.rotation); }
          skin.opacity = ss(t / .2) * (1 - ss((t - o.warn - .2) / .3)); rig.visible = skin.opacity > .01;
          for (const b of bones) b.quaternion.copy(b.userData.q0).multiply(q.setFromAxisAngle(X, lerp(-.15, -1.5, clench) * (b.name.startsWith('thumb') ? .66 : 1)));
          back.set(-s * .25, .55, -1).normalize();
          u.uOp.value = 1 - ss((t - o.warn - .45) / .35);
          u.uTo.value.copy(P); u.uFeed.value = ss(t / .15) * (1 - ss((t - tr * .7) / .25));
          ground(P.x, P.z, 1.2 + 1.4 * clamp(1 - P.y / 3), 1.2 + 1.4 * clamp(1 - P.y / 3), .6 * form.value * (1 - gone.value));
        },
      };
    },
  };

  const pools = new Map(), all = [], live = new Set();
  let level = 1, frame = 1 / 60, calm = 0;
  function make(type) {
    const group = new THREE.Group(); group.name = `attacco-${type}`; group.visible = false; parent.add(group);
    const parts = [], fx = BUILD[type](group, parts), flares = [flare(parts, group, .45), flare(parts, group, .4), flare(parts, group, .4)];
    const inst = { type, group, parts, fx, flares }; all.push(inst); return inst;
  }
  const take = (type) => pools.get(type)?.pop() || make(type);
  const give = (inst) => { inst.group.visible = false; if (!pools.has(inst.type)) pools.set(inst.type, []); pools.get(inst.type).push(inst); };
  // telefoni lenti: meno sbuffi e filamenti (le forme restano)
  const thin = (inst) => { const k = (lowQuality ? .55 : 1) * level; for (const p of inst.parts) if (p.count) p.mesh.geometry.instanceCount = Math.max(6, Math.round(p.count * k)); };

  return {
    ready, textures: T,
    // o: { from: Vector3 (mostro), eyes: Vector3, hands, warn, safe, delay, lead }
    spawn(type, o) {
      const inst = take(type); thin(inst); inst.fx.setup(o);
      const a = { type, t: -(o.delay || 0), group: inst.group,
        update(dt) {
          a.t += dt; inst.group.visible = a.t >= 0; if (a.t < 0) return;
          const u = a.t;
          for (const p of inst.parts) { const m = p.mesh.material.uniforms; if (m?.uTime) m.uTime.value = u; if (m?.uT) m.uT.value = u; }
          inst.fx.step(u, o);
          inst.flares[0](u, o.warn, o.eyes);
          const h = o.hands?.(); inst.flares[1](u, o.warn, h?.[0]); inst.flares[2](u, o.warn, h?.[1]);
          if (a.t > o.warn + .8) a.remove();
        },
        remove() { if (live.delete(a)) give(inst); } };
      live.add(a); return a;
    },
    update(dt) { for (const a of [...live]) a.update(dt); },
    // durata reale dei fotogrammi: se il telefono arranca si dirada il fumo, se torna svelto lo si rimette
    tick(dt) {
      frame += (Math.min(.1, dt) - frame) * .05; calm = Math.max(0, calm - dt);
      if (calm) return;
      if (frame > 1 / 36 && level > .55) { level -= .15; calm = 2; } else if (frame < 1 / 52 && level < 1) { level += .15; calm = 4; }
    },
    get level() { return level; },
    clear() { for (const a of [...live]) a.remove(); },
    // prima della lotta: tutto costruito, immagini caricate sulla scheda video, programmi compilati
    async warm(renderer, camera, scene, types = Object.keys(BUILD)) {
      await ready; kit.atlas.bake(renderer);
      for (const t of [...Object.values(T), glowTex, pitTex]) if (!broken.has(t)) renderer.initTexture?.(t);
      const probe = types.map((type) => this.spawn(type, { from: new THREE.Vector3(0, 1, -10), eyes: null, warn: 1, safe: 1 }));
      for (const p of probe) p.update(.5);
      try { await (renderer.compileAsync ? renderer.compileAsync(scene, camera) : renderer.compile(scene, camera)); } finally { for (const p of probe) p.remove(); }
    },
    dispose() {
      this.clear();
      for (const i of all) { i.group.traverse((n) => { if (n.material && !Array.isArray(n.material)) n.material.dispose(); if (n.geometry?.isInstancedBufferGeometry) n.geometry.dispose(); }); parent.remove(i.group); }
      all.length = 0; pools.clear(); handScene?.traverse((n) => n.geometry?.dispose()); kit.dispose(); for (const g of Object.values(geo)) g.dispose(); glowTex.dispose(); pitTex.dispose(); for (const t of Object.values(T)) t.dispose();
    },
  };
}
