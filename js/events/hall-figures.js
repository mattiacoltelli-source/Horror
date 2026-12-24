// SALA DELLA FOLLA — figure intere di fumo (solo versione Alice), al posto dei tre volti con le corna.
// Sette figure in un'unica immagine (portal-figures.webp, 4 x 2 tessere, la luminosita' e' la trasparenza), stese sui mostri.
// Restano quelli della folla: colore e luminosita' (stessa formula dei volti), occhi colorati con le crepe (spostati nelle
// orbite di ogni figura) e il fumo a particelle con i capillari, che qui e' un velo piu' leggero davanti alla figura.

// per ogni tessera: dx = centro degli occhi rispetto alla mezzeria (frazione della larghezza), ey = altezza degli occhi
// (frazione dal basso), hs = mezza distanza tra le orbite (frazione della larghezza), ang = inclinazione (gradi);
// flip = di quanto girare gli occhi a texture (180 = testa rovesciata)
const TILES = [
  { dx: 0, ey: .758, hs: .0264, ang: 0 },                  // 0 costole aperte
  { dx: .151, ey: .793, hs: .0497, ang: 32, flip: 180 },   // 1 testa rovesciata
  { dx: -.120, ey: .744, hs: .0525, ang: 16 },             // 2 incappucciato
  { dx: .005, ey: .722, hs: .0481, ang: 0 },               // 3 corno spezzato
  { dx: .043, ey: .835, hs: .0323, ang: -18 },             // 4 sei braccia
  { dx: .001, ey: .723, hs: .0355, ang: 0 },               // 5 guardiano
  { dx: 0, ey: .720, hs: .0421, ang: 0 },                  // 6 due corna
];
// chi e' chi: [tessera, specchiata]; i grandi (il primo e' il guardiano) e i medi, in ordine di creazione
const HERO = [[5, false], [0, false], [4, false]];
const MID = [[6, false], [1, false], [2, false], [3, false], [4, true], [0, true], [6, true], [3, true]];
export const BODY_SMOKE = .42;   // quanto resta del fumo a particelle davanti a una figura formata (le venature restano piene)

const swap = (src, a, b) => { if (!src.includes(a)) throw new Error('hall figures patch: ' + a.slice(0, 48)); return src.replace(a, b); };

export function figureLayout(creatures, rows) {
  const eyes = new Float32Array(rows * 4), tile = new Float32Array(rows * 2);   // per riga: (dx, ey, hs, ang) e (tessera, specchiata)
  let mid = 0, hero = 0;
  for (const c of creatures) {
    if (c.tier === 0) continue;
    const [t, m] = c.tier === 2 ? HERO[hero++ % HERO.length] : MID[mid++ % MID.length], T = TILES[t], s = m ? -1 : 1;
    eyes.set([T.dx * s, T.ey, T.hs, (T.ang * s + (T.flip || 0)) * Math.PI / 180], c.i * 4);
    tile.set([t, m ? 1 : 0], c.i * 2);
  }
  const vec = Array.from({ length: rows }, (_, i) => ({ x: eyes[i * 4], y: eyes[i * 4 + 1], z: eyes[i * 4 + 2], w: eyes[i * 4 + 3] }));
  return { eyes: vec, tile };
}

// altezza e larghezza della figura (metri): l'altezza e' quella che porta gli occhi dove gia' erano (1,91 volte la scala del corpo)
const SIZE_GLSL = `vec2 figSize(float sy, float sx, float ey, float dist) {
        float H = (1.0 + dist * .01) * 1.91 * sy / ey; return vec2(H * .6667 * clamp(sx / max(sy, .01), .85, 1.12), H);
      }`;

