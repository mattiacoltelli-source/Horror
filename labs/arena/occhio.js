// L'OCCHIO dell'arena, in 3D: bulbo con cornea sporgente, iride di brace con la pupilla a fessura, palpebre di carne che battono,
// spine d'osso sul bordo dell'orbita e un fascio di nervi che si contorce dietro. Guarda in +Z, centrato nell'origine, raggio del bulbo R.
import * as THREE from 'three';

const { clamp, lerp, smoothstep } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const NOISE = `
float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ return .55 * n3(p) + .28 * n3(p * 2.13) + .17 * n3(p * 4.41); }
`;
// materiale standard con colore (e luce propria) calcolati dal punto dell'oggetto
function painted(params, head, color, emissive = '', uniforms = {}) {
  const m = new THREE.MeshPhysicalMaterial(params);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = 'varying vec3 vP; varying vec3 vEye;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - position;');
    s.fragmentShader = 'varying vec3 vP; varying vec3 vEye;\n' + NOISE + head + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + color)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + emissive);
  };
  m.customProgramCacheKey = () => color;
  return m;
}

// ---- il bulbo: sclera venata, iride fonda (parallasse) con fibre di brace, pupilla a fessura che si stringe ----
function ball(R, U) {
  const g = new THREE.SphereGeometry(R, 96, 72).rotateX(Math.PI / 2), p = g.attributes.position, v = V();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + .085 * smoothstep(v.z / R, .80, 1); p.setXYZ(i, v.x * k, v.y * k, v.z * k); }   // la cornea sporge
  g.computeVertexNormals();
  const mat = painted({ roughness: .22, metalness: 0, clearcoat: 1, clearcoatRoughness: .04 }, 'uniform float uPupil, uTime, uGlow; vec3 gGlow;\n', `
    vec3 d = normalize(vP), v = normalize(vEye);
    float front = smoothstep(.55, .75, d.z);
    // sclera: avorio malato, piu' scura e rossa verso il fondo, con vene ramificate che vanno verso l'iride
    vec3 w = d * 3.2 + vec3(fbm(d * 4.), fbm(d * 4. + 7.), fbm(d * 4. + 13.)) * 1.4;
    float vein = pow(1. - abs(n3(w * 1.7) * 2. - 1.), 14.) + .7 * pow(1. - abs(n3(w * 4.3) * 2. - 1.), 18.);
    float back = smoothstep(.85, -.2, d.z);
    vec3 col = mix(vec3(.56, .45, .36), vec3(.20, .045, .035), back);
    col *= .8 + .35 * fbm(d * 9.);
    col = mix(col, vec3(.22, .006, .008), clamp(vein * (.55 + back), 0., 1.) * (1. - smoothstep(.80, .87, d.z)));
    // iride: il punto e' preso un po' dentro il bulbo, secondo da dove si guarda
    vec2 q = d.xy - v.xy / max(.45, v.z) * .10 * front;
    float r = length(q) / .52, a = atan(q.y, q.x);
    float fib = fbm(vec3(cos(a) * 14., sin(a) * 14., r * 2.6 - fbm(vec3(q * 9., 1.)) * 1.5));
    float fine = n3(vec3(cos(a) * 46., sin(a) * 46., r * 5.));
    vec3 iris = mix(vec3(1.0, .50, .03), vec3(.62, .07, .0), smoothstep(.25, .8, r));
    iris *= .25 + 1.5 * smoothstep(.34, .72, fib) + .5 * smoothstep(.6, .9, fine);
    iris = mix(iris, vec3(.05, .004, .0), smoothstep(.76, .99, r));
    // fessura verticale dal bordo frastagliato
    float slit = length(q / vec2(uPupil * .30, .41)) + (fbm(vec3(q * 30., 2.)) - .5) * .28;
    float pup = 1. - smoothstep(.90, 1.04, slit);
    float inIris = (1. - smoothstep(.97, 1.04, r)) * step(0., d.z);
    gGlow = iris * inIris * (1. - pup) * (uGlow + .12 * sin(uTime * 2.3 + r * 9.)) + vec3(1., .45, .05) * exp(-pow((slit - 1.1) / .09, 2.)) * inIris * .5 * uGlow;
    col = mix(col, iris * .5, inIris);
    col = mix(col, vec3(0.), pup * inIris);
    col *= 1. - .55 * exp(-pow((r - 1.04) / .05, 2.)) * front;
    diffuseColor.rgb = col;`, 'totalEmissiveRadiance += gGlow;', U);
  const m = new THREE.Mesh(g, mat); m.name = 'bulbo';
  return m;
}

const FLESH = `
  float big = fbm(vP * 4.5), fine = fbm(vP * 19.);
  float fold = pow(1. - abs(n3(vP * vec3(5., 13., 5.) + big * 2.) * 2. - 1.), 6.);
  vec3 skin = mix(vec3(.12, .028, .040), vec3(.33, .13, .11), smoothstep(.32, .72, big));
  skin = mix(skin, vec3(.045, .008, .018), fold * .75);
  diffuseColor.rgb = skin * (.65 + .7 * fine) * vColor.rgb;`;
