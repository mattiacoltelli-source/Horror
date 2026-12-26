// CALCE sotto la scritta della torre: due mani, come nei muri vecchi. La finitura chiara e' rimasta al centro; verso i bordi e' caduta e si vede il fondo sabbioso, poi la pietra.
// Usa le stesse immagini dell'intonaco (crepe, rilievo) schiarite nello shader; una sola texture minuscola dice dove la finitura resiste.
import * as THREE from 'three';

// rect: [x, y, larghezza, altezza] nel piano del muro; keep(x, y): quanto intonaco resta in quel punto (0 = bordo rotto)
export function limePlaster(base, rect, keep) {
  const W = 128, H = 80, px = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const v = keep(rect[0] + (i + .5) / W * rect[2], rect[1] + (j + .5) / H * rect[3]); px.set([Math.max(0, Math.min(255, v * 255 / .6)), 0, 0, 255], (j * W + i) * 4); }
  const mask = new THREE.DataTexture(px, W, H); mask.magFilter = mask.minFilter = THREE.LinearFilter; mask.needsUpdate = true; mask.name = 'calce-torre';
  const m = base.clone(); m.name = 'calce-torre'; m.color.set(0xffffff); m.normalScale.set(.8, .8);
  const previous = m.onBeforeCompile, key = m.customProgramCacheKey(), R = { value: new THREE.Vector4(...rect) }, M = { value: mask };
  m.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer); Object.assign(shader.uniforms, { uLimeR: R, uLime: M });
    shader.vertexShader = 'varying vec2 vLime;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLime = position.xy;');
    shader.fragmentShader = `varying vec2 vLime; uniform vec4 uLimeR; uniform sampler2D uLime;
float limeH(vec2 p){ p = fract(p * vec2(.1031, .1127)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float limeN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(limeH(i), limeH(i + vec2(1., 0.)), f.x), mix(limeH(i + vec2(0., 1.)), limeH(i + 1.), f.x), f.y); }
` + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
 vec2 lp = vLime + 60.; float lum = dot(diffuseColor.rgb, vec3(.3, .55, .15)), grain = dot(texture2D(map, vMapUv * 2.7 + .31).rgb, vec3(.34)), fine = dot(texture2D(map, vMapUv.yx * 6.1 + .17).rgb, vec3(.34));
 float lk = texture2D(uLime, (vLime - uLimeR.xy) / uLimeR.zw).r * .6 + (limeN(lp * 4.3) - .5) * .13 + (grain - .24) * .20 + (fine - .24) * .06;
 float coat = smoothstep(.150, .162, lk), lip = smoothstep(.115, .155, lk) * (1. - coat), rim = coat * (1. - smoothstep(.162, .185, lk));
 float crack = smoothstep(.02, .16, lum), run = limeN(vec2(lp.x * 5.5, lp.y * .55)) * .6 + limeN(vec2(lp.x * 15., lp.y * 1.3)) * .4, cloud = limeN(lp * 1.3) * .6 + limeN(lp * 3.7) * .4;
 vec3 lime = vec3(.80, .765, .69) * (.66 + .46 * smoothstep(.06, .55, lum)) * (.86 + .5 * (fine - .1)) * mix(.26, 1., crack);
 lime *= mix(vec3(1.), vec3(.70, .61, .47), smoothstep(.50, .80, run) * .75); lime *= mix(vec3(1.), vec3(.80, .77, .72), smoothstep(.45, .75, cloud));   // colature d'acqua e aloni
 vec3 sand = vec3(.30, .245, .185) * (.45 + 1.1 * fine + .9 * grain) * mix(.5, 1., crack);
 diffuseColor.rgb = mix(sand * (1. - .55 * lip), lime * (1. + .10 * rim), coat);`);
  };
  m.customProgramCacheKey = () => key + '|calce-1'; return m;
}
