// Fascio di una torcia a terra senza aggiungere luci alla scena: una seconda passata additiva sulle superfici fisse, attiva solo mentre la torcia e' accesa.
// Stessa formula di una SpotLight (cono, penombra, distanza) sul colore della superficie; il numero di luci non cambia, quindi nessun materiale si ricompila.
import * as THREE from 'three';
import { createScenePreparation } from '../render/scene.js';
import { firstDraw } from '../render/first-draw.js';

export function createBeamLight({ parent, color = 0xffefcf, distance = 12, angle = .42, penumbra = .85, decay = 1.4, origin, target }) {
  const shared = { uPos: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(0, 0, 1) }, uCol: { value: new THREE.Color(color) }, uI: { value: 0 }, uCone: { value: new THREE.Vector2(Math.cos(angle), Math.cos(angle * (1 - penumbra))) }, uReach: { value: new THREE.Vector2(distance, decay) } };
  const meshes = [], materials = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(); let level = 0;
  const material = (src) => {
    if (!materials.has(src)) materials.set(src, new THREE.ShaderMaterial({ name: 'fascio-torcia', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, fog: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...shared, uMap: { value: src.map }, uTint: { value: src.color } },
      vertexShader: 'varying vec3 vW,vN;varying vec2 vT;\n#include <common>\n#include <color_pars_vertex>\n#include <fog_pars_vertex>\nvoid main(){\n#include <color_vertex>\nvT=uv;vN=mat3(modelMatrix)*normal;vec4 mvPosition=modelViewMatrix*vec4(position,1.);vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
      fragmentShader: `uniform vec3 uPos,uDir,uCol,uTint;uniform float uI;uniform vec2 uCone,uReach;uniform sampler2D uMap;varying vec3 vW,vN;varying vec2 vT;
#include <common>
#include <color_pars_fragment>
#include <fog_pars_fragment>
void main(){vec3 L=uPos-vW;float d=length(L);L/=d;float cone=smoothstep(uCone.x,uCone.y,dot(-L,uDir)),face=max(dot(normalize(vN),L),0.);
if(cone*face<=0.||d>uReach.x)discard;float w=clamp(1.-pow(d/uReach.x,4.),0.,1.);
vec3 c=texture2D(uMap,vT).rgb*uTint*vColor*uCol*(uI*cone*face*w*w/max(pow(d,uReach.y),.01)*RECIPROCAL_PI);
#ifdef USE_FOG
c*=exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
#endif
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }));
    return materials.get(src);
  };
  return {
    meshes,
    bind(roots) {
      if (meshes.length) return; const list = [];
      for (const root of roots) root.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !Array.isArray(o.material) && o.material.isMeshStandardMaterial && !o.material.transparent && o.material.map && o.geometry.attributes.color) list.push(o); });
      for (const o of list) { const m = new THREE.Mesh(o.geometry, material(o.material)); m.name = 'fascio-torcia'; m.visible = false; m.renderOrder = 1; o.add(m); meshes.push(m); }
    },
    prepare(renderer, scene, camera) { return createScenePreparation(renderer, scene, camera, { firstDraw })({ roots: meshes }); },
    get intensity() { return level; },
    set intensity(v) {
      const on = v > .001; if (on !== level > .001) for (const m of meshes) m.visible = on;
      level = v; shared.uI.value = v; if (!on) return;
      parent.updateWorldMatrix(true, false); shared.uPos.value.copy(a.copy(origin).applyMatrix4(parent.matrixWorld)); shared.uDir.value.copy(b.copy(target).applyMatrix4(parent.matrixWorld)).sub(shared.uPos.value).normalize();
    },
  };
}
