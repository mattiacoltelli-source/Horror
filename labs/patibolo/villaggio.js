// La piazza del patibolo, di notte sotto la pioggia. createVillaggio({ low }) ->
// { group, ready, update(dt, camera), solids, floor(x, z), skyTexture, setRain(bool) }. Il centro della piazza e' il patibolo; l'ingresso e' a sud (+z).
import * as THREE from 'three';
import { createKit, rng } from './kit.js';
import { buildRovine, crater, SOLIDS as SOLIDS_ROVINE } from './rovine.js';
import { createFuoco } from './fuoco.js';
import { createContorno } from './contorno.js';

const V3 = THREE.Vector3, { PI } = Math;

// disposizione: [x, z, giro, opzioni]. La facciata guarda verso +z prima del giro.
const HOUSES = [
  // lato nord
  [-12.4, -9.4, 0, { w: 5.8, floors: 2, roof: 'side', seed: 3 }],
  [-6.3, -8.3, 0, { w: 6.0, floors: 3, roof: 'gable', seed: 7, door: -.6, lamp: 1, sides: [1] }],
  [0, -11.2, 0, { w: 6.4, floors: 2, roof: 'side', seed: 11, door: .5, awning: true, lamp: 1, d: 5.5 }],
  [6.5, -8.7, 0, { w: 6.0, floors: 2, roof: 'gable', seed: 19, door: .4, lamp: -1, sides: [-1] }],
  [12.4, -9.6, 0, { w: 5.6, floors: 2, roof: 'side', seed: 23 }],
  // ovest ed est, ai due lati delle vie laterali
  [-10.6, -5.4, PI / 2, { w: 5.8, floors: 2, roof: 'gable', seed: 29, lamp: -1, sides: [-1] }],
  [-10.6, 6.0, PI / 2, { w: 6.0, floors: 2, roof: 'side', seed: 31, lamp: 1, sides: [1] }],
  [10.6, -5.4, -PI / 2, { w: 5.8, floors: 2, roof: 'side', seed: 37, lamp: 1, sides: [1] }],
  [10.6, 6.0, -PI / 2, { w: 6.0, floors: 2, roof: 'gable', seed: 41, lamp: -1, sides: [-1] }],
  // fondo delle vie laterali
  [-20.5, 0, PI / 2, { w: 8, floors: 2, roof: 'gable', seed: 43, walk: 0, chimney: false }],
  // angoli a sud
  [-10.4, 9.6, PI, { w: 5.2, floors: 2, roof: 'side', seed: 53, walk: 1 }],
  [10.4, 9.6, PI, { w: 5.2, floors: 2, roof: 'side', seed: 59, walk: 1 }],
  // la via d'ingresso
  [-3.3, 13.0, PI / 2, { w: 7, floors: 2, roof: 'side', seed: 61, sides: [1], walk: .9, jetty: .3, d: 4.6 }],
  [3.3, 13.0, -PI / 2, { w: 7, floors: 2, roof: 'gable', seed: 67, sides: [-1], walk: .9, jetty: .3, d: 4.6, lamp: 1 }],
  [-3.3, 20.1, PI / 2, { w: 7, floors: 2, roof: 'gable', seed: 71, walk: .9, lamp: -1, d: 4.6 }],
  [3.3, 20.1, -PI / 2, { w: 7, floors: 2, roof: 'side', seed: 73, walk: .9, d: 4.6 }],
  [0, 26.5, PI, { w: 8, floors: 2, roof: 'gable', seed: 79, walk: 0 }],
];
// dove non si passa: [x0, x1, z0, z1]
const SOLIDS = [[-30, -3.3, 9.6, 30], [3.3, 21, 9.6, 40], [-30, -10.6, -30, -2.6], [-30, -10.6, 2.6, 30], [10.6, 21, -40, -2.6], [10.6, 21, 2.6, 40],
  [-30, -3.2, -30, -8.0], [3.3, 21, -40, -8.4], [-30, 21, -40, -10.9], [-30, -20, -30, 30], [-30, 21, 23.5, 40],
  [-3.2, 3.2, -2.35, 2.35], [1.05, 2.65, 2.35, 4.4], ...SOLIDS_ROVINE];

