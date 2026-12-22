// Pavimento bagnato: sporco a macchie larghe e pozze sottili in coordinate di stanza (non si ripetono con la texture).
// Coordinate dei vertici, non del mondo: dal varco la stanza si vede spostata (story.preview) e torna al suo posto quando entri; le pozze non devono saltare.
// Nella pozza la piastrella e' piu' scura, il rilievo sparisce e la luce si specchia netta. Nessuna luce o texture in piu'.
export function wetFloor(material) {
  const previous = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.vertexShader = 'varying vec2 vWetXZ;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWetXZ = position.xz;');
    shader.fragmentShader = `varying vec2 vWetXZ;
float wetH(vec2 p){ p = fract(p * vec2(.1031, .1127)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float wetN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(wetH(i), wetH(i + vec2(1., 0.)), f.x), mix(wetH(i + vec2(0., 1.)), wetH(i + 1.), f.x), f.y); }
` + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
 vec2 wq = vWetXZ + vec2(64., 1024.); float wetA = wetN(wq * .62 + 3.), wetB = wetN(wq * 2.3 + 11.), wetC = wetN(wq * 7.1);
 float wetGrime = smoothstep(.38, .80, wetA * .35 + wetN(wq * 1.1 + 40.) * .40 + wetB * .20 + wetC * .12);
 float wetPool = smoothstep(.565, .60, wetN(wq * .55 + 71.) * .72 + wetB * .24 + wetC * .05);
 float wetRim = smoothstep(.52, .575, wetN(wq * .55 + 71.) * .72 + wetB * .24 + wetC * .05);
 diffuseColor.rgb *= mix(vec3(1.), vec3(.40, .38, .32), wetGrime) * mix(1., .62, wetRim) * mix(1., .72, wetPool);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
 roughnessFactor = mix(mix(roughnessFactor, min(1., roughnessFactor + .30), wetGrime), .34, wetRim); roughnessFactor = mix(roughnessFactor, .13, wetPool);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 normal = normalize(mix(normal, nonPerturbedNormal, wetPool * .94));`);
  };
  material.customProgramCacheKey = () => key + '|pozze-1';
  return material;
}
