import * as THREE from 'three';

// Static local diffuse lighting, baked once from EVERY candle. One shared RG
// field (ground / altar), one texture lookup per receiving fragment, no lights,
// animation, shadow pass, new geometry, downloads or per-frame CPU work.
export function createCandleBounce(placements,quality){
  const width=quality==='low'?128:256,height=width*2;
  const x0=-22,z0=-872,spanX=44,spanZ=72,ground=new Float32Array(width*height),altar=new Float32Array(width*height);
  for(const[x,y,z,h]of placements){
    const radius=2.05+h*.65,r2=radius*radius,power=.62+.18*h/.64;
    const field=y>4?altar:ground;
    const loX=Math.max(0,Math.floor((x-radius-x0)/spanX*width)),hiX=Math.min(width-1,Math.ceil((x+radius-x0)/spanX*width));
    const loZ=Math.max(0,Math.floor((z-radius-z0)/spanZ*height)),hiZ=Math.min(height-1,Math.ceil((z+radius-z0)/spanZ*height));
    for(let iz=loZ;iz<=hiZ;iz++)for(let ix=loX;ix<=hiX;ix++){
      const dx=x0+(ix+.5)/width*spanX-x,dz=z0+(iz+.5)/height*spanZ-z,d2=dx*dx+dz*dz;
      if(d2>=r2)continue;
      const edge=1-d2/r2;field[iz*width+ix]+=power*edge*edge/(1+d2*2.7);
    }
  }
  const data=new Uint8Array(width*height*4);
  for(let i=0;i<ground.length;i++){
    data[i*4]=Math.round(255*(1-Math.exp(-ground[i])));
    data[i*4+1]=Math.round(255*(1-Math.exp(-altar[i])));data[i*4+3]=255;
  }
  const texture=new THREE.DataTexture(data,width,height);texture.name='cappella-luce-tutte-candele';
  texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=false;texture.needsUpdate=true;
  const enabled={value:1},bounds={value:new THREE.Vector4(x0,z0,1/spanX,1/spanZ)},attached=new WeakSet();
  function install(material){
    if(!material||attached.has(material)||!(material.isMeshLambertMaterial||material.isMeshStandardMaterial))return;
    attached.add(material);const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
    // The existing preparation scans material texture properties and uploads
    // this field before compiling. Never wait for the first gameplay draw.
    material.candleBounceMap=texture;
    material.onBeforeCompile=function(shader,renderer){
      previous.call(this,shader,renderer);
      shader.uniforms.uCandleBounce={value:texture};shader.uniforms.uCandleBounds=bounds;shader.uniforms.uCandleBounceGain=enabled;
      shader.vertexShader='varying vec3 vCandleWorld;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`vec4 candlePoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          candlePoint=instanceMatrix*candlePoint;
        #endif
        vCandleWorld=(modelMatrix*candlePoint).xyz;
        #include <project_vertex>`);
      shader.fragmentShader='varying vec3 vCandleWorld;uniform sampler2D uCandleBounce;uniform vec4 uCandleBounds;uniform float uCandleBounceGain;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        float candleGround=clamp(1.-abs(vCandleWorld.y-.24)/2.15,0.,1.);
        float candleAltar=clamp(1.-abs(vCandleWorld.y-8.84)/2.15,0.,1.);
        if(candleGround+candleAltar>0.){
          vec2 candleUv=(vCandleWorld.xz-uCandleBounds.xy)*uCandleBounds.zw;
          vec2 candleIrradiance=texture2D(uCandleBounce,clamp(candleUv,0.,1.)).rg;
          float candleEnergy=dot(candleIrradiance,vec2(candleGround*candleGround,candleAltar*candleAltar));
          vec3 candleNormal=inverseTransformDirection(normal,viewMatrix);
          float candleFacing=.58+.42*max(0.,candleNormal.y);
          reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.52,.20)*candleEnergy*candleFacing*1.65*uCandleBounceGain;
        }`);
    };
    material.customProgramCacheKey=()=>key+'|chapel-candle-bounce-1';material.needsUpdate=true;
  }
  return{texture,enabled,install,count:placements.length,bounds:[x0,z0,spanX,spanZ],uvBounds:bounds,size:[width,height],bytes:data.byteLength};
}
