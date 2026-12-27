// La volta della cattedrale che si rompe: la stessa superficie dipinta tagliata in lastre irregolari e spesse, che si staccano
// UNA ALLA VOLTA dal centro verso fuori (prima la crepa, poi il pezzo trema, cede e viene tirato su nel cielo), con polvere
// e schegge che cadono. Tutto nello shader: tre disegni, nessun lavoro per fotogramma oltre a un numero (uBreak, 0..1).
import * as THREE from 'three';

const W = 12, BAY = 8, BAYS = 5, THICK = .42;
const SPAN = .66, LIFE = .34;   // i distacchi occupano i primi due terzi dell'apertura; ogni lastra ci mette l'ultimo terzo

export function createVaultBreak({ z0, height, face, stone, lowQuality = false }) {
  const group = new THREE.Group(); group.name = 'volta-che-crolla'; group.visible = false;
  let sd = 4177; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

  // i semi delle lastre, sparsi su tutta la volta
  const cols = 4, rows = 13, seeds = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    seeds.push({ x: -W / 2 + W / cols * (i + .5 + (rnd() - .5) * .9), z: z0 - BAY * BAYS / rows * (j + .5 + (rnd() - .5) * .9), tri: [] });
  }

  // maglia fine con i vertici spostati (bordi frastagliati); ogni triangolo va al seme piu' vicino
  const nx = lowQuality ? 18 : 24, nz = lowQuality ? 12 : 16, dx = W / nx, dz = BAY / nz;
  for (let k = 0; k < BAYS; k++) {
    const zc = z0 - BAY / 2 - BAY * k;
    const vert = (i, j) => {
      const gj = k * nz + (nz - j);   // indice comune alle campate vicine: il bordo condiviso coincide
      const jx = i > 0 && i < nx ? (hash(i, gj) - .5) * dx * .8 : 0, jz = gj > 0 && gj < nz * BAYS ? (hash(gj, i + 57) - .5) * dz * .8 : 0;
      const x = -W / 2 + dx * i + jx, zl = -BAY / 2 + dz * j + jz;
      return { p: [x, height(x, zl), zc + zl], uv: [(x + W / 2) / W, (zl + BAY / 2) / BAY] };
    };
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const a = vert(i, j), b = vert(i + 1, j), c = vert(i + 1, j + 1), d = vert(i, j + 1);
      for (const t of (i + j) % 2 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) {
        const cx = (t[0].p[0] + t[1].p[0] + t[2].p[0]) / 3, cz = (t[0].p[2] + t[1].p[2] + t[2].p[2]) / 3;
        let best = null, bd = 1e9;
        for (const s of seeds) { const q = Math.hypot(cx - s.x, cz - s.z) + .35 * Math.sin(cx * 3.1 + s.z) * Math.sin(cz * 2.7 + s.x); if (q < bd) { bd = q; best = s; } }
        best.tri.push(t);
      }
    }
  }

  // ordine dei distacchi: dal punto sopra di te, verso fuori. Le prime una per volta e rade, poi sempre piu' fitte.
  const list = seeds.filter((s) => s.tri.length);
  const ox = 0, oz = z0 - 15;
  list.forEach((s) => { s.d = Math.hypot((s.x - ox) * 1.5, s.z - oz) + rnd() * 3; });
  list.sort((a, b) => a.d - b.d).forEach((s, i) => { s.delay = SPAN * Math.pow(i / Math.max(1, list.length - 1), .62); });
  const delays = list.map((s) => s.delay);

  const F = { p: [], uv: [], c: [], r: [] }, S = { p: [], uv: [], c: [], r: [] };
  const push = (o, p, uv, c, r) => { o.p.push(...p); o.uv.push(...uv); o.c.push(...c); o.r.push(...r); };
  for (const s of list) {
    const c = [0, 0, 0]; let n = 0;
    for (const t of s.tri) for (const v of t) { c[0] += v.p[0]; c[1] += v.p[1]; c[2] += v.p[2]; n++; }
    c[0] /= n; c[1] /= n; c[2] /= n; s.c = c;
    const r = [s.delay, (rnd() - .5) * 2, (rnd() - .5) * 2, 7 + rnd() * 12];
    const up = (p) => [p[0], p[1] + THICK, p[2]], key = (p) => `${p[0].toFixed(3)},${p[2].toFixed(3)}`;
    const edges = new Map();
    for (const t of s.tri) {
      for (const v of t) push(F, v.p, v.uv, c, r);
      for (const v of t) push(S, up(v.p), [v.p[0] / 3.2, v.p[2] / 3.2], c, r);
      for (let e = 0; e < 3; e++) {
        const a = t[e], b = t[(e + 1) % 3], ka = key(a.p), kb = key(b.p), k = ka < kb ? ka + '|' + kb : kb + '|' + ka;
        if (edges.has(k)) edges.delete(k); else edges.set(k, [a, b]);
      }
    }
    for (const [a, b] of edges.values()) {   // fianchi della lastra: la pietra spaccata
      const u = Math.hypot(b.p[0] - a.p[0], b.p[2] - a.p[2]) / 1.6, u0 = (a.p[0] + a.p[2]) / 1.6, v = THICK / 1.6;
      for (const [p, uv] of [[a.p, [u0, 0]], [b.p, [u0 + u, 0]], [up(b.p), [u0 + u, v]], [a.p, [u0, 0]], [up(b.p), [u0 + u, v]], [up(a.p), [u0, v]]]) push(S, p, uv, c, r);
    }
  }
  const uBreak = { value: 0 }, uScale = { value: 800 };
  const mesh = (o, mat) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2));
    g.setAttribute('aC', new THREE.Float32BufferAttribute(o.c, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(o.r, 4));
    g.computeVertexNormals();
    const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    mat.onBeforeCompile = function (sh, renderer) {
      prev.call(this, sh, renderer);
      sh.uniforms.uBreak = uBreak;
      sh.vertexShader = 'attribute vec3 aC; attribute vec4 aR; uniform float uBreak;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          float u = clamp((uBreak - aR.x) / ${LIFE.toFixed(2)}, 0., 1.);
          float crack = smoothstep(0., .24, u), go = clamp((u - .24) / .76, 0., 1.), g2 = go * go;   // prima cede, poi parte
          float a = crack * .07 * aR.y + g2 * aR.y * 2.6, b = crack * .07 * aR.z + g2 * aR.z * 2.6;
          vec3 q = transformed - aC;
          q.xy = mat2(cos(b), sin(b), -sin(b), cos(b)) * q.xy;
          q.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.yz;
          q *= 1. - smoothstep(.7, 1., u);
          transformed = aC + q;
          transformed.y += -crack * .34 * (1. - go) + g2 * aR.w + sin(u * 120.) * .018 * crack * (1. - go);
          transformed.x += aC.x * g2 * .6;
        }`);
    };
    mat.customProgramCacheKey = () => key + '|crollo';
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; group.add(m); return m;
  };
  mesh(F, face); mesh(S, stone);

  // polvere e schegge che cadono da ogni distacco
  const per = lowQuality ? 9 : 18, P = [], A = [];
  for (const s of list) for (let i = 0; i < per; i++) {
    P.push(s.c[0] + (rnd() - .5) * 2.2, s.c[1] - .1 - rnd() * .4, s.c[2] + (rnd() - .5) * 2.2);
    A.push(s.delay + rnd() * .03, rnd(), i % 6 === 0 ? 1 : 0);
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); pg.setAttribute('aD', new THREE.Float32BufferAttribute(A, 3));
  const dust = new THREE.Points(pg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uBreak, uScale },
    vertexShader: `attribute vec3 aD; uniform float uBreak, uScale; varying float vA, vChip, vSeed;
      void main() {
        float d = clamp((uBreak - aD.x) / .31, 0., 1.), chip = aD.z;
        vec3 p = position; p.y -= d * d * mix(2.5 + 4. * aD.y, 9. + 4. * aD.y, chip); p.x += sin(aD.y * 40.) * d * .7; p.z += cos(aD.y * 31.) * d * .7;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        vA = smoothstep(0., .06, d) * (1. - smoothstep(mix(.3, .75, chip), 1., d)); vChip = chip; vSeed = aD.y;
        gl_PointSize = min(160., mix((.3 + .45 * aD.y) * (1. + 1.6 * d), .07 + .1 * aD.y, chip) * uScale / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA, vChip, vSeed;
      void main() {
        if (vA < .01) discard;
        vec2 q = gl_PointCoord - .5; float r = length(q);
        float wob = .08 * sin(atan(q.y, q.x) * 5. + vSeed * 30.);
        float soft = 1. - smoothstep(.12, .5 + wob, r);
        vec3 col = vChip > .5 ? vec3(.10, .095, .09) : vec3(.25, .235, .22);
        gl_FragColor = vec4(col, vA * (vChip > .5 ? step(r, .36 + wob * 2.) : soft * .2));
      }`,
  }));
  dust.frustumCulled = false; const size = new THREE.Vector2();
  dust.onBeforeRender = (renderer) => { renderer.getDrawingBufferSize(size); uScale.value = size.y * .74; };
  group.add(dust);

  let broken = 0;
  return {
    group,
    // k 0..1; ritorna quante lastre si sono staccate in questo passo (per il suono)
    set(k) {
      uBreak.value = k; group.visible = k > 0;
      let n = 0; while (n < delays.length && k >= delays[n] + LIFE * .24) n++;
      const fresh = Math.max(0, n - broken); broken = n; return fresh;
    },
  };
}
