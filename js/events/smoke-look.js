// Look cinematografico del fumo del mostro del tunnel (solo Alice). Non tocca il sistema di spostamento, la regia, gli occhi ne' la dissolvenza:
// sostituisce solo il modo in cui ogni batuffolo viene disegnato e aggiunge moto interno alla materia.
//  - atlante di 6 texture di fumo (massa densa, vortice, ciuffi, turbolento, velo, filamenti), generato fuori linea con un campo di flusso a rotore (inchiostro advetto):
//    canali R = densita', G = filamenti sottili, B = ombreggiatura; si carica una volta all'avvio come gli occhi, mai durante l'incontro;
//  - ogni istanza sceglie due tessere diverse e le deforma in continuo (vortice interno, scorrimento di due campi di rumore a scale diverse): niente ripetizioni ne' dischi;
//  - nucleo nero e denso, masse intermedie turbolente, filamenti esterni grigio scuro piu' leggeri e trasparenti, con un velo di luce sui bordi sottili;
//  - rete di venature di energia rosso cremisi, tenui e nette (non sfumate): un albero che parte fitto dal cuore (centro del busto) e si dirama sempre piu' rado verso braccia, gambe e testa, dove
//    due rami arrivano agli occhi e si fermano; 8 settori che si accendono a turno (mai tutti).
//    La rete e' una piccola texture a campo di distanza nello spazio del corpo (js/events/smoke-veins.webp, generata fuori linea), letta dentro lo shader del fumo: nessuna mesh in piu'.
//    Ogni vena ha la sua profondita': i batuffoli davanti la coprono a tratti e danno spessore. Un impulso con coda corre dal centro verso fuori; un battito e un impulso con coda escono dal cuore; mediamente 2-3 settori accesi;
//  - moto interno: rotori a piu' scale sfasati per ogni massa, con masse che si staccano dal corpo e si riuniscono.
import * as THREE from 'three';