export const figureVS = (rows, TURB_GLSL, clampGLSL) => `attribute float aCreature; attribute vec4 aB; attribute vec2 aTile;
    uniform sampler2D uState, uLook; uniform float uTime, uGlow; uniform vec4 uPortal; uniform vec4 uFig[${rows}];
    varying vec2 vUv; varying float vA, vSeed, vSp, vMat, vEye; varying vec3 vCol, vEm; varying vec4 vFig; varying vec2 vTile;
    #include <fog_pars_vertex>
    ${TURB_GLSL}
    ${SIZE_GLSL}
    void main() {
      int row = int(aCreature + .5);
      vec4 S0 = texelFetch(uState, ivec2(0, row), 0), S1 = texelFetch(uState, ivec2(1, row), 0), S2 = texelFetch(uState, ivec2(2, row), 0), S3 = texelFetch(uState, ivec2(3, row), 0), E = texelFetch(uState, ivec2(4, row), 0), F = texelFetch(uState, ivec2(5, row), 0);
      vec4 L0 = texelFetch(uLook, ivec2(0, row), 0), L1 = texelFetch(uLook, ivec2(1, row), 0), L2 = texelFetch(uLook, ivec2(2, row), 0), L3 = texelFetch(uLook, ivec2(3, row), 0), L4 = texelFetch(uLook, ivec2(4, row), 0);
      float loose = S2.w, mat = F.w, spread = E.y, fs = clamp(E.w * .62 + mat * .38, 0.0, 1.0), tq = uTime * L4.x + L4.y;
      // la testa si muove come quella che portano gli occhi: figura e occhi restano insieme
      vec3 head = mix(S1.xyz, S2.xyz, .12) + vec3(.08 * S1.w * L3.x, 1.91 * S0.w * L3.y - 1.05 * S0.w, 0.0);
      float gust = .5 + .5 * sin(tq * .31 + 2.0) * sin(tq * .173 + 1.0);
      vec3 t3 = turb(head * .9 + vec3(L4.y), tq * 2.4) * (.13 + .13 * gust + loose * 1.0 + spread * .8) * (1.0 - .9 * fs);
      head += vec3(t3.x * .55, clamp(t3.y * .55, -.03, .08), t3.z * .55);
      head.x += sin(tq * L3.w + L4.y * 1.37 + 2.1) * L3.z * (.4 + .6 * (1.0 - smoothstep(.12, .34, loose)));
      ${clampGLSL}
      vec4 fg = uFig[row];
      float dist = distance(cameraPosition, head), sy = S0.w * L3.y;
      vec2 size = figSize(sy, S1.w * L3.x, fg.y, dist);
      vec3 d = cameraPosition - head; vec3 right = normalize(vec3(d.z, 0.0, -d.x) + vec3(1e-4, 0.0, 0.0));
      float breath = 1.0 + .012 * sin(uTime * .9 + aB.x * 9.0);
      vec3 wp = vec3(head.x, head.y - 1.91 * sy, head.z) + right * (position.x * size.x * breath) + vec3(0.0, (position.y + .5) * size.y * breath, 0.0);
      vec4 mvPosition = modelViewMatrix * vec4(wp, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      vUv = uv; vSeed = fract(aB.x * .173); vSp = spread; vMat = mat; vFig = fg; vTile = aTile;
      vA = S3.w * fs * F.x * smoothstep(.5, 1.6, -mvPosition.z);
      vEye = clamp(E.x, 0.0, 1.0) * (1.0 - smoothstep(.22, .72, loose)) * (1.0 - smoothstep(.15, .9, spread));
      vEm = mix(L1.rgb, L2.rgb, .6);
      float pd = length(head - uPortal.xyz); vCol = (L0.rgb * .52 + vec3(.075, .08, .095)) * 2.4 + vec3(.2, .1, .34) * exp(-pd / 9.0) * uGlow * .45 * .7;   // stessa luce e tinta dei volti di prima
      #include <fog_vertex>
    }`;