// riflessi sul bagnato: il cielo stesso, con due bagliori caldi all'altezza delle lanterne
export function skyEnvironment(renderer, town) {
  const env = new THREE.Scene(); env.background = new THREE.Color(0x2b3640);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), new THREE.MeshBasicMaterial({ map: town.skyTexture, side: THREE.BackSide })); dome.position.y = 6; env.add(dome);
  for (const [x, z] of [[-14, -6], [13, -9], [3, 15]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(1.3, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.6, 1) })); m.position.set(x, 3, z); env.add(m); }
  const pmrem = new THREE.PMREMGenerator(renderer), map = pmrem.fromScene(env, .02).texture; pmrem.dispose(); return map;
}

// night: notte quasi nera, nebbia fitta che si confonde col cielo, un po' di pioggia anche nel quartiere. far: i fondali lontani.
export function createVillaggio({ low = false, base, night = false, far = true, colosso = false, inferno = false } = {}) {
  const kit = createKit(base ? { base } : {}), group = new THREE.Group(); group.name = 'villaggio';
  const B = kit.builder();

  for (const [x, z, turn, o] of HOUSES) B.at(x, 0, z, turn, () => B.house({ ...o }));
  B.gallows();
  // lampioni
  B.lampPost(-2.75, 9.3, 0); B.lampPost(8.6, 2.9, PI); B.lampPost(-8.7, -2.9, 0); B.lampPost(2.75, 17.2, PI);
  // oggetti
  B.barrel(-4.4, .15, -7.5); B.barrel(-3.75, .15, -7.7, .9); B.barrel(8.6, 0, -7.4); B.barrel(9.1, 0, -6.7, .85); B.barrel(2.75, .15, 10.7); B.barrel(-9.5, .15, 3.6, 1, true);
  B.crate(-3.55, 0, 1.4, .72, .25); B.crate(-3.7, 0, .55, .62, -.1); B.crate(-3.6, .72, 1.3, .5, .5); B.crate(8.9, .15, -3.4, .85, .2); B.crate(-9.4, .15, -7, .8, .4); B.crate(-2.45, .15, 11.6, .6, .2);
  B.sack(3.55, 0, 1.6); B.sack(3.75, 0, .95, .85); B.sack(2.5, .15, 10.1, 1.1); B.sack(-9.55, .15, 4.6);
  B.coil(-2.0, 1.2, 1.2); B.coil(3.6, 0, -1.4);
  B.cart(-7.4, 3.9, .7); B.cart(7.6, -4.6, -2.4);
  // secchio sotto la scala
  { const g = new THREE.CylinderGeometry(.22, .17, .36, 12, 1, true); B.shape('trave', g, .35, .18, 2.75); }
  // il bastone da cui sporge l'insegna del corvo
  B.box('trave', .16, .16, .9, 3.05, 4.55, 11.2, { ry: PI / 2 });
  // i bandi affissi ai muri: [x, y, z, giro]
  for (const [x, y, z, turn] of [[3.33, 1.55, 14.25, -PI / 2], [-3.33, 1.6, 11.75, PI / 2], [-3.33, 1.5, 15.9, PI / 2], [1.9, 1.6, -11.12, 0], [-10.53, 1.5, 4.5, PI / 2]]) B.at(x, y, z, turn, () => B.card('bando', .56, .76, 0, 0, 0));
  // il castello lontano
  B.at(6, 0, -40, 0, () => {
    const tower = (x, z, w, h) => { B.box('pietra', w, h, w, x, h / 2, z); const roof = new THREE.ConeGeometry(w * .82, w * 1.3, 4); roof.rotateY(PI / 4); B.shape('ardesia', roof, x, h + w * .65, z); for (const s of [-1, 1]) for (const t of [-1, 1]) B.box('pietra', .7, 2.2, .7, x + s * w / 2, h + .6, z + t * w / 2); B.card('finestra', 1.1, 1.8, x - w * .15, h * .82, z + w / 2 + .03);
      for (const s of [-1, 1]) { const spire = new THREE.ConeGeometry(.55, 2.6, 6); B.shape('ardesia', spire, x + s * w / 2, h + 2.9, z + w / 2); B.box('pietra', w + .5, .5, w + .5, x, h - 3.5 - (s + 1) * 2.6, z); B.card('buia', .9, 1.5, x + s * w * .2, h * .55, z + w / 2 + .03); } };
    tower(0, 0, 6, 25); tower(8, -2, 4.4, 18); tower(-9, -4, 3.8, 15); B.box('pietra', 26, 11, 3, 0, 5.5, -1.5); for (let x = -12; x <= 12; x += 2.4) B.box('pietra', 1.2, 1, 3, x, 11.5, -1.5);
  });
  const town = B.finish(); group.add(town);
  // il quartiere bruciato ha le sue geometrie, cosi' quando non si guarda non si disegna
  const R = kit.builder(); const H = colosso ? kit.builder() : null; buildRovine(R, { far, closed: night, apart: H }); group.add(R.finish());
  // la casa che il colosso distrugge: intera, e il cratere di macerie che ne resta (nessun muro in piedi)
  let casa = null;
  if (H) { const W = kit.builder(); crater(W, 52.6, -1.3); casa = { intact: H.finish(), fallen: W.finish() }; casa.fallen.visible = false; group.add(casa.intact, casa.fallen); (R.fires ??= []).push(...(H.fires ?? [])); R.lights.push(...H.lights); }
  const fires = R.fires, lanterns = [...B.lights, ...R.lights];
  const fuoco = createFuoco(fires, { low, kit, hell: inferno && { keep: (f) => !(colosso && f.p.x > 49 && f.p.x < 55 && f.p.y > 5) } }); group.add(fuoco.group);

  const sign = kit.sign(1.35); sign.position.set(3.32, 4.45, 11.2); sign.rotation.y = PI; group.add(sign);
  const banners = [[-4.4, 6.9, -7.2, 3.1], [-2.45, 5.55, -10.45, 2.6], [4.3, 5.6, -7.98, 2.8]].map(([x, y, z, h]) => { const m = kit.banner(h); m.position.set(x, y, z); group.add(m); return m; });
  const nooses = [-.75, .65].map((x, i) => { const n = kit.noose(i ? 1.35 : 1.5); n.position.set(x, 4.66, -.55); group.add(n); return n; });
  for (const q of R.nooses || []) { const n = kit.noose(q.len, true); n.position.copy(q.p); n.rotation.y = q.turn; group.add(n); nooses.push(n); }   // quello del patibolo bruciato

  // ---------------------------------------------------------------- terreno bagnato
  const canvas = (size, paint) => { const c = document.createElement('canvas'); c.width = c.height = size; paint(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); return t; };
  const r = rng(5);
  const blotches = canvas(512, (g, s) => {
    g.fillStyle = 'rgb(0,215,0)'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 150; i++) { const x = r() * s, y = r() * s, rad = 6 + r() * 30, gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(0,110,0,.95)'); gr.addColorStop(.65, 'rgba(0,135,0,.7)'); gr.addColorStop(1, 'rgba(0,150,0,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, rad, rad * (.4 + r() * .6), r() * 3, 0, 7); g.fill(); }
  });
  const flat = (w, d, tile) => { const g = new THREE.PlaneGeometry(w, d), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * d / tile); g.rotateX(-PI / 2); return g; };
  const paving = kit.materials.ciottoli; blotches.wrapS = blotches.wrapT = THREE.RepeatWrapping; blotches.repeat.set(2.3 / 24, 2.3 / 24); paving.roughnessMap = blotches; paving.roughness = .9;
  const ground = new THREE.Mesh(flat(130, 90, 2.3), paving); ground.position.x = 15; ground.receiveShadow = true; group.add(ground);
  // macerie lungo i muri del quartiere; al centro resta il selciato bagnato
  const where = { x0: 18, z0: -13, w: 44, d: 26 };
  const heap = document.createElement('canvas'); heap.width = 1024; heap.height = 608;
  { const g = heap.getContext('2d'), k = heap.width / where.w, px = (x) => (x - where.x0) * k, pz = (z) => (z - where.z0) * k;
    const blob = (x, z, rad, a = .95) => { const gr = g.createRadialGradient(px(x), pz(z), 0, px(x), pz(z), rad * k); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(.6, `rgba(255,255,255,${a * .8})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(px(x), pz(z), rad * k, 0, 7); g.fill(); };
    g.fillStyle = '#000'; g.fillRect(0, 0, heap.width, heap.height);
    for (let x = 19; x < 34; x += .7) for (const s of [-1, 1]) blob(x + r() * .5, s * (2.9 + r() * .5), .7 + r() * .9);
    for (let x = 34; x < 50; x += .8) for (const s of [-1, 1]) blob(x + r() * .5, s * (8.4 + r()), 1 + r() * 1.6);
    for (let z = -9; z < 9; z += .8) blob(49.2 + r(), z, .8 + r() * 1.1);
    for (const [x, z, s] of [[43.4, -1.3, 2.9], [42.6, 1.2, 2], [44.4, -3.2, 2]]) blob(x, z, s);   // cenere sotto il patibolo
    for (let i = 0; i < 90; i++) blob(21 + r() * 28, (r() - .5) * (r() < .5 ? 5 : 17), .25 + r() * .8, .5 + r() * .45);
    for (let i = 0; i < 60; i++) blob(52 + r() * 8.5, -9 + r() * 20, .8 + r() * 1.5);
  }
  const heapAlpha = new THREE.CanvasTexture(heap); heapAlpha.channel = 1;
  const scree = new THREE.PlaneGeometry(where.w, where.d), su = scree.attributes.uv; scree.setAttribute('uv1', su.clone());
  for (let i = 0; i < su.count; i++) su.setXY(i, su.getX(i) * where.w / 3.2, su.getY(i) * where.d / 3.2);
  scree.rotateX(-PI / 2);
  const screeMat = kit.materials.maceria.clone(); screeMat.setValues({ alphaMap: heapAlpha, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, color: 0xc4bcb4, roughness: .72 });
  const ash = new THREE.Mesh(scree, screeMat); ash.position.set(where.x0 + where.w / 2, .006, where.z0 + where.d / 2); ash.receiveShadow = true; group.add(ash);

  // fango nei solchi dei carri, con i bordi sfumati
  const soft = canvas(128, (g, s) => { g.fillStyle = '#000'; g.fillRect(0, 0, s, s); g.filter = 'blur(12px)'; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(s / 2, s / 2, s * .3, s * .38, 0, 0, 7); g.fill(); });
  const mudMap = kit.tex('fango'), mudN = kit.tex('fango_n', false);
  const mud = new THREE.MeshStandardMaterial({ map: mudMap, normalMap: mudN, alphaMap: soft, transparent: true, depthWrite: false, roughness: .45, color: 0x8b8580, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const [x, z, w, d, turn] of [[-6.4, 3.4, 3.4, 8, .75], [6.2, -3.6, 3.6, 9, 1.15], [-1, -6.2, 3, 7, 1.5], [.6, 14, 2.2, 9, 0], [6, 4.4, 3, 6, -.6]]) {
    const g = new THREE.PlaneGeometry(w, d), a = g.attributes.uv, uv1 = a.clone(); for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * w / 3, a.getY(i) * d / 3); g.setAttribute('uv1', uv1); g.rotateX(-PI / 2); g.rotateY(turn);
    const m = new THREE.Mesh(g, mud); m.position.set(x, .008, z); m.receiveShadow = true; group.add(m);
  }
  soft.channel = 1;

  // ---------------------------------------------------------------- luci
  const hemi = new THREE.HemisphereLight(0x9db5cc, 0x3a322a, 1.75); group.add(hemi);
  const moon = new THREE.DirectionalLight(0xb4c8e8, 1.8); moon.position.set(-12, 30, 16); moon.castShadow = true;
  moon.shadow.mapSize.setScalar(low ? 1024 : 2048); Object.assign(moon.shadow.camera, { left: -24, right: 24, top: 26, bottom: -22, near: 8, far: 70 }); moon.shadow.bias = -.0004; moon.shadow.normalBias = .03; group.add(moon, moon.target);
  // una luce fredda da dietro stacca il patibolo dalle case, una tenue dall'ingresso apre il primo piano
  const back = new THREE.DirectionalLight(0x8fa8cc, .5); back.position.set(6, 9, -22); group.add(back);
  const fill = new THREE.DirectionalLight(0x6f7f96, .55); fill.position.set(4, 6, 24); group.add(fill);
  const halo = canvas(64, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); });
  const flames = [], glowMat = new THREE.SpriteMaterial({ map: halo, color: 0xff9a3c, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .6, fog: false });
  const poolMat = new THREE.MeshBasicMaterial({ map: halo, color: 0xff8a30, transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
  for (const p of lanterns) {
    const s = new THREE.Sprite(glowMat); s.position.copy(p); s.scale.setScalar(1.5); group.add(s);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), poolMat); pool.rotation.x = -PI / 2; pool.position.set(p.x, .165, p.z); group.add(pool);
    flames.push({ sprite: s, seed: r() * 9 });
  }
  let blazing = true;
  // riflesso delle fiamme a terra
  const firePool = poolMat.clone(); firePool.color.set(0xff5410); firePool.opacity = .3;
  for (const f of fires) if (!f.smoke && f.p.y < 1.5 && f.p.x < 55) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2 + f.w * 2, 2 + f.w * 2), firePool); m.rotation.x = -PI / 2; m.position.set(f.p.x, .02, f.p.z); group.add(m); }

  // poche luci vere (sempre lo stesso numero) spostate dove serve: lanterne e fuochi piu' vicini a quello che si guarda
  const spots = lanterns.map((p) => ({ p, color: 0xffa04a, power: 16, reach: 13 }));
  for (const f of fires) {
    if (f.h < 1 || f.smoke) continue;
    const p = new V3(f.p.x, f.p.y + Math.max(1, f.h * .55), f.p.z), power = Math.min(42, 7 + f.w * f.h * 6), near = spots.find((q) => q.fire && Math.hypot(q.p.x - p.x, q.p.z - p.z) < 3);
    if (!near) spots.push({ p, color: 0xff6418, power, reach: 12 + f.h * 2, fire: true }); else if (power > near.power) Object.assign(near, { p, power });
  }
  const mid = new V3(0, 2.5, 4), real = Array.from({ length: low ? 4 : 8 }, () => { const l = new THREE.PointLight(0xffa04a, 0, 13, 1.7); group.add(l); return { l, spot: null, k: 0 }; });
  const relight = (dt, focus) => {
    const at = focus.x < 17 ? mid : focus, want = [...spots].sort((a, b) => a.p.distanceToSquared(at) - b.p.distanceToSquared(at)).slice(0, real.length);
    const free = want.filter((q) => !real.some((s) => s.spot === q));
    for (const s of real) if (!want.includes(s.spot)) { const fresh = s.spot === null; s.spot = free.shift(); s.k = fresh ? 1 : 0; s.l.position.copy(s.spot.p); s.l.color.set(s.spot.color); s.l.distance = s.spot.reach; }
    for (const s of real) s.k = Math.min(1, s.k + dt * 2.5);
  };

  // ---------------------------------------------------------------- nebbia bassa
  const mist = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uC: { value: new THREE.Vector2() }, uA: { value: night ? .5 : 1 }, uColor: { value: new THREE.Color(0x8e9ca6) } },
    vertexShader: 'varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }',
    fragmentShader: `uniform float uTime; uniform vec2 uC; uniform float uA; uniform vec3 uColor; varying vec3 vW;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){ vec2 p=vW.xz*.28+vec2(uTime*.07,uTime*.025)+vW.y*3.1; float v=n(p)*.65+n(p*2.7-uTime*.05)*.35; float a=smoothstep(.38,.86,v)*(.46-vW.y*.24);
        float d=distance(vW,cameraPosition); a*=smoothstep(3.,13.,d)*(1.-smoothstep(30.,46.,length(vW.xz-uC))); gl_FragColor=vec4(uColor,a*uA);
        #include <colorspace_fragment>
      }` });
  for (const y of low ? [.3, .75] : [.22, .5, .82, 1.15]) { const m = new THREE.Mesh(flat(60, 60, 1), mist); m.position.set(night ? 40 : 0, y, 0); if (night) mist.uniforms.uC.value.set(40, 0); m.renderOrder = 3; group.add(m); }

  // ---------------------------------------------------------------- banchi di foschia
  // volute che guardano la camera e si spengono verso terra, cosi' non tagliano il selciato
  const bank = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uA: { value: night ? .5 : 1 }, uColor: { value: new THREE.Color(0x7f8f9b) } },
    vertexShader: `attribute vec4 aPuff; uniform float uTime; varying vec2 vUv; varying vec3 vW; varying float vSeed;
      void main(){ vUv=uv; vSeed=aPuff.w; vec3 c=aPuff.xyz; c.x+=sin(uTime*.11+aPuff.w*6.3)*1.3; c.z+=cos(uTime*.083+aPuff.w*9.1)*1.1;
        vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); float s=3.6+fract(aPuff.w*7.7)*3.2;
        vW=c+right*position.x*s+vec3(0.,position.y*s*.46,0.); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: `uniform float uTime; uniform float uA; uniform vec3 uColor; varying vec2 vUv; varying vec3 vW; varying float vSeed;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){ vec2 q=(vUv-.5)*2.; float shape=max(0.,1.-dot(q,q)); vec2 p=vUv*vec2(3.2,2.2)+vec2(uTime*.05+vSeed*40.,-uTime*.02); float v=n(p)*.6+n(p*2.3+uTime*.04)*.4;
        float a=shape*shape*smoothstep(.2,.85,v)*.4; a*=smoothstep(.02,.75,vW.y)*smoothstep(2.5,9.,distance(vW,cameraPosition)); gl_FragColor=vec4(uColor,a*uA);
        #include <colorspace_fragment>
      }` });
  {
    const puffsAt = [];
    for (let i = 0; i < (low ? 30 : 46); i++) { const a = r() * PI * 2, d = 3.6 + Math.sqrt(r()) * 8.5; puffsAt.push(Math.cos(a) * d, .55 + r() * .75, Math.sin(a) * d * .9 - .8, r()); }
    for (let i = 0; i < 10; i++) puffsAt.push((r() - .5) * 4.4, .5 + r() * .5, 6 + i * 1.6, r());
    for (let i = 0; i < (low ? 8 : 14); i++) { const x = 21 + i * (28 / (low ? 8 : 14)); puffsAt.push(x + r() * 2, .5 + r() * .7, (r() - .5) * (x < 34 ? 5 : 15), r()); }
    if (night) for (let i = 0; i < (low ? 22 : 44); i++) { const x = 25 + r() * 34; puffsAt.push(x, .6 + r() * r() * 2.2, (r() - .5) * (x < 34 ? 6 : 15), r()); }   // nel quartiere la foschia e' piu' fitta
    const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
    g.setAttribute('aPuff', new THREE.InstancedBufferAttribute(new Float32Array(puffsAt), 4)); g.instanceCount = puffsAt.length / 4;
    const banks = new THREE.Mesh(g, bank); banks.frustumCulled = false; banks.renderOrder = 3; group.add(banks);
  }
  // l'alone delle lanterne nell'aria umida
  const airMat = new THREE.SpriteMaterial({ map: halo, color: 0xffa858, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .13, fog: false });
  for (const p of lanterns) { const s = new THREE.Sprite(airMat); s.position.copy(p); s.scale.setScalar(4.6); group.add(s); }

  // ---------------------------------------------------------------- fumo dai camini
  const smokeMat = new THREE.SpriteMaterial({ map: halo, color: 0x6d7880, transparent: true, depthWrite: false, opacity: .2 });
  const puffs = [];
  for (const p of (B.smoke || []).filter((q) => q.z < 9).slice(0, low ? 4 : 7)) for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(smokeMat); group.add(s); puffs.push({ s, p, k: i / 6 + r() * .1 }); }

  // ---------------------------------------------------------------- pioggia attorno a chi guarda
  const N = low ? 700 : 1500, pos = new Float32Array(N * 6), end = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { const x = (r() - .5) * 26, y = r() * 12, z = (r() - .5) * 26; pos.set([x, y, z, x, y, z], i * 6); end[i * 2 + 1] = 1; }
  const rainG = new THREE.BufferGeometry(); rainG.setAttribute('position', new THREE.BufferAttribute(pos, 3)); rainG.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  const rainMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uCenter: { value: new V3() }, uK: { value: 1 } },
    vertexShader: `attribute float aEnd; uniform float uTime; uniform vec3 uCenter; varying float vA;
      void main(){ vec3 p=position; vec2 c=uCenter.xz; p.xz=mod(p.xz-c+13.,26.)-13.+c; p.y=mod(p.y-uTime*11.,12.); p.y+=aEnd*.34; p.x+=aEnd*.035; vec4 mv=viewMatrix*vec4(p,1.); vA=(.1+.16*aEnd)*smoothstep(.8,3.,-mv.z); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: 'uniform float uK; varying float vA; void main(){ gl_FragColor=vec4(.68,.76,.86,vA*uK); }' });
  const rain = new THREE.LineSegments(rainG, rainMat); rain.frustumCulled = false; rain.renderOrder = 4; group.add(rain);

  // ---------------------------------------------------------------- cielo (il panorama ripetuto a specchio) e lampi
  const skyTexture = kit.tex('cielo', true, false); skyTexture.wrapS = THREE.MirroredRepeatWrapping;
  // di notte, nel gioco: il villaggio continua tutto intorno al quartiere
  const contorno = night ? createContorno(kit, skyTexture) : null; if (contorno) group.add(contorno.group);
  const fog = new THREE.FogExp2(0x46545f, .033);
  const sky = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uMap: { value: skyTexture }, uFlash: { value: 0 }, uFire: { value: 0 }, uTime: { value: 0 }, uHaze: { value: fog.color }, uNight: { value: night ? 1 : 0 }, uVeil: { value: new V3() } },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position=p.xyww; }',
    fragmentShader: `uniform sampler2D uMap; uniform float uFlash; uniform float uFire; uniform float uTime; uniform vec3 uHaze; uniform float uNight; uniform vec3 uVeil; varying vec3 vD;
      void main(){ vec3 d=normalize(vD); float az=atan(d.x,-d.z), el=asin(clamp(d.y,-1.,1.));
        float v=(el+.035)/.89; vec3 c=texture2D(uMap,vec2(az*.63662+.5,clamp(v,.002,.996))).rgb;
        vec3 top=texture2D(uMap,vec2(az*.16+.5,.985)).rgb*.0+vec3(.022,.030,.038); c=mix(c,top,smoothstep(.72,1.02,v));
        c*=mix(vec3(1.),vec3(.7,.69,.7),uFire);
        float east=smoothstep(-.1-uFire,1.,normalize(d.xz+vec2(1e-5)).x), glow=east*(1.-smoothstep(.02,.62,el))*(.9+.1*sin(uTime*2.3+az*7.)+.05*sin(uTime*5.1+az*19.));
        c+=vec3(.52,.13,.022)*glow*(.6-.3*uFire)*(.45+1.3*dot(c,vec3(.3,.5,.2))*3.);
        c=mix(uHaze+vec3(.2,.05,.008)*glow*(1.-.6*uFire),c,smoothstep(-.06,.2,el)); c*=1.+uFlash*(1.6*smoothstep(.02,.35,el)); gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // di notte: all'orizzonte esattamente il colore della nebbia (quello che e' lontano sparisce), in alto nuvole appena visibili
        gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(uVeil,gl_FragColor.rgb*.34,smoothstep(.1,.8,el)),uNight);
        gl_FragColor.rgb+=vec3(.24,.072,.012)*uNight*pow(max(dot(normalize(d.xz+vec2(1e-5)),vec2(.93,-.37)),0.),5.)*(1.-smoothstep(.04,.55,el))*(.92+.08*sin(uTime*1.7+az*9.));
      }` });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 20), sky); dome.frustumCulled = false; dome.renderOrder = -1; group.add(dome);
  const flashLight = new THREE.DirectionalLight(0xdfe8ff, 0); flashLight.position.set(8, 20, -14); group.add(flashLight);

  // l'aria cambia passando nel quartiere: da pioggia azzurra a fumo rossastro
  const tint = (a, b) => { const x = new THREE.Color(a), y = new THREE.Color(b); return (target, k) => target.copy(x).lerp(y, k); };
  const air = [tint(0x46545f, 0x343638), tint(0x9db5cc, 0x9aa2ac), tint(0x3a322a, 0x3c2a20), tint(0xb4c8e8, 0xaab6cc), tint(0x8e9ca6, 0x6e6b68), tint(0x7f8f9b, 0x66625f), tint(0x6f7f96, 0xbdb2ae)];
  const focus = new V3(), dir = new V3(); let shade = 0;

  let t = 0, nextFlash = 7, flash = 0, flashT = 9;
  if (night) {
    rainG.setDrawRange(0, Math.round(N * .1) * 2);   // due gocce
    back.intensity = .12; fuoco.setSmoke(false);   // al buio le colonne di fumo diventano palle marroni
    // gli aloni non bucano la nebbia: una luce lontana si spegne nel buio
    for (const m of [glowMat, airMat]) m.fog = true;
  }
  const veil = new THREE.Color(), ember = new THREE.Color(0x2c0b04), emberMist = new THREE.Color(0x3c1409);
  const darken = () => {
    fog.color.set(0x1a2227); fog.getRGB?.(veil); veil.copy(fog.color).convertLinearToSRGB(); sky.uniforms.uVeil.value.set(veil.r, veil.g, veil.b);
    api.fog.density0 = .058; hemi.intensity = .95; hemi.color.set(0x7688a4); hemi.groundColor.set(0x191412); moon.intensity = .38; moon.color.set(0x8fa6cc); fill.intensity = .1;
    mist.uniforms.uColor.value.set(0x35424a); bank.uniforms.uColor.value.set(0x2b363e); rainMat.uniforms.uK.value = .5; smokeMat.opacity = .08;
    for (const s of real) { s.l.intensity *= inferno && s.spot.fire ? .8 : .55; if (inferno && s.spot.fire) s.l.color.set(0xff3a0c); }
    flashLight.intensity *= .45;
    if (api.glow > 0) {   // il colosso brucia in fondo alla piazzetta: la foschia si accende e la sua luce corre radente sulle case
      const k = Math.min(1, api.glow); fog.color.lerp(ember, k * .62); veil.copy(fog.color).convertLinearToSRGB(); sky.uniforms.uVeil.value.set(veil.r, veil.g, veil.b);
      mist.uniforms.uColor.value.lerp(emberMist, k * .7); bank.uniforms.uColor.value.lerp(emberMist, k * .6); fill.position.set(.86, .42, -.05); fill.color.set(0xff3a10); fill.intensity = .1 + 1.9 * api.glow;
    }
  };
  const api = {
    group, kit, ready: kit.ready, solids: SOLIDS, skyTexture, fog, shadowDirty: false, fires, casa, glow: 0,
    // una delle luci vere, in prestito: il loro numero non cambia mai (gli shader neppure)
    borrow() { return real.length > 2 ? real.pop().l : null; }, giveBack(l) { real.push({ l, spot: null, k: 0 }); },
    floor: (x, z) => (Math.abs(x) < 3.1 && Math.abs(z) < 2.3 ? 1.2 : 0),
    setRain(v) { rain.visible = v; },
    setFlames(v) { blazing = v; kit.setFlames(v); fuoco.setFlames(v); firePool.opacity = v ? .3 : .16; },
    update(dt, camera) {
      t += dt; kit.tick(t); contorno?.tick(t); mist.uniforms.uTime.value = t; bank.uniforms.uTime.value = t; rainMat.uniforms.uTime.value = t; rainMat.uniforms.uCenter.value.copy(camera.position);
      nooses.forEach((n, i) => { n.rotation.z = Math.sin(t * .9 + i * 2.2) * .035; n.rotation.x = Math.sin(t * .63 + i) * .025; });
      banners.forEach((m, i) => { m.rotation.x = -.03 - Math.max(0, Math.sin(t * .8 + i * 1.9)) * .05; });
      for (const f of flames) f.sprite.scale.setScalar(1.45 + Math.sin(t * 9 + f.seed) * .07 + Math.sin(t * 23 + f.seed * 3) * .05);
      camera.getWorldDirection(dir);
      if (camera.position.y > 5) focus.copy(camera.position).addScaledVector(dir, camera.position.y / Math.max(.2, -dir.y)); else focus.copy(camera.position).addScaledVector(dir, 7);
      relight(dt, focus);
      real.forEach((s, i) => { const flick = s.spot.fire ? .82 + Math.sin(t * 11 + i * 2) * .12 + Math.sin(t * 23 + i) * .08 : 1 + Math.sin(t * 8 + i * 2) * .056 + Math.sin(t * 19 + i) * .037; s.l.intensity = s.spot.power * s.k * flick * (s.spot.fire && !blazing ? .45 : 1); });
      // quanto si e' dentro il quartiere bruciato
      const f = THREE.MathUtils.smoothstep(camera.position.y > 5 ? focus.x : camera.position.x, 16, 27);
      air[0](fog.color, f); this.fog.density0 = .033 - .011 * f; hemi.intensity = 1.75 + 1.05 * f; air[1](hemi.color, f); air[2](hemi.groundColor, f); air[3](moon.color, f); moon.intensity = 1.8 - .6 * f;
      // la luce tenue dall'ingresso, nel quartiere, diventa il riverbero caldo dei roghi
      fill.position.set(4 - 26 * f, 6 + 4 * f, 24 - 18 * f); air[6](fill.color, f); fill.intensity = .55 + 1.25 * f;
      air[4](mist.uniforms.uColor.value, f); air[5](bank.uniforms.uColor.value, f); rainMat.uniforms.uK.value = 1 - f;
      sky.uniforms.uFire.value = f; sky.uniforms.uTime.value = t;
      // le ombre della luna seguono la zona in cui si e'
      const want = (camera.position.y > 5 ? focus.x : camera.position.x) > 22 ? 37 : 0;
      if (want !== shade) { shade = want; moon.position.x = -12 + want; moon.target.position.x = want; this.shadowDirty = true; }
      fuoco.update(t, camera);
      for (const q of puffs) { const k = (q.k + t * .06) % 1; q.s.position.set(q.p.x + k * 2.2 + Math.sin(k * 7) * .2, q.p.y + k * 3.4, q.p.z); q.s.scale.setScalar(.6 + k * 2.4); }
      smokeMat.opacity = .17;
      nextFlash -= dt; if (nextFlash < 0) { nextFlash = 9 + Math.random() * 14; flashT = 0; }
      flashT += dt; flash = flashT < .45 ? Math.max(0, Math.sin(flashT * 34)) * (1 - flashT / .45) : 0;
      sky.uniforms.uFlash.value = flash; flashLight.intensity = flash * 2.4;
      if (night) darken();
      if (fuoco.inferno) { fuoco.inferno.U.uFog.value.copy(fog.color); fuoco.inferno.U.uDens.value = this.fog.density0 * .55; }
    },
  };
  return api;
}
