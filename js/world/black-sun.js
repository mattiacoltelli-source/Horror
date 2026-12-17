import * as THREE from 'three';
import { createBlackHoleLens } from './black-hole.js';
import { createBlackHoleDust } from './black-hole-dust.js';

const VISUAL_SCALE=1.288;   // drawn 15% then a further 12% larger than the nominal radius (1.15 x 1.12)
export const BLACK_SUN={position:[0,55.8,-859],coreRadius:3.58,maxAbsorptionScale:3};
// Shared by the actual gas disc and its bounded analytic water reflection.
// A slow drift in uneven bands replaces the former occult artwork/effects.
export const BLACK_HOLE_DISC_GLSL=`
 vec4 blackHoleGas(vec2 p,float radius,float time){
  float r=length(p)/radius,a=atan(p.y,p.x);
  float edge=smoothstep(1.015,1.08,r)*(1.-smoothstep(1.15,1.85,r));
  float heat=exp(-max(0.,r-1.06)*5.5);
  float strands=.72+.18*sin(r*57.-a*2.+time*.045)+.10*sin(r*103.+a*5.-time*.023);
  float approaching=.62+.38*cos(a-.4);
  vec3 color=mix(vec3(.30,.115,.043),vec3(.88,.72,.49),heat)*approaching;
  return vec4(color,edge*strands*(.12+.32*heat));
 }`;

// Three meshes only: an absorbing sphere, a faint photon rim and an inclined
// gas disc. No texture, event, debris, particles, lightning or light animation.
export function createBlackSun({parent,quality='high',reduced=false}){
 const low=quality==='low',group=new THREE.Group();group.name='sole-nero';group.position.set(...BLACK_SUN.position);parent.add(group);
 const radius=BLACK_SUN.coreRadius,time={value:0},strength={value:1};
 const core=new THREE.Mesh(new THREE.SphereGeometry(radius,low?32:48,low?20:24),new THREE.MeshBasicMaterial({color:0x000000,fog:false,toneMapped:false}));core.name='sole-nero-nucleo';group.add(core);
 const halo=new THREE.Mesh(new THREE.RingGeometry(radius*1.001,radius*1.15,low?48:72,3),new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,blending:THREE.AdditiveBlending,toneMapped:false,
  uniforms:{uTime:time,uStrength:strength},
  vertexShader:`varying vec2 vLocal;void main(){vLocal=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform float uTime,uStrength;varying vec2 vLocal;void main(){float r=length(vLocal)/3.58,a=atan(vLocal.y,vLocal.x);float line=exp(-pow((r-1.018)/.018,2.));float haze=exp(-pow((r-1.035)/.075,2.))*.075;float uneven=.75+.12*sin(a*3.+uTime*.025)+.07*sin(a*7.-uTime*.018);float side=.68+.32*cos(a-.4);gl_FragColor=vec4(vec3(.82,.64,.41)*side,(line*.42+haze)*uneven*uStrength);
   #include <colorspace_fragment>
  }`}));halo.name='sole-nero-alone';halo.renderOrder=2;group.add(halo);
 const discGeometry=new THREE.RingGeometry(radius*1.015,radius*1.85,low?48:72,low?4:6);
 const disc=new THREE.Mesh(discGeometry,new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false,
  uniforms:{uTime:time,uStrength:strength,uRadius:{value:radius}},
  vertexShader:`varying vec2 vLocal;void main(){vLocal=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform float uTime,uStrength,uRadius;varying vec2 vLocal;${BLACK_HOLE_DISC_GLSL}
   void main(){vec4 gas=blackHoleGas(vLocal,uRadius,uTime);if(gas.a<.004)discard;gl_FragColor=vec4(gas.rgb,gas.a*uStrength);
    #include <colorspace_fragment>
   }`}));disc.name='sole-nero-disco-gas';disc.rotation.set(-Math.PI/2+.065,.10,.12);disc.renderOrder=1;group.add(disc);
 // Aspetto realistico (lente gravitazionale a raggi + polvere): per ora solo nella versione Alice (?per=alice) e nel banco di prova.
 // ?buconero=new lo forza in ogni versione, ?buconero=orig riporta alone e disco di prima.
 let lens=null,dust=null,visual=VISUAL_SCALE;
 const lensBase={bright:1.8,rout:8.2,density:1.25,far:150};   // far: il buco nero si disegna oltre ogni colonna e muro, le colonne lo coprono sempre
 try{const qs=new URLSearchParams(globalThis.location?.search||''),flag=qs.get('buconero'),on=flag==='new'||(flag!=='orig'&&(qs.get('per')||'').trim().toLowerCase()==='alice');if(on){
  group.position.y+=38;group.position.z-=22;visual=VISUAL_SCALE*2.4;   // molto piu' lontano e in alto, dietro le colonne, e ingrandito per restare grande sullo schermo
  lens=createBlackHoleLens({shadowRadius:radius,quality:low?'low':quality==='mid'?'medium':'high',reduced,params:lensBase,behind:true});
  // la cappella lo guarda dalla navata (z -815), dal basso: il disco resta quasi di taglio come in Interstellar
  lens.setReferenceView(new THREE.Vector3(0,1.62-group.position.y,-815-group.position.z));
  group.add(lens.mesh);halo.visible=false;disc.visible=false;core.visible=false;   // l'ombra nera la disegna gia' la lente (la sfera tagliava la parte anteriore del disco)
  dust=createBlackHoleDust({parent,center:group.position,quality:low?'low':'high',reduced,origin:{y:6,yr:26,z:-846,zr:26}});
 }}catch(e){lens=null;dust=null;halo.visible=true;disc.visible=true;core.visible=true;}
 const discInverse=new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(disc.quaternion.clone().invert()));
 const reflection={position:{value:group.position.clone()},radius:{value:radius},inverse:{value:discInverse},strength,time};
 const status={loaded:true,error:false,procedural:true},state={enabled:true,age:0,level:1,radiance:1,phase:'quiet',absorption:0,scale:1};
 // Visible horizon area follows swallowed mass, giving the first fragments a
 // clearer response without a timer, pulse or sudden size jump.
 const setAbsorption=value=>{state.absorption=THREE.MathUtils.clamp(Number.isFinite(value)?value:0,0,1);state.scale=Math.sqrt(1+(BLACK_SUN.maxAbsorptionScale**2-1)*state.absorption);group.scale.setScalar(state.scale*visual);reflection.radius.value=radius*state.scale*visual;if(lens){const a=state.absorption;lens.uniforms.uBright.value=lens.params.bright*(1+.5*a);lens.uniforms.uSpeed.value=lens.params.speed*(1+1.2*a);lens.uniforms.uGrain.value=lens.params.grain*(1+.35*a);dust?.setEnergy(a);}};setAbsorption(0);
 return{group,core,halo,disc,lens,dust,reflection,status,state,setAbsorption,get radius(){return reflection.radius.value;},ready:Promise.resolve(),
  reset(){state.age=0;time.value=0;state.level=1;state.radiance=state.enabled?1:0;setAbsorption(0);},
  trim(){},
  update(dt,camera){
   if(dt>0&&Number.isFinite(dt)){state.age+=dt;time.value=reduced?0:state.age;}
   strength.value=state.enabled?1:0;state.level=1;state.radiance=state.enabled?1:0;
   if(camera?.position)halo.lookAt(camera.position);
   if(lens){lens.uniforms.uFade.value=strength.value;lens.mesh.visible=state.enabled;lens.update(dt,camera);dust?.update(dt);}
  }
 };
}
