// Fiamme, colonne di fumo e faville. createFuoco(fires, { low }) -> { group, update(t, camera) }.
// fires = [{ p: Vector3 (base), w, h }]. Tutto a istanze: tre chiamate di disegno in tutto.
import * as THREE from 'three';
import { rng } from './kit.js';

const NOISE = `float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}`;

const instanced = (data, material) => {
  const quad = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.index = quad.index;
  g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(data.a), 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(data.b), 3));
  g.instanceCount = data.a.length / 4; g.boundingBox = new THREE.Box3(); const m = new THREE.Mesh(g, material); m.frustumCulled = false; return m;
};

export function createFuoco(fires, { low = false } = {}) {
  const group = new THREE.Group(), r = rng(29), uTime = { value: 0 };

  // lingue di fiamma: aA = base + seme, aB = larghezza, altezza
  const flames = { a: [], b: [] };
  for (const f of fires) {
    const n = Math.max(2, Math.round(f.w * (low ? 1.3 : 2)));
    for (let i = 0; i < n; i++) { const big = i === 0 ? 1 : .45 + r() * .45; flames.a.push(f.p.x + (r() - .5) * f.w * .8, f.p.y + r() * f.h * .08, f.p.z + (r() - .5) * f.w * .6, r()); flames.b.push(f.w * .52 * big, f.h * big, 0); }
  }
  const flame = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime },
    vertexShader: `attribute vec4 aA; attribute vec3 aB; uniform float uTime; varying vec2 vUv; varying float vS; varying float vD;
      void main(){ vUv=uv; vS=aA.w; vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
        float k=1.+sin(uTime*6.3+aA.w*40.)*.1+sin(uTime*11.7+aA.w*17.)*.06;
        vec3 w=aA.xyz+right*position.x*aB.x+vec3(sin(uTime*2.1+aA.w*9.)*.08*uv.y,uv.y*aB.y*k,0.); vD=distance(w,cameraPosition); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv; varying float vS; varying float vD; ${NOISE}
      void main(){ vec2 p=vUv; float a=n(vec2(p.x*3.+vS*20.,p.y*2.6-uTime*2.4)), b=n(vec2(p.x*7.+vS*7.,p.y*5.5-uTime*4.1));
        float x=(p.x-.5)*2.+(a-.5)*1.1*p.y+(b-.5)*.35; float wide=(1.-p.y*.85)*smoothstep(0.,.28,p.y+.08);
        float body=smoothstep(wide,wide*.15,abs(x))*smoothstep(p.y*.85-.1,p.y*.85+.42,a*.62+b*.55)*smoothstep(0.,.07,p.y)*smoothstep(1.,.75,p.y);
        vec3 c=mix(vec3(.45,.04,.005),vec3(1.25,.34,.03),smoothstep(.08,.5,body)); c=mix(c,vec3(1.9,1.15,.35),smoothstep(.55,1.,body));
        gl_FragColor=vec4(c,body*.92*exp(-vD*vD*.00018));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const tongues = instanced(flames, flame); tongues.renderOrder = 5; group.add(tongues);

  // fumo: sale dai fuochi grandi, rossastro in basso e nero in alto
  const smoke = { a: [], b: [] };
  for (const f of fires) {
    if (f.h < 1.4) continue;
    const n = low ? 4 : 7;
    for (let i = 0; i < n; i++) { smoke.a.push(f.p.x, f.p.y + f.h * .7, f.p.z, i / n + r() * .08); smoke.b.push(f.w * .6 + .5, 6 + f.h * 2, r()); }
  }
  const plume = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime },
    vertexShader: `attribute vec4 aA; attribute vec3 aB; uniform float uTime; varying vec2 vUv; varying float vK; varying float vS;
      void main(){ vUv=uv; vS=aB.z; float k=fract(aA.w+uTime*.05); vK=k; vec3 c=aA.xyz+vec3(k*k*4.5+sin(k*7.+aB.z*6.)*.5, k*aB.y, sin(k*5.+aB.z*9.)*.7);
        float s=aB.x*(.55+k*2.6); vec4 mv=viewMatrix*vec4(c,1.); mv.xy+=position.xy*s; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv; varying float vK; varying float vS; ${NOISE}
      void main(){ vec2 q=(vUv-.5)*2.; float shape=max(0.,1.-dot(q,q)); float v=n(vUv*3.+vS*30.+vec2(0.,-uTime*.15))*.65+n(vUv*7.+vS*11.)*.35;
        float a=shape*smoothstep(.25,.8,v)*.75*smoothstep(0.,.12,vK)*(1.-vK); vec3 c=mix(vec3(.2,.065,.02),vec3(.028,.024,.023),smoothstep(0.,.4,vK));
        gl_FragColor=vec4(c,a);
        #include <colorspace_fragment>
      }` });
  const columns = instanced(smoke, plume); columns.renderOrder = 4; group.add(columns);

  // faville portate dal vento attorno a chi guarda, solo sopra il quartiere bruciato
  const N = low ? 260 : 650, pos = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) { pos.set([r() * 30, r() * 9, r() * 30], i * 3); seed[i] = r(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1)); g.boundingBox = new THREE.Box3();
  const sparks = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime, uCenter: { value: new THREE.Vector3() }, uPx: { value: Math.min(globalThis.devicePixelRatio || 1, 1.75) } },
    vertexShader: `attribute float aSeed; uniform float uTime; uniform vec3 uCenter; uniform float uPx; varying float vA; varying float vS;
      void main(){ vec3 p=position; p.x+=uTime*(.35+aSeed*.5)+sin(uTime*1.7+aSeed*40.)*.35; p.z+=cos(uTime*1.3+aSeed*25.)*.35;
        vec2 c=uCenter.xz; p.xz=mod(p.xz-c+15.,30.)-15.+c; p.y=mod(p.y+uTime*(.3+aSeed*.9),9.)+.1; vS=aSeed;
        vec4 mv=viewMatrix*vec4(p,1.); vA=smoothstep(17.,25.,p.x)*(1.-smoothstep(7.,9.,p.y))*smoothstep(.4,1.5,-mv.z)*(.55+.45*sin(uTime*9.+aSeed*90.));
        gl_PointSize=clamp((10.+aSeed*18.)/-mv.z,1.,5.5)*uPx; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying float vA; varying float vS; void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard;
        gl_FragColor=vec4(mix(vec3(1.,.28,.03),vec3(1.,.72,.25),vS),(1.-d*d)*vA);
        #include <colorspace_fragment>
      }` });
  const embers = new THREE.Points(g, sparks); embers.frustumCulled = false; embers.renderOrder = 6; group.add(embers);

  return { group, update(t, camera) { uTime.value = t; sparks.uniforms.uCenter.value.copy(camera.position); } };
}
