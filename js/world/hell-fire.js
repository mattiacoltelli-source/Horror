// FUOCO DEGLI INFERI: niente foto di fiamme. Tanti veli nello spazio leggono lo stesso rumore tridimensionale nel punto del mondo in cui si trovano,
// quindi si continuano l'uno nell'altro e hanno profondita' vera. Rosso sangue e brace, con il fumo nero che copre: il giallo resta solo nel punto piu' caldo.
// hellNoise() -> texture 3D (R grande, G fine); HELL -> funzioni GLSL (vuole uniform highp sampler3D uN); createHellFire({...}) -> { material, set(n, order) }
import * as THREE from 'three';

let noise = null;
export function hellNoise() {
  if (noise) return noise; const N = 40, a = new Uint8Array(N * N * N * 2); let s = 9241; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647), fade = (t) => t * t * (3 - 2 * t);
  [[[5, .62], [10, .38]], [[10, .6], [20, .4]]].forEach((oct, c) => {
    const f = new Float32Array(N * N * N);
    for (const [g, k] of oct) {
      const v = Float32Array.from({ length: g ** 3 }, r), ix = Array.from({ length: N }, (_, i) => { const x = i / N * g, j = x | 0; return [j % g, (j + 1) % g, fade(x - j)]; }), at = (x, y, z) => v[(z * g + y) * g + x]; let o = 0;
      for (const [z0, z1, w] of ix) for (const [y0, y1, u] of ix) for (const [x0, x1, t] of ix) {
        const e = (y, z) => at(x0, y, z) * (1 - t) + at(x1, y, z) * t; f[o++] += k * ((e(y0, z0) * (1 - u) + e(y1, z0) * u) * (1 - w) + (e(y0, z1) * (1 - u) + e(y1, z1) * u) * w);
      }
    }
    for (let i = 0; i < f.length; i++) a[i * 2 + c] = Math.max(0, Math.min(1, (f[i] - .5) * 1.75 + .5)) * 255;
  });
  noise = new THREE.Data3DTexture(a, N, N, N); noise.format = THREE.RGFormat; noise.wrapS = noise.wrapT = noise.wrapR = THREE.RepeatWrapping; noise.minFilter = noise.magFilter = THREE.LinearFilter; noise.unpackAlignment = 1; noise.needsUpdate = true; return noise;
}

// pezzi comuni: nebbia, uscita del colore, quadrati a istanze
export const FOG = `uniform vec3 uFog; uniform float uDens; float mist(vec3 w){ float d=distance(w,cameraPosition)*uDens; return 1.-exp(-d*d); }`;
export const OUT = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;
export const quadSet = (n, sizes) => { const q = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); for (const [k, s] of Object.entries(sizes)) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * s), s)); g.instanceCount = n; return g; };

export const HELL = `
  vec3 ember(float h){ vec3 c=mix(vec3(.006,.004,.0035),vec3(.085,.0045,.001),smoothstep(.02,.28,h)); c=mix(c,vec3(.40,.026,.0025),smoothstep(.25,.52,h)); c=mix(c,vec3(.95,.125,.008),smoothstep(.50,.80,h)); return mix(c,vec3(1.45,.40,.045),smoothstep(.82,1.12,h)); }
  // fuoco freddo: blu notte, appena azzurro dove brucia di piu'
  vec3 frost(float h){ vec3 c=mix(vec3(.003,.004,.008),vec3(.002,.010,.040),smoothstep(.02,.30,h)); c=mix(c,vec3(.004,.040,.17),smoothstep(.30,.65,h)); return mix(c,vec3(.03,.19,.55),smoothstep(.65,1.10,h)); }`;

