// L'OCCHIO dell'arena, in 3D: un globo di carne che avvolge il bulbo, palpebre a doppio cercine che battono, cornea lucida sopra l'iride
// di brace, spine d'osso con il loro collare e una criniera di nervi ramificati all'indietro. Guarda in +Z, centrato nell'origine.
// Le immagini (carne, sclera, iride) sono in ./occhio/.
import * as THREE from 'three';

const { clamp, lerp, smoothstep } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TRI = `
vec3 tri(sampler2D t, vec3 p, vec3 n) { vec3 w = pow(abs(n), vec3(4.)); w /= w.x + w.y + w.z;
  return texture2D(t, p.yz).rgb * w.x + texture2D(t, p.zx).rgb * w.y + texture2D(t, p.xy).rgb * w.z; }
`;
// materiale fisico con il colore (e la luce propria) calcolati dal punto e dalla normale dell'oggetto
function painted(params, key, head, color, after, uniforms) {
  const m = new THREE.MeshPhysicalMaterial(params);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = 'varying vec3 vP, vN, vEye;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vN = normal; vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - position;');
    s.fragmentShader = 'varying vec3 vP, vN, vEye;\n' + TRI + head + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + color)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + after);
  };
  m.customProgramCacheKey = () => key;
  return m;
}
// la carne: l'immagine proiettata sui tre assi; le sue luci e ombre fanno anche il rilievo
const flesh = (map, scale, tint, gloss = .55) => painted({ roughness: .46, clearcoat: gloss, clearcoatRoughness: .36, vertexColors: true }, 'carne-occhio', 'uniform sampler2D uMap; uniform float uScale; uniform vec3 uTint; float gH;\n',
  'vec3 tx = tri(uMap, vP * uScale, normalize(vN)); gH = dot(tx, vec3(.3, .55, .15)); diffuseColor.rgb = tx * uTint * vColor.rgb;',
  `{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
     normal = normalize(abs(det) * normal - sign(det) * (dFdx(gH) * r1 + dFdy(gH) * r2) * .09); }`,
  { uMap: { value: map }, uScale: { value: scale }, uTint: { value: new THREE.Color(...tint) } });

// ---- il bulbo: sclera venata, iride un filo sotto la cornea, pupilla che si stringe e si allarga ----
function ball(R, maps, U) {
  const g = new THREE.SphereGeometry(R, 96, 72).rotateX(Math.PI / 2), p = g.attributes.position, v = V();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(1 + .085 * smoothstep(v.z / R, .80, 1)); p.setXYZ(i, v.x, v.y, v.z); }   // la cornea sporge
  g.computeVertexNormals();
  const mat = painted({ roughness: .2, clearcoat: 1, clearcoatRoughness: .03 }, 'bulbo-occhio', 'uniform sampler2D uSclera, uIris; uniform float uPupil, uGlow; vec3 gGlow;\n', `
    vec3 d = normalize(vP), v = normalize(vEye);
    float back = smoothstep(.75, .0, d.z);
    vec3 col = tri(uSclera, d * .78 + .13, d);
    col = mix(col, vec3(dot(col, vec3(.33))), .12) * .92;
    col = mix(col, col * vec3(.72, .22, .2), back);
    vec2 q = (d.xy - v.xy / max(.5, v.z) * .07 * smoothstep(.6, .8, d.z)) / .465;   // l'iride e' dietro la cornea: scorre con lo sguardo
    float r = length(q), chord = sqrt(max(.04, 1. - q.y * q.y)), x = abs(q.x) / chord;
    float w0 = .125, w = w0 * uPupil;
    x = x < w ? x * w0 / w : w0 + (x - w) * (1. - w0) / (1. - w);
    vec2 uv = .5 + .474 * vec2(sign(q.x) * min(x, 1.) * chord, q.y);
    vec3 iris = texture2D(uIris, uv).rgb;
    float inIris = (1. - smoothstep(.94, 1.0, r)) * step(0., d.z);
    gGlow = iris * inIris * uGlow;
    col = mix(col, iris * .75, inIris);
    col *= 1. - .5 * exp(-pow((r - 1.0) / .06, 2.)) * step(0., d.z);
    diffuseColor.rgb = col;`, 'totalEmissiveRadiance += gGlow;', { uSclera: { value: maps.sclera }, uIris: { value: maps.iride }, ...U });
  const m = new THREE.Mesh(g, mat); m.name = 'bulbo';
  return m;
}

