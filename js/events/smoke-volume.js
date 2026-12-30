// IL CORPO VOLUMETRICO del mostro del tunnel (per ora solo Alice; ?fumo=volume altrove).
// Al posto della massa di cartoline: un ray marching in una scatola attorno alla creatura. La densita' e' una sagoma di ellissoidi
// (le stesse regioni della presenza) piegata da due scale di rumore 3D e mangiata da una terza: volute, buchi e filamenti veri, con
// profondita', ombra propria e un filo di controluce. Legge gli stessi dati della regia (salita, avanzata con il ritardo per altezza,
// scatti, dissoluzione): tempi, distanze e occhi restano quelli. Le cartoline rimangono solo come residui, correnti a terra e ciuffi.
// Il mostro non arriva mai a meno di 5,5 m, quindi occupa poco schermo: per questo il ray marching si puo' fare anche sul telefono.
import * as THREE from 'three';
import { loadSmokeLookTextures } from './smoke-look.js';
import { REGIONS } from './drain-presence-flow.js';

const HN = 20, HSTEP = .12, N = 48;
const f = (v) => v.toFixed(4);

// rumore 3D ripetibile, una volta al caricamento: rgb = tre campi per piegare lo spazio, a = frattale per erodere
export function noise3D() {
  let sd = 8123; const r = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296);
  const data = new Uint8Array(N * N * N * 4), lattice = (n) => Float32Array.from({ length: n * n * n }, r);
  for (let ch = 0; ch < 4; ch++) {
    const octaves = (ch < 3 ? [[6, .72], [12, .28]] : [[6, .5], [12, .32], [24, .18]]).map(([n, w]) => [n, w, lattice(n)]);
    for (const [n, w, g] of octaves) {
      const I = new Int32Array(N), J = new Int32Array(N), S = new Float32Array(N);
      for (let x = 0; x < N; x++) { const u = x / N * n, i = Math.floor(u), t = u - i; I[x] = i % n; J[x] = (i + 1) % n; S[x] = t * t * (3 - 2 * t); }
      let o = ch;
      for (let z = 0; z < N; z++) { const a = I[z] * n * n, b = J[z] * n * n, sz = S[z];
        for (let y = 0; y < N; y++) { const c = I[y] * n, d = J[y] * n, sy = S[y];
          for (let x = 0; x < N; x++, o += 4) { const i = I[x], j = J[x], sx = S[x];
            const p = g[a + c + i] + (g[a + c + j] - g[a + c + i]) * sx, q = g[a + d + i] + (g[a + d + j] - g[a + d + i]) * sx;
            const u = g[b + c + i] + (g[b + c + j] - g[b + c + i]) * sx, v = g[b + d + i] + (g[b + d + j] - g[b + d + i]) * sx;
            const lo = p + (q - p) * sy, hi = u + (v - u) * sy;
            data[o] += Math.round((lo + (hi - lo) * sz) * w * 255);
          } } }
    }
  }
  const t = new THREE.Data3DTexture(data, N, N, N); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.name = 'rumore-fumo-3d'; t.needsUpdate = true; return t;
}

// le regioni della sagoma (in pixel del disegno originale) diventano ellissoidi in metri
const BODY = REGIONS.map(([cx, cy, rx, ry, a]) => {
  const x = (cx - 360) * .01, y = (303 - cy) * .01, c = Math.cos(a), s = Math.sin(a), RX = Math.max(.1, rx * .0074), RY = Math.max(.1, ry * .0078), RZ = Math.min(.24, Math.max(.11, Math.min(RX, RY) * .9));
  return `d = smin(d, ell(q - vec3(${f(x)}, ${f(y)}, 0.), vec2(${f(c)}, ${f(s)}), vec3(${f(RX)}, ${f(RY)}, ${f(RZ)})), .16);`;
}).join('\n  ');