// fine: grana minima del rumore; piu' piccola per i fuochi bassi, che altrimenti sembrano coni lisci
export function createHellFire({ uniforms, fine = .55, fog, out, low, add, quadSet, parent }) {
  const material = new THREE.ShaderMaterial({ uniforms: { ...uniforms, uN: { value: hellNoise() }, uFine: { value: fine } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    // aA = piede (o centro) + seme; aB = mezza larghezza, altezza, forza; aC = palla di fuoco (0 lingua, 1 palla), quanto il rumore viaggia con lei (x), calore, quanto e' blu alla radice
    vertexShader: `attribute vec4 aA; attribute vec3 aB; attribute vec4 aC; uniform float uT; varying vec2 vU; varying vec3 vW,vK; varying vec4 vC; varying float vS;
      void main(){ vU=uv; vS=aA.w; vK=vec3(aB.z,aB.y,aB.x); vC=aC; vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
        vW=aA.xyz+r*(position.x*aB.x+(1.-aC.x)*sin(uT*1.3+aA.w*17.)*.10*aB.y*uv.y*uv.y)+vec3(0.,(uv.y-.5*aC.x)*aB.y,0.); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: `precision highp sampler3D; uniform sampler3D uN; uniform float uT,uFine; varying vec2 vU; varying vec3 vW,vK; varying vec4 vC; varying float vS; ${HELL} ${fog}
      void main(){
        float big=clamp(vK.y*.30,uFine,2.2), y=vU.y, ax=abs(vU.x*2.-1.); vec2 q=vU*2.-1.;
        vec3 p=vec3(vW.x-vC.y,vW.y,vW.z)*vec3(.115,.060,.115)/sqrt(big)*1.55; p.y=mix(p.y,p.y*1.8,vC.x)-uT*mix(.34,.10,vC.x)/sqrt(big); p.x+=vS*.02;
        float a=texture(uN,p).r; vec3 w=p*vec3(2.9,1.7,2.9)+vec3(a*.55,-uT*.16,a*.35); vec2 b=texture(uN,w).rg; float f=${low ? 'b.g' : 'texture(uN,w*vec3(2.6,1.25,2.6)+vec3(b.r*.45,-uT*.22,0.)).g'};
        float rid=1.-abs(2.*b.r-1.), n=a*.50+b.r*.26+f*.24;
        // lingua: larga in basso, si strappa salendo. palla: densa al centro, sfrangiata al bordo
        float wide=mix(1.,.42,y), tongue=(1.-smoothstep(wide*.25,wide,ax))*1.02-y*y*.62-y*.28, ball=1.05*(1.-smoothstep(.15,1.,length(q)));
        float d=mix(tongue,ball,vC.x)+(n-.5)*mix(2.0,1.7,vC.x)*(.45+.75*mix(y,length(q),vC.x))-.20; float edge=smoothstep(.03,.34,d)*smoothstep(1.,.86,ax)*smoothstep(1.,.88,y)*mix(smoothstep(0.,.10,y-.16*ax*ax-.10*b.r),smoothstep(0.,.12,y),vC.x);
        float k=edge*clamp(vK.x,0.,1.); if(k<.006) discard;
        float h=clamp(d*.72+(rid-.55)*.60+(f-.5)*.62,0.,1.2)*(1.-.45*y*(1.-vC.x))*vC.z;
        float dist=distance(vW,cameraPosition), nearFade=smoothstep(.35,1.4,dist); float cold=vC.w*smoothstep(.62,.18,y+(b.r-.5)*.7); vec3 c=mix(ember(h*(1.-.55*cold)),frost(h),cold*cold)*(1.+.25*max(vK.x-1.,0.)); c=mix(c,uFog*.6,mist(vW)*(1.-.5*smoothstep(.3,.8,h)));
        float al=k*mix(.86,.62,smoothstep(.35,.9,h))*nearFade; gl_FragColor=vec4(c,1.); ${out}
        gl_FragColor.rgb*=al*(1.+.25*smoothstep(.5,1.,h)); gl_FragColor.a=al;
      }` });
  return { material, set(n, order) {
    const g = quadSet(n, { aA: 4, aB: 3, aC: 4 }), { aA: a, aB: b, aC: c } = g.attributes, mesh = add(g, material, order, parent); for (const x of [a, b, c]) x.setUsage(THREE.DynamicDrawUsage); mesh.visible = false; for (let i = 0; i < n; i++) a.array[i * 4 + 3] = (i * .618) % 1;
    return { n, mesh, put(i, x, y, z, w, h, k, ball = 0, drift = 0, heat = 1, cold = 0) { a.array[i * 4] = x; a.array[i * 4 + 1] = y; a.array[i * 4 + 2] = z; b.array.set([w, h, k], i * 3); c.array.set([ball, drift, heat, cold], i * 4); }, flush() { a.needsUpdate = b.needsUpdate = c.needsUpdate = true; } };
  } };
}
