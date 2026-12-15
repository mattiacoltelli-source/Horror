// Look cinematografico del fumo del mostro del tunnel (solo Alice). Non tocca il sistema di spostamento, la regia, gli occhi ne' la dissolvenza:
// sostituisce solo il modo in cui ogni batuffolo viene disegnato e aggiunge moto interno alla materia.
//  - atlante di 6 texture di fumo (massa densa, vortice, ciuffi, turbolento, velo, filamenti), generato fuori linea con un campo di flusso a rotore (inchiostro advetto):
//    canali R = densita', G = filamenti sottili, B = ombreggiatura; si carica una volta all'avvio come gli occhi, mai durante l'incontro;
//  - ogni istanza sceglie due tessere diverse e le deforma in continuo (vortice interno, scorrimento di due campi di rumore a scale diverse): niente ripetizioni ne' dischi;
//  - nucleo nero e denso, masse intermedie turbolente, filamenti esterni grigio scuro piu' leggeri e trasparenti, con un velo di luce sui bordi sottili;
//  - moto interno: rotori a piu' scale sfasati per ogni massa, con masse che si staccano dal corpo e si riuniscono.
import * as THREE from 'three';

const FRAG = `uniform sampler2D uMap, uNoise, uAtlas; uniform vec3 uColor; uniform float uTime;
  varying vec2 vUv; varying float vAlpha, vErode, vSeed, vTint, vEmb, vCore, vTile;
  #include <fog_pars_fragment>
  vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
  vec4 tile(float id, vec2 uv) {
    vec2 o = vec2(mod(id, 3.0), floor(id / 3.0));
    return texture2D(uAtlas, (o + clamp(uv, .006, .994)) * vec2(.33333, .5));
  }
  void main() {
    float t = uTime;
    vec2 q = vUv - .5; float r = length(q);
    // rotore interno: il centro del batuffolo gira piu' in fretta dei bordi, ogni istanza con il suo ritmo (si avvolge e si svolge)
    float sw = (1.0 - smoothstep(0.0, .6, r)) * (1.5 * sin(t * .19 + vSeed * 40.0) + .7 * sin(t * .43 + vSeed * 17.0));
    q = rot(q, sw);
    vec4 n = texture2D(uNoise, q * .8 + vec2(vSeed * 7.1, vSeed * 3.3) + vec2(t * .021, -t * .033));
    vec2 w = (n.gb - .5) * .20 + (n.rg - .5) * .07;   // due scale dal solo campo di rumore (un solo accesso)
    // prima tessera: forma principale (specchiata a caso), deformata dal flusso
    float fl = step(.5, fract(vSeed * 13.7));
    vec2 ua = q + w; ua.x = mix(ua.x, -ua.x, fl);
    vec4 A = tile(vTile, ua + .5);
    // seconda tessera diversa, scala e rotazione proprie, in deriva lenta: spezza la ripetizione e aggiunge struttura
    float tb = mod(vTile + 1.0 + floor(fract(vSeed * 29.3) * 4.0), 6.0);
    vec2 ub = rot(q, 1.3 + vSeed * 6.0) * 1.35 + w * 1.5 + vec2(sin(t * .07 + vSeed * 9.0), cos(t * .06 + vSeed * 5.0)) * .07;
    vec4 B = tile(tb, ub + .5);
    float edgeB = 1.0 - smoothstep(.35, .5, max(abs(ub.x), abs(ub.y)));
    B *= edgeB;
    float m = clamp(A.r * (.45 + .95 * B.r) * 1.25, 0.0, 1.0);
    float fil = max(A.g * .9, B.g * .75 * A.r);
    float c = n.r;
    float er = smoothstep(vErode - .28, vErode + .22, c * .8 + m * .45), a = m * er;
    // nucleo piu' denso al centro del corpo, filamenti esterni piu' trasparenti
    float dens = mix(1.5, 3.4, vCore);
    a = clamp(a * dens * mix(1.0, .75 + .5 * m, 1.0 - vCore) , 0.0, 1.0);
    float va = vAlpha * 1.77 * (1.0 + 1.1 * vCore);   // densita' +20%, +18%, poi prova +25% (precedente: 1.416)
    if (a * va < .012) discard;
    // colore: quasi nero dentro, grigio scuro nei filamenti e nelle zone rade, riflesso freddo sul lato in luce
    float thin = 1.0 - smoothstep(.15, .75, m);
    float L = clamp(.85 * fil * (1.0 - .55 * vCore) + (A.b - .45) * 1.5 * (1.0 - .35 * vCore) + (B.b - .45) * .6 * edgeB + .4 * thin * (1.0 - .6 * vCore) + .3 * (c - .5) * m, 0.0, 1.0);
    L = smoothstep(.26, 1.05, L); L = L * (1.25 - .25 * L);
    vec3 dark = vec3(.016, .018, .022), lightc = mix(vec3(dot(uColor, vec3(.333))), uColor, .45) * (2.094 * vTint);   // filamenti: prova +10% (precedente: 1.904)
    vec3 col = mix(dark, lightc, L);
    // brace sul bordo che si consuma (dissolvenza invariata)
    float rim = 4.0 * er * (1.0 - er), burn = vEmb * rim * rim * smoothstep(.5, .72, n.b + .15 * c) * smoothstep(.1, .5, m);
    col = mix(col, vec3(.7, .05, .006) * (.9 + 1.8 * burn), clamp(burn * 2.6, 0.0, 1.0));
    a = mix(a, 1.0, burn * .55);
    gl_FragColor = vec4(col, min(1.0, a * va));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

const swap = (src, a, b) => { if (!src.includes(a)) throw new Error('smoke look patch: ' + a.slice(0, 48)); return src.replace(a, b); };

let atlasPromise = null;
function loadAtlas() {   // una sola volta, condiviso tra tunnel e sala
  return atlasPromise || (atlasPromise = new Promise((res) => new THREE.TextureLoader().load(new URL('./smoke-atlas.webp', import.meta.url).href, (atlas) => {
    atlas.colorSpace = THREE.NoColorSpace; atlas.wrapS = atlas.wrapT = THREE.ClampToEdgeWrapping;
    atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.magFilter = THREE.LinearFilter; atlas.generateMipmaps = true; atlas.anisotropy = 1; atlas.name = 'atlante-fumo';
    res(atlas);
  }, undefined, () => res(null))));
}

export function upgradeTunnelSmokeLook(drain) {
  const cloud = drain?.group?.getObjectByName('fumo-istanzato'), m = cloud?.material;
  if (!m || drain.smokeLook || !m.uniforms || !m.fragmentShader.includes('vEmb')) return Promise.resolve(drain);
  return loadAtlas().then((atlas) => {
    if (!atlas) return drain;
    try {
      let vs = m.vertexShader;
      vs = swap(vs, 'varying vec2 vUv; varying float vAlpha, vErode, vSeed, vTint, vEmb;', 'varying vec2 vUv; varying float vAlpha, vErode, vSeed, vTint, vEmb, vCore, vTile;');
      // moto interno: rotori a piu' scale, sfasati per ogni massa; ogni tanto una massa si stacca dal corpo e si riunisce (la posizione della presenza non cambia)
      vs = swap(vs, 'p += turb(p, uTime * 2.4) * ((.22 + .2 * gust) * rise + lo * 1.35 * w);',
        `p += turb(p, uTime * 2.4) * ((.22 + .2 * gust) * rise + lo * 1.35 * w);
          float sepa = smoothstep(.45, 1.0, .5 + .5 * sin(uTime * (.11 + .07 * fract(phase * 1.7)) + phase * 5.3));
          p += turb(p * 2.3 + vec3(phase * 1.7), uTime * 1.1 + phase) * (.2 * rise * (1.0 - .5 * lo))
             + turb(p * .8 - vec3(phase), uTime * .37 + phase * .3) * (.26 * rise * sepa) * (.4 + .6 * (1.0 - clamp(1.6 * abs(aTarget.x) / .6, 0.0, 1.0)));`);
      // nucleo: al centro del busto; poi scelta della tessera (massa/vortice/turbolento al centro, ciuffi/veli/filamenti fuori)
      vs = swap(vs, 'vec3 p; float scale, alpha, erode,', `float core = kind < .5 ? (1.0 - smoothstep(.0, .62, abs(aTarget.x))) * (1.0 - smoothstep(.12, .62, abs(h - .5))) : (kind < 1.5 ? .35 : 0.0);
        float rt = fract(phase * .159 + aB.w * .173 + .37);
        float tid = kind > 1.5 ? 2.0 : (kind > .5 ? (rt < .5 ? 0.0 : 3.0)
          : (core > .35 ? (rt < .4 ? 0.0 : (rt < .75 ? 3.0 : 1.0)) : (rt < .3 ? 2.0 : (rt < .55 ? 4.0 : (rt < .85 ? 5.0 : 1.0)))));
        vec3 p; float scale, alpha, erode,`);
      vs = swap(vs, 'vUv = uv; vEmb = emb;', 'vUv = uv; vCore = core; vTile = tid; vEmb = emb;');
      // il contenuto delle tessere occupa circa il 70% del quadrato: si compensa per mantenere la stessa estensione della presenza
      vs = swap(vs, 'vec2 quad = position.xy * vec2(aspect * (1.0 + spread * .85), 1.0 + spread * .4) * scale;', 'vec2 quad = position.xy * vec2(aspect * (1.0 + spread * .85), 1.0 + spread * .4) * scale * 1.12 * (1.0 + .18 * (1.0 - core) * (1.0 - step(.5, kind)));');
      // contenimento morbido: niente pareti e soffitto netti (prima lo spostamento veniva tagliato in un parallelepipedo)
      vs = swap(vs, 'lx = clamp(lx, -1.25, 1.25);', 'lx = 1.3 * (1.0 - exp(-2.0 * lx / 1.3)) / (1.0 + exp(-2.0 * lx / 1.3));');
      vs = swap(vs, 'p.y = clamp(p.y, .03, 2.5);', 'p.y = max(p.y, .03); { float ey = exp(-2.0 * max(p.y - 1.9, 0.0) / .6); p.y = p.y < 1.9 ? p.y : 1.9 + .6 * (1.0 - ey) / (1.0 + ey); }');
      m.uniforms.uAtlas = { value: atlas };
      m.vertexShader = vs; m.fragmentShader = FRAG; m.needsUpdate = true; drain.smokeLook = true;
    } catch (e) { console.warn(e.message); }
    return drain;
  });
}

// ---- Sala della Folla: stesso fumo (densita', colore, struttura) sulle creature del portale ----
// Una sola tessera per massa (niente seconda), per tenere leggere le molte particelle della sala.
const HALL_FRAG = `uniform sampler2D uMap, uNoise, uAtlas; uniform float uTime; uniform vec4 uPortal; uniform vec2 uAx;
  varying vec2 vUv; varying float vAlpha, vErode, vSeed, vBehind, vCore, vTile; varying vec3 vWorld, vCol;
  #include <fog_pars_fragment>
  vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
  void main() {
    float t = uTime;
    vec2 q = vUv - .5; float r = length(q);
    float sw = (1.0 - smoothstep(0.0, .6, r)) * (1.5 * sin(t * .19 + vSeed * 40.0) + .7 * sin(t * .43 + vSeed * 17.0));
    q = rot(q, sw);
    vec4 n = texture2D(uNoise, q * .8 + vec2(vSeed * 7.1, vSeed * 3.3) + vec2(t * .021, -t * .033));
    vec2 w = (n.gb - .5) * .20 + (n.rg - .5) * .07;
    float fl = step(.5, fract(vSeed * 13.7));
    vec2 ua = q + w; ua.x = mix(ua.x, -ua.x, fl);
    vec2 o = vec2(mod(vTile, 3.0), floor(vTile / 3.0));
    vec4 A = texture2D(uAtlas, (o + clamp(ua + .5, .006, .994)) * vec2(.33333, .5));
    float m = clamp(A.r * 1.1, 0.0, 1.0), fil = A.g, c = n.r;
    float er = smoothstep(vErode - .28, vErode + .22, c * .8 + m * .45), a = m * er;
    if (vBehind > .002) {   // dentro il portale si vede solo attraverso il disco
      vec3 rd = vWorld - cameraPosition; float tt = (uPortal.z - cameraPosition.z) / min(rd.z, -.001);
      vec2 hp = (cameraPosition + rd * tt).xy - uPortal.xy; vec2 qq = hp / max(uAx, vec2(.02));
      a *= mix(1.0, 1.0 - smoothstep(.78, .98, length(qq)), vBehind);
    }
    a = clamp(a * mix(1.1, 2.0, vCore), 0.0, 1.0);
    float va = vAlpha * .95 * (1.0 + .7 * vCore);
    if (a * va < .012) discard;
    float thin = 1.0 - smoothstep(.15, .75, m);
    float L = clamp(.85 * fil * (1.0 - .55 * vCore) + (A.b - .45) * 1.5 * (1.0 - .35 * vCore) + .4 * thin * (1.0 - .6 * vCore) + .3 * (c - .5) * m, 0.0, 1.0);
    L = smoothstep(.26, 1.05, L); L = L * (1.25 - .25 * L);
    vec3 col = mix(vec3(.016, .018, .022), vCol * 2.09, L);
    gl_FragColor = vec4(col, min(1.0, a * va));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

export function upgradeHallSmokeLook(m) {
  if (!m?.uniforms || m.userData.smokeLook) return Promise.resolve(m);
  return loadAtlas().then((atlas) => {
    if (!atlas) return m;
    try {
      const decl = 'varying vec2 vUv; varying float vAlpha, vErode, vSeed, vBehind; varying vec3 vWorld, vCol;';
      let vs = swap(m.vertexShader, decl, 'varying vec2 vUv; varying float vAlpha, vErode, vSeed, vBehind, vCore, vTile; varying vec3 vWorld, vCol;');
      vs = swap(vs, 'vUv = uv; vAlpha = alpha;', `float hh = clamp((aTarget.y + 1.05) / 2.1, 0.0, 1.0), rt = fract(phase * .159 + aB.w * .173 + .37);
        float core = kind < .5 ? (1.0 - smoothstep(.05, .6, abs(hh - .45))) * (1.0 - smoothstep(.0, .55, abs(aTarget.x))) : .25;
        float tid = kind > 1.5 ? 2.0 : (kind > .5 ? (rt < .5 ? 0.0 : 3.0)
          : (core > .3 ? (rt < .4 ? 0.0 : (rt < .75 ? 3.0 : 1.0)) : (rt < .3 ? 2.0 : (rt < .55 ? 4.0 : (rt < .85 ? 5.0 : 1.0)))));
        vCore = core; vTile = tid; vUv = uv; vAlpha = alpha;`);
      vs = swap(vs, 'vec2 quad = position.xy * vec2(aspect * (1.0 + spread * .8), 1.0 + spread * .4) * scale;', 'vec2 quad = position.xy * vec2(aspect * (1.0 + spread * .8), 1.0 + spread * .4) * scale * 1.12;');
      vs = swap(vs, 'vCol = base + vec3(.24, .12, .4)', 'vCol = base * 5.0 + vec3(.24, .12, .4) * 1.5');
      // sul pavimento il fumo sfuma invece di tagliarsi in una linea netta
      const mm = /p\.y = clamp\(p\.y, ([-\d.]+), ([-\d.]+)\);/.exec(vs);
      if (!mm) throw new Error('smoke look patch: floor clamp');
      vs = vs.replace(mm[0], mm[0] + ` alpha *= .25 + .75 * smoothstep(${mm[1]}, ${(+mm[1] + .6).toFixed(2)}, p.y);`);
      m.uniforms.uAtlas = { value: atlas };
      m.vertexShader = vs; m.fragmentShader = HALL_FRAG; m.needsUpdate = true; m.userData.smokeLook = true;
    } catch (e) { console.warn(e.message); }
    return m;
  });
}
