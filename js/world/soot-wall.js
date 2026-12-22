// Muro bruciato: fuliggine a lingue che salgono, in coordinate di stanza. Non si ripete con la texture e ne nasconde la ripetizione.
// Coordinate dei vertici, non del mondo: la stanza vista dal varco e' spostata e le macchie non devono saltare quando entri.
// Solo tre campioni di rumore: nessuna luce o texture in piu'.
export function sootWall(material) {
  const previous = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.vertexShader = 'varying vec2 vSootW;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSootW = vec2(position.x + position.z + 1024., position.y);');
    shader.fragmentShader = `varying vec2 vSootW;
float sootH(vec2 p){ p = fract(p * vec2(.1031, .1127)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float sootN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(sootH(i), sootH(i + vec2(1., 0.)), f.x), mix(sootH(i + vec2(0., 1.)), sootH(i + 1.), f.x), f.y); }
` + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
 float sootA = sootN(vSootW * vec2(.55, .16) + 7.) * .56 + sootN(vSootW * vec2(1.9, .5) + 31.) * .30 + sootN(vSootW * vec2(6.3, 2.6)) * .14;
 float soot = smoothstep(.36, .66, sootA + .035 * (vSootW.y - 2.));
 diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.50, .47, .45), soot);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
 roughnessFactor = mix(roughnessFactor, 1., soot);`);
  };
  material.customProgramCacheKey = () => key + '|fuliggine-1';
  return material;
}
