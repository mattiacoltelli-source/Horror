// Fiamme, colonne di fumo e faville. hell: al posto delle fiamme il fuoco degli inferi (lo stesso materiale del colosso). createFuoco(fires, { low, kit, hell }) -> { group, update(t, camera), setFlames(si) }.
// fires = [{ p: Vector3 (base), w, h, smoke? }]; smoke = solo fumo. Tutto a istanze: tre chiamate di disegno in tutto.
import * as THREE from 'three';
import { rng, NOISE, FLAME } from './kit.js';
import { createHellFire, quadSet, FOG, OUT } from '../../js/world/hell-fire.js';

const PI2 = Math.PI * 2;
const instanced = (data, material) => {
  const quad = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.index = quad.index;
  g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(data.a), 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(data.b), 3));
  g.instanceCount = data.a.length / 4; g.boundingBox = new THREE.Box3(); const m = new THREE.Mesh(g, material); m.frustumCulled = false; return m;
};

export function createFuoco(fires, { low = false, kit, hell = null } = {}) {
  const group = new THREE.Group(), r = rng(29), uTime = { value: 0 };

  // lingue di fiamma: aA = base + seme, aB = mezza larghezza, altezza
  const flames = { a: [], b: [] };
  for (const f of fires) {
    if (f.smoke) continue;
    const n = Math.max(1, Math.round(f.w * (low ? .9 : 1.4)));
    for (let i = 0; i < n; i++) { const big = i === 0 ? 1 : .5 + r() * .35; flames.a.push(f.p.x + (r() - .5) * f.w * .7, f.p.y - .05, f.p.z + (r() - .5) * f.w * .5, r()); flames.b.push(Math.max(f.w * .42, f.h * .22) * big, f.h * 1.15 * big, 0); }
  }
  const flame = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uTime, uMap: { value: kit.fireMap } },
    vertexShader: `attribute vec4 aA; attribute vec3 aB; uniform float uTime; varying vec2 vUv; varying float vS; varying float vD;
      void main(){ vUv=uv; vS=aA.w; vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
        vec3 w=aA.xyz+right*(position.x*aB.x+sin(uTime*1.7+aA.w*9.)*.09*uv.y*uv.y)+vec3(0.,uv.y*aB.y,0.); vD=distance(w,cameraPosition); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `uniform float uTime; uniform sampler2D uMap; varying vec2 vUv; varying float vS; varying float vD; ${NOISE} ${FLAME}
      void main(){ vec2 p=vUv; float side=smoothstep(0.,.34,p.x)*smoothstep(1.,.66,p.x);
        float mask=side*smoothstep(1.,.5,p.y)*smoothstep(0.,.08,p.y);
        vec3 c=flames(uMap,p,vS,uTime,.4)*mask*1.45*exp(-vD*vD*.00018);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.a=max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b));
      }` });
  const tongues = instanced(flames, flame); tongues.renderOrder = 5; group.add(tongues);

  // fuoco degli inferi: due o tre lingue per fuoco, basse e cupe; una su sei e' blu alla radice. Una sola chiamata di disegno
  let inferno = null;
  if (hell) {
    const U = { uT: uTime, uFog: { value: new THREE.Color() }, uDens: { value: .03 } }, list = [];
    fires.filter((f) => !f.smoke && hell.keep(f)).forEach((f, i) => {
      const n = low ? 2 : 3, cold = i % 6 === 1 ? .9 : 0;
      for (let k = 0; k < n; k++) { const a = i * 1.7 + k * PI2 / n, d = k ? f.w * .34 : 0, h = f.h * (k ? .62 + r() * .4 : 1.35); list.push([f.p.x + Math.cos(a) * d * .6, f.p.y - .10, f.p.z + Math.sin(a) * d, Math.max(f.w * .66, h * .36) * (k ? .8 : 1), h, cold]); }
    });
    const add = (g, m, order, to) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; to.add(o); return o; };
    const set = createHellFire({ uniforms: U, fine: .10, fog: FOG, out: OUT, low, add, quadSet, parent: group }).set(list.length, 5); set.mesh.geometry.boundingBox = new THREE.Box3(); set.mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    list.forEach(([x, y, z, w, h, cold], i) => set.put(i, x, y, z, w, h, 1, 0, 0, .92, cold)); set.flush(); set.mesh.visible = true; inferno = { mesh: set.mesh, U };
  }

  // fumo: sale dai fuochi grandi, rossastro in basso e nero in alto
  const smoke = { a: [], b: [] };
  for (const f of fires) {
    if (f.h < 1.4 && !f.smoke) continue;
    const n = low ? 4 : 7;
    for (let i = 0; i < n; i++) { smoke.a.push(f.p.x, f.p.y + f.h * .7, f.p.z, i / n + r() * .08); smoke.b.push(f.w * .6 + .5, 6 + f.h * 2, r()); }
  }
  const plume = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime },
    vertexShader: `attribute vec4 aA; attribute vec3 aB; uniform float uTime; varying vec2 vUv; varying float vK; varying float vS;
      void main(){ vUv=uv; vS=aB.z; float k=fract(aA.w+uTime*.05); vK=k; vec3 c=aA.xyz+vec3(k*k*4.5+sin(k*7.+aB.z*6.)*.5, k*aB.y, sin(k*5.+aB.z*9.)*.7);
        float s=aB.x*(.55+k*2.6); vec4 mv=viewMatrix*vec4(c,1.); mv.xy+=position.xy*s; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv; varying float vK; varying float vS; ${NOISE}
      void main(){ vec2 q=(vUv-.5)*2.; vec2 wp=vUv+vec2(vn(vUv*4.+vS*5.),vn(vUv*4.+vS*9.+uTime*.1))*.35; q+=(wp-vUv-.17)*.9; float shape=max(0.,1.-dot(q,q)); float v=vn(wp*3.+vS*30.+vec2(0.,-uTime*.15))*.55+vn(wp*7.+vS*11.)*.3+vn(wp*15.)*.15;
        float a=shape*smoothstep(.25,.8,v)*.75*smoothstep(0.,.12,vK)*(1.-vK); vec3 c=mix(vec3(.2,.065,.02),vec3(.028,.024,.023),smoothstep(0.,.4,vK));
        gl_FragColor=vec4(c,a);
        #include <colorspace_fragment>
      }` });
  const columns = instanced(smoke, plume); columns.renderOrder = 4; group.add(columns);

  // faville portate dal vento attorno a chi guarda, solo sopra il quartiere bruciato
  const N = low ? 130 : 300, pos = new Float32Array(N * 3), seed = new Float32Array(N);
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

  return { group, inferno, setFlames(v) { tongues.visible = v; }, setSmoke(v) { columns.visible = v; }, update(t, camera) { uTime.value = t; sparks.uniforms.uCenter.value.copy(camera.position); } };
}
