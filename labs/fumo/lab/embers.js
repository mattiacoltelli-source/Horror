// Microbraci: scintille che salgono dal corpo e si spengono. Effetto solo del laboratorio (il gioco non lo ha): Points istanziati con tutto il moto nello shader.
import * as THREE from 'three';

const MAX = 400;
export function createEmbers(parent) {
  const g = new THREE.BufferGeometry(); let sd = 4231; const r = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296);
  const seeds = new Float32Array(MAX * 4); for (let i = 0; i < seeds.length; i++) seeds[i] = r();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3)); g.setAttribute('aS', new THREE.BufferAttribute(seeds, 4)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 50);
  const u = { uTime: { value: 0 }, uSize: { value: 1 }, uSpeed: { value: 1 }, uSpread: { value: 1 }, uPx: { value: 18 }, uC: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color('#ff6a1a') }, uVis: { value: 1 } };
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `attribute vec4 aS; uniform float uTime, uSize, uSpeed, uSpread, uPx, uVis; uniform vec3 uC; varying float vA;
      void main() {
        float life = fract(aS.x + uTime * uSpeed * (.045 + .06 * aS.y));
        float ang = aS.z * 6.2832 + uTime * (.25 + aS.w * .5) * uSpeed;
        float rad = (.08 + .5 * aS.w) * uSpread * (.35 + .9 * sin(life * 3.1416));
        vec3 p = uC + vec3(cos(ang) * rad + sin(uTime * .9 + aS.y * 20.0) * .1 * life, .05 + life * 2.4 * (.7 + .5 * aS.y), sin(ang) * rad * .8 + cos(uTime * .7 + aS.x * 17.0) * .08 * life);
        vA = smoothstep(.0, .08, life) * (1.0 - smoothstep(.55, 1.0, life)) * (.45 + .55 * sin(uTime * (5.0 + aS.y * 9.0) + aS.x * 40.0)) * uVis;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uSize * uPx * (.55 + aS.y) / max(.4, -mv.z), 1.5, 16.0);
      }`,
    fragmentShader: `uniform vec3 uCol; varying float vA;
      void main() { float d = length(gl_PointCoord - .5) * 2.0; float a = (1.0 - smoothstep(.15, 1.0, d)) * vA; if (a < .01) discard; gl_FragColor = vec4(uCol * (1.0 + .9 * (1.0 - d)) * a, a); }` });
  m.premultipliedAlpha = false;
  const pts = new THREE.Points(g, m); pts.name = 'microbraci'; pts.frustumCulled = false; pts.visible = false; parent.add(pts);
  return {
    object: pts,
    update(P, t, localCenter, vis, pxr) {
      const on = P['fx.embers.on'] && vis > .01; pts.visible = on; if (!on) return;
      g.setDrawRange(0, Math.min(MAX, P['fx.embers.count'] | 0));
      u.uTime.value = t; u.uSize.value = P['fx.embers.size']; u.uSpeed.value = P['fx.embers.speed']; u.uSpread.value = P['fx.embers.spread']; u.uC.value.copy(localCenter); u.uCol.value.set(P['fx.embers.color']); u.uVis.value = vis; u.uPx.value = 18 * pxr;
    },
    dispose() { parent.remove(pts); g.dispose(); m.dispose(); },
  };
}
