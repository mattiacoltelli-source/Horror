// Look cinematografico del fumo del mostro del tunnel (solo Alice). Non tocca il sistema di spostamento, la regia, gli occhi ne' la dissolvenza:
// sostituisce solo il modo in cui ogni batuffolo viene disegnato e aggiunge moto interno alla materia.
//  - atlante di 6 texture di fumo (massa densa, vortice, ciuffi, turbolento, velo, filamenti), generato fuori linea con un campo di flusso a rotore (inchiostro advetto):
//    canali R = densita', G = filamenti sottili, B = ombreggiatura; si carica una volta all'avvio come gli occhi, mai durante l'incontro;
//  - ogni istanza sceglie due tessere diverse e le deforma in continuo (vortice interno, scorrimento di due campi di rumore a scale diverse): niente ripetizioni ne' dischi;
//  - nucleo nero e denso, masse intermedie turbolente, filamenti esterni grigio scuro piu' leggeri e trasparenti, con un velo di luce sui bordi sottili;
//  - crepe incandescenti rosso cremisi, rarissime e sottili, dentro la massa: ogni tanto (al massimo 1-3, con pause senza nessuna) un batuffolo del busto ne mostra una; sono calcolate nello stesso
//    shader del fumo (nessuna mesh o texture in piu'), seguono le correnti perche' stanno nel batuffolo e sono coperte dalle masse davanti;
//  - moto interno: rotori a piu' scale sfasati per ogni massa, con masse che si staccano dal corpo e si riuniscono.
import * as THREE from 'three';

const FRAG = `uniform sampler2D uMap, uNoise, uAtlas; uniform vec3 uColor; uniform float uTime;
  varying vec2 vUv; varying float vAlpha, vErode, vSeed, vTint, vEmb, vCore, vTile, vCrk, vCs;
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
    vec3 dark = vec3(.052, .057, .068), lightc = mix(vec3(dot(uColor, vec3(.333))), uColor, .45) * (2.094 * vTint);   // filamenti: prova +10% (precedente: 1.904)
    vec3 col = mix(dark, lightc, L);
    // brace sul bordo che si consuma (dissolvenza invariata)
    float rim = 4.0 * er * (1.0 - er), burn = vEmb * rim * rim * smoothstep(.5, .72, n.b + .15 * c) * smoothstep(.1, .5, m);
    col = mix(col, vec3(.7, .05, .006) * (.9 + 1.8 * burn), clamp(burn * 2.6, 0.0, 1.0));
    a = mix(a, 1.0, burn * .55);
    float aF = min(1.0, a * va);
    // crepa incandescente: solo dentro il fumo (non sui bordi), sottile almeno ~1 px, spezzata e con un ramo; la coprono i batuffoli disegnati dopo
    if (vCrk > .004) {
      vec2 cp = rot(q + w * .9, vCs * 6.2832) - (vec2(fract(vCs * 91.7), fract(vCs * 47.3)) - .5) * .26;
      float L = .24 + .2 * fract(vCs * 17.3), s1 = vCs * 31.0, s2 = vCs * 57.0;
      float x = cp.x, yp = .05 * (abs(fract(x * 5.5 + s1) - .5) * 2.0 - .5) + .016 * (abs(fract(x * 19.0 + s2) - .5) * 2.0 - .5);
      float px = fwidth(vUv.x), hw = max(.0032, .75 * px), aa = max(.0011, .6 * px), thinK = clamp(.0032 / hw, .75, 1.0);
      float along = abs(x) / L, seg = 1.0 - smoothstep(.55, 1.0, along);
      seg *= smoothstep(.3, .46, texture2D(uNoise, vec2(x * 3.1 + vCs * 9.0, vCs * 5.0)).r);   // tratti spezzati
      float cov = (1.0 - smoothstep(hw - aa, hw + aa, abs(cp.y - yp) / 1.35)) * seg;
      float xb = (fract(vCs * 23.1) - .5) * L * 1.1, yb0 = .05 * (abs(fract(xb * 5.5 + s1) - .5) * 2.0 - .5) + .016 * (abs(fract(xb * 19.0 + s2) - .5) * 2.0 - .5);
      vec2 pb = rot(cp - vec2(xb, yb0), fract(vCs * 5.7) < .5 ? .75 : -.75);   // un ramo corto
      float yb = .03 * (abs(fract(pb.x * 9.0 + s2) - .5) * 2.0 - .5);
      float covB = (1.0 - smoothstep(hw * .7 - aa, hw * .7 + aa, abs(pb.y - yb) / 1.3)) * step(0.0, pb.x) * (1.0 - smoothstep(.4, 1.0, pb.x / (L * .55)));
      float I = max(cov * (.55 + .45 * (1.0 - along)), covB * .6) * thinK;
      float ka = clamp(I * vCrk * smoothstep(.06, .34, a), 0.0, 1.0);
      col = mix(col, vec3(.58, .018, .013), ka); aF = max(aF, ka * .95);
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
      vs = swap(vs, 'varying vec2 vUv; varying float vAlpha, vErode, vSeed, vTint, vEmb;', 'varying vec2 vUv; varying float vAlpha, vErode, vSeed, vTint, vEmb, vCore, vTile, vCrk, vCs;');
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
        // crepe: tre "posti" con periodi diversi (8-19 s); a ogni ciclo, a un istante e con una durata casuali (2.8-5 s), un solo batuffolo del busto (scelto a caso) la mostra;
        // nascono piano, pulsano appena e si perdono nel fumo; alcuni cicli restano vuoti, quindi capitano pause senza nessuna crepa
        float crk = 0.0, crs = 0.0;
        if (kind < .5) {
          float ii = float(gl_InstanceID);   // i batuffoli si disegnano in ordine di istanza: si scelgono quelli tardi (90-127: busto basso e fianchi), meno coperti da quelli dopo
          for (int s = 0; s < 3; s++) {
            float fs = float(s), P = 8.3 + 3.6 * fs + .9 * fs * fs, tt = uTime + 41.0 * fs, n = floor(tt / P), u = tt - n * P;
            vec3 hh = fract(sin(vec3(n * 12.9898 + fs * 78.233, n * 39.346 + fs * 11.135, n * 26.651 + fs * 52.917)) * 43758.5453);
            vec2 h2 = fract(sin(vec2(n * 7.13 + fs * 3.1, n * 21.7 + fs * 9.3)) * 24634.6345);
            float x = (u - P * (.05 + .35 * hh.y)) / (2.8 + 2.2 * hh.z);
            float env = smoothstep(0.0, .4, x) * (1.0 - smoothstep(.55, 1.0, x)) * step(0.0, x) * step(x, 1.0);
            float pulse = .7 + .2 * sin(u * 2.1 + h2.y * 6.28) + .1 * sin(u * 4.7 + hh.x * 6.28);
            float c2 = env * pulse * step(.18, h2.x) * step(abs(ii - (90.0 + floor(hh.x * 38.0))), .5);
            if (c2 > crk) { crk = c2; crs = fract(hh.y * 13.7 + n * .618 + fs * .31); }
          }
        }
        vCrk = crk * smoothstep(.9, 1.0, uForm) * (1.0 - smoothstep(.0, .25, uDissolve)); vCs = crs;`);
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
