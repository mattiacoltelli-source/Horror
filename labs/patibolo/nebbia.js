// Nebbia vera sui materiali di una scena: piu' fitta a terra, a banchi che scorrono, con l'alone della torcia.
// createNebbia() -> { apply(root), update(dt, torcia) }. Tocca solo i materiali sotto `root`, non quelli degli altri luoghi.
import * as THREE from 'three';

// disturbo che si ripete senza cuciture, in una texturina: due letture costano meno di un rumore calcolato
function noiseTexture(n = 128) {
  let s = 7; const r = () => { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; };
  const data = new Uint8Array(n * n * 4), octaves = [[4, .55], [9, .3], [21, .15]].map(([k, a]) => ({ k, a, v: Array.from({ length: k * k }, r) }));
  const fade = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let sum = 0;
    for (const { k, a, v } of octaves) { const fx = x / n * k, fy = y / n * k, i = fx | 0, j = fy | 0, u = fade(fx - i), w = fade(fy - j), at = (p, q) => v[((q % k) * k) + (p % k)]; sum += a * ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w); }
    data.set([sum * 255, sum * 255, sum * 255, 255], (y * n + x) * 4);
  }
  const t = new THREE.DataTexture(data, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

const FRAG = `#ifdef USE_FOG
  {
    float d = length(vMv), y0 = cameraPosition.y, y1 = vMw.y;
    // due banchi lungo lo sguardo, a profondita' diverse: muovendosi scorrono l'uno sull'altro
    vec3 p = mix(cameraPosition, vMw, .45);
    float n = texture2D(uMist, p.xz * .045 + vec2(uMistT * .011, uMistT * .004) + p.y * .07).r;
    float m = texture2D(uMist, vMw.xz * .085 - vec2(uMistT * .017, -uMistT * .006) + vMw.y * .11).r;
    float banks = .35 + 1.3 * smoothstep(.25, .75, n * .55 + m * .45);
    // densita' che cala con la quota, integrata lungo il raggio
    float a = exp(-y0 * .95), b = exp(-max(y1, 0.) * .95), low = abs(y1 - y0) < .05 ? a : (a - b) / (.95 * (y1 - y0));
    float tall = mix(1., .6, smoothstep(3., 14., y1));
    float tau = fogDensity * fogDensity * d * d * tall * (.7 + .3 * banks) + .1 * max(d - 2., 0.) * clamp(low, 0., 1.) * banks;
    float f = 1. - exp(-tau);
    // la torcia accende l'aria che ha davanti
    float cone = smoothstep(.8, 1., -vMv.z / max(d, 1e-3));
    // in alto il cielo e' quasi nero: la foschia si scurisce con lui, se no quello che e' alto e lontano resta una sagoma grigia
    float up = smoothstep(.08, .55, (y1 - y0) / max(d, 1e-3));
    vec3 air = fogColor * mix(1., .34, up) + uGlow * cone * cone * smoothstep(1., 6., d) * (1. - smoothstep(9., 18., d)) * (1. - up) * (.6 + .4 * banks);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, air, f);
  }
#endif`;

export function createNebbia() {
  const uniforms = { uMist: { value: noiseTexture() }, uMistT: { value: 0 }, uGlow: { value: new THREE.Color(0x000000) } }, done = new WeakSet();
  const patch = (material) => {
    if (done.has(material) || !material.fog || material.isSpriteMaterial) return;
    done.add(material);
    const before = material.onBeforeCompile, key = material.customProgramCacheKey.call(material);
    material.onBeforeCompile = (sh, renderer) => {
      before.call(material, sh, renderer);
      Object.assign(sh.uniforms, uniforms);
      const at = sh.vertexShader.includes('#include <begin_vertex>') ? 'transformed' : 'position';
      sh.vertexShader = 'varying vec3 vMw; varying vec3 vMv;\n' + sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>\n vMv=mvPosition.xyz; vMw=(modelMatrix*vec4(${at},1.)).xyz;`);
      sh.fragmentShader = 'uniform sampler2D uMist; uniform float uMistT; uniform vec3 uGlow; varying vec3 vMw; varying vec3 vMv;\n' + sh.fragmentShader.replace('#include <fog_fragment>', FRAG);
    };
    material.customProgramCacheKey = () => 'nebbia|' + key;
    material.needsUpdate = true;
  };
  return {
    apply(root) { root.traverse((o) => { for (const m of [].concat(o.material || [])) patch(m); }); },
    update(dt, torch = 1) { uniforms.uMistT.value += dt; uniforms.uGlow.value.setRGB(.05, .058, .062).multiplyScalar(torch); },
  };
}
