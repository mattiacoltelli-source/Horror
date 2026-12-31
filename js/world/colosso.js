// IL COLOSSO DI FUOCO (dalle tavole dell'autore): roccia nera e lava, un corno, sei tentacoli, il cuore nel petto. Alto 15,6 m, radicato in quello che ha distrutto.
// Corpo 3D con ossa (tools/colosso). Luce propria nello shader: nessuna luce di scena, quindi il villaggio non ricompila niente.
// La lava scorre davvero: il colore viene trascinato lungo le vene (verso cotto in fuoco.webp), due fasi che si danno il cambio.
// createColosso({ parent, low, reduced }) -> { group, ready, set..., update(dt, camera), prepare }. Il centro e' a terra; guarda verso +z.
import * as THREE from 'three';
import { NOISE } from '../../labs/patibolo/kit.js';
import { createNascita, END } from './colosso-nascita.js';
import { createHellFire, hellNoise, HELL } from './hell-fire.js';

const V3 = THREE.Vector3, { smoothstep } = THREE.MathUtils, DIR = 'assets/models/colosso/';
const OUT = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

export function createColosso({ parent, low = false, reduced = false }) {
  const group = new THREE.Group(); group.name = 'colosso'; group.visible = false; parent.add(group);
  const U = { uT: { value: 0 }, uCol: { value: null }, uFire: { value: null }, uN: { value: hellNoise() }, uBox: { value: new THREE.Vector4() }, uCore: { value: new THREE.Vector2() }, uOpen: { value: 0 }, uHeat: { value: 1 }, uRage: { value: 0 }, uFog: { value: new THREE.Color(0x1a2227) }, uDens: { value: .021 }, uGain: { value: 1 }, uTurn: { value: new THREE.Matrix3() } };
  const C = { group, ok: false }, rnd = (() => { let s = 4177; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const add = (g, m, order, to = group) => { g.boundingSphere = new THREE.Sphere(new V3(), 1e4); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; to.add(o); return o; };
  const quadSet = (n, sizes) => { const q = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); for (const [k, s] of Object.entries(sizes)) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * s), s)); g.instanceCount = n; return g; };
  const FOG = `uniform vec3 uFog; uniform float uDens; float mist(vec3 w){ float d=distance(w,cameraPosition)*uDens; return 1.-exp(-d*d); }`;
  let nascita = null, bones = null, B = null, J = null, body = null, power = 0, curl = 1, lean = 0, reach = 0;

  // ---------------------------------------------------------------- corpo
  const build = (j, buf) => {
    J = j; const n = J.n, P = new Float32Array(n * 3), q = new Int16Array(buf, 0, n * 3); for (let i = 0; i < n * 3; i++) P[i] = q[i] / 32767 * J.scala;
    const g = new THREE.BufferGeometry(); let o = n * 6; const cut = (T, k, len = n * k) => { const a = new T(buf.slice(o, o + len * T.BYTES_PER_ELEMENT)); o += len * T.BYTES_PER_ELEMENT; return a; };
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(cut(Int8Array, 3), 3, true));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(cut(Uint8Array, 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(cut(Uint8Array, 4), 4, true)); g.setIndex(new THREE.BufferAttribute(cut(Uint16Array, 1, J.tri * 3), 1)); g.boundingSphere = new THREE.Sphere(new V3(), 1e4);
    bones = J.ossa.map(([name, , x, y, z]) => { const b = new THREE.Bone(); b.name = name; b.userData.at = new V3(x, y, z); return b; });
    J.ossa.forEach(([, p], i) => { const b = bones[i]; b.position.copy(b.userData.at); if (p >= 0) { b.position.sub(bones[p].userData.at); bones[p].add(b); } }); B = Object.fromEntries(bones.map((b) => [b.name, b]));
    U.uBox.value.set(...J.riquadro); U.uCore.value.set(J.cuore[0], J.cuore[1]); C.heart = new V3(...J.cuore);
    const m = new THREE.ShaderMaterial({ uniforms: U, defines: { CORE: low ? 5 : 7 }, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `#include <common>
        #include <skinning_pars_vertex>
        varying vec3 vB,vN,vN0,vW;
        void main(){ vB=position; vN0=normal; mat4 sk=skinWeight.x*getBoneMatrix(skinIndex.x)+skinWeight.y*getBoneMatrix(skinIndex.y)+skinWeight.z*getBoneMatrix(skinIndex.z)+skinWeight.w*getBoneMatrix(skinIndex.w);
          mat4 m=modelMatrix*bindMatrixInverse*sk*bindMatrix; vec4 w=m*vec4(position,1.); vW=w.xyz; vN=mat3(m)*normal; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `precision highp sampler3D; uniform sampler2D uCol,uFire; uniform highp sampler3D uN; uniform vec4 uBox; uniform vec2 uCore; uniform float uT,uOpen,uHeat,uRage,uGain; uniform mat3 uTurn; varying vec3 vB,vN,vN0,vW; ${NOISE} ${HELL} ${FOG}
        void main(){
          // il petto si apre: le placche di roccia si scostano dal cuore
          vec2 c=vB.xy-uCore, e=c*vec2(1.,.72); float L=length(e), gap=uOpen*exp(-L*L/1.5); vec2 p=uCore+c*(1.-.72*gap);
          vec2 uv=vec2((p.x-uBox.x)/(uBox.y-uBox.x),(uBox.w-p.y)/(uBox.w-uBox.z));
          vec3 f=texture2D(uFire,uv).rgb; vec2 dir=(f.gb-.5)*2.; float hair=smoothstep(11.,12.6,vB.y)*smoothstep(-2.1,-1.5,vB.x);
          // la corrente: due letture sfasate che si sostituiscono
          float sp=.30+.22*uRage+hair*.5, n=vn(vB.xy*1.3), a1=fract(uT*sp+n), a2=fract(a1+.5), k=abs(1.-2.*a1); vec2 amp=dir*vec2(1.,.763)*(.034-.008*hair);
          vec4 s0=texture2D(uCol,uv), s1=texture2D(uCol,uv-amp*(a1-.5)), s2=texture2D(uCol,uv-amp*(a2-.5)), fl=mix(s1,s2,k);
          float lava=clamp(f.r*1.15,0.,1.), al=mix(s0.a,min(fl.a*1.1,1.),hair*lava); if(al<.02) discard;
          vec3 col=mix(s0.rgb,fl.rgb,smoothstep(.15,.6,lava));
          vec3 N=normalize(vN); vec3 V=normalize(cameraPosition-vW); if(dot(N,V)<0.) N=-N; float nv=max(0.,dot(N,V)), rear=smoothstep(.1,-.25,vN0.z);
          // roccia: grana, la luce della lava vicina (il colore stesso, sfocato), un filo di cielo freddo di taglio
          float hot=smoothstep(.05,.55,max(col.r-col.b*1.4,0.))*max(lava,.35), grain=.72+.56*vn(vB.xy*13.+vB.z*9.);
          vec3 near=texture2D(uCol,uv,5.).rgb; float glow=texture2D(uFire,uv,5.).r;
          float beat=.86+.14*sin(uT*2.1-L*1.1)+.22*uRage*sin(uT*7.-L*1.8);
          vec3 st=mix(s0.rgb,vec3(dot(s0.rgb,vec3(.33))),.35), rock=pow(st,vec3(1.35))*grain*(vec3(.27,.27,.32)*(.45+.55*max(0.,N.y*.6+.4))+vec3(1.35,.20,.035)*(.10+glow)*(.3+.7*(1.-nv))*beat);
          rock+=vec3(.028,.034,.050)*pow(1.-nv,3.)*(1.-lava)*(.4+.6*max(N.y,0.)); rock*=mix(1.,.35,rear);
          // lava: dal rosso scuro della crosta al giallo quasi bianco
          float heatNoise=.75+.5*vn(vB.xy*vec2(2.2,1.3)+vec2(0.,uT*(hair>.5?-2.6:.7)));
          // la crosta si richiude sulla lava: resta accesa solo in fondo alle vene
          float lum=dot(col,vec3(.45,.5,.05)); vec3 c3=vec3(vB.xy*vec2(.20,.13),vB.z*.2+uT*.012); c3.y+=uT*(hair>.5?-.05:.018); float crust=texture(uN,c3).r*.55+texture(uN,c3*3.1).g*.45;
          vec3 mag=ember((lum*1.18-.10)*(1.38-.95*crust)*beat*(.92+.22*uRage))*heatNoise;
          vec3 c1=mix(rock,mag,clamp(hot,0.,1.)); al*=mix(1.,smoothstep(.62,.40,crust+(vB.y-12.4)*.11),hair*smoothstep(12.2,13.2,vB.y));
          // appena uscito e' tutto rovente, poi la crosta si raffredda dall'alto
          float h=uHeat*(1.-hot)*smoothstep(-.3,.6,uHeat*1.5-.5+.5*vn(vB.xy*1.9)+(8.-vB.y)*.05*uHeat); float em=vn(vB.xy*4.+3.)*.6+vn(vB.xy*11.)*.4; c1+=mix(vec3(.16,.007,.001),vec3(.95,.12,.01),smoothstep(.45,.85,em)*h)*h*(.10+1.5*s0.r*s0.r)*1.2;
          // il cuore: il petto e' cavo. Un vortice a imbuto: anelli di fuoco e fumo a profondita' diverse, sempre piu' stretti e caldi verso il fondo (muovendosi si vede lo spessore)
          float r=L/(.10+1.30*uOpen)+(texture(uN,vec3(vB.xy*.11,.37)).r-.5)*.62+(texture(uN,vec3(vB.xy*.16,.71)).g-.5)*.34;
          if(uOpen>.02&&r<1.12&&rear<1.){
            vec3 dr=normalize((vW-cameraPosition)*uTurn); dr/=max(.35,-dr.z); float T=1.; vec3 sum=vec3(0.);
            for(int i=0;i<CORE;i++){ float f=float(i)/float(CORE-1); vec2 q=(c+dr.xy*(.10+2.5*f))*vec2(1.,.80); float rr=length(q), an=uT*(.35+.55*f+.3*uRage)+2.3/(rr+.38)+f*2.1, cs=cos(an), sn=sin(an); q=mat2(cs,sn,-sn,cs)*q;
              vec3 np=vec3(q*.21,f*.83+uT*.03); float na=texture(uN,np).r, nb=texture(uN,vec3(q*.47+na*.22,f*.5-uT*.05)).g, vein=1.-abs(2.*nb-1.), hole=1.02*(1.-f)*(1.-f);
              float dn=smoothstep(-.10,.16,na*.6+nb*.4-.50+.22*smoothstep(hole-.25,hole+.45,rr))*smoothstep(hole*.55,hole+.22,rr+.12*na);
              float he=(.30+.62*f+.30*uRage*f)*(.18+1.05*vein*vein)*(.55+.9*na)+.62*f*f*exp(-rr*rr*2.2)-.06*(1.-f); float a0=dn*.90; sum+=T*a0*ember(he*beat); T*=1.-a0; }
            sum+=T*ember((.80+.25*uRage)*beat*exp(-L*L*.8));
            c1=mix(c1,sum,smoothstep(1.,.90,r)*(1.-rear)); float lip=texture(uN,vec3(vB.xy*.34,uT*.03)).g; c1=mix(c1,rock*.25+ember(.62*smoothstep(.52,.80,lip)),smoothstep(.16,.02,abs(r-1.))*.9*(1.-rear)*uOpen); }
          c1+=vec3(.62,.060,.006)*exp(-L*.9)*uOpen*(.16+.22*uRage)*(1.-rear);
          c1*=uGain; c1=mix(c1,uFog,mist(vW)*(1.-.45*hot));
          gl_FragColor=vec4(c1,1.); ${OUT}
          gl_FragColor.rgb*=al; gl_FragColor.a=al;
        }` });
    body = new THREE.SkinnedMesh(g, m); body.frustumCulled = false; body.name = 'colosso-corpo'; body.renderOrder = 2; body.add(bones[0]); group.add(body); body.updateMatrixWorld(true); body.bind(new THREE.Skeleton(bones));
  };

  // ---------------------------------------------------------------- alone, dietro. E' la luce che si sparge nella foschia
  const halo = add(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { ...U, uBack: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'uniform vec4 uBox; varying vec2 vU; varying vec3 vW; void main(){ vec2 s=vec2(uBox.y-uBox.x,uBox.w-uBox.z)*2.2; vec4 w=modelMatrix*vec4(position.x*s.x,position.y*s.y+(uBox.z+uBox.w)*.5,-1.6,1.); vW=w.xyz; vU=vec2(uv.x,1.-uv.y)*2.2-.6; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform float uT,uRage,uGain,uHeat; varying vec2 vU; varying vec3 vW; float g(vec2 c,vec2 s){ vec2 d=(vU-c)/s; return exp(-dot(d,d)); }
      void main(){ vec2 q=(vU-.5)*2./2.2; float w=(.62*g(vec2(.52,.30),vec2(.46,.36))+.42*g(vec2(.5,.66),vec2(.40,.52))+.22*g(vec2(.5,.45),vec2(.85,.75)))*smoothstep(1.,.35,length(q));
        gl_FragColor=vec4(vec3(.62,.050,.006)*w*(.17+.16*uRage+.08*uHeat)*(.94+.06*sin(uT*9.))*uGain*smoothstep(-.4,.6,vW.y),1.); ${OUT}
        gl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5)-.5)/255.; }` }), 1);

  // ---------------------------------------------------------------- fiamme vere (la foto che sale) attaccate alle ossa e alle rovine
  const AT = [   // osso, posto, mezza larghezza, altezza, quanto e' blu
    ['spalle', -.2, .3, -2.0, 2.6, 7.4], ['spalle', 1.2, .2, -1.4, 2.0, 6.0], ['spalle', -1.4, .1, -1.2, 1.6, 4.8, .8], ['spalle', .5, .2, -.5, 1.7, 5.4], ['spalle', 2.2, -.2, -.8, 1.4, 4.2], ['spalle', .2, .1, .9, 1.1, 3.6],
    ['petto', 2.2, .3, -.4, 1.1, 3.0, .8], ['petto', -2.1, .3, -.4, 1.1, 2.8], ['vita', 1.7, .1, -.6, 1.3, 3.4], ['vita', -1.7, -.2, -.6, 1.3, 3.2, .9],
    ['dxAlto4', 0, .0, .1, .5, 1.5], ['dxBasso4', 0, .0, .1, .5, 1.4], ['sxAlto4', 0, .0, .1, .5, 1.5], ['sxBasso2', 0, .0, .1, .5, 1.4], ['dxAlto2', 0, .1, -.1, .7, 1.9], ['sxAlto2', 0, .1, -.1, .7, 1.9],
    [null, -3.2, -.2, -1.6, 2.4, 5.6], [null, 3.2, -.2, -1.6, 2.4, 5.2], [null, 0, -.2, -2.2, 3.0, 6.0], [null, -4.6, -.2, .4, 1.8, 3.8, 1], [null, 4.6, -.2, .4, 1.8, 4.2, .9], [null, -2.6, -.2, 1.9, 1.7, 3.2], [null, 2.7, -.2, 2.0, 1.7, 3.0], [null, .2, -.2, 2.9, 2.2, 2.5, .8], [null, -1.5, -.2, 3.5, 1.5, 1.8], [null, 1.9, -.2, 3.6, 1.5, 1.9]].filter((_, i) => !low || i % 3 !== 2);
  const hell = createHellFire({ uniforms: U, fog: FOG, out: OUT, low, add, quadSet, parent }); C.flameSet = (n, order = 7) => hell.set(n, order);
  // quelle dietro al corpo si disegnano prima di lui, cosi' i bordi restano puliti
  const sets = [AT.filter((a) => a[3] < 0), AT.filter((a) => a[3] >= 0)].map((list, i) => ({ list, f: hell.set(list.length, i ? 5 : 1.5) }));

  // ---------------------------------------------------------------- fumo: la colonna nera alle spalle, accesa da sotto
  const NS = low ? 7 : 12, smokeG = quadSet(NS, { aA: 4 }); for (let i = 0; i < NS; i++) smokeG.attributes.aA.array.set([(rnd() - .5) * 5, 3 + rnd() * 3, -2.4 - rnd() * 2.6, i / NS + rnd() * .04], i * 4);
  const smoke = add(smokeG, new THREE.ShaderMaterial({ uniforms: { ...U, uK: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 aA; uniform float uT; varying vec2 vU; varying float vK,vS; varying vec3 vW;
      void main(){ vU=uv; vS=aA.w; vK=fract(aA.w+uT*.055); vec3 c=(modelMatrix*vec4(aA.xyz+vec3(sin(vK*5.+aA.w*20.)*1.4+vK*vK*5.,vK*19.,0.),1.)).xyz; vW=c; vec4 v=viewMatrix*vec4(c,1.); float a=aA.w*20.+uT*.05; v.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*(2.4+vK*6.); gl_Position=projectionMatrix*v; }`,
    fragmentShader: `uniform float uT,uK,uRage; varying vec2 vU; varying float vK,vS; varying vec3 vW; ${NOISE} ${FOG}
      void main(){ vec2 q=(vU-.5)*2.; vec2 w=vU*3.+vS*30.; float v=vn(w+vn(w*1.7-uT*.12)*1.2)*.6+vn(w*2.9+uT*.1)*.4, a=max(0.,1.-dot(q,q))*smoothstep(.28,.72,v)*smoothstep(0.,.12,vK)*(1.-vK)*.85*uK; if(a<.004) discard;
        vec3 c=mix(vec3(.15,.012,.002)*(1.+uRage),vec3(.006,.005,.005),smoothstep(.0,.42,vK+v*.16)); gl_FragColor=vec4(mix(c,uFog,mist(vW)*.6),a); ${OUT} }` }), 0);

  // ---------------------------------------------------------------- faville e gocce di lava
  const NE = low ? 160 : 340, eg = new THREE.BufferGeometry(), ep = new Float32Array(NE * 3), es = new Float32Array(NE * 2);
  for (let i = 0; i < NE; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 4.2; ep.set([Math.cos(a) * r, rnd() * 11, Math.sin(a) * r * .7], i * 3); es.set([rnd(), rnd()], i * 2); }
  eg.setAttribute('position', new THREE.BufferAttribute(ep, 3)); eg.setAttribute('aS', new THREE.BufferAttribute(es, 2)); eg.boundingSphere = new THREE.Sphere(new V3(), 1e4);
  const embers = new THREE.Points(eg, new THREE.ShaderMaterial({ uniforms: { ...U, uPx: { value: 900 }, uK: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec2 aS; uniform float uT,uPx,uRage; varying float vA,vS; void main(){ float k=fract(aS.x+uT*(.10+aS.y*.16)*(1.+uRage*.0)); vec3 p=position; p.y+=k*(7.+aS.y*9.); p.x+=sin(uT*(1.1+aS.y)+aS.x*40.)*(.4+k*1.6)+k*k*2.5; p.z+=cos(uT*(.9+aS.x)+aS.y*30.)*(.4+k*1.4)+k*(aS.y-.3)*7.;
        vec4 v=viewMatrix*modelMatrix*vec4(p,1.); vS=aS.y; vA=smoothstep(0.,.08,k)*(1.-k)*(.6+.4*sin(uT*11.+aS.x*90.)); gl_PointSize=clamp((.018+aS.x*aS.x*.05)*uPx/-v.z,1.,5.); gl_Position=projectionMatrix*v; }`,
    fragmentShader: `uniform float uK; varying float vA,vS; void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard; gl_FragColor=vec4(mix(vec3(1.3,.11,.008),vec3(1.7,.42,.05),vS*vS)*(1.-d*d)*vA*uK,1.); ${OUT} }` })); embers.frustumCulled = false; embers.renderOrder = 6; group.add(embers);
  const TIPS = ['dxAlto', 'dxBasso', 'sxAlto', 'sxBasso', 'dxMedio'], ND = 15, dropG = quadSet(ND, { aA: 4 }), da = dropG.attributes.aA, D = Array.from({ length: ND }, (_, i) => ({ p: new V3(), v: 0, w: i * .37, tip: TIPS[i % 5], s: .045 + rnd() * .06, on: false })); da.setUsage(THREE.DynamicDrawUsage);
  const drops = add(dropG, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec4 aA; varying vec2 vU; varying vec3 vW; void main(){ vU=uv*2.-1.; vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); vW=aA.xyz+r*position.x*aA.w+vec3(0.,position.y*aA.w*3.4+aA.w*2.,0.); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }',
    fragmentShader: `varying vec2 vU; varying vec3 vW; ${FOG} void main(){ float y=vU.y, w=mix(.85,.12,smoothstep(-.7,1.,y)), a=smoothstep(w,w*.2,abs(vU.x))*smoothstep(-1.,-.7,y)*smoothstep(1.,.2,y); gl_FragColor=vec4(mix(vec3(.9,.05,.003),vec3(1.4,.30,.03),a)*a*(1.-mist(vW)),1.); ${OUT} }` }), 6, parent); drops.visible = false;

  // ---------------------------------------------------------------- macerie scagliate: travi, pietre, tegole; ricadono e restano a terra
  const NB = low ? 74 : 130, NM = NB + (low ? 26 : 44), boxG = new THREE.BoxGeometry(1, 1, 1), mg = new THREE.InstancedBufferGeometry(); mg.index = boxG.index; for (const k of ['position', 'normal']) mg.setAttribute(k, boxG.attributes[k]);
  const M = { aP: 4, aV: 4, aS: 4 }; for (const k in M) mg.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(NM * 4), 4)); mg.instanceCount = NM;
  for (let i = 0; i < NB; i++) {   // verso di chi guarda (+z del gruppo) e di lato; il tempo d'atterraggio si calcola qui
    const beam = i % 5 < 3, y0 = 3 + rnd() * 5.5, a = (rnd() - .5) * 2.9, sp = 3 + rnd() * 9.5, vy = 3 + rnd() * 10.5, land = (vy + Math.sqrt(vy * vy + 2 * 9.8 * (y0 - .1))) / 9.8, d = .10 + rnd() * rnd() * .26;
    mg.attributes.aP.array.set([(rnd() - .5) * 4.6, y0, rnd() * 2.2, rnd() * .35], i * 4); mg.attributes.aV.array.set([Math.sin(a) * sp, vy, Math.cos(a) * sp, land], i * 4);
    if (i % 9 === 4) { mg.attributes.aP.array[i * 4 + 1] = y0; mg.attributes.aS.array.set([.6 + rnd() * .9, .7 + rnd() * .8, .26, rnd() * .5 + .5], i * 4); continue; }   // lastre di muro
    mg.attributes.aS.array.set(beam ? [.13 + rnd() * .08, 1 + rnd() * 2.4, .13 + rnd() * .08, rnd()] : [d, d * (.4 + rnd() * .6), d * (.7 + rnd() * .7), rnd()], i * 4);
  }
  // e quelle che smuove uscendo: schizzano dal cratere a ogni spinta, e gli scivolano dalle spalle quando si drizza
  for (let i = NB; i < NM; i++) {
    const off = i % 3 === 2, T = off ? 6.5 + rnd() * 2 : [2.4, 2.9, 3.6, 4.2, 5.2, 5.7, 6.25][i % 7] + rnd() * .3, y0 = off ? 4 + rnd() * 4.5 : .9, a = (rnd() - .5) * 2.6, sp = off ? .6 + rnd() * 1.8 : 1.5 + rnd() * 4.2, vy = off ? rnd() * 1.2 : 2 + rnd() * 5, land = (vy + Math.sqrt(vy * vy + 2 * 9.8 * (y0 - .1))) / 9.8, d = .10 + rnd() * rnd() * .34;
    mg.attributes.aP.array.set([(rnd() - .5) * 6, y0, 1.6 + rnd() * 1.8, T], i * 4); mg.attributes.aV.array.set([Math.sin(a) * sp, vy, Math.cos(a) * sp, land], i * 4); mg.attributes.aS.array.set(i % 4 ? [d, d * .7, d * (.7 + rnd() * .7), rnd()] : [.11, .7 + rnd() * 1.3, .11, rnd()], i * 4);
  }
  const debris = add(mg, new THREE.ShaderMaterial({ uniforms: { ...U, uB: { value: -1 } },
    vertexShader: `attribute vec4 aP,aV,aS; uniform float uB; varying vec3 vN,vW; varying float vS,vE;
      void main(){ float t=max(0.,uB-aP.w), l=aV.w, k=min(t,l); vec3 c=aP.xyz+aV.xyz*k-vec3(0.,4.9*k*k,0.); float s=step(.0001,t); c.y=max(c.y,.08); if(t<l) s*=smoothstep(3.,8.,distance((modelMatrix*vec4(c,1.)).xyz,cameraPosition));
        float a=(aS.w*2.-1.)*7.*k+aS.w*9., b=t>=l?1.5708:aS.w*20.*k*.3; mat3 R=mat3(cos(a),0.,-sin(a),0.,1.,0.,sin(a),0.,cos(a))*mat3(1.,0.,0.,0.,cos(b),sin(b),0.,-sin(b),cos(b));
        vN=mat3(modelMatrix)*(R*normal); vec4 w=modelMatrix*vec4(c+R*(position*aS.xyz)*s,1.); vW=w.xyz; vS=aS.w; vE=exp(-t*.35); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float uT; varying vec3 vN,vW; varying float vS,vE; ${NOISE} ${FOG}
      void main(){ vec3 N=normalize(vN); float g=vn(vW.xz*9.+vW.y*7.+vS*30.); g=g*.55+vn(vW.xy*23.+vW.z*19.)*.45; g*=.35+.65*smoothstep(.2,.7,vn(vW.zy*4.+vW.x*3.)); vec3 b=mix(vec3(.030,.022,.016),vec3(.055,.052,.05),step(.5,vS))*(.5+g); vec3 c=b*(vec3(1.7,.24,.04)*max(0.,dot(N,normalize(vec3(.8,.5,0.))))*2.2+vec3(.7,.42,.34)*(.45+.55*N.y)+vec3(.8,.16,.04)*(1.-abs(N.x))); float q=vn(vW.xz*3.1+vW.y*2.7+vS*50.); c+=vec3(1.0,.09,.006)*smoothstep(.5,.9,q*.7+g*.3)*vE*step(.35,vS); gl_FragColor=vec4(mix(c,uFog,mist(vW)),1.); ${OUT} }` }), 0); debris.visible = false;

  // ---------------------------------------------------------------- pose
  const S = Math.sin, tmp = new V3(), tmpM = new THREE.Matrix4(), LIMB = { sxAlto: [1, .1], sxMedio: [1, 1.7], sxBasso: [1, 3.1], dxAlto: [-1, .9], dxMedio: [-1, 2.4], dxBasso: [-1, 4.2] };
  const pose = (t) => {
    const calm = reduced ? .35 : 1, br = S(t * 1.05);
    B.radice.rotation.set(0, 0, 0); B.vita.rotation.set(.03 * br + lean * .10, .07 * S(t * .43) * calm, .025 * S(t * .37)); B.ventre.rotation.set(-.02 * br + lean * .14, .10 * S(t * .43 - .6) * calm, .03 * S(t * .37 - .7));
    B.petto.rotation.set(-.035 * br + lean * .13, .08 * S(t * .43 - 1.2) * calm, .02 * S(t * .37 - 1.3)); B.spalle.rotation.set(-.02 * br + lean * .12 - power * .06, .05 * S(t * .43 - 1.7) * calm, .02 * S(t * .5)); const k = 1 + .012 * br + .03 * power; B.petto.scale.set(k, 1, k + .02 * br);
    for (const [name, [side, ph]] of Object.entries(LIMB)) {   // side: +1 a sinistra di chi guarda. In alto quando si arrabbia, verso di te quando attacca
      const ids = J.arti[name].ossa, n = ids.length, folded = C.birth < END ? nascita.curl[name] : curl;
      for (let i = 0; i < n; i++) { const s = (i + 1) / n, w = (S(t * .9 - i * .62 + ph) * .5 + S(t * 1.63 - i * .9 + ph * 2.1) * .25) * (.10 + .15 * s) * calm;
        bones[ids[i]].rotation.set(-reach * (.10 + .05 * s) + folded * .42 + w * .8, side * (reach * .15 * (1 - s * .4)) + side * w * .7, -side * (power * .11 * (1 - s) - folded * .5) + w); }
    }
    for (const [name, ph] of [['fiamma1', 0], ['fiamma2', 1.6], ['fiamma3', 3.3]]) J.arti[name].ossa.forEach((id, i) => { const s = i + 1; bones[id].rotation.set(S(t * 2.3 - i * .9 + ph) * .05 * s, 0, S(t * 2.9 - i * 1.1 + ph) * .07 * s * calm); });
    J.arti.corno.ossa.forEach((id, i) => { bones[id].rotation.set(lean * .05, 0, i ? 0 : .02 * S(t * .7)); });
  };

  C.ready = (async () => {
    const L = new THREE.TextureLoader(), tex = (n, srgb) => L.loadAsync(DIR + n).then((t) => { t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.premultiplyAlpha = false; t.anisotropy = low ? 1 : 4; return t; });
    const get = (n, k) => fetch(DIR + n).then((r) => { if (!r.ok) throw new Error(n); return r[k](); });
    const [j, buf, col, fire] = await Promise.all([get('corpo.json', 'json'), get('corpo.bin', 'arrayBuffer'), tex('colore.webp', true), tex('fuoco.webp', false)]);
    U.uCol.value = col; U.uFire.value = fire; build(j, buf); pose(0); nascita = createNascita({ bones, B, J, group, body }); C.nascita = nascita; C.ok = true; return true;
  })().catch((e) => { console.warn('colosso non disponibile', e); return false; });

  let t = 0;
  Object.assign(C, {
    U,
    // rabbia 0..1, tentacoli raccolti 0..1, proteso in avanti 0..1, braccia verso di te 0..1
    set(p) { if ('power' in p) power = p.power; if ('curl' in p) curl = p.curl; if ('lean' in p) lean = p.lean; if ('reach' in p) reach = p.reach; if ('open' in p) U.uOpen.value = p.open; if ('heat' in p) U.uHeat.value = p.heat; if ('gain' in p) U.uGain.value = p.gain; },
    // quanto brucia: a terra (prima che si veda) e addosso
    fires: 0, blaze: 0, smoke: 0, blast: -1,
    show(v) { group.visible = v && C.ok; for (const s of sets) s.f.mesh.visible = v && C.ok; drops.visible = v && C.ok; if (!v) { C.fires = C.blaze = C.smoke = 0; C.blast = -1; debris.visible = false; for (const d of D) d.on = false; } },
    // base = quota dei piedi (sotto terra mentre esce)
    base: 0,
    // secondi dallo scoppio mentre nasce (Infinity: gia' in piedi)
    birth: Infinity,
    update(dt, camera, viewH = 900) {
      if (!group.visible) return; t += dt; U.uT.value = t; U.uRage.value = power; const born = C.birth < END; if (born) nascita.before(C.birth); pose(t); if (born) { nascita.apply(C.birth); C.base = body.position.y; } else { nascita.reset(); body.position.y = C.base; } halo.position.y = C.base; group.updateMatrixWorld(true);
      U.uTurn.value.setFromMatrix4(tmpM.copy(B.petto.matrixWorld).invert());
      halo.visible = body.visible = C.base > -15.5; smoke.material.uniforms.uK.value = C.smoke; smoke.visible = C.smoke > .01; embers.material.uniforms.uK.value = C.smoke; embers.material.uniforms.uPx.value = viewH / (2 * Math.tan(camera.fov * Math.PI / 360)); embers.visible = C.smoke > .01;
      debris.visible = C.blast >= 0; debris.material.uniforms.uB.value = C.blast;
      for (const { list, f } of sets) { list.forEach(([bone, x, y, z, w, h, cold = 0], i) => { tmp.set(x, y, z).applyMatrix4(bone ? B[bone].matrixWorld : group.matrixWorld); const k = bone ? smoothstep(tmp.y, -.6, 1.2) * C.blaze : C.fires, q = Math.sqrt(k) * (1 + power * .25); f.put(i, tmp.x, tmp.y - .1, tmp.z, w * (.4 + .6 * q), h * Math.max(.02, q), Math.min(1, k), 0, 0, 1, cold); }); f.flush(); }
      D.forEach((d, i) => { d.w -= dt; if (!d.on && d.w < 0 && C.base > -2 && C.blaze > .3) { const a = J.arti[d.tip], ids = a.ossa, b = bones[ids[ids.length - 1 - (i % 2)]]; b.getWorldPosition(d.p); d.v = 0; d.on = true; }
        if (d.on) { d.v += 9.8 * dt * .7; d.p.y -= d.v * dt; if (d.p.y < .05) { d.on = false; d.w = .4 + rnd() * 2.4; } } da.array.set([d.p.x, d.p.y, d.p.z, d.on ? d.s : 0], i * 4); }); da.needsUpdate = true;
    },
    heartWorld(o) { return o.copy(C.heart).applyMatrix4(B.petto.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(-B.petto.userData.at.x, -B.petto.userData.at.y, -B.petto.userData.at.z))); },
  });
  return C;
}
