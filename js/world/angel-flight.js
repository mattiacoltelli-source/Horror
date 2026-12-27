// L'angelo della cappella: una presenza (?angelo=orig rimette la figura piatta di fallen-angel.js).
// Non viene mai da chi gioca. Sta in cima ai muri, contro il cielo, quasi nero e mezzo coperto dalle colonne, e segue con la testa. Se lo fissi la piega
// di lato e si consuma in brace e cenere; dopo un po' e' altrove, anche alle spalle. Mai in posa.
// All'ingresso e' una sagoma nera in fondo, mezza dietro una colonna; si consuma, ricompare dietro il muretto in alto, apre le ali e vola davanti al buco nero. Le ali si vedono solo in volo:
// ferme non ci sono, come se le avesse chiuse. Dopo, se deve ricomparire, sta sui muri come prima.
// Corpo 3D con ossa e piume vere, una per una (tools/angel/corpo3d.py): ogni piuma porta con se' il suo pezzo dell'ala fotografata.
// Stessa interfaccia di createFallenAngel. Banco di prova: labs/angelo/volo.html
import * as THREE from 'three';
import { getNoiseTexture } from '../events/drain-presence-flow.js';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, { lerp, clamp, smoothstep } = THREE.MathUtils, X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1), RAD = Math.PI / 180;
const WAIT = 4, FAR = 34, NEAR = 25;   // secondi prima della prima apparizione; distanza minima dei posti; sotto questa se ne va
// dove si appollaia: x, bordo del muro, z, quanto sta dietro il muro (verso il cielo). In fondo le colonne lo coprono a meta'
const PERCHES = [[-17.4, 48, -873.2, 0, -1], [17.4, 48, -873.2, 0, -1], [-24, 40, -851, -1, 0], [24, 40, -851, 1, 0], [-24, 40, -829, -1, 0], [24, 40, -829, 1, 0], [-11.5, 40, -798.8, 0, 1], [11.5, 40, -798.8, 0, 1], [-5, 48, -873.2, 0, -1]];
const FRONT = 8, RISE = 7.5, SMALL = .64;   // il posto sotto il buco nero (la prima volta); durata del volo col vortice; grandezza all'arrivo (si allontana)
const PERCHED = { fold: .80, wrap: 0, amp: 0, rate: .6, dih: .34, rise: .62, pitch: .46, face: 1, open: .93, air: 0 };   // ali raccolte, sporto sul bordo; braccia distese (piegate in avanti, di fronte gli avambracci sparivano)
const FLYING = { fold: 0, wrap: 0, amp: 1.05, rate: .92, dih: .08, rise: .34, pitch: .34, face: 0, open: 1, air: 1 };
const HOVER = { fold: .04, wrap: 0, amp: .95, rate: .65, dih: .22, rise: .42, pitch: .12, face: 1, open: .8, air: .6 };   // fermo in aria davanti al buco nero
const STAND = { fold: 1, wrap: 0, amp: 0, rate: .6, dih: .34, rise: .62, pitch: 0, face: 1, open: .95, air: 0 };   // in piedi, braccia lungo il corpo (dietro la colonna)
const GROUND = [12.45, -856, .58], OPENING = 2.2;   // [x, z, grandezza] a terra: per meta' coperto dalla colonna vista dall'ingresso; secondi per aprire le ali
// Ossa dell'ala nella foto (pixel del ritaglio, y in giu'): spalla, gomito, polso, punta della mano. PX = altezze del corpo per pixel
const PX = .00047, WJ = [[190, 335], [500, 470], [880, 112], [1330, 150]], BIND = [0, 1, 2].map((i) => Math.atan2(WJ[i][1] - WJ[i + 1][1], WJ[i + 1][0] - WJ[i][0]) / RAD), BONES = [0, 1, 2].map((i) => Math.hypot(WJ[i + 1][0] - WJ[i][0], WJ[i + 1][1] - WJ[i][1]) * PX);
const OPEN = [BIND[0] + 14, BIND[1] - 5, BIND[2] - 1], SHUT = [-64, 78, -84];   // angolo delle ossa nel piano dell'ala, aperta e chiusa
// remiganti misurate sulla foto: osso (0 omero, 1 avambraccio, 2 mano), radice, punta
const QUILLS = [[2, 1330, 150, 1812, 337], [2, 1223, 150, 1940, 480], [2, 1142, 140, 1914, 592], [2, 1092, 135, 1838, 692], [2, 1058, 130, 1732, 767], [2, 1011, 125, 1574, 790], [2, 977, 120, 1420, 764], [2, 933, 118, 1292, 760], [2, 909, 115, 1177, 754], [2, 890, 115, 1072, 724],
  [1, 868, 128, 1002, 762], [1, 850, 142, 920, 787], [1, 800, 190, 857, 804], [1, 765, 225, 786, 825], [1, 725, 262, 712, 852], [1, 683, 300, 648, 875], [1, 625, 355, 565, 902], [1, 569, 408, 480, 917], [1, 513, 460, 400, 910], [0, 435, 440, 335, 882], [0, 370, 410, 275, 832], [0, 300, 385, 232, 775], [0, 262, 370, 205, 724]];

const LIGHT = `uniform vec3 uSun,uWarm;uniform float uTime,uFill,uDim;uniform sampler2D uNoise;
  vec3 shade(vec3 A,vec3 N,vec3 V,vec3 P,float ao,float thin){vec3 L=normalize(uSun-P);float nv=max(0.,dot(N,V)),back=pow(max(0.,dot(-V,L)),2.);
    vec3 sun=vec3(1.,.60,.30),c=A*(vec3(.150,.150,.215)*(.6+.4*N.y)+vec3(.030,.026,.030))*ao*uFill;               // cielo viola, freddo
    float cd=length(uWarm-P);vec3 W=(uWarm-P)/cd;c+=A*vec3(1.,.46,.17)*max(0.,dot(N,W)*.8+.2)*ao*uFill*1.15/(1.+cd*cd*.0011);   // candele, dal basso
    c+=A*sun*max(0.,dot(N,L)*.75+.15)*ao*(thin>0.?.24:.55);                                                                      // sole nero: l'anello
    c+=sun*pow(1.-nv,3.)*(.05+.40*back)*(.35+.65*max(0.,dot(N,L)+.45))*ao;                                          // filo di luce sul bordo
    c+=A*sun*back*thin*.55;return c*uDim;}`;
// Comparsa e scomparsa: brucia come carta dal basso e dalle punte verso il cuore, con un filo di brace sul bordo (uBurn; a 0 non si vede nulla).
const FORM = `uniform float uForm,uBurn;uniform vec3 uCore;uniform float uFormH;
  float form(vec3 P){vec3 q=(P-uCore)/uFormH;float n=texture2D(uNoise,P.xy*.13+P.z*.05).r*.6+texture2D(uNoise,P.xy*.42-vec2(0.,uTime*.05)).r*.4;
    return uForm*2.3-length(q)*1.15-n*.9+q.y*.3*uBurn;}
  vec3 ember(vec3 c,float f,vec3 P){if(uBurn<=0.)return c;c=mix(c,vec3(.003,.001,.001),smoothstep(.34,.10,f)*uBurn);           // carbone
    float fl=texture2D(uNoise,P.xy*.55+vec2(.0,-uTime*.45)).r;return c+vec3(.85,.17,.018)*smoothstep(.065,.0,f)*uBurn*(.2+1.3*fl);}`;   // brace che guizza

