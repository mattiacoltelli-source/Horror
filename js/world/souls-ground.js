// IL MARE DELLE ANIME, il suolo: cenere e ossidiana, crepe accese, fiumi di lava e la foschia che cancella l'orizzonte.
// I fiumi non sono geometria: una mappa di distanza (calcolata una volta) dice al terreno dove passa la lava, quindi seguono ogni rilievo e illuminano tutto cio' che hanno vicino.
import * as THREE from 'three';

const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// [avanti, lato, mezza larghezza] in metri dalla porta. La corsia dove si cammina resta fuori da tutto; il lago centrale e' la colata da cui esce l'entita'.
export const RIVERS = [
  [[31, -2.4, .5], [27, -3.6, .42], [23.5, -3.0, .5], [19.5, -4.4, .36], [16, -3.7, .5], [12.5, -5.4, .34], [9, -4.6, .42], [6, -7.6, .5], [3, -13, .8]],
  [[19.5, -4.4, .3], [20.5, -8, .4], [25, -11.5, .5], [24, -18, .7], [29, -26, 1]],
  [[33, 3.4, .5], [28, 4.6, .4], [24, 3.6, .55], [20, 5.4, .4], [16.5, 4.6, .3], [13, 6.4, .5], [9.5, 5.6, .32], [6.5, 9, .55], [3, 15, .9]],
  [[20, 5.4, .3], [21.8, 8.6, .4], [25.5, 12.6, .45], [30, 13.2, .5], [34, 19, .8], [43, 26, 1.1]],
  [[36, .2, .6], [40, -1.6, .5], [44, .8, .7], [49, -.6, .9], [58, .4, 1.4]],
];
const N = 176, SPAN = 66, F0 = -5, S0 = -33;
export function createLavaMap(x, z) {
  const seg = []; for (const R of RIVERS) { const c = new THREE.CatmullRomCurve3(R.map(([f, s, w]) => new THREE.Vector3(f, w, s))), P = c.getPoints(R.length * 5); for (let i = 1; i < P.length; i++) seg.push([P[i - 1], P[i]]); }
  const distance = (f, s) => { let best = 1e9, dir = [1, 0]; for (const [a, b] of seg) { const dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((f - a.x) * dx + (s - a.z) * dz) / L)), d = Math.hypot(f - a.x - dx * t, s - a.z - dz * t) - (a.y + (b.y - a.y) * t); if (d < best) { best = d; const l = Math.sqrt(L); dir = [dx / l, dz / l]; } } return [best, dir]; };
  const data = new Uint16Array(N * N * 4), h = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const f = F0 + (i + .5) / N * SPAN, s = S0 + (j + .5) / N * SPAN, [d, dir] = distance(f, s), lane = ss(1.5, 3.2, Math.abs(s)) + ss(16.5, 20, f);
    data.set([h(d), h(dir[0]), h(dir[1]), h(Math.min(1, lane))], (j * N + i) * 4); }
  const texture = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType); texture.minFilter = texture.magFilter = THREE.LinearFilter; texture.needsUpdate = true;
  return { texture, distance: (wx, wz) => distance(wx - x, wz - z)[0] };
}

// rumore morbido precalcolato (32 celle, 4 punti l'una, ripetibile): una lettura invece di quattro calcoli per pixel
let shared; const noiseTexture = () => { if (shared) return shared; const C = 32, n = C * 4, d = new Uint8Array(n * n), h = (i, j) => { const v = Math.sin((i % C) * 127.1 + (j % C) * 311.7) * 43758.5453; return v - Math.floor(v); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = i >> 2, b = j >> 2, u = ss(0, 1, i / 4 - a), v = ss(0, 1, j / 4 - b); d[j * n + i] = 255 * ((h(a, b) * (1 - u) + h(a + 1, b) * u) * (1 - v) + (h(a, b + 1) * (1 - u) + h(a + 1, b + 1) * u) * v); }
  shared = new THREE.DataTexture(d, n, n, THREE.RedFormat); shared.wrapS = shared.wrapT = THREE.RepeatWrapping; shared.minFilter = shared.magFilter = THREE.LinearFilter; shared.needsUpdate = true; return shared; };

