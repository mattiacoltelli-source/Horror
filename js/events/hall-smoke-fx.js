// FUMO CONDIVISO degli attacchi della sala: tre materie (sbuffi illuminati, filamenti, gusci 3D deformati), tutte animate nello shader da
// poche uniformi. Le geometrie si creano una volta e si riusano: per fotogramma cambiano solo numeri, nessuna allocazione.
// `parts` raccoglie cio' che un attacco possiede, per scalarne la densita' sui telefoni lenti e liberarlo alla fine.
import * as THREE from 'three';
import { TURB_GLSL, getNoiseTexture } from './drain-presence-flow.js';
import { getSmokeAtlas } from './hall-smoke-atlas.js';

export function createFxKit({ low = false } = {}) {
  const atlas = getSmokeAtlas({ low }), noise = getNoiseTexture(), quad = new THREE.PlaneGeometry(1, 1);
  let seed = 424243; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const HEAD = `uniform sampler2D uNoise; uniform float uTime, uT, uOp; ${TURB_GLSL}`;
  const uniforms = (extra = {}) => ({ uNoise: { value: noise }, uAtlas: { value: atlas.texture }, uTime: { value: 0 }, uT: { value: 0 }, uOp: { value: 0 }, ...extra });

  const instanced = (base, count, attrs) => {
    const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
    const s = new Float32Array(count * 4); for (let i = 0; i < s.length; i++) s[i] = rnd();
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4));
    for (const [name, a] of Object.entries(attrs)) g.setAttribute(name, a);
    g.instanceCount = count; return g;
  };
  const material = (u, vs, fs, extra = {}) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, depthTest: true, fog: false, side: THREE.DoubleSide, ...extra });
  const premult = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const mount = (parts, group, mesh, order, count = 0) => { mesh.renderOrder = order; mesh.frustumCulled = false; group.add(mesh); parts.push({ mesh, count }); return mesh; };

  // ---- SBUFFI: billboard con il fumo volumetrico cotto (hall-smoke-atlas.js), brace rossa dall'interno.
  // `motion` e' GLSL che, da aS (0..1 x4) e dalle uniformi, scrive: vec3 p; float size, alpha, heat;
  const PUFF_FS = `uniform sampler2D uAtlas, uNoise; uniform float uTime; varying vec2 vUv; varying float vA, vSeed, vHeat;
    void main() {
      vec2 uv = vUv + (texture2D(uNoise, vUv * .85 + vec2(vSeed * 3.1, vSeed * 7.7 - uTime * .1)).gb - .5) * .2;
      float tile = floor(fract(vSeed * 13.7) * 4.0);
      vec4 s = texture2D(uAtlas, (clamp(uv, .006, .994) + vec2(mod(tile, 2.0), floor(tile * .5))) * .5);
      float n = texture2D(uNoise, uv * 1.9 + vec2(vSeed * 5.0 + uTime * .05, -uTime * .15)).r;
      float a = smoothstep(.04, 1.15, s.a * (.6 + .8 * n)) * min(vA, 1.0) * .86;
      if (a < .004) discard;
      float key = s.r * s.r * .8 + s.r * .2;
      vec3 col = (vec3(.0022, .0023, .003) + vec3(.095, .09, .088) * key + vec3(.045, .045, .052) * s.g) * (.7 + .6 * n);
      col += (vec3(.16, .009, .003) * smoothstep(.4, .85, s.b) * n * n + vec3(.012, .0008, .0005)) * min(vHeat, 1.2);   // brace appena, il fumo resta fumo
      gl_FragColor = vec4(col, a);
      #include <colorspace_fragment>
    }`;
  function puffs(parts, group, u, count, motion, { decl = '', order = 8, attrs = {} } = {}) {
    const vs = `attribute vec4 aS; ${decl} ${HEAD} varying vec2 vUv; varying float vA, vSeed, vHeat;
      void main() {
        vec3 p = vec3(0.0); float size = 0.0, alpha = 0.0, heat = 0.0;
        { ${motion} }
        vec4 mv = modelViewMatrix * vec4(p, 1.0); float depth = -mv.z;
        size = min(size, max(depth, 0.0) * .55);   // mai un quad enorme davanti agli occhi
        float an = aS.w * 6.2832 + uTime * (aS.z - .5) * 1.4, c = cos(an), s = sin(an);
        mv.xy += mat2(c, s, -s, c) * position.xy * size;
        gl_Position = projectionMatrix * mv;
        vUv = uv; vSeed = aS.y; vHeat = heat; vA = alpha * uOp * smoothstep(.25, 1.1, depth);
        if (vA <= .003) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`;
    return mount(parts, group, new THREE.Mesh(instanced(quad, count, attrs), material(u, vs, PUFF_FS)), order, count);
  }

  // ---- FILAMENTI: nastri lungo una curva. `path` e' GLSL che definisce: vec3 flow(float s); void setup(out float head, out float len, out float wd, out float heat, out float alpha)
  const RIB_FS = `uniform sampler2D uNoise; uniform float uTime; varying vec2 vUv; varying float vA, vSeed, vHeat;
    void main() {
      float n = texture2D(uNoise, vec2(vUv.y * 1.8 - uTime * .7 + vSeed * 5.0, vSeed * 3.0 + vUv.x * .3)).r;
      float n2 = texture2D(uNoise, vec2(vUv.y * 4.5 - uTime * 1.5 + vSeed * 9.0, vUv.x * .65 + vSeed)).g;
      float x = abs(vUv.x - .5) * 2.0 + (n - .5) * 1.5 + (n2 - .5) * .8;
      float a = vA * smoothstep(1.0, -.2, x) * smoothstep(.2, .72, n2 * .55 + n * .55);
      if (a < .004) discard;
      vec3 col = mix(vec3(.005, .0052, .0065), vec3(.058, .055, .055), n2 * n2 * 1.6) + vec3(.11, .007, .002) * min(vHeat, 1.2) * n2 * smoothstep(.8, .0, x);
      a *= .7; gl_FragColor = vec4(col * a, a);
      #include <colorspace_fragment>
    }`;
  const strip = new THREE.PlaneGeometry(1, 1, 1, 16);
  function ribbons(parts, group, u, count, path, { decl = '', order = 9, attrs = {} } = {}) {
    const vs = `attribute vec4 aS; ${decl} ${HEAD} varying vec2 vUv; varying float vA, vSeed, vHeat;
      ${path}
      void main() {
        float head = 0.0, len = .6, wd = .05, heat = 0.0, alpha = 0.0; setup(head, len, wd, heat, alpha);
        vUv = uv; vSeed = aS.y; vHeat = heat; vA = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        if (head <= 0.0 || head >= 1.0 || alpha * uOp <= .003) return;
        float a = uv.y, s = clamp(head * (1.0 + len) - a * len, 0.0, 1.0);
        vec3 p = flow(s), ahead = flow(min(s + .02, 1.0)) - flow(max(s - .02, 0.0));
        vec3 wp = (modelMatrix * vec4(p, 1.0)).xyz, side = normalize(cross(mat3(modelMatrix) * ahead, cameraPosition - wp) + vec3(1e-5, 0.0, 0.0));
        wp += side * position.x * wd * smoothstep(0.0, .12, a) * (1.0 - .9 * a);
        vec4 mv = viewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mv;
        vA = alpha * uOp * smoothstep(0.0, .1, s) * (1.0 - smoothstep(.82, 1.0, s)) * smoothstep(.25, 1.1, -mv.z);
      }`;
    return mount(parts, group, new THREE.Mesh(instanced(strip, count, attrs), material(u, vs, RIB_FS, premult)), order, count);
  }

  // ---- GUSCI: superfici 3D vere, deformate dalla turbolenza; fumo a strati, sfrangiato sui bordi, con braci dentro.
  // `shape` e' GLSL che modifica `vec3 p` (coordinate dell'oggetto) e scrive `float heat`. ends: sfuma le due estremita' in x.
  const SHELL_FS = `uniform sampler2D uNoise; uniform float uTime, uOp, uErode, uScale, uEnds; varying vec3 vN, vV, vO, vM; varying float vHeat;
    void main() {
      vec3 q = vM * uScale;   // in metri: il rumore non si stira quando la forma e' larga sette metri
      float n = texture2D(uNoise, (q.xy + q.z * .37) * .4 + vec2(uTime * .07, -uTime * .16)).r, m = texture2D(uNoise, (q.zy + q.x * .61) * .85 + vec2(-uTime * .21, uTime * .09)).g;
      float d = texture2D(uNoise, (q.xy + q.z * .8) * 1.3 + vec2(n, m) * .9 - vec2(uTime * .13, uTime * .24)).b;
      float body = n * .45 + m * .3 + d * .25;
      float f = abs(dot(normalize(vN), normalize(vV)));
      float a = smoothstep(.05, .95, f + (body - .5) * 2.6 - uErode * .5) * smoothstep(.36 + uErode * .1, .66 + uErode * .1, body) * uOp * .8;
      float edge = smoothstep(.3, 1.0, vHeat) * smoothstep(.34, .66, d);
      a = max(a, uOp * edge * .85);   // il filo del colpo si legge sempre
      a *= smoothstep(.3, 1.9, vV.z) * mix(1.0, smoothstep(.5, .32, abs(vO.x) + (m - .5) * .12), uEnds);
      if (a < .006) discard;
      vec3 col = mix(vec3(.0018, .0019, .0023), vec3(.05, .048, .049), pow(1.0 - f, 2.0) * (.35 + body) + max(0.0, d - .55) * .9);
      col += vec3(.17, .008, .004) * smoothstep(.55, .75, d) * (.12 + vHeat);
      col += vec3(.7, .05, .018) * edge * (.35 + body);
      gl_FragColor = vec4(col, a);
      #include <colorspace_fragment>
    }`;
  function shell(parts, group, geometry, u, shape, { erode = 0, scale = 1, order = 7, decl = '', ends = false } = {}) {
    const vs = `${decl} ${HEAD} varying vec3 vN, vV, vO, vM; varying float vHeat;
      void main() {
        vec3 p = position; float heat = 0.0;
        { ${shape} }
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalMatrix * normal; vV = -mv.xyz; vO = position; vM = p * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)); vHeat = heat; gl_Position = projectionMatrix * mv;
      }`;
    const own = { ...u, uOp: { value: 0 }, uErode: { value: erode }, uScale: { value: scale }, uEnds: { value: ends ? 1 : 0 } };   // opacita' propria, il resto condiviso
    return mount(parts, group, new THREE.Mesh(geometry, material(own, vs, SHELL_FS)), order);
  }

  return { atlas, rnd, uniforms, puffs, ribbons, shell, mount, material, premult, quad, strip, dispose() { quad.dispose(); strip.dispose(); atlas.dispose(); } };
}
