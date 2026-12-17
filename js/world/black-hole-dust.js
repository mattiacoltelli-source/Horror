// Polvere e cenere che salgono lentamente verso il buco nero e si spengono avvicinandosi al nucleo.
// Pochi punti (28 in qualita' bassa, 64 in alta), nessuna allocazione nel ciclo: si riscrivono sempre gli stessi array.
import * as THREE from 'three';

export function createBlackHoleDust({ parent, center, quality = 'high', reduced = false, origin = null }) {
  const N = quality === 'low' ? 28 : 64;
  const pos = new Float32Array(N * 3), alpha = new Float32Array(N), size = new Float32Array(N);
  const p0 = new Float32Array(N * 3), life = new Float32Array(N), t = new Float32Array(N), swirl = new Float32Array(N);
  let seed = 90210; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const spawn = (i, early) => {
    // nascono nella navata, in basso: la salita e' lunga, quindi se ne vede solo la parte alta
    p0[i * 3] = center.x + (rnd() - .5) * 30; p0[i * 3 + 1] = origin ? origin.y + rnd() * origin.yr : center.y - 22 - rnd() * 26; p0[i * 3 + 2] = origin ? origin.z + rnd() * origin.zr : center.z + 12 + rnd() * 26;
    life[i] = 38 + rnd() * 34; swirl[i] = (rnd() < .5 ? -1 : 1) * (.8 + rnd() * 1.1); size[i] = 1.2 + rnd() * 1.6; t[i] = early ? rnd() : 0;
  };
  for (let i = 0; i < N; i++) spawn(i, true);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aA', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aS', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
    uniforms: { uPx: { value: 1 }, uStr: { value: 1 } },
    vertexShader: `attribute float aA,aS;uniform float uPx;varying float vA;void main(){vA=aA;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(aS*uPx*60./max(-mv.z,1.),1.,5.);}`,
    fragmentShader: `uniform float uStr;varying float vA;void main(){vec2 d=gl_PointCoord-.5;float a=smoothstep(.5,.0,length(d))*vA*uStr;if(a<.01)discard;gl_FragColor=vec4(vec3(1.,.66,.34)*a,a);
      #include <colorspace_fragment>
    }`,
  });
  const points = new THREE.Points(geo, mat); points.name = 'buco-nero-polvere'; points.frustumCulled = false; points.renderOrder = 3; points.visible = !reduced;
  parent.add(points);
  let energy = 0;
  return {
    points, material: mat,
    // 0..1: con l'assorbimento la polvere sale piu' in fretta
    setEnergy(v) { energy = v; },
    update(dt) {
      if (reduced || !(dt > 0)) return;
      const k = 1 + energy * 1.4;
      for (let i = 0; i < N; i++) {
        t[i] += dt * k / life[i]; if (t[i] >= 1) spawn(i, false);
        const u = t[i], e = Math.pow(u, 2.1), a = swirl[i] * u * 2.6, c = Math.cos(a), s = Math.sin(a);
        const dx = (p0[i * 3] - center.x) * (1 - e), dz = (p0[i * 3 + 2] - center.z) * (1 - e);
        pos[i * 3] = center.x + dx * c - dz * s; pos[i * 3 + 1] = p0[i * 3 + 1] + (center.y - p0[i * 3 + 1]) * e; pos[i * 3 + 2] = center.z + dx * s + dz * c;
        alpha[i] = Math.min(u * 12, 1) * (1 - Math.pow(Math.max(0, (u - .72) / .28), 1.4)) * .75;
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.aA.needsUpdate = true;
    },
    dispose() { geo.dispose(); mat.dispose(); points.parent?.remove(points); },
  };
}