// uniformi comuni a tutto l'ambiente: cielo e superficie sono comandati dalla regia (sfarfallio, buio)
export const soulsUniforms = (x, z) => ({ uTime: { value: 0 }, uSky: { value: .85 }, uSurf: { value: .85 }, uLava: { value: null }, uNoise: { value: noiseTexture() }, uDoor: { value: new THREE.Vector2(x, z) } });
export const SOULS_GLSL = `uniform float uTime,uSky,uSurf;uniform sampler2D uLava,uNoise;uniform vec2 uDoor;
  float skyAt(float d){return mix(uSurf,uSky,smoothstep(9.,30.,d));}   // il cielo pulsa, la terra e le pietre sotto i piedi no
  float sNoise(vec2 p){return texture2D(uNoise,p*.03125).r;}
  vec4 lavaAt(vec2 w){vec2 q=(w-uDoor-vec2(${F0.toFixed(1)},${S0.toFixed(1)}))/${SPAN.toFixed(1)};return texture2D(uLava,clamp(q,0.,1.));}
  // foschia: buia, con un chiarore freddo basso sull'orizzonte davanti alla porta; e' la stessa funzione per cielo, terra e pietre, cosi' le distanze si sciolgono nel cielo
  vec3 hazeColor(vec3 d){float h=max(d.y,0.),a=max(dot(normalize(d.xz+1e-5),vec2(1.,0.)),0.);return vec3(.0035,.0041,.0070)+vec3(.080,.093,.130)*exp(-h*11.5)*pow(a,8.)+vec3(.013,.0155,.024)*exp(-h*5.)*(.35+.65*a);}
  float dither(vec2 p){return (fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))))-.5)/255.;}`;

