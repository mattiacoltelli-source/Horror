// La pelle del primo tunnel: intonaco grigio quasi uniforme con crepe, rotto davvero in pochi punti (tunnel-breaks.js), archi a conci veri con doppia ghiera, capitello e zoccolo,
// lastre rotte con fango e pozze che specchiano le lampade. Solo superfici: misure del passaggio, varchi, lampade e tutto quello che
// e' appeso ai muri restano dove sono. Texture: tools/tunnel/texture.py; i conci riusano le pietre fotografate della cantina.
import * as THREE from 'three';
import { TILES } from './materials.js';

const DIR = 'assets/models/tunnel/';
TILES.tmuro = [4.3, 4.3]; TILES.tlastre = [2.8, 5.6];
// pietre intere dentro cellar_wall (px su 1024): x0, y0, x1, y1
export const PIETRE = [[136, 12, 362, 120], [388, 10, 620, 122], [644, 14, 868, 120], [16, 144, 234, 246], [262, 142, 504, 248], [522, 142, 768, 246], [790, 144, 1016, 248], [150, 266, 370, 378], [390, 266, 648, 378], [668, 264, 870, 378],
  [24, 396, 236, 506], [262, 396, 508, 504], [530, 396, 730, 504], [752, 398, 1010, 506], [130, 522, 376, 634], [396, 522, 612, 634], [636, 522, 872, 634], [252, 658, 476, 760], [498, 658, 730, 760], [752, 658, 1002, 760], [148, 780, 348, 890], [370, 780, 636, 890], [660, 780, 886, 888], [276, 908, 508, 1012], [530, 908, 768, 1012]];

