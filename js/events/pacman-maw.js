// La bocca del Pac-Man in volume: non e' piu' un triangolo ritagliato nel disco. La testa e' una sfera con un cuneo scavato,
// che si gira di tre quarti; i raggi la attraversano e trovano palato, gola, lingua, denti e fili di saliva veri.
// Costa solo sui pixel che guardano dentro la bocca: dove il primo punto incontrato e' la pelle ci si ferma subito.
// Riferimento del modello: x = avanti (verso cui si apre), y = da una mascella all'altra (negativo = quella di sopra), z = asse del cardine.
// La carne e' una fotografia (assets/tex/maw_flesh.webp) stesa sulle mascelle: pieghe del palato avanti, fondo liscio e venato sotto.
// Si usa dentro lo shader del cielo (hall-eclipse.js): servono h3, vn, fbm.
export const MAW_GLSL = `
  vec3 mawModel(vec3 v, float b) { float c = cos(b), s = sin(b); return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }
  vec3 mawView(vec3 p, float b) { float c = cos(b), s = sin(b); return vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c); }
  uniform sampler2D uFlesh; uniform float uFleshOn;
  float mawOpen;   // quanto e' aperta (0..1): da lei crescono gola, palato, denti
  vec2 mawA;       // coseno e seno di mezzo angolo della bocca
  // il vuoto della bocca (negativo = aria): cuneo, palato a cupola, gola che sprofonda, labbro in rilievo
  float mawCavity(vec3 p) {
    float ay = abs(p.y), wedge = ay * mawA.x - p.x * mawA.y;
    float face = length(vec2(p.x, p.z));
    wedge -= .15 * mawOpen * (1. - smoothstep(.42, .82, face)) * smoothstep(.0, .3, p.x);
    vec3 a = vec3(.20, 0., 0.), ba = vec3(-.62, 0., -.06), pa = p - a;
    float throat = length((pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)) * vec3(1., 1.25, .9)) - .27 * mawOpen;
    float h = clamp(.5 + .5 * (throat - wedge) / .09, 0., 1.);
    float d = mix(throat, wedge, h) - .09 * h * (1. - h);
    float lip = (length(p) - .945) / .04;
    return d + .030 * exp(-lip * lip) * mawOpen;
  }
  float mawRow(vec3 p, float u, float h, float phi, float rad, float step_, float shift, float len, float fat, float seed) {
    float id = floor(phi / step_ - shift + .5);
    float pc = clamp((id + shift) * step_, -1.22, 1.22);
    float r1 = h3(vec3(id + 7., sign(p.y) + 2., seed));
    float fang = exp(-pow((abs(pc) - .62) / .13, 2.));
    float L = len * (.7 + .6 * r1 + .85 * fang) * mawOpen;
    if (L < .004) return 1.;
    float k = clamp(h / L, 0., 1.);
    vec2 base = rad * vec2(cos(pc), sin(pc)) * (1. - .13 * k * k);   // la punta piega verso la gola
    float lat = length(vec2(u, p.z) - base);
    return max(lat - fat * (.85 + .35 * r1 + .55 * fang) * pow(1. - k * .94, .8), max(-h - .05, h - L)) * .72;
  }
  float mawTeeth(vec3 p) {
    float ay = abs(p.y), u = p.x * mawA.x + ay * mawA.y, h = p.x * mawA.y - ay * mawA.x;   // lungo la mascella e in altezza dentro la bocca
    if (h < -.09 || u < .25) return .09;
    float phi = atan(p.z, u), s = p.y < 0. ? 0. : .5;
    float d = min(mawRow(p, u, h, phi, .835, .255, s, .130, .040, 1.), mawRow(p, u, h, phi, .645, .52, s + .25, .040, .022, 5.));
    return max(d, length(p) - .975);   // mai fuori dalla palla
  }
  float mawTongue(vec3 p) {
    if (p.y < 0.) return 1.;
    float u = p.x * mawA.x + p.y * mawA.y, h = p.x * mawA.y - p.y * mawA.x;
    vec3 q = vec3((u - .40) / .36, (h + .055 - .05 * sin(u * 4.2)) / .115, p.z / (.23 + .05 * smoothstep(.2, .6, u)));
    float d = (length(q) - 1.) * .105;
    return d + .020 * exp(-p.z * p.z / .0012) * smoothstep(.15, .45, u) + (1. - mawOpen) * .2;
  }
  float mawMap(vec3 p) { return min(max(length(p) - 1., -mawCavity(p)), min(mawTeeth(p), mawTongue(p))); }
  // livello di dettaglio fisso: dentro un ciclo di raggi le derivate non sono affidabili
  vec3 mawTex(vec2 uv) { return textureLod(uFlesh, uv, 1.3).rgb; }

  // p: punto della sagoma nel riferimento della bocca (x lungo la bocca). Torna 0 = pelle di fuori, 1 = dentro (colore in col), 2 = si vede attraverso.
  float maw(vec2 p, float ang, float turn, vec2 mv, vec2 kv, out vec3 col, out float depth, out float rim) {
    col = vec3(0.); depth = -2.; rim = 0.;
    float r2 = dot(p, p);
    if (ang < .045 || r2 >= 1.) return 0.;
    mawA = vec2(cos(ang), sin(ang)); mawOpen = smoothstep(.05, .42, ang);
    float z = sqrt(1. - r2);
    vec3 ro = mawModel(vec3(p, 1.3), turn), rd = mawModel(vec3(0., 0., -1.), turn);
    float t = 1.3 - z, far = 1.3 + z;
    vec3 x = ro + rd * t;
    depth = z;
    if (mawCavity(x) > 0.) return 0.;
    bool through = false;
    for (int i = 0; i < 56; i++) {
      x = ro + rd * t;
      float d = mawMap(x);
      if (d < .0022) break;
      t += max(d, .006) * .85;
      if (t > far) { through = true; break; }
    }
    if (through) { depth = -2.; return 2.; }   // si passa da parte a parte: la' dietro c'e' il cielo
    depth = 1.3 - t;
    const vec2 e = vec2(1., -1.) * .004;
    vec3 n = normalize(e.xyy * mawMap(x + e.xyy) + e.yyx * mawMap(x + e.yyx) + e.yxy * mawMap(x + e.yxy) + e.xxx * mawMap(x + e.xxx));
    vec3 nv = mawView(n, turn), N = vec3(nv.x * mv + nv.y * kv, nv.z);
    vec3 Lk = normalize(vec3(.55, .62, .56)), Lp = normalize(vec3(-.15, -.88, .45)), V = vec3(0., 0., 1.);
    float key = max(dot(N, Lk), 0.), portal = max(dot(N, Lp), 0.), fill = max(N.z, 0.);
    float spec = pow(max(dot(N, normalize(Lk + V)), 0.), 34.) + .7 * pow(max(dot(N, normalize(Lp + V)), 0.), 26.);
    // piu' si va in fondo, piu' e' buio
    float ao = mix(.04, 1., smoothstep(.16, .72, length(x))) * (.55 + .45 * smoothstep(-.02, .10, mawCavity(x + n * .10) * -1.));
    float teeth = mawTeeth(x), tongue = mawTongue(x), ay = abs(x.y);
    float u = x.x * mawA.x + ay * mawA.y, h = x.x * mawA.y - ay * mawA.x;
    // la foto segue la mascella: di traverso la larghezza, in lungo dal cardine al labbro. Il suo chiaroscuro fa anche da rilievo
    vec2 uv = vec2(.5 + x.z * .62, x.y < 0. ? u * .95 + .06 : u * .55 + .02);
    if (tongue < .006) uv = vec2(.5 + x.z * 1.3, u * .7 + .12);
    vec3 photo = mawTex(uv);
    if (uFleshOn > .5 && teeth >= .006) {
      float l0 = dot(photo, vec3(.3, .59, .11));
      float lu = dot(mawTex(uv + vec2(0., .006)), vec3(.3, .59, .11)) - l0, lz = dot(mawTex(uv + vec2(.006, 0.)), vec3(.3, .59, .11)) - l0;
      vec3 bent = normalize(n - 3.2 * (lu * vec3(mawA.x, sign(x.y) * mawA.y, 0.) + lz * vec3(0., 0., 1.)));
      nv = mawView(bent, turn); N = vec3(nv.x * mv + nv.y * kv, nv.z);
      key = max(dot(N, Lk), 0.); portal = max(dot(N, Lp), 0.); fill = max(N.z, 0.);
      spec = pow(max(dot(N, normalize(Lk + V)), 0.), 34.) + .7 * pow(max(dot(N, normalize(Lp + V)), 0.), 26.);
    }
    float grain = vn(x * 38.), blot = fbm(x * 7.5 + 3.);
    vec3 alb; float wet = 1.;
    if (teeth < .006) {
      // avorio sporco: scuro e macchiato alla radice, lucido in punta
      float tip = smoothstep(.0, .11, h);
      alb = mix(vec3(.030, .014, .012), vec3(.200, .160, .105), tip) * (.55 + .75 * vn(x * vec3(55., 20., 55.)));
      alb *= 1. - .45 * smoothstep(.55, .8, vn(x * 17.));
      wet = .55; ao = max(ao * .85, .14); portal *= .25;
    } else if (tongue < .006) {
      alb = mix(vec3(.062, .016, .030), vec3(.125, .042, .058), blot) * (.7 + .6 * grain);
      if (uFleshOn > .5) alb = photo * vec3(1.55, 1.0, 1.15) * (.8 + .4 * grain);
      alb *= 1. - .55 * exp(-x.z * x.z / .0007);
      wet = .8;
    } else {
      // carne: pieghe del palato, venature, gengiva piu' chiara sotto i denti
      float rugae = sin(u * 44. + vn(x * 6.) * 5.) * .5 + .5;
      alb = mix(vec3(.026, .008, .018), vec3(.092, .028, .042), blot) * (.72 + .46 * rugae * smoothstep(.75, .4, u) + .25 * (grain - .5));
      alb *= 1. - .45 * smoothstep(.62, .78, vn(x * vec3(13., 5., 13.)));
      float gum = exp(-pow((length(vec2(u, x.z)) - .76) / .12, 2.)) * smoothstep(.09, .0, h);
      alb = mix(alb, vec3(.075, .034, .048) * (.8 + .4 * grain), gum * .8);
      wet = .55 + .45 * blot;
      if (uFleshOn > .5) { portal *= .45; alb = mix(vec3(dot(photo, vec3(.3, .59, .11))), photo, .78) * mix(1.1, 1.55, blot) * (1. + .18 * gum); wet = .35 + .5 * smoothstep(.08, .24, dot(photo, vec3(.3, .59, .11))); }
    }
    col = alb * (.16 + 1.15 * key + .24 * fill) + alb * vec3(.8, .3, 1.3) * portal * .7;
    col += (vec3(.20, .23, .34) * spec) * wet * (.5 + .8 * vn(x * 24. + uTime * .25));
    col *= ao * mix(.04, 1., smoothstep(-.12, .34, x.x));   // in gola e' nero
    col *= mix(1., .6, smoothstep(.05, -.45, x.z) * step(.006, teeth));   // il lato di la' un po' in ombra, ma si legge
    col += vec3(.010, .001, .022) * smoothstep(-.1, -.42, x.x) * uSuck;
    rim = smoothstep(.885, .99, length(x));   // il labbro sfuma nella pelle di fumo
    return 1.;
  }

  // fili di saliva tesi fra le due mascelle: spariscono uno alla volta quando la bocca si spalanca
  vec4 mawStrands(vec2 p, float depth, float ang, float turn) {
    vec4 acc = vec4(0.);
    if (ang < .1 || dot(p, p) > .96) return acc;
    float c = cos(ang), s = sin(ang);
    for (int i = 0; i < 4; i++) {
      float fi = float(i), r1 = h3(vec3(fi, 2., 8.)), r2 = h3(vec3(fi, 5., 1.));
      float u = .60 + .25 * r1, z = (fi - 1.5) * .29 + (r2 - .5) * .12;
      float alive = 1. - smoothstep(.60 + .16 * r2, .68 + .16 * r2, ang);
      if (alive <= 0.) continue;
      vec3 A = mawView(vec3(u * c, -u * s, z), turn), B = mawView(vec3(u * c * (.92 + .1 * r2), u * s, z + (r1 - .5) * .12), turn);
      vec3 M = (A + B) * .5 + mawView(vec3(-.04, 0., 0.), turn);
      M.xy += vec2(.94, .34) * (.08 + .07 * r1 + .008 * sin(uTime * 1.7 + fi * 2.));   // cede sotto il suo peso (basso dello schermo)
      for (int j = 0; j < 6; j++) {
        float s0 = float(j) / 6., s1 = float(j + 1) / 6.;   // curva vera, non due segmenti a gomito
        vec3 a = mix(mix(A, M * 2. - (A + B) * .5, s0), mix(M * 2. - (A + B) * .5, B, s0), s0);
        vec3 b = mix(mix(A, M * 2. - (A + B) * .5, s1), mix(M * 2. - (A + B) * .5, B, s1), s1);
        vec2 ab = b.xy - a.xy;
        float k = clamp(dot(p - a.xy, ab) / max(dot(ab, ab), 1e-5), 0., 1.);
        float along = (float(j) + k) / 6., d = length(p - a.xy - ab * k);
        if (mix(a.z, b.z, k) < depth) continue;   // dietro qualcosa di solido
        float w = .0045 + .016 * pow(abs(along * 2. - 1.), 5.);
        float bead = exp(-pow((along - .3 - .4 * r2) / .035, 2.));
        float al = smoothstep(w * (1. + 1.3 * bead), 0., d) * alive * (.22 + .34 * bead);
        vec3 cc = vec3(.13, .12, .20) * (.6 + 1.6 * bead + .5 * vn(vec3(along * 20., uTime, fi)));
        if (al > acc.a) acc = vec4(cc, al);
      }
    }
    return acc;
  }
`;
