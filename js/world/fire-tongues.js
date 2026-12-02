// Shared low-cost 2.5D fire used by the distant lava and charred morgue.
// One instanced draw, no image, light or framebuffer. Optional arrival times
// let residue appear only after the descending coating reaches its height.
import * as THREE from 'three';
export function createFireTongues({anchors,phases,shapes,reduced=false,onsets=null,heightScale=.9,burstHeight=.95,sway=.10,hideWhenDark=true,name='cosmo-fiammelle-lava'}){
  const plane = new THREE.PlaneGeometry(1, 1), geometry = new THREE.InstancedBufferGeometry();
  geometry.index = plane.index; geometry.setAttribute('position', plane.attributes.position); geometry.setAttribute('uv', plane.attributes.uv);
  geometry.setAttribute('aAnchor', new THREE.InstancedBufferAttribute(new Float32Array(anchors), 3));
  geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array(phases), 1));
  geometry.setAttribute('aShape', new THREE.InstancedBufferAttribute(new Float32Array(shapes), 2));
  geometry.instanceCount = phases.length;
  if(onsets)geometry.setAttribute('aOnset',new THREE.InstancedBufferAttribute(new Float32Array(onsets),1));
  const uniforms = { uTime: { value: 0 }, uLevel: { value: 1 }, uMotion: { value: reduced ? 0 : 1 }, uHeightScale: { value: heightScale }, uBurstHeight: { value: burstHeight }, uSway: { value:sway }, uAge: { value: 100 } };
  const material = new THREE.ShaderMaterial({ uniforms, defines:onsets?{FIRE_REVEAL:1}:{}, transparent: true, depthWrite: false, depthTest: true, fog: false, toneMapped: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 aAnchor; attribute vec2 aShape; attribute float aPhase;
      uniform float uTime, uMotion, uHeightScale, uBurstHeight, uSway; varying vec2 vUv; varying float vPhase; varying float vLevel;
      #ifdef FIRE_REVEAL
      attribute float aOnset; uniform float uAge; varying float vEmber;
      #endif
      void main(){
        vLevel=1.0; float ember=0.0;
        #ifdef FIRE_REVEAL
        vLevel=smoothstep(aOnset,aOnset+.65,uAge);ember=1.0-step(.065,aShape.y);vEmber=ember;
        #endif
        float t=uTime*uMotion, pulse=.72+.18*sin(t*(2.1+mod(aPhase,.6))+aPhase)+.10*sin(t*4.3+aPhase*1.7);
        float tall=pow(max(0.0,sin(t*(.42+mod(aPhase,.17))+aPhase*1.61)),14.0)*uMotion;
        float h=(aShape.y*pulse+tall*uBurstHeight*(1.0-ember))*uHeightScale;
        vec4 p=modelViewMatrix*vec4(aAnchor,1.0);
        p.x+=position.x*aShape.x+sin(t*2.0+aPhase+uv.y*3.2)*uv.y*uv.y*uSway*uMotion*(1.0-ember);
        p.y+=uv.y*h; gl_Position=projectionMatrix*p; vUv=uv; vPhase=aPhase;
      }`,
    fragmentShader: `uniform float uTime,uLevel,uMotion; varying vec2 vUv; varying float vPhase; varying float vLevel;
      #ifdef FIRE_REVEAL
      varying float vEmber;
      #endif
      void main(){
        float t=uTime*uMotion, y=vUv.y;
        float centre=.5+sin(t*2.3+vPhase+y*5.0)*y*.095;
        float width=(1.0-y)*(.35+.065*sin(y*10.0-t*3.0+vPhase));
        float a=(1.0-smoothstep(width*.38,width,abs(vUv.x-centre)))*smoothstep(0.0,.16,y)*(1.0-smoothstep(.64,1.0,y));
        vec3 colour=mix(vec3(1.0,.53,.055),vec3(.82,.055,.001),y);
        #ifdef FIRE_REVEAL
        // Fixed embers glow softly on the char; only the taller tongues curl up.
        float baseGlow=exp(-pow((vUv.x-.5)/.42,2.0)-pow((y-.14)/.23,2.0));
        float emberGlow=exp(-pow((vUv.x-.5)/.40,2.0)-pow((y-.35)/.32,2.0));
        a=mix(max(a,baseGlow*.18),emberGlow*.7,vEmber);
        colour=mix(colour,vec3(.95,.11,.004),vEmber);
        #endif
        gl_FragColor=vec4(colour,a*uLevel*.64*vLevel);
        #include <colorspace_fragment>
      }`,
  });
  const flames = new THREE.Mesh(geometry, material); flames.name = name; flames.frustumCulled = false;
  return { flames, anchors: geometry.attributes.aAnchor, count: phases.length,
    setAge(age) { uniforms.uAge.value=age; },
    update(time) { uniforms.uTime.value = time; },
    setBrightness(v) { const level = Math.max(0, v); uniforms.uLevel.value = level; flames.visible = !hideWhenDark || level > .001; },
  };
}
