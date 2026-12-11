import * as THREE from 'three';

// Static local diffuse lighting, baked once from EVERY candle. One shared RGBA
// field (ground / wall ledges / altar / high relief), one lookup, no lights,
// animation, shadow pass, new geometry, downloads or per-frame CPU work.
export function createCandleBounce(placements,quality){
  const width=quality==='low'?128:256,height=width*2;
  const x0=-22,z0=-872,spanX=44,spanZ=72,levels=[0,1.95,8.6,14.65],fields=levels.map(()=>new Float32Array(width*height));
  for(const placement of placements){
    const[x,y,z,h]=placement,spread=placement[9]||1,radius=(2.05+h*.65)*spread,r2=radius*radius,power=.62+.18*h/.64;
    let layer=0;for(let i=1;i<levels.length;i++)if(Math.abs(y-levels[i])<Math.abs(y-levels[layer]))layer=i;
    const field=fields[layer];
    const loX=Math.max(0,Math.floor((x-radius-x0)/spanX*width)),hiX=Math.min(width-1,Math.ceil((x+radius-x0)/spanX*width));
    const loZ=Math.max(0,Math.floor((z-radius-z0)/spanZ*height)),hiZ=Math.min(height-1,Math.ceil((z+radius-z0)/spanZ*height));
    for(let iz=loZ;iz<=hiZ;iz++)for(let ix=loX;ix<=hiX;ix++){
      const dx=x0+(ix+.5)/width*spanX-x,dz=z0+(iz+.5)/height*spanZ-z,d2=dx*dx+dz*dz;
      if(d2>=r2)continue;
      const edge=1-d2/r2;field[iz*width+ix]+=power*edge*edge/(1+d2*2.7/(spread*spread));
    }
  }
  const data=new Uint8Array(width*height*4);
  for(let i=0;i<width*height;i++)for(let layer=0;layer<4;layer++)data[i*4+layer]=Math.round(255*(1-Math.exp(-fields[layer][i])));
  const texture=new THREE.DataTexture(data,width,height);texture.name='cappella-luce-tutte-candele';
  texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=false;texture.needsUpdate=true;
  const enabled={value:1},bounds={value:new THREE.Vector4(x0,z0,1/spanX,1/spanZ)},attached=new WeakSet();
  const heights={value:new THREE.Vector4(...levels.map(y=>y+.24))};
  function install(material){
    if(!material||attached.has(material)||!(material.isMeshLambertMaterial||material.isMeshStandardMaterial))return;
    attached.add(material);const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
    // The existing preparation scans material texture properties and uploads
    // this field before compiling. Never wait for the first gameplay draw.
    material.candleBounceMap=texture;
    material.onBeforeCompile=function(shader,renderer){
      previous.call(this,shader,renderer);
      shader.uniforms.uCandleBounce={value:texture};shader.uniforms.uCandleBounds=bounds;shader.uniforms.uCandleBounceGain=enabled;
      shader.uniforms.uCandleHeights=heights;
      shader.vertexShader='varying vec3 vCandleWorld;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`vec4 candlePoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          candlePoint=instanceMatrix*candlePoint;
        #endif
        vCandleWorld=(modelMatrix*candlePoint).xyz;
        #include <project_vertex>`);
      shader.fragmentShader='varying vec3 vCandleWorld;uniform sampler2D uCandleBounce;uniform vec4 uCandleBounds,uCandleHeights;uniform float uCandleBounceGain;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        vec4 candleFalloff=clamp(1.-abs(vec4(vCandleWorld.y)-uCandleHeights)/vec4(2.15,3.2,2.15,3.3),0.,1.);
        if(dot(candleFalloff,vec4(1.))>0.){
          vec2 candleUv=(vCandleWorld.xz-uCandleBounds.xy)*uCandleBounds.zw;
          vec4 candleIrradiance=texture2D(uCandleBounce,clamp(candleUv,0.,1.));
          float candleEnergy=dot(candleIrradiance,candleFalloff*candleFalloff);
          vec3 candleNormal=inverseTransformDirection(normal,viewMatrix);
          float candleFacing=.58+.42*max(0.,candleNormal.y);
          reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.52,.20)*candleEnergy*candleFacing*1.65*uCandleBounceGain;
        }`);
    };
    const programKey=key+'|chapel-candle-bounce-3';material.customProgramCacheKey=()=>programKey;material.needsUpdate=true;
  }
  return{texture,enabled,install,count:placements.length,levels,bounds:[x0,z0,spanX,spanZ],uvBounds:bounds,size:[width,height],bytes:data.byteLength};
}
