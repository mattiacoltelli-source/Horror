// Microbraci: scintille che salgono dal corpo e si spengono. Effetto solo del laboratorio (il gioco non lo ha): Points istanziati con tutto il moto nello shader.
import * as THREE from 'three';

const MAX = 400;
export function createEmbers(parent) {
  const g = new THREE.BufferGeometry(); let sd = 4231; const r = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296);
  const seeds = new Float32Array(MAX * 4); for (let i = 0; i < seeds.length; i++) seeds[i] = r();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3)); g.setAttribute('aS', new THREE.BufferAttribute(seeds, 4)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 50);
  const u = { uTime: { value: 0 }, uSize: { value: 1 }, uSpeed: { value: 1 }, uSpread: { value: 1 }, uPx: { value: 5 }, uC: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color('#ff6a1a') }, uVis: { value: 1 } };
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `attribute vec4 aS; uniform float uTime, uSize, uSpeed, uSpread, uPx, uVis; uniform vec3 uC; varying float vL, vA, vF;
      // una brace vera: nasce dentro il corpo, sale lenta (frena man mano che si raffredda), ondeggia appena, si spegne. Niente orbite, niente lampeggi.
      void main() {
        float per = 3.2 + 3.6 * aS.y;                                   // vita di ogni brace: 3-7 s a velocita' 1
        float life = fract(aS.x + uTime * uSpeed / per);
        float rad = .3 * uSpread * sqrt(aS.w), ang = aS.z * 6.2832;      // nasce nel volume del corpo, piu' fitta al centro
        float rise = (1.0 - exp(-life * 2.4)) * (.45 + .6 * aS.y);
        float wob = life * (.05 + .07 * aS.w);
        vec3 p = uC + vec3(cos(ang) * rad + sin(uTime * .55 + aS.y * 31.0) * wob + .08 * life * (aS.w - .5), .18 + 1.35 * fract(aS.z * 7.3 + aS.x) + rise, sin(ang) * rad * .7 + cos(uTime * .47 + aS.x * 23.0) * wob);
        float heat = 1.0 - smoothstep(.0, .75, life);
        vL = life; vF = .78 + .22 * sin(uTime * (3.0 + aS.y * 4.0) + aS.x * 40.0);   // sfarfallio lieve
        vA = smoothstep(.0, .06, life) * (1.0 - smoothstep(.45, 1.0, life)) * vF * uVis * (.65 + .35 * aS.y) * (.55 + .45 * heat);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uSize * uPx * (.5 + 1.0 * aS.y * aS.y) * (1.0 - .35 * life) / max(.5, -mv.z), 2.6 * uPx / 5.0, 9.0 * uPx / 5.0);
      }`,
    fragmentShader: `uniform vec3 uCol; varying float vL, vA, vF;
      void main() {
        float d = length(gl_PointCoord - .5) * 2.0;
        float core = 1.0 - smoothstep(.0, .42, d), halo = .26 * pow(1.0 - min(d, 1.0), 2.5);   // nucleo piccolo e aureola tenue
        float a = (core + halo) * vA; if (a < .006) discard;
        vec3 hot = mix(vec3(1.0, .72, .38), uCol, smoothstep(.0, .35, vL));            // bianco-giallo appena nata, poi il colore scelto
        vec3 c = hot * mix(1.0, .28, smoothstep(.3, 1.0, vL));                         // si spegne verso il rosso scuro
        gl_FragColor = vec4(c * (1.1 + 1.6 * core) * a, a);
      }` });
  m.premultipliedAlpha = false;
  const pts = new THREE.Points(g, m); pts.name = 'microbraci'; pts.frustumCulled = false; pts.visible = false; parent.add(pts);
  return {
    object: pts,
    update(P, t, localCenter, vis, pxr) {
      const on = P['fx.embers.on'] && vis > .01; pts.visible = on; if (!on) return;
      g.setDrawRange(0, Math.min(MAX, P['fx.embers.count'] | 0));
      u.uTime.value = t; u.uSize.value = P['fx.embers.size']; u.uSpeed.value = P['fx.embers.speed']; u.uSpread.value = P['fx.embers.spread']; u.uC.value.copy(localCenter); u.uCol.value.set(P['fx.embers.color']); u.uVis.value = vis; u.uPx.value = 6 * pxr;
    },
    dispose() { parent.remove(pts); g.dispose(); m.dispose(); },
  };
}
