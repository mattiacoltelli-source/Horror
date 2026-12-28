// L'OCCHIO in 3D (torre e arena): un globo di carne che avvolge il bulbo, palpebre a doppio cercine che battono, cornea lucida sopra l'iride
// di brace e una criniera di nervi ramificati all'indietro. Guarda in +Z, centrato nell'origine.
// Le immagini (carne, sclera, iride) sono in assets/tex/occhio/.
import * as THREE from 'three';

const { clamp, lerp, smoothstep } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const NOISE = `
float h3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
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
const flesh = (map, scale, tint, gloss = .18) => painted({ roughness: .68, clearcoat: gloss, clearcoatRoughness: .42, vertexColors: true }, 'carne-occhio', 'uniform sampler2D uMap; uniform float uScale; uniform vec3 uTint; float gH;\n' + NOISE,
  `vec3 tx = tri(uMap, vP * uScale, normalize(vN)); gH = dot(tx, vec3(.3, .55, .15)); 
  float crust = smoothstep(.42, .66, n3(vP * 4.2) * .65 + n3(vP * 11.) * .35), drip = smoothstep(.56, .78, n3(vec3(vP.x * 13., vP.y * 1.7, vP.z * 13.))) * smoothstep(.25, -.35, vP.y);
  vec3 dry = mix(tx, gH * vec3(1.55, .46, .30), .75) * uTint;
  dry = mix(dry, dry * vec3(.34, .22, .2), crust);
  dry = mix(dry, vec3(.055, .004, .002), drip);
  diffuseColor.rgb = dry * vColor.rgb;`,
  `{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
     normal = normalize(abs(det) * normal - sign(det) * (dFdx(gH) * r1 + dFdy(gH) * r2) * .09); }`,
  { uMap: { value: map }, uScale: { value: scale }, uTint: { value: new THREE.Color(...tint) } });

// ---- il bulbo: sclera venata, iride un filo sotto la cornea, pupilla che si stringe e si allarga ----
function ball(R, maps, U) {
  const g = new THREE.SphereGeometry(R, 96, 72).rotateX(Math.PI / 2), p = g.attributes.position, v = V();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(1 + .085 * smoothstep(v.z / R, .80, 1)); p.setXYZ(i, v.x, v.y, v.z); }   // la cornea sporge
  g.computeVertexNormals();
  const mat = painted({ roughness: .42, clearcoat: .35, clearcoatRoughness: .2 }, 'bulbo-occhio', 'uniform sampler2D uSclera, uIris; uniform float uPupil, uGlow; vec3 gGlow;\n', `
    vec3 d = normalize(vP), v = normalize(vEye);
    float back = smoothstep(.75, .0, d.z);
    vec3 col = tri(uSclera, d * .78 + .13, d);
    col *= vec3(.45, .33, .23);
    col = mix(col, col * vec3(.62, .16, .12), smoothstep(.97, .72, d.z));   // iniettata intorno all'iride
    col = mix(col, col * vec3(.42, .10, .08), back);
    vec2 q = (d.xy - v.xy / max(.5, v.z) * .07 * smoothstep(.6, .8, d.z)) / .465;   // l'iride e' dietro la cornea: scorre con lo sguardo
    float r = length(q), chord = sqrt(max(.04, 1. - q.y * q.y)), x = abs(q.x) / chord;
    float w0 = .125, w = w0 * uPupil;
    x = x < w ? x * w0 / w : w0 + (x - w) * (1. - w0) / (1. - w);
    vec2 uv = .5 + .474 * vec2(sign(q.x) * min(x, 1.) * chord, q.y);
    vec3 iris = texture2D(uIris, uv).rgb * vec3(.66, .34, .22) * (1. - .75 * smoothstep(.62, .98, r));
    float inIris = (1. - smoothstep(.94, 1.0, r)) * step(0., d.z);
    gGlow = iris * inIris * uGlow;
    col = mix(col, iris * .7, inIris);
    col *= 1. - .7 * exp(-pow((r - 1.02) / .10, 2.)) * step(0., d.z);
    col *= 1. - .7 * smoothstep(.16, .52, abs(d.y));   // l'ombra delle palpebre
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
  mesh.userData.set = (open) => {
    const shut = 1 - clamp(open, 0, 1), soft = (v) => lerp(1, v, shut);   // chiudendosi i cercini si spianano: resta una cupola liscia sul bulbo
    for (let i = 0; i <= NA; i++) {
      const f = i / NA * Math.PI * 2, c = Math.cos(f), s = Math.sin(f);
      // il margine: a mandorla larga, piu' alto in su che in giu'. Chiudendo, ogni punto scorre sul suo meridiano (gli angoli restano)
      const az = .93 * Math.sign(c) * Math.abs(c) ** .9, el = Math.sign(s) * Math.abs(s) ** 1.05 * (s > 0 ? .70 : .60) + .02 * c;
      const mx = Math.sin(az) * Math.cos(el), my = Math.sin(el), mz = Math.cos(az) * Math.cos(el);
      const ph = Math.atan2(my, mx), wide = Math.acos(clamp(mz, -1, 1)), th0 = lerp(Math.min(wide, .012 / Math.max(.012, Math.abs(Math.sin(ph)))), wide, open);
      for (let j = 0; j <= NT; j++) {
        const t = j / NT, tt = t * t * .45 + t * .55, th = lerp(th0, Math.PI, tt), d0 = th - th0;
        const x = Math.sin(th) * Math.cos(ph), y = Math.sin(th) * Math.sin(ph), z = Math.cos(th), d = d0 + (.06 * Math.sin(ph * 3 + 2) + .045 * Math.sin(ph * 7 + 1) + .025 * Math.sin(ph * 17) + .05 * lump(x * .8, y * .8, z)) * smoothstep(d0, .03, .3), k = smoothstep(d, .02, .75);
        let r = lerp(1.095 + .035 * shut, body(th), k) + .13 * soft(.2) * bump(d, .085, .065) - .045 * soft(0) * bump(d, .22, .045) + .15 * soft(.3) * bump(d, .40, .10) - .05 * soft(.7) * bump(d, .60, .06) + .06 * bump(d, .75, .08);
        r += (.085 * lump(x * .55, y * .55, z * .55) + .045 * lump(x, y, z) + .022 * lump(y * 3, z * 3, x * 3)) * smoothstep(d, .1, .5) + .012 * Math.sin(ph * 23 + d * 9) * bump(d, .42, .2);
        r += shut * .012 * Math.sin(ph * 41) * bump(d, .06, .07);   // le pieghine dove le palpebre si toccano
        if (j === 0) r = lerp(1.04, 1.10, shut);
        const n = (i * (NT + 1) + j) * 3;
        // la linea di un occhio chiuso e' una curva in giu': il davanti ruota piu' in basso al centro che agli angoli
        const a = clamp(Math.asin(x) / .93, -1, 1), tilt = .24 * shut * (1 - a * a) * (1 - smoothstep(d, .3, 1.3)), ct = Math.cos(tilt), st = Math.sin(tilt), yy = y * ct - z * st, zz = y * st + z * ct;
        pos[n] = x * r * R; pos[n + 1] = yy * r * R; pos[n + 2] = zz * r * R * (zz < 0 ? 1 - .28 * zz : 1);
        const wet = bump(d, .05, .06) * soft(.25), dark = 1 - .45 * soft(.15) * bump(d, .22, .05) - .35 * soft(.5) * bump(d, .60, .07) - .5 * shut * bump(d, 0, .035);
        col[n] = dark * (1 - wet * .2); col[n + 1] = dark * (1 - wet * .5); col[n + 2] = dark * (1 - wet * .5);
      }
    }
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; g.computeVertexNormals();
  };
  mesh.userData.set(1);
  return mesh;
}