// ---- il globo di carne: dal margine delle palpebre (sul bulbo) fino alla nuca, in un pezzo solo ----
const lump = (x, y, z) => Math.sin(x * 9 + y * 4) * Math.sin(y * 11 - z * 7) * .6 + Math.sin(z * 17 + x * 13) * Math.sin(y * 19 + z * 3) * .4;
function shell(R, mat) {
  const NA = 96, NT = 56, pos = new Float32Array((NA + 1) * (NT + 1) * 3), col = new Float32Array(pos.length), idx = [];
  for (let i = 0; i < NA; i++) for (let j = 0; j < NT; j++) { const a = i * (NT + 1) + j, b = a + NT + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.name = 'carne';
  const bump = (s, c, w) => Math.exp(-(((s - c) / w) ** 2));
  const body = (th) => 1.40 - .10 * smoothstep(th, 1.9, 3.14);   // raggio della nuca
  mesh.userData.radius = (th, x, y, z) => R * (body(th) + .035 * lump(x, y, z));
  mesh.userData.set = (open) => {
    for (let i = 0; i <= NA; i++) {
      const f = i / NA * Math.PI * 2, c = Math.cos(f), s = Math.sin(f);
      // il margine: a mandorla larga, piu' alto in su che in giu'. Chiudendo, ogni punto scorre sul suo meridiano (gli angoli restano)
      const az = .93 * Math.sign(c) * Math.abs(c) ** .9, el = Math.sign(s) * Math.abs(s) ** 1.05 * (s > 0 ? .70 : .60) + .02 * c;
      const mx = Math.sin(az) * Math.cos(el), my = Math.sin(el), mz = Math.cos(az) * Math.cos(el);
      const ph = Math.atan2(my, mx), wide = Math.acos(clamp(mz, -1, 1)), th0 = lerp(Math.min(wide, .012 / Math.max(.012, Math.abs(Math.sin(ph)))), wide, open);
      for (let j = 0; j <= NT; j++) {
        const t = j / NT, tt = t * t * .45 + t * .55, th = lerp(th0, Math.PI, tt), d0 = th - th0;
        const x = Math.sin(th) * Math.cos(ph), y = Math.sin(th) * Math.sin(ph), z = Math.cos(th), d = d0 + (.035 * Math.sin(ph * 5 + 1) + .02 * Math.sin(ph * 13) + .025 * lump(x * .8, y * .8, z)) * smoothstep(d0, .03, .3), k = smoothstep(d, .02, .75);
        let r = lerp(1.095, body(th), k) + .13 * bump(d, .085, .065) - .045 * bump(d, .22, .045) + .15 * bump(d, .40, .10) - .05 * bump(d, .60, .06) + .06 * bump(d, .75, .08);
        r += (.035 * lump(x, y, z) + .014 * lump(y * 3, z * 3, x * 3)) * smoothstep(d, .1, .5) + .012 * Math.sin(ph * 23 + d * 9) * bump(d, .42, .2);
        if (j === 0) r = 1.04;
        const n = (i * (NT + 1) + j) * 3;
        pos[n] = x * r * R; pos[n + 1] = y * r * R; pos[n + 2] = z * r * R * (z < 0 ? 1 - .28 * z : 1);
        const wet = bump(d, .05, .06), dark = 1 - .45 * bump(d, .22, .05) - .35 * bump(d, .60, .07);
        col[n] = dark * (1 + wet * 1.3); col[n + 1] = dark * (1 + wet * .25); col[n + 2] = dark * (1 + wet * .25);
      }
    }
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; g.computeVertexNormals();
  };
  mesh.userData.set(1);
  return mesh;
}

// ---- un nervo: tubo che si assottiglia e ondeggia; root(out) dice da dove parte (i rami partono dal loro tronco) ----
function nerve(mat, { root, dir, len, radius, phase, droop, NS = 24, NR = 8 }) {
  const pos = new Float32Array((NS + 1) * (NR + 1) * 3), col = new Float32Array(pos.length).fill(1), idx = [], path = Array.from({ length: NS + 1 }, V);
  for (let i = 0; i < NS; i++) for (let j = 0; j < NR; j++) { const a = i * (NR + 1) + j, b = a + NR + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false;
  const c = V(), d = V(), n = V(), bi = V(), UP = V(0, 1, 0), X = V(1, 0, 0);
  mesh.userData.set = (t, stir) => {
    root(c);
    for (let i = 0; i <= NS; i++) {
      const s = i / NS; path[i].copy(c);
      d.copy(dir);
      const curl = Math.min(1, s * 1.6) * stir;
      d.x += (Math.sin(t * 1.7 - s * 9 + phase) * .55 + Math.sin(t * .9 - s * 17 + phase * 3) * .3) * curl;
      d.y += (Math.cos(t * 1.3 - s * 8 + phase * 2) * .5 + Math.sin(s * 15 - t * 1.1 + phase) * .25) * curl - droop * s * s * 1.6;
      d.normalize();
      n.crossVectors(d, Math.abs(d.y) > .93 ? X : UP).normalize(); bi.crossVectors(d, n);
      const r = radius * Math.pow(1 - s, .8) * (1 + .16 * Math.sin(s * 31 + phase)) + .004;
      for (let j = 0; j <= NR; j++) { const q = j / NR * Math.PI * 2, co = Math.cos(q) * r, si = Math.sin(q) * r, k = (i * (NR + 1) + j) * 3; pos[k] = c.x + n.x * co + bi.x * si; pos[k + 1] = c.y + n.y * co + bi.y * si; pos[k + 2] = c.z + n.z * co + bi.z * si; }
      c.addScaledVector(d, len / NS);
    }
    g.attributes.position.needsUpdate = true; g.computeVertexNormals();
  };
  mesh.userData.path = path;
  return mesh;
}

// una spina: cono appena ricurvo, scuro alla base e avorio in punta
function horn() {
  const g = new THREE.CylinderGeometry(0, 1, 1, 12, 10, true).translate(0, .5, 0), p = g.attributes.position, col = new Float32Array(p.count * 3), a = new THREE.Color(0x2e1a14), b = new THREE.Color(0xb59a70), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), ring = 1 + .07 * Math.sin(y * 34), taper = Math.pow(1 - y, .25);
    p.setXYZ(i, p.getX(i) * ring * taper, y, p.getZ(i) * ring * taper - .24 * y * y);
    c.copy(a).lerp(b, smoothstep(y, .05, .6)).multiplyScalar(.85 + .15 * Math.sin(y * 34 + p.getX(i) * 9)); col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}

export async function createEye({ R = .55 } = {}) {
  const loader = new THREE.TextureLoader(), load = (n, wrap = true) => loader.loadAsync(new URL(`./occhio/${n}.webp`, import.meta.url).href)
    .then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; });
  const [carne, sclera, iride] = await Promise.all([load('carne'), load('sclera'), load('iride', false)]);

  const group = new THREE.Group(); group.name = 'occhio-3d';
  const U = { uPupil: { value: 1 }, uGlow: { value: .32 } };
  const eye = ball(R, { sclera, iride }, U); group.add(eye);
  const skin = flesh(carne, .9 / R * .55, [1.35, 1.1, 1.2], .55), head = shell(R, skin); group.add(head);
  const red = flesh(carne, 1.6, [1.5, .55, .55], .8);

  // le spine, ciascuna col suo collare di carne; due giri intorno all'occhio
  const bone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42 }), spine = horn();
  const collarGeo = new THREE.TorusGeometry(1, .42, 10, 24); collarGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(collarGeo.attributes.position.count * 3).fill(1), 3));
  const H = (i) => { const x = Math.sin(i * 127.1) * 43758.5; return x - Math.floor(x); };
  const spines = [...Array.from({ length: 13 }, (_, i) => [1.02 + .08 * (H(i) - .5), i / 13 * Math.PI * 2 + .2, .34 + .16 * H(i + 20)]), ...Array.from({ length: 7 }, (_, i) => [1.62 + .2 * H(i + 40), i / 7 * Math.PI * 2 + .55, .22 + .14 * H(i + 60)])];
  for (const [th, ph, len] of spines) {
    const x = Math.sin(th) * Math.cos(ph), y = Math.sin(th) * Math.sin(ph), z = Math.cos(th), n = V(x, y, z), r = head.userData.radius(th, x, y, z);
    const out = V(x, y, z + .28).normalize(), m = new THREE.Mesh(spine, bone), w = R * len * .31;
    m.position.copy(n).multiplyScalar(r - R * .04);
    m.quaternion.setFromUnitVectors(V(0, 1, 0), out); m.rotateY(Math.atan2(-x, y) * .3); m.scale.set(w, R * len * 1.25, w); group.add(m);
    const c = new THREE.Mesh(collarGeo, skin); c.position.copy(n).multiplyScalar(r - R * .015); c.quaternion.setFromUnitVectors(V(0, 0, 1), n); c.scale.setScalar(w * .9); group.add(c);
  }

  // la criniera: tronchi dalla nuca, rivolti all'indietro, con due rami ciascuno
  const nerves = [], N = 17;
  for (let i = 0; i < N; i++) {
    const ph = i * 2.39996, th = 2.0 + .95 * Math.sqrt((i + .5) / N) * (i % 2 ? 1 : .75);
    const at = V(Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)).multiplyScalar(R * 1.25);
    const dir = V(at.x * .55 / R, at.y * .35 / R - .05, -1).normalize(), len = R * (1.7 + 1.7 * H(i + 80)), radius = R * (.085 + .09 * H(i + 90));
    const trunk = nerve(red, { root: (o) => o.copy(at), dir, len, radius, phase: i * 1.9, droop: .08 + .5 * Math.max(0, -Math.sin(ph)) });
    nerves.push(trunk);
    for (let k = 0; k < 2; k++) {
      const s = 6 + Math.round(8 * H(i * 3 + k)), side = V(H(i + k * 7) - .5, H(i + k * 11) - .5, -.55).normalize();
      nerves.push(nerve(red, { root: (o) => o.copy(trunk.userData.path[s]), dir: side, len: len * .42, radius: radius * (1 - s / 24) * .75, phase: i * 2.7 + k * 4, droop: .2, NS: 14, NR: 6 }));
    }
  }
  group.add(...nerves);
  for (const n of nerves) n.userData.set(0, 1);
  group.traverse((m) => { if (m.isMesh) m.castShadow = true; });

  let open = 1, shown = 1, blink = 2.5, dart = 1; const look = { x: 0, y: 0 }, off = { x: 0, y: 0 }, tmp = V();
  return {
    group, R,
    // move, t: la mossa e da quando; k: 0..1 lo slancio dell'attacco
    update(dt, { clock, camera, move = 'idle', t = 0, k = 0, going = false }) {
      blink -= dt; if (blink < -.24) blink = 2 + Math.random() * 4;
      const shut = blink < 0 ? Math.sin(-blink / .24 * Math.PI) : 0;
      let want = 1 + .16 * k;
      if (move === 'hit') want = .12 + .7 * smoothstep(t, .25, .75);
      if (move === 'parry') want = .25;
      if (move === 'death') want = 1 - smoothstep(t, .2, 1.5);
      open += (want - open) * Math.min(1, dt * 14);
      const o = clamp(open * (1 - shut), 0, 1.18); if (Math.abs(o - shown) > .004) head.userData.set(shown = o);
      const pupil = move === 'attack' ? .4 : move === 'hit' ? .5 : move === 'win' ? 2.4 : 1 + .22 * Math.sin(clock * .7);
      U.uPupil.value += (pupil - U.uPupil.value) * Math.min(1, dt * 7);
      U.uGlow.value = move === 'death' ? .32 * (1 - smoothstep(t, .2, 1.8)) : .3 + .06 * Math.sin(clock * 2.3) + .8 * k;
      // lo sguardo: segue chi guarda, con piccoli scatti
      dart -= dt; if (dart < 0) { dart = .5 + Math.random() * 1.8; off.x = (Math.random() - .5) * .26; off.y = (Math.random() - .5) * .14; }
      let yaw = 0, pitch = 0;
      if (camera) { group.updateWorldMatrix(true, false); group.worldToLocal(tmp.copy(camera.position)); if (tmp.z > -.5) { yaw = clamp(Math.atan2(tmp.x, Math.max(.3, tmp.z)), -.36, .36); pitch = clamp(Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z)), -.2, .2); } }
      if (move === 'attack') { yaw = 0; pitch = 0; off.x = off.y = 0; }
      if (move === 'death') pitch = .45;
      const e = Math.min(1, dt * 16); look.x += (yaw + off.x - look.x) * e; look.y += (pitch + off.y - look.y) * e;
      eye.rotation.set(-look.y, look.x, 0, 'YXZ');
      const stir = move === 'death' ? 1 - smoothstep(t, .3, 2) : .8 + 1.0 * k + (going ? .25 : 0), speed = move === 'attack' || move === 'hit' ? 2.2 : 1;
      for (const n of nerves) n.userData.set(clock * speed, stir);
    },
  };
}
