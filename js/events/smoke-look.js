// Look cinematografico del fumo del mostro del tunnel (solo Alice). Non tocca il sistema di spostamento, la regia, gli occhi ne' la dissolvenza:
// sostituisce solo il modo in cui ogni batuffolo viene disegnato e aggiunge moto interno alla materia.
//  - atlante di 6 texture di fumo (massa densa, vortice, ciuffi, turbolento, velo, filamenti), generato fuori linea con un campo di flusso a rotore (inchiostro advetto):
//    canali R = densita', G = filamenti sottili, B = ombreggiatura; si carica una volta all'avvio come gli occhi, mai durante l'incontro;
//  - ogni istanza sceglie due tessere diverse e le deforma in continuo (vortice interno, scorrimento di due campi di rumore a scale diverse): niente ripetizioni ne' dischi;
//  - nucleo nero e denso, masse intermedie turbolente, filamenti esterni grigio scuro piu' leggeri e trasparenti, con un velo di luce sui bordi sottili;
//  - 5 venature di energia rosso cremisi, tenui, che attraversano tutta la presenza (testa-piedi) in 3D: ogni vena e' una curva nel corpo (con la sua profondita'), disegnata dentro i batuffoli
//    di fumo che la attraversano (nessuna mesh o texture in piu'): i batuffoli davanti la coprono a tratti, quindi danno spessore. Un flusso di energia (un impulso con coda) scorre lungo ognuna;
//    le vene si danno il cambio, mediamente 2 accese alla volta;
//  - moto interno: rotori a piu' scale sfasati per ogni massa, con masse che si staccano dal corpo e si riuniscono.
import * as THREE from 'three';

const FRAG = `uniform sampler2D uMap, uNoise, uAtlas; uniform vec3 uColor; uniform float uTime;
  varying vec2 vUv; varying float vAlpha, vErode, vSeed, vTint, vEmb, vCore, vTile, vVn; varying vec3 vB;
  #include <fog_pars_fragment>
  vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
  // vene: tracciato spezzato (angoli netti, curve larghe) come le fratture degli occhi, non sinusoidi
  float tri(float v) { return abs(fract(v) - .5) * 2.0; }
  float veinX(float y, float fk, float t) { return (fk - 2.0) * .19 + .26 * (tri(y * 1.15 + fk * .37 + t * .02) - .5) + .04 * (tri(y * 6.5 + fk * 1.3 - t * .05) - .5); }
  float veinZ(float y, float fk, float t) { return .24 * sin(fk * 2.9 + 1.0) + .24 * (tri(y * .9 + fk * .53 + t * .015) - .5); }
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
    col = mix(col, vec3(.7, .05, .006) * (.9 + 1.8 * burn), clamp(burn * 2.6, 0.0, 1.0));
    a = mix(a, 1.0, burn * .55);
    float aF = min(1.0, a * va);
    // venature di energia (vedi sopra): posizione del punto nel corpo (vB), distanza dalle 5 curve, flusso con coda lungo la vena
    if (vVn > .004) {
      vec3 P = vB; vec2 fw = fwidth(P.xy);
      float sg = max(.022, 1.0 * length(fw)), u = clamp((P.y - .1) / 1.65, 0.0, 1.0);
      float ends = smoothstep(.08, .3, P.y) * (1.0 - smoothstep(1.5, 1.78, P.y));   // lontane dalla testa: gli occhi restano dominanti
      vec3 em = vec3(0.0); float eA = 0.0;
      for (int k = 0; k < 5; k++) {
        float fk = float(k), per = 12.0 + .9 * fk + .5 * sin(fk * 2.1);
        float act = smoothstep(.5, .82, .5 + .5 * cos(6.2832 * t / per + fk * 1.2566 + .6));   // a turno: mediamente due accese
        if (act < .02) continue;
        float cx = veinX(P.y, fk, t), cz = veinZ(P.y, fk, t);   // ogni vena ha la sua profondita' nel corpo
        float dz = (P.z - cz) / .34, dxm = (P.x - cx) / (1.3 * sg), g = exp(-(dz * dz + dxm * dxm));
        // due rami per vena: partono dal tracciato con un angolo netto e si assottigliano
        for (int b = 0; b < 2; b++) {
          float fb = float(b), yb = .35 + .55 * fract(fk * .618 + fb * .43) + fb * .5, vy = mod(fk + fb, 2.0) < .5 ? 1.0 : -1.0, sd = mod(fk * 3.0 + fb, 2.0) < .5 ? 1.0 : -1.0;
          float al = (P.y - yb) * vy, Lb = .3 + .16 * fract(fk * .37 + fb * .71);
          if (al > 0.0 && al < Lb) {
            float bx = veinX(yb, fk, t) + sd * (.8 * al + .05 * (tri(al * 8.0 + fk + fb) - .5)), bz = veinZ(yb, fk, t) + .1 * al;
            float qx = (P.x - bx) / (1.3 * sg), qz = (P.z - bz) / .34;
            g = max(g, .7 * exp(-(qx * qx + qz * qz)) * (1.0 - smoothstep(.45 * Lb, Lb, al)));
          }
        }
        if (g < .01) continue;
        float f = fract((mod(fk, 2.0) < .5 ? u : -u) * 1.35 - t * (.1 + .018 * fk) + fk * .37);   // impulso che scorre, con la coda dietro
        float pk = smoothstep(0.0, .06, f) * pow(1.0 - f, 3.0);
        float brk = .6 + .4 * sin(P.y * 37.0 + fk * 5.3 + t * .4) * sin(P.y * 13.0 + fk * 2.1);   // intensita' irregolare lungo la vena
        em += act * g * brk * (.3 + .7 * pk) * mix(vec3(.28, .015, .01), vec3(.5, .08, .03), pk);
      }
      float msk = smoothstep(.06, .34, a) * ends * vVn;
      col += em * msk * .95; aF = max(aF, min(.9, em.r * 3.2 * msk));
    }
    gl_FragColor = vec4(col, aF);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

const swap = (src, a, b) => { if (!src.includes(a)) throw new Error('smoke look patch: ' + a.slice(0, 48)); return src.replace(a, b); };

export function upgradeTunnelSmokeLook(drain) {
  const cloud = drain?.group?.getObjectByName('fumo-istanzato'), m = cloud?.material;
  if (!m || drain.smokeLook || !m.uniforms || !m.fragmentShader.includes('vEmb')) return Promise.resolve(drain);
  return new Promise((res) => new THREE.TextureLoader().load(new URL('./smoke-atlas.webp', import.meta.url).href, res, undefined, () => res(null))).then((atlas) => {
    if (!atlas) return drain;
    try {
      atlas.colorSpace = THREE.NoColorSpace; atlas.wrapS = atlas.wrapT = THREE.ClampToEdgeWrapping;
      atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.magFilter = THREE.LinearFilter; atlas.generateMipmaps = true; atlas.anisotropy = 1; atlas.name = 'atlante-fumo';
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
      m.uniforms.uAtlas = { value: atlas };
      m.vertexShader = vs; m.fragmentShader = FRAG; m.needsUpdate = true; drain.smokeLook = true;
    } catch (e) { console.warn(e.message); }
    return drain;
  });
}