// ---- la criniera: tanti tubi che si assottigliano e ondeggiano, tutti in una mesh (una sola chiamata di disegno).
// root(out) dice da dove parte ciascuno (i rami partono dal loro tronco, che va aggiunto prima)
function mane(mat, specs) {
  const verts = specs.reduce((n, o) => n + (o.NS + 1) * (o.NR + 1), 0), pos = new Float32Array(verts * 3), idx = [];
  let base = 0;
  for (const o of specs) { o.base = base; o.path = Array.from({ length: o.NS + 1 }, () => new THREE.Vector3());
    for (let i = 0; i < o.NS; i++) for (let j = 0; j < o.NR; j++) { const a = base + i * (o.NR + 1) + j, b = a + o.NR + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    base += (o.NS + 1) * (o.NR + 1); }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(verts * 3).fill(1), 3));
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.name = 'nervi';
  const c = V(), d = V(), n = V(), bi = V(), UP = V(0, 1, 0), X = V(1, 0, 0);
  mesh.userData.set = (t, stir) => {
    for (const { root, dir, len, radius, phase, droop, NS, NR, base, path } of specs) {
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
        for (let j = 0; j <= NR; j++) { const q = j / NR * Math.PI * 2, co = Math.cos(q) * r, si = Math.sin(q) * r, k = (base + i * (NR + 1) + j) * 3; pos[k] = c.x + n.x * co + bi.x * si; pos[k + 1] = c.y + n.y * co + bi.y * si; pos[k + 2] = c.z + n.z * co + bi.z * si; }
        c.addScaledVector(d, len / NS);
      }
    }
    g.attributes.position.needsUpdate = true; g.computeVertexNormals();
  };
  return mesh;
}

