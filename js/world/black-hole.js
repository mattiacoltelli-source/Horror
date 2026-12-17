// Buco nero realistico (stile Gargantua): ogni pixel segue un raggio di luce piegato dalla gravita' di Schwarzschild.
// Ne escono da soli: l'ombra nera con il bordo netto, il disco di gas che si incurva sopra e sotto l'ombra (seconda immagine), l'anello di luce sottile,
// l'effetto Doppler (il lato che si avvicina e' molto piu' luminoso) e il rosso gravitazionale. Un solo quadrato con shader che guarda sempre la camera:
// nessuna texture, nessuna particella; il costo e' fisso (numero di passi), non dipende da quanto e' grande a schermo piu' di tanto.
//
// Unita' dello shader: 1 = raggio di Schwarzschild (rs). L'ombra ha raggio 2,598 rs; l'ultima orbita stabile del disco e' a 3 rs.
// `shadowRadius` (metri locali) e' il raggio visibile dell'ombra: rs = shadowRadius / 2,598.
import * as THREE from 'three';

export const BLACK_HOLE_DEFAULTS = {
  incl: 83,        // inclinazione del disco rispetto alla visuale (90 = di taglio)
  roll: 9,         // rotazione del disco sullo schermo (gradi)
  rin: 3.0,        // bordo interno del disco (rs)
  rout: 7.5,       // bordo esterno (rs)
  tail: 0,         // coda sottile oltre il bordo esterno (rs): allunga le due estremita' del disco come nei buchi neri visti di taglio (0 = come prima)
  bright: 1.0,     // luminosita' del disco
  doppler: 1.0,    // quanto il lato che si avvicina e' piu' luminoso
  speed: 1.0,      // velocita' di rotazione
  grain: 1.0,      // granulosita' e striature
  ring: 1.0,       // anello di luce attorno all'ombra
  halo: 1.0,       // bagliore morbido attorno
  warm: 0.0,       // 0 = oro caldo, + piu' rosso, - piu' bianco
  density: 1.0,    // opacita' del gas
  fil: 1.0,        // filamenti e nodi incandescenti nel disco
  swirl: 1.0,      // spirali di gas e polvere attorno al buco
  grade: 1.0,      // viraggio per canale: blu e verde calano piu' del rosso (oro-ambra acceso)
  hor: 1.0,        // orizzonte: alone sottile a tratti e leggera separazione fra ombra e gas (0 = come prima)
  micro: 1.0,      // dettagli fini del disco: fibre di plasma, ondulazioni, zone calde, pulsazioni lente (0 = come prima)
  contrast: 0.6,   // curva di contrasto finale
  far: 0,          // se > 0: il quadrato si disegna a questa distanza dalla camera (oltre colonne e muri), cosi' ogni cosa davanti lo copre
  push: 2.2,       // di quanto il quadrato viene spostato dietro al centro (in raggi dell'ombra), lungo la visuale
};

