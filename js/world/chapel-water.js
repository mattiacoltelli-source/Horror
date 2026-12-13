import * as THREE from 'three';
import { BLACK_HOLE_DISC_GLSL } from './black-sun.js';

export const CHAPEL_POOLS=[[14,-821,5.3,9],[-8.3,-835,4.8,8.5],[15,-845,4.3,6.2]];
// Analytic reflections, evaluated only on three small puddles. No render target,
// reflector scene, depth copy, pixel readback, screen-space pass or GPU query.
export function createChapelWater({parent,texture,skyRotation,bounce,blackHole,low=false,reduced=false}){
  const time={value:0},meshes=[];let age=0;
  const columns=[[-12.5,-810],[-12.5,-823],[-12.5,-836],[-12.5,-849],[-12.5,-864],[12.5,-810],[12.5,-823],[12.5,-836],[12.5,-849],[12.5,-864]];
  for(let index=0;index<CHAPEL_POOLS.length;index++){
    const [x,z,w,h]=CHAPEL_POOLS[index],shape=new THREE.Shape();
    for(let i=0;i<72;i++){
      const a=i/72*Math.PI*2,r=1+.09*Math.sin(a*3+index)+.055*Math.cos(a*7-index*2),px=Math.cos(a)*w*r,py=Math.sin(a)*h*r;
      if(i===0)shape.moveTo(px,py);else shape.lineTo(px,py);
    }shape.closePath();
    const geometry=new THREE.ShapeGeometry(shape),p=geometry.attributes.position,uv=geometry.attributes.uv;
    for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/(w*2)+.5,p.getY(i)/(h*2)+.5);
    geometry.rotateX(-Math.PI/2);
    const nearest=columns.slice().sort((a,b)=>Math.hypot(a[0]-x,a[1]-z)-Math.hypot(b[0]-x,b[1]-z)).slice(0,4).map(([cx,cz])=>new THREE.Vector3(cx,cz,1.12));
    const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uColumnCount:{value:low?2:4},uFootSteps:{value:low?1:2},uBaseReflection:{value:1},uT:time,uSeed:{value:index},uSky:{value:texture},uSkyInv:{value:skyRotation},uColumns:{value:nearest},uGhost:{value:index===2?1:0}},
      vertexShader:`varying vec3 vWorld;varying vec2 vUv;void main(){vUv=uv;vec4 p=modelMatrix*vec4(position,1.);vWorld=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
      fragmentShader:`precision highp float;varying vec3 vWorld;varying vec2 vUv;uniform float uT,uGhost,uSeed,uBaseReflection;uniform int uColumnCount,uFootSteps;uniform sampler2D uSky;uniform mat3 uSkyInv;uniform vec3 uColumns[4];
        uniform vec3 uHolePosition;uniform float uHoleRadius,uHoleStrength,uHoleGain;uniform mat3 uHoleDiscInv;
        ${BLACK_HOLE_DISC_GLSL}
        float noise(vec2 p){return fract(sin(dot(floor(p),vec2(127.1,311.7)))*43758.5453);}
        float baseHit(vec3 origin,vec3 ray,vec3 center,vec3 halfSize){
          vec3 inv=(step(vec3(0.),ray)*2.-1.)/max(abs(ray),vec3(.00001));
          vec3 a=(center-halfSize-origin)*inv,b=(center+halfSize-origin)*inv,lo=min(a,b),hi=max(a,b);
          float near=max(max(lo.x,lo.y),lo.z),far=min(min(hi.x,hi.y),hi.z);
          return far>max(near,.03)?max(near,.03):1000.;
        }
        void main(){
          vec2 ripple=vec2(sin(vWorld.x*3.1+vWorld.z*.8+uT*.71),cos(vWorld.z*2.7-vWorld.x*.5+uT*.43))*.004;
          ripple+=vec2(cos(vWorld.z*.69+vWorld.x*1.3-uT*.27),sin(vWorld.x*.83-vWorld.z*.59+uT*.31))*.003;
          vec3 n=normalize(vec3(ripple.x,1.,ripple.y)),eye=normalize(vWorld-cameraPosition),ray=reflect(eye,n),s=normalize(uSkyInv*ray);
          vec2 uv=vec2(atan(s.z,-s.x)/6.2831853,1.-acos(clamp(s.y,-1.,1.))/3.14159265);uv.x=fract(uv.x);
          vec3 reflected=texture2D(uSky,uv).rgb;
          ${low?'':'reflected=mix(reflected,texture2D(uSky,uv+vec2(.0013,-.0011)).rgb,.38);'}
          // A shallow puddle cannot see the open sky through the forty-metre
          // walls. Bound the cheap reflection before testing nearby columns.
          vec2 wallInv=(step(vec2(0.),ray.xz)*2.-1.)/max(abs(ray.xz),vec2(.00001));
          vec2 wallExit=(mix(vec2(-22.,-872.),vec2(22.,-800.),step(vec2(0.),ray.xz))-vWorld.xz)*wallInv;
          float wallDistance=max(.03,min(wallExit.x,wallExit.y));
          float wallTop=wallExit.y<wallExit.x&&ray.z<0.?48.:40.;
          float skyVisible=smoothstep(wallTop-.6,wallTop+1.4,vWorld.y+ray.y*wallDistance);
          reflected=mix(vec3(.006,.0055,.0048),reflected*.085,skyVisible);
          float nearest=skyVisible<.5?wallDistance:1000.;
          float altarHit=baseHit(vWorld,ray,vec3(0.,4.3,-859.),vec3(12.,4.3,6.));
          altarHit=min(altarHit,baseHit(vWorld,ray,vec3(0.,10.45,-861.6),vec3(7.7,1.85,3.3)));
          if(altarHit<nearest){nearest=altarHit;reflected=vec3(.006,.005,.004);}
          for(int i=0;i<4;i++){
            if(i>=uColumnCount)break;
            vec3 c=uColumns[i];vec2 o=vWorld.xz-c.xy,d=ray.xz;float a=dot(d,d),b=dot(o,d),disc=b*b-a*(dot(o,o)-c.z*c.z);
            if(a>.00001&&disc>0.){float t=(-b-sqrt(disc))/a,y=vWorld.y+ray.y*t;if(t>.03&&t<nearest&&y>0.&&y<190.){nearest=t;float side=.45+.55*abs((o.x+d.x*t)/c.z);reflected=mix(vec3(.006,.007,.008)*side,reflected,smoothstep(74.,190.,y));}}
            float approach=max(.03,(-b-2.23*sqrt(a))/max(a,.00001));
            if(uBaseReflection>.5&&vWorld.y+ray.y*approach<1.46){
              float foot=baseHit(vWorld,ray,vec3(c.x,.55,c.y),vec3(1.575,.55,1.575));
              if(uFootSteps>1)foot=min(foot,baseHit(vWorld,ray,vec3(c.x,1.275,c.y),vec3(1.35,.175,1.35)));
              if(foot<nearest){nearest=foot;vec3 q=vWorld+ray*foot;reflected=vec3(.007,.008,.009)*(1.+.13*sin(q.y*32.+q.x));}
            }
          }
          // A bounded mirror-ray hit, not a screen-aligned glow. Existing walls,
          // pillars and altar hide it; the statue also blocks this small detail.
          if(uHoleGain*uHoleStrength>.001){
            float blocked=min(nearest,baseHit(vWorld,ray,vec3(0.,28.1,-861.),vec3(5.7,15.8,3.8)));
            vec3 o=vWorld-uHolePosition;float b=dot(o,ray),h=b*b-dot(o,o)+uHoleRadius*uHoleRadius;
            float coreT=h>0.?-b-sqrt(max(0.,h)):1000.;if(coreT<.03)coreT=1000.;
            if(coreT<blocked)reflected*=.08;
            vec3 local=uHoleDiscInv*o,dir=uHoleDiscInv*ray;
            if(abs(dir.z)>.0001){float t=-local.z/dir.z;if(t>.03&&t<min(blocked,coreT)){vec4 gas=blackHoleGas((local+dir*t).xy,uHoleRadius,uT);reflected=mix(reflected,gas.rgb*.38,gas.a*uHoleGain*uHoleStrength);}}
            float closest=-b,impact=length(o+ray*closest)/uHoleRadius;
            if(closest>.03&&closest<blocked&&impact>1.){float halo=exp(-pow((impact-1.018)/.022,2.));reflected+=vec3(.17,.115,.055)*halo*uHoleGain*uHoleStrength;}
          }
          vec3 l0=vec3(-4.8,1.1,-805.),l1=vec3(-3.,1.1,-849.5);
          float light=pow(max(0.,dot(ray,normalize(l0-vWorld))),220.)+pow(max(0.,dot(ray,normalize(l1-vWorld))),220.);
          reflected+=vec3(.30,.105,.018)*light;
          // One reflection-only silhouette. Perspective belongs to a fixed world
          // location, not the player's screen. No corresponding scene object.
          if(uGhost>.5&&abs(ray.z)>.001){float t=(-851.-vWorld.z)/ray.z;vec3 q=vWorld+ray*t;vec2 p=(q.xy-vec2(15.,1.3))/vec2(.34,1.3);
            float body=(1.-smoothstep(.48,.78,abs(p.x)))*(1.-smoothstep(.55,1.,abs(p.y)));float head=1.-smoothstep(.19,.28,length((p-vec2(0.,1.05))*vec2(1.,.55)));if(t>0.)reflected*=1.-max(body,head)*.94;
          }
          float fresnel=.10+.32*pow(1.-max(0.,dot(-eye,n)),4.);
          float sediment=.5+.5*sin(vWorld.x*.83+sin(vWorld.z*.67))*cos(vWorld.z*.73-vWorld.x*.31);
          float dirt=noise(vWorld.xz*35.)*.06;vec3 color=mix(vec3(.008,.008,.006),reflected,clamp(fresnel+dirt-sediment*.10,0.,.9));
          color+=vec3(.040,.017,.004)*texture2D(uCandleBounce,clamp((vWorld.xz-uCandleBounds.xy)*uCandleBounds.zw,0.,1.)).r*uCandleBounceGain;
          vec2 shoreUv=(vUv-.5)*2.;float a=atan(shoreUv.y,shoreUv.x),border=1.+.09*sin(a*3.+uSeed)+.055*cos(a*7.-uSeed*2.);
          float shore=smoothstep(0.,.14,1.-length(shoreUv)/border);if(shore<.005)discard;
          if(uAscentDrain<.001)discard;
          gl_FragColor=vec4(color,shore*(.16+fresnel*.36)*(.82+.18*sediment)*uAscentDrain);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`});
    material.uniforms.uCandleBounce={value:bounce.texture};material.uniforms.uCandleBounds=bounce.uvBounds;material.uniforms.uCandleBounceGain=bounce.enabled;
    material.uniforms.uAscentDrain={value:1};
    material.uniforms.uHolePosition=blackHole?.position||{value:new THREE.Vector3(0,55.8,-859)};material.uniforms.uHoleRadius=blackHole?.radius||{value:3.58};material.uniforms.uHoleDiscInv=blackHole?.inverse||{value:new THREE.Matrix3()};material.uniforms.uHoleStrength=blackHole?.strength||{value:0};material.uniforms.uHoleGain={value:1};
    material.fragmentShader='uniform sampler2D uCandleBounce;uniform vec4 uCandleBounds;uniform float uCandleBounceGain,uAscentDrain;\n'+material.fragmentShader;
    const mesh=new THREE.Mesh(geometry,material);mesh.name='cappella-acqua-'+index;mesh.position.set(x,.016,z);mesh.userData.reflection={method:'shared panorama + bounded analytic columns and stepped bases',columns:low?2:4,baseSteps:low?1:2,impossiblePresence:index===2};parent.add(mesh);meshes.push(mesh);
  }
  return{meshes,setAscent(value){for(const mesh of meshes){mesh.material.uniforms.uAscentDrain.value=value;mesh.visible=value>.001;}},trim(){for(const mesh of meshes){mesh.material.uniforms.uColumnCount.value=2;mesh.material.uniforms.uFootSteps.value=1;mesh.userData.reflection.columns=2;mesh.userData.reflection.baseSteps=1;}},reset(){age=0;time.value=0;this.setAscent(1);},update(dt){if(!(dt>0)||!parent.visible)return;age+=dt;time.value=reduced?0:age;},get time(){return time.value;}};
}
