// IL PAC-MAN (dalle tavole: tools/pacman): una testa 3D grande come una luna, con mandibola sul cardine, palato, gola, lingua, denti, occhi veri e palpebre.
// Due mesh in tutto (testa e occhi) e una luce propria nello shader: nessuna luce di scena in piu'. Avanti = +z, raggio 1. Banco di prova: labs/bestia.
import * as THREE from 'three';

const DIR = 'models/pacman/';
// ORDINE DELLO SFALDAMENTO: quando se ne va, ogni punto della testa sparisce quando uGone supera il suo valore (prima il muso, poi il retro, a lembi).
// La stessa formula vive nello shader e in JS: cosi' il fumo nasce esattamente dove e quando la pelle si sta consumando.
export const goneAt = (x, y, z) => (1 - z) * .36 + .14 + .17 * Math.sin(x * 5.3 + y * 3.1) * Math.sin(y * 6.7 - z * 4.3) + .09 * Math.sin(x * 13 + z * 11) * Math.sin(y * 12);
const GONE = `uniform float uGone,uSoft;
  float goneAt(vec3 p){return (1.-p.z)*.36+.14+.17*sin(p.x*5.3+p.y*3.1)*sin(p.y*6.7-p.z*4.3)+.09*sin(p.x*13.+p.z*11.)*sin(p.y*12.);}`;
