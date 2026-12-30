// Il resto del villaggio intorno al quartiere: si cammina sempre nella stessa zona, ma si vede che continua.
// createContorno(kit) -> { group, tick(t) }. Tre fasce, sempre piu' semplici:
//   vicino   due vie che partono dal sagrato e piegano, chiuse da travi e carri crollati
//   medio    file di case fatte di pochi blocchi, nella foschia, con qualche rara finestra di brace
//   lontano  tetti, campanili e colonne di fumo contro il cielo (disegnati in fondo: la telecamera non arriva fin li')
import * as THREE from 'three';
import { rng } from './kit.js';
import { scorched, beamPile, rubble, burntCart } from './rovine.js';

const { PI } = Math, V3 = THREE.Vector3;

// ------------------------------------------------------------------ vicino
function streets(B) {
  const house = (x, z, turn, seed, w, floors, roof) => B.at(x, 0, z, turn, () => scorched(B, { seed, w, floors, roof, closed: true, sides: [1, -1] }));
  // verso nord (dietro il campanile) e verso sud: case sui due lati, in fondo una di traverso che nasconde dove va la via
  house(55.6, -13.4, PI / 2, 61, 6, 2, 'gable'); house(55.6, -19.8, PI / 2, 62, 6, 1, 'side');
  house(61.4, -13.6, -PI / 2, 64, 6, 1, 'side'); house(61.4, -20.3, -PI / 2, 65, 6.2, 2, 'gable');
  house(58.2, -27, .42, 67, 7.4, 2, 'side');
  house(55.6, 14.2, PI / 2, 71, 5.8, 1, 'side'); house(55.6, 20.6, PI / 2, 72, 6, 2, 'gable');
  house(61.6, 12, -PI / 2, 74, 5.6, 2, 'gable'); house(61.6, 18.4, -PI / 2, 75, 6, 1, 'side');
  house(57.8, 26.6, PI - .45, 77, 7.4, 2, 'gable');
  // le barricate: appena oltre dove si arriva, basse, cosi' si vede la via che va avanti
  for (const [z, s, seed] of [[-5.3, -1, 80], [9, 1, 90]]) {
    beamPile(B, 56.9, z, seed, false); beamPile(B, 60.1, z + s * .5, seed + 1, false); beamPile(B, 58.4, z + s * 1.7, seed + 2, false);
    burntCart(B, 58.3, z + s * .4, s * .25);
    rubble(B, 58.5, z + s * .9, 2.6, 1.1, .55, seed + 3);
  }
  rubble(B, 49.8, -11.4, 1.3, 1.6, 1.3, 95); rubble(B, 49.8, 11.8, 1.3, 1.6, 1.1, 96);
}

// ------------------------------------------------------------------ medio
// una casa da lontano: zoccolo, piano a graticcio, tetto, comignolo. Facciata verso +z
function hut(B, r) {
  const w = 4.6 + r() * 2.2, d = 4 + r() * 1.4, h = 2.9 + 2.4 * (r() < .4 ? 2 : 1), gh = 1.6 + r() * 2, open = r() < .28, front = r() < .6;
  B.box('pietra_b', w, 2.9, d, 0, 1.45, -d / 2);
  B.box('intonaco_b', w + .1, h - 2.9, d + .3, 0, (h + 2.9) / 2, -d / 2 + .15);
  for (const y of [2.95, h - .08]) B.box('trave_f', w + .16, .18, .1, 0, y, .33);
  const bays = Math.round(w / 1.6);
  for (let i = 0; i <= bays; i++) B.box('trave_f', .14, h - 2.9, .1, -w / 2 + i * w / bays, (h + 2.9) / 2, .33);
  B.strut([-w / 2, 3, .33], [-w / 2 + w / bays, h - .1, .33], .12, 'trave_f'); B.strut([w / 2, 3, .33], [w / 2 - w / bays, h - .1, .33], .12, 'trave_f');
  const span = front ? w : d + .3, a = Math.atan2(gh, span / 2), L = Math.hypot(span / 2, gh) + .35;
  if (front) B.gable('intonaco_b', w, gh, d + .3, 0, h, .3); else B.gable('intonaco_b', d + .3, gh, w + .1, (w + .1) / 2, h, -d / 2 + .15, PI / 2);
  for (const s of [-1, 1]) {
    const off = Math.cos(a) * L / 2, y = h + gh + .08 - Math.sin(a) * L / 2;
    if (open && s > 0) { for (let i = 0; i < 4; i++) { const k = (i / 3 - .5) * (front ? d : w); if (front) B.strut([0, h + gh, -d / 2 + .15 + k], [s * span / 2, h, -d / 2 + .15 + k], .13, 'carbone'); else B.strut([k, h + gh, -d / 2 + .15], [k, h, -d / 2 + .15 + s * span / 2], .13, 'carbone'); } continue; }
    if (front) B.box('ardesia_b', L, .12, d + .8, s * off, y, -d / 2 + .15, { rz: -s * a });
    else B.box('ardesia_b', w + .5, .12, L, 0, y, -d / 2 + .15 + s * off, { rx: s * a });
  }
  B.box('pietra_b', .55, gh + .7, .55, w * .26 * (r() < .5 ? -1 : 1), h + (gh + .7) / 2, -d * .7);
  if (r() < .24) B.scorched(() => B.card('finestra', .72, .8, (r() - .5) * (w - 1.4), r() < .5 ? 1.7 : 4.2, .4));
}