const VERT = `uniform vec3 uMin, uMax; varying vec3 vP;
  #include <fog_pars_vertex>
  void main() {
    vP = mix(uMin, uMax, position + .5);
    vec4 mvPosition = modelViewMatrix * vec4(vP, 1.0); gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const FRAG = `precision highp sampler3D;
  uniform sampler3D uN; uniform sampler2D uVein; uniform vec3 uMin, uMax, uEye; uniform float uTime, uForm, uDis, uLoose, uSpeed, uLat, uFrac, uW;
  uniform float uHist[${HN}]; varying vec3 vP;
  #include <fog_pars_fragment>
  float hist(float age) {
    if (age <= uFrac) return mix(uHist[0], uHist[1], age / max(uFrac, 0.0001));
    float u = min((age - uFrac) / ${f(HSTEP)} + 1.0, ${HN - 1}.0 - 0.001); int i = int(floor(u)); return mix(uHist[i], uHist[i + 1], fract(u));
  }
  float smin(float a, float b, float k) { float h = clamp(.5 + .5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
  float ell(vec3 p, vec2 r, vec3 R) { vec3 q = vec3(p.x * r.x - p.y * r.y, p.x * r.y + p.y * r.x, p.z) / R; return (length(q) - 1.0) * min(R.x, min(R.y, R.z)); }
  float shape(vec3 q) {
    float d = 9.0;
  ${BODY}
    return d;
  }
  // densita' in un punto; body = punto nello spazio del corpo (per le vene). fine = 0: versione economica, per l'ombra
  float density(vec3 p, float fine, out vec3 body) {
    float t = uTime, h = clamp(p.y / 2.1, 0.0, 1.0);
    vec3 q = p - vec3(uLat, 0.0, hist(h * .38));        // i piedi guidano, busto e testa restano indietro
    body = q;
    float rough = length(q.xz * vec2(.8, 1.0)) - 1.15; if (rough > 0.0) return 0.0;
    vec3 n1 = texture(uN, q * vec3(.34, .26, .34) + vec3(t * .013, -t * .047, t * .019)).rgb - .5;   // grandi volute che salgono
    vec3 w = q + n1 * (.46 + .3 * uLoose);
    vec3 n2 = texture(uN, w * .92 + n1 * .5 + vec3(-t * .043, -t * .093, t * .031)).rgb - .5;          // vortici dentro le volute
    w += n2 * (.24 + .2 * uLoose);
    body = q + n2 * .12;
    float br = 1.0 + .06 * sin(t * .9 + q.y * 2.4) + .05 * sin(t * .53 - q.y * 4.1);                   // si gonfia e si comprime
    float d = shape(vec3(w.x / br, w.y, w.z / br));
    if (d > .34) return 0.0;
    float n = fine > .5 ? texture(uN, w * 2.05 + n2 * .9 + vec3(t * .06, -t * .19, t * .05)).a : .5;
    float dens = smoothstep(.13, -.13, d + (n - .5) * .85);
    // filamenti: creste sottili del rumore appena fuori dal corpo, che si staccano e rientrano
    float ridge = 1.0 - abs(2.0 * n - 1.0); ridge *= ridge; ridge *= ridge;
    dens += ridge * ridge * smoothstep(.34, .04, d) * smoothstep(-.1, .06, d) * .55 * fine;
    dens *= mix(1.0, 2.3, smoothstep(.0, -.2, d)) * mix(.45, 1.25, smoothstep(.3, .72, n));            // nucleo nero, vuoti e addensamenti
    dens *= smoothstep(uDis * 1.6 - .35, uDis * 1.6, n2.x + .5 + (1.0 - h) * .25 + (n - .5) * .5);      // si scioglie: la testa per prima
    dens *= smoothstep(1.13, .82, abs(p.x - uLat) + n1.x * .3) * smoothstep(2.6, 2.25, p.y + n1.z * .35);   // mai un bordo dritto: sfuma prima della scatola
    float top = uForm * 3.2; dens *= smoothstep(top, top - .5, p.y + n1.y * .5) * smoothstep(.0, .07, p.y);
    return dens;
  }
  void main() {
    vec3 ro = uEye, rd = normalize(vP - ro), inv = 1.0 / rd, a0 = (uMin - ro) * inv, a1 = (uMax - ro) * inv;
    vec3 lo = min(a0, a1), hi = max(a0, a1);
    float t0 = max(0.0, max(lo.x, max(lo.y, lo.z))), t1 = min(hi.x, min(hi.y, hi.z));
    if (t1 <= t0) discard;
    float step_ = max((t1 - t0) / float(STEPS), .03), j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    vec3 L = normalize(vec3(-.4, .72, -.55)), C = vec3(0.0), body, scratch, vb = vec3(0.0);
    float T = 1.0, vT = 0.0, got = 0.0, fwd = max(0.0, dot(rd, L)), phase = .45 + 1.4 * fwd * fwd;
    float t = t0 + step_ * (.25 + .5 * j);
    for (int i = 0; i < STEPS; i++) {
      if (t > t1 || T < .03) break;
      vec3 p = ro + rd * t; float d = density(p, 1.0, body);
      if (got < .5 && body.z * rd.z > 0.0) { got = 1.0; vb = body; vT = T; }             // il raggio attraversa il centro del corpo: li' stanno le vene
      if (d > .004) {
        float a = 1.0 - exp(-d * step_ * 13.0);
        float s = exp(-density(p + L * .17, 0.0, scratch) * 2.4);                        // ombra propria: un solo campione verso la luce
        float thin = 1.0 - clamp(d * .8, 0.0, 1.0);
        vec3 col = vec3(.0022, .0026, .0036) + vec3(.085, .105, .14) * s * s * s * phase * (.12 + 1.6 * thin * thin) + vec3(.007, .008, .012) * thin
          + vec3(.02, .006, .004) * smoothstep(.9, .0, p.y);                              // un riflesso caldo in basso, dalla grata
        C += T * a * col; T *= 1.0 - a;
      }
      t += step_;
    }
    float A = (1.0 - T) * uW; if (A < .004) discard;
    vec3 col = C / max(1.0 - T, .001);
    // venature: stessa rete, stessi tempi e stessi colori di prima, lette nel centro del volume
    vec3 vcol = vec3(0.0); float vk = 0.0, vn = smoothstep(.9, 1.0, uForm) * (1.0 - smoothstep(.0, .25, uDis));
    vec2 vu = vec2((vb.x + .8) / 1.6, vb.y / 2.1);
    vec3 vt = texture(uVein, vu).rgb; float dm = vt.r * .1333;
    float pw = length(fwidth(vb.xy));
    if (got > .5 && vn > .004 && dm < .05 && vu.x > 0.0 && vu.x < 1.0 && vu.y > 0.0 && vu.y < 1.0) {
      float s = vt.g, fk = floor(vt.b * 7.0 + .5), time = uTime;
      float per = 9.0 + 1.3 * fk + .6 * sin(fk * 2.1), act = smoothstep(.68, .92, .5 + .5 * cos(6.2832 * time / per + fk * .7854 + .6));
      float hw = max(.0055 * (1.0 - .45 * s), .68 * min(pw, .012)), aa = max(.0023, .3 * min(pw, .012)), cover = 1.0 - smoothstep(hw - aa, hw + aa, dm);
      float zv = .26 * sin(fk * 2.9 + 1.0) + .2 * sin(s * 6.0 + fk * 1.7), dz = zv / .55;
      float ends = smoothstep(.08, .25, vb.y) * (1.0 - smoothstep(1.98, 2.06, vb.y));
      float run = fract(time * (.1 + .012 * fk) - s * 1.7 + fk * .37), pk = smoothstep(0.0, .06, run) * pow(1.0 - run, 3.0);
      float irr = (.65 + .35 * sin(vb.y * 29.0 + vb.x * 17.0 + fk * 5.3 + time * .4)) * (.74 + .26 * pow(.5 + .5 * sin(time * 2.7 - s * 7.0 + fk * 1.9), 2.0));
      float ci = act * exp(-dz * dz) * irr * (.3 + .7 * pk) * (1.0 - .55 * s);
      vec3 hot = mix(vec3(.93, .34, .08), vec3(1.0, .42, .1), smoothstep(.1, .6, ci * 1.4));
      vcol = min(hot * ci * 1.35, vec3(1.0)); vk = clamp(ci * cover * 3.0 * smoothstep(.1, .45, A) * ends * vn, 0.0, .92) * mix(.35, 1.0, vT);
    }
    gl_FragColor = vec4(col, A);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vcol, vk);
    #include <fog_fragment>
  }`;

export async function installSmokeVolume(drain, { low = false } = {}) {
  const cloud = drain?.group?.getObjectByName('fumo-istanzato');
  if (!cloud || drain.volume || drain.engine !== 'flow-2') return drain;
  const tex = await loadSmokeLookTextures(); if (!tex) return drain;
  // il nuovo aspetto delle cartoline arriva da solo (portal-eyes.js): si aspetta, cosi' lo shader si ritocca una volta e prima della compilazione
  for (let i = 0; i < 100 && !drain.smokeLook; i++) await new Promise((r) => setTimeout(r, 50));
  const m = cloud.material, mark = '#include <fog_vertex>';
  if (!m.vertexShader.includes(mark)) return drain;
  const wisp = { value: 1 }, veins = { value: 1 };
  m.uniforms.uWisp = wisp; m.uniforms.uVeinK = veins;
  m.vertexShader = 'uniform float uWisp, uVeinK;\n' + m.vertexShader.replace(mark, `vAlpha *= kind < .5 ? uWisp : 1.0;${m.fragmentShader.includes('vVn') ? ' vVn *= uVeinK;' : ''}\n        ${mark}`);
  m.needsUpdate = true;

  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uForm: { value: 0 }, uDis: { value: 0 }, uLoose: { value: 0 }, uSpeed: { value: 0 }, uLat: { value: 0 }, uFrac: { value: 0 }, uW: { value: 0 } }]);
  Object.assign(uniforms, { uN: { value: noise3D() }, uVein: { value: tex.veins }, uHist: m.uniforms.uHist, uMin: { value: new THREE.Vector3(-1, 0, -1) }, uMax: { value: new THREE.Vector3(1, 2.6, 1) }, uEye: { value: new THREE.Vector3() } });
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: true, defines: { STEPS: low ? 26 : 44 } });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material); mesh.name = 'fumo-volume'; mesh.frustumCulled = false; mesh.renderOrder = -.5;   // dopo gli occhi originali, prima delle cartoline
  mesh.onBeforeRender = (renderer, scene, camera) => { uniforms.uEye.value.setFromMatrixPosition(camera.matrixWorld).sub(drain.group.position); };
  drain.group.add(mesh); drain.volume = mesh;

  const U = m.uniforms, update = drain.update;
  drain.update = (dt) => {
    update(dt);
    if (!drain.group.visible) return;
    const form = U.uForm.value, k = Math.max(0, Math.min(1, (form - .4) / .6)), w = k * k * (3 - 2 * k);   // salendo dalla grata restano le cartoline, poi subentra il volume
    wisp.value = 1 - .8 * w; veins.value = 1 - w;
    uniforms.uW.value = w; uniforms.uForm.value = form; uniforms.uDis.value = U.uDissolve.value; uniforms.uLoose.value = U.uLoose.value;
    uniforms.uSpeed.value = U.uSpeed.value; uniforms.uLat.value = U.uLat.value; uniforms.uFrac.value = U.uFrac.value; uniforms.uTime.value = U.uTime.value;
    const h = U.uHist.value; let a = h[0], b = h[0]; for (let i = 1; i < 6; i++) { a = Math.min(a, h[i]); b = Math.max(b, h[i]); }
    const x = U.uLat.value, off = drain.group.position.x;
    uniforms.uMin.value.set(Math.max(-1.45 - off, x - 1.15), .01, a - .85);
    uniforms.uMax.value.set(Math.min(1.45 - off, x + 1.15), 2.6, b + .85);
    mesh.visible = w > .001;
  };
  return drain;
}