export function createAngelFlight({ parent, position = [0, 59.6, -872.3], height = 12.8, reduced = false, base = 'assets/', sun = [0, 93.8, -881], warm = [0, 3, -850], low = false, still = false } = {}) {
  const H = height, home = new V3(position[0], position[1] + H * .55, position[2]);
  const group = new THREE.Group(); group.name = 'angelo-in-volo'; group.visible = false; parent.add(group);
  const status = { loaded: 0, errors: [], triangles: 0 }, noise = getNoiseTexture(), loader = new THREE.TextureLoader();
  const U = { uTime: { value: 0 }, uNoise: { value: noise }, uSun: { value: new V3(...sun) }, uWarm: { value: new V3(...warm) }, uFill: { value: 1 }, uDim: { value: .1 }, uBurn: { value: 0 }, uScale: { value: 1 }, uPivot: { value: new V3() }, uForm: { value: 0 }, uCore: { value: home.clone() }, uH: { value: H }, uFormH: { value: H }, uGrow: { value: 0 } };
  const load = (f, srgb) => loader.loadAsync(base + 'models/angelo/' + f).then((t) => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = low ? 1 : 4; status.loaded++; return t; });
  const body = new THREE.Group(); group.add(body);   // origine = baricentro
  let B = null, bones = null, bodyMat = null;

  const buildBody = (J, buf, map, rel) => {
    for (const x of [map, rel]) { x.flipY = false; x.needsUpdate = true; }
    const n = J.n, P = new Float32Array(n * 3), q = new Int16Array(buf, 0, n * 3); for (let i = 0; i < n * 3; i++) P[i] = q[i] / 32767 * J.scala * H;
    const g = new THREE.BufferGeometry(); let o = n * 6; const cut = (T, len) => { const a = new T(buf.slice(o, o + len * T.BYTES_PER_ELEMENT)); o += len * T.BYTES_PER_ELEMENT; return a; };
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(cut(Int8Array, n * 3), 3, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(cut(Uint8Array, n * 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(cut(Uint8Array, n * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(cut(Uint16Array, J.tri * 3), 1)); g.boundingSphere = new THREE.Sphere(new V3(), 1e4);
    bones = J.ossa.map(([name, , x, y, z]) => { const b = new THREE.Bone(); b.name = name; b.userData.at = new V3(x, y, z).multiplyScalar(H); return b; });
    J.ossa.forEach(([, p], i) => { const b = bones[i]; b.position.copy(b.userData.at); if (p >= 0) { b.position.sub(bones[p].userData.at); bones[p].add(b); } }); B = Object.fromEntries(bones.map((b) => [b.name, b]));
    bodyMat = new THREE.ShaderMaterial({ transparent: true, uniforms: { ...U, uMap: { value: map }, uRel: { value: rel }, uWind: { value: new V3() } },
      vertexShader: `#include <common>
        #include <skinning_pars_vertex>
        uniform float uTime,uScale;uniform vec3 uWind,uPivot;varying vec3 vB,vN0,vW,vX,vY,vZ;
        void main(){vB=position/${H.toFixed(2)};vN0=normal;mat4 sk=skinWeight.x*getBoneMatrix(skinIndex.x)+skinWeight.y*getBoneMatrix(skinIndex.y)+skinWeight.z*getBoneMatrix(skinIndex.z)+skinWeight.w*getBoneMatrix(skinIndex.w);mat4 m=modelMatrix*bindMatrixInverse*sk*bindMatrix;vec4 w=m*vec4(position,1.);
          vX=normalize(m[0].xyz);vY=normalize(m[1].xyz);vZ=normalize(m[2].xyz);
          float cl=smoothstep(.46,.02,vB.y)*step(abs(vB.x),.125),sp=length(uWind);                    // la gonna lacera sventola
          float a=uTime*(3.+sp*.32)+vB.y*21.+vB.x*24.;vec3 nn=vX*normal.x+vY*normal.y+vZ*normal.z;w.xyz+=(nn*sin(a)*.6+vX*sin(a*.63+1.)*.5+vZ*sin(a*.8+vB.x*31.)*.8)*cl*cl*smoothstep(1.5,9.,sp)*(.10+sp*.022)*${(H * .13).toFixed(3)};
          w.xyz=uPivot+(w.xyz-uPivot)*uScale;vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `uniform sampler2D uMap,uRel;varying vec3 vB,vN0,vW,vX,vY,vZ;${LIGHT}${FORM}
        vec3 bmp(vec2 uv){vec3 r=texture2D(uRel,uv).rgb;r.rg=(r.rg*255.-128.)/60.;return r;}
        void main(){float f0=form(vW);if(f0<0.)discard;vec3 n0=normalize(vN0);
          float X=${J.cx.toFixed(1)}+vB.x*${J.px.toFixed(1)},Y=${J.base.toFixed(1)}-vB.y*${J.px.toFixed(1)},Zs=${J.lato.toFixed(1)}+vB.z*${J.px.toFixed(1)};
          vec2 uf=vec2((X-40.)*.75,(Y-40.)*.75)/vec2(1536.,1100.),ub=uf+vec2(690./1536.,0.),us=vec2(1390.+(Zs-80.)*.75,(Y-40.)*.75)/vec2(1536.,1100.);
          float f=smoothstep(-.25,.25,n0.z),sd=smoothstep(.45,.80,abs(n0.x))*(1.-smoothstep(225.,262.,Y));
          vec3 A=pow(mix(mix(texture2D(uMap,ub).rgb,texture2D(uMap,uf).rgb,f),texture2D(uMap,us).rgb,sd),vec3(2.2))*2.1;float und=1.-.9*max(smoothstep(.15,.7,-n0.y)*smoothstep(.45,.30,vB.y),smoothstep(.35,.75,abs(n0.y))*smoothstep(.16,.10,vB.y));und*=1.-.72*smoothstep(.115,.06,vB.y);A*=und;   // pianta e collo del piede: la foto li' e' stirata, restano in ombra
         
          vec3 rf=bmp(uf),rb=bmp(ub),rs=bmp(us);vec3 bump=mix(mix(vec3(-rb.r,rb.g,0.),vec3(-rf.r,rf.g,0.),f),vec3(0.,rs.g,-rs.r),sd);float cav=mix(mix(rb.b,rf.b,f),rs.b,sd);
          vec3 nb=normalize(n0+bump*1.3),N=normalize(vX*nb.x+vY*nb.y+vZ*nb.z),V=normalize(cameraPosition-vW);if(dot(N,V)<0.)N=normalize(N-dot(N,V)*1.02*V);
          vec3 c=shade(A,N,V,vW,(.10+1.1*cav*cav)*und,0.);gl_FragColor=vec4(ember(c,f0,vW),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    const mesh = new THREE.SkinnedMesh(g, bodyMat); mesh.name = 'angelo-corpo'; mesh.frustumCulled = false; mesh.renderOrder = 22; mesh.add(bones[0]); mesh.position.y = -H * .55; body.add(mesh); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones)); status.triangles += J.tri;
  };

  // ------------------------------------------------------------ piume: { seg, k, p: radice sulla foto, w: pesi sulle tre ossa, ang: direzione nella foto, len, wid, layer, shape }
  const F = []; let sd = 11; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  { const along = (x, y, i) => { const [ax, ay] = WJ[i], [bx, by] = WJ[i + 1], dx = bx - ax, dy = by - ay; return ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy); };
    const add = (seg, x, y, ang, len, wid, layer, shape, w) => F.push({ seg, k: clamp(along(x, y, seg), -.2, 1.05), p: [x, y], w: w || [0, 1, 2].map((i) => i === seg ? 1 : 0), ang, len, wid, layer, shape });
    QUILLS.forEach(([seg, x, y, tx, ty], i) => add(seg, x, y, Math.atan2(y - ty, tx - x) / RAD, Math.hypot(tx - x, ty - y) * PX * 1.02, (i < 7 ? 150 : i < 19 ? 132 : 140) * PX, 0, i < 4 ? 0 : i < 9 ? 1 : i < 19 ? 2 : 3));
    // copritrici: file sfalsate dal bordo d'attacco in giu', ancorate alle due ossa piu' vicine (la pelle tra spalla e polso si piega con loro)
    const top = [[165, 262], [300, 285], [420, 268], [560, 225], [700, 135], [820, 66], [960, 62], [1120, 90], [1290, 135], [1440, 178]], edge = (x) => { let i = 0; while (i < top.length - 2 && x > top[i + 1][0]) i++; return lerp(top[i][1], top[i + 1][1], clamp((x - top[i][0]) / (top[i + 1][0] - top[i][0]), 0, 1)); };
    const dirAt = (x) => { let a = -110, best = 1e9; for (const [, rx, ry, tx, ty] of QUILLS) { const mx = lerp(rx, tx, .3), d = Math.abs(mx - x); if (d < best) { best = d; a = Math.atan2(ry - ty, tx - rx) / RAD; } } return a; };
    const rows = low ? [[0, 78, 150], [70, 92, 205], [165, 100, 250]] : [[0, 56, 120], [44, 60, 140], [98, 66, 170], [160, 74, 205], [230, 80, 235]];
    rows.forEach(([down, step, len], r) => { for (const side of [1, -1]) for (let x = 175 + (r % 2) * step * .5; x < (r < 2 ? 1400 : 1240) - down * .4; x += step) {
      const y = edge(x) + down - 6; const s0 = 1 - smoothstep(x, 380, 620), s2 = smoothstep(x, 800, 960), w = [s0, 1 - s0 - s2, s2], seg = s2 > .5 ? 2 : s0 > .5 ? 0 : 1;
      add(seg, x, y, dirAt(x + down * .3) + (rnd() - .5) * 6, len * PX * (.92 + rnd() * .16), step * 1.9 * PX, (rows.length - r) * side, 2 + (rnd() * 2 | 0), w); } }); }
  const LOOSE = reduced ? 0 : low ? 7 : 14, COUNT = F.length * 2 + LOOSE;   // le ultime si staccano e cadono
  const fG = new THREE.InstancedBufferGeometry(); { const SEG = low ? 5 : 7, p = [], ix = []; for (let i = 0; i <= SEG; i++) for (const s of [-.5, 0, .5]) p.push(s, i / SEG, 0); for (let i = 0; i < SEG; i++) for (let k = 0; k < 2; k++) { const a = i * 3 + k; ix.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } fG.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); fG.setIndex(ix); fG.instanceCount = COUNT; status.triangles += SEG * 4 * COUNT; }
  const inst = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * k), k); a.setUsage(THREE.DynamicDrawUsage); fG.setAttribute(n, a); return a; };
  const iU = inst('iU', 4), iV = inst('iV', 2); iU.setUsage(THREE.StaticDrawUsage); iV.setUsage(THREE.StaticDrawUsage);   // radice e direzione sulla foto; verso della larghezza e faccia (sopra/sotto)
  const iP = inst('iP', 3), iD = inst('iD', 3), iN = inst('iN', 3), iS = inst('iS', 4), iB = inst('iB', 2);   // radice, direzione, normale, (lunghezza, larghezza, forma, seme), (flessione, torsione)
  fG.boundingSphere = new THREE.Sphere(new V3(), 1e4);
  const fMat = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { ...U, uMap: { value: null }, uWing: { value: null } },
    vertexShader: `attribute vec3 iP,iD,iN;attribute vec4 iS,iU;attribute vec2 iB,iV;varying vec2 vUv,vPh;varying float vFace;const float uPhoto=${(1 / (PX * H)).toFixed(4)};uniform float uScale,uGrow;uniform vec3 uPivot;varying vec3 vN,vW;varying float vS,vE;
      void main(){float s=position.y;vec3 D=normalize(iD),N=normalize(iN-D*dot(iN,D)),R=cross(D,N);
        float a=iB.x*s*s+.10*s*s,ca=1.-a*a*.3;vec3 c=iP+(D*s*(1.-.16*a*a*s)+N*a*s*.62+R*(fract(iS.w*7.)-.5)*.07*s*s)*iS.x;       // rachide che si piega fuori dal piano
        float tw=iB.y*s;vec3 R2=R*cos(tw)+N*sin(tw);vec3 w=c+R2*position.x*iS.y-N*abs(position.x)*iS.y*.24;w=iP+(w-iP)*uGrow;
        w=uPivot+(w-uPivot)*uScale;vN=normalize(N*ca-D*a*.9+R*position.x*.9);vW=w;vS=iS.w;vE=s;vUv=vec2((position.x+.5+iS.z)*.25,1.-s);vFace=iV.y;vPh=iU.xy+(iU.zw*s*iS.x+vec2(-iU.w,iU.z)*position.x*iS.y*iV.x)*uPhoto;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `uniform sampler2D uMap,uWing;varying vec2 vUv,vPh;varying vec3 vN,vW;varying float vS,vE,vFace;${LIGHT}${FORM}
      void main(){vec4 t=texture2D(uMap,vUv);vec3 V=normalize(cameraPosition-vW),N=normalize(vN);float back=step(0.,dot(N,V)*vFace);
        vec2 ph=vec2(vPh.x/2010.,(vPh.y/960.)*489./1024.+back*.5);vec4 p=texture2D(uWing,ph);float al=t.a*smoothstep(.15,.6,p.a),f0=form(vW);if(al<.30||f0<0.)discard;if(dot(N,V)<0.)N=-N;
        vec3 A=pow(p.rgb,vec3(2.2))*(.35+1.05*t.r)*1.9;vec3 c=shade(A,N,V,vW,.45+.55*vE,.40);
        vec3 H2=normalize(normalize(uSun-vW)+V);c+=vec3(.30,.26,.34)*pow(max(0.,dot(N,H2)),18.)*p.g*.35;gl_FragColor=vec4(ember(c,f0,vW),smoothstep(.30,.62,al));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const feathers = new THREE.Mesh(fG, fMat); feathers.name = 'angelo-piume'; feathers.frustumCulled = false; feathers.renderOrder = 22; group.add(feathers);
  // carne dell'ala: tre fusi scuri per lato, sotto le piccole copritrici
  const armG = new THREE.CapsuleGeometry(1, 1, 3, 8); armG.translate(0, 0, 0); const arms = new THREE.InstancedMesh(armG, new THREE.ShaderMaterial({ transparent: true, uniforms: U, vertexShader: 'uniform float uScale;uniform vec3 uPivot;varying vec3 vN,vW,vL;void main(){vL=position;vec4 w=instanceMatrix*vec4(position,1.);w.xyz=uPivot+(w.xyz-uPivot)*uScale;vW=w.xyz;vN=mat3(instanceMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `varying vec3 vN,vW,vL;${LIGHT}${FORM} void main(){float f0=form(vW);if(f0<0.)discard;vec3 N=normalize(vN),V=normalize(cameraPosition-vW);float n=texture2D(uNoise,vL.xy*vec2(1.3,.35)).r;gl_FragColor=vec4(ember(shade(vec3(.10,.082,.07)*(.4+n*1.2),N,V,vW,.7,0.),f0,vW),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }), 6); arms.frustumCulled = false; arms.renderOrder = 21; group.add(arms); armG.boundingSphere = new THREE.Sphere(new V3(), 1e4);

  // Scintille e un filo di fumo scuro, stretti sulla sagoma: si vedono solo mentre compare o scompare.
  const FX = { ...U, uFx: { value: 0 }, uHalf: { value: 800 } };
  const puffs = (count, vertex, fragment, blending, order) => {
    const g = new THREE.BufferGeometry(), seed = new Float32Array(count * 4); let q = 977 + order; for (let i = 0; i < seed.length; i++) seed[i] = (q = (q * 16807) % 2147483647) / 2147483647;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 4)); g.boundingSphere = new THREE.Sphere(new V3(), 1e4);
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending, uniforms: FX,
      vertexShader: `attribute vec4 seed;uniform float uTime,uFx,uScale,uHalf,uH;uniform vec3 uPivot;varying float vA,vL,vS;
        void main(){${vertex}vec4 mv=viewMatrix*vec4(uPivot+p*uH*uScale,1.);gl_Position=projectionMatrix*mv;vL=life;vS=seed.w;gl_PointSize=uH*uScale*size*projectionMatrix[1][1]*uHalf/-mv.z;}`,
      fragmentShader: `uniform float uTime;uniform sampler2D uNoise;varying float vA,vL,vS;void main(){${fragment}
        #include <colorspace_fragment>
      }` }));
    m.frustumCulled = false; m.renderOrder = order; m.visible = false; const size = new THREE.Vector2(); m.onBeforeRender = (r) => { r.getDrawingBufferSize(size); FX.uHalf.value = size.y * .5; }; group.add(m); return m;
  };
  const fx = [
    puffs(low ? 10 : 18, `float life=fract(uTime*(.16+seed.w*.12)+seed.z);vec3 p=vec3((seed.x-.5)*.5,(seed.y-.6)*.7,(fract(seed.x*7.3)-.5)*.18);p.y+=life*.3;p.x+=sin(life*4.+seed.w*20.)*.04*life;
      vA=uFx*smoothstep(0.,.25,life)*(1.-smoothstep(.45,1.,life));float size=.13+.17*life;`,
      `vec2 q=gl_PointCoord-.5;float n=texture2D(uNoise,q*.55+vec2(vS*3.,uTime*.05-vL*.3)).r;float a=smoothstep(.5,.08,length(q))*smoothstep(.25,.8,n)*vA*.55;
      gl_FragColor=vec4(mix(vec3(.050,.012,.006),vec3(.004,.003,.005),smoothstep(0.,.45,vL)),a);`, THREE.NormalBlending, 23),
    puffs(low ? 22 : 44, `float life=fract(uTime*(.28+seed.w*.32)+seed.z);vec3 p=vec3((seed.x-.5)*.66,(seed.y-.62)*.82,(fract(seed.x*7.3)-.5)*.2);p.y+=life*(.22+seed.w*.3);p.x+=sin(life*7.+seed.z*40.)*.035;
      vA=uFx*smoothstep(0.,.12,life)*(1.-smoothstep(.45,1.,life));float size=.012+.020*fract(seed.w*5.);`,
      `float a=smoothstep(.5,.08,length(gl_PointCoord-.5))*vA*(.7+.3*sin(uTime*11.+vS*50.));gl_FragColor=vec4(mix(vec3(1.,.55,.14),vec3(.75,.10,.015),vL),a);`, THREE.AdditiveBlending, 24),
  ];

  let tP, tD, tN;   // copie comode dei buffer
  const jobs = Promise.all([fetch(base + 'models/angelo/angelo.json').then((r) => { if (!r.ok) throw new Error('angelo.json'); return r.json(); }), fetch(base + 'models/angelo/angelo.bin').then((r) => { if (!r.ok) throw new Error('angelo.bin'); return r.arrayBuffer(); }), load('corpo.webp'), load('rilievo.webp'), load('piume.webp'), load('ali.webp')])
    .then(([J, buf, map, rel, shape, photo]) => { buildBody(J, buf, map, rel); fMat.uniforms.uMap.value = shape; fMat.uniforms.uWing.value = photo; for (const x of [shape, photo]) { x.flipY = false; x.needsUpdate = true; } tP = iP.array; tD = iD.array; tN = iN.array; })
    .catch((error) => { status.errors.push(String(error?.message || error)); group.visible = false; });

  // ------------------------------------------------------------ ala: catena di tre ossa per lato
  const flap = [0, 0, 0, 0], fv = [0, 0, 0, 0]; let phase0 = 0, beat = 0, bend = 0;
  const qB = new Q4(), q0 = new Q4(), q1 = new Q4(), q2 = new Q4(), qa = new Q4(), qb = new Q4(), a = new V3(), b = new V3(), c = new V3(), d = new V3(), nrm = new V3(), mt = new THREE.Matrix4(), sc = new V3(), rel = new V3();
  const joint = [new V3(), new V3(), new V3(), new V3()], dirs = [new V3(), new V3(), new V3()], quats = [q0, q1, q2], turn = new Float32Array(6);
  const FWD = .02, softFwd = (v) => v > FWD ? v : FWD - .05 * (1 - Math.exp((v - FWD) / .05));   // negativo = in avanti
  const wing = (side, S, off) => {   // side +1 = la sua sinistra (x>0)
    const flip = (v) => { v.x *= side; return v; }, fold = S.fold, hand = clamp(fold * 1.05 + S.flex, 0, 1), ang = [lerp(OPEN[0], SHUT[0], fold), lerp(OPEN[1], SHUT[1], clamp(fold + S.flex * .5, 0, 1)), lerp(OPEN[2], SHUT[2], hand)];
    // orientamento del piano dell'ala: battito attorno all'asse del corpo (davanti/dietro), alzata nel piano, torsione; ogni osso segue il precedente in ritardo
    const wrap = S.wrap * 1.02, rise = S.rise * (1 - fold * .75);
    // vicino al corpo l'ala si ferma dietro le braccia; il resto del colpo in avanti lo danno gomito e polso, piu' in fuori
    const near = softFwd(flap[0]), rest = flap[0] - near;
    q0.setFromAxisAngle(Y, near - wrap).multiply(qa.setFromAxisAngle(Z, rise)).multiply(qa.setFromAxisAngle(X, S.twist));
    q1.copy(q0).multiply(qa.setFromAxisAngle(Y, (flap[1] - flap[0]) * 1.1 + rest * .45 - S.wrap * .55)).multiply(qa.setFromAxisAngle(X, S.twist * .5));
    q2.copy(q1).multiply(qa.setFromAxisAngle(Y, (flap[2] - flap[1]) * 1.3 + rest * .75 - S.wrap * .55)).multiply(qa.setFromAxisAngle(X, S.twist * .5));
    joint[0].set(.034, .205 + .012 * S.lift, -.040).multiplyScalar(H);   // attacco alla scapola, dal baricentro
    for (let i = 0; i < 3; i++) { const r = ang[i] * RAD; dirs[i].set(Math.cos(r), Math.sin(r), 0).applyQuaternion(quats[i]); joint[i + 1].copy(joint[i]).addScaledVector(dirs[i], BONES[i] * H); }
    const world = (v) => flip(v).applyQuaternion(qB).add(body.position);
    for (let i = 0; i < 3; i++) { a.copy(joint[i]); b.copy(joint[i + 1]); world(a); world(b); d.copy(b).sub(a); const len = d.length(); qa.setFromUnitVectors(Y, d.normalize()); sc.set([.017, .013, .008][i] * H, len / 3 * 1.05, [.011, .008, .005][i] * H); sc.x *= U.uGrow.value; sc.z *= U.uGrow.value; mt.compose(c.copy(a).add(b).multiplyScalar(.5), qa, sc); arms.setMatrixAt((side > 0 ? 0 : 3) + i, mt); }
    const spread = 1 - fold; for (let i = 0; i < 3; i++) { const t = (ang[i] - BIND[i]) * RAD; turn[i * 2] = Math.cos(t); turn[i * 2 + 1] = Math.sin(t); }
    for (let j = 0; j < F.length; j++) {
      const f = F[j], seg = f.seg, n = (off + j) * 3, layer = f.layer, lay = Math.sign(layer);
      // tra un osso e l'altro il piano ruota gradualmente: curvatura morbida
      qb.copy(quats[seg]); if (seg < 2) qb.slerp(quats[seg + 1], clamp(f.k, 0, 1) * .6);
      // radice: dove sta sulla foto, portata dalle ossa a cui e' ancorata
      a.setScalar(0); let open = f.ang; for (let i = 0; i < 3; i++) { const w = f.w[i]; if (w < .001) continue; const x = (f.p[0] - WJ[i][0]) * PX * H, y = (WJ[i][1] - f.p[1]) * PX * H; b.set(turn[i * 2] * x - turn[i * 2 + 1] * y, turn[i * 2 + 1] * x + turn[i * 2] * y, 0).applyQuaternion(quats[i]).add(joint[i]); a.addScaledVector(b, w); open += (OPEN[i] - BIND[i]) * w * .6; }
      const shut = seg === 2 ? lerp(-92, -85, f.k) : seg === 1 ? lerp(-96, -92, f.k) : -93; let q = lerp(open, shut + (layer ? (j % 7 - 3) * 1.6 : 0), seg === 2 ? hand : fold) * RAD; if (seg === 2 && !layer) q += S.fan * .10 * (f.k - .4);
      nrm.copy(Z).applyQuaternion(qb); d.set(Math.cos(q), Math.sin(q), 0).applyQuaternion(qb);
      if (layer) { a.addScaledVector(nrm, -lay * (.004 + .0028 * Math.abs(layer)) * H); d.addScaledVector(nrm, lay * .035); } else a.addScaledVector(nrm, (j - 11) * -.00045 * H);   // le remiganti si sovrappongono come tegole
      world(a); flip(d).applyQuaternion(qB); flip(nrm).applyQuaternion(qB); if (side < 0) nrm.negate(); if (layer < 0) nrm.negate();
      tP[n] = a.x; tP[n + 1] = a.y; tP[n + 2] = a.z; tD[n] = d.x; tD[n + 1] = d.y; tD[n + 2] = d.z; tN[n] = nrm.x; tN[n + 1] = nrm.y; tN[n + 2] = nrm.z;
      const w = off + j, tip = seg === 2 ? .55 + .45 * f.k : seg === 1 ? .42 : .25, sg = (side < 0 ? -1 : 1) * (layer < 0 ? -1 : 1); iB.array[w * 2] = sg * (bend * tip * (layer ? .25 : 1) * (.3 + .7 * spread) + (layer ? .10 : .05) * Math.sin(U.uTime.value * (2.1 + (j % 5) * .3) + j) * (.06 + 1.2 * S.air)); iB.array[w * 2 + 1] = (seg === 2 && !layer ? .35 : .08) * bend * side;
    }
  };
  [0, 1].forEach((s) => F.forEach((f, j) => { const i = s * F.length + j; iS.setXYZW(i, f.len * H, f.wid * H, f.shape, (j * .618 + s * .37) % 1); iU.setXYZW(i, f.p[0], f.p[1], Math.cos(f.ang * RAD), -Math.sin(f.ang * RAD)); iV.setXY(i, f.layer < 0 ? -1 : 1, (s ? 1 : -1) * (f.layer < 0 ? -1 : 1)); }));
  const loose = Array.from({ length: LOOSE }, (_, i) => ({ i: F.length * 2 + i, p: new V3(0, -900, 0), v: new V3(), on: false, s: rnd(), w: 1 + rnd() * 1.4 })); loose.forEach((l) => { iS.setXYZW(l.i, H * (.10 + l.s * .10), H * .045, l.i % 4, l.s); iP.setXYZ(l.i, 0, -900, 0); const f = F[l.i % 9 + 5]; iU.setXYZW(l.i, lerp(f.p[0], QUILLS[l.i % 9 + 5][3], .45), lerp(f.p[1], QUILLS[l.i % 9 + 5][4], .45), Math.cos(f.ang * RAD), -Math.sin(f.ang * RAD)); iV.setXY(l.i, 1, 1); });
  const shed = (n) => { for (const l of loose) { if (l.on || n <= 0) continue; const k = (rnd() * F.length | 0) + (rnd() < .5 ? 0 : F.length); l.p.fromBufferAttribute(iP, k); l.v.copy(vNow).multiplyScalar(.35).add(c.set(rnd() - .5, rnd() * .5, rnd() - .5).multiplyScalar(3)); l.on = true; n--; } };
  const fall = (dt, t) => { for (const l of loose) { if (!l.on) continue; const sw = Math.sin(t * l.w * 1.7 + l.s * 40); l.v.multiplyScalar(Math.exp(-dt * 1.1)); l.v.y -= dt * 2.6; l.p.addScaledVector(l.v, dt); l.p.x += sw * dt * 1.6; if (l.p.y < .2) { l.on = false; l.p.y = -900; }
    iP.setXYZ(l.i, l.p.x, l.p.y, l.p.z); iD.setXYZ(l.i, Math.cos(t * l.w * .6 + l.s * 9), sw * .55, Math.sin(t * l.w * .6 + l.s * 9)); iN.setXYZ(l.i, sw * .7, 1, .3); iB.setXY(l.i, .5, 0); } };

  // ------------------------------------------------------------ volo
  const pos = home.clone(), prev = home.clone(), vNow = new V3(), acc = new V3(), vOld = new V3(), curve = { t: [], p: [] };
  const seat = (i, cam, o) => {   // sul muro i: sporge dalla vita in su, visto da dove sta chi guarda
    const [x, y, z, ox, oz] = PERCHES[i], back = H * .16; o.set(x + ox * back, 0, z + oz * back); const D = Math.max(8, Math.hypot(x - cam.x, z - cam.z)); o.y = cam.y + (y - cam.y) * (D + back) / D + H * .17; return o;
  };
  const route = (i, j, cam) => {   // da un muro all'altro passando in alto e lontano: il punto di mezzo sta sempre dalla parte opposta a chi guarda
    seat(i, cam, a); seat(j, cam, b); const zm = cam.z < -838 ? -792 : -873, span = clamp((a.distanceTo(b) + 30) / 14, 4.6, 7), K = [[0, a.x, a.y, a.z], [.7, a.x + PERCHES[i][3] * 1.5, a.y - 1.2, a.z + PERCHES[i][4] * 1.5], [span * .3, lerp(a.x, b.x, .18), 63, lerp(a.z, zm, .6)], [span * .52, lerp(a.x, b.x, .5), 69, zm], [span * .76, lerp(a.x, b.x, .84), 64, lerp(b.z, zm, .5)], [span * .93, b.x, b.y + 3.2, b.z], [span + .6, b.x, b.y, b.z], [span + 9, b.x, b.y, b.z]];
    curve.t = K.map((k) => k[0]); curve.p = K.map((k) => new V3(k[1], k[2], k[3])); return span;
  };
  const along = (t, o) => { const T = curve.t, P = curve.p; let i = 0; while (i < T.length - 2 && t > T[i + 1]) i++; const h = T[i + 1] - T[i], u = clamp((t - T[i]) / h, 0, 1), tan = (j, ax) => { const l = Math.max(0, j - 1), r = Math.min(T.length - 1, j + 1); return (P[r][ax] - P[l][ax]) / (T[r] - T[l]); };
    for (const ax of ['x', 'y', 'z']) { const p0 = P[i][ax], p1 = P[i + 1][ax], m0 = tan(i, ax) * h, m1 = tan(i + 1, ax) * h, u2 = u * u, u3 = u2 * u; o[ax] = (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * m1; } return o; };
  const A = { yaw: 0, roll: 0, sx: 0, sz: 0, vx: 0, vz: 0, head: 0, tilt: 0 }, inv = new Q4(), eul = new THREE.Euler(0, 0, 0, 'YXZ');
  const S = { fold: 1, wrap: 1, rise: 0, twist: 0, flex: 0, lift: 0, fan: 0, air: 0 };
  const P = { ...PERCHED }; let mode = 'lurk', tilt = 0, sink = 1;   // sink 1 = tutto dietro il muro
  let shedAt = 0, wings = 0, act = '', size0 = 1;   // wings 0 = senza ali, 1 = aperte; act = 'ground' | 'high' | 'open' (l'ingresso)

  const pose = (t, dt, cam) => {
    const goal = mode === 'fly' || (mode === 'soar' && soar < RISE * .7) ? FLYING : mode === 'soar' || mode === 'vision' || act === 'open' ? HOVER : act === 'ground' ? STAND : PERCHED, ease = 1 - Math.exp(-dt * (mode === 'fly' || mode === 'soar' ? 2.4 : 1.7)); for (const k in P) P[k] += (goal[k] - P[k]) * ease;
    const time = U.uTime.value, amp = P.amp * (reduced ? .5 : 1), rate = P.rate;
    phase0 += dt * rate; const ph = phase0 % 1, down = ph < .56, w = down ? .5 - .5 * Math.cos(ph / .56 * Math.PI) : .5 + .5 * Math.cos((ph - .56) / .44 * Math.PI);   // 0 = ali alte dietro, 1 = in fondo al colpo; discesa piu' lunga e piena
    const target = lerp(.62, -.72, w) * amp + P.dih; fv[0] = (target - flap[0]) / Math.max(dt, 1e-3); flap[0] = target; for (let i = 1; i < 4; i++) flap[i] += (flap[i - 1] - flap[i]) * (1 - Math.exp(-dt * [0, 13, 10, 7][i]));
    const load0 = clamp((flap[2] - flap[3]) * 1.5, -.95, .95); bend += (load0 - bend) * (1 - Math.exp(-dt * 14));   // le punte restano indietro rispetto all'ala
    if (Math.floor(phase0) !== beat) { beat = Math.floor(phase0); if (amp > .35 && mode !== 'vision' && !(soar > RISE + 2)) api.onBeat?.(Math.min(1, amp), pos); }
    const lift = -Math.cos((ph - .1) * Math.PI * 2) * amp; if (mode === 'fly') { along(t, pos); pos.y += lift * .42; }
    else if (mode === 'soar') { const u = THREE.MathUtils.smootherstep(soar / RISE, 0, 1), k = 1 - u; pos.set(0, 0, 0).addScaledVector(from, k * k).addScaledVector(mid, 2 * k * u).addScaledVector(station, u * u); pos.y += lift * .42 * (1 - u * .55); U.uScale.value = lerp(size0, SMALL, u); }
    else pos.copy(spot).setY(spot.y - sink * H * 1.25 + (act === 'open' ? H * .3 * smoothstep(t, 0, OPENING) : 0));   // aprendo le ali si leva da dietro il muro
    if (dt > 0) { c.copy(pos).sub(prev).divideScalar(dt); if (c.length() > 60) c.setLength(0); vNow.lerp(c, 1 - Math.exp(-dt * 9)); acc.lerp(d.copy(vNow).sub(vOld).divideScalar(dt), 1 - Math.exp(-dt * 4)); vOld.copy(vNow); } prev.copy(pos);
    const speed = vNow.length(), look = Math.atan2(cam.x - pos.x, cam.z - pos.z), fly = speed > 3 ? Math.atan2(vNow.x, vNow.z) : A.yaw, face = P.face; let yw = look; { let dy = ((fly - look + Math.PI * 3) % (Math.PI * 2)) - Math.PI; yw = look + dy * (1 - face); } { let e = ((yw - A.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; A.yaw += e * (1 - Math.exp(-dt * 2.6)); A.yawV = e; }
    const side = acc.x * Math.cos(A.yaw) - acc.z * Math.sin(A.yaw), rollT = clamp(-side * .035 - (A.yawV || 0) * .24, -.5, .5); A.roll += (rollT - A.roll) * (1 - Math.exp(-dt * 3)); const pitch = Math.max(.05, P.pitch + lift * .035);   // mai rovesciato all'indietro
    body.position.copy(pos); body.quaternion.setFromEuler(eul.set(pitch, A.yaw, A.roll)); qB.copy(body.quaternion);
    S.fold = clamp(P.fold + (down ? 0 : .20 * Math.sin((ph - .56) / .44 * Math.PI)) * Math.min(1, amp), 0, 1); S.flex = (down ? 0 : .26 * Math.sin((ph - .56) / .44 * Math.PI)) * Math.min(1, amp); S.wrap = P.wrap; S.rise = P.rise + (w - .5) * -.18 * amp; S.twist = clamp(-fv[0] * .045, -.38, .38) * Math.min(1, amp); S.lift = lift; S.fan = amp * (down ? 1 : -1); S.air = clamp(speed / 16, 0, 1);
    const winged = mode === 'fly' || mode === 'soar' || mode === 'vision' || act === 'open'; wings = clamp(wings + (winged ? dt / OPENING : -dt / .8), 0, 1);
    U.uGrow.value = smoothstep(wings, 0, .45); S.fold = lerp(1, S.fold, smoothstep(wings, .2, 1)); feathers.visible = arms.visible = wings > .01;
    wing(1, S, 0); wing(-1, S, F.length); arms.instanceMatrix.needsUpdate = true;
    // corpo: braccia, testa che cerca chi guarda, gambe e gonna spinte da peso e velocita'
    const open = P.open, dive = smoothstep(pitch, .45, 1), s1 = Math.sin(time * .8) * P.air, fwd = clamp(-flap[1], 0, .7) * open, rot = (n, x, y, z) => B[n].rotation.set(x, y, z);
    rot('bacino', .02 * s1, 0, 0); rot('ventre', lerp(.26, -.04, open) - lift * .03, 0, 0); rot('petto', lerp(.32, -.02, open) - lift * .05 + dive * -.10, 0, 0);
    for (const [k, s] of [['D', 1], ['S', -1]]) { rot('spalla' + k, lerp(-.75, -.15, open) + dive * .16 + .05 * Math.sin(time * .9 + s) * P.air - lift * .05 - fwd * .42, 0, s * -(lerp(-.55, .02, open) - dive * .12 + .03 * s1)); rot('gomito' + k, lerp(-1.35, .06, open) + dive * .02 + .05 * Math.sin(time * .9 - .8 + s) * P.air - fwd * .25, 0, s * lerp(.65, .10, open)); rot('polso' + k, lerp(-.2, .18, open) + dive * .2, 0, 0); }
    a.copy(cam); a.sub(pos); a.applyQuaternion(inv.copy(qB).invert()); a.y -= H * .4; const hy = clamp(Math.atan2(a.x, Math.max(.1, a.z)), -.7, .7) * face, hx = lerp(-.45, clamp(-Math.atan2(a.y, Math.max(.1, Math.hypot(a.x, a.z))), -1.15, .75), face); const hk = 1 - Math.exp(-dt * 1.1); A.head += (hy - A.head) * hk; A.tilt += (hx - A.tilt) * hk; rot('collo', A.tilt * .45, A.head * .45, 0); rot('testa', A.tilt * .55, A.head * .55, tilt);
    rel.set(0, -1, 0).addScaledVector(vNow, -.085).applyQuaternion(inv); const wantX = clamp(Math.atan2(-rel.z, -rel.y), -1.1, 1.1), wantZ = clamp(Math.atan2(rel.x, -rel.y), -.6, .6), sp = (k, v, want) => { A[v] += ((want - A[k]) * 26 - A[v] * 6.5) * dt; A[k] += A[v] * dt; }; sp('sx', 'vx', wantX); sp('sz', 'vz', wantZ);
    rot('gonna1', A.sx * .34, 0, A.sz * .34); rot('gonna2', A.sx * .33 - A.vx * .05, 0, A.sz * .33 - A.vz * .05); rot('gonna3', A.sx * .33 - A.vx * .10 + .07 * Math.sin(time * 1.3) * P.air, 0, A.sz * .33 - A.vz * .10);
    bodyMat.uniforms.uWind.value.copy(vNow); U.uFormH.value = H * U.uScale.value; U.uCore.value.copy(pos); U.uPivot.value.copy(pos); U.uDim.value = mode === 'soar' ? lerp(.10, .04, clamp(soar / RISE, 0, 1)) : mode === 'vision' ? .2 : act === 'ground' ? .13 : pos.z > -815 ? .055 : .10;   // sopra la porta il sole nero lo illuminerebbe in pieno
    if ((mode === 'fly' || (mode === 'soar' && soar < RISE)) && t > 1.5 && time > shedAt) { shedAt = time + 1.4 + rnd(); shed(1); }
    fall(dt, time); iP.needsUpdate = iD.needsUpdate = iN.needsUpdate = iB.needsUpdate = true;
  };

  // ------------------------------------------------------------ regia
  const ndc = new V3(), local = new V3(), fwd3 = new V3(), spot = home.clone(); let t = 0, wait = still ? 0 : WAIT, hidden = false, on = false, perch = -1, turns = 0, stare = 0, nerve = 2.6;
  const camAt = (camera) => parent.worldToLocal(local.setFromMatrixPosition(camera.matrixWorld));
  const far = (i) => Math.hypot(PERCHES[i][0] - local.x, PERCHES[i][2] - local.z);
  const look = (camera, v) => { fwd3.copy(v).sub(local).normalize(); camera.getWorldDirection(ndc); return Math.acos(clamp(fwd3.dot(ndc), -1, 1)); };   // angolo tra il centro dello sguardo e lui
  const choose = (camera) => {   // la coda dell'occhio, oppure dove non stai guardando: mai al centro
    if (still && turns === 0 && far(FRONT) >= FAR) return FRONT;   // la prima volta davanti, verso il buco nero; poi di lato
    let best = -1, top = -1e9; for (let i = 0; i < PERCHES.length; i++) { if (i === perch || i === FRONT || far(i) < FAR) continue; const g = look(camera, seat(i, local, a)); if (still && g < .75) continue; const v = (g < .22 ? -2 : g < .75 ? 1.6 : g < 1.7 ? .5 : .9) + rnd() * 1.5 + (turns === 0 && i < 2 ? 2 : 0); if (v > top) { top = v; best = i; } } return best; };
  let soar = -1, leave = 0, veil = 0;   // volo col vortice: secondi dall'inizio (-1 = no), uscita di scena, velo di partenza
  const from = new V3(), mid = new V3(), station = new V3(), aim = new V3();
  const front = (o) => o.set(...sun).sub(local).multiplyScalar(.80).add(local).setY(o.y - 9);   // fra chi guarda e il buco nero, sul bordo basso dell'anello
  const rest = (sec) => { mode = 'lurk'; t = 0; wait = sec; sink = 1; soar = -1; leave = 0; act = ''; size0 = 1; wings = 0; U.uScale.value = 1; group.visible = false; };
  const settle = (i, camera) => { perch = i; seat(i, local, spot); turns++; stare = 0; nerve = 1.7 + rnd() * 1.5; t = 0; mode = 'watch'; tilt = 0; };
  const rewind = () => { flap.fill(0); fv.fill(0); phase0 = 0; beat = 0; bend = 0; shedAt = 0; vNow.setScalar(0); vOld.setScalar(0); acc.setScalar(0); for (const k in A) A[k] = 0; Object.assign(P, PERCHED); wings = 0; loose.forEach((l) => { l.on = false; iP.setXYZ(l.i, 0, -900, 0); }); };
  // Di norma (?angelo=volo: il comportamento di prima): resta mezzo nascosto e non si muove mai. Compare e scompare bruciando: un filo di brace, qualche scintilla, poco fumo (nessuno scatto, nessuna discesa);
  // se lo fissi si consuma, se ti giri non c'e' piu'.
  let seenT = 0, away = 0, limit = 3.5, fading = -1, burnt = 0;
  const IN = 3.2, OUT = 3.4, ghost = (v) => {   // quanto se n'e' andato: 0 intero, 1 cenere
    burnt = v;
    U.uForm.value = v <= 0 ? 1 : lerp(.74, 0, v); U.uBurn.value = smoothstep(v, 0, .1); group.visible = v < .995;
    const k = v > .002 && v < .995 ? Math.sin(Math.PI * v) ** .6 : 0; FX.uFx.value = k; for (const o of fx) o.visible = k > 0; };
  const statue = (dt, camera, g) => {
    sink = 0; if (g < .62) { seenT += dt; away = 0; } else away += dt;
    stare = g < .22 && t > IN ? stare + dt : Math.max(0, stare - dt * .4);
    tilt += ((stare > 1.2 ? .4 * (perch % 2 ? 1 : -1) : 0) - tilt) * (1 - Math.exp(-dt * .6));
    const close = Math.hypot(pos.x - local.x, pos.z - local.z) < NEAR;
    if ((seenT > .6 && away > .9) || (!seenT && t > 22 && g > .9 && perch !== FRONT)) return rest(2.5 + rnd() * 3);   // ti sei girato: non c'e' piu'
    if (fading < 0 && (stare > limit || close)) { fading = 0; limit = 2.8 + rnd() * 1.8; }
    if (fading >= 0) { fading += dt; ghost(smoothstep(fading / OUT, 0, 1)); if (fading >= OUT) return rest(5 + rnd() * 5); }
    else ghost(1 - smoothstep(t / IN, 0, 1));
  };
  const appear = (camera, i = choose(camera)) => { if (i < 0) return rest(still ? .5 : 2); settle(i, camera); rewind(); seenT = away = 0; fading = -1; sink = still || look(camera, spot) > .85 ? 0 : 1; pos.copy(spot); prev.copy(spot); A.yaw = Math.atan2(local.x - spot.x, local.z - spot.z); group.visible = true; pose(0, 1e-3, local); ghost(still ? 1 : 0); };   // fuori campo c'e' gia'; altrimenti affiora piano
  // l'ingresso: a terra davanti all'altare, poi in alto, poi le ali
  const enter = (where) => { const ground = where === 'ground';
    rewind(); act = where; mode = where; on = true; t = 0; tilt = 0; sink = 0; seenT = 0; fading = -1; size0 = ground ? GROUND[2] : 1; U.uScale.value = size0;
    if (ground) { Object.assign(P, STAND); spot.set(GROUND[0], H * .55 * GROUND[2], GROUND[1]); } else { perch = FRONT; seat(FRONT, local, spot); api.onBeat?.(.5, spot); }   // un colpo d'ali fa alzare gli occhi
    pos.copy(spot); prev.copy(spot); A.yaw = Math.atan2(local.x - spot.x, local.z - spot.z); group.visible = true; pose(0, 1e-3, local); ghost(ground ? 0 : 1); };
  const takeoff = () => { from.copy(pos); front(station); mid.copy(from).lerp(station, .45); mid.x += from.x > 0 ? 7 : -7; mid.y += 11; soar = 0; leave = 0; veil = 0; mode = 'soar'; act = ''; t = 0; };
  const prologue = (dt, camera, g) => {
    if (act === 'ground') {   // resta finche' non l'hai guardato un po' o non ti avvicini
      if (g < .42) seenT += dt;
      if (fading < 0 && (seenT > 3 || t > 20 || Math.hypot(pos.x - local.x, pos.z - local.z) < NEAR)) fading = 0;
      if (fading >= 0) { fading += dt; ghost(smoothstep(fading / OUT, 0, 1)); if (fading >= OUT) { group.visible = false; act = 'gap'; mode = 'gap'; t = 0; } } else ghost(0);
    } else if (act === 'gap') { if (t > 1.6) enter('high'); return; }
    else if (act === 'high') { ghost(1 - smoothstep(t / IN, 0, 1)); if (t > IN && g < .45) seenT += dt; if (seenT > 1.4 || t > IN + 20) { act = 'open'; mode = 'open'; t = 0; api.onBeat?.(.6, pos); } }
    else if (t > OPENING + .3) takeoff();
    pose(t, dt, local);
  };
  const fly = (camera, j) => { const span = route(perch, j, local); perch = j; mode = 'fly'; t = 0; wait = span; tilt = 0; };
  // l'ultima visione (chapel-ascent.js): lo stesso angelo passa oltre il sole nero, in volo lento davanti a chi guarda; reset() lo rimette al suo posto
  let home0 = null;
  const unvision = () => { if (!home0) return; home0.parent.add(group); U.uSun.value.copy(home0.sun); U.uWarm.value.copy(home0.warm); group.matrixAutoUpdate = home0.auto; home0 = null; };
  const api = {
    vision(to, at, camera) {
      if (!B || status.errors.length) return false;
      home0 ??= { parent: group.parent, sun: U.uSun.value.clone(), warm: U.uWarm.value.clone(), auto: group.matrixAutoUpdate }; to.add(group);
      act = ''; group.matrixAutoUpdate = true; group.position.set(0, 0, 0); group.quaternion.identity(); group.scale.setScalar(1); group.updateMatrix();   // il crollo della cappella l'aveva trascinato nel sole
      U.uSun.value.set(at.x - 14, at.y + 26, at.z - 30); U.uWarm.value.set(at.x + 10, at.y - 12, at.z + 26);   // controluce caldo dall'alto, riflesso basso davanti
      mode = 'vision'; on = true; hidden = false; soar = -1; sink = 0; tilt = 0; t = 0; U.uScale.value = 1; rewind(); wings = 1; Object.assign(P, HOVER);
      spot.copy(at); pos.copy(at); prev.copy(at); camAt(camera); A.yaw = Math.atan2(local.x - at.x, local.z - at.z); ghost(0); pose(0, 1e-3, local); return true; },
    group, smoke: new THREE.Group(), status, ready: jobs, onBeat: null, get phase() { return hidden ? 'gone' : on ? mode : 'waiting'; }, get time() { return t; }, get show() { return group.visible ? 1 - sink : 0; }, get position() { return pos; }, get perch() { return perch; }, get stare() { return stare; },
    reset() { unvision(); on = false; hidden = false; perch = -1; turns = 0; rest(still ? 0 : WAIT); ghost(0); group.visible = false; rewind(); }, setHidden(v) { v = !!v; if (home0 || v === hidden) return; hidden = v; if (v && soar < 0) rest(8); },   // in volo non sparisce di colpo: sfuma (update)
    ascend(camera) {   // arriva il vortice: si stacca, sale e si ferma davanti al buco nero
      if (soar >= 0 || hidden || !B || status.errors.length) return; camera.updateMatrixWorld(); camAt(camera);
      const here = (mode === 'watch' || (act && act !== 'gap')) && group.visible && look(camera, pos) < .75; veil = here ? burnt : 1; act = ''; size0 = here ? U.uScale.value : 1; if (!here) U.uScale.value = 1;
      if (!here) { perch = FRONT; seat(FRONT, local, spot); pos.copy(spot); prev.copy(spot); rewind(); A.yaw = Math.atan2(local.x - spot.x, local.z - spot.z); }
      from.copy(pos); front(station); mid.copy(from).lerp(station, .45); mid.x += from.x > 0 ? 7 : -7; mid.y += 11;
      soar = 0; leave = 0; mode = 'soar'; t = 0; on = true; tilt = 0; sink = 0; ghost(veil); pose(0, 1e-3, local); },
    start(camera, i) { on = true; camAt(camera); appear(camera, i); }, fly(camera, j) { camAt(camera); fly(camera, j); }, seek(sec, camera, step = 1 / 30) { const n = Math.ceil(sec / step); for (let i = 0; i < n; i++) api.update(step, camera); },
    update(dt, camera) {
      if (!(dt > 0) || status.errors.length || !B || (hidden && soar < 0)) return; dt = Math.min(dt, .1); U.uTime.value += dt; t += dt; camera.updateMatrixWorld(); camAt(camera);
      if (mode === 'soar') {   // resta davanti al buco nero anche se chi guarda si sposta
        soar += dt; front(aim); station.lerp(aim, 1 - Math.exp(-dt * .7)); if (hidden) leave += dt / 1.4; if (leave >= 1) return rest(8);
        ghost(Math.max(veil * (1 - smoothstep(soar / 2.5, 0, 1)), smoothstep(leave, 0, 1))); pose(t, dt, local); return; }
      if (mode === 'lurk') { if (t >= wait) { if (still && !on && turns === 0) enter('ground'); else { on = true; appear(camera); } } return; }
      const g = look(camera, pos), seen = g < .19;
      if (act) return prologue(dt, camera, g);
      if (mode === 'watch' && still) { statue(dt, camera, g); if (mode !== 'watch') return; }
      else if (mode === 'watch') {
        if (sink > 0) sink = Math.max(0, sink - dt / 3.4); if (seen && sink < .3) stare += dt; else stare = Math.max(0, stare - dt * .25);
        tilt += ((stare > .55 ? .52 * (perch % 2 ? 1 : -1) : 0) - tilt) * (1 - Math.exp(-dt * 1.3));   // se lo fissi, piega la testa
        const close = Math.hypot(pos.x - local.x, pos.z - local.z) < NEAR; if (stare > nerve || close || (t > 17 && (g > .8 || t > 26))) { const j = !close && !reduced && turns % 3 === 2 ? choose(camera) : -1; if (j >= 0) fly(camera, j); else { mode = 'sink'; t = 0; if (seen) api.onBeat?.(.3, pos); } }
      } else if (mode === 'sink') { sink = clamp(t / .9, 0, 1) ** 1.8; if (t > .95) return rest(5 + rnd() * 5); }
      else if (mode === 'fly') { sink = 0; if (t > wait) { const keep = tilt; settle(perch, camera); spot.copy(curve.p[curve.p.length - 1]); tilt = keep; } }
      pose(t, dt, local);
    },
    dispose() { for (const o of [group]) { o.traverse((m) => { m.geometry?.dispose(); m.material?.dispose?.(); }); o.removeFromParent(); } bodyMat?.uniforms.uMap.value.dispose(); bodyMat?.uniforms.uRel.value.dispose(); fMat.uniforms.uMap.value?.dispose(); fMat.uniforms.uWing.value?.dispose(); },
  };
  return api;
}