export const figureFS = `#define GAIN .66   // presenza della figura: tarata sui volti di prima
    uniform sampler2D uTex, uNoise; uniform float uTime;
    varying vec2 vUv; varying float vA, vSeed, vSp, vMat, vEye; varying vec3 vCol, vEm; varying vec4 vFig; varying vec2 vTile;
    #include <fog_pars_fragment>
    float lum(vec2 f, float bias) {
      float u = vTile.y > .5 ? 1.0 - f.x : f.x;
      float t = floor(vTile.x + .5);   // il numero della tessera arriva interpolato: va arrotondato
      return texture2D(uTex, (vec2(mod(t, 4.0), 1.0 - floor(t / 4.0)) + clamp(vec2(u, f.y), .004, .996)) * vec2(.25, .5), bias).r;
    }
    void main() {
      // il fumo scorre: poco sulla testa (orbite e occhi restano al loro posto), di piu' in basso, molto mentre si forma o si scioglie
      float low = 1.0 - smoothstep(.15, .65, vUv.y), ag = .006 + .03 * low + .05 * vSp + .02 * (1.0 - smoothstep(.55, 1.0, vMat));
      vec2 n = texture2D(uNoise, vUv * 1.7 + vec2(vSeed * 7.0 + uTime * .05, -uTime * .08)).gb - .5;
      float l = mix(lum(vUv + n * ag, -.2), lum(vUv + n * ag * 1.8, 2.6), .22 + .2 * low);
      float nz = texture2D(uNoise, vUv * 2.3 + vec2(vSeed * 5.0, -uTime * .1)).r;
      float ero = max(vSp, .6 * (1.0 - smoothstep(.0, 1.0, vMat))) * 1.35;
      float a = clamp(l, 0.0, 1.0) * smoothstep(ero - .35, ero, nz * 1.1 + .02) * vA * GAIN;
      vec3 col = vCol * mix(1.2, 3.0, smoothstep(.1, .85, l));
      // alone nelle orbite, del colore degli occhi: si vede anche da lontano, dove le orbite sono piccole
      vec2 dir = vec2(cos(vFig.w), sin(vFig.w)), p = vec2(vUv.x - .5 - vFig.x, (vUv.y - vFig.y) * 1.5);
      vec2 q1 = p - dir * vFig.z, q2 = p + dir * vFig.z;
      float r2 = vFig.z * vFig.z * .45, halo = (exp(-dot(q1, q1) / r2) + exp(-dot(q2, q2) / r2)) * vEye * vA * .5;
      col = mix(col, vEm * 1.5, clamp(halo, 0.0, 1.0)); a = max(a, halo * .65);
      if (a < .004) discard;
      gl_FragColor = vec4(col, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`;

// occhi a texture: nelle orbite della figura di quella creatura (posizione, distanza tra gli occhi, inclinazione)
export function patchEyesVS(src, rows) {
  let v = swap(src, 'void main() {', `uniform vec4 uFig[${rows}];\n      ${SIZE_GLSL}\n      void main() {`);
  v = swap(v, 'vec4 mv = viewMatrix * vec4(head, 1.0); float depth = -mv.z;',
    `vec4 fg = uFig[row]; vec2 fsize = vec2(0.0);
        if (fg.z > 0.0) {
          float dist = distance(cameraPosition, head), sy = S0.w * L3.y; fsize = figSize(sy, S1.w * L3.x, fg.y, dist);
          vec3 d = cameraPosition - head; vec3 right = normalize(vec3(d.z, 0.0, -d.x) + vec3(1e-4, 0.0, 0.0));
          head += right * fg.x * fsize.x + vec3(0.0, fg.y * fsize.y - 1.91 * sy, 0.0);
        }
        vec4 mv = viewMatrix * vec4(head, 1.0); float depth = -mv.z;`);
  v = swap(v, 'float sep = mix(.1 + depth * .007, .098 * fsz, fk) * (.94 + .1 * S0.w),', 'float sep = fg.z > 0.0 ? fg.z * fsize.x * (1.35 + .03 * clamp(distance(cameraPosition, head) - 7.0, 0.0, 24.0)) : mix(.1 + depth * .007, .098 * fsz, fk) * (.94 + .1 * S0.w),');
  return swap(v, 'mv.xy += position.xy * vec2(W, H) + vec2(0.0, .074 * H);',
    'vec2 eq = position.xy * vec2(W, H) + vec2(0.0, .074 * H); float ea = fg.z > 0.0 ? fg.w : 0.0;\n        mv.xy += mat2(cos(ea), sin(ea), -sin(ea), cos(ea)) * eq;');
}

// fumo a particelle: davanti a una figura formata diventa un velo (le venature restano); durante il risucchio le figure
// svaniscono e il fumo torna pieno
export function patchSmokeVS(src) {
  let v = swap(src, 'varying vec2 vUv, vTm;', 'varying float vBody; varying vec2 vUv, vTm;');
  return swap(v, '#include <fog_vertex>', `vBody = 1.0;
        if (kind < .5) { vec4 Ff = st(5, int(aCreature + .5)), Ef = st(4, int(aCreature + .5)); if (Ff.z > .5) vBody = mix(1.0, ${BODY_SMOKE.toFixed(2)}, Ff.x * clamp(Ef.w * .62 + Ff.w * .38, 0.0, 1.0)); }
        #include <fog_vertex>`);
}
export function patchSmokeFS(src) {
  let f = swap(src, 'void main() {\n    float t =', 'varying float vBody;\n  void main() {\n    float t =');
  return swap(f, '#include <fog_fragment>', 'gl_FragColor.a *= mix(vBody, 1.0, smoothstep(0.0, .2, vk));\n    #include <fog_fragment>');
}