const VERT = `varying vec3 vWorld;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

const FRAG = `precision highp float;
varying vec3 vWorld;
uniform mat4 uWorldToHole; uniform mat3 uFrame; uniform vec3 uCam; uniform float uRs, uTime, uDtK, uIn, uOut, uTail, uBright, uDop, uSpeed, uGrain, uRing, uHalo, uWarm, uDens, uFade, uFil, uSwirl, uExt, uGrade, uContrast, uHor, uMicro, uSkyOn, uSkyBr;
uniform sampler2D uSkyTex; uniform mat3 uToSky;
float gT = .5;   // temperatura locale del gas (0..1), scritta da gas() e letta dal colore
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// cielo: stessa mappatura e stesso viraggio della cupola del gioco (panorama equirettangolare), cosi' dove la luce non e' piegata i due coincidono
vec3 skyCol(vec3 d) {
  vec2 uv = vec2(fract(atan(d.z, -d.x) / 6.2831853), 1.0 - acos(clamp(d.y, -1.0, 1.0)) / 3.14159265);
  vec3 c = texture2D(uSkyTex, uv).rgb; float l = dot(c, vec3(.3, .5, .2));
  return mix(vec3(l), c, .82) * .86 * uSkyBr;
}
// stelle: punti nel cielo piegato (si allungano e si moltiplicano da sole vicino al buco); una per cella, posizione e luminosita' casuali
float h1(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
vec3 starCol(vec3 d) {
  vec3 g = d * 140.0, cell = floor(g), f = fract(g);
  float h = h1(cell); if (h < .972) return vec3(0.0);
  vec3 sp = vec3(h1(cell + 11.1), h1(cell + 23.3), h1(cell + 37.9)) * .5 + .25;
  vec3 dd = f - sp; float e = exp(-dot(dd, dd) / .065);
  float br = .2 + .75 * pow(h1(cell + 51.7), 3.0), t = h1(cell + 71.3);
  vec3 tint = t < .2 ? vec3(1.0, .82, .62) : t < .4 ? vec3(.72, .85, 1.0) : vec3(.94, .96, 1.0);
  return tint * br * e * 3.0;
}
// gas del disco in (raggio rr in rs, angolo a): rotazione differenziale (dentro piu' veloce), striature lungo l'orbita, grumi
float gas(float rr, float a, float g) {
  float w = .55 * pow(rr / 3.0, -1.5) * uSpeed, aa = a - w * uTime;
  // ondulazioni: il raggio viene deformato lentamente, quindi bande e filamenti non sono cerchi perfetti
  rr += (vnoise(vec3(cos(aa) * 1.1, sin(aa) * 1.1, rr * .9 + uTime * .02)) - .5) * .24 * uMicro;
  vec3 q1 = vec3(cos(aa) * rr * .9, sin(aa) * rr * .9, rr * 2.2), q2 = vec3(cos(aa * 1.0 - w * uTime * .35) * rr * 2.6, sin(aa - w * uTime * .35) * rr * 2.6, rr * 9.0);
  float n = vnoise(q1) * .6 + vnoise(q2) * .4;
  float bands = .5 + .5 * sin(rr * 21.0 + 4.0 * vnoise(q1 * .7));
  float d = mix(.82, clamp(n * 1.35 * (.65 + .55 * bands), 0.0, 1.4), g);
  // grandi masse irregolari: il disco non e' mai un anello uniforme (zone dense e zone quasi vuote)
  float mass = .45 + 1.1 * vnoise(vec3(cos(aa) * 1.5, sin(aa) * 1.5, rr * .7));
  // filamenti: creste sottili che si avvolgono a spirale e scivolano lentamente verso l'interno
  float a2 = aa + rr * .55, fz = rr * 7.0 - uTime * .07 * uSpeed;
  float r1 = 1.0 - abs(2.0 * vnoise(vec3(cos(a2) * 2.2, sin(a2) * 2.2, fz)) - 1.0);
  float r2 = 1.0 - abs(2.0 * vnoise(vec3(cos(a2 + 1.7) * 5.0, sin(a2 + 1.7) * 5.0, fz * 2.4 + 3.0)) - 1.0);
  float fil = pow(r1, 7.0) * .95 + pow(r2, 9.0) * .7;
  // nodi incandescenti
  float knot = pow(vnoise(vec3(cos(aa) * 3.4, sin(aa) * 3.4, rr * 2.4 + uTime * .03)), 5.0) * 3.0;
  // dettagli fini: fibre di plasma sottili lungo l'orbita (strette in raggio, lunghe in angolo), irregolarita' di densita', zone piu' calde, pulsazioni lente
  vec3 q3 = vec3(cos(aa) * rr * .30, sin(aa) * rr * .30, rr * 34.0);
  float fib = pow(1.0 - abs(2.0 * vnoise(q3) - 1.0), 9.0);
  float fib2 = pow(1.0 - abs(2.0 * vnoise(vec3(cos(aa + .8) * rr * .5, sin(aa + .8) * rr * .5, rr * 58.0 - uTime * .04 * uSpeed)) - 1.0), 12.0);
  float irr = .6 + .8 * vnoise(vec3(cos(aa) * rr * 1.7, sin(aa) * rr * 1.7, rr * 5.0 + uTime * .03));
  gT = vnoise(vec3(cos(aa) * 1.6, sin(aa) * 1.6, rr * 1.8 + 5.0 + uTime * .015));
  float ph = vnoise(vec3(cos(aa) * 2.1, sin(aa) * 2.1, rr * 1.3 + 9.0));
  float pulse = 1.0 + .16 * sin(uTime * (.28 + .5 * ph) + 6.283 * vnoise(vec3(cos(aa) * 3.0, sin(aa) * 3.0, rr * 2.0 + 3.0))) * smoothstep(.35, .7, gT);
  float micro = mix(1.0, irr * (1.0 + fib * 1.1 + fib2 * .8) * pulse, clamp(uMicro, 0.0, 1.5));
  return d * mass * (1.0 + uFil * (fil * 2.3 + knot)) * micro;
}
void main() {
  vec3 pw = (uWorldToHole * vec4(vWorld, 1.0)).xyz / uRs;
  vec3 ro = (uWorldToHole * vec4(uCam, 1.0)).xyz / uRs;
  vec3 rd = normalize(pw - ro);
  // al sistema del disco (y = normale)
  vec3 p = uFrame * ro, v = uFrame * rd;
  float b = length(cross(p, v)), h2 = b * b;
  float T = 1.0, minR = 1e3; vec3 acc = vec3(0.0); int cross_n = 0; bool cap = false;
  // coordinate sul piano dello schermo (in rs): servono alle spirali esterne e a saltare i raggi lontanissimi dal disco
  vec3 fw = normalize(-ro), up0 = abs(fw.y) > .95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 rgt = normalize(cross(fw, up0)), upv = cross(rgt, fw);
  // punto dove il raggio incontra il piano del centro (il quadrato puo' essere spostato dietro: si usa la direzione del raggio, non la sua posizione)
  float tc = length(ro) / max(dot(rd, fw), 1e-3);
  vec2 sc = vec2(dot(rd, rgt), dot(rd, upv)) * tc; float rho = length(sc);
  // con la coda il disco arriva molto lontano ai lati, ma resta una fascia sottile: fuori dalla fascia non si marcia nessun raggio
  vec3 nh = vec3(uFrame[0][1], uFrame[1][1], uFrame[2][1]); vec2 nS = vec2(dot(nh, rgt), dot(nh, upv)); float nl = length(nS), cI = abs(dot(nh, fw)), outE = uOut + uTail;
  bool thin = uTail > 0.0 && rho > 9.0 && nl > .05 && abs(dot(sc, nS / nl)) > outE * cI / nl * 1.15 + 3.5;
  bool far = rho > outE * 1.3 || thin;
  if (!far) for (int i = 0; i < STEPS; i++) {
    float r = length(p); minR = min(minR, r);
    if (r < 1.0) { cap = true; break; }
    if (r > 36.0 && dot(p, v) > 0.0) break;
    float dt = clamp(.075 * (r - .85), .018, 1.7) * uDtK;   // uDtK > 1: passi piu' lunghi, meno calcoli (telefono in sofferenza)
    vec3 a = -1.5 * h2 * p / (r * r * r * r * r);
    vec3 v1 = normalize(v + a * dt); vec3 p1 = p + v1 * dt;
    if ((p.y > 0.0) != (p1.y > 0.0) && cross_n < 3) {
      float k = p.y / (p.y - p1.y); vec3 q = mix(p, p1, k); float rr = length(q.xz);
      if (rr > uIn && rr < uOut + uTail) {
        float t = (rr - uIn) / (uOut - uIn), ang = atan(q.z, q.x);
        float dens = gas(rr, ang, uGrain);
        // profilo: piu' luminoso dentro, si spegne verso fuori; bordo interno morbido
        float prof = pow(uIn / rr, 2.5) * smoothstep(0.0, .04, t) * (1.0 - smoothstep(.45, 1.0, t));
        if (uTail > 0.0) {   // coda: cala piano e lascia due punte lunghe e sottili ai lati
          float tt = clamp((rr - uOut + 2.0) / (uTail + 2.0), 0.0, 1.0);
          prof = max(prof, pow(uIn / rr, 1.1) * .34 * pow(1.0 - tt, 2.1) * smoothstep(.3, .6, t));
          dens = mix(dens, .85, smoothstep(.75, 1.25, t) * .7);   // fibre e grumi si distendono: la punta e' una linea liscia, non un fascio di righe
        }
        // colore: oro-bianco dentro -> arancio -> rosso bruciato fuori
        vec3 hot = vec3(1.0, .84, .55), mid = vec3(.98, .48, .13), cold = vec3(.5, .12, .035);
        vec3 col = mix(mix(hot, mid, smoothstep(.0, .42, t)), cold, smoothstep(.35, .95, t));
        if (uTail > 0.0) col = mix(col, vec3(.98, .5, .17), smoothstep(.7, 1.3, t) * .75);   // punte arancio, non rosso spento
        col = mix(col, col * vec3(1.0, .72, .52), clamp(uWarm, 0.0, 1.0)); col = mix(col, vec3(dot(col, vec3(.33))) * vec3(1.0, .96, .9), clamp(-uWarm, 0.0, 1.0));
        // Doppler + beaming: tangente di rotazione (antioraria vista da +y), verso la camera = -v
        vec3 tg = normalize(vec3(-q.z, 0.0, q.x)); float beta = min(.62, sqrt(.5 / max(rr - 1.0, .3)));
        float cth = dot(tg, -v), D = sqrt(1.0 - beta * beta) / (1.0 - beta * cth);
        float dopp = mix(1.0, pow(D, 3.0), uDop);
        col = mix(col * vec3(1.0, .78, .6), col * vec3(1.08, 1.04, 1.0), clamp(mix(.5, D * .6, uDop), 0.0, 1.0));
        col *= mix(vec3(1.0), mix(vec3(1.0, .84, .62), vec3(1.07, 1.02, .88), gT), clamp(uMicro, 0.0, 1.0));   // zone piu' ambra / piu' oro
        float red = sqrt(max(1.0 - 1.0 / rr, .0));          // rosso gravitazionale
        float I = prof * dens * dopp * red * uBright * (cross_n == 0 ? 1.0 : (cross_n == 1 ? .78 : .5));
        float al = clamp(prof * 1.6 * dens * uDens, 0.0, .92);
        acc += T * col * I * 2.0;
        T *= 1.0 - al;
      }
      cross_n++;
    }
    p = p1; v = v1;
  }
  // bordo dell'ombra senza scalini: usa il parametro d'impatto (raggio critico 2,598)
  float w = max(fwidth(b), .012);
  float shadow = 1.0 - smoothstep(2.598 - w, 2.598 + w, b);
  float cov = cap ? 1.0 : 0.0; cov = max(cov * (1.0 - smoothstep(2.598 + w, 2.598 + 3.0 * w, b)), shadow);
  vec3 add = vec3(0.0);
  float th0 = atan(sc.y, sc.x);
  // orizzonte: alone presente solo in alcune porzioni del bordo, quasi fermo; e una lieve fascia piu' scura fra l'ombra e il gas incandescente
  float azp = smoothstep(.2, .8, vnoise(vec3(cos(th0) * 1.4, sin(th0) * 1.4, uTime * .01)));
  acc *= 1.0 - clamp(uHor, 0.0, 1.0) * .42 * exp(-pow((b - 2.86) / .17, 2.0)) * (.55 + .45 * (1.0 - azp));
  // spirali esterne: bracci di gas e polvere illuminati dal disco, che si avvolgono attorno al buco
  float th = atan(sc.y, sc.x), sp = th * 2.0 + log(max(rho, 1.0)) * 3.4 - uTime * .035 * uSpeed;
  float arms = pow(.5 + .5 * sin(sp), 3.2);
  vec3 qq = vec3(cos(sp) * 1.7, sin(sp) * 1.7, log(max(rho, 1.0)) * 3.2 - uTime * .02);
  float tex = vnoise(qq) * .6 + vnoise(qq * 2.7 + 7.0) * .4;
  float fall = smoothstep(2.7, 4.5, rho) * exp(-(rho - 4.0) / (uOut * .5)) * (1.0 - smoothstep(uExt * .72, uExt, rho));
  float side = .72 + .28 * cos(th - .35);
  add += vec3(1.0, .46, .14) * arms * (tex * tex * 1.6) * fall * side * .24 * uSwirl;
  if (!cap) {
    // anello fotonico: i raggi che sfiorano r = 1,5 prima di scappare; piu' fine e luminoso dell'alone
    float ring = exp(-pow((minR - 1.56) / .09, 2.0)) * smoothstep(2.4, 2.9, b);
    float ring2 = mix(exp(-pow((b - 2.64) / (.05 + w), 2.0)) * .6,
      (exp(-pow((b - 2.655) / (.045 + w), 2.0)) * .3 + exp(-pow((b - 2.76) / .22, 2.0)) * .3) * (.25 + 1.25 * azp), clamp(uHor, 0.0, 1.0));   // sfumato, a tratti, niente linea continua
    add += mix(vec3(1.0, .74, .38), vec3(1.0, .64, .3), clamp(uHor, 0.0, 1.0)) * (ring * .55 * mix(1.0, .3 + 1.1 * azp, clamp(uHor, 0.0, 1.0)) + ring2) * uRing;
    add += vec3(.95, .55, .22) * exp(-(b - 2.6) * 1.15) * smoothstep(2.55, 3.1, b) * .085 * uHalo;
    // alone volumetrico: luce del gas vicino all'orizzonte vista da lontano (forma chiusa della somma lungo il raggio: niente bloom a piu' passaggi, nessun bordo)
    add += vec3(1.0, .56, .2) * (exp(-b * .14) / sqrt(b * b + 1.0)) * .3 * uHalo * (1.0 - .6 * uSkyOn) * (1.0 - cov);   // mai dentro l'ombra (con il cielo piegato il fondo ha gia' la sua luce)
  }
  add += vec3(.95, .5, .18) * exp(-(b - 2.6) * .75) * smoothstep(2.6, 3.1, b) * .012 * uHalo * uHor * (1.0 - cov);   // la luce dell'anello sfuma nella fascia fra ombra e gas
  vec3 rgb = (acc + add) * uFade;
  float alpha = clamp(max(cov, 1.0 - T), 0.0, 1.0) * uFade;
  // curva morbida che conserva il colore: i toni alti vanno verso l'oro, non verso il bianco bruciato
  float Lm = max(max(rgb.r, rgb.g), rgb.b); float mm = 1.0 - exp(-Lm * 1.25); vec3 hue = rgb / max(Lm, 1e-4);
  rgb = mix(hue, vec3(1.0, .84, .58), smoothstep(.5, 1.0, mm) * .55) * mm;
  // viraggio per canale + contrasto (equivalente leggero del color grading finale)
  rgb = pow(max(rgb, vec3(0.0)), vec3(1.0 + .3 * uGrade, 1.0 + .2 * uGrade, 1.0 + .02 * uGrade)) * (1.0 + .18 * uGrade);
  rgb = clamp(rgb, 0.0, 1.0); rgb = mix(rgb, rgb * rgb * (3.0 - 2.0 * rgb), clamp(uContrast, 0.0, 1.0));
  // sfondo piegato dal buco nero: il cielo (nebulosa + stelle) segue il raggio deviato; verso l'ombra si scurisce e vira al caldo
  float mask = 0.0;
  if (uSkyOn > .5) {
    mask = (1.0 - smoothstep(8.0, 11.5, b)) * uFade;
    if (mask > .001 && cov < .999) {
      vec3 vh = v * uFrame;                                  // sistema del disco -> sistema del buco
      float kd = (1.0 - smoothstep(4.5, 8.0, b)) * .75;              // la deviazione si spegne verso il bordo: fuori coincide col cielo vero
      vec3 ds = uToSky * normalize(mix(rd, vh, kd));
      vec3 sky = skyCol(ds) + starCol(ds) * mask;
      float nk = smoothstep(6.5, 2.7, b); nk *= nk;
      sky *= 1.0 - .5 * nk; sky = mix(sky, sky * vec3(1.05, .84, .68), nk * .5);
      rgb += pow(sky, vec3(2.2)) * T * (1.0 - cov) * mask;
    }
  }
  float objA = alpha; alpha = objA + (1.0 - objA) * mask;
  #ifdef BEHIND
  if (alpha < .02) discard;
  gl_FragDepth = (objA > .02 || mask > .98) ? gl_FragCoord.z : 1.0;   // le stelle vere restano nascoste solo dove la lente ha gia' ridisegnato il cielo
  #endif
  gl_FragColor = vec4(rgb, alpha);
  #include <colorspace_fragment>
}`;

// shadowRadius: raggio visibile dell'ombra, in unita' locali del gruppo; extent: mezzo lato del quadrato in rs
export function createBlackHoleLens({ shadowRadius = 4.6, quality = 'high', reduced = false, params = {}, behind = false } = {}) {
  const P = { ...BLACK_HOLE_DEFAULTS, ...params };
  const rs = shadowRadius / 2.598;
  const steps = quality === 'low' ? 56 : quality === 'medium' ? 80 : 110;
  const uniforms = {
    uWorldToHole: { value: new THREE.Matrix4() }, uDtK: { value: 1 }, uFrame: { value: new THREE.Matrix3() }, uCam: { value: new THREE.Vector3() }, uRs: { value: rs }, uTime: { value: 0 },
    uIn: { value: P.rin }, uOut: { value: P.rout }, uTail: { value: P.tail }, uBright: { value: P.bright }, uDop: { value: P.doppler }, uSpeed: { value: P.speed }, uGrain: { value: P.grain },
    uRing: { value: P.ring }, uHalo: { value: P.halo }, uWarm: { value: P.warm }, uDens: { value: P.density }, uFade: { value: 1 }, uFil: { value: P.fil }, uSwirl: { value: P.swirl }, uGrade: { value: P.grade }, uContrast: { value: P.contrast }, uHor: { value: P.hor }, uMicro: { value: P.micro }, uSkyOn: { value: 0 }, uSkyBr: { value: .85 }, uSkyTex: { value: null }, uToSky: { value: new THREE.Matrix3() }, uExt: { value: 12 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG, defines: behind ? { STEPS: steps, BEHIND: 1 } : { STEPS: steps }, transparent: !behind, depthWrite: behind, depthTest: true, fog: false, toneMapped: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const extY = () => Math.max(P.rout * 1.7, 12), extX = () => Math.max(extY(), (P.rout + P.tail) * 1.2 + 1);   // il quadrato e' un rettangolo lungo l'asse del disco: la coda e' sottile, non serve coprire tutto attorno
  const geometry = new THREE.PlaneGeometry(1, 1);
  const mesh = new THREE.Mesh(geometry, material); mesh.name = 'buco-nero-lente'; mesh.renderOrder = behind ? -12 : 2; mesh.frustumCulled = false;
  // behind: disegnato nel passo opaco subito dopo il cielo e scrive la profondita': ogni elemento piu' vicino lo copre, stelle e nebulose piu' lontane restano nascoste dall'ombra
  const tmp = { n: new THREE.Vector3(0, 1, 0), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), m: new THREE.Matrix4(), rs: new THREE.Matrix4(), rg: new THREE.Matrix4(), ref: new THREE.Vector3(0, 0, 1) };
  const shadowR = shadowRadius;
  const L = { mesh, uniforms, material, params: P, rs, time: 0, dispose() { geometry.dispose(); material.dispose(); } };
  // direzione (dal buco verso il punto da cui lo si guarda di solito, in coordinate locali del gruppo): serve a orientare il disco
  L.setReferenceView = (dirLocal) => { tmp.ref.copy(dirLocal).normalize(); L.orient(); };
  // il disco ha la normale inclinata di `incl` gradi dalla visuale di riferimento; roll lo ruota sullo schermo
  L.orient = () => {
    const vdir = tmp.ref, up = Math.abs(vdir.y) > .98 ? tmp.b.set(1, 0, 0) : tmp.b.set(0, 1, 0);
    const bu = tmp.a.copy(up).addScaledVector(vdir, -up.dot(vdir)).normalize(), cu = tmp.c.crossVectors(vdir, bu);
    const i = THREE.MathUtils.degToRad(P.incl), r = THREE.MathUtils.degToRad(P.roll);
    const n = new THREE.Vector3().copy(vdir).multiplyScalar(Math.cos(i)).addScaledVector(bu, Math.sin(i) * Math.cos(r)).addScaledVector(cu, Math.sin(i) * Math.sin(r)).normalize();
    // asse x del disco: perpendicolare alla normale, vicino a "sinistra" dello schermo
    const x = new THREE.Vector3().crossVectors(n, vdir); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize();
    const z = new THREE.Vector3().crossVectors(x, n).normalize();
    const R = new THREE.Matrix4().makeBasis(x, n, z).invert();   // locale -> sistema del disco
    uniforms.uFrame.value.setFromMatrix4(R); tmp.n.copy(n);
  };
  L.apply = () => {
    uniforms.uIn.value = P.rin; uniforms.uOut.value = Math.max(P.rout, P.rin + .4); uniforms.uTail.value = P.tail; uniforms.uBright.value = P.bright; uniforms.uDop.value = P.doppler; uniforms.uSpeed.value = P.speed;
    uniforms.uGrain.value = P.grain; uniforms.uRing.value = P.ring; uniforms.uHalo.value = P.halo; uniforms.uWarm.value = P.warm; uniforms.uDens.value = P.density; uniforms.uFil.value = P.fil; uniforms.uSwirl.value = P.swirl; uniforms.uGrade.value = P.grade; uniforms.uContrast.value = P.contrast; uniforms.uHor.value = P.hor; uniforms.uMicro.value = P.micro; uniforms.uExt.value = Math.max(P.rout * 1.7, 12); L.orient();
  };
  // chiamare ad ogni fotogramma: il quadrato guarda la camera e lo shader riceve la matrice del gruppo
  L.update = (dt, camera) => {
    if (dt > 0 && Number.isFinite(dt)) L.time += dt; uniforms.uTime.value = reduced ? 0 : L.time;
    const parent = mesh.parent; if (!parent || !camera) return;
    parent.updateWorldMatrix(true, false);
    tmp.m.copy(parent.matrixWorld).invert(); uniforms.uWorldToHole.value.copy(tmp.m);
    uniforms.uCam.value.copy(camera.position);
    if (skyObj && uniforms.uSkyOn.value > .5) { skyObj.updateWorldMatrix(true, false); tmp.rs.extractRotation(skyObj.matrixWorld).transpose(); tmp.rg.extractRotation(parent.matrixWorld); uniforms.uToSky.value.setFromMatrix4(tmp.rs.multiply(tmp.rg)); }
    // il quadrato sta un po' dietro al centro (lungo la visuale: stessa immagine, scala compensata): cosi' non viene tagliato dalla sfera nera
    // e non si sovrappone alle colonne che stanno dietro al buco; le colonne davanti lo coprono normalmente
    const cl = tmp.a.copy(camera.position).applyMatrix4(tmp.m), dist = Math.max(cl.length(), 1e-3), ws = tmp.b.setFromMatrixScale(parent.matrixWorld).x || 1, off = Math.max(P.push * shadowR, P.far / ws - dist);   // far e' in metri del mondo: con la crescita il gruppo si ingrandisce e il quadrato non deve uscire dal piano lontano della camera
    mesh.position.copy(cl).multiplyScalar(-off / dist); mesh.lookAt(camera.position);
    const k = 2 * rs * (dist + off) / dist;
    // disco visto di taglio: il rettangolo si gira lungo l'asse del disco sullo schermo e si allunga solo li' (con la coda sarebbe 5 volte l'area di un quadrato)
    const ax = tmp.b.set(1, 0, 0).applyQuaternion(mesh.quaternion), nx = tmp.n.dot(ax), ay = tmp.c.set(0, 1, 0).applyQuaternion(mesh.quaternion), ny = tmp.n.dot(ay);
    if (P.tail > 0 && Math.hypot(nx, ny) > .5) { mesh.rotateZ(Math.atan2(nx, -ny)); mesh.scale.set(extX() * k, extY() * k, 1); }
    else mesh.scale.setScalar(Math.max(extX(), extY()) * k);
  };
  // cielo da piegare: panorama condiviso + oggetto cupola (ne serve la rotazione); finche' il panorama non e' pronto la lente non ridisegna lo sfondo
  let skyObj = null;
  L.setSky = ({ texture, object, brightness = .85, ready = null }) => {
    skyObj = object; uniforms.uSkyTex.value = texture; uniforms.uSkyBr.value = brightness;
    const on = () => { uniforms.uSkyOn.value = 1; }; if (ready && ready.then) ready.then(ok => { if (ok !== false) on(); }); else on();
  };
  // k = 1 qualita' piena; k < 1 integra i raggi con passi piu' lunghi (fino a 1,6 volte): lo schermo resta uguale, il costo cala
  L.detail = 1;
  L.setDetail = (k) => { const c = THREE.MathUtils.clamp(k, .5, 1); if (c === L.detail) return; L.detail = c; uniforms.uDtK.value = 1 + (1 - c) * 1.2; };
  L.apply();
  return L;
}