// file di case tutto intorno; `keep` scarta quelle che finirebbero nelle vie o addosso alle case vere
function rows(B, list, seed) {
  const r = rng(seed);
  const keep = (x, z) => !(x > 20 && x < 35 && Math.abs(z) < 12) && !(x >= 35 && x < 51 && Math.abs(z) < 18) && !(x >= 49 && x < 69 && Math.abs(z) < 33);
  for (const [from, to, turn, z0, x0] of list) for (let k = from + r() * 2; k < to; k += 6.4 + r() * 1.6) {
    const x = x0 ?? k, z = x0 === undefined ? z0 + (r() - .5) * 2.4 : k, yaw = turn + (r() - .5) * .5;
    if (keep(x, z)) B.at(x, 0, z, yaw, () => hut(B, r));
  }
}

// ------------------------------------------------------------------ lontano
// il cielo di notte del quartiere, rifatto qui sulla stessa immagine: un profilo e' sempre quel colore un po' spento, nuvole comprese.
// Dal lato che brucia c'e' il bagliore (stessa direzione in villaggio.js)
const SKY = `uniform vec3 uVeil; uniform sampler2D uMap;
  vec3 skyAt(vec3 d){ float el=asin(clamp(d.y,-1.,1.)), az=atan(d.x,-d.z);
    vec3 c=texture2D(uMap,vec2(az*.63662+.5,clamp((el+.035)/.89,.002,.996))).rgb*vec3(.7,.69,.7);
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    float side=pow(max(dot(normalize(d.xz+vec2(1e-5)),vec2(.93,-.37)),0.),5.);
    return mix(uVeil,gl_FragColor.rgb*.34,smoothstep(.1,.8,el))+vec3(.24,.072,.012)*side*(1.-smoothstep(.04,.55,el)); }`;
const FAR = 'gl_Position.z=gl_Position.w*.99999;';   // sempre in fondo, dietro a tutto il resto

function horizon(sky) {
  const r = rng(303), parts = [], C = new V3(42, 0, 0);
  const add = (g, tone) => { const n = g.index ? g.toNonIndexed() : g; const count = n.attributes.position.count; n.setAttribute('aTone', new THREE.BufferAttribute(new Float32Array(count).fill(tone), 1)); n.deleteAttribute('uv'); n.deleteAttribute('normal'); parts.push(n); };
  const place = (g, ang, rad, y, turn, tone) => { g.rotateY(turn); g.translate(C.x + Math.cos(ang) * rad, y, C.z + Math.sin(ang) * rad); add(g, tone); };
  const roof = (w, h, d) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return g; };
  const block = (w, h, d) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); return g; };
  // due giri di tetti: quello dietro piu' chiaro, cosi' si leggono uno sull'altro
  for (const [rad, tone, base, n] of [[84, .8, 9, 80], [66, .62, 5, 74]]) for (let i = 0; i < n; i++) {
    const ang = i / n * PI * 2 + r() * .05, far = rad + r() * 6, w = 4 + r() * 4, h = base * (.6 + r() * .9), turn = -ang + PI / 2 + (r() - .5) * .8;
    place(block(w, h, 3), ang, far, 0, turn, tone); place(roof(w + .4, 2 + r() * 3.5, 3.2), ang, far, h, turn, tone);
    if (r() < .5) place(block(.7, 2 + r() * 2, .7), ang + .012, far, h, turn, tone);
  }
  // campanili, uno per rione; due hanno la guglia spezzata
  const spire = (ang, rad, h, w, broken, tone) => {
    const turn = -ang + PI / 2;
    place(block(w, h, w), ang, rad, 0, turn, tone); place(block(w * 1.22, .7, w * 1.22), ang, rad, h, turn, tone);
    if (broken) { for (const s of [-1, 1]) { const t = block(w * .24, 1.4 + r() * 3, w * .24); t.translate(s * w * .36, 0, 0); place(t, ang, rad, h, turn, tone); } return; }
    const cone = new THREE.ConeGeometry(w * .72, w * 2.4, 4); cone.rotateY(PI / 4); cone.translate(0, w * 1.2, 0); place(cone, ang, rad, h + .6, turn, tone);
    for (const s of [-1, 1]) { const p = new THREE.ConeGeometry(w * .14, w * .8, 4); p.translate(s * w * .5, w * .4, 0); place(p, ang, rad, h + .7, turn, tone); }
  };
  for (const [ang, rad, h, w, broken] of [[-.62, 78, 30, 4.6, false], [-.2, 90, 22, 3.6, true], [.45, 74, 24, 3.4, false], [1.25, 86, 27, 4, false], [1.9, 72, 17, 3, true], [2.65, 84, 25, 3.8, false], [-1.45, 76, 21, 3.2, false], [-2.3, 88, 29, 4.2, true], [3.5, 80, 19, 3, false]]) spire(ang, rad, h, w, broken, rad > 80 ? .72 : .55);

  const geo = new THREE.BufferGeometry(), joined = (name, size) => { const total = parts.reduce((s, g) => s + g.attributes[name].array.length, 0), a = new Float32Array(total); let o = 0; for (const g of parts) { a.set(g.attributes[name].array, o); o += g.attributes[name].array.length; } return new THREE.BufferAttribute(a, size); };
  parts.sort((a, b) => b.attributes.aTone.array[0] - a.attributes.aTone.array[0]);   // prima i piu' lontani: non si scrive la profondita'
  geo.setAttribute('position', joined('position', 3)); geo.setAttribute('aTone', joined('aTone', 1)); parts.forEach((g) => g.dispose());
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthWrite: false, uniforms: { ...sky },
    vertexShader: `attribute float aTone; varying vec3 vW; varying float vT; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vT=aTone; gl_Position=projectionMatrix*viewMatrix*w; ${FAR} }`,
    fragmentShader: `${SKY} varying vec3 vW; varying float vT; void main(){ vec3 c=skyAt(normalize(vW-cameraPosition)); gl_FragColor=vec4(c*mix(1.,vT,smoothstep(1.,11.,vW.y)),1.); }` }));
  mesh.name = 'orizzonte'; mesh.frustumCulled = false; mesh.renderOrder = -.5; return mesh;
}

