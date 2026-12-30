// L'ENTITA' COSMICA (dalla tavola a tre viste): corpo 3D con ossa (tools/entita), pelle nera in cui si vedono le stelle, vene rosse,
// un buco nero che attraversa il petto, cerchi incisi sopra la testa, tentacoli che seguono il corpo, schegge, aura e polvere risucchiata.
// Luce propria nello shader (nessuna luce di scena in piu'): le altre stanze non cambiano. Banco di prova: labs/entita.
import * as THREE from 'three';

const V3 = THREE.Vector3, { lerp, clamp, smoothstep } = THREE.MathUtils;
const DIR = 'models/entita/';
const NODES = 20;

// rumore morbido ripetibile, 128 px
function noiseTexture() {
  const N = 128, a = new Uint8Array(N * N * 4); let s = 4021; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let c = 0; c < 2; c++) {
    const f = new Float32Array(N * N);
    for (const [g, k] of [[4, .5], [8, .27], [16, .15], [32, .08]]) {
      const v = Array.from({ length: g * g }, r);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const X = x / N * g, Y = y / N * g, i = X | 0, j = Y | 0, u = smoothstep(X - i, 0, 1), w = smoothstep(Y - j, 0, 1), q = (m, n) => v[(n % g) * g + m % g];
        f[y * N + x] += k * lerp(lerp(q(i, j), q(i + 1, j), u), lerp(q(i, j + 1), q(i + 1, j + 1), u), w);
      }
    }
    for (let i = 0; i < N * N; i++) a[i * 4 + c] = clamp((f[i] - .5) * 1.7 + .5, 0, 1) * 255;
  }
  for (let i = 0; i < N * N; i++) a[i * 4 + 3] = 255;
  const t = new THREE.DataTexture(a, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

// cerchi incisi: 512 px, raggio 1 = bordo
function ringTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.translate(S / 2, S / 2); g.strokeStyle = '#fff'; g.fillStyle = '#fff';
  let s = 77; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const ring = (R, w, a) => { g.globalAlpha = a; g.lineWidth = w; g.beginPath(); g.arc(0, 0, R, 0, 7); g.stroke(); };
  ring(238, 3, 1); ring(210, 1.6, .9); ring(160, 2.4, 1); ring(138, 1.3, .8); ring(74, 2, 1); ring(66, 1, .6);
  g.lineCap = 'round';
  for (const [R, n, h] of [[224, 52, 15], [149, 34, 12]]) for (let i = 0; i < n; i++) {   // segni
    g.save(); g.rotate(i / n * Math.PI * 2 + r() * .02); g.translate(0, -R); g.globalAlpha = .55 + r() * .4; g.lineWidth = 1.5; g.beginPath();
    const p = () => [(r() - .5) * h * .8, (r() - .5) * h]; g.moveTo(0, -h / 2); g.lineTo(0, h / 2); const [a, b] = p(), [d, e] = p(); g.moveTo(a, b); g.lineTo(d, e); if (r() > .5) { g.moveTo(3, 0); g.arc(0, 0, 3, 0, 7); } g.stroke(); g.restore();
  }
  for (let i = 0; i < 12; i++) { g.save(); g.rotate(i / 12 * Math.PI * 2); g.globalAlpha = .7; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, -240); g.lineTo(0, i % 3 ? -248 : -255); g.stroke(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

// appena uscita dalla lava la pelle e' incandescente, poi si raffredda salendo
const HEAT = `uniform vec2 uLava;
  vec3 heat(vec3 P,vec3 N,float cav,float n){float h=max(0.,P.y-uLava.x),k=uLava.y;if(k<.002)return vec3(0.);
    float hot=exp(-h*(6.4-2.2*n))*k,run=texture2D(uNoise,vec2(P.z*1.9+P.x*.9,P.y*.17+uTime*.05)).r*.7+texture2D(uNoise,vec2(P.z*4.3-P.x*1.7,P.y*.33+uTime*.09)).g*.3;
    float riv=smoothstep(.055,.008,abs(run-.5))*smoothstep(.30,.60,texture2D(uNoise,vec2(P.z*1.1+.3,P.y*.21+uTime*.07)).g)*exp(-h*.38)*k*(.55+.45*n),seam=exp(-h*1.9)*k*pow(clamp(1.-cav,0.,1.),1.6)*smoothstep(.30,.75,n);
    return mix(vec3(1.,.10,.008),vec3(1.,.36,.06),hot*hot)*(hot*.95+seam*.9)+mix(vec3(1.,.13,.01),vec3(1.,.46,.10),riv)*riv*1.5+vec3(1.,.30,.06)*(.10+.35*max(0.,.25-N.y))*exp(-h*1.1)*k*(.3+.7*cav)*.07;}`;
const STARS = `
  float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  vec3 cosmos(vec3 d,vec3 n,float t){          // universo dentro la pelle: fisso nel mondo, piegato dal rilievo
    vec3 v=normalize(d+n*.10);vec2 q=vec2(atan(v.x,-v.z),v.y*1.5);
    float a=texture2D(uNoise,q*.42+.13).r,b=texture2D(uNoise,q*1.05+vec2(t*.004,.4)).g;
    vec3 c=mix(vec3(.010,.010,.035),vec3(.050,.032,.095),smoothstep(.35,.75,a))*smoothstep(.25,.85,b)+vec3(.26,.16,.13)*pow(max(0.,a*b-.32),1.5)*1.3;
    for(int i=0;i<2;i++){float k=i==0?17.:34.;vec2 g=q*k,id=floor(g),f=fract(g)-.5;float r=h1(id+float(i)*7.),s=h1(id*1.7+3.);vec2 o=(vec2(h1(id+5.),h1(id+9.))-.5)*.6;
      float l=length(f-o);c+=(r>.80?1.:0.)*mix(vec3(.65,.75,1.),vec3(1.,.8,.6),s)*(smoothstep(.13,.0,l)*1.6+.25*smoothstep(.36,.0,l)*step(.93,r))*(.65+.35*sin(t*(1.+3.*s)+s*40.));}
    return c;}`;

export function createCosmicEntity({ parent, base = 'assets/', quality = 'high', reduced = false, suck = false } = {}) {   // suck: con E.devour il mondo si strappa e finisce nel petto
  const low = quality === 'low', group = new THREE.Group(); group.name = 'entita-cosmica'; group.visible = false; parent.add(group);
  const body = new THREE.Group(); group.add(body);   // galleggia rispetto al gruppo
  const noise = noiseTexture(), U = { uTime: { value: 0 }, uShow: { value: 1 }, uPower: { value: 0 }, uNoise: { value: noise }, uDark: { value: 1 }, uTorch: { value: 0 }, uWhole: { value: 0 }, uEyes: { value: 0 }, uPix: { value: 900 }, uLava: { value: new THREE.Vector2(-1e3, 0) }, uEat: { value: 0 }, uFlash: { value: 0 }, uDevT: { value: 0 } };   // uEat/uFlash/uDevT: seconda versione di 'divora la luce' (E.devour), a zero non cambia niente
  let dev = -1, eyesBase = 0;   // uWhole 1 = piedi interi; uLava = quota della lava da cui esce, calore rimasto addosso
  const status = { ready: false, error: null, triangles: 0 }, E = { group, status };
  const loader = new THREE.TextureLoader(), tex = (n, srgb) => loader.loadAsync(base + DIR + n).then((t) => { t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = low ? 1 : 4; return t; });
  let bones = null, B = null, mesh = null, tent = null, material = null, eyes = null;
  const box = (g) => { g.boundingSphere = new THREE.Sphere(new V3(), 1e3); return g; };
  const add = (g, m, order, to = body) => { const o = new THREE.Mesh(box(g), m); o.frustumCulled = false; o.renderOrder = order; to.add(o); return o; };

  // ---------------------------------------------------------------- corpo
  const buildBody = (J, buf, color, relief) => {
    const n = J.n, P = new Float32Array(n * 3), q = new Int16Array(buf, 0, n * 3); for (let i = 0; i < n * 3; i++) P[i] = q[i] / 32767 * J.scala;
    // i piedi del modello sono corti e tondi: qui si allungano, si assottigliano e finiscono in tre artigli
    for (let i = 0; i < n; i++) { const y = P[i * 3 + 1]; if (y > .2) continue; const sg = P[i * 3] < 0 ? -1 : 1, x = P[i * 3] * sg, z = P[i * 3 + 2], d = 1 - smoothstep(y, .11, .2), f = clamp((z + .06) / .13, 0, 1) * d, u = clamp((x - .305) / .092, -1, 1), claw = .5 + .5 * Math.cos(u * Math.PI * 3);
      P[i * 3] = sg * lerp(x, lerp(.272, .258, f) + (x - .30) * lerp(.80, .62, f), d); P[i * 3 + 1] = lerp(y, .05 + (y - .05) * (1 - .62 * f), d); P[i * 3 + 2] = z + f * f * (.085 + .135 * claw * (1 - .25 * Math.abs(u))); }
    const g = new THREE.BufferGeometry(); let o = n * 6; const cut = (T, k, len = n * k) => { const a = new T(buf.slice(o, o + len * T.BYTES_PER_ELEMENT)); o += len * T.BYTES_PER_ELEMENT; return a; };
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(cut(Int8Array, 3), 3, true));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(cut(Uint8Array, 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(cut(Uint8Array, 4), 4, true)); g.setIndex(new THREE.BufferAttribute(cut(Uint16Array, 1, J.tri * 3), 1)); box(g);
    bones = J.ossa.map(([name, , x, y, z]) => { const b = new THREE.Bone(); b.name = name; b.userData.at = new V3(x, y, z); return b; });
    J.ossa.forEach(([, p], i) => { const b = bones[i]; b.position.copy(b.userData.at); if (p >= 0) { b.position.sub(bones[p].userData.at); bones[p].add(b); } });
    B = Object.fromEntries(bones.map((b) => [b.name, b])); for (const b of bones) b.userData.pos = b.position.clone();
    const S = `${(1 / J.px).toFixed(4)}`, hole = J.foro;
    material = new THREE.ShaderMaterial({ uniforms: { ...U, uCol: { value: color }, uRel: { value: relief } },
      vertexShader: `#include <common>
        #include <skinning_pars_vertex>
        varying vec3 vB,vN0,vW,vX,vY,vZ;
        void main(){vB=position;vN0=normal;
          mat4 sk=skinWeight.x*getBoneMatrix(skinIndex.x)+skinWeight.y*getBoneMatrix(skinIndex.y)+skinWeight.z*getBoneMatrix(skinIndex.z)+skinWeight.w*getBoneMatrix(skinIndex.w);
          mat4 m=modelMatrix*bindMatrixInverse*sk*bindMatrix;vec4 w=m*vec4(position,1.);vW=w.xyz;vX=m[0].xyz;vY=m[1].xyz;vZ=m[2].xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `precision highp float;uniform sampler2D uCol,uRel,uNoise;uniform float uEat,uFlash,uTime,uShow,uPower,uDark,uTorch,uWhole;varying vec3 vB,vN0,vW,vX,vY,vZ;${STARS}${HEAT}
        void main(){
          vec3 n0=normalize(vN0);float X=${J.cx.toFixed(1)}+vB.x*${S},Y=${J.base.toFixed(1)}-vB.y*${S},xs=195.-vB.z*${S};
          vec2 c0=vec2(0.,${hole[1].toFixed(4)});float rc=length(vB.xy-c0),nz=texture2D(uNoise,vB.xy*1.7+vB.z).r;
          float form=uShow*2.9-rc*1.05-nz*.75,foot=max(uWhole,vB.y-.13-nz*.26);if(form<0.||foot<0.)discard;                      // si forma dal petto verso l'esterno
          vec2 uf=vec2(X-2.,Y-56.)/2048.,ub=uf+vec2(.5,0.),us=Y<312.?vec2(xs-60.,1380.+Y)/2048.:Y<700.?vec2(100.+xs,1140.+Y)/2048.:vec2(Y-860.,2029.-xs)/2048.;
          float f=smoothstep(-.22,.22,n0.z),ok=max(max(1.-smoothstep(270.,304.,Y),step(330.,Y)*(1.-smoothstep(430.,470.,Y))*smoothstep(.27,.31,abs(vB.x))),smoothstep(875.,930.,Y)),s=smoothstep(.5,.82,abs(n0.x))*ok;
          vec3 A=mix(mix(texture2D(uCol,ub).rgb,texture2D(uCol,uf).rgb,f),texture2D(uCol,us).rgb,s);
          vec3 rf=texture2D(uRel,uf).rgb,rb=texture2D(uRel,ub).rgb,rs=texture2D(uRel,us).rgb;rf.rg=(rf.rg*255.-128.)/60.;rb.rg=(rb.rg*255.-128.)/60.;rs.rg=(rs.rg*255.-128.)/60.;
          vec3 bump=mix(mix(vec3(-rb.r,rb.g,0.),vec3(-rf.r,rf.g,0.),f),vec3(0.,rs.g,rs.r),s);float cav=mix(mix(rb.b,rf.b,f),rs.b,s);
          vec3 nb=normalize(n0+bump*1.05);vec3 N=normalize(vX*nb.x+vY*nb.y+vZ*nb.z);
          vec3 I=normalize(vW-cameraPosition),V=-I;if(dot(N,V)<0.)N=normalize(N-dot(N,V)*1.02*V);float nv=max(0.,dot(N,V));
          float lum=dot(A,vec3(.3,.6,.1)),red=smoothstep(.006,.05,A.r-max(A.g,A.b)*1.12),glow=smoothstep(.45,.8,min(A.r,min(A.g,A.b)))*step(vB.y,2.6)*step(1.98,vB.y)*step(0.,n0.z);
          vec3 alb=mix(vec3(lum),A,.18+.82*red)*(.55+min(1.6,lum*11.))*vec3(.95,.97,1.);
          // luci: cielo freddo dall'alto dietro, viola di lato, lava calda dal basso, il petto
          vec3 lk=normalize(vec3(-.35,.75,-.35)),lv=normalize(vec3(.8,.25,.1)),col=vec3(0.);float ao=.35+.65*cav;
          col+=alb*(vec3(.17,.17,.21)*(.5+.5*N.y)+vec3(.12,.035,.012)*(.5-.5*N.y))*ao*1.3;
          col+=alb*(vec3(1.0,1.02,1.22)*max(0.,dot(N,lk))*.95+vec3(.62,.50,.80)*max(0.,dot(N,lv))*.55)*ao;
          vec3 H=normalize(lk+V),H2=normalize(lv+V);float gl=mix(26.,70.,cav);
          col+=(vec3(.66,.70,.86)*pow(max(0.,dot(N,H)),gl)*.42+vec3(.55,.46,.72)*pow(max(0.,dot(N,H2)),gl)*.20)*cav*(.12+lum*4.);
          float fr=pow(1.-nv,3.2);col+=vec3(.15,.14,.22)*fr*(.25+.75*smoothstep(-.4,.8,N.y))*ao;
          // torcia di chi guarda
          col+=(alb*1.5+vec3(.4)*pow(nv,40.)*cav*lum*4.)*nv*uTorch*ao;
          // stelle dentro le placche lisce
          float plate=(1.-red)*smoothstep(.16,.02,lum)*smoothstep(.42,.66,cav)*smoothstep(.15,.6,nv);
          vec3 Ns=normalize(vX*n0.x+vY*n0.y+vZ*n0.z);float flat_=smoothstep(.35,.08,length(bump.xy)+abs(bump.z));col+=cosmos(I,Ns,uTime)*plate*flat_*(.95+.6*uPower);
          // sangue che pulsa dal petto
          float pulse=.55+.45*sin(rc*11.-uTime*(2.4+uPower*4.)),near=exp(-rc*2.1);
          col+=vec3(.85,.045,.03)*red*(.05+.62*near+.20*pulse*(.35+near)+uPower*(.25+near*1.1))*(.35+.9*(1.-cav));
          // fulmini rossi sulla pelle del torace
          {vec2 q=vB.xy-c0;float a=atan(q.y,q.x)/6.28318*11.,k=floor(a+.5),st=floor(uTime*8.+k*.37);float dv=(texture2D(uNoise,vec2(rc*.9+k*.31,k*.173+st*.137)).r-.5)*rc*.95,ln=abs((a-k)/11.*6.28318*rc-dv);
           float len=(.20+.30*h1(vec2(k,3.)))*(1.+uPower*1.1),fl=step(.28-uPower*.25,h1(vec2(k,st)));float w=.0035+.002*uPower;
           float b=(w*w/(ln*ln+w*w)+.10*exp(-ln*34.))*smoothstep(len,len*.35,rc)*smoothstep(${(hole[3] * .9).toFixed(3)},${(hole[3] * 1.5).toFixed(3)},rc)*fl*smoothstep(.0,.35,abs(n0.z)+.1);
           col+=mix(vec3(.9,.035,.03),vec3(1.,.62,.55),b*b)*b*(.75+uPower*1.2);}
          {float g=exp(-max(0.,rc-0.062)*26.);col+=(vec3(.95,.16,.11)*g*.42+vec3(.8,.06,.05)*exp(-rc*9.)*.16)*(1.+uPower*2.2)*(.2+.8*cav);}
          col+=vec3(.75,.88,1.)*glow*(2.4+uPower*2.);
          col*=uDark*(1.-uEat*.93)*(.10+.90*smoothstep(.0,.55,foot));col+=vec3(1.,.75,.68)*uFlash*uFlash*exp(-rc*4.5)*.32;col+=heat(vW,N,cav,texture2D(uNoise,vB.xy*3.1+vB.z*2.).r);float ed=smoothstep(.16,.0,form);col+=mix(vec3(.30,.20,.75),vec3(1.,.25,.15),nz)*ed*ed*.9;
          gl_FragColor=vec4(col,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    mesh = new THREE.SkinnedMesh(g, material); mesh.frustumCulled = false; mesh.name = 'entita-corpo'; mesh.add(bones[0]); body.add(mesh); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones));
    status.triangles += J.tri;
    // ------------------------------------------------------------ buco nero nel petto: sfera nera, anello e alone rivolti a chi guarda
    const heart = E.heart = new THREE.Group(); heart.position.set(hole[0], hole[1], hole[2]).sub(B.petto.userData.at); B.petto.add(heart); const R = hole[3];
    add(new THREE.SphereGeometry(R * .97, 24, 16), new THREE.MeshBasicMaterial({ color: 0, fog: false, toneMapped: false }), 1, heart);
    const ring = E.ring = add(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...U, uR: { value: R } },
      vertexShader: `uniform float uR,uPower;varying vec2 q;varying float vF;void main(){q=position.xy*(14.+uPower*10.);vec4 c=modelMatrix*vec4(0.,0.,0.,1.);float s=length(modelMatrix[0].xyz);vec3 v=normalize(cameraPosition-c.xyz);vF=abs(dot(v,normalize(modelMatrix[2].xyz)));
        vec3 ax=normalize(modelMatrix[2].xyz);vec3 at=c.xyz+ax*sign(dot(v,ax))*s*.135*smoothstep(0.,.5,vF);vec4 p=viewMatrix*vec4(at+v*s*.075,1.);p.xy+=q*uR*s;gl_Position=projectionMatrix*p;}`,
      fragmentShader: `uniform float uTime,uPower,uShow,uDark,uEat,uFlash;uniform sampler2D uNoise;varying vec2 q;varying float vF;
        void main(){float r=length(q),a=atan(q.y,q.x);float n=textureLod(uNoise,vec2(a/6.28318*3.+r*.06,r*.10-uTime*.05),0.).r,m=textureLod(uNoise,vec2(a/6.28318*4.-uTime*.03-log(r+.2)*.35,uTime*.02),0.).g;
          float open=smoothstep(.25,.6,vF)*smoothstep(0.,.25,uShow),edge=1.+.03*sin(a*3.+uTime);
          float core=1.-smoothstep(edge*.93,edge*.99,r),hot=exp(-pow((r-edge*1.04)/.055,2.)),warm=exp(-max(0.,r-1.)*2.1)*step(edge*.98,r),far=exp(-max(0.,r-1.)*(.75-.3*uPower))*step(edge*.98,r);
          float keep=1.-uEat*.92;vec3 c=vec3(1.,.95,.91)*hot*1.7*(1.-.65*smoothstep(.9,1.,uEat))+keep*(vec3(1.,.30,.21)*warm*warm*(.30+.8*n)*(.7+uPower)+vec3(.75,.06,.05)*far*(.05+.40*n*m)*(.5+1.0*uPower));
          float ray=pow(max(0.,m*1.35-.38),2.)*exp(-max(0.,r-1.)*.42)*step(1.,r);c+=vec3(1.,.36,.31)*ray*(.12+uPower*.95)*keep;
          float lim=smoothstep(7.+uPower*5.,3.,r);vec3 shock=vec3(1.,.82,.76)*uFlash*uFlash*exp(-abs(r-1.-(1.-uFlash)*7.)*2.2)*1.2*step(1.,r)*smoothstep(8.,3.5,r);
          gl_FragColor=vec4((c*lim+shock)*open*min(1.,uDark*1.5),core*open);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }), 6, heart); ring.name = 'entita-buco-nero';
  };

  // ---------------------------------------------------------------- aura: fumo scuro e filamenti viola dietro al corpo
  const aura = E.aura = add(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: U,
    vertexShader: `varying vec2 q;void main(){q=position.xy*2.;vec4 c=modelMatrix*vec4(0.,1.45,0.,1.);float s=length(modelMatrix[0].xyz);vec3 v=normalize(cameraPosition-c.xyz);vec4 p=viewMatrix*vec4(c.xyz-v*s*.75,1.);p.xy+=vec2(q.x*1.75,q.y*2.05)*s;gl_Position=projectionMatrix*p;}`,
    fragmentShader: `uniform float uTime,uShow,uPower,uDark,uEat;uniform sampler2D uNoise;varying vec2 q;
      void main(){float r=length(q),a=atan(q.y,q.x)/6.28318;if(r>1.)discard;float t=uTime*(.035+.0*uPower);
        vec2 w=vec2(texture2D(uNoise,q*.35+vec2(0.,-t)).r,texture2D(uNoise,q*.35+vec2(.4,t*.7)).g)-.5;
        float n=texture2D(uNoise,q*.55+w*.7+vec2(0.,-t*1.5)).r,m=textureLod(uNoise,vec2(a*3.+w.x*.5,r*.55-t*1.6+w.y*.4),0.).g;
        float body=smoothstep(1.,.15,r+(n-.5)*.75),fil=pow(max(0.,1.-abs(m-.52)*7.5),2.)*smoothstep(1.,.3,r+(n-.5)*.5);
        vec3 c=vec3(.050,.042,.085)*body*body*(.25+n*1.2)+mix(vec3(.20,.17,.36),vec3(.75,.05,.035),smoothstep(.42,.70,n))*fil*(.10+.34*uPower)*smoothstep(.12,.45,r);
        float k=smoothstep(0.,.8,uShow);gl_FragColor=vec4(c*k*.75*(1.-uEat),body*(.62+.2*n)*k);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }), -2);
  aura.name = 'entita-aura';

  // ---------------------------------------------------------------- cerchi incisi sopra e dietro la testa
  const rings = E.rings = new THREE.Group(); const rTex = ringTexture(), rGeo = new THREE.PlaneGeometry(1, 1);
  const rMat = (k) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, uniforms: { ...U, uMap: { value: rTex }, uK: { value: k } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D uMap,uNoise;uniform float uTime,uShow,uPower,uK,uEat;varying vec2 vUv;void main(){vec2 q=vUv*2.-1.;float a=atan(q.y,q.x)/6.28318+.5,r=length(q),t=texture2D(uMap,vUv).a;
      float br=.10+1.3*pow(textureLod(uNoise,vec2(a*3.+uTime*.05,.3),0.).r,1.6),dr=step(a,smoothstep(.55,1.,uShow)*1.02);
      float haze=exp(-pow((r-.88)/.05,2.))*.10+exp(-pow((r-.58)/.05,2.))*.07;gl_FragColor=vec4((vec3(.95,.90,.80)*t+vec3(.45,.42,.60)*haze)*br*dr*uK*(.8+uPower*1.2)*(1.-uEat),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const ringMeshes = [[1.0, .27, .62, .07], [1.0, .02, .40, -.05]].map(([s, y, k, w]) => { const h = new THREE.Group(), m = add(rGeo, rMat(k), 4, h); h.rotation.x = -Math.PI / 2 + .16; h.position.set(0, y, -.06); m.scale.setScalar(s); m.userData.w = w; rings.add(h); return m; });

  // ---------------------------------------------------------------- schegge sospese (corona e spalle)
  const SH = low ? 14 : 22, shG = new THREE.IcosahedronGeometry(1, 0).toNonIndexed(); { const p = shG.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .75 + .4 * Math.abs(Math.sin(x * 5 + y * 3 + z * 7)); p.setXYZ(i, x * k * .42, y * k * 1.25 + x * .2, z * k * .3); } shG.computeVertexNormals(); }
  const shards = new THREE.InstancedMesh(box(shG), new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 vN,vW;void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vW=w.xyz;vN=mat3(modelMatrix)*mat3(instanceMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `uniform float uTime,uPower,uDark,uEat;uniform sampler2D uNoise;varying vec3 vN,vW;${STARS} void main(){vec3 N=normalize(vN),I=normalize(vW-cameraPosition);float f=pow(1.-abs(dot(N,I)),2.);
      vec3 c=vec3(.012,.012,.016)+vec3(.13,.135,.17)*max(0.,dot(N,normalize(vec3(-.4,.8,-.1))))+vec3(.12,.11,.17)*f*.5+cosmos(I,N,uTime)*.45+vec3(.6,.06,.04)*uPower*f;gl_FragColor=vec4(c*uDark*.8*(1.-uEat*.92),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }), SH); shards.frustumCulled = false; shards.name = 'entita-schegge'; body.add(shards);
  let sd = 99; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const shD = Array.from({ length: SH }, (_, i) => { const crown = i < SH * .6; return { a: (i * 2.399) % 6.283, r: crown ? .20 + rnd() * .16 : .42 + rnd() * .3, y: crown ? 2.22 + rnd() * .42 : 1.55 + rnd() * .55, s: crown ? .020 + rnd() * .026 : .014 + rnd() * .022, w: (.05 + rnd() * .1) * (i % 2 ? 1 : -1), p: rnd() * 6.28, tilt: rnd() * 6.28 }; });

  // ---------------------------------------------------------------- polvere e stelle risucchiate nel petto
  const DN = low ? 140 : 300, dG = new THREE.BufferGeometry(); { const a = new Float32Array(DN * 3), b = new Float32Array(DN * 3); for (let i = 0; i < DN; i++) { a.set([rnd(), rnd(), rnd()], i * 3); b[i * 3] = i; } dG.setAttribute('position', new THREE.BufferAttribute(b, 3)); dG.setAttribute('aR', new THREE.BufferAttribute(a, 3)); }
  const dust = new THREE.Points(box(dG), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, uHeart: { value: new V3() }, uPix: { value: 600 }, uPull: { value: 0 } },
    vertexShader: `attribute vec3 aR;uniform float uTime,uPower,uPix,uPull,uShow;uniform vec3 uHeart;varying float vA,vH;
      void main(){float f=fract(aR.x+uTime*(.035+.05*aR.y)+uPull*(.35+.3*aR.y)),k=1.-f;float R=(.25+1.9*aR.z)*(1.+uPower*1.6)*pow(k,.62),a=aR.y*6.283+pow(f,2.)*(5.+uPower*5.)+uTime*.15,e=(aR.x*2.399*17.);
        vec3 o=vec3(cos(a),sin(a)*.92,sin(e)*.5)*R;o.z+=.12*f;vec4 w=vec4(uHeart+mat3(modelMatrix)*o,1.);vec4 p=viewMatrix*w;gl_Position=projectionMatrix*p;
        float s=length(modelMatrix[0].xyz);gl_PointSize=clamp((.012+.012*aR.y)*s*uPix/-p.z*(1.+uPower*.6),1.2,9.);vA=smoothstep(0.,.15,f)*smoothstep(1.,.93,f)*(.25+.5*uPower+.35*f)*smoothstep(.3,.9,uShow);vH=f;}`,
    fragmentShader: `uniform float uDark,uEat;varying float vA,vH;void main(){float r=length(gl_PointCoord-.5)*2.,g=max(0.,1.-r);gl_FragColor=vec4(mix(vec3(.65,.62,1.),vec3(1.,.42,.25),smoothstep(.55,1.,vH))*g*g*vA*1.6*uDark*(1.-uEat*.75),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); dust.frustumCulled = false; dust.renderOrder = 7; dust.name = 'entita-polvere'; body.add(dust);

  const heartOf = dust.material.uniforms.uHeart.value;

  // ---------------------------------------------------------------- 'divora la luce' 2: sassi e lava si strappano da terra e finiscono nel petto, scie di luce nel buco, poi buio pieno
  let fade = null, world = null, rocks = null, ribbons = null, plan = null, from = null;
  if (suck) {
    fade = add(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uEat: U.uEat },
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform float uEat;void main(){gl_FragColor=vec4(0.,0.,0.,smoothstep(.6,.99,uEat)*.99);}' }), -10);
    fade.name = 'entita-buio'; world = new THREE.Group(); world.name = 'entita-strappo'; parent.add(world);
    const RN = low ? 55 : 120, rG = new THREE.IcosahedronGeometry(1, 1).toNonIndexed(); { const p = rG.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .7 + .45 * Math.abs(Math.sin(x * 7.1 + y * 3.7) * Math.cos(z * 5.3 - x * 2.9)); p.setXYZ(i, x * k, y * k * .72, z * k * .9); } rG.computeVertexNormals(); }
    rocks = new THREE.InstancedMesh(box(rG), new THREE.ShaderMaterial({ transparent: true, uniforms: { ...U, uHeart: { value: heartOf } },
      vertexShader: 'varying vec3 vN,vW,vL;void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vW=w.xyz;vL=position;vN=mat3(modelMatrix)*mat3(instanceMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `uniform float uEat,uTime;uniform sampler2D uNoise;uniform vec3 uHeart;varying vec3 vN,vW,vL;
        void main(){vec3 N=normalize(vN);float n=texture2D(uNoise,vL.xy*.9+vL.z*.6).r,m=texture2D(uNoise,vL.zy*1.6+.3).g,near=smoothstep(3.5,0.,distance(vW,uHeart));
          vec3 c=vec3(.012,.010,.013)*(.4+n*1.4)+vec3(.075,.075,.11)*max(0.,dot(N,normalize(vec3(-.3,.8,.4))))*(.4+n)+vec3(.14,.035,.008)*max(0.,-N.y)*.6;
          c+=vec3(.8,.20,.02)*pow(max(0.,1.-abs(m-.5)*22.),3.)*(.25+near)+vec3(.45,.03,.02)*near*near;
          gl_FragColor=vec4(c*(1.-smoothstep(.9,1.,uEat)),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }), RN);
    rocks.frustumCulled = false; rocks.renderOrder = 104; rocks.name = 'entita-sassi'; world.add(rocks);
    const LN = low ? 8 : 16, LS = 24, lG = new THREE.InstancedBufferGeometry(); { const p = [], idx = []; for (let i = 0; i <= LS; i++) p.push(i / LS, -1, 0, i / LS, 1, 0); for (let i = 0; i < LS; i++) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } lG.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); lG.setIndex(idx); for (const n of ['aA', 'aC', 'aS']) lG.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(LN * 3), 3)); lG.instanceCount = LN; }
    ribbons = new THREE.Mesh(box(lG), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, uniforms: { ...U, uHeart: { value: heartOf } },
      vertexShader: `attribute vec3 aA,aC,aS;uniform float uDevT;uniform vec3 uHeart;varying float vS,vY,vA,vK;
        vec3 at(float s){vec3 p=mix(mix(aA,aC,s),mix(aC,uHeart,s),s);p.x+=sin(s*9.-uDevT*7.+aS.z*6.)*.22*s*(1.-s)*3.;p.y+=cos(s*7.-uDevT*5.+aS.z*9.)*.18*s*(1.-s)*3.;return p;}
        void main(){float s=position.x,h=clamp((uDevT-aS.x)/.9,0.,1.),t=clamp((uDevT-aS.x-1.05)/.85,0.,1.),u=mix(t*t,h*h*(3.-2.*h),s);
          vec3 p=at(u),T=at(min(1.,u+.02))-at(max(0.,u-.02)),side=normalize(cross(T,cameraPosition-p)+1e-5);
          p+=side*position.y*aS.y*(1.-u*.85)*(.35+.65*sin(s*3.14159))*(.55+.7*abs(sin(s*23.-uDevT*11.+aS.z*40.)));vS=u;vY=position.y;vA=step(.001,h-t);vK=aS.z;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `uniform float uDevT,uEat;uniform sampler2D uNoise;varying float vS,vY,vA,vK;
        void main(){float n=texture2D(uNoise,vec2(vS*3.-uDevT*1.7+vK,vY*.3+vK*3.)).r,core=1.-vY*vY;
          float blob=smoothstep(.42,.72,n);vec3 c=mix(vec3(.80,.19,.015),vec3(.45,.015,.02),smoothstep(.2,.9,vS))*core*(.12+1.1*blob)+vec3(.9,.45,.12)*pow(core,4.)*smoothstep(.68,.9,n);
          gl_FragColor=vec4(c*vA*(1.-smoothstep(.9,1.,uEat)),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    ribbons.frustumCulled = false; ribbons.renderOrder = 105; ribbons.name = 'entita-lava'; world.add(ribbons); world.visible = fade.visible = false;
    // da dove si strappa: fra i piedi di chi guarda (anche appena dietro) e lei, e dalla colata sotto di lei
    plan = (eye, floor, lava) => {
      let sd = 4711; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647), dx = heartOf.x - eye.x, dz = heartOf.z - eye.z, D = Math.hypot(dx, dz) || 1, fx = dx / D, fz = dz / D;
      const ground = (along, lat, y) => [eye.x + fx * along - fz * lat, y, eye.z + fz * along + fx * lat];
      from = Array.from({ length: RN }, (_, i) => {
        const side = r() < .5 ? -1 : 1, spin = [(r() - .5) * 9, (r() - .5) * 9, (r() - .5) * 9], a = r() * 6.28;
        if (i % 6 === 0) return { p: ground(-2 + r() * 2.5, side * (.55 + r() * .9), floor + .2), t0: .25 + r() * 1.5, d: 1.3 + r() * .4, size: .07 + r() * .13, up: .9 + r() * .9, a, w: r() * .5, spin };   // ti passano accanto
        if (i % 3 === 0) return { p: [lava.x + (r() - .5) * 7, lava.y + .1, lava.z + (r() - .5) * 7], t0: .1 + r() * 2, d: 1.05 + r() * .5, size: .12 + r() * r() * .5, up: .5 + r() * 2.5, a, w: .4 + r() * 1.4, spin };
        const along = 1.5 + Math.pow(r(), 1.3) * D * .65;
        return { p: ground(along, side * (.3 + r() * (.8 + along * .22)), floor + .05), t0: .1 + r() * 2, d: 1.05 + r() * .55, size: r() < .1 ? .25 + r() * .2 : .05 + r() * r() * .17, up: .4 + r() * 2, a, w: .3 + r(), spin };
      });
      const g = ribbons.geometry, A = g.attributes.aA, C = g.attributes.aC, S = g.attributes.aS;
      for (let i = 0; i < A.count; i++) {
        const far = i % 4 !== 3, lat = (i % 8 < 4 ? -1 : 1) * (.8 + r() * 2.2), a = far ? [lava.x + (r() - .5) * 8, lava.y, lava.z + (r() - .5) * 8] : ground(4 + r() * D * .4, lat, floor);
        A.setXYZ(i, ...a); C.setXYZ(i, (a[0] + heartOf.x) / 2 - fz * (r() - .5) * 6, a[1] + (heartOf.y - a[1]) * (.2 + r() * .7), (a[2] + heartOf.z) / 2 + fx * (r() - .5) * 6); S.setXYZ(i, .15 + i / A.count * 1.5 + r() * .2, far ? .13 + r() * .2 : .035 + r() * .045, r());
      }
      A.needsUpdate = C.needsUpdate = S.needsUpdate = true;
    };
  }
  const pm = new THREE.Matrix4(), pq = new THREE.Quaternion(), pe = new THREE.Euler(), pv = new V3(), ps = new V3(), lift = new V3();
  const fly = (time) => {   // ogni sasso: trema e si stacca, sale, poi accelera dentro il petto rimpicciolendo
    from.forEach((o, i) => {
      const u = clamp((time - o.t0) / o.d, 0, 1), up = 1 - (1 - Math.min(1, u / .42)) ** 3, w = clamp((u - .3) / .7, 0, 1) ** 2.3, jit = (1 - w) * .04 * Math.sin(time * 47 + i);
      lift.set(o.p[0] + jit, o.p[1] + o.up * up, o.p[2] - jit); pv.lerpVectors(lift, heartOf, w);
      const sw = Math.sin(w * Math.PI) * o.w; pv.x += Math.cos(o.a + w * 4) * sw; pv.y += Math.sin(o.a + w * 4) * sw * .7;
      const k = u <= 0 || u >= 1 ? 0 : o.size * smoothstep(u, 0, .08) * (1 - .93 * smoothstep(w, .55, 1));
      pm.compose(pv, pq.setFromEuler(pe.set(o.spin[0] * u, o.spin[1] * u, o.spin[2] * u)), ps.setScalar(k)); rocks.setMatrixAt(i, pm);
    });
    rocks.instanceMatrix.needsUpdate = true;
  };
  const SN = low ? 30 : 56, SS = 14, sG = new THREE.InstancedBufferGeometry(); { const p = [], idx = [], a = new Float32Array(SN * 3); for (let i = 0; i <= SS; i++) p.push(i / SS, -1, 0, i / SS, 1, 0); for (let i = 0; i < SS; i++) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } for (let i = 0; i < SN * 3; i++) a[i] = rnd(); sG.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); sG.setIndex(idx); sG.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 3)); sG.instanceCount = SN; }
  const streaks = add(sG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, uniforms: { ...U, uHeart: dust.material.uniforms.uHeart },
    vertexShader: `attribute vec3 aR;uniform float uDevT,uEat,uFlash;uniform vec3 uHeart;varying float vA,vH,vY;
      vec2 at(float p){float R=(.09+2.9*(.45+.55*aR.z))*pow(1.-p,1.5)+.07,a=aR.y*6.2832+p*p*(1.4+3.4*fract(aR.x*7.3));return vec2(cos(a),sin(a))*R;}
      void main(){float f=fract(aR.x+uDevT*(.32+.3*aR.z)),p=clamp(f*1.3-position.x*(.07+.3*aR.x*aR.x),0.,1.),s=length(modelMatrix[0].xyz);
        vec2 o=at(p),d=normalize(at(min(1.,p+.01))-at(max(0.,p-.01)));o+=vec2(-d.y,d.x)*position.y*(.003+.007*aR.z*aR.z)*(1.-position.x);
        vec4 c=viewMatrix*vec4(uHeart,1.);c.xy+=o*s*clamp(-c.z/8.,1.,3.5);c.z+=.3*s;gl_Position=projectionMatrix*c;
        vA=smoothstep(0.,.12,f)*smoothstep(1.,.82,f)*(1.-position.x)*min(1.,uEat*2.)*(1.-smoothstep(.93,1.,uEat))*(1.-step(.001,uFlash));vH=p;vY=position.y;}`,
    fragmentShader: `varying float vA,vH,vY;void main(){gl_FragColor=vec4(mix(vec3(.72,.78,1.),vec3(1.,.36,.24),smoothstep(.45,.95,vH))*vA*(1.-vY*vY)*.85,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }), 8); streaks.name = 'entita-scie'; streaks.visible = false;

  // ---------------------------------------------------------------- tentacoli: catene che inseguono il corpo (movimento vero, non un ciclo)
  const TN = low ? 10 : 14, SIDES = 6, RINGS = low ? 26 : 38;
  // [osso, punto (m), direzione, arco verso l'alto, lunghezza, larghezza]
  const ROOTS = []; for (const s of [-1, 1]) { const b = s < 0 ? 'D' : 'S'; ROOTS.push(['clav' + b, [s * .17, 1.93, -.13], [s * .55, .75, -.35], 1.0, 2.0, .085], ['petto', [s * .15, 1.78, -.16], [s * .95, .15, -.35], .7, 1.9, .07], ['clav' + b, [s * .24, 1.90, -.10], [s * .9, .5, -.2], -.5, 1.75, .06], ['petto', [s * .13, 1.60, -.15], [s * .8, -.45, -.4], -.5, 1.8, .06], ['ventre', [s * .11, 1.42, -.12], [s * .55, -.8, -.4], .3, 1.9, .055], ['bacino', [s * .13, 1.25, -.10], [s * .35, -1, -.35], .5, 1.7, .05], ['petto', [s * .06, 1.88, -.17], [s * .25, .95, -.5], .9, 1.6, .06]); }
  ROOTS.sort((a, b) => ROOTS.indexOf(a) % 7 - ROOTS.indexOf(b) % 7);
  const tData = new Float32Array(NODES * TN * 4), tTex = new THREE.DataTexture(tData, NODES, TN, THREE.RGBAFormat, THREE.FloatType); tTex.needsUpdate = true;
  const chains = ROOTS.slice(0, TN).map(([bone, p, d, up, len, w], i) => ({ bone, at: new V3(...p), d: new V3(...d).normalize(), up, len, w, ph: i * 1.93, sp: .55 + (i * .37) % .4, n: Array.from({ length: NODES }, () => new V3()), first: true }));
  { const g = new THREE.InstancedBufferGeometry(), pos = [], idx = []; for (let i = 0; i <= RINGS; i++) for (let k = 0; k < SIDES; k++) pos.push(i / RINGS, k / SIDES * 6.28318, 0);
    for (let i = 0; i < RINGS; i++) for (let k = 0; k < SIDES; k++) { const a = i * SIDES + k, b = i * SIDES + (k + 1) % SIDES, c = a + SIDES, d = b + SIDES; idx.push(a, c, b, b, c, d); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(chains.flatMap((c, i) => [i, c.w, c.ph])), 3)); g.instanceCount = TN;
    tent = add(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, uP: { value: tTex }, uS: { value: 1 } },
      vertexShader: `attribute vec3 aI;uniform highp sampler2D uP;uniform float uTime,uShow,uS;varying vec3 vW,vN;varying float vS,vK;
        vec3 nd(int i){return texelFetch(uP,ivec2(clamp(i,0,${NODES - 1}),int(aI.x)),0).xyz;}
        vec3 cr(float s){float f=s*${(NODES - 1).toFixed(1)};int i=int(floor(f));float t=f-float(i);vec3 a=nd(i-1),b=nd(i),c=nd(i+1),d=nd(i+2);return .5*((2.*b)+(c-a)*t+(2.*a-5.*b+4.*c-d)*t*t+(3.*b-a-3.*c+d)*t*t*t);}
        void main(){float s=position.x*smoothstep(.25,1.,uShow),e=.012;vec3 p=cr(min(s,1.)),T=normalize(cr(min(1.,s+e))-cr(max(0.,s-e))+1e-5);
          float tw=aI.z+s*2.6+sin(uTime*.4+aI.z)*.5;vec3 r=normalize(cross(T,vec3(.25,.35,1.))),u=cross(r,T);vec3 A=r*cos(tw)+u*sin(tw),C=cross(T,A);
          float w=aI.y*uS*pow(max(0.,1.-position.x),.75)*(.75+.35*sin(position.x*9.+aI.z*2.))*(1.-.35*smoothstep(.12,0.,position.x));
          vec3 o=A*cos(position.y)*w+C*sin(position.y)*w*.42;vN=normalize(A*cos(position.y)*.30+C*sin(position.y));vW=p+o;vS=position.x;vK=cos(position.y);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
      fragmentShader: `uniform float uTime,uPower,uDark,uShow,uEat;uniform sampler2D uNoise;varying vec3 vW,vN;varying float vS,vK;${STARS}${HEAT}
        void main(){vec3 I=normalize(vW-cameraPosition),N=normalize(vN);if(dot(N,I)>0.)N=-N;float f=pow(1.-abs(dot(N,I)),2.2),e=smoothstep(.72,1.,abs(vK));
          float gr=texture2D(uNoise,vec2(vS*5.,vK*.35+.5)).r;vec3 c=vec3(.006,.006,.009)+vec3(.075,.078,.105)*max(0.,N.y)*gr*gr*1.6+cosmos(I,N,uTime)*.7*(1.-e)*smoothstep(1.,.5,vS)
           +mix(vec3(.10,.095,.16),vec3(.55,.035,.03),smoothstep(.35,.0,vS)*.8)*e*gr*gr*(.7+uPower*1.5)+vec3(.10,.095,.15)*f*.35;
          gl_FragColor=vec4(c*uDark*(1.-uEat*.94)+heat(vW,N,.5,gr)*.6,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }), 0, parent); tent.name = 'entita-tentacoli'; status.triangles += RINGS * SIDES * 2 * TN; }

  // con suck: lo sfondo si disegna, si risucchia (90), poi lei (100+), che resta intera. Le parti opache passano fra le trasparenti, senza cambiare aspetto.
  const above = () => { for (const root of [group, tent]) root.traverse((o) => { if (!o.material || o === fade || o.userData.above) return; o.userData.above = true; o.renderOrder += 100; o.material.transparent = true; o.material.forceSinglePass = true; }); if (fade) fade.renderOrder = 90; };

  E.ready = (async () => {
    try {
      const [J, buf, color, relief] = await Promise.all([fetch(base + DIR + 'entita.json').then((r) => { if (!r.ok) throw new Error('entita.json'); return r.json(); }), fetch(base + DIR + 'entita.bin').then((r) => { if (!r.ok) throw new Error('entita.bin'); return r.arrayBuffer(); }), tex('colore.webp', true), tex('rilievo.webp', false)]);
      buildBody(J, buf, color, relief); {   // occhi: due braci, visibili solo se accese e solo da davanti
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.055, 2.145, .20, .055, 2.145, .20], 3)); eyes = E.eyeGlow = new THREE.Points(box(g), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U,
          vertexShader: 'uniform float uPix;varying float vF;void main(){vec4 w=modelMatrix*vec4(position,1.);vec3 v=normalize(cameraPosition-w.xyz);vF=smoothstep(.15,.6,dot(v,normalize(modelMatrix[2].xyz)));vec4 p=viewMatrix*vec4(w.xyz+v*.06,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(.26*uPix/-p.z,5.,90.);}',
          fragmentShader: `uniform float uEyes,uTime;varying float vF;void main(){vec2 q=gl_PointCoord*2.-1.;float r=length(q),c=exp(-dot(q*vec2(5.2,8.5),q*vec2(5.2,8.5))),h=exp(-r*5.)*smoothstep(1.,.4,r);
            gl_FragColor=vec4((vec3(1.,.62,.32)*c*3.4+vec3(1.,.13,.03)*h*1.15)*uEyes*vF*(.92+.08*sin(uTime*17.)),1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }` })); eyes.name = 'entita-occhi'; eyes.frustumCulled = false; eyes.renderOrder = 9; eyes.position.copy(B.testa.userData.at).negate(); eyes.visible = false; B.testa.add(eyes); }
      B.testa.add(rings); rings.position.set(0, 2.40, -.10).sub(B.testa.userData.at); pose(0); if (suck) above(); status.ready = true;
    } catch (error) { status.error = error; console.warn('Entita\' cosmica non disponibile', error); }
    return status.ready;
  })();

  // ---------------------------------------------------------------- pose: rotazioni (rad) sugli assi del corpo; D = x<0
  const POSES = {
    quiete: { ventre: [.05, 0, 0], petto: [-.05, 0, 0], collo: [.10, 0, 0], clavD: [0, 0, .05], clavS: [0, 0, -.05], spallaD: [.22, .10, .10], spallaS: [.22, -.10, -.10], gomitoD: [-.38, 0, -.05], gomitoS: [-.38, 0, .05], polsoD: [.15, .3, .1], polsoS: [.15, -.3, -.1], ancaD: [-.16, 0, .05], ancaS: [.10, 0, -.05], ginocchioD: [.42, 0, 0], ginocchioS: [.20, 0, 0], cavigliaD: [.80, 0, 0], cavigliaS: [.95, 0, 0], dita: .35 },
    sale: { bacino: [0, 0, 0], ventre: [.04, 0, 0], petto: [.04, 0, 0], collo: [.62, 0, 0], clavD: [0, 0, .06], clavS: [0, 0, -.06], spallaD: [.10, .05, .22], spallaS: [.10, -.05, -.22], gomitoD: [-.22, 0, .02], gomitoS: [-.22, 0, -.02], polsoD: [.10, .5, 0], polsoS: [.10, -.5, 0], ancaD: [.04, 0, .06], ancaS: [.10, 0, -.06], ginocchioD: [.10, 0, 0], ginocchioS: [.22, 0, 0], cavigliaD: [1.12, 0, 0], cavigliaS: [1.02, 0, 0], dita: .15 },
    incombe: { bacino: [.02, 0, 0], ventre: [.04, 0, 0], petto: [.02, 0, 0], collo: [.10, 0, 0], clavD: [0, .05, .10], clavS: [0, -.05, -.10], spallaD: [.16, .22, -.16], spallaS: [.16, -.22, .16], gomitoD: [-.46, 0, .04], gomitoS: [-.46, 0, -.04], polsoD: [.22, .35, 0], polsoS: [.22, -.35, 0], ancaD: [.05, 0, .05], ancaS: [.09, 0, -.05], ginocchioD: [.12, 0, 0], ginocchioS: [.24, 0, 0], cavigliaD: [1.12, 0, 0], cavigliaS: [1.02, 0, 0], dita: .42 },
    apre: { bacino: [-.10, 0, 0], ventre: [-.12, 0, 0], petto: [-.24, 0, 0], collo: [.26, 0, 0], clavD: [0, 0, -.22], clavS: [0, 0, .22], spallaD: [.16, .30, -.74], spallaS: [.16, -.30, .74], gomitoD: [-.42, 0, -.10], gomitoS: [-.42, 0, .10], polsoD: [-.30, .15, -.22], polsoS: [-.30, -.15, .22], ancaD: [.12, 0, -.05], ancaS: [.24, 0, .05], ginocchioD: [.30, 0, 0], ginocchioS: [.55, 0, 0], cavigliaD: [1.0, 0, 0], cavigliaS: [.88, 0, 0], dita: -.12 },
    afferra: { bacino: [.10, -.12, 0], ventre: [.10, -.12, 0], petto: [.10, -.22, 0], collo: [-.06, .2, 0], clavD: [0, .25, -.05], clavS: [0, .1, -.1], spallaD: [-1.12, .25, .42], spallaS: [.45, -.1, -.12], gomitoD: [-.25, 0, 0], gomitoS: [-.75, 0, .1], polsoD: [-.45, .2, 0], polsoS: [.2, -.3, 0], ancaD: [.18, 0, .04], ancaS: [-.28, 0, -.05], ginocchioD: [.35, 0, 0], ginocchioS: [.70, 0, 0], cavigliaD: [.95, 0, 0], cavigliaS: [.85, 0, 0], dita: .05 },
    raccolto: { bacino: [.16, 0, 0], ventre: [.30, 0, 0], petto: [.34, 0, 0], collo: [.38, 0, 0], clavD: [0, .3, .1], clavS: [0, -.3, -.1], spallaD: [-.55, .3, .46], spallaS: [-.55, -.3, -.46], gomitoD: [-1.35, 0, .25], gomitoS: [-1.35, 0, -.25], polsoD: [.3, 0, 0], polsoS: [.3, 0, 0], ancaD: [-.62, 0, 0], ancaS: [-.40, 0, 0], ginocchioD: [1.1, 0, 0], ginocchioS: [.8, 0, 0], cavigliaD: [.8, 0, 0], cavigliaS: [.9, 0, 0], dita: .9 },
  };
  const w = { quiete: 1, apre: 0, afferra: 0, raccolto: 0, sale: 0, incombe: 0 }, goal = { ...w }, look = { x: 0, y: 0 }, eul = new THREE.Euler(), tmp = new V3(), tmp2 = new V3(), inv = new THREE.Matrix4(), FINGERS = ['pollice', 'indice', 'medio', 'anulare', 'mignolo'];
  let twitch = 0, twT = 3, twX = 0, power = 0, powerGoal = 0, showGoal = 1, speed = 1.6, t = 0, pull = 0, tuck = 0, sway = 1, gaze = 1, gazeRate = 1.8;
  function pose(time) {
    const S = (v) => Math.sin(v) * sway /* 0 = statua */; let total = 0; for (const k in w) total += w[k]; total ||= 1;
    for (const b of bones) {
      let x = 0, y = 0, z = 0; for (const k in w) { const p = POSES[k][b.name]; if (p) { x += p[0] * w[k]; y += p[1] * w[k]; z += p[2] * w[k]; } }
      x /= total; y /= total; z /= total; const D = b.name.endsWith('D') ? 1 : 0, s = D ? 1 : -1;
      switch (b.name.replace(/[DS]$/, '')) {   // respiro e galleggiamento: onde lente sfasate lungo il corpo
        case 'bacino': x += .03 * S(time * .55); z += .025 * S(time * .41 + 1); break;
        case 'ventre': x += .03 * S(time * .9 - .5); y += .04 * S(time * .37); break;
        case 'petto': x += -.035 * Math.sin(time * 1.15); y += .03 * S(time * .37 - .6); break;
        case 'clav': z += -s * .035 * S(time * 1.15 - .2); break;
        case 'spalla': x += .05 * S(time * .6 + D * 1.3); z += -s * .06 * S(time * .5 + D * .8); break;
        case 'gomito': x += -.07 * S(time * .6 - .7 + D * 1.3); break;
        case 'polso': x += .09 * S(time * .6 - 1.4 + D * 1.3); z += .05 * S(time * .8 + D); break;
        case 'anca': x += .06 * S(time * .5 + D * 1.7); break;
        case 'ginocchio': x += .08 * S(time * .5 - .8 + D * 1.7); break;
        case 'caviglia': x += .06 * S(time * .5 - 1.6 + D * 1.7); break;
        case 'collo': x += look.x * .4; y += look.y * .4; break;
        case 'testa': x += look.x * .6; y += look.y * .6; z += twX * .22 + .03 * S(time * .43); break;
      }
      b.rotation.set(x, y, z);
    }
    let curl = 0; for (const k in w) curl += POSES[k].dita * w[k]; curl /= total;
    FINGERS.forEach((f, i) => { for (const D of ['D', 'S']) { const s = D === 'D' ? 1 : -1, c = curl + .13 * S(time * .9 - i * .55 + (D === 'D' ? 0 : 1.1)), th = f === 'pollice'; B[f + '1' + D].rotation.set(-c * (th ? .35 : .85), th ? -s * c * .5 : 0, s * (i - 2.5) * .05 * (1 - curl)); B[f + '2' + D].rotation.set(-c * (th ? .5 : 1.1), 0, 0); } });
    const br = 1 + .012 * Math.sin(time * 1.15); B.petto.scale.set(br, 1, 1 + (br - 1) * 1.8); for (const k of ['collo', 'clavD', 'clavS']) B[k].scale.set(1 / br, 1, 1 / (1 + (br - 1) * 1.8));
  }

  function solve(dt) {
    const S = Math.sin, scale = group.scale.x, soft = Math.min(dt, .05); let changed = false;
    chains.forEach((c, ci) => {
      const b = B[c.bone]; tmp.copy(c.at).sub(b.userData.at).applyMatrix4(b.matrixWorld); const seg = c.len * scale / (NODES - 1), P = c.n; P[0].copy(tmp);
      const m = b.matrixWorld.elements, dir = (x, y, z, o) => o.set(m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z).normalize();
      for (let i = 1; i < NODES; i++) {
        const s = i / (NODES - 1), th = c.up * s * 1.5, wave = (S(t * c.sp * 1.6 - s * 5.2 + c.ph) * .55 + S(t * c.sp * 2.7 - s * 8.5 + c.ph * 2.1) * .22) * (.25 + s), w2 = S(t * c.sp * 1.2 - s * 4.1 + c.ph * 1.7) * .5 * s, sx = Math.sign(c.at.x) || 1, ca = Math.cos(th * sx + wave), sa = S(th * sx + wave);
        dir(c.d.x * ca - c.d.y * sa, c.d.x * sa + c.d.y * ca, c.d.z + w2 * (1 - power * .4), tmp2); if (power > .02) { tmp2.addScaledVector(heartW.clone().sub(P[i - 1]).normalize(), power * .55 * s).normalize(); }
        if (tuck > .01) { tmp2.multiplyScalar(1 - tuck * .86); tmp2.y -= tuck; tmp2.normalize(); }   // trascinati dietro al corpo che sale
        tmp2.multiplyScalar(seg).add(P[i - 1]);
        if (c.first) P[i].copy(tmp2); else P[i].lerp(tmp2, 1 - Math.exp(-soft * lerp(16, 2.6, Math.sqrt(s))));
        tmp2.copy(P[i]).sub(P[i - 1]); const l = tmp2.length() || 1; P[i].copy(P[i - 1]).addScaledVector(tmp2, seg / l);
      }
      c.first = false; for (let i = 0; i < NODES; i++) { const k = (ci * NODES + i) * 4; tData[k] = P[i].x; tData[k + 1] = P[i].y; tData[k + 2] = P[i].z; } changed = true;
    });
    if (changed) tTex.needsUpdate = true; tent.material.uniforms.uS.value = scale;
  }
  const heartW = E.heartWorld = new V3(), mtx = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new V3(), size = new THREE.Vector2();
  E.set = (name, k = 1.6) => { speed = k; for (const n in goal) goal[n] = n === name ? 1 : 0; };
  E.power = (v) => { powerGoal = v; }; E.show = (v, now) => { showGoal = v; if (now) U.uShow.value = v; };
  E.tuck = (v) => { tuck = v; }; E.sway = (v) => { sway = v; }; E.gaze = (v, rate = 1.8) => { gaze = v; gazeRate = rate; }; E.eyes = (v) => { U.uEyes.value = v; if (eyes) eyes.visible = v > .004; }; E.whole = (v) => { U.uWhole.value = v ? 1 : 0; }; E.lava = (y, k) => { U.uLava.value.set(y, k); }; E.noise = noise;
  const devourEnd = () => { dev = -1; U.uEat.value = U.uFlash.value = 0; streaks.visible = false; if (world) world.visible = fade.visible = false; from = null; U.uEyes.value = eyesBase; if (eyes) eyes.visible = eyesBase > .004; };
  // at = { eye, floor, lava }: da dove strappare il mondo (posizione di chi guarda, quota del suolo, punto della colata)
  E.devour = (v, at) => { if (!v) { if (dev >= 0) devourEnd(); return; } if (dev < 0) eyesBase = U.uEyes.value; dev = 0; streaks.visible = true; if (world && at) { E.heart.getWorldPosition(heartOf); plan(at.eye, at.floor, at.lava); fly(0); world.visible = fade.visible = true; } };
  const devour = (dt) => {   // 0-3 s il buio avanza, 3.4-4.2 buio con i soli occhi, poi il lampo e torna a guardarti
    dev += dt; const out = dev > 4.2; const eat = out ? Math.exp(-(dev - 4.2) * 5) : .86 * smoothstep(dev, .15, 3) + .14 * smoothstep(dev, 3, 3.45);
    U.uDevT.value = dev; U.uEat.value = eat; U.uFlash.value = out ? Math.exp(-(dev - 4.2) * 2.6) : 0;
    const ey = Math.max(eyesBase, out ? eat : smoothstep(eat, .55, .95)); U.uEyes.value = ey; if (eyes) eyes.visible = ey > .004;
    if (out && goal.apre) { E.set('quiete', 1.4); powerGoal = 0; }
    if (from) fly(dev);
    if (dev > 5.8) devourEnd();
  };
  E.dark = (v) => { U.uDark.value = v; }; E.torch = (v) => { U.uTorch.value = v; };
  E.snap = () => { for (const n in w) w[n] = goal[n]; chains.forEach((c) => { c.first = true; }); };
  E.setVisible = (v) => { group.visible = tent.visible = v && status.ready; }; E.setVisible(false);
  E.showRate = .45;
  E.update = (dt, camera, viewH = 800) => {
    if (!status.ready || !group.visible) return; t += dt; U.uTime.value = t;
    if (dev >= 0) devour(dt);
    for (const n in w) w[n] += (goal[n] - w[n]) * (1 - Math.exp(-dt * speed));
    power += (powerGoal - power) * (1 - Math.exp(-dt * 2.2)); U.uPower.value = power; pull += dt * power; dust.material.uniforms.uPull.value = pull;
    const sh = U.uShow.value; U.uShow.value = sh < showGoal ? Math.min(showGoal, sh + dt * E.showRate) : Math.max(showGoal, sh - dt * E.showRate);
    // sguardo: segue chi guarda, in ritardo; ogni tanto uno scatto secco del collo
    inv.copy(group.matrixWorld).invert(); tmp.copy(camera.position).applyMatrix4(inv); tmp.y -= 2.2; const ty = clamp(Math.atan2(tmp.x, tmp.z), -1.0, 1.0), tx = clamp(-Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z)), -.5, .75), lk = 1 - Math.exp(-dt * gazeRate); look.y += (ty * gaze - look.y) * lk; look.x += (tx * gaze - look.x) * lk;
    twT -= dt; if (twT < 0) { twitch = twitch ? 0 : (rnd() < .5 ? -1 : 1); twT = twitch ? .5 + rnd() * .9 : 3 + rnd() * 4; } twX += ((reduced ? 0 : twitch * gaze) - twX) * (1 - Math.exp(-dt * 14));
    body.position.y = (.05 * Math.sin(t * .8) + .02 * Math.sin(t * 1.7 + 1)) * sway; body.rotation.z = .018 * Math.sin(t * .47) * sway; pose(t);
    ringMeshes.forEach((m) => { m.rotation.z += dt * m.userData.w * (1 + power * 5); });
    group.updateMatrixWorld(true); E.heart.getWorldPosition(heartW); solve(dt); dust.material.uniforms.uHeart.value.copy(heartW); U.uPix.value = dust.material.uniforms.uPix.value = viewH / (2 * Math.tan(camera.fov * Math.PI / 360));
    const head = B.testa; for (let i = 0; i < SH; i++) { const d = shD[i], a = d.a + t * d.w * (1 + power * 2), r = d.r * (1 + .06 * Math.sin(t * .7 + d.p)) * (.35 + .65 * smoothstep(U.uShow.value, .4, 1)); eul.set(d.tilt + t * d.w * 2, a, .5 * Math.sin(d.p + t * .3)); mtx.compose(tmp.set(Math.cos(a) * r, d.y + .03 * Math.sin(t * .9 + d.p), Math.sin(a) * r * .8 - .05), qt.setFromEuler(eul), sc.setScalar(d.s * smoothstep(U.uShow.value, .35, .9))); shards.setMatrixAt(i, mtx); } shards.instanceMatrix.needsUpdate = true; void head; void size;
  };
  E.roots = world ? [group, tent, world] : [group, tent]; E.dispose = () => { for (const r of E.roots) { r.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); r.removeFromParent(); } noise.dispose(); rTex.dispose(); tTex.dispose(); material?.uniforms.uCol.value.dispose(); material?.uniforms.uRel.value.dispose(); };
  E.prepare = async (renderer, scene, camera) => {
    if (!(await E.ready)) return false; const was = group.visible; for (const x of [material.uniforms.uCol.value, material.uniforms.uRel.value, noise, rTex]) renderer.initTexture(x);
    const eyeWas = eyes.visible; group.visible = tent.visible = eyes.visible = true; if (world) await renderer.compileAsync?.(world, camera, scene); try { if (renderer.compileAsync) { const a = renderer.compileAsync(group, camera, scene), b = renderer.compileAsync(tent, camera, scene); group.visible = tent.visible = was; eyes.visible = eyeWas; await a; await b; } else { renderer.compile(group, camera, scene); renderer.compile(tent, camera, scene); } } finally { group.visible = tent.visible = was; eyes.visible = eyeWas; } return true;
  };
  return E;
}
