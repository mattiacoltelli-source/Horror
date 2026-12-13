// Bend only the existing background panorama close to the black sphere.
// One original sky lookup: no scene capture, extra pass, mesh or transparency.
import * as THREE from 'three';
export function installLocalLensing({material,position,radius,inverseSky,low=false}){
 const direction={value:new THREE.Vector3(0,1,0)},angular={value:.05},strength={value:low?0:.085},delta=new THREE.Vector3();
 Object.assign(material.uniforms,{uLensDirection:direction,uLensRadius:angular,uLensStrength:strength});
 material.vertexShader='varying vec3 vLensRay;\n'+material.vertexShader;
 material.vertexShader=material.vertexShader.replace('vUv = uv;','vUv = uv; vLensRay=position;');
 material.fragmentShader='varying vec3 vLensRay;uniform vec3 uLensDirection;uniform float uLensRadius,uLensStrength;\n'+material.fragmentShader;
 material.fragmentShader=material.fragmentShader.replace('vec3 c = texture2D(uTex, vUv).rgb;',`vec2 lensUV=vUv;
  if(uLensStrength>0.){
   vec3 ray=normalize(vLensRay);float alignment=dot(ray,uLensDirection);
   float separation=length(ray-uLensDirection),relativeRadius=separation/max(.001,uLensRadius);
   if(alignment>0.&&relativeRadius>.95&&relativeRadius<1.85){
    float envelope=smoothstep(.95,1.10,relativeRadius)*(1.-smoothstep(1.25,1.85,relativeRadius));
    vec3 outward=normalize(ray*alignment-uLensDirection);
    float h2=max(.02,1.-ray.y*ray.y),bend=uLensRadius*uLensStrength*envelope/max(1.,relativeRadius);
    lensUV+=bend*vec2((ray.z*outward.x-ray.x*outward.z)/(6.2831853*h2),outward.y/(3.14159265*sqrt(h2)));
    lensUV=vec2(fract(lensUV.x+1.),clamp(lensUV.y,0.,1.));
   }
  }
  vec3 c = texture2D(uTex, lensUV).rgb;`);
 material.needsUpdate=true;
 return{strength,angular,direction,local:true,extraPasses:0,extraLookups:0,
  trim(){strength.value=0;},
  update(camera){if(!camera?.position)return;const r=typeof radius==='number'?radius:radius.value;delta.copy(position).sub(camera.position);angular.value=Math.min(.25,r/Math.max(r,delta.length()));direction.value.copy(delta).normalize().applyQuaternion(inverseSky);}};
}