export async function createPacmanBeast({ parent, base = 'assets/', quality = 'high' } = {}) {
  const low = quality === 'low', url = (n) => new URL(base + DIR + n, document.baseURI).href;
  const get = async (n) => { const r = await fetch(url(n)); if (!r.ok) throw new Error(n + ' ' + r.status); return r; };
  const tex = (n, srgb) => new THREE.TextureLoader().loadAsync(url(n)).then((t) => { t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = low ? 1 : 4; return t; });
  const [J, buf, color, relief] = await Promise.all([get('pacman.json').then((r) => r.json()), get('pacman.bin').then((r) => r.arrayBuffer()), tex('pelle.webp', true), tex('rilievo.webp')]);
  const group = new THREE.Group(); group.name = 'pacman-bestia'; group.visible = false; parent.add(group);
  const V3 = THREE.Vector3, H = J.cardine, v = (x) => x.toFixed(4);
  const U = {
    uCol: { value: color }, uRel: { value: relief }, uTime: { value: 0 },
    uJaw: { value: 0 }, uShift: { value: 0 }, uSwell: { value: 0 }, uGulp: { value: -1 }, uTongue: { value: 0 }, uBrow: { value: 0 }, uOpen: { value: new THREE.Vector2(1, 1) },   // uOpen: quanto sono aperte le palpebre
    uGaze: { value: new THREE.Vector2() }, uPupil: { value: .3 }, uGlow: { value: 0 }, uLit: { value: 1 }, uShow: { value: 1 }, uFade: { value: 0 }, uGone: { value: -1 }, uSoft: { value: 0 },   // uSoft 1: si scioglie morbido (col fumo di pacman-vanish.js)

    uKey: { value: new V3(.62, .68, .1).normalize() }, uUnder: { value: new V3(-.22, -.95, .16).normalize() }, uUnderCol: { value: new THREE.Color(.185, .044, .225) },
  };
  // ---------------------------------------------------------------- geometria
  const g = new THREE.BufferGeometry(), n = J.n; let o = 0; const cut = (T, len) => { const a = new T(buf.slice(o, o + len * T.BYTES_PER_ELEMENT)); o += len * T.BYTES_PER_ELEMENT; return a; };
  const q = cut(Int16Array, n * 3), P = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) P[i] = q[i] / 32767 * J.scala;
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(cut(Uint16Array, n * 2), 2, true)); g.setAttribute('normal', new THREE.BufferAttribute(cut(Int8Array, n * 3), 3, true));
  g.setAttribute('aW', new THREE.BufferAttribute(cut(Uint8Array, n), 1, true)); g.setAttribute('aP', new THREE.BufferAttribute(cut(Uint8Array, n), 1)); o += (4 - o % 4) % 4; g.setIndex(new THREE.BufferAttribute(cut(Uint16Array, J.tri * 3), 1));
  g.boundingSphere = new THREE.Sphere(new V3(), 1.6);

  const NOISE = `float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
    float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
  const FORM = `uniform float uShow,uFade;   // uShow 0..1: prende corpo dal fumo; uFade: la foschia davanti
    float form(vec3 p){float d=vn(p*2.3+3.)*.55+vn(p*5.1)*.3+vn(p*13.)*.15;return uShow*1.35-.12-d*.95-.12*(1.-p.z)*.5;}`;
  const head = new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide,
    vertexShader: `attribute float aW,aP;uniform float uJaw,uShift,uSwell,uGulp,uTongue,uBrow,uTime;varying vec2 vUv;varying vec3 vB,vN,vW,vX,vY,vZ;varying float vP,vA,vJ;
      void main(){vUv=uv;vB=position;vP=aP/32.;vJ=aW;vec3 p=position,nn=normal;float ax=abs(p.x);
        if(vP<1.){                                                             // pelle
          float br=exp(-pow((ax-.36)/.26,2.)-pow((p.y-.46)/.13,2.))*step(0.,p.z);p.y-=br*uBrow*.055;p.z+=br*uBrow*.02;
          float cheek=smoothstep(.45,.95,ax)*exp(-pow((p.y+.17)/.5,2.)),back=smoothstep(.35,-.7,p.z);p+=nn*(uSwell*(.05*back+.055*cheek)+.0035*sin(uTime*1.1+p.y*3.)*back);
          float gz=(uGulp*2.2-.9),gb=exp(-pow((p.z+gz*.9)/.24,2.))*smoothstep(-.35,-.75,p.y)*smoothstep(.7,.2,ax);p+=nn*gb*.075*step(0.,uGulp);   // il boccone che scende
        } else if(vP>=3.&&vP<5.){float f=(vP-3.)/.9,w=uTime*2.1;               // lingua
          p.y+=(sin(w-f*4.2)*.030+sin(w*.63+f*2.)*.022)*f*(.6+uTongue)+uTongue*f*f*.10;p.z+=uTongue*f*.20;p.x+=sin(w*.47-f*2.6)*.05*f*f*(.4+uTongue);p.x*=1.-.18*uTongue*f;
        }
        float a=uJaw*aW,c=cos(a),s=sin(a);vA=a;p.yz-=vec2(${v(H[1])},${v(H[2])});p.yz=vec2(c*p.y-s*p.z,s*p.y+c*p.z);nn.yz=vec2(c*nn.y-s*nn.z,s*nn.y+c*nn.z);p.yz+=vec2(${v(H[1])},${v(H[2])});p.x+=uShift*aW*smoothstep(0.,.5,p.z);p.y-=.15*smoothstep(.35,1.,uJaw)*aW*smoothstep(-.1,.55,p.z);   // si sgancia: oltre a girare scende
       
        vec4 w4=modelMatrix*vec4(p,1.);vW=w4.xyz;vN=nn;vX=normalize(modelMatrix[0].xyz);vY=normalize(modelMatrix[1].xyz);vZ=normalize(modelMatrix[2].xyz);gl_Position=projectionMatrix*viewMatrix*w4;}`,
    fragmentShader: `precision highp float;uniform sampler2D uCol,uRel;uniform float uTime,uGlow,uLit,uJaw,uSwell;uniform vec2 uOpen;uniform vec3 uKey,uUnder,uUnderCol;varying vec2 vUv;varying vec3 vB,vN,vW,vX,vY,vZ;varying float vP,vA,vJ;${NOISE}${FORM}${GONE}
      void main(){float f0=form(vB);if(f0<0.)discard;float left=goneAt(vB)-uGone+(vn(vB*17.)-.5)*.11;float al=1.;if(uSoft>.5&&uGone>-.5){al=smoothstep(-.09,.24,left+(vn(vB*7.+vec3(0.,-uTime*.6,0.))-.5)*.2);if(al<.012)discard;}else if(left<0.)discard;vec3 V=normalize(cameraPosition-vW);vec3 A=texture2D(uCol,vUv).rgb,nb=normalize(vN);float gloss=.35,sh=34.,ao=1.,thin=0.,sky=1.;vec3 em=vec3(0.);
        float back=gl_FrontFacing?1.:-1.;
        if(vP<1.){                                                              // ---- pelle
          if(vB.z>0.&&vB.y>.1){float x=abs(vB.x)-.395,op=vB.x>0.?uOpen.x:uOpen.y,k=1.-pow(abs(x/.092),2.);float mid=.281+x*.20,tp=mid+.047*pow(max(k,0.),.7)*op+x*.16*op,bt=mid-.040*pow(max(k,0.),.6);
            if(k>0.&&vB.y<tp&&vB.y>bt)discard;float e=min(abs(vB.y-tp),abs(vB.y-bt))+max(0.,-k)*.05;ao*=mix(.30,1.,smoothstep(.0,.020,e));gloss+=1.2*exp(-e*90.)*step(-.1,k);}
          vec3 t=texture2D(uRel,vec2(vUv.x,vUv.y*1.5)).rgb*2.-1.0039;float c=cos(vA),s=sin(vA);nb=normalize(vec3(t.x,c*t.y-s*t.z,s*t.y+c*t.z));
          float l=dot(A,vec3(.3,.6,.1));ao*=smoothstep(.0,.055,l)*.75+.25;gloss=mix(gloss,.95,smoothstep(.08,.24,l));A=mix(vec3(l),A,1.12)*1.2;
          float lip=exp(-abs(vB.y+.165)*7.)*smoothstep(-.1,.3,vB.z);gloss+=lip*.5;sh=48.;em+=vec3(.55,.10,.42)*uGlow*exp(-length((vB-vec3(0.,-.17,.95))*vec3(.8,1.6,1.))*4.2)*.10;
        } else if(vP<3.){sky=.22;                                                       // ---- palato, gengive, gola
          float k=(vP-1.)/.9,gum=smoothstep(.30,.22,k);gloss=.8;sh=50.;ao=mix(1.,.0,smoothstep(.22,.84,k))*(.15+.85*smoothstep(.0,.55,uJaw));
          float fold=vn(vec3(vB.x*4.,length(vB.yz-vec2(-.17,.1))*26.,3.)),fine=vn(vB*vec3(34.,34.,34.));float lA=dot(A,vec3(.3,.6,.1));A=mix(vec3(.17,.034,.034),vec3(.185,.042,.044),gum)*(1.-.62*smoothstep(.42,.75,abs(vB.x)))*(.35+3.2*min(lA,.22))*(.45+.75*fold*(1.-gum)+.55*gum)*(.75+.5*fine);nb=normalize(nb+vec3(fine-.5,0.,(fold-.5)*1.5*(1.-gum)));
          float run=vn(vec3(atan(vB.x,vB.y+.17)*3.,k*7.+uTime*3.2,1.));em+=vec3(.62,.07,.50)*uGlow*(smoothstep(.45,.80,k)*(.25+1.1*run*run))*smoothstep(1.02,.86,k)+vec3(.9,.45,1.)*uGlow*pow(smoothstep(.72,.98,k),3.)*.22*(.5+run);
        } else if(vP<5.){float f=(vP-3.)/.9;sky=.30;A=pow(A,vec3(1.05))*vec3(1.35,.62,.66);gloss=.7;sh=52.;ao=smoothstep(-.05,.75,f)*(.15+.60*smoothstep(.02,.45,uJaw));float r=vn(vB*vec3(46.,20.,40.)),r2=vn(vB*vec3(110.,60.,90.));nb=normalize(nb+vec3(r-.5,0.,r2-.5)*.45);A*=.45+.7*r+.4*r2;A*=mix(.45,1.,smoothstep(.0,.05,abs(vB.x)));em+=vec3(.5,.06,.40)*uGlow*(1.-f)*.16;
        } else {float f=(vP-5.)/.9;sky=.62;                                       // ---- denti
          float st=vn(vec3(vUv.x*26.,f*2.2,vB.x*9.))*.6+vn(vec3(vUv.x*60.,f*5.,vB.x*9.))*.4;A=mix(vec3(.15,.085,.032),vec3(.56,.47,.29),smoothstep(.05,.62,f+(st-.5)*.45))*(.60+.62*st);A*=mix(.35,1.,smoothstep(.0,.25,f));gloss=1.1;sh=80.;ao=.5+.5*f;thin=.18;}
        vec3 N=normalize(vX*nb.x+vY*nb.y+vZ*nb.z);if(dot(N,V)<0.)N=normalize(N-dot(N,V)*1.02*V);float nv=max(0.,dot(N,V));
        float kd=dot(N,uKey),k1=max(0.,(kd+.06)/1.06),ud=max(0.,(dot(N,uUnder)+.25)/1.25);
        vec3 col=A*(vec3(.046,.054,.086)*(.55+.45*N.y)*ao+vec3(1.02,1.16,1.55)*k1*k1*1.25*ao*sky+uUnderCol*ud*ud*1.7*ao*(vP>5.?.35:.35+.65*sky)+vec3(.20,.22,.30)*nv*mix(1.75,.26,sky)*ao+vec3(.4)*thin*k1);
        vec3 h1=normalize(uKey+V),h2=normalize(uUnder+V);col+=(vec3(.62,.74,1.)*pow(max(0.,dot(N,h1)),sh)*.17*sky+uUnderCol*pow(max(0.,dot(N,h2)),sh*.7)*.26)*gloss*ao;
        col+=vec3(.15,.20,.36)*pow(1.-nv,3.6)*smoothstep(-.35,.7,dot(N,uKey))*ao*.9*sky*sky;
        col=col*uLit+em;float ed=smoothstep(.20,.0,f0);col*=1.-ed*.96;vec3 mp=vec3(vW.xy*.30,vW.z*.12)+vec3(uTime*.10,-uTime*.03,0.);float mi=vn(mp)*.6+vn(mp*2.4+5.)*.4;float veil=smoothstep(.44,.80,mi)*(.12+.42*smoothstep(.35,-1.,vB.y))*step(.01,uLit);
        col=mix(col,vec3(.014,.017,.032),min(.9,uFade+veil));   // foschia che gli passa davanti: da' la distanza
        if(uGone>-.5){if(!gl_FrontFacing&&vP<1.)discard;   // dai buchi si vede il cielo, non il retro della pelle
          col=mix(col,vec3(.028,.03,.046),uSoft*(1.-smoothstep(.0,.3,left)));float burn=smoothstep(.045,0.,left);col*=1.-smoothstep(.34,.05,left)*.9;col+=vec3(.085,.014,.11)*pow(burn,2.)*smoothstep(.45,.85,vn(vB*23.+uTime*1.7));}   // il bordo che si consuma: cenere e brace viola
        gl_FragColor=vec4(col,al);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(g, head); mesh.name = 'pacman-testa'; mesh.frustumCulled = false; group.add(mesh);
  // mentre si scioglie morbido: prima solo la profondita', poi il colore trasparente (si vede sempre e solo la superficie davanti, come per il boia)
  const depthOnly = head.clone(); depthOnly.uniforms = head.uniforms; depthOnly.colorWrite = false; depthOnly.transparent = true;
  const veil = new THREE.Mesh(g, depthOnly); veil.frustumCulled = false; veil.visible = false; veil.renderOrder = 4; group.add(veil);
  const ghost = (on) => { if (head.transparent === on) return; head.transparent = veil.visible = on; mesh.renderOrder = on ? 5 : 0; };
  // ---------------------------------------------------------------- occhi: due sfere dietro il taglio delle palpebre
  const eyes = [1, -1].map((s) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(.118, 24, 16), new THREE.ShaderMaterial({ uniforms: { ...U, uSide: { value: s } },
      vertexShader: 'varying vec3 vB,vL,vN,vW;void main(){vL=normalize(position);vB=(vec4(position,0.)).xyz;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*position);gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `precision highp float;uniform sampler2D uCol;uniform float uTime,uSide,uPupil,uLit,uGlow;uniform vec2 uGaze,uOpen;uniform vec3 uKey;varying vec3 vB,vL,vN,vW;${NOISE}${FORM}${GONE}
        void main(){if(uShow<.62||goneAt(vec3(uSide*.395,.285,.655)+vL*.118)<uGone+.14*uSoft)discard;vec3 g=normalize(vec3(uGaze.x,uGaze.y,1.)),r=normalize(cross(vec3(0.,1.,0.),g)),u=cross(g,r);vec2 e=vec2(dot(vL,r),dot(vL,u));float front=step(0.,dot(vL,g)),d=length(e)/.62,a=atan(e.y,e.x);
          vec3 ir=textureGrad(uCol,vec2((1026.+508.*fract(a/6.28318+.5))/2048.,(1281.+clamp(d,0.,1.)*124.)/1536.),vec2(0.),vec2(0.)).rgb;ir=pow(ir,vec3(1.15))*vec3(1.45,1.28,.72);ir*=mix(1.,.25,smoothstep(.72,1.,d));
          vec3 sc=vec3(.10,.045,.028)*(.6+.8*vn(vL*22.))+vec3(.16,.012,.008)*smoothstep(.62,.8,vn(vec3(vL.xy*34.,2.)));vec3 c=mix(ir,sc,max(1.-front,smoothstep(.94,1.02,d)));
          float py=e.y/.50,pw=(.045+.16*uPupil)*pow(max(0.,1.-py*py),.8);c*=mix(.004,1.,max(1.-front,smoothstep(-.012,.018,abs(e.x)-pw)));
          vec3 N=normalize(vN),V=normalize(cameraPosition-vW);float up=smoothstep(.50,.05,vL.y);c*=(.12+.88*up*up)*(.35+.65*max(0.,dot(N,V)));
          vec3 h=normalize(normalize(uKey+vec3(0.,.2,.7))+V);c=c*(.62+uGlow*.5)*max(uLit,.55)+vec3(.8,.88,1.)*pow(max(0.,dot(N,h)),220.)*.8;
          gl_FragColor=vec4(mix(c,vec3(.018,.022,.040),uFade)*smoothstep(.62,.9,uShow),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    m.position.set(s * .395, .285, .655); m.name = 'pacman-occhio'; group.add(m); return m;
  });
  // ---------------------------------------------------------------- fili di bava tra i denti: si tendono e si spezzano quando la bocca si spalanca
  const SN = low ? 3 : 5, SS = 14, sP = [], sB = [], sS = [], sI = []; let sd = 71; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < SN; i++) { const x = (i / (SN - 1) - .5) * 1.12 + (rnd() - .5) * .06, z = .89 * Math.sqrt(Math.max(.05, 1 - Math.pow(Math.abs(x) / .7, 2.6))) - .01, x2 = x + (rnd() - .5) * .08, thr = .28 + rnd() * .75, o0 = sP.length / 3;
    for (let j = 0; j <= SS; j++) for (const s of [-1, 1]) { sP.push(x, -.17, z); sB.push(x2, -.18, z - .015); sS.push(j / SS, s, thr); }
    for (let j = 0; j < SS; j++) { const k = o0 + j * 2; sI.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sP, 3)); sg.setAttribute('aB', new THREE.Float32BufferAttribute(sB, 3)); sg.setAttribute('aS', new THREE.Float32BufferAttribute(sS, 3)); sg.setIndex(sI);
  const drool = new THREE.Mesh(sg, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 aB,aS;uniform float uJaw,uTime,uShift;varying vec3 vS;varying float vL;void main(){vec3 b=aB;float a=uJaw*(1.-.62*smoothstep(.5,.97,abs(b.x))),c=cos(a),s=sin(a);b.yz-=vec2(${v(H[1])},${v(H[2])});b.yz=vec2(c*b.y-s*b.z,s*b.y+c*b.z)+vec2(${v(H[1])},${v(H[2])});b.x+=uShift;b.y-=.15*smoothstep(.35,1.,uJaw);
      float f=aS.x,br=smoothstep(aS.z,aS.z+.10,uJaw);vec3 p=mix(position,b,f);float hang=br*(f<.5?1.:0.);p=mix(p,position+vec3(0.,-f*.30,0.),hang*.85);p.y-=(1.-br)*4.*f*(1.-f)*.05*(1.-smoothstep(.2,aS.z,uJaw));p.x+=sin(uTime*1.7+aS.z*20.+f*3.)*.012*f*(1.-f*.6);vL=br;vS=aS;
      vec4 q=modelViewMatrix*vec4(p,1.);float w=(.0035+.006*pow(abs(f-.5)*2.,3.)+.004*br*smoothstep(.30,.46,f)*step(f,.5));q.x+=aS.y*w*length(modelMatrix[0].xyz);gl_Position=projectionMatrix*q;}`,
    fragmentShader: `uniform float uJaw,uShow,uLit,uGone;varying vec3 vS;varying float vL;void main(){float gap=vL*.06;if(uShow<.9||uGone>.05||abs(vS.x-.52)<gap||uJaw<.05)discard;float e=1.-abs(vS.y);float a=(.20+.55*pow(e,3.))*smoothstep(.05,.2,uJaw)*(1.-.75*vL*step(.5,vS.x));gl_FragColor=vec4(vec3(.42,.44,.55)*(.35+pow(e,4.))*uLit,a*.8);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); drool.name = 'pacman-bava'; drool.frustumCulled = false; drool.renderOrder = 3; group.add(drool);
  // punti di superficie ordinati per momento di sparizione (la mandibola ruota come nello shader)
  const samples = []; { const step = Math.max(1, Math.floor(n / (low ? 110 : 210))), W = g.attributes.aW; for (let i = 0; i < n; i += step) samples.push({ x: P[i * 3], y: P[i * 3 + 1], z: P[i * 3 + 2], w: W.getX(i), at: goneAt(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]) }); samples.sort((a, b) => a.at - b.at); }
  const posed = (s, out) => { const a = U.uJaw.value * s.w, c = Math.cos(a), k = Math.sin(a), y = s.y - H[1], z = s.z - H[2]; return out.set(s.x, c * y - k * z + H[1], k * y + c * z + H[2]).applyMatrix4(group.matrixWorld); };
  const B = { group, mesh, eyes, U, samples, posed, ghost, triangles: J.tri + 2 * 700 };
  B.dispose = () => { parent.remove(group); g.dispose(); head.dispose(); color.dispose(); relief.dispose(); for (const e of [...eyes, drool]) { e.geometry.dispose(); e.material.dispose(); } };
  return B;
}