export function createSoulsGroundMaterial({ map, U, rocks = false }) {
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, fog: false });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSw,vSn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSw=(modelMatrix*vec4(position,1.)).xyz;vSn=normalize(mat3(modelMatrix)*normal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSw,vSn;' + SOULS_GLSL + '\nfloat sH,sE;vec4 sL;')
      .replace('#include <map_fragment>', `sL=lavaAt(vSw.xz);vec2 gu=vMapUv${rocks ? '' : '+vSw.y*vec2(.42,.36)'};vec3 t0=texture2D(map,gu).rgb,t1=texture2D(map,mat2(.31,.17,-.17,.31)*gu+.37).rgb;   // la quota entra nelle coordinate: sui tratti ripidi la roccia non si stira
        float e0=max(0.,(t0.r-t0.b)*1.39),e1=max(0.,(t1.r-t1.b)*1.39);sH=(t0.b+.1*e0)*.62+(t1.b+.1*e1)*.55;
        float patchy=smoothstep(.52,.74,sNoise(vSw.xz*.16+7.)),zone=${rocks ? '0.' : 'max(smoothstep(2.6,.2,sL.r),patchy*.55)*sL.a'};sE=max(e1,e0*.55*smoothstep(1.6,.1,sL.r))*zone;
        diffuseColor.rgb*=sH*sH*3.4*(1.-.6*min(1.,e1*1.4));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition),r1=cross(py,normal),r2=cross(normal,px);float dt=dot(px,r1);vec3 g=sign(dt)*(dFdx(sH)*r1+dFdy(sH)*r2);normal=normalize(abs(dt)*normal-g*.075*exp(-length(vViewPosition)*.09));}`)
      .replace('#include <opaque_fragment>', `{vec3 to=vSw-cameraPosition;float dist=length(to);vec3 vd=to/dist,n=normalize(vSn+(inverseTransformDirection(normal,viewMatrix)-normalize(vSn))*.9),A=diffuseColor.rgb;
        outgoingLight+=A*(vec3(.10,.115,.16)*(.45+.55*n.y)+vec3(.34,.39,.54)*max(0.,dot(n,normalize(vec3(.92,.38,.05))))*smoothstep(3.,16.,vSw.x-uDoor.x))*uSurf*1.18;   // il chiarore dell'orizzonte disegna i bordi
        float d=max(sL.r,0.),up=smoothstep(.45,.8,vSn.y),puls=.92+.08*sin(uTime*.9+vSw.x*.7);
        outgoingLight+=A*vec3(3.6,.92,.14)*(exp(-d*1.25)*1.25+.075*exp(-d*.34))*uSurf*puls;
        vec3 hot=vec3(1.,.20,.018)*sE*sE*1.5+vec3(1.,.55,.12)*pow(sE,5.)*1.3;
        float rag=(sNoise(vSw.xz*2.3)-.5)*.34+(sNoise(vSw.xz*7.)-.5)*.13,edge=sL.r+rag;
        if(${rocks ? 'false' : 'edge<.12&&up>0.'}){vec2 fl=normalize(sL.gb+1e-4)*.16;float p0=fract(uTime*.045),p1=fract(p0+.5);vec2 q=vSw.xz*.42;
          float c0=texture2D(map,q-fl*p0*4.).b,c1=texture2D(map,q+.31-fl*p1*4.).b,c=mix(c0,c1,abs(p0*2.-1.)),crust=smoothstep(.20,.34,c+.20*smoothstep(-.45,.0,edge)),k=(1.-crust)*smoothstep(.10,-.06,edge)*up;
          outgoingLight=mix(outgoingLight,A*vec3(.5,.12,.04),smoothstep(.10,-.02,edge)*up*.85);hot=max(hot,mix(vec3(.80,.075,.005),vec3(1.25,.40,.055),k*k*smoothstep(-.02,-.42,edge))*k*mix(1.25,.52,smoothstep(13.,34.,dist)));hot+=vec3(.55,.07,.006)*smoothstep(.12,-.3,edge)*up*.35;}
        outgoingLight+=hot*uSurf*puls;
        outgoingLight=mix(outgoingLight,hazeColor(vd)*skyAt(dist),(1.-exp(-pow(dist/46.,1.7)))*(.55+.45*exp(-max(0.,vSw.y)*.22)))+dither(gl_FragCoord.xy);}
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => rocks ? 'mare-anime-massi' : 'mare-anime-suolo'; return m;
}

// Il terreno di prima, suddiviso senza spostare nulla, piu' il rilievo nuovo solo dove non cambia niente per il gioco: ne' la corsia, ne' la colata dell'entita'.
export function refineTerrain(positions, indices, { x, z, lava, noise, levels = 1 }) {
  let P = positions, I = indices;
  for (let l = 0; l < levels; l++) { const Q = P.slice(), J = [], mid = new Map(), m = (a, b) => { const k = a < b ? a * 1e6 + b : b * 1e6 + a; let v = mid.get(k); if (v === undefined) { v = Q.length / 3; mid.set(k, v); Q.push((P[a * 3] + P[b * 3]) / 2, (P[a * 3 + 1] + P[b * 3 + 1]) / 2, (P[a * 3 + 2] + P[b * 3 + 2]) / 2); } return v; };
    for (let i = 0; i < I.length; i += 3) { const a = I[i], b = I[i + 1], c = I[i + 2], d = m(a, b), e = m(b, c), f = m(c, a); J.push(a, d, f, d, b, e, f, e, c, d, e, f); } P = Q; I = J; }
  for (let i = 0; i < P.length; i += 3) { const f = P[i] - x, s = P[i + 2] - z, c = Math.abs(s), free = ss(1.9, 4.2, c) + ss(17.5, 21, f), ent = ss(7.6, 11.5, Math.hypot((f - 31.6) * .92, (s - .4) * 1.25)), m = Math.min(1, free) * ent; if (m <= 0) continue;
    const ridge = 1 - Math.abs(2 * noise(f * .21 + 3, s * .21 + 40) - 1), slab = Math.floor(noise(f * .45 + 9, s * .45 + 2) * 5) / 5, d = lava.distance(P[i], P[i + 2]);
    let y = (slab - .4) * .55 * ss(2.5, 7, c) * ss(.8, 3.6, d) + (ridge - .5) * .7 * ss(3, 9, c); y -= ss(1.7, .1, d) * .30;          // lastroni e creste; i fiumi scorrono un po' incassati
    if (f > 38) y -= (P[i + 1] + .3) * .82 * ss(38, 46, f) * (1 - ss(7, 17, c));                                  // in fondo, al centro, le colline si aprono sull'orizzonte
    P[i + 1] += y * m; }
  return [P, I];
}