export const FRAG = `uniform sampler2D uMap, uNoise, uAtlas, uVein; uniform vec3 uColor; uniform float uTime;
  varying vec2 vUv; varying float vAlpha, vErode, vSeed, vTint, vEmb, vCore, vTile, vVn; varying vec3 vB;
  #include <fog_pars_fragment>
  vec3 ember(float i) { return mix(vec3(.93, .34, .08), vec3(1.0, .42, .1), smoothstep(.1, .6, i)); }   // stessa tavolozza degli occhi e delle fratture (portal-eyes.js)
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
    vec3 dark = vec3(.052, .057, .068), lightc = mix(vec3(dot(uColor, vec3(.333))), uColor, .45) * (2.094 * vTint);   // filamenti: prova +10% (precedente: 1.904)
    vec3 col = mix(dark, lightc, L);
    // brace sul bordo che si consuma (dissolvenza invariata)
    float rim = 4.0 * er * (1.0 - er), burn = vEmb * rim * rim * smoothstep(.5, .72, n.b + .15 * c) * smoothstep(.1, .5, m);
    float ek = clamp(burn * 2.6, 0.0, 1.0);   // brace della dissoluzione: stessa tavolozza, applicata in fondo senza tonemapping
    a = mix(a, 1.0, burn * .55);
    float aF = min(1.0, a * va);
    vec3 vcol = vec3(0.0); float vk = 0.0;   // colore delle vene: stessa formula e stesso percorso di uscita delle fratture degli occhi (niente tonemapping), applicato in fondo
    // venature di energia: lettura della rete nel punto del corpo (vB); distanza dalla vena, percorso dal centro e vena di appartenenza
    if (vVn > .004) {
      vec3 P = vB; vec2 vu = vec2((P.x + .8) / 1.6, P.y / 2.1);
      vec3 vt = texture2D(uVein, vu).rgb;
      float dm = vt.r * .1333;                                        // metri (32 texel da 4.17 mm)
      if (dm < .05 && vu.x > .0 && vu.x < 1.0 && vu.y > .0 && vu.y < 1.0) {
        float s = vt.g, id = floor(vt.b * 7.0 + .5), fk = id;
        float per = 9.0 + 1.3 * fk + .6 * sin(fk * 2.1);
        float act = smoothstep(.68, .92, .5 + .5 * cos(6.2832 * t / per + fk * .7854 + .6));   // 8 settori a turno, mai tutti: mediamente due o tre accesi
        float pw = length(fwidth(P.xy)), hw = max(.0055 * (1.0 - .45 * s), .68 * pw), aa = max(.0023, .3 * pw);   // capillari fini
        float cover = 1.0 - smoothstep(hw - aa, hw + aa, dm);
        float zv = .26 * sin(fk * 2.9 + 1.0) + .2 * sin(s * 6.0 + fk * 1.7), dz = (P.z - zv) / .55;   // profondita' propria di ogni vena
        float ends = smoothstep(.08, .25, P.y) * (1.0 - smoothstep(1.98, 2.06, P.y));            // arrivano fino agli occhi (la rete si ferma a 10 cm da loro)
        float r = fract(t * (.1 + .012 * fk) - s * 1.7 + fk * .37);                              // impulso che corre dal centro verso fuori, con la coda dietro
        float pk = smoothstep(0.0, .06, r) * pow(1.0 - r, 3.0);
        float irr = (.65 + .35 * sin(P.y * 29.0 + P.x * 17.0 + fk * 5.3 + t * .4)) * (.74 + .26 * pow(.5 + .5 * sin(t * 2.7 - s * 7.0 + fk * 1.9), 2.0));   // battito che si allontana dal cuore
        float ci = act * exp(-dz * dz) * irr * (.3 + .7 * pk) * (1.0 - .55 * s);   // intensita' (decide il colore); la copertura del bordo decide solo l'opacita'
        vec3 hot = mix(vec3(.8, .07, .03), vec3(1.0, .42, .1), smoothstep(.25, .8, ci * 1.4));   // identico alle fratture degli occhi: brace scura -> arancio
        // dentro il fumo, sempre: la vena esiste solo dove il fumo c'e' davvero (opacita' finale del batuffolo), e non lo rende piu' opaco di quanto sia
        float inside = smoothstep(.1, .45, aF), msk = inside * ends * vVn;
        vcol = min(ember(ci * 1.4) * ci * 1.35, vec3(1.0)); vk = clamp(ci * cover * 3.0 * msk, 0.0, .92); aF = max(aF, min(vk * .9, aF * 2.2));
      }
    }
    gl_FragColor = vec4(col, aF);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    if (ek > vk) { vcol = min(ember(.2 + .8 * burn) * (.45 + .5 * burn), vec3(1.0)); vk = ek; }
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vcol, vk);
    #include <fog_fragment>
  }`;

const swap = (src, a, b) => { if (!src.includes(a)) throw new Error('smoke look patch: ' + a.slice(0, 48)); return src.replace(a, b); };

// `globalThis.__smokeAtlasUrl` (solo Creature Lab, ?atlante=2) sostituisce l'atlante con js/events/smoke-atlas-v2.webp; il gioco non lo imposta mai.
// Risorse GPU condivise (atlante del fumo e rete di venature): le caricano sia il mostro del tunnel sia le creature della sala, una volta sola.
let texturesP = null;
export function loadSmokeLookTextures() {
  return texturesP ??= (() => {
    const load = (f) => new Promise((res) => new THREE.TextureLoader().load(new URL(f, import.meta.url).href, res, undefined, () => res(null)));
    return Promise.all([load(globalThis.__smokeAtlasUrl || './smoke-atlas.webp'), load('./smoke-veins.webp')]).then(([atlas, veins]) => {
      if (!atlas) { texturesP = null; return null; }   // offline senza cache: si riprova la prossima volta
      atlas.colorSpace = THREE.NoColorSpace; atlas.wrapS = atlas.wrapT = THREE.ClampToEdgeWrapping;
      atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.magFilter = THREE.LinearFilter; atlas.generateMipmaps = true; atlas.anisotropy = 1; atlas.name = 'atlante-fumo';
      // rete di venature: campo di distanza, niente mipmap; se non si carica resta una texture "vuota" (nessuna vena) e il resto del look funziona lo stesso
      if (veins) { veins.colorSpace = THREE.NoColorSpace; veins.wrapS = veins.wrapT = THREE.ClampToEdgeWrapping; veins.minFilter = veins.magFilter = THREE.LinearFilter; veins.generateMipmaps = false; veins.name = 'rete-venature'; }
      else { veins = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1); veins.needsUpdate = true; }
      return { atlas, veins };
    });
  })();
}

