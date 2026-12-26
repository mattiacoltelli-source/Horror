// La spaccatura da cui esce l'entita' cosmica: la ghiaia si crepa, si apre una pozza incandescente, poi si raffredda. Un decal che segue il terreno
// vero e un gruppo di punti (gocce che ricadono da lei, scintille). Nessuna luce di scena, nessun fumo.
import * as THREE from 'three';

export function createLavaRift({ parent, terrain, x, z, noise, radius = 1.65, low = false, showPool = true }) {
  const U = { uTime: { value: 0 }, uOpen: { value: 0 }, uHot: { value: 0 }, uNoise: { value: noise } }, n = low ? 11 : 15, ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), at = new THREE.Vector3();
  terrain?.updateMatrixWorld(true); const inv = new THREE.Matrix4(); if (parent) { parent.updateWorldMatrix(true, false); inv.copy(parent.matrixWorld).invert(); }
  const ground = (a, b) => { at.set(a, 60, b); if (parent) at.applyMatrix4(parent.matrixWorld); ray.set(at, down); const h = terrain && ray.intersectObject(terrain, false)[0]; return h ? h.point.applyMatrix4(inv).y : 0; };
  const pos = [], uv = [], idx = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const u = i / (n - 1) * 2 - 1, v = j / (n - 1) * 2 - 1, X = x + u * radius, Z = z + v * radius; pos.push(X, ground(X, Z) + .022, Z); uv.push(u, v); }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + n; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere();
  const pool = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: U,
    vertexShader: 'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uTime,uOpen,uHot;uniform sampler2D uNoise;varying vec2 q;
      void main(){float r=length(q),a=atan(q.y,q.x);vec2 w=vec2(texture2D(uNoise,q*.31).r,texture2D(uNoise,q*.31+.5).g)-.5;
        float rag=(texture2D(uNoise,q*.55+.2).r-.5)*.55+(texture2D(uNoise,q*1.7).g-.5)*.22,R=uOpen*.66;
        float melt=smoothstep(.05,-.05,r+rag-R)*step(.01,uOpen);                                                   // pozza
        float n1=abs(texture2D(uNoise,q*.47+w*.25+.61).r-.5),n2=abs(texture2D(uNoise,q*.92-w*.3+.17).g-.5),len=min(1.,uOpen*1.7+.12)*(.80+w.y*.6);
        float crack=max(smoothstep(.030,.0,n1),smoothstep(.022,.0,n2)*.7)*smoothstep(len,len*.5,r)*smoothstep(.0,.06,uOpen)*(1.-melt*.85);   // crepe irregolari attorno alla pozza
        float c1=texture2D(uNoise,q*.9+w*.6+vec2(uTime*.021,-uTime*.013)).r,c2=texture2D(uNoise,q*2.1-w+vec2(-uTime*.03,uTime*.017)).g;
        float crust=smoothstep(.40,.56,c1*.6+c2*.4)*(.55+.45*smoothstep(.0,.5,r))+(1.-uHot)*.55,core=clamp(1.-crust,0.,1.);
        float k=max(melt*(.035+.965*core*core)*(.45+.55*c2+.25*sin(uTime*1.3+c1*9.)*c2),crack*.8)*uHot,halo=exp(-max(0.,r+rag*.5-R)*4.2)*smoothstep(1.,.6,r)*uHot*smoothstep(0.,.2,uOpen);
        vec3 c=mix(vec3(.95,.11,.008),vec3(1.,.34,.045),k*k)*k*1.25+vec3(1.,.22,.03)*halo*(.10+.05*sin(uTime*5.+r*4.)*c1);
        float al=clamp(melt*.96+crack*.8,0.,1.);gl_FragColor=vec4(c+vec3(.006,.004,.004)*al,al);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); pool.name = 'spaccatura-lava'; pool.renderOrder = 1; pool.visible = false;
  const N = low ? 90 : 200, dG = new THREE.BufferGeometry(), A = new Float32Array(N * 3), S = new Float32Array(N); let s = 733; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < N; i++) { A.set([rnd(), rnd(), rnd()], i * 3); S[i] = i % 3 ? 0 : 1; } dG.setAttribute('position', new THREE.BufferAttribute(A, 3)); dG.setAttribute('aS', new THREE.BufferAttribute(S, 1)); dG.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e3);
  const y = ground(x, z), D = { uBody: { value: new THREE.Vector3(x, y, z) }, uDrip: { value: 0 }, uSpark: { value: 0 }, uPix: { value: 700 }, uY: { value: y } };
  const drops = new THREE.Points(dG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, ...D },
    vertexShader: `attribute float aS;uniform float uTime,uDrip,uSpark,uPix,uY;uniform vec3 uBody;varying float vA,vH;
      void main(){float sp=mix(.62,.30,aS)*(.7+.6*position.y),f=fract(position.x+uTime*sp),t=f/sp,a=position.z*6.283+floor(position.x+uTime*sp)*2.4;vec3 p;
        if(aS<.5){float e=floor(position.z*7.),sd=mod(e,2.)*2.-1.,h=e<2.?.12:e<4.?1.15:e<5.?1.05:pow(position.y,1.5)*1.8,ox=e<2.?.13:e<4.?.50:0.;   // cola da piedi, mani, bacino; il resto da tutto il corpo
          p=uBody+(e<5.?vec3((position.x-.5)*.10,h,sd*ox+(position.y-.5)*.09):vec3(cos(a)*.16,h,sin(a)*(.14+.36*position.x)));p.y-=3.6*t*t;vH=1.-.55*f;vA=uDrip*smoothstep(0.,.08,f)*step(uY,p.y);}          // gocce che ricadono
        else{float R=.9*sqrt(position.y);p=vec3(${x.toFixed(3)}+cos(a)*R,uY+2.3*t*(1.-.15*t),${z.toFixed(3)}+sin(a)*R);p.xz+=vec2(sin(t*2.6+a),cos(t*2.1+a*2.))*.16*t;vH=1.-f;vA=uSpark*smoothstep(0.,.05,f)*(1.-f)*(.6+.4*sin(uTime*23.+a*9.));}   // scintille
        vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(mix(.052,.026,aS)*(.6+.8*position.y)*uPix/-v.z,1.2,14.);}`,
    fragmentShader: `varying float vA,vH;void main(){float r=length(gl_PointCoord-.5)*2.,g=max(0.,1.-r);gl_FragColor=vec4(mix(vec3(1.,.13,.01),vec3(1.,.68,.25),vH*g)*g*vA*2.4,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); drops.name = 'spaccatura-gocce'; drops.frustumCulled = false; drops.renderOrder = 8; drops.visible = false; parent.add(pool, drops);
  return { pool, drops, y, x, z,
    set(open, hot, drip, spark, body) { U.uOpen.value = open; U.uHot.value = hot; D.uDrip.value = drip; D.uSpark.value = spark; if (body) D.uBody.value.copy(body); pool.visible = showPool && open > .002; drops.visible = drip > .01 || spark > .01; },
    update(dt, pix) { U.uTime.value += dt; D.uPix.value = pix; },
    async prepare(renderer, scene, camera) { const a = pool.visible, b = drops.visible; pool.visible = drops.visible = true; try { if (renderer.compileAsync) { const p = [renderer.compileAsync(pool, camera, scene), renderer.compileAsync(drops, camera, scene)]; pool.visible = a; drops.visible = b; await Promise.all(p); } else { renderer.compile(pool, camera, scene); renderer.compile(drops, camera, scene); } } finally { pool.visible = a; drops.visible = b; } } };
}