// colonne di fumo che salgono dal lato che brucia: un pannello che si gira verso chi guarda, col rumore che scorre
function smokes(sky, clock) {
  const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...sky, uTime: clock },
    vertexShader: `varying vec3 vW; varying vec2 vUv; varying float vS; uniform float uTime;
      void main(){ vUv=uv; vec3 o=(modelMatrix*vec4(0.,0.,0.,1.)).xyz; vS=fract(o.x*.137+o.z*.291);
        vec3 side=normalize(cross(vec3(0.,1.,0.),cameraPosition-o)); float h=uv.y, wide=mix(2.6,15.,pow(h,1.3));
        vec3 w=o+side*(position.x*wide+h*h*11.+sin(h*5.-uTime*.11+vS*6.)*h*2.2)+vec3(0.,h*42.,0.);
        vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); ${FAR} }`,
    fragmentShader: `${SKY} uniform float uTime; varying vec3 vW; varying vec2 vUv; varying float vS;
      float h2(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 p=vec2(vUv.x*2.6+vS*9., vUv.y*5.5-uTime*.07);
        float n=vn(p)*.55+vn(p*2.3+vec2(uTime*.03,0.))*.3+vn(p*5.1)*.15;
        float edge=1.-smoothstep(.12,.5,abs(vUv.x-.5)+(n-.5)*.55);
        float a=edge*smoothstep(.22,.7,n)*smoothstep(0.,.12,vUv.y)*(1.-smoothstep(.55,1.,vUv.y));
        vec3 sky=skyAt(normalize(vW-cameraPosition));
        vec3 c=mix(sky*.42,vec3(.27,.082,.02),(1.-smoothstep(.02,.62,vUv.y))*n);
        gl_FragColor=vec4(c,a*.9); }` });
  const group = new THREE.Group(), geo = new THREE.PlaneGeometry(1, 1, 1, 14);
  for (const [ang, rad] of [[-.55, 68], [-.28, 80], [-.86, 74], [1.55, 78]]) {
    const m = new THREE.Mesh(geo, material); m.position.set(42 + Math.cos(ang) * rad, 4, Math.sin(ang) * rad); m.frustumCulled = false; m.renderOrder = -.4; group.add(m);
  }
  return group;
}

export function createContorno(kit, skyTexture) {
  const group = new THREE.Group(); group.name = 'contorno';
  const build = (fn, cast = false) => { const B = kit.builder(); fn(B); group.add(B.finish({ cast })); };
  // niente fuochi ne' luci da qui: quello che segna il builder resta nel builder
  build(streets);
  build((B) => rows(B, [[13, 35, 0, -13.5], [13, 49, 0, -20.5], [14, 80, 0, -29], [22, 76, 0, -38]], 411));
  build((B) => rows(B, [[13, 35, PI, 13.5], [13, 49, PI, 20.5], [14, 80, PI, 29], [22, 76, PI, 38]], 527));
  build((B) => rows(B, [[-32, 34, -PI / 2, 0, 75], [-30, 32, -PI / 2, 0, 83]], 643));
  // uVeil: il colore della nebbia di notte, com'e' sullo schermo
  const sky = { uVeil: { value: new V3(26 / 255, 34 / 255, 39 / 255) }, uMap: { value: skyTexture } }, clock = { value: 0 };
  group.add(horizon(sky), smokes(sky, clock));
  return { group, tick: (t) => { clock.value = t; } };
}