// Variante per le creature della sala: stesso fragment shader del mostro del tunnel, con tavolozza, ritmo e clip del portale per creatura.
// Differenze (tutte da varying calcolati nel vertex shader): vPal = colore dei filamenti, vEm0/vEm1 = brace di vene e occhi, vTm = (velocita', sfasamento) del tempo
// proprio della creatura (volute e battiti non sono mai sincronizzati), vLod = 0 vicino .. 1 lontano (meno lavoro per pixel).
export function hallLookFrag() {
  let f = FRAG;
  f = swap(f, 'uniform vec3 uColor; uniform float uTime;', 'uniform float uTime; uniform vec4 uPortal; uniform vec2 uAx;');
  f = swap(f, 'varying vec2 vUv; varying float vAlpha, vErode, vSeed, vTint, vEmb, vCore, vTile, vVn; varying vec3 vB;',
    'uniform vec4 uSmk; varying vec2 vUv; varying float vAlpha, vErode, vSeed, vTint, vEmb, vCore, vTile, vVn, vLod, vBehind; varying vec3 vB, vPal, vEm0, vEm1, vWorld; varying vec2 vTm;');
  f = swap(f, 'vec3 ember(float i) { return mix(vec3(.93, .34, .08), vec3(1.0, .42, .1), smoothstep(.1, .6, i)); }   // stessa tavolozza degli occhi e delle fratture (portal-eyes.js)',
    'vec3 ember(float i) { return mix(vEm0, vEm1, smoothstep(.1, .6, i)); }   // brace della creatura: stessa funzione del tunnel, colori propri');
  f = swap(f, 'float t = uTime;', 'float t = vTm.y + uTime * vTm.x;');
  // fumo di sigaretta (uSmk, nullo = look di prima): piu' filamenti e meno massa piena, densita' e alfa piu' basse, bordi piu' sfumati, grigio piu' chiaro
  f = swap(f, 'float c = n.r;', 'float eA = 1.0 - smoothstep(.3, .5, max(abs(ua.x), abs(ua.y)));   // i filamenti non arrivano al bordo della tessera: niente rettangoli\n    m = mix(m, clamp(max(m * .5, fil * 1.15 * eA), 0.0, 1.0), uSmk.y * .55) * mix(1.0, eA, uSmk.y);\n    float c = n.r;');
  f = swap(f, 'float dens = mix(1.5, 3.4, vCore);', 'float dens = mix(1.5, 3.4, vCore) * mix(1.0, .5, uSmk.x);');
  f = swap(f, 'float va = vAlpha * 1.77 * (1.0 + 1.1 * vCore);', 'float va = vAlpha * 1.77 * (1.0 + 1.1 * vCore) * mix(1.0, .62, uSmk.x);');
  f = swap(f, 'vec3 col = mix(dark, lightc, L);', 'vec3 col = mix(dark, lightc, L); col = mix(col, col * 1.2 + vec3(.028, .032, .042), uSmk.x * .55);');
  f = swap(f, 'vec4 B = tile(tb, ub + .5);', 'vec4 B = vLod > .14 ? vec4(0.0) : tile(tb, ub + .5);   // lontano: una sola tessera');
  f = swap(f, 'vec3 dark = vec3(.052, .057, .068), lightc = mix(vec3(dot(uColor, vec3(.333))), uColor, .45) * (2.094 * vTint);',
    'vec3 dark = vec3(.052, .057, .068) * .55 + vPal * .22, lightc = mix(vec3(dot(vPal, vec3(.333))), vPal, .85) * (2.094 * vTint);');
  f = swap(f, '    if (a * va < .012) discard;',
    `    if (vBehind > .002) {   // dentro il portale si vede solo attraverso il disco: raggio dalla camera -> piano del portale
      vec3 rd = vWorld - cameraPosition; float tp = (uPortal.z - cameraPosition.z) / min(rd.z, -.001);
      vec2 hq = ((cameraPosition + rd * tp).xy - uPortal.xy) / max(uAx, vec2(.02));
      a *= mix(1.0, 1.0 - smoothstep(.78, .98, length(hq)), vBehind);
    }
    if (a * va < .012) discard;`);
  f = swap(f, 'if (vVn > .004) {', 'if (vVn > .004 && vLod < .5) {');
  return f;
}