export async function createEye({ R = .55 } = {}) {
  const loader = new THREE.TextureLoader(), load = (n, wrap = true) => loader.loadAsync(new URL(`../../assets/tex/occhio/${n}.webp`, import.meta.url).href)
    .then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; });
  const [carne, sclera, iride] = await Promise.all([load('carne'), load('sclera'), load('iride', false)]);

  const group = new THREE.Group(); group.name = 'occhio-3d';
  const U = { uPupil: { value: 1 }, uGlow: { value: .1 } };
  const eye = ball(R, { sclera, iride }, U); group.add(eye);
  const skin = flesh(carne, .9 / R * .55, [.56, .44, .43], .12), head = shell(R, skin); group.add(head);
  const red = flesh(carne, 1.6, [.6, .3, .27], .25);

  const H = (i) => { const x = Math.sin(i * 127.1) * 43758.5; return x - Math.floor(x); };   // caso ripetibile
  // la criniera: tronchi dalla nuca, rivolti all'indietro, con due rami ciascuno
  const specs = [], N = 17;
  for (let i = 0; i < N; i++) {
    const ph = i * 2.39996, th = 2.0 + .95 * Math.sqrt((i + .5) / N) * (i % 2 ? 1 : .75);
    const at = V(Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)).multiplyScalar(R * 1.25);
    const dir = V(at.x * .55 / R, at.y * .35 / R - .05, -1).normalize(), len = R * (1.7 + 1.7 * H(i + 80) + 1.3 * Math.max(0, -Math.sin(ph))), radius = R * (.085 + .09 * H(i + 90));
    const trunk = { root: (o) => o.copy(at), dir, len, radius, phase: i * 1.9, droop: .08 + 1.1 * Math.max(0, -Math.sin(ph)), NS: 24, NR: 8 };
    specs.push(trunk);
    for (let k = 0; k < 2; k++) {
      const s = 6 + Math.round(8 * H(i * 3 + k)), side = V(H(i + k * 7) - .5, H(i + k * 11) - .5, -.55).normalize();
      specs.push({ root: (o) => o.copy(trunk.path[s]), dir: side, len: len * .42, radius: radius * (1 - s / 24) * .75, phase: i * 2.7 + k * 4, droop: .2, NS: 14, NR: 6 });
    }
  }
  const hair = mane(red, specs); group.add(hair); hair.userData.set(0, 1);

  let open = 1, shown = 1, blink = 2.5, dart = 1; const look = { x: 0, y: 0 }, off = { x: 0, y: 0 }, tmp = V();
  return {
    group, R,
    // move, t: la mossa e da quando; k: 0..1 lo slancio dell'attacco
    update(dt, { clock, camera, move = 'idle', t = 0, k = 0, going = false, lid = null, blinks = true }) {
      if (blinks || blink < 0) blink -= dt; if (blink < -.24) blink = 2 + Math.random() * 4;
      const shut = blink < 0 ? Math.sin(-blink / .24 * Math.PI) : 0;
      let want = 1 + .16 * k;
      if (move === 'hit') want = .12 + .7 * smoothstep(t, .25, .75);
      if (move === 'parry') want = .25;
      if (move === 'death') want = 1 - smoothstep(t, .2, 1.5);
      if (lid !== null) want = lid;
      open += (want - open) * Math.min(1, dt * (lid !== null ? 6 : 14));
      const o = clamp(open * (1 - shut), 0, 1.18); if (Math.abs(o - shown) > .004) head.userData.set(shown = o);
      const pupil = move === 'attack' ? .4 : move === 'hit' ? .5 : move === 'win' ? 2.4 : 1 + .22 * Math.sin(clock * .7);
      U.uPupil.value += (pupil - U.uPupil.value) * Math.min(1, dt * 7);
      U.uGlow.value = move === 'death' ? .1 * (1 - smoothstep(t, .2, 1.8)) : .09 + .03 * Math.sin(clock * 1.3) + .55 * k;
      // lo sguardo: segue chi guarda, con piccoli scatti
      dart -= dt; if (dart < 0) { dart = .5 + Math.random() * 1.8; off.x = (Math.random() - .5) * .26; off.y = (Math.random() - .5) * .14; }
      let yaw = 0, pitch = 0;
      if (camera) { group.updateWorldMatrix(true, false); group.worldToLocal(tmp.copy(camera.position)); if (tmp.z > -.5) { yaw = clamp(Math.atan2(tmp.x, Math.max(.3, tmp.z)), -.36, .36); pitch = clamp(Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z)), -.2, .2); } }
      if (move === 'attack') { yaw = 0; pitch = 0; off.x = off.y = 0; }
      if (move === 'death') pitch = .45;
      const e = Math.min(1, dt * 16); look.x += (yaw + off.x - look.x) * e; look.y += (pitch + off.y - look.y) * e;
      eye.rotation.set(-look.y, look.x, 0, 'YXZ');
      const stir = move === 'death' ? 1 - smoothstep(t, .3, 2) : .8 + 1.0 * k + (going ? .25 : 0), speed = move === 'attack' || move === 'hit' ? 2.2 : 1;
      hair.userData.set(clock * speed, stir);
    },
  };
}
