import * as THREE from 'three';

export const CHAPEL_POOLS=[[14,-821,5.3,9],[-8.3,-835,4.8,8.5],[15,-845,4.3,6.2]];
// Analytic reflections, evaluated only on three small puddles. No render target,
// reflector scene, depth copy, pixel readback, screen-space pass or GPU query.
export function createChapelWater({parent,texture,skyRotation,low=false,reduced=false}){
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
    const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uColumnCount:{value:low?2:4},uT:time,uSeed:{value:index},uSky:{value:texture},uSkyInv:{value:skyRotation},uColumns:{value:nearest},uGhost:{value:index===2?1:0}},
      vertexShader:`varying vec3 vWorld;varying vec2 vUv;void main(){vUv=uv;vec4 p=modelMatrix*vec4(position,1.);vWorld=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
      fragmentShader:`precision highp float;varying vec3 vWorld;varying vec2 vUv;uniform float uT,uGhost,uSeed;uniform int uColumnCount;uniform sampler2D uSky;uniform mat3 uSkyInv;uniform vec3 uColumns[4];
        float noise(vec2 p){return fract(sin(dot(floor(p),vec2(127.1,311.7)))*43758.5453);}
        void main(){
          vec2 ripple=vec2(sin(vWorld.x*3.1+vWorld.z*.8+uT*.71),cos(vWorld.z*2.7-vWorld.x*.5+uT*.43))*.003;
          vec3 n=normalize(vec3(ripple.x,1.,ripple.y)),eye=normalize(vWorld-cameraPosition),ray=reflect(eye,n),s=normalize(uSkyInv*ray);
          vec2 uv=vec2(atan(s.z,-s.x)/6.2831853,1.-acos(clamp(s.y,-1.,1.))/3.14159265);uv.x=fract(uv.x);
          vec3 reflected=texture2D(uSky,uv).rgb*.25;float nearest=1000.;
          for(int i=0;i<4;i++){
            if(i>=uColumnCount)break;
            vec3 c=uColumns[i];vec2 o=vWorld.xz-c.xy,d=ray.xz;float a=dot(d,d),b=dot(o,d),disc=b*b-a*(dot(o,o)-c.z*c.z);
            if(a>.00001&&disc>0.){float t=(-b-sqrt(disc))/a,y=vWorld.y+ray.y*t;if(t>.03&&t<nearest&&y>0.&&y<190.){nearest=t;float side=.45+.55*abs((o.x+d.x*t)/c.z);reflected=mix(vec3(.006,.007,.008)*side,reflected,smoothstep(74.,190.,y));}}
          }
          vec3 l0=vec3(-4.8,1.1,-805.),l1=vec3(-3.,1.1,-849.5);
          float light=pow(max(0.,dot(ray,normalize(l0-vWorld))),220.)+pow(max(0.,dot(ray,normalize(l1-vWorld))),220.);
          reflected+=vec3(.30,.105,.018)*light;
          // One reflection-only silhouette. Perspective belongs to a fixed world
          // location, not the player's screen. No corresponding scene object.
          if(uGhost>.5&&abs(ray.z)>.001){float t=(-851.-vWorld.z)/ray.z;vec3 q=vWorld+ray*t;vec2 p=(q.xy-vec2(15.,1.3))/vec2(.34,1.3);
            float body=(1.-smoothstep(.48,.78,abs(p.x)))*(1.-smoothstep(.55,1.,abs(p.y)));float head=1.-smoothstep(.19,.28,length((p-vec2(0.,1.05))*vec2(1.,.55)));if(t>0.)reflected*=1.-max(body,head)*.94;
          }
          float fresnel=.14+.72*pow(1.-max(0.,dot(-eye,n)),4.);
          float dirt=noise(vWorld.xz*35.)*.08;vec3 color=mix(vec3(.006,.007,.007),reflected,clamp(fresnel+dirt,0.,.9));
          vec2 shoreUv=(vUv-.5)*2.;float a=atan(shoreUv.y,shoreUv.x),border=1.+.09*sin(a*3.+uSeed)+.055*cos(a*7.-uSeed*2.);
          float shore=smoothstep(0.,.14,1.-length(shoreUv)/border);if(shore<.005)discard;
          gl_FragColor=vec4(color,shore*(.30+fresnel*.65));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`});
    const mesh=new THREE.Mesh(geometry,material);mesh.name='cappella-acqua-'+index;mesh.position.set(x,.016,z);mesh.userData.reflection={method:'shared panorama + bounded analytic columns',columns:low?2:4,impossiblePresence:index===2};parent.add(mesh);meshes.push(mesh);
  }
  return{meshes,trim(){for(const mesh of meshes){mesh.material.uniforms.uColumnCount.value=2;mesh.userData.reflection.columns=2;}},reset(){age=0;time.value=0;},update(dt){if(!(dt>0)||!parent.visible)return;age+=dt;time.value=reduced?0:age;},get time(){return time.value;}};
}