export function upgradeTunnelSmokeLook(drain) {
  const cloud = drain?.group?.getObjectByName('fumo-istanzato'), m = cloud?.material;
  if (!m || drain.smokeLook || !m.uniforms || !m.fragmentShader.includes('vEmb')) return Promise.resolve(drain);
  return loadSmokeLookTextures().then((tex) => {
    if (!tex) return drain;
    const { atlas, veins } = tex;
    try {
      let vs = m.vertexShader;
      vs = swap(vs, 'varying vec2 vUv; varying float vAlpha, vErode, vSeed, vTint, vEmb;', 'varying vec2 vUv; varying float vAlpha, vErode, vSeed, vTint, vEmb, vCore, vTile, vVn; varying vec3 vB;');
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
      vs = swap(vs, 'vUv = uv; vEmb = emb;', `vUv = uv; vCore = core; vTile = tid; vEmb = emb;
        // venature: posizione di questo punto nel corpo (senza l'avanzamento e lo spostamento laterale), cosi' le vene stanno nella presenza anche quando si muove
        vB = transpose(mat3(modelViewMatrix)) * (mvPosition.xyz - modelViewMatrix[3].xyz) - vec3(uLat, 0.0, hist(.22));
        vVn = smoothstep(.9, 1.0, uForm) * (1.0 - smoothstep(.0, .25, uDissolve));`);
      // il contenuto delle tessere occupa circa il 70% del quadrato: si compensa per mantenere la stessa estensione della presenza
      vs = swap(vs, 'vec2 quad = position.xy * vec2(aspect * (1.0 + spread * .85), 1.0 + spread * .4) * scale;', 'vec2 quad = position.xy * vec2(aspect * (1.0 + spread * .85), 1.0 + spread * .4) * scale * 1.12 * (1.0 + .18 * (1.0 - core) * (1.0 - step(.5, kind)));');
      // contenimento morbido: niente pareti e soffitto netti (prima lo spostamento veniva tagliato in un parallelepipedo)
      vs = swap(vs, 'lx = clamp(lx, -1.25, 1.25);', 'lx = 1.3 * (1.0 - exp(-2.0 * lx / 1.3)) / (1.0 + exp(-2.0 * lx / 1.3));');
      vs = swap(vs, 'p.y = clamp(p.y, .03, 2.5);', 'p.y = max(p.y, .03); { float ey = exp(-2.0 * max(p.y - 1.9, 0.0) / .6); p.y = p.y < 1.9 ? p.y : 1.9 + .6 * (1.0 - ey) / (1.0 + ey); }');
      m.uniforms.uAtlas = { value: atlas }; m.uniforms.uVein = { value: veins };
      m.vertexShader = vs; m.fragmentShader = FRAG; m.needsUpdate = true; drain.smokeLook = true;
    } catch (e) { console.warn(e.message); }
    return drain;
  });
}