const flesh = () => painted({ roughness: .48, clearcoat: .55, clearcoatRoughness: .3, vertexColors: true, side: THREE.DoubleSide }, '', FLESH);

// ---- una palpebra: dal margine sul bulbo (si apre e si chiude) al bordo fisso dell'orbita, con la piega ----
function lid(R, side, mat) {
  const NU = 56, NV = 14, pos = new Float32Array((NU + 1) * (NV + 1) * 3), col = new Float32Array(pos.length), idx = [];
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { const c = j === 0 ? [1.9, .55, .55] : j === 1 ? [1.5, .7, .7] : j > NV - 3 ? [.45, .4, .45] : [1, 1, 1]; col.set(c, (i * (NV + 1) + j) * 3); }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false;
  const margin = (u, open, out) => {   // u: da un angolo all'altro
    const az = lerp(-1.22, 1.22, u), s = Math.pow(Math.sin(Math.PI * u), .75);
    const el = side * s * lerp(-.02, side > 0 ? .62 : .50, open) + (u - .5) * .10;
    const r = R * (1.085 + .035 * s);
    return out.set(Math.sin(az) * Math.cos(el) * r, Math.sin(el) * r, Math.cos(az) * Math.cos(el) * r);
  };
  const a = V(), b = V(), p = V();
  mesh.userData.set = (open) => {
    for (let i = 0; i <= NU; i++) {
      const u = i / NU, th = Math.PI * (1 - u), s = Math.sin(th);
      margin(u, open, a);
      b.set(Math.cos(th) * R * 1.30, side * s * R * 1.14 + (u - .5) * .10 * R, R * (.30 - .12 * Math.abs(Math.cos(th))));
      for (let j = 0; j <= NV; j++) {
        const t = j / NV;
        p.copy(a).lerp(b, t);
        const bulge = Math.sin(Math.PI * Math.min(1, t * 1.15));
        const len = p.length(), want = R * (1.10 + .13 * bulge + .045 * Math.sin(t * 15) * bulge + .025 * Math.sin(u * 31 + side * 2) * t);
        if (len < want) p.multiplyScalar(want / len);
        if (j === 0) p.copy(a).multiplyScalar(.965);
        if (j === NV) p.z -= .12 * R;
        pos.set([p.x, p.y, p.z], (i * (NV + 1) + j) * 3);
      }
    }
    g.attributes.position.needsUpdate = true; g.computeVertexNormals();
  };
  mesh.userData.margin = margin; mesh.userData.set(1);
  return mesh;
}