const rumore = `float tnH(vec2 p){p=fract(p*vec2(.1031,.1127));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float tnN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(tnH(i),tnH(i+vec2(1.,0.)),f.x),mix(tnH(i+vec2(0.,1.)),tnH(i+1.),f.x),f.y);}\n`;
function pelle(material, chiave, colore, ruvido, extra = {}) {
  const prima = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = function (s, r) {
    prima.call(this, s, r); Object.assign(s.uniforms, extra.uniforms || {});
    s.vertexShader = 'varying vec3 vTn;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTn=position;');
    s.fragmentShader = `varying vec3 vTn;${extra.dichiara || ''}\n${rumore}` + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n${colore}`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${ruvido}`);
    if (extra.rilievo) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', extra.rilievo));
    if (extra.fine) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `${extra.fine}\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => key + '|tunnel-' + chiave; return material;
}

// umidita' dei muri; along = asse lungo cui corre la parete (il passaggio laterale corre lungo x)
export const dampWall = (material, along = 'z') => pelle(material, 'muro-' + along, `
    vec2 tq=vec2(${along === 'z' ? 'vTn.z+vTn.x*.35' : 'vTn.x+vTn.z*.35'}+90.,vTn.y);float tA=tnN(tq*vec2(.42,.30)+5.),tB=tnN(tq*vec2(2.1,.62)+21.),tC=tnN(tq*vec2(6.3,3.1));
    float tV=smoothstep(.95,.0,vTn.y-.55*tB)*smoothstep(.30,.62,tA*.5+tC*.5),tK=smoothstep(.56,.78,tB*.62+tC*.2+tA*.22+.05*(vTn.y-2.1)),tU=max(tV*.7,tK);
    diffuseColor.rgb*=.63;   // cupo
    diffuseColor.rgb*=.90+.20*tA;diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.66,.72,.56),tV*.6);diffuseColor.rgb*=mix(1.,.68,tK*.7);`,
    'roughnessFactor=mix(roughnessFactor,.52,tU*.8);');

// lampade nelle pozze: stesse posizioni e stessi livelli della luce precalcolata (nessuna luce in piu')
export const lampReflections = { uTnLamp: { value: [0, 0, 0, 0].map(() => new THREE.Vector3(0, -99, 0)) }, uTnLevel: { value: new THREE.Vector4() }, uTnTint: { value: new THREE.Color(0xaec8ff) } };

export function tunnelMaterials(mats, low = !!globalThis.__lowQ) {
  const L = new THREE.TextureLoader(), attese = [], tex = (f, srgb) => { let t; attese.push(new Promise((ok) => { t = L.load(DIR + f + '.webp', ok, undefined, ok); })); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = low ? 2 : 6; return t; };
  const make = (map, normalMap, o) => new THREE.MeshStandardMaterial({ map, normalMap, vertexColors: true, metalness: 0, roughness: .94, ...o });
  // muro: umido verde che sale da terra, nero che cola dalla volta, macchie larghe che non si ripetono con la texture
  const brick = dampWall(make(tex(low || globalThis.__quality === 'medium' ? 'muro_low' : 'muro', true), tex('muro_n')));
  brick.name = 'tunnel-muro'; brick.color.setRGB(1.78, 1.8, 1.8); brick.normalScale.set(.95, .95);
  const plasterBreak = dampWall(make(tex('rottura', true), tex('rottura_n'))); plasterBreak.name = 'tunnel-rottura'; plasterBreak.color.copy(brick.color); plasterBreak.normalScale.set(1.3, 1.3);
  const stone = pelle(make(mats.cwall.map, mats.cwall.normalMap), 'conci-1', `
    float tC=tnN(vec2(vTn.z*5.+vTn.x*4.+90.,vTn.y*4.)),tB=tnN(vec2(vTn.z*2.+vTn.x*2.3+40.,vTn.y*1.3));
    float tV=smoothstep(1.15,.0,vTn.y-.5*tB)*smoothstep(.28,.62,tC),tK=smoothstep(.52,.80,tB*.65+tC*.35);
    diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))),diffuseColor.rgb,.72);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.50,.64,.36),tV*.9);diffuseColor.rgb*=mix(1.,.42,tK*.8);`,
    'roughnessFactor=mix(roughnessFactor,.6,max(tV,tK)*.6);');
  stone.name = 'tunnel-conci'; stone.color.setRGB(.68, .70, .70); stone.normalScale.set(1.5, 1.5);
  // pavimento: il bagnato e' disegnato nel blu della mappa del rilievo
  const floor = pelle(make(tex('lastre', true), tex('lastre_n'), { roughness: .92 }), 'lastre-1', `
    float tW=texture2D(normalMap,vNormalMapUv).b,tP=smoothstep(.55,.85,tW);diffuseColor.rgb*=.87+.26*tnN(vTn.xz*vec2(.5,.33)+70.);`,
    'roughnessFactor=mix(mix(.70-.30*tnN(vTn.xz*vec2(1.1,.7)+9.),.40,smoothstep(.02,.35,tW)),.10,tP);', {
      uniforms: lampReflections, dichiara: 'uniform vec3 uTnLamp[4];uniform vec4 uTnLevel;uniform vec3 uTnTint;',
      rilievo: 'vec3 mapN;mapN.xy=texture2D(normalMap,vNormalMapUv).xy*2.-1.;mapN.z=sqrt(max(.04,1.-dot(mapN.xy,mapN.xy)));',
      fine: `{float tG=max(tW,.17);vec3 tE=normalize(vTnW-cameraPosition);vec2 rip=(vec2(tnN(vTn.xz*6.),tnN(vTn.xz*6.+30.))-.5)*mix(.16,.022,tP);vec3 Rf=normalize(vec3(tE.x+rip.x,-tE.y,tE.z+rip.y)),sum=uTnTint*.012;
      for(int i=0;i<4;i++){float lv=i==0?uTnLevel.x:i==1?uTnLevel.y:i==2?uTnLevel.z:uTnLevel.w;vec3 D=uTnLamp[i]-vTnW;float t=max(0.,dot(D,Rf)),q=length((Rf*t-D)*vec3(.55,1.,1.)),d=length(D);sum+=uTnTint*lv*exp(-d*.10)*(smoothstep(.20,.05,q)*2.6+.42*exp(-q*1.5));}
      outgoingLight=mix(outgoingLight,outgoingLight*.55+sum,smoothstep(.05,.7,tG)*(.05+.95*pow(1.-max(0.,-tE.y),4.)));}` });
  const conMondo = floor.onBeforeCompile; floor.onBeforeCompile = function (s, r) { conMondo.call(this, s, r); s.vertexShader = 'varying vec3 vTnW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTnW=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = 'varying vec3 vTnW;\n' + s.fragmentShader; };
  floor.name = 'tunnel-lastre'; floor.color.setRGB(1.45, 1.46, 1.46); floor.normalScale.set(1.2, 1.2);
  return { ...mats, brick, plasterBreak, stone, floorA: floor, ready: Promise.all(attese) };
}

// Arco del tunnel: ogni pezzo e' una pietra diversa, smussata, con il giunto scavato. Sta dentro l'ingombro di prima (sporgenza D, spessore T);
// solo capitello e zoccolo escono di 2-3 cm. B = Builder del tunnel (stesso lotto 'stone').
export function stoneRib(B, zc, { R, D, T, H0 }) {
  const caso = (n) => { const v = Math.sin((zc * 1.7 + n * 7.13) * 127.1) * 43758.5453; return v - Math.floor(v); };
  const Ri = R - D, hw = T / 2, passo = Ri + .105, rientro = .055; let quante = 0;
  // sezione della pietra: (raggio, z) dal muro al muro, passando per la faccia interna; due ghiere
  const sezione = (e, dz) => { const h = hw + dz, b = .016, r = Ri + e; return [[R, h - rientro], [passo + e, h - rientro], [passo + e - .012, h - .008], [r + b, h], [r, h - b], [r, -h + b], [r + b, -h], [passo + e - .012, -h + .008], [passo + e, -h + rientro], [R, -h + rientro]]; };
  // via(s) -> [punto(r), direzione normale]: lungo il piedritto o lungo l'arco
  const pietra = (via, s0, s1, passi, tinta, e = 0, dz = 0, giunto = .011, sez = null) => {
    const P = sez || sezione(e, dz), n = quante++, q = PIETRE[Math.floor(caso(n) * PIETRE.length)], q2 = PIETRE[Math.floor(caso(n + 50) * PIETRE.length)], giro = caso(n + 90) < .5, inizio = caso(n + 130) * .28, tratto = Math.min(1, (s1 - s0) * (via.metri || 1) / .30), da = caso(n + 170) * (1 - tratto);   // pezzi bassi: solo una fetta della pietra, non tutta schiacciata
    const righe = [[s0, 1]]; for (let i = 0; i <= passi; i++) righe.push([s0 + giunto + (s1 - s0 - 2 * giunto) * i / passi, 0]); righe.push([s1, 1]);
    const pt = ([r, z], [s, fondo]) => { const a = fondo ? Math.min(R, r + .013) : r, k = fondo ? .955 : 1; return via(s, a, z * k); };
    let lato = 0; const U = [0]; for (let j = 1; j < P.length; j++) U.push(lato += Math.hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1]));
    for (let j = 0; j < P.length - 1; j++) {
      const interno = j === 4, Q = interno ? q : q2, dr = P[j + 1][0] - P[j][0], dzz = P[j + 1][1] - P[j][1], l = Math.hypot(dr, dzz); if (l < 1e-6) continue;
      const semplice = !sez && (j < 2 || j > 6), file = semplice ? righe.slice(1, -1).map(([s, f], i, a) => [i === 0 ? s0 : i === a.length - 1 ? s1 : s, f]) : righe;   // ghiera esterna: niente giunto scavato, quasi non si vede
      let nr = dzz / l, nz = -dr / l; if (interno) { nr = -1; nz = 0; } else if (sez === null && (j === 1 || j === 7)) { nr = 1; nz = Math.sign(P[j][1]) * .2; } else if (Math.abs(nr) < .5 ? nz * (P[j][1] + P[j + 1][1]) < 0 : nr > 0) { nr = -nr; nz = -nz; }
      const u0 = interno ? 0 : (j < 4 ? U[j] : lato - U[j]) / U[4], u1 = interno ? 1 : (j < 4 ? U[j + 1] : lato - U[j + 1]) / U[4];
      for (let i = 0; i < file.length - 1; i++) {
        const A = file[i], C = file[i + 1], v0 = da + tratto * (A[0] - s0) / (s1 - s0), v1 = da + tratto * (C[0] - s0) / (s1 - s0);
        const uv = (u, v) => { const [a, b] = interno ? [inizio + u * .72, giro ? 1 - v : v] : [.1 + v * .8, giro ? .9 - u * .6 : .1 + u * .6]; return [(Q[0] + (Q[2] - Q[0]) * a) / 1024, 1 - (Q[1] + (Q[3] - Q[1]) * b) / 1024]; };
        const col = (w, y) => { const k = tinta * (w[1] ? .26 : 1) * (.60 + .40 * Math.min(1, y / 1.2)); return [k, k, k]; }, p0 = pt(P[j], A), p1 = pt(P[j + 1], A), p2 = pt(P[j + 1], C), p3 = pt(P[j], C);
        const smusso = A[1] ? -.6 : C[1] ? .6 : 0, N0 = via.n(A[0], nr, nz, smusso), N1 = via.n(C[0], nr, nz, smusso);
        B.quad('stone', [p0, p1, p2, p3], [uv(u0, v0), uv(u1, v0), uv(u1, v1), uv(u0, v1)], [col(A, p0[1]), col(A, p1[1]), col(C, p2[1]), col(C, p3[1])], [N0, N0, N1, N1]);
      }
    }
  };
  const nrm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }, tinta = (k) => .74 + .34 * caso(k);
  for (const side of [-1, 1]) {
    const via = (y, r, z) => [side * r, y, zc + z]; via.n = (y, nr, nz, sm) => nrm([side * nr, sm, nz]);
    let y = .26, k = 0; const alto = H0 - .02, corsi = 5; const tagli = [y]; for (let i = 1; i < corsi; i++) tagli.push(y + (alto - y) * (i + (caso(i + side * 9) - .5) * .5) / corsi); tagli.push(alto);
    for (let i = 0; i < corsi; i++) pietra(via, tagli[i], tagli[i + 1], 1, tinta(200 + i + side * 20), (caso(300 + i + side * 13) - .5) * .008 + .002);
    // zoccolo e capitello: modanature piene, appena piu' larghe del pilastro
    const blocco = (o) => [[R, hw + o - .02], [Ri + .03, hw + o], [Ri - o + .014, hw + o], [Ri - o, hw + o - .014], [Ri - o, hw + o - .014], [Ri - o, -hw - o + .014], [Ri - o + .014, -hw - o], [Ri + .03, -hw - o], [R, -hw - o + .02], [R, -hw - o + .02]];
    pietra(via, -.01, .27, 1, tinta(400 + side), 0, 0, .014, blocco(.022));
    pietra(via, H0 - .02, H0 + .035, 1, tinta(410 + side), 0, 0, .008, blocco(.014)); pietra(via, H0 + .035, H0 + .125, 1, tinta(420 + side) * 1.06, 0, 0, .012, blocco(.034)); k++;
  }
  const via = (a, r, z) => [r * Math.cos(a), H0 + r * Math.sin(a), zc + z]; via.n = (a, nr, nz, sm) => nrm([nr * Math.cos(a) - sm * Math.sin(a), nr * Math.sin(a) + sm * Math.cos(a), nz]);
  via.metri = Ri;
  // conci: le misure lungo l'arco sono angoli, quindi il giunto si passa in radianti
  const a0 = .125 / Ri, n = 13, tot = Math.PI - 2 * a0, t = [a0]; for (let i = 1; i < n; i++) t.push(a0 + tot * (i + (caso(500 + i) - .5) * .28) / n); t.push(Math.PI - a0);
  for (let i = 0; i < n; i++) { const chiave = i === 6; pietra(via, t[i], t[i + 1], 2, tinta(520 + i), chiave ? -.018 : (caso(540 + i) - .5) * .010 + .003, chiave ? .012 : 0, .009); }
}
