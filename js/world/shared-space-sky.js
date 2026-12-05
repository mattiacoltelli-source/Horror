// The same already baked panorama for the coded portal and the first exterior.
// One decoded buffer, one GPU texture; no runtime panorama render or second scene.
import * as THREE from 'three';
import { SPACE_BAKES } from './space-bakes.js';
import { fillBakedTexture } from './baked-texture.js';

let shared;
export function sharedSpaceSky() {
  if (!shared) {
    const entry = SPACE_BAKES[0];
    const target = new THREE.WebGLRenderTarget(entry.w, entry.h, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
    target.texture.name = 'panorama-portale-condiviso';
    shared = { target, ready: fillBakedTexture(target.texture, entry) };
  }
  return shared;
}

export function spaceSkyMaterial(texture) {
  return new THREE.ShaderMaterial({ side: THREE.BackSide, depthTest: true, depthWrite: false, fog: false,
    uniforms: { uTex: { value: texture }, uWin: { value: 0 }, uBrightness: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; uniform sampler2D uTex; uniform float uWin, uBrightness; void main() { vec3 c = texture2D(uTex, vUv).rgb; float l = dot(c, vec3(0.3, 0.5, 0.2)); c = mix(vec3(l), c, 0.82) * 0.86; c = mix(c, vec3(l) * vec3(0.86, 0.92, 1.0), 0.93 * uWin) * (1.0 - 0.4 * uWin); gl_FragColor = vec4(c * uBrightness, 1.0); }' });
}