// ---- un nervo: tubo che si assottiglia e ondeggia ----
function nerve(R, mat, { root, dir, len, radius, phase, droop }) {
  const NS = 26, NR = 9, pos = new Float32Array((NS + 1) * (NR + 1) * 3), col = new Float32Array(pos.length).fill(1), idx = [];
  for (let i = 0; i < NS; i++) for (let j = 0; j < NR; j++) { const a = i * (NR + 1) + j, b = a + NR + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false;
  const c = V(), d = V(), n = V(), bi = V(), UP = V(0, 1, 0);
  mesh.userData.set = (t, stir) => {
    c.copy(root);
    for (let i = 0; i <= NS; i++) {
      const s = i / NS;
      d.copy(dir);
      d.x += Math.sin(t * 1.7 - s * 6 + phase) * .85 * s * stir; d.y += Math.cos(t * 1.3 - s * 5 + phase * 2) * .6 * s * stir - droop * s * 1.5;
      d.normalize();
      n.crossVectors(d, Math.abs(d.y) > .93 ? V(1, 0, 0) : UP).normalize(); bi.crossVectors(d, n);
      const r = radius * Math.pow(1 - s, .85) * (1 + .18 * Math.sin(s * 34 + phase)) + .006;
      for (let j = 0; j <= NR; j++) { const q = j / NR * Math.PI * 2, k = (i * (NR + 1) + j) * 3; pos[k] = c.x + (n.x * Math.cos(q) + bi.x * Math.sin(q)) * r; pos[k + 1] = c.y + (n.y * Math.cos(q) + bi.y * Math.sin(q)) * r; pos[k + 2] = c.z + (n.z * Math.cos(q) + bi.z * Math.sin(q)) * r; }
      c.addScaledVector(d, len / NS);
    }
    g.attributes.position.needsUpdate = true; g.computeVertexNormals();
  };
  mesh.userData.set(0, 1);
  return mesh;
}

export function createEye({ R = .62 } = {}) {
  const group = new THREE.Group(); group.name = 'occhio-3d';
  const U = { uPupil: { value: .45 }, uTime: { value: 0 }, uGlow: { value: .75 } };
  const eye = ball(R, U); group.add(eye);
  const skin = flesh(), lids = [lid(R, 1, skin), lid(R, -1, skin)]; group.add(...lids);
  // l'orbita: un anello di carne a grumi che chiude il raccordo, e il sacco dietro
  const collar = (geo, place) => { const p = geo.attributes.position, v = V(), c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + .07 * Math.sin(v.x * 17 + v.y * 9) * Math.sin(v.y * 21 - v.z * 13) + .05 * Math.sin(v.z * 27 + v.x * 11); v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z); c.set([1, 1, 1], i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); geo.computeVertexNormals(); const m = new THREE.Mesh(geo, skin); place(m); group.add(m); return m; };
  collar(new THREE.TorusGeometry(R * 1.22, R * .17, 16, 72), (m) => { m.scale.set(1.04, .93, 1); m.position.z = R * .13; });
  collar(new THREE.SphereGeometry(R * 1.2, 56, 36, 0, Math.PI * 2, Math.PI * .5, Math.PI * .5).rotateX(Math.PI / 2), (m) => { m.scale.set(1.04, .93, .95); m.position.z = R * .14; });
  // spine d'osso intorno all'orbita
  const bone = new THREE.MeshStandardMaterial({ color: 0x8d7b62, roughness: .55 }), spine = new THREE.ConeGeometry(1, 1, 7).translate(0, .5, 0);
  for (let i = 0; i < 19; i++) {
    const a = i / 19 * Math.PI * 2 + .13, big = Math.sin(a) > .2 ? 1 : .6, m = new THREE.Mesh(spine, bone);
    const out = V(Math.cos(a) * .9, Math.sin(a) * .9, -.35 + .2 * Math.sin(i * 7)).normalize();
    m.position.set(Math.cos(a) * R * 1.3, Math.sin(a) * R * 1.17, R * .08); m.quaternion.setFromUnitVectors(V(0, 1, 0), out);
    m.scale.set(R * .055 * big, R * (.25 + .22 * Math.abs(Math.sin(i * 4.7))) * big, R * .055 * big); group.add(m);
  }
  // i nervi
  const nerves = Array.from({ length: 13 }, (_, i) => {
    const a = i / 13 * Math.PI * 2, rr = i % 3 ? .75 : .3, root = V(Math.cos(a) * R * rr, Math.sin(a) * R * rr * .8, -R * (.95 - rr * .35));
    return nerve(R, skin, { root, dir: V(Math.cos(a) * .55, Math.sin(a) * .35 - .1, -.8).normalize(), len: R * (1.7 + 1.5 * Math.abs(Math.sin(i * 2.9))), radius: R * (i % 3 ? .10 : .16), phase: i * 1.9, droop: .35 + .3 * Math.sin(i * 1.3) ** 2 });
  });
  group.add(...nerves);
  group.traverse((m) => { if (m.isMesh) m.castShadow = true; });

  let open = 1, blink = 2.5, dart = 1, pupil = .45; const look = { x: 0, y: 0 }, off = { x: 0, y: 0 }, tmp = V();
  return {
    group, R,
    // move, t: la mossa e da quando; k: 0..1 lo slancio dell'attacco
    update(dt, { clock, camera, move = 'idle', t = 0, k = 0, going = false }) {
      U.uTime.value = clock;
      blink -= dt; if (blink < -.22) blink = 2 + Math.random() * 4;
      const shut = blink < 0 ? Math.sin(-blink / .22 * Math.PI) : 0;
      let want = 1 + .22 * k;
      if (move === 'hit') want = .12 + .7 * smoothstep(t, .25, .75);
      if (move === 'parry') want = .3;
      if (move === 'death') want = 1 - smoothstep(t, .2, 1.5);
      open += (want - open) * Math.min(1, dt * 14);
      const o = clamp(open * (1 - shut), 0, 1.25); for (const l of lids) l.userData.set(o);
      pupil += ((move === 'attack' ? .16 : move === 'hit' ? .2 : move === 'win' ? 1 : .46 + .1 * Math.sin(clock * .7)) - pupil) * Math.min(1, dt * 7); U.uPupil.value = pupil;
      U.uGlow.value = move === 'death' ? .75 * (1 - smoothstep(t, .2, 1.8)) : .7 + .8 * k;
      // lo sguardo: segue chi guarda, con piccoli scatti
      dart -= dt; if (dart < 0) { dart = .5 + Math.random() * 1.8; off.x = (Math.random() - .5) * .3; off.y = (Math.random() - .5) * .18; }
      let yaw = 0, pitch = 0;
      if (camera) { group.updateWorldMatrix(true, false); group.worldToLocal(tmp.copy(camera.position)); if (tmp.z > -.5) { yaw = clamp(Math.atan2(tmp.x, Math.max(.3, tmp.z)), -.42, .42); pitch = clamp(Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z)), -.24, .24); } }
      if (move === 'attack') { yaw = 0; pitch = 0; off.x = off.y = 0; }
      if (move === 'death') { pitch = .5; }
      const e = Math.min(1, dt * 16); look.x += (yaw + off.x - look.x) * e; look.y += (pitch + off.y - look.y) * e;
      eye.rotation.set(-look.y, look.x, 0, 'YXZ');
      const stir = move === 'death' ? 1 - smoothstep(t, .3, 2) : 1 + 1.2 * k + (going ? .35 : 0), speed = move === 'attack' || move === 'hit' ? 2.2 : 1;
      for (const n of nerves) n.userData.set(clock * speed, stir);
    },
  };
}
